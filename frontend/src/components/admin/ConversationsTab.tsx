import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Headset,
  Loader2,
  RotateCcw,
  Search,
  SendHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type { Conversation, ConversationDetail, ConversationStatus } from '../../types';
import { formatDateTime, shortId } from '../../utils/formatters';
import { AgentBadge, SentimentBadge, StatusBadge } from '../ui/Badges';
import { MessageBubble } from '../chat/MessageBubble';

interface ConversationsTabProps {
  onMutated: () => void;
}

export function ConversationsTab({ onMutated }: ConversationsTabProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState('');
  const [search, setSearch] = useState('');

  const [selectedDetail, setSelectedDetail] = useState<ConversationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [humanReply, setHumanReply] = useState('');
  const [sendingHumanReply, setSendingHumanReply] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const handleClearAll = async () => {
    if (
      !window.confirm(
        'Tem certeza que deseja limpar todo o histórico de conversas, mensagens e encaminhamentos? A Base de Conhecimento e os Agentes permanecerão intactos.'
      )
    ) {
      return;
    }
    setClearingAll(true);
    try {
      await api.clearAllConversations();
      setSelectedDetail(null);
      localStorage.removeItem('ih_recent_conversations');
      await loadList();
      onMutated();
    } finally {
      setClearingAll(false);
    }
  };

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listAdminConversations({
        status: statusFilter || undefined,
        agentSlug: agentFilter || undefined,
        sentiment: sentimentFilter || undefined,
        search: search || undefined,
      });
      setConversations(res.conversations);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, agentFilter, sentimentFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => void loadList(), 150);
    return () => clearTimeout(t);
  }, [loadList]);

  const openDetail = async (id: string) => {
    setLoadingDetail(true);
    try {
      const detail = await api.getAdminConversationDetail(id);
      setSelectedDetail(detail);
    } finally {
      setLoadingDetail(false);
    }
  };

  const changeStatus = async (id: string, status: ConversationStatus) => {
    setUpdatingStatus(true);
    try {
      await api.updateConversationStatus(id, status);
      const updated = await api.getAdminConversationDetail(id);
      setSelectedDetail(updated);
      await loadList();
      onMutated();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendHumanReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !humanReply.trim() || sendingHumanReply) return;
    setSendingHumanReply(true);
    try {
      await api.sendAdminHumanReply(selectedDetail.conversation.id, humanReply.trim());
      setHumanReply('');
      const updated = await api.getAdminConversationDetail(selectedDetail.conversation.id);
      setSelectedDetail(updated);
      onMutated();
    } finally {
      setSendingHumanReply(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#0B1120] p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por ID, nome do aluno ou assunto..."
            className="w-full rounded-xl border border-slate-800 bg-[#070B16] py-2 pl-9 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
        >
          <option value="">Todos os status</option>
          <option value="active">Em andamento</option>
          <option value="awaiting_human">Aguardando humano</option>
          <option value="resolved">Finalizadas</option>
        </select>

        <select
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
        >
          <option value="">Todos os agentes</option>
          <option value="generalist">Agente Generalista</option>
          <option value="enrollment">Matrícula e Documentação</option>
          <option value="financial">Financeiro</option>
          <option value="academic">Acadêmico</option>
        </select>

        <select
          value={sentimentFilter}
          onChange={(e) => setSentimentFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
        >
          <option value="">Todos os sentimentos</option>
          <option value="positive">Positivo</option>
          <option value="neutral">Neutro</option>
          <option value="negative">Negativo</option>
        </select>

        <button
          type="button"
          onClick={() => void handleClearAll()}
          disabled={clearingAll || conversations.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {clearingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Limpar histórico
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0B1120]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800/90 bg-[#080D1A] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Aluno</th>
                <th className="px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Assunto</th>
                <th className="px-4 py-3">Agente</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Sentimento</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-blue-400" />
                  </td>
                </tr>
              ) : conversations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Nenhuma conversa encontrada com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                conversations.map((conv) => (
                  <tr
                    key={conv.id}
                    className="transition hover:bg-slate-900/60 cursor-pointer"
                    onClick={() => void openDetail(conv.id)}
                  >
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{shortId(conv.id)}</td>
                    <td className="px-4 py-3 font-medium text-slate-200">
                      {conv.studentName || <span className="text-slate-500">Não identificado</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {formatDateTime(conv.updatedAt)}
                    </td>
                    <td className="px-4 py-3 max-w-[220px] truncate text-slate-200">{conv.subject}</td>
                    <td className="px-4 py-3">
                      <AgentBadge slug={conv.currentAgentSlug} name={conv.currentAgentName} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={conv.status} />
                    </td>
                    <td className="px-4 py-3">
                      <SentimentBadge sentiment={conv.sentiment} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openDetail(conv.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-blue-500/40 hover:text-blue-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Conversation Detail Slide-over */}
      {(selectedDetail || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex h-screen w-screen justify-end bg-black/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#080D1A] shadow-2xl">
            {loadingDetail || !selectedDetail ? (
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-400">
                        {shortId(selectedDetail.conversation.id)}
                      </span>
                      <StatusBadge status={selectedDetail.conversation.status} />
                      <SentimentBadge sentiment={selectedDetail.conversation.sentiment} />
                    </div>
                    <h3 className="text-base font-bold text-white">{selectedDetail.conversation.subject}</h3>
                    <p className="text-xs text-slate-400">
                      Aluno:{' '}
                      <span className="text-slate-200">
                        {selectedDetail.conversation.studentName || 'Não identificado'}
                      </span>{' '}
                      • Criada em {formatDateTime(selectedDetail.conversation.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Handoff Details if any */}
                {selectedDetail.handoffs.length > 0 && (
                  <div className="border-b border-amber-500/20 bg-amber-500/8 px-5 py-3 space-y-2">
                    {selectedDetail.handoffs.map((h) => (
                      <div key={h.id} className="flex items-start gap-2.5 text-xs text-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <div>
                          <p className="font-semibold">
                            Encaminhamento humano ({h.status === 'resolved' ? 'Resolvido' : 'Pendente'}) — {h.subject}
                          </p>
                          <p className="text-amber-200/80">Motivo: {h.reason}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Latest Sentiment Rationale */}
                {selectedDetail.sentiments.length > 0 && (
                  <div className="border-b border-slate-800/80 bg-[#0B1120] px-5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                      <span className="font-semibold text-slate-200">Análise de sentimento:</span>
                      <span>{selectedDetail.sentiments[0].rationale}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        ({selectedDetail.sentiments[0].method} • score {selectedDetail.sentiments[0].score.toFixed(2)})
                      </span>
                    </div>
                  </div>
                )}

                {/* Full Message History */}
                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
                  {selectedDetail.messages.map((m) => (
                    <MessageBubble key={m.id} message={m} />
                  ))}
                </div>

                {/* Human Attendant Reply Box */}
                <form
                  onSubmit={handleSendHumanReply}
                  className="border-t border-slate-800 bg-[#090F1E] px-5 py-3"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-300">
                      <Headset className="h-4 w-4" />
                    </div>
                    <input
                      type="text"
                      value={humanReply}
                      onChange={(e) => setHumanReply(e.target.value)}
                      placeholder="Responder ao aluno como Atendente Humano..."
                      disabled={sendingHumanReply}
                      className="flex-1 rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-emerald-500/50"
                    />
                    <button
                      type="submit"
                      disabled={!humanReply.trim() || sendingHumanReply}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      {sendingHumanReply ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <SendHorizontal className="h-3.5 w-3.5" />
                      )}
                      Enviar
                    </button>
                  </div>
                </form>

                {/* Admin Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0B1120] px-5 py-3.5">
                  <div className="text-[11px] text-slate-400">
                    {selectedDetail.messages.length} mensagens registradas (histórico permanente)
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedDetail.conversation.status !== 'resolved' ? (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void changeStatus(selectedDetail.conversation.id, 'resolved')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Marcar como finalizada
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void changeStatus(selectedDetail.conversation.id, 'active')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reabrir conversa
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
