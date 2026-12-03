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

export interface CreateKnowledgeInput {
  title: string;
  categorySlug: string;
  questionOrTopic: string;
  officialAnswer: string;
  keywords: string[];
  published?: boolean;
  isDemoData?: boolean;
}

export interface UpdateKnowledgeInput {
  title?: string;
  categorySlug?: string;
  questionOrTopic?: string;
  officialAnswer?: string;
  keywords?: string[];
  published?: boolean;
}

export interface UpdateAgentInput {
  name?: string;
  specialty?: string;
  description?: string;
  systemInstructions?: string;
  isActive?: boolean;
}

export interface ConversationFilter {
  status?: ConversationStatus;
  agentSlug?: string;
  sentiment?: SentimentLabel;
  search?: string;
  limit?: number;
}

export interface KnowledgeFilter {
  categorySlug?: string;
  published?: boolean;
  search?: string;
}

export interface DatabaseRepository {
  readonly driverName: 'sqlite' | 'supabase' | 'postgres';

  init(): Promise<void>;

  // Users
  findUserByEmail(email: string): Promise<User | null>;
  ensureAdminUser(name: string, email: string, passwordHash: string): Promise<User>;

  // Categories
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;

  // Agents
  listAgents(): Promise<AgentConfig[]>;
  getAgentBySlug(slug: AgentSlug): Promise<AgentConfig | null>;
  updateAgent(slug: AgentSlug, input: UpdateAgentInput): Promise<AgentConfig | null>;

  // Knowledge Base
  listKnowledge(filter?: KnowledgeFilter): Promise<KnowledgeArticle[]>;
  getKnowledgeById(id: string): Promise<KnowledgeArticle | null>;
  createKnowledge(input: CreateKnowledgeInput): Promise<KnowledgeArticle>;
  updateKnowledge(id: string, input: UpdateKnowledgeInput): Promise<KnowledgeArticle | null>;
  deleteKnowledge(id: string): Promise<boolean>;

  // Conversations
  createConversation(input: {
    studentName?: string | null;
    channel?: 'web' | 'whatsapp_waha' | 'api';
    subject?: string;
    createdAt?: string;
  }): Promise<Conversation>;
  getConversationById(id: string): Promise<Conversation | null>;
  getConversationDetail(id: string): Promise<ConversationDetail | null>;
  listConversations(filter?: ConversationFilter): Promise<Conversation[]>;
  updateConversation(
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
  ): Promise<Conversation | null>;
  clearAllConversations(): Promise<number>;

  // Messages
  addMessage(input: {
    conversationId: string;
    senderType: SenderType;
    agentSlug?: AgentSlug | null;
    agentName?: string | null;
    content: string;
    metadata?: MessageMetadata;
    createdAt?: string;
  }): Promise<Message>;
  listMessages(conversationId: string): Promise<Message[]>;

  // Handoffs
  createHandoff(input: {
    conversationId: string;
    triggerMessageId?: string | null;
    subject: string;
    reason: string;
  }): Promise<HandoffRecord>;
  listHandoffs(conversationId?: string): Promise<HandoffRecord[]>;
  updateHandoff(
    id: string,
    patch: Partial<{ status: HandoffStatus; notes: string | null; resolvedAt: string | null }>
  ): Promise<HandoffRecord | null>;

  // Sentiment Analyses
  createSentimentAnalysis(input: {
    conversationId: string;
    messageId?: string | null;
    sentiment: SentimentLabel;
    score: number;
    method: 'gemini' | 'heuristic';
    rationale: string;
  }): Promise<SentimentAnalysis>;
  listSentiments(conversationId: string): Promise<SentimentAnalysis[]>;

  // Analytics / Dashboard
  getDashboardMetrics(): Promise<DashboardMetrics>;
}
