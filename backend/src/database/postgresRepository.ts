import crypto from 'node:crypto';
import { Pool } from 'pg';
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
import { deterministicUuid } from '../utils/security.js';

export class PostgresRepository implements DatabaseRepository {
  readonly driverName = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
    this.pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        password_hash TEXT,
        role TEXT NOT NULL CHECK (role IN ('admin', 'student')) DEFAULT 'student',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#3B82F6',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        specialty TEXT NOT NULL,
        category_slug TEXT REFERENCES categories(slug) ON DELETE SET NULL,
        description TEXT NOT NULL,
        system_instructions TEXT NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        is_router BOOLEAN NOT NULL DEFAULT FALSE,
        accent_color TEXT NOT NULL DEFAULT '#3B82F6',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS knowledge_base (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
        category_slug TEXT NOT NULL REFERENCES categories(slug) ON DELETE CASCADE,
        question_or_topic TEXT NOT NULL,
        official_answer TEXT NOT NULL,
        keywords_json TEXT NOT NULL DEFAULT '[]',
        published BOOLEAN NOT NULL DEFAULT TRUE,
        is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_pg_kb_cat ON knowledge_base(category_slug);
      CREATE INDEX IF NOT EXISTS idx_pg_kb_pub ON knowledge_base(published);

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        student_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        student_name TEXT,
        channel TEXT NOT NULL CHECK (channel IN ('web', 'whatsapp_waha', 'api')) DEFAULT 'web',
        subject TEXT NOT NULL DEFAULT 'Atendimento Geral',
        current_agent_slug TEXT NOT NULL REFERENCES agents(slug) DEFAULT 'generalist',
        status TEXT NOT NULL CHECK (status IN ('active', 'resolved', 'awaiting_human')) DEFAULT 'active',
        sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative')) DEFAULT 'neutral',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_pg_conv_status ON conversations(status);
      CREATE INDEX IF NOT EXISTS idx_pg_conv_updated ON conversations(updated_at DESC);

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        sender_type TEXT NOT NULL CHECK (sender_type IN ('student', 'agent', 'system')),
        agent_slug TEXT REFERENCES agents(slug) ON DELETE SET NULL,
        agent_name TEXT,
        content TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_pg_msg_conv ON messages(conversation_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS handoffs (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        trigger_message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
        subject TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'in_review', 'resolved')) DEFAULT 'pending',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_pg_handoff_conv ON handoffs(conversation_id);

      CREATE TABLE IF NOT EXISTS sentiment_analyses (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
        sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative')),
        score DOUBLE PRECISION NOT NULL DEFAULT 0.5,
        method TEXT NOT NULL CHECK (method IN ('gemini', 'heuristic')) DEFAULT 'heuristic',
        rationale TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_pg_sent_conv ON sentiment_analyses(conversation_id);
    `);

    await this.seedDefaults();
    logger.info('PostgreSQL database initialized');
  }

  private async seedDefaults(): Promise<void> {
    const now = new Date().toISOString();

    for (const cat of SEED_CATEGORIES) {
      await this.pool.query(
        `INSERT INTO categories (id, slug, name, description, color, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO NOTHING`,
        [crypto.randomUUID(), cat.slug, cat.name, cat.description, cat.color, now]
      );
    }

    for (const agent of SEED_AGENTS) {
      await this.pool.query(
        `INSERT INTO agents (
          id, slug, name, specialty, category_slug, description, system_instructions,
          is_active, is_router, accent_color, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (slug) DO NOTHING`,
        [
          crypto.randomUUID(),
          agent.slug,
          agent.name,
          agent.specialty,
          agent.categorySlug,
          agent.description,
          agent.systemInstructions,
          agent.isActive,
          agent.isRouter,
          agent.accentColor,
          now,
        ]
      );
    }

    const { rows: countRows } = await this.pool.query('SELECT COUNT(*)::int AS total FROM knowledge_base');
    if ((countRows[0]?.total ?? 0) === 0) {
      const { rows: catRows } = await this.pool.query('SELECT id, slug FROM categories');
      const catMap = new Map<string, string>(catRows.map((r) => [String(r.slug), String(r.id)]));

      for (const item of SEED_KNOWLEDGE_BASE) {
        const categoryId = catMap.get(item.categorySlug);
        if (!categoryId) continue;
        await this.pool.query(
          `INSERT INTO knowledge_base (
            id, title, category_id, category_slug, question_or_topic, official_answer,
            keywords_json, published, is_demo_data, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT (id) DO NOTHING`,
          [
            deterministicUuid(`kb:${item.categorySlug}:${item.title}`),
            item.title,
            categoryId,
            item.categorySlug,
            item.questionOrTopic,
            item.officialAnswer,
            JSON.stringify(item.keywords),
            item.published,
            item.isDemoData,
            now,
            now,
          ]
        );
      }
      logger.info('Seeded PostgreSQL knowledge base', { count: SEED_KNOWLEDGE_BASE.length });
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1', [email]);
    return rows[0] ? this.mapUser(rows[0]) : null;
  }

  async ensureAdminUser(name: string, email: string, passwordHash: string): Promise<User> {
    const existing = await this.findUserByEmail(email);
    if (existing) return existing;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO users (id, name, email, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, 'admin', $5)
       ON CONFLICT (email) DO NOTHING`,
      [id, name, email.toLowerCase(), passwordHash, now]
    );
    const created = await this.findUserByEmail(email);
    return created ?? { id, name, email: email.toLowerCase(), passwordHash, role: 'admin', createdAt: now };
  }

  async listCategories(): Promise<Category[]> {
    const { rows } = await this.pool.query('SELECT * FROM categories ORDER BY name ASC');
    return rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: String(r.description),
      color: String(r.color),
      createdAt: this.toIso(r.created_at),
    }));
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    const { rows } = await this.pool.query('SELECT * FROM categories WHERE slug = $1 LIMIT 1', [slug]);
    const r = rows[0];
    if (!r) return null;
    return {
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: String(r.description),
      color: String(r.color),
      createdAt: this.toIso(r.created_at),
    };
  }

  async listAgents(): Promise<AgentConfig[]> {
    const { rows } = await this.pool.query('SELECT * FROM agents ORDER BY is_router DESC, name ASC');
    return rows.map((r) => this.mapAgent(r));
  }

  async getAgentBySlug(slug: AgentSlug): Promise<AgentConfig | null> {
    const { rows } = await this.pool.query('SELECT * FROM agents WHERE slug = $1 LIMIT 1', [slug]);
    return rows[0] ? this.mapAgent(rows[0]) : null;
  }

  async updateAgent(slug: AgentSlug, input: UpdateAgentInput): Promise<AgentConfig | null> {
    const current = await this.getAgentBySlug(slug);
    if (!current) return null;
    const now = new Date().toISOString();
    await this.pool.query(
      `UPDATE agents SET
        name = $1, specialty = $2, description = $3, system_instructions = $4, is_active = $5, updated_at = $6
       WHERE slug = $7`,
      [
        input.name ?? current.name,
        input.specialty ?? current.specialty,
        input.description ?? current.description,
        input.systemInstructions ?? current.systemInstructions,
        typeof input.isActive === 'boolean' ? input.isActive : current.isActive,
        now,
        slug,
      ]
    );
    return this.getAgentBySlug(slug);
  }

  async listKnowledge(filter?: KnowledgeFilter): Promise<KnowledgeArticle[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.categorySlug) {
      params.push(filter.categorySlug);
      conditions.push(`kb.category_slug = $${params.length}`);
    }
    if (typeof filter?.published === 'boolean') {
      params.push(filter.published);
      conditions.push(`kb.published = $${params.length}`);
    }
    if (filter?.search && filter.search.trim()) {
      params.push(`%${filter.search.trim().toLowerCase()}%`);
      const idx = params.length;
      conditions.push(
        `(lower(kb.title) LIKE $${idx} OR lower(kb.question_or_topic) LIKE $${idx} OR lower(kb.official_answer) LIKE $${idx} OR lower(kb.keywords_json) LIKE $${idx})`
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query(
      `SELECT kb.*, c.name AS category_name
       FROM knowledge_base kb
       LEFT JOIN categories c ON c.id = kb.category_id
       ${where}
       ORDER BY kb.updated_at DESC`,
      params
    );
    return rows.map((r) => this.mapKnowledge(r));
  }

  async getKnowledgeById(id: string): Promise<KnowledgeArticle | null> {
    const { rows } = await this.pool.query(
      `SELECT kb.*, c.name AS category_name
       FROM knowledge_base kb
       LEFT JOIN categories c ON c.id = kb.category_id
       WHERE kb.id = $1 LIMIT 1`,
      [id]
    );
    return rows[0] ? this.mapKnowledge(rows[0]) : null;
  }

  async createKnowledge(input: CreateKnowledgeInput): Promise<KnowledgeArticle> {
    const category = await this.getCategoryBySlug(input.categorySlug);
    if (!category) throw new Error(`Categoria não encontrada: ${input.categorySlug}`);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO knowledge_base (
        id, title, category_id, category_slug, question_or_topic, official_answer,
        keywords_json, published, is_demo_data, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        input.title,
        category.id,
        category.slug,
        input.questionOrTopic,
        input.officialAnswer,
        JSON.stringify(input.keywords),
        input.published !== false,
        Boolean(input.isDemoData),
        now,
        now,
      ]
    );
    const created = await this.getKnowledgeById(id);
    if (!created) throw new Error('Falha ao recuperar artigo recém-criado');
    return created;
  }

  async updateKnowledge(id: string, input: UpdateKnowledgeInput): Promise<KnowledgeArticle | null> {
    const current = await this.getKnowledgeById(id);
    if (!current) return null;

    let categoryId = current.categoryId;
    let categorySlug = current.categorySlug;
    if (input.categorySlug && input.categorySlug !== current.categorySlug) {
      const cat = await this.getCategoryBySlug(input.categorySlug);
      if (!cat) throw new Error(`Categoria inválida: ${input.categorySlug}`);
      categoryId = cat.id;
      categorySlug = cat.slug;
    }

    const now = new Date().toISOString();
    await this.pool.query(
      `UPDATE knowledge_base SET
        title = $1, category_id = $2, category_slug = $3, question_or_topic = $4,
        official_answer = $5, keywords_json = $6, published = $7, updated_at = $8
       WHERE id = $9`,
      [
        input.title ?? current.title,
        categoryId,
        categorySlug,
        input.questionOrTopic ?? current.questionOrTopic,
        input.officialAnswer ?? current.officialAnswer,
        JSON.stringify(input.keywords ?? current.keywords),
        typeof input.published === 'boolean' ? input.published : current.published,
        now,
        id,
      ]
    );
    return this.getKnowledgeById(id);
  }

  async deleteKnowledge(id: string): Promise<boolean> {
    const res = await this.pool.query('DELETE FROM knowledge_base WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async createConversation(input: {
    studentName?: string | null;
    channel?: 'web' | 'whatsapp_waha' | 'api';
    subject?: string;
    createdAt?: string;
  }): Promise<Conversation> {
    const id = crypto.randomUUID();
    const now = input.createdAt ?? new Date().toISOString();
    await this.pool.query(
      `INSERT INTO conversations (
        id, student_id, student_name, channel, subject, current_agent_slug, status, sentiment, created_at, updated_at
      ) VALUES ($1, NULL, $2, $3, $4, 'generalist', 'active', 'neutral', $5, $6)`,
      [id, input.studentName?.trim() || null, input.channel ?? 'web', input.subject ?? 'Atendimento Geral', now, now]
    );
    const created = await this.getConversationById(id);
    if (!created) throw new Error('Falha ao criar conversa');
    return created;
  }

  async getConversationById(id: string): Promise<Conversation | null> {
    const { rows } = await this.pool.query(
      `SELECT c.*, a.name AS current_agent_name,
        (SELECT COUNT(*)::int FROM messages m WHERE m.conversation_id = c.id) AS message_count,
        (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_preview
       FROM conversations c
       LEFT JOIN agents a ON a.slug = c.current_agent_slug
       WHERE c.id = $1 LIMIT 1`,
      [id]
    );
    return rows[0] ? this.mapConversation(rows[0]) : null;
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
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.status) {
      params.push(filter.status);
      conditions.push(`c.status = $${params.length}`);
    }
    if (filter?.agentSlug) {
      params.push(filter.agentSlug);
      conditions.push(`c.current_agent_slug = $${params.length}`);
    }
    if (filter?.sentiment) {
      params.push(filter.sentiment);
      conditions.push(`c.sentiment = $${params.length}`);
    }
    if (filter?.search && filter.search.trim()) {
      params.push(`%${filter.search.trim().toLowerCase()}%`);
      const idx = params.length;
      conditions.push(
        `(lower(c.id) LIKE $${idx} OR lower(coalesce(c.student_name, '')) LIKE $${idx} OR lower(c.subject) LIKE $${idx})`
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(Math.max(1, filter?.limit ?? 100), 200);
    params.push(limit);

    const { rows } = await this.pool.query(
      `SELECT c.*, a.name AS current_agent_name,
        (SELECT COUNT(*)::int FROM messages m WHERE m.conversation_id = c.id) AS message_count,
        (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_preview
       FROM conversations c
       LEFT JOIN agents a ON a.slug = c.current_agent_slug
       ${where}
       ORDER BY c.updated_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows.map((r) => this.mapConversation(r));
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
    const current = await this.getConversationById(id);
    if (!current) return null;
    const now = patch.updatedAt ?? new Date().toISOString();

    await this.pool.query(
      `UPDATE conversations SET
        student_name = $1, subject = $2, current_agent_slug = $3, status = $4, sentiment = $5, updated_at = $6, closed_at = $7
       WHERE id = $8`,
      [
        patch.studentName !== undefined ? patch.studentName : current.studentName,
        patch.subject ?? current.subject,
        patch.currentAgentSlug ?? current.currentAgentSlug,
        patch.status ?? current.status,
        patch.sentiment ?? current.sentiment,
        now,
        patch.closedAt !== undefined ? patch.closedAt : current.closedAt,
        id,
      ]
    );
    return this.getConversationById(id);
  }

  async clearAllConversations(): Promise<number> {
    await this.pool.query('DELETE FROM sentiment_analyses');
    await this.pool.query('DELETE FROM handoffs');
    await this.pool.query('DELETE FROM messages');
    const res = await this.pool.query('DELETE FROM conversations');
    return res.rowCount ?? 0;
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
    const id = crypto.randomUUID();
    const now = input.createdAt ?? new Date().toISOString();
    await this.pool.query(
      `INSERT INTO messages (
        id, conversation_id, sender_type, agent_slug, agent_name, content, metadata_json, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        input.conversationId,
        input.senderType,
        input.agentSlug ?? null,
        input.agentName ?? null,
        input.content,
        JSON.stringify(input.metadata ?? {}),
        now,
      ]
    );

    await this.pool.query('UPDATE conversations SET updated_at = $1 WHERE id = $2', [now, input.conversationId]);

    return {
      id,
      conversationId: input.conversationId,
      senderType: input.senderType,
      agentSlug: input.agentSlug ?? null,
      agentName: input.agentName ?? null,
      content: input.content,
      metadata: input.metadata ?? {},
      createdAt: now,
    };
  }

  async listMessages(conversationId: string): Promise<Message[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conversationId]
    );
    return rows.map((r) => this.mapMessage(r));
  }

  async createHandoff(input: {
    conversationId: string;
    triggerMessageId?: string | null;
    subject: string;
    reason: string;
  }): Promise<HandoffRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO handoffs (
        id, conversation_id, trigger_message_id, subject, reason, status, notes, created_at, resolved_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending', NULL, $6, NULL)`,
      [id, input.conversationId, input.triggerMessageId ?? null, input.subject, input.reason, now]
    );
    return {
      id,
      conversationId: input.conversationId,
      triggerMessageId: input.triggerMessageId ?? null,
      subject: input.subject,
      reason: input.reason,
      status: 'pending',
      notes: null,
      createdAt: now,
      resolvedAt: null,
    };
  }

  async listHandoffs(conversationId?: string): Promise<HandoffRecord[]> {
    const { rows } = conversationId
      ? await this.pool.query('SELECT * FROM handoffs WHERE conversation_id = $1 ORDER BY created_at DESC', [
          conversationId,
        ])
      : await this.pool.query('SELECT * FROM handoffs ORDER BY created_at DESC LIMIT 100');

    return rows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      triggerMessageId: r.trigger_message_id ? String(r.trigger_message_id) : null,
      subject: String(r.subject),
      reason: String(r.reason),
      status: String(r.status) as HandoffStatus,
      notes: r.notes ? String(r.notes) : null,
      createdAt: this.toIso(r.created_at),
      resolvedAt: r.resolved_at ? this.toIso(r.resolved_at) : null,
    }));
  }

  async updateHandoff(
    id: string,
    patch: Partial<{ status: HandoffStatus; notes: string | null; resolvedAt: string | null }>
  ): Promise<HandoffRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM handoffs WHERE id = $1 LIMIT 1', [id]);
    const row = rows[0];
    if (!row) return null;

    const status = patch.status ?? (String(row.status) as HandoffStatus);
    const notes = patch.notes !== undefined ? patch.notes : row.notes ? String(row.notes) : null;
    const resolvedAt =
      patch.resolvedAt !== undefined
        ? patch.resolvedAt
        : status === 'resolved'
          ? new Date().toISOString()
          : row.resolved_at
            ? this.toIso(row.resolved_at)
            : null;

    await this.pool.query('UPDATE handoffs SET status = $1, notes = $2, resolved_at = $3 WHERE id = $4', [
      status,
      notes,
      resolvedAt,
      id,
    ]);

    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      triggerMessageId: row.trigger_message_id ? String(row.trigger_message_id) : null,
      subject: String(row.subject),
      reason: String(row.reason),
      status,
      notes,
      createdAt: this.toIso(row.created_at),
      resolvedAt,
    };
  }

  async createSentimentAnalysis(input: {
    conversationId: string;
    messageId?: string | null;
    sentiment: SentimentLabel;
    score: number;
    method: 'gemini' | 'heuristic';
    rationale: string;
  }): Promise<SentimentAnalysis> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO sentiment_analyses (
        id, conversation_id, message_id, sentiment, score, method, rationale, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, input.conversationId, input.messageId ?? null, input.sentiment, input.score, input.method, input.rationale, now]
    );
    return {
      id,
      conversationId: input.conversationId,
      messageId: input.messageId ?? null,
      sentiment: input.sentiment,
      score: input.score,
      method: input.method,
      rationale: input.rationale,
      createdAt: now,
    };
  }

  async listSentiments(conversationId: string): Promise<SentimentAnalysis[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM sentiment_analyses WHERE conversation_id = $1 ORDER BY created_at DESC',
      [conversationId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      messageId: r.message_id ? String(r.message_id) : null,
      sentiment: String(r.sentiment) as SentimentLabel,
      score: Number(r.score),
      method: String(r.method) as 'gemini' | 'heuristic',
      rationale: String(r.rationale),
      createdAt: this.toIso(r.created_at),
    }));
  }

  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const [countsRes, msgRes, handoffRes, subjectsRes, agentsRes, sentRes, dailyRes] = await Promise.all([
      this.pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0)::int AS active_count,
          COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0)::int AS resolved_count,
          COALESCE(SUM(CASE WHEN status = 'awaiting_human' THEN 1 ELSE 0 END), 0)::int AS awaiting_human_count
        FROM conversations
      `),
      this.pool.query('SELECT COUNT(*)::int AS total FROM messages'),
      this.pool.query("SELECT COUNT(*)::int AS total FROM handoffs WHERE status != 'resolved'"),
      this.pool.query(`
        SELECT subject, COUNT(*)::int AS count
        FROM conversations
        GROUP BY subject
        ORDER BY count DESC
        LIMIT 6
      `),
      this.pool.query(`
        SELECT a.slug AS agent_slug, a.name AS agent_name, a.accent_color AS color,
          COUNT(m.id)::int AS count
        FROM agents a
        LEFT JOIN messages m ON m.agent_slug = a.slug AND m.sender_type = 'agent'
        GROUP BY a.slug, a.name, a.accent_color
        ORDER BY count DESC
      `),
      this.pool.query(`
        SELECT sentiment, COUNT(*)::int AS count
        FROM conversations
        GROUP BY sentiment
      `),
      this.pool.query(`
        SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
          COUNT(*)::int AS conversations,
          COALESCE(SUM(CASE WHEN status = 'awaiting_human' THEN 1 ELSE 0 END), 0)::int AS handoffs
        FROM conversations
        GROUP BY 1
        ORDER BY 1 DESC
        LIMIT 7
      `),
    ]);

    const c = countsRes.rows[0] ?? {};
    const sentimentMap = new Map<SentimentLabel, number>([
      ['positive', 0],
      ['neutral', 0],
      ['negative', 0],
    ]);
    for (const row of sentRes.rows) {
      sentimentMap.set(row.sentiment as SentimentLabel, Number(row.count));
    }

    return {
      totalConversations: Number(c.total ?? 0),
      activeConversations: Number(c.active_count ?? 0),
      resolvedConversations: Number(c.resolved_count ?? 0),
      awaitingHumanConversations: Number(c.awaiting_human_count ?? 0),
      totalMessages: Number(msgRes.rows[0]?.total ?? 0),
      pendingHandoffs: Number(handoffRes.rows[0]?.total ?? 0),
      topSubjects: subjectsRes.rows.map((r) => ({ subject: String(r.subject), count: Number(r.count) })),
      agentDistribution: agentsRes.rows.map((r) => ({
        agentSlug: String(r.agent_slug),
        agentName: String(r.agent_name),
        count: Number(r.count),
        color: String(r.color),
      })),
      sentimentDistribution: [
        { sentiment: 'positive', label: 'Positivo', count: sentimentMap.get('positive') ?? 0 },
        { sentiment: 'neutral', label: 'Neutro', count: sentimentMap.get('neutral') ?? 0 },
        { sentiment: 'negative', label: 'Negativo', count: sentimentMap.get('negative') ?? 0 },
      ],
      recentActivityByDay: dailyRes.rows
        .reverse()
        .map((r) => ({
          date: String(r.date),
          conversations: Number(r.conversations),
          handoffs: Number(r.handoffs),
        })),
    };
  }

  private toIso(v: unknown): string {
    if (v instanceof Date) return v.toISOString();
    return String(v);
  }

  private mapUser(r: Record<string, unknown>): User {
    return {
      id: String(r.id),
      name: String(r.name),
      email: r.email ? String(r.email) : null,
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      role: String(r.role) as 'admin' | 'student',
      createdAt: this.toIso(r.created_at),
    };
  }

  private mapAgent(r: Record<string, unknown>): AgentConfig {
    return {
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      specialty: String(r.specialty),
      categorySlug: r.category_slug ? String(r.category_slug) : null,
      description: String(r.description),
      systemInstructions: String(r.system_instructions),
      isActive: Boolean(r.is_active),
      isRouter: Boolean(r.is_router),
      accentColor: String(r.accent_color),
      updatedAt: this.toIso(r.updated_at),
    };
  }

  private mapKnowledge(r: Record<string, unknown>): KnowledgeArticle {
    let keywords: string[] = [];
    try {
      keywords = JSON.parse(String(r.keywords_json || '[]'));
    } catch {
      keywords = [];
    }
    return {
      id: String(r.id),
      title: String(r.title),
      categoryId: String(r.category_id),
      categorySlug: String(r.category_slug),
      categoryName: r.category_name ? String(r.category_name) : undefined,
      questionOrTopic: String(r.question_or_topic),
      officialAnswer: String(r.official_answer),
      keywords,
      published: Boolean(r.published),
      isDemoData: Boolean(r.is_demo_data),
      createdAt: this.toIso(r.created_at),
      updatedAt: this.toIso(r.updated_at),
    };
  }

  private mapConversation(r: Record<string, unknown>): Conversation {
    return {
      id: String(r.id),
      studentId: r.student_id ? String(r.student_id) : null,
      studentName: r.student_name ? String(r.student_name) : null,
      channel: String(r.channel) as 'web' | 'whatsapp_waha' | 'api',
      subject: String(r.subject),
      currentAgentSlug: String(r.current_agent_slug),
      currentAgentName: r.current_agent_name ? String(r.current_agent_name) : undefined,
      status: String(r.status) as ConversationStatus,
      sentiment: String(r.sentiment) as SentimentLabel,
      messageCount: r.message_count !== undefined ? Number(r.message_count) : undefined,
      lastMessagePreview: r.last_message_preview ? String(r.last_message_preview) : undefined,
      createdAt: this.toIso(r.created_at),
      updatedAt: this.toIso(r.updated_at),
      closedAt: r.closed_at ? this.toIso(r.closed_at) : null,
    };
  }

  private mapMessage(r: Record<string, unknown>): Message {
    let metadata: MessageMetadata = {};
    try {
      metadata = JSON.parse(String(r.metadata_json || '{}'));
    } catch {
      metadata = {};
    }
    return {
      id: String(r.id),
      conversationId: String(r.conversation_id),
      senderType: String(r.sender_type) as SenderType,
      agentSlug: r.agent_slug ? String(r.agent_slug) : null,
      agentName: r.agent_name ? String(r.agent_name) : null,
      content: String(r.content),
      metadata,
      createdAt: this.toIso(r.created_at),
    };
  }
}
