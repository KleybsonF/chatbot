export type ConversationStatus = 'active' | 'resolved' | 'awaiting_human';
export type SentimentLabel = 'positive' | 'neutral' | 'negative';
export type SenderType = 'student' | 'agent' | 'system';

export interface PublicAgent {
  slug: string;
  name: string;
  specialty: string;
  description: string;
  isActive: boolean;
  isRouter: boolean;
  accentColor: string;
}

export interface AdminAgent extends PublicAgent {
  id: string;
  categorySlug: string | null;
  systemInstructions: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  categoryId: string;
  categorySlug: string;
  categoryName?: string;
  questionOrTopic: string;
  officialAnswer: string;
  keywords: string[];
  published: boolean;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MessageMetadata {
  routedBy?: string;
  intent?: string;
  confidence?: number;
  kbArticleIds?: string[];
  kbArticleTitles?: string[];
  aiMode?: 'gemini' | 'local-fallback';
  handoffTriggered?: boolean;
  handoffId?: string;
  handoffReason?: string;
  clarificationRequested?: boolean;
  outOfScope?: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  senderType: SenderType;
  agentSlug: string | null;
  agentName: string | null;
  content: string;
  metadata: MessageMetadata;
  createdAt: string;
}

export interface Conversation {
  id: string;
  studentId: string | null;
  studentName: string | null;
  channel: 'web' | 'whatsapp_waha' | 'api';
  subject: string;
  currentAgentSlug: string;
  currentAgentName?: string;
  status: ConversationStatus;
  sentiment: SentimentLabel;
  messageCount?: number;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface HandoffRecord {
  id: string;
  conversationId: string;
  triggerMessageId: string | null;
  subject: string;
  reason: string;
  status: 'pending' | 'in_review' | 'resolved';
  notes: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SentimentAnalysis {
  id: string;
  conversationId: string;
  messageId: string | null;
  sentiment: SentimentLabel;
  score: number;
  method: 'gemini' | 'heuristic';
  rationale: string;
  createdAt: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: Message[];
  handoffs: HandoffRecord[];
  sentiments: SentimentAnalysis[];
}

export interface DashboardMetrics {
  totalConversations: number;
  activeConversations: number;
  resolvedConversations: number;
  awaitingHumanConversations: number;
  totalMessages: number;
  pendingHandoffs: number;
  topSubjects: Array<{ subject: string; count: number }>;
  agentDistribution: Array<{ agentSlug: string; agentName: string; count: number; color: string }>;
  sentimentDistribution: Array<{ sentiment: SentimentLabel; label: string; count: number }>;
  recentActivityByDay: Array<{ date: string; conversations: number; handoffs: number }>;
}

export interface SystemHealth {
  status: string;
  service: string;
  timestamp: string;
  databaseDriver: 'sqlite' | 'supabase' | 'postgres';
  aiMode: 'gemini' | 'local-fallback';
  aiModel: string;
  integrations: {
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
    n8nWebhookConfigured: boolean;
    wahaWebhookReady: boolean;
  };
}

export interface ScenarioTestResult {
  id: string;
  name: string;
  prompt: string;
  expectedSummary: string;
  passed: boolean;
  actualAgentSlug: string;
  actualAgentName: string;
  actualReply: string;
  handoffTriggered: boolean;
  clarificationRequested: boolean;
  kbArticlesUsed: string[];
  aiMode: string;
  assertionNotes: string;
}

export interface DiagnosticsReport {
  total: number;
  passed: number;
  failed: number;
  results: ScenarioTestResult[];
}
