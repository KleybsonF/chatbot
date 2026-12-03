import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

export class SqliteRepository implements DatabaseRepository {
  readonly driverName = 'sqlite' as const;
  private db!: DatabaseSync;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    if (this.dbPath !== ':memory:') {
      const dir = path.dirname(path.resolve(this.dbPath));
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        password_hash TEXT,
        role TEXT NOT NULL CHECK (role IN ('admin', 'student')) DEFAULT 'student',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#3B82F6',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        specialty TEXT NOT NULL,
        category_slug TEXT,
        description TEXT NOT NULL,
        system_instructions TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        is_router INTEGER NOT NULL DEFAULT 0,
        accent_color TEXT NOT NULL DEFAULT '#3B82F6',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (category_slug) REFERENCES categories(slug) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS knowledge_base (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category_id TEXT NOT NULL,
        category_slug TEXT NOT NULL,
        question_or_topic TEXT NOT NULL,
        official_answer TEXT NOT NULL,
        keywords_json TEXT NOT NULL DEFAULT '[]',
        published INTEGER NOT NULL DEFAULT 1,
        is_demo_data INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
        FOREIGN KEY (category_slug) REFERENCES categories(slug) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_kb_cat_slug ON knowledge_base(category_slug);
      CREATE INDEX IF NOT EXISTS idx_kb_published ON knowledge_base(published);

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        student_id TEXT,
        student_name TEXT,
        channel TEXT NOT NULL CHECK (channel IN ('web', 'whatsapp_waha', 'api')) DEFAULT 'web',
        subject TEXT NOT NULL DEFAULT 'Atendimento Geral',
        current_agent_slug TEXT NOT NULL DEFAULT 'generalist',
        status TEXT NOT NULL CHECK (status IN ('active', 'resolved', 'awaiting_human')) DEFAULT 'active',
        sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative')) DEFAULT 'neutral',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        closed_at TEXT,
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (current_agent_slug) REFERENCES agents(slug)
      );

      CREATE INDEX IF NOT EXISTS idx_conv_status ON conversations(status);
      CREATE INDEX IF NOT EXISTS idx_conv_updated ON conversations(updated_at DESC);

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        sender_type TEXT NOT NULL CHECK (sender_type IN ('student', 'agent', 'system')),
        agent_slug TEXT,
        agent_name TEXT,
        content TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (agent_slug) REFERENCES agents(slug) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS handoffs (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        trigger_message_id TEXT,
        subject TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'in_review', 'resolved')) DEFAULT 'pending',
        notes TEXT,
        created_at TEXT NOT NULL,
        resolved_at TEXT,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (trigger_message_id) REFERENCES messages(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_handoff_conv ON handoffs(conversation_id);
      CREATE INDEX IF NOT EXISTS idx_handoff_status ON handoffs(status);

      CREATE TABLE IF NOT EXISTS sentiment_analyses (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        message_id TEXT,
        sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative')),
        score REAL NOT NULL DEFAULT 0.5,
        method TEXT NOT NULL CHECK (method IN ('gemini', 'heuristic')) DEFAULT 'heuristic',
        rationale TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sent_conv ON sentiment_analyses(conversation_id);
    `);

    this.seedDefaults();
    logger.info('SQLite database initialized', { dbPath: this.dbPath });
  }

  private seedDefaults(): void {
    const now = new Date().toISOString();

    const insertCat = this.db.prepare(`
      INSERT OR IGNORE INTO categories (id, slug, name, description, color, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const cat of SEED_CATEGORIES) {
      insertCat.run(crypto.randomUUID(), cat.slug, cat.name, cat.description, cat.color, now);
    }

    const insertAgent = this.db.prepare(`
      INSERT OR IGNORE INTO agents (
        id, slug, name, specialty, category_slug, description, system_instructions,
        is_active, is_router, accent_color, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const agent of SEED_AGENTS) {
      insertAgent.run(
        crypto.randomUUID(),
        agent.slug,
        agent.name,
        agent.specialty,
        agent.categorySlug,
        agent.description,
        agent.systemInstructions,
        agent.isActive ? 1 : 0,
        agent.isRouter ? 1 : 0,
        agent.accentColor,
        now
      );
    }

    const demoCountRow = this.db
      .prepare('SELECT COUNT(*) as total FROM knowledge_base WHERE is_demo_data = 1')
      .get() as { total: number };
    const stalePrefixRow = this.db
      .prepare("SELECT COUNT(*) as total FROM knowledge_base WHERE is_demo_data = 1 AND official_answer LIKE '[Base de Demonstra%'")
      .get() as { total: number };
    const totalCountRow = this.db
      .prepare('SELECT COUNT(*) as total FROM knowledge_base')
      .get() as { total: number };

    // Popula na primeira execução ou sincroniza automaticamente a base demo quando atualizada
    if (
      totalCountRow.total === 0 ||
      (demoCountRow.total > 0 && (demoCountRow.total < SEED_KNOWLEDGE_BASE.length || stalePrefixRow.total > 0))
    ) {
      if (demoCountRow.total > 0) {
        this.db.prepare('DELETE FROM knowledge_base WHERE is_demo_data = 1').run();
      }
      const catRows = this.db.prepare('SELECT id, slug FROM categories').all() as Array<{ id: string; slug: string }>;
      const catMap = new Map(catRows.map((c) => [c.slug, c.id]));

      const insertKb = this.db.prepare(`
        INSERT OR IGNORE INTO knowledge_base (
          id, title, category_id, category_slug, question_or_topic, official_answer,
          keywords_json, published, is_demo_data, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of SEED_KNOWLEDGE_BASE) {
        const categoryId = catMap.get(item.categorySlug);
        if (!categoryId) continue;
        insertKb.run(
          deterministicUuid(`kb:${item.categorySlug}:${item.title}`),
          item.title,
          categoryId,
          item.categorySlug,
          item.questionOrTopic,
          item.officialAnswer,
          JSON.stringify(item.keywords),
          item.published ? 1 : 0,
          item.isDemoData ? 1 : 0,
          now,
          now
        );
      }
      logger.info('Synced demo knowledge base entries', { count: SEED_KNOWLEDGE_BASE.length });
    }
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE lower(email) = lower(?) LIMIT 1')
      .get(email) as Record<string, unknown> | undefined;
    return row ? this.mapUser(row) : null;
  }

  async ensureAdminUser(name: string, email: string, passwordHash: string): Promise<User> {
    const existing = await this.findUserByEmail(email);
    if (existing) return existing;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, name, email.toLowerCase(), passwordHash, 'admin', now);
    return { id, name, email: email.toLowerCase(), passwordHash, role: 'admin', createdAt: now };
  }

  async listCategories(): Promise<Category[]> {
    const rows = this.db.prepare('SELECT * FROM categories ORDER BY name ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: String(r.description),
      color: String(r.color),
      createdAt: String(r.created_at),
    }));
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    const row = this.db.prepare('SELECT * FROM categories WHERE slug = ? LIMIT 1').get(slug) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      slug: String(row.slug),
      name: String(row.name),
      description: String(row.description),
      color: String(row.color),
      createdAt: String(row.created_at),
    };
  }

  async listAgents(): Promise<AgentConfig[]> {
    const rows = this.db
      .prepare('SELECT * FROM agents ORDER BY is_router DESC, name ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAgent(r));
  }

  async getAgentBySlug(slug: AgentSlug): Promise<AgentConfig | null> {
    const row = this.db.prepare('SELECT * FROM agents WHERE slug = ? LIMIT 1').get(slug) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapAgent(row) : null;
  }

  async updateAgent(slug: AgentSlug, input: UpdateAgentInput): Promise<AgentConfig | null> {
    const current = await this.getAgentBySlug(slug);
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE agents SET
          name = ?, specialty = ?, description = ?, system_instructions = ?, is_active = ?, updated_at = ?
         WHERE slug = ?`
      )
      .run(
        input.name ?? current.name,
        input.specialty ?? current.specialty,
        input.description ?? current.description,
        input.systemInstructions ?? current.systemInstructions,
        typeof input.isActive === 'boolean' ? (input.isActive ? 1 : 0) : current.isActive ? 1 : 0,
        now,
        slug
      );
    return this.getAgentBySlug(slug);
  }

  async listKnowledge(filter?: KnowledgeFilter): Promise<KnowledgeArticle[]> {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filter?.categorySlug) {
      conditions.push('kb.category_slug = ?');
      params.push(filter.categorySlug);
    }
    if (typeof filter?.published === 'boolean') {
      conditions.push('kb.published = ?');
      params.push(filter.published ? 1 : 0);
    }
    if (filter?.search && filter.search.trim()) {
      const term = `%${filter.search.trim().toLowerCase()}%`;
      conditions.push(
        '(lower(kb.title) LIKE ? OR lower(kb.question_or_topic) LIKE ? OR lower(kb.official_answer) LIKE ? OR lower(kb.keywords_json) LIKE ?)'
      );
      params.push(term, term, term, term);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT kb.*, c.name AS category_name
         FROM knowledge_base kb
         LEFT JOIN categories c ON c.id = kb.category_id
         ${where}
         ORDER BY kb.updated_at DESC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => this.mapKnowledge(r));
  }

  async getKnowledgeById(id: string): Promise<KnowledgeArticle | null> {
    const row = this.db
      .prepare(
        `SELECT kb.*, c.name AS category_name
         FROM knowledge_base kb
         LEFT JOIN categories c ON c.id = kb.category_id
         WHERE kb.id = ? LIMIT 1`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapKnowledge(row) : null;
  }

  async createKnowledge(input: CreateKnowledgeInput): Promise<KnowledgeArticle> {
    const category = await this.getCategoryBySlug(input.categorySlug);
    if (!category) {
      throw new Error(`Categoria não encontrada: ${input.categorySlug}`);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO knowledge_base (
          id, title, category_id, category_slug, question_or_topic, official_answer,
          keywords_json, published, is_demo_data, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title,
        category.id,
        category.slug,
        input.questionOrTopic,
        input.officialAnswer,
        JSON.stringify(input.keywords),
        input.published !== false ? 1 : 0,
        input.isDemoData ? 1 : 0,
        now,
        now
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
    this.db
      .prepare(
        `UPDATE knowledge_base SET
          title = ?, category_id = ?, category_slug = ?, question_or_topic = ?,
          official_answer = ?, keywords_json = ?, published = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.title ?? current.title,
        categoryId,
        categorySlug,
        input.questionOrTopic ?? current.questionOrTopic,
        input.officialAnswer ?? current.officialAnswer,
        JSON.stringify(input.keywords ?? current.keywords),
        typeof input.published === 'boolean' ? (input.published ? 1 : 0) : current.published ? 1 : 0,
        now,
        id
      );

    return this.getKnowledgeById(id);
  }

  async deleteKnowledge(id: string): Promise<boolean> {
    const result = this.db.prepare('DELETE FROM knowledge_base WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  async createConversation(input: {
    studentName?: string | null;
    channel?: 'web' | 'whatsapp_waha' | 'api';
    subject?: string;
    createdAt?: string;
  }): Promise<Conversation> {
    const id = crypto.randomUUID();
    const now = input.createdAt ?? new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO conversations (
          id, student_id, student_name, channel, subject, current_agent_slug, status, sentiment, created_at, updated_at
        ) VALUES (?, NULL, ?, ?, ?, 'generalist', 'active', 'neutral', ?, ?)`
      )
      .run(id, input.studentName?.trim() || null, input.channel ?? 'web', input.subject ?? 'Atendimento Geral', now, now);

    const created = await this.getConversationById(id);
    if (!created) throw new Error('Falha ao criar conversa');
    return created;
  }

  async getConversationById(id: string): Promise<Conversation | null> {
    const row = this.db
      .prepare(
        `SELECT c.*, a.name AS current_agent_name,
          (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
          (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_preview
         FROM conversations c
         LEFT JOIN agents a ON a.slug = c.current_agent_slug
         WHERE c.id = ? LIMIT 1`
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapConversation(row) : null;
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
    const params: Array<string | number> = [];

    if (filter?.status) {
      conditions.push('c.status = ?');
      params.push(filter.status);
    }
    if (filter?.agentSlug) {
      conditions.push('c.current_agent_slug = ?');
      params.push(filter.agentSlug);
    }
    if (filter?.sentiment) {
      conditions.push('c.sentiment = ?');
      params.push(filter.sentiment);
    }
    if (filter?.search && filter.search.trim()) {
      const term = `%${filter.search.trim().toLowerCase()}%`;
      conditions.push('(lower(c.id) LIKE ? OR lower(coalesce(c.student_name, \'\')) LIKE ? OR lower(c.subject) LIKE ?)');
      params.push(term, term, term);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = filter?.limit ? `LIMIT ${Math.min(Math.max(1, filter.limit), 200)}` : 'LIMIT 100';

    const rows = this.db
      .prepare(
        `SELECT c.*, a.name AS current_agent_name,
          (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
          (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_preview
         FROM conversations c
         LEFT JOIN agents a ON a.slug = c.current_agent_slug
         ${where}
         ORDER BY c.updated_at DESC
         ${limit}`
      )
      .all(...params) as Array<Record<string, unknown>>;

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

    this.db
      .prepare(
        `UPDATE conversations SET
          student_name = ?, subject = ?, current_agent_slug = ?, status = ?, sentiment = ?, updated_at = ?, closed_at = ?
         WHERE id = ?`
      )
      .run(
        patch.studentName !== undefined ? patch.studentName : current.studentName,
        patch.subject ?? current.subject,
        patch.currentAgentSlug ?? current.currentAgentSlug,
        patch.status ?? current.status,
        patch.sentiment ?? current.sentiment,
        now,
        patch.closedAt !== undefined ? patch.closedAt : current.closedAt,
        id
      );

    return this.getConversationById(id);
  }

  async clearAllConversations(): Promise<number> {
    this.db.prepare('DELETE FROM sentiment_analyses').run();
    this.db.prepare('DELETE FROM handoffs').run();
    this.db.prepare('DELETE FROM messages').run();
    const res = this.db.prepare('DELETE FROM conversations').run();
    return Number(res.changes);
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
    this.db
      .prepare(
        `INSERT INTO messages (
          id, conversation_id, sender_type, agent_slug, agent_name, content, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.conversationId,
        input.senderType,
        input.agentSlug ?? null,
        input.agentName ?? null,
        input.content,
        JSON.stringify(input.metadata ?? {}),
        now
      );

    this.db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, input.conversationId);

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
    const rows = this.db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(conversationId) as Array<Record<string, unknown>>;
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
    this.db
      .prepare(
        `INSERT INTO handoffs (
          id, conversation_id, trigger_message_id, subject, reason, status, notes, created_at, resolved_at
        ) VALUES (?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
      )
      .run(id, input.conversationId, input.triggerMessageId ?? null, input.subject, input.reason, now);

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
    const rows = conversationId
      ? (this.db
          .prepare('SELECT * FROM handoffs WHERE conversation_id = ? ORDER BY created_at DESC')
          .all(conversationId) as Array<Record<string, unknown>>)
      : (this.db.prepare('SELECT * FROM handoffs ORDER BY created_at DESC LIMIT 100').all() as Array<
          Record<string, unknown>
        >);

    return rows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      triggerMessageId: r.trigger_message_id ? String(r.trigger_message_id) : null,
      subject: String(r.subject),
      reason: String(r.reason),
      status: String(r.status) as HandoffStatus,
      notes: r.notes ? String(r.notes) : null,
      createdAt: String(r.created_at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    }));
  }

  async updateHandoff(
    id: string,
    patch: Partial<{ status: HandoffStatus; notes: string | null; resolvedAt: string | null }>
  ): Promise<HandoffRecord | null> {
    const row = this.db.prepare('SELECT * FROM handoffs WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;

    const status = patch.status ?? (String(row.status) as HandoffStatus);
    const notes = patch.notes !== undefined ? patch.notes : row.notes ? String(row.notes) : null;
    const resolvedAt =
      patch.resolvedAt !== undefined
        ? patch.resolvedAt
        : status === 'resolved'
          ? new Date().toISOString()
          : row.resolved_at
            ? String(row.resolved_at)
            : null;

    this.db
      .prepare('UPDATE handoffs SET status = ?, notes = ?, resolved_at = ? WHERE id = ?')
      .run(status, notes, resolvedAt, id);

    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      triggerMessageId: row.trigger_message_id ? String(row.trigger_message_id) : null,
      subject: String(row.subject),
      reason: String(row.reason),
      status,
      notes,
      createdAt: String(row.created_at),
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
    this.db
      .prepare(
        `INSERT INTO sentiment_analyses (
          id, conversation_id, message_id, sentiment, score, method, rationale, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, input.conversationId, input.messageId ?? null, input.sentiment, input.score, input.method, input.rationale, now);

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
    const rows = this.db
      .prepare('SELECT * FROM sentiment_analyses WHERE conversation_id = ? ORDER BY created_at DESC')
      .all(conversationId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      conversationId: String(r.conversation_id),
      messageId: r.message_id ? String(r.message_id) : null,
      sentiment: String(r.sentiment) as SentimentLabel,
      score: Number(r.score),
      method: String(r.method) as 'gemini' | 'heuristic',
      rationale: String(r.rationale),
      createdAt: String(r.created_at),
    }));
  }

  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const counts = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
          SUM(CASE WHEN status = 'awaiting_human' THEN 1 ELSE 0 END) AS awaiting_human_count
         FROM conversations`
      )
      .get() as Record<string, unknown>;

    const msgCount = this.db.prepare('SELECT COUNT(*) AS total FROM messages').get() as { total: number };
    const pendingHandoffs = this.db
      .prepare("SELECT COUNT(*) AS total FROM handoffs WHERE status != 'resolved'")
      .get() as { total: number };

    const topSubjectsRows = this.db
      .prepare(
        `SELECT subject, COUNT(*) AS count
         FROM conversations
         GROUP BY subject
         ORDER BY count DESC
         LIMIT 6`
      )
      .all() as Array<{ subject: string; count: number }>;

    const agentRows = this.db
      .prepare(
        `SELECT a.slug AS agent_slug, a.name AS agent_name, a.accent_color AS color,
          COUNT(m.id) AS count
         FROM agents a
         LEFT JOIN messages m ON m.agent_slug = a.slug AND m.sender_type = 'agent'
         GROUP BY a.slug, a.name, a.accent_color
         ORDER BY count DESC`
      )
      .all() as Array<{ agent_slug: string; agent_name: string; color: string; count: number }>;

    const sentimentRows = this.db
      .prepare(
        `SELECT sentiment, COUNT(*) AS count
         FROM conversations
         GROUP BY sentiment`
      )
      .all() as Array<{ sentiment: SentimentLabel; count: number }>;

    const sentimentMap = new Map<SentimentLabel, number>([
      ['positive', 0],
      ['neutral', 0],
      ['negative', 0],
    ]);
    for (const row of sentimentRows) {
      sentimentMap.set(row.sentiment, Number(row.count));
    }

    const dailyRows = this.db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS date,
          COUNT(*) AS conversations,
          SUM(CASE WHEN status = 'awaiting_human' THEN 1 ELSE 0 END) AS handoffs
         FROM conversations
         GROUP BY substr(created_at, 1, 10)
         ORDER BY date DESC
         LIMIT 7`
      )
      .all() as Array<{ date: string; conversations: number; handoffs: number }>;

    return {
      totalConversations: Number(counts.total ?? 0),
      activeConversations: Number(counts.active_count ?? 0),
      resolvedConversations: Number(counts.resolved_count ?? 0),
      awaitingHumanConversations: Number(counts.awaiting_human_count ?? 0),
      totalMessages: Number(msgCount.total ?? 0),
      pendingHandoffs: Number(pendingHandoffs.total ?? 0),
      topSubjects: topSubjectsRows.map((r) => ({ subject: r.subject, count: Number(r.count) })),
      agentDistribution: agentRows.map((r) => ({
        agentSlug: r.agent_slug,
        agentName: r.agent_name,
        count: Number(r.count),
        color: r.color,
      })),
      sentimentDistribution: [
        { sentiment: 'positive', label: 'Positivo', count: sentimentMap.get('positive') ?? 0 },
        { sentiment: 'neutral', label: 'Neutro', count: sentimentMap.get('neutral') ?? 0 },
        { sentiment: 'negative', label: 'Negativo', count: sentimentMap.get('negative') ?? 0 },
      ],
      recentActivityByDay: dailyRows
        .reverse()
        .map((r) => ({ date: r.date, conversations: Number(r.conversations), handoffs: Number(r.handoffs) })),
    };
  }

  private mapUser(r: Record<string, unknown>): User {
    return {
      id: String(r.id),
      name: String(r.name),
      email: r.email ? String(r.email) : null,
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      role: String(r.role) as 'admin' | 'student',
      createdAt: String(r.created_at),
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
      isActive: Number(r.is_active) === 1,
      isRouter: Number(r.is_router) === 1,
      accentColor: String(r.accent_color),
      updatedAt: String(r.updated_at),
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
      published: Number(r.published) === 1,
      isDemoData: Number(r.is_demo_data) === 1,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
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
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      closedAt: r.closed_at ? String(r.closed_at) : null,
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
      createdAt: String(r.created_at),
    };
  }
}
