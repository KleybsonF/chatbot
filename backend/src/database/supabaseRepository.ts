import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AgentConfig,
  AgentSlug,
  Category,
  Conversation,
  ConversationDetail,
  ConversationStatus,
  DashboardMetrics,
  HandoffRecord,
  HandoffStatus,
  KnowledgeArticle,
  Message,
  MessageMetadata,
  SenderType,
  SentimentAnalysis,
  SentimentLabel,
  User,
} from '../types/domain.js';
import type {
  ConversationFilter,
  CreateKnowledgeInput,
  DatabaseRepository,
  KnowledgeFilter,
  UpdateAgentInput,
  UpdateKnowledgeInput,
} from './repository.js';
import { SEED_AGENTS, SEED_CATEGORIES, SEED_KNOWLEDGE_BASE } from './seedData.js';
import { logger } from '../utils/logger.js';

export class SupabaseRepository implements DatabaseRepository {
  readonly driverName = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async init(): Promise<void> {
    // Verifica conectividade básica e garante dados iniciais caso as tabelas estejam vazias
    const { error: catErr } = await this.client.from('categories').select('id').limit(1);
    if (catErr) {
      throw new Error(
        `Falha ao conectar no Supabase. Execute backend/src/database/schema.sql primeiro. Detalhe: ${catErr.message}`
      );
    }

    for (const cat of SEED_CATEGORIES) {
      await this.client
        .from('categories')
        .upsert(
          { slug: cat.slug, name: cat.name, description: cat.description, color: cat.color },
          { onConflict: 'slug', ignoreDuplicates: true }
        );
    }

    for (const agent of SEED_AGENTS) {
      await this.client
        .from('agents')
        .upsert(
          {
            slug: agent.slug,
            name: agent.name,
            specialty: agent.specialty,
            category_slug: agent.categorySlug,
            description: agent.description,
            system_instructions: agent.systemInstructions,
            is_active: agent.isActive,
            is_router: agent.isRouter,
            accent_color: agent.accentColor,
          },
          { onConflict: 'slug', ignoreDuplicates: true }
        );
    }

    const { count: totalCount } = await this.client.from('knowledge_base').select('*', { count: 'exact', head: true });
    const { count: demoCount } = await this.client
      .from('knowledge_base')
      .select('*', { count: 'exact', head: true })
      .eq('is_demo_data', true);
    const { count: stalePrefixCount } = await this.client
      .from('knowledge_base')
      .select('*', { count: 'exact', head: true })
      .eq('is_demo_data', true)
      .like('official_answer', '[Base de Demonstra%');

    if (
      !totalCount ||
      totalCount === 0 ||
      (demoCount && (demoCount < SEED_KNOWLEDGE_BASE.length || (stalePrefixCount ?? 0) > 0))
    ) {
      if (demoCount && demoCount > 0) {
        await this.client.from('knowledge_base').delete().eq('is_demo_data', true);
      }
      const categories = await this.listCategories();
      const catMap = new Map(categories.map((c) => [c.slug, c.id]));
      const rows = SEED_KNOWLEDGE_BASE.map((item) => ({
        title: item.title,
        category_id: catMap.get(item.categorySlug),
        category_slug: item.categorySlug,
        question_or_topic: item.questionOrTopic,
        official_answer: item.officialAnswer,
        keywords: item.keywords,
        published: item.published,
        is_demo_data: item.isDemoData,
      })).filter((r) => Boolean(r.category_id));
      if (rows.length > 0) {
        await this.client.from('knowledge_base').insert(rows);
      }
    }

    logger.info('Supabase PostgreSQL database initialized');
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .ilike('email', email)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      name: data.name,
      email: data.email,
      passwordHash: data.password_hash,
      role: data.role,
      createdAt: data.created_at,
    };
  }

  async ensureAdminUser(name: string, email: string, passwordHash: string): Promise<User> {
    const existing = await this.findUserByEmail(email);
    if (existing) return existing;
    const { data, error } = await this.client
      .from('users')
      .insert({ name, email: email.toLowerCase(), password_hash: passwordHash, role: 'admin' })
      .select('*')
      .single();
    if (error || !data) throw new Error(`Erro ao criar admin no Supabase: ${error?.message}`);
    return {
      id: data.id,
      name: data.name,
      email: data.email,
      passwordHash: data.password_hash,
      role: data.role,
      createdAt: data.created_at,
    };
  }

  async listCategories(): Promise<Category[]> {
    const { data, error } = await this.client.from('categories').select('*').order('name', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      color: c.color,
      createdAt: c.created_at,
    }));
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    const { data } = await this.client.from('categories').select('*').eq('slug', slug).maybeSingle();
    if (!data) return null;
    return {
      id: data.id,
      slug: data.slug,
      name: data.name,
      description: data.description,
      color: data.color,
      createdAt: data.created_at,
    };
  }

  async listAgents(): Promise<AgentConfig[]> {
    const { data, error } = await this.client
      .from('agents')
      .select('*')
      .order('is_router', { ascending: false })
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapAgent);
  }

  async getAgentBySlug(slug: AgentSlug): Promise<AgentConfig | null> {
    const { data } = await this.client.from('agents').select('*').eq('slug', slug).maybeSingle();
    return data ? this.mapAgent(data) : null;
  }

  async updateAgent(slug: AgentSlug, input: UpdateAgentInput): Promise<AgentConfig | null> {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.specialty !== undefined) patch.specialty = input.specialty;
    if (input.description !== undefined) patch.description = input.description;
    if (input.systemInstructions !== undefined) patch.system_instructions = input.systemInstructions;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await this.client.from('agents').update(patch).eq('slug', slug).select('*').maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapAgent(data) : null;
  }

  async listKnowledge(filter?: KnowledgeFilter): Promise<KnowledgeArticle[]> {
    let query = this.client
      .from('knowledge_base')
      .select('*, categories(name)')
      .order('updated_at', { ascending: false });

    if (filter?.categorySlug) query = query.eq('category_slug', filter.categorySlug);
    if (typeof filter?.published === 'boolean') query = query.eq('published', filter.published);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    let items = (data ?? []).map(this.mapKnowledge);
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.questionOrTopic.toLowerCase().includes(q) ||
          i.officialAnswer.toLowerCase().includes(q) ||
          i.keywords.some((k) => k.toLowerCase().includes(q))
      );
    }
    return items;
  }

  async getKnowledgeById(id: string): Promise<KnowledgeArticle | null> {
    const { data } = await this.client
      .from('knowledge_base')
      .select('*, categories(name)')
      .eq('id', id)
      .maybeSingle();
    return data ? this.mapKnowledge(data) : null;
  }

  async createKnowledge(input: CreateKnowledgeInput): Promise<KnowledgeArticle> {
    const category = await this.getCategoryBySlug(input.categorySlug);
    if (!category) throw new Error(`Categoria não encontrada: ${input.categorySlug}`);
    const { data, error } = await this.client
      .from('knowledge_base')
      .insert({
        title: input.title,
        category_id: category.id,
        category_slug: category.slug,
        question_or_topic: input.questionOrTopic,
        official_answer: input.officialAnswer,
        keywords: input.keywords,
        published: input.published !== false,
        is_demo_data: Boolean(input.isDemoData),
      })
      .select('*, categories(name)')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao criar conhecimento');
    return this.mapKnowledge(data);
  }

  async updateKnowledge(id: string, input: UpdateKnowledgeInput): Promise<KnowledgeArticle | null> {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.questionOrTopic !== undefined) patch.question_or_topic = input.questionOrTopic;
    if (input.officialAnswer !== undefined) patch.official_answer = input.officialAnswer;
    if (input.keywords !== undefined) patch.keywords = input.keywords;
    if (input.published !== undefined) patch.published = input.published;
    if (input.categorySlug) {
      const cat = await this.getCategoryBySlug(input.categorySlug);
      if (!cat) throw new Error(`Categoria inválida: ${input.categorySlug}`);
      patch.category_id = cat.id;
      patch.category_slug = cat.slug;
    }

    const { data, error } = await this.client
      .from('knowledge_base')
      .update(patch)
      .eq('id', id)
      .select('*, categories(name)')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapKnowledge(data) : null;
  }

  async deleteKnowledge(id: string): Promise<boolean> {
    const { error, count } = await this.client
      .from('knowledge_base')
      .delete({ count: 'exact' })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  async createConversation(input: {
    studentName?: string | null;
    channel?: 'web' | 'whatsapp_waha' | 'api';
    subject?: string;
    createdAt?: string;
  }): Promise<Conversation> {
    const { data, error } = await this.client
      .from('conversations')
      .insert({
        student_name: input.studentName?.trim() || null,
        channel: input.channel ?? 'web',
        subject: input.subject ?? 'Atendimento Geral',
        current_agent_slug: 'generalist',
        status: 'active',
        sentiment: 'neutral',
        ...(input.createdAt ? { created_at: input.createdAt, updated_at: input.createdAt } : {}),
      })
      .select('*, agents(name)')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao criar conversa');
    return this.mapConversation(data);
  }

  async getConversationById(id: string): Promise<Conversation | null> {
    const { data } = await this.client
      .from('conversations')
      .select('*, agents(name)')
      .eq('id', id)
      .maybeSingle();
    return data ? this.mapConversation(data) : null;
  }

  async getConversationDetail(id: string): Promise<ConversationDetail | null> {
    const conversation = await this.getConversationById(id);
    if (!conversation) return null;
    const [messages, handoffs, sentiments] = await Promise.all([
      this.listMessages(id),
      this.listHandoffs(id),
      this.listSentiments(id),
    ]);
    return { conversation, messages, handoffs, sentiments };
  }

  async listConversations(filter?: ConversationFilter): Promise<Conversation[]> {
    let query = this.client
      .from('conversations')
      .select('*, agents(name)')
      .order('updated_at', { ascending: false })
      .limit(filter?.limit ?? 100);

    if (filter?.status) query = query.eq('status', filter.status);
    if (filter?.agentSlug) query = query.eq('current_agent_slug', filter.agentSlug);
    if (filter?.sentiment) query = query.eq('sentiment', filter.sentiment);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    let convs = (data ?? []).map(this.mapConversation);
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      convs = convs.filter(
        (c) =>
          c.id.toLowerCase().includes(q) ||
          (c.studentName ?? '').toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q)
      );
    }
    return convs;
  }

  async updateConversation(
    id: string,
    patch: Partial<{
      studentName: string | null;
      subject: string;
      currentAgentSlug: AgentSlug;
      status: ConversationStatus;
      sentiment: SentimentLabel;
      closedAt: string | null;
      updatedAt: string;
    }>
  ): Promise<Conversation | null> {
    const updateData: Record<string, unknown> = { updated_at: patch.updatedAt ?? new Date().toISOString() };
    if (patch.studentName !== undefined) updateData.student_name = patch.studentName;
    if (patch.subject !== undefined) updateData.subject = patch.subject;
    if (patch.currentAgentSlug !== undefined) updateData.current_agent_slug = patch.currentAgentSlug;
    if (patch.status !== undefined) updateData.status = patch.status;
    if (patch.sentiment !== undefined) updateData.sentiment = patch.sentiment;
    if (patch.closedAt !== undefined) updateData.closed_at = patch.closedAt;

    const { data, error } = await this.client
      .from('conversations')
      .update(updateData)
      .eq('id', id)
      .select('*, agents(name)')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapConversation(data) : null;
  }

  async clearAllConversations(): Promise<number> {
    const { count } = await this.client
      .from('conversations')
      .delete({ count: 'exact' })
      .neq('id', '00000000-0000-0000-0000-000000000000');
    return count ?? 0;
  }

  async addMessage(input: {
    conversationId: string;
    senderType: SenderType;
    agentSlug?: AgentSlug | null;
    agentName?: string | null;
    content: string;
    metadata?: MessageMetadata;
    createdAt?: string;
  }): Promise<Message> {
    const { data, error } = await this.client
      .from('messages')
      .insert({
        conversation_id: input.conversationId,
        sender_type: input.senderType,
        agent_slug: input.agentSlug ?? null,
        agent_name: input.agentName ?? null,
        content: input.content,
        metadata: input.metadata ?? {},
        ...(input.createdAt ? { created_at: input.createdAt } : {}),
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao salvar mensagem');

    await this.client
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', input.conversationId);

    return this.mapMessage(data);
  }

  async listMessages(conversationId: string): Promise<Message[]> {
    const { data, error } = await this.client
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapMessage);
  }

  async createHandoff(input: {
    conversationId: string;
    triggerMessageId?: string | null;
    subject: string;
    reason: string;
  }): Promise<HandoffRecord> {
    const { data, error } = await this.client
      .from('handoffs')
      .insert({
        conversation_id: input.conversationId,
        trigger_message_id: input.triggerMessageId ?? null,
        subject: input.subject,
        reason: input.reason,
        status: 'pending',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao registrar encaminhamento');
    return this.mapHandoff(data);
  }

  async listHandoffs(conversationId?: string): Promise<HandoffRecord[]> {
    let query = this.client.from('handoffs').select('*').order('created_at', { ascending: false }).limit(100);
    if (conversationId) query = query.eq('conversation_id', conversationId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map(this.mapHandoff);
  }

  async updateHandoff(
    id: string,
    patch: Partial<{ status: HandoffStatus; notes: string | null; resolvedAt: string | null }>
  ): Promise<HandoffRecord | null> {
    const updateData: Record<string, unknown> = {};
    if (patch.status !== undefined) updateData.status = patch.status;
    if (patch.notes !== undefined) updateData.notes = patch.notes;
    if (patch.resolvedAt !== undefined) updateData.resolved_at = patch.resolvedAt;
    else if (patch.status === 'resolved') updateData.resolved_at = new Date().toISOString();

    const { data, error } = await this.client.from('handoffs').update(updateData).eq('id', id).select('*').maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapHandoff(data) : null;
  }

  async createSentimentAnalysis(input: {
    conversationId: string;
    messageId?: string | null;
    sentiment: SentimentLabel;
    score: number;
    method: 'gemini' | 'heuristic';
    rationale: string;
  }): Promise<SentimentAnalysis> {
    const { data, error } = await this.client
      .from('sentiment_analyses')
      .insert({
        conversation_id: input.conversationId,
        message_id: input.messageId ?? null,
        sentiment: input.sentiment,
        score: input.score,
        method: input.method,
        rationale: input.rationale,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao salvar sentimento');
    return {
      id: data.id,
      conversationId: data.conversation_id,
      messageId: data.message_id,
      sentiment: data.sentiment,
      score: Number(data.score),
      method: data.method,
      rationale: data.rationale,
      createdAt: data.created_at,
    };
  }

  async listSentiments(conversationId: string): Promise<SentimentAnalysis[]> {
    const { data, error } = await this.client
      .from('sentiment_analyses')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((s) => ({
      id: s.id,
      conversationId: s.conversation_id,
      messageId: s.message_id,
      sentiment: s.sentiment,
      score: Number(s.score),
      method: s.method,
      rationale: s.rationale,
      createdAt: s.created_at,
    }));
  }

  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const [convsRes, msgsRes, handoffsRes, agents] = await Promise.all([
      this.client.from('conversations').select('id, subject, status, sentiment, created_at'),
      this.client.from('messages').select('id, agent_slug, sender_type'),
      this.client.from('handoffs').select('id, status'),
      this.listAgents(),
    ]);

    const convs = convsRes.data ?? [];
    const msgs = msgsRes.data ?? [];
    const handoffs = handoffsRes.data ?? [];

    const subjectCount = new Map<string, number>();
    const sentimentCount = new Map<SentimentLabel, number>([
      ['positive', 0],
      ['neutral', 0],
      ['negative', 0],
    ]);
    const dayMap = new Map<string, { conversations: number; handoffs: number }>();

    let active = 0;
    let resolved = 0;
    let awaitingHuman = 0;

    for (const c of convs) {
      if (c.status === 'active') active++;
      else if (c.status === 'resolved') resolved++;
      else if (c.status === 'awaiting_human') awaitingHuman++;

      subjectCount.set(c.subject, (subjectCount.get(c.subject) ?? 0) + 1);
      sentimentCount.set(c.sentiment as SentimentLabel, (sentimentCount.get(c.sentiment as SentimentLabel) ?? 0) + 1);

      const day = String(c.created_at).slice(0, 10);
      const entry = dayMap.get(day) ?? { conversations: 0, handoffs: 0 };
      entry.conversations += 1;
      if (c.status === 'awaiting_human') entry.handoffs += 1;
      dayMap.set(day, entry);
    }

    const agentMsgCount = new Map<string, number>();
    for (const m of msgs) {
      if (m.sender_type === 'agent' && m.agent_slug) {
        agentMsgCount.set(m.agent_slug, (agentMsgCount.get(m.agent_slug) ?? 0) + 1);
      }
    }

    return {
      totalConversations: convs.length,
      activeConversations: active,
      resolvedConversations: resolved,
      awaitingHumanConversations: awaitingHuman,
      totalMessages: msgs.length,
      pendingHandoffs: handoffs.filter((h) => h.status !== 'resolved').length,
      topSubjects: [...subjectCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([subject, count]) => ({ subject, count })),
      agentDistribution: agents.map((a) => ({
        agentSlug: a.slug,
        agentName: a.name,
        count: agentMsgCount.get(a.slug) ?? 0,
        color: a.accentColor,
      })),
      sentimentDistribution: [
        { sentiment: 'positive', label: 'Positivo', count: sentimentCount.get('positive') ?? 0 },
        { sentiment: 'neutral', label: 'Neutro', count: sentimentCount.get('neutral') ?? 0 },
        { sentiment: 'negative', label: 'Negativo', count: sentimentCount.get('negative') ?? 0 },
      ],
      recentActivityByDay: [...dayMap.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-7)
        .map(([date, v]) => ({ date, conversations: v.conversations, handoffs: v.handoffs })),
    };
  }

  private mapAgent = (a: Record<string, unknown>): AgentConfig => ({
    id: String(a.id),
    slug: String(a.slug),
    name: String(a.name),
    specialty: String(a.specialty),
    categorySlug: a.category_slug ? String(a.category_slug) : null,
    description: String(a.description),
    systemInstructions: String(a.system_instructions),
    isActive: Boolean(a.is_active),
    isRouter: Boolean(a.is_router),
    accentColor: String(a.accent_color),
    updatedAt: String(a.updated_at),
  });

  private mapKnowledge = (k: Record<string, unknown>): KnowledgeArticle => {
    const cat = k.categories as { name?: string } | null | undefined;
    return {
      id: String(k.id),
      title: String(k.title),
      categoryId: String(k.category_id),
      categorySlug: String(k.category_slug),
      categoryName: cat?.name,
      questionOrTopic: String(k.question_or_topic),
      officialAnswer: String(k.official_answer),
      keywords: Array.isArray(k.keywords) ? (k.keywords as string[]) : [],
      published: Boolean(k.published),
      isDemoData: Boolean(k.is_demo_data),
      createdAt: String(k.created_at),
      updatedAt: String(k.updated_at),
    };
  };

  private mapConversation = (c: Record<string, unknown>): Conversation => {
    const agent = c.agents as { name?: string } | null | undefined;
    return {
      id: String(c.id),
      studentId: c.student_id ? String(c.student_id) : null,
      studentName: c.student_name ? String(c.student_name) : null,
      channel: String(c.channel) as 'web' | 'whatsapp_waha' | 'api',
      subject: String(c.subject),
      currentAgentSlug: String(c.current_agent_slug),
      currentAgentName: agent?.name,
      status: String(c.status) as ConversationStatus,
      sentiment: String(c.sentiment) as SentimentLabel,
      createdAt: String(c.created_at),
      updatedAt: String(c.updated_at),
      closedAt: c.closed_at ? String(c.closed_at) : null,
    };
  };

  private mapMessage = (m: Record<string, unknown>): Message => ({
    id: String(m.id),
    conversationId: String(m.conversation_id),
    senderType: String(m.sender_type) as SenderType,
    agentSlug: m.agent_slug ? String(m.agent_slug) : null,
    agentName: m.agent_name ? String(m.agent_name) : null,
    content: String(m.content),
    metadata: (m.metadata as MessageMetadata) ?? {},
    createdAt: String(m.created_at),
  });

  private mapHandoff = (h: Record<string, unknown>): HandoffRecord => ({
    id: String(h.id),
    conversationId: String(h.conversation_id),
    triggerMessageId: h.trigger_message_id ? String(h.trigger_message_id) : null,
    subject: String(h.subject),
    reason: String(h.reason),
    status: String(h.status) as HandoffStatus,
    notes: h.notes ? String(h.notes) : null,
    createdAt: String(h.created_at),
    resolvedAt: h.resolved_at ? String(h.resolved_at) : null,
  });
}
