export type UserRole = 'admin' | 'student';

export type AgentSlug = 'generalist' | 'enrollment' | 'financial' | 'academic' | (string & {});

export type ConversationStatus = 'active' | 'resolved' | 'awaiting_human';

export type SentimentLabel = 'positive' | 'neutral' | 'negative';

export type SenderType = 'student' | 'agent' | 'system';

export type HandoffStatus = 'pending' | 'in_review' | 'resolved';

export type AIMode = 'gemini' | 'local-fallback';

export interface User {
  id: string;
  name: string;
  email: string | null;
  passwordHash: string | null;
  role: UserRole;
  createdAt: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
}

export interface AgentConfig {
  id: string;
  slug: AgentSlug;
  name: string;
  specialty: string;
  categorySlug: string | null;
  description: string;
  systemInstructions: string;
  isActive: boolean;
  isRouter: boolean;
  accentColor: string;
  updatedAt: string;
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

export interface Conversation {
  id: string;
  studentId: string | null;
  studentName: string | null;
  channel: 'web' | 'whatsapp_waha' | 'api';
  subject: string;
  currentAgentSlug: AgentSlug;
  currentAgentName?: string;
  status: ConversationStatus;
  sentiment: SentimentLabel;
  messageCount?: number;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface MessageMetadata {
  routedBy?: string;
  intent?: string;
  confidence?: number;
  kbArticleIds?: string[];
  kbArticleTitles?: string[];
  aiMode?: AIMode;
  handoffTriggered?: boolean;
  handoffOffered?: boolean;
  offeredHandoffSubject?: string;
  offeredHandoffReason?: string;
  handoffId?: string;
  handoffReason?: string;
  clarificationRequested?: boolean;
  outOfScope?: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  senderType: SenderType;
  agentSlug: AgentSlug | null;
  agentName: string | null;
  content: string;
  metadata: MessageMetadata;
  createdAt: string;
}

export interface HandoffRecord {
  id: string;
  conversationId: string;
  triggerMessageId: string | null;
  subject: string;
  reason: string;
  status: HandoffStatus;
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

export interface RoutingDecision {
  intent: string;
  targetAgent: AgentSlug;
  subject: string;
  confidence: number;
  requiresClarification: boolean;
  clarificationQuestion?: string;
  requiresHumanHandoff: boolean;
  handoffReason?: string;
  outOfScope: boolean;
  sentiment: SentimentLabel;
  sentimentRationale: string;
  aiMode: AIMode;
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

export interface ConversationDetail {
  conversation: Conversation;
  messages: Message[];
  handoffs: HandoffRecord[];
  sentiments: SentimentAnalysis[];
}
