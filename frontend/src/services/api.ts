import type {
  AdminAgent,
  Category,
  Conversation,
  ConversationDetail,
  ConversationStatus,
  DashboardMetrics,
  DiagnosticsReport,
  HandoffRecord,
  KnowledgeArticle,
  Message,
  PublicAgent,
  SystemHealth,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'ih_admin_token';

export function getStoredAdminToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAdminToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function request<T>(path: string, options: RequestInit = {}, auth = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (auth) {
    const token = getStoredAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor da Central do Aluno. Verifique se o backend está em execução.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Erro HTTP ${response.status}`;
    const err = new Error(message) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  return data as T;
}

export const api = {
  // Health
  getHealth: () => request<SystemHealth>('/api/health'),

  // Student Chat
  getPublicAgents: () => request<{ agents: PublicAgent[] }>('/api/chat/agents'),
  startConversation: (studentName?: string | null) =>
    request<{ conversation: Conversation; messages: Message[] }>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ studentName: studentName || undefined }),
    }),
  getConversationDetail: (id: string) => request<ConversationDetail>(`/api/chat/conversations/${id}`),
  sendMessage: (conversationId: string, content: string, studentName?: string | null) =>
    request<{
      conversation: Conversation;
      studentMessage: Message;
      agentMessage: Message | null;
      handoff: HandoffRecord | null;
      botSilenced?: boolean;
    }>(`/api/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, studentName: studentName || undefined }),
    }),
  closeConversation: (conversationId: string) =>
    request<{ conversation: Conversation }>(`/api/chat/conversations/${conversationId}/close`, {
      method: 'POST',
    }),

  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: { id: string; name: string; email: string; role: 'admin' } }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    ),
  me: () =>
    request<{ user: { sub: string; email: string; name: string; role: 'admin' } }>('/api/auth/me', {}, true),

  // Admin
  getMetrics: () => request<DashboardMetrics>('/api/admin/metrics', {}, true),
  listAdminConversations: (params?: {
    status?: string;
    agentSlug?: string;
    sentiment?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.agentSlug) qs.set('agentSlug', params.agentSlug);
    if (params?.sentiment) qs.set('sentiment', params.sentiment);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ conversations: Conversation[] }>(`/api/admin/conversations${suffix}`, {}, true);
  },
  getAdminConversationDetail: (id: string) =>
    request<ConversationDetail>(`/api/admin/conversations/${id}`, {}, true),
  updateConversationStatus: (id: string, status: ConversationStatus) =>
    request<{ conversation: Conversation }>(
      `/api/admin/conversations/${id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      true
    ),
  sendAdminHumanReply: (conversationId: string, content: string) =>
    request<{ message: Message }>(
      `/api/admin/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify({ content }) },
      true
    ),
  clearAllConversations: () =>
    request<{ deletedCount: number }>('/api/admin/conversations', { method: 'DELETE' }, true),
  listCategories: () => request<{ categories: Category[] }>('/api/admin/categories', {}, true),
  listKnowledge: (params?: { categorySlug?: string; published?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.categorySlug) qs.set('categorySlug', params.categorySlug);
    if (params?.published) qs.set('published', params.published);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ articles: KnowledgeArticle[] }>(`/api/admin/knowledge${suffix}`, {}, true);
  },
  createKnowledge: (payload: {
    title: string;
    categorySlug: string;
    questionOrTopic: string;
    officialAnswer: string;
    keywords: string[];
    published: boolean;
    isDemoData?: boolean;
  }) =>
    request<{ article: KnowledgeArticle }>(
      '/api/admin/knowledge',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    ),
  updateKnowledge: (
    id: string,
    payload: Partial<{
      title: string;
      categorySlug: string;
      questionOrTopic: string;
      officialAnswer: string;
      keywords: string[];
      published: boolean;
    }>
  ) =>
    request<{ article: KnowledgeArticle }>(
      `/api/admin/knowledge/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  deleteKnowledge: (id: string) =>
    request<{ deleted: boolean }>(`/api/admin/knowledge/${id}`, { method: 'DELETE' }, true),
  listAdminAgents: () => request<{ agents: AdminAgent[] }>('/api/admin/agents', {}, true),
  updateAdminAgent: (
    slug: string,
    payload: Partial<{
      name: string;
      specialty: string;
      description: string;
      systemInstructions: string;
      isActive: boolean;
    }>
  ) =>
    request<{ agent: AdminAgent }>(
      `/api/admin/agents/${slug}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  runDiagnostics: () =>
    request<DiagnosticsReport>('/api/admin/diagnostics/run-scenarios', { method: 'POST' }, true),
};
