import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Conversation, Message, PublicAgent, SystemHealth } from '../types';

const RECENT_CONVS_KEY = 'ih_recent_conversations';
const STUDENT_NAME_KEY = 'ih_student_name';

export interface RecentConversationSummary {
  id: string;
  subject: string;
  status: Conversation['status'];
  updatedAt: string;
}

function loadRecentFromStorage(): RecentConversationSummary[] {
  try {
    const raw = localStorage.getItem(RECENT_CONVS_KEY);
    return raw ? (JSON.parse(raw) as RecentConversationSummary[]) : [];
  } catch {
    return [];
  }
}

function saveRecentToStorage(items: RecentConversationSummary[]): void {
  localStorage.setItem(RECENT_CONVS_KEY, JSON.stringify(items.slice(0, 15)));
}

export function useChat() {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [recentConversations, setRecentConversations] = useState<RecentConversationSummary[]>(loadRecentFromStorage);
  const [agents, setAgents] = useState<PublicAgent[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [studentName, setStudentNameState] = useState<string>(() => localStorage.getItem(STUDENT_NAME_KEY) || '');
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);

  const setStudentName = useCallback((name: string) => {
    setStudentNameState(name);
    localStorage.setItem(STUDENT_NAME_KEY, name);
  }, []);

  const upsertRecent = useCallback((conv: Conversation) => {
    setRecentConversations((prev) => {
      const next: RecentConversationSummary[] = [
        { id: conv.id, subject: conv.subject, status: conv.status, updatedAt: conv.updatedAt },
        ...prev.filter((c) => c.id !== conv.id),
      ].slice(0, 15);
      saveRecentToStorage(next);
      return next;
    });
  }, []);

  const removeRecent = useCallback((id: string) => {
    setRecentConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveRecentToStorage(next);
      return next;
    });
  }, []);

  const startNewConversation = useCallback(async () => {
    setError(null);
    setLastFailedMessage(null);
    setIsInitializing(true);
    try {
      const { conversation: created, messages: initialMessages } = await api.startConversation(
        studentName.trim() || null
      );
      setConversation(created);
      setMessages(initialMessages);
      upsertRecent(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar nova conversa.');
    } finally {
      setIsInitializing(false);
    }
  }, [studentName, upsertRecent]);

  const selectConversation = useCallback(
    async (id: string) => {
      setError(null);
      setLastFailedMessage(null);
      setIsInitializing(true);
      try {
        const detail = await api.getConversationDetail(id);
        setConversation(detail.conversation);
        setMessages(detail.messages);
        upsertRecent(detail.conversation);
      } catch (err) {
        const status = (err as Error & { status?: number })?.status;
        if (status === 404) {
          removeRecent(id);
          setConversation(null);
          setMessages([]);
          setError('Esta conversa antiga não está mais disponível no servidor e foi removida do histórico local.');
        } else {
          setError(err instanceof Error ? err.message : 'Não foi possível carregar essa conversa.');
        }
      } finally {
        setIsInitializing(false);
      }
    },
    [removeRecent, upsertRecent]
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [agentsRes, healthRes] = await Promise.all([
          api.getPublicAgents().catch(() => ({ agents: [] })),
          api.getHealth().catch(() => null),
        ]);
        if (!active) return;
        setAgents(agentsRes.agents);
        setHealth(healthRes);

        // Sincroniza conversas salvas no localStorage com o servidor (remove IDs expirados/404)
        // e NÃO cria uma nova conversa automaticamente até o aluno clicar em "Nova conversa" ou enviar uma mensagem.
        const stored = loadRecentFromStorage();
        if (stored.length > 0) {
          const checks = await Promise.all(
            stored.map(async (item) => {
              try {
                const detail = await api.getConversationDetail(item.id);
                return detail;
              } catch {
                return null;
              }
            })
          );
          if (!active) return;

          const validDetails = checks.filter((d): d is NonNullable<typeof d> => d !== null);
          const validSummaries: RecentConversationSummary[] = validDetails.map((d) => ({
            id: d.conversation.id,
            subject: d.conversation.subject,
            status: d.conversation.status,
            updatedAt: d.conversation.updatedAt,
          }));
          saveRecentToStorage(validSummaries);
          setRecentConversations(validSummaries);

          // Mantém a última conversa aberta mesmo sem interação prévia
          if (validDetails.length > 0) {
            setConversation(validDetails[0].conversation);
            setMessages(validDetails[0].messages);
          }
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Falha de conexão com a Central do Aluno.');
      } finally {
        if (active) setIsInitializing(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const content = rawText.trim();
      if (!content || isSending) return;

      setError(null);
      setLastFailedMessage(null);

      let activeConv = conversation;
      if (!activeConv) {
        try {
          const started = await api.startConversation(studentName.trim() || null);
          activeConv = started.conversation;
          setConversation(started.conversation);
          setMessages(started.messages);
          upsertRecent(started.conversation);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erro ao conectar com o atendimento.');
          setLastFailedMessage(content);
          return;
        }
      }

      const optimisticId = `temp-${Date.now()}`;
      const optimisticMsg: Message = {
        id: optimisticId,
        conversationId: activeConv.id,
        senderType: 'student',
        agentSlug: null,
        agentName: null,
        content,
        metadata: {},
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      setIsSending(true);

      try {
        const res = await api.sendMessage(activeConv.id, content, studentName.trim() || null);
        setConversation(res.conversation);
        setMessages((prev) => {
          const base = [...prev.filter((m) => m.id !== optimisticId), res.studentMessage];
          return res.agentMessage ? [...base, res.agentMessage] : base;
        });
        upsertRecent(res.conversation);
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setError(err instanceof Error ? err.message : 'Falha ao enviar mensagem. Tente novamente.');
        setLastFailedMessage(content);
      } finally {
        setIsSending(false);
      }
    },
    [conversation, isSending, studentName, upsertRecent]
  );

  return {
    conversation,
    messages,
    recentConversations,
    agents,
    health,
    studentName,
    setStudentName,
    isInitializing,
    isSending,
    error,
    lastFailedMessage,
    startNewConversation,
    selectConversation,
    sendMessage,
    clearError: () => {
      setError(null);
      setLastFailedMessage(null);
    },
  };
}
