import {
  BookOpen,
  Compass,
  CreditCard,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  MessageSquarePlus,
  MessagesSquare,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicAgent, SystemHealth } from '../../types';
import type { RecentConversationSummary } from '../../hooks/useChat';
import { STATUS_CONFIG } from '../../utils/formatters';

interface ChatSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  onStudentNameChange: (name: string) => void;
  activeConversationId?: string;
  recentConversations: RecentConversationSummary[];
  agents: PublicAgent[];
  health: SystemHealth | null;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
}

function getAgentIcon(slug: string) {
  switch (slug) {
    case 'enrollment':
      return FileCheck2;
    case 'financial':
      return CreditCard;
    case 'academic':
      return BookOpen;
    default:
      return Compass;
  }
}

export function ChatSidebar({
  isOpen,
  onClose,
  studentName,
  onStudentNameChange,
  activeConversationId,
  recentConversations,
  agents,
  health,
  onNewConversation,
  onSelectConversation,
}: ChatSidebarProps) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[290px] flex-col border-r border-slate-800/80 bg-[#080D1A] transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-600/25 via-cyan-500/15 to-violet-600/25 text-blue-300 shadow-inner">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-100">Central do Aluno</p>
              <p className="text-[11px] font-medium text-slate-400">Instituto Horizonte</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Conversation Button */}
        <div className="p-3.5">
          <button
            type="button"
            onClick={() => {
              onNewConversation();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-500/35 bg-gradient-to-r from-blue-600 to-blue-500 px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 transition hover:from-blue-500 hover:to-cyan-500 active:scale-[0.99]"
          >
            <MessageSquarePlus className="h-4 w-4" />
            Nova conversa
          </button>

          {/* Optional Student Identification */}
          <div className="mt-3 rounded-xl border border-slate-800/80 bg-[#0C1324] p-2.5">
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <UserRound className="h-3.5 w-3.5 text-cyan-400" />
              Seu nome (opcional)
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => onStudentNameChange(e.target.value)}
              placeholder="Ex.: Mariana Silva"
              maxLength={80}
              className="w-full rounded-lg border border-slate-800 bg-[#070B16] px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none transition focus:border-blue-500/60"
            />
          </div>
        </div>

        {/* Recent Conversations */}
        <div className="flex-1 overflow-y-auto px-3.5 pb-4">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Histórico recente
            </span>
            <span className="text-[11px] text-slate-500">{recentConversations.length}</span>
          </div>

          {recentConversations.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-xs text-slate-500">
              Suas conversas aparecerão aqui.
            </p>
          ) : (
            <div className="space-y-1">
              {recentConversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const statusCfg = STATUS_CONFIG[conv.status] ?? STATUS_CONFIG.active;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onClose();
                    }}
                    className={`group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                      isActive
                        ? 'border-blue-500/35 bg-blue-500/10 text-slate-100'
                        : 'border-transparent bg-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/60 hover:text-slate-200'
                    }`}
                  >
                    <MessagesSquare
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{conv.subject}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dotClass}`} />
                        <span className="truncate">{statusCfg.label}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Multi-Agent Roster */}
          {agents.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Equipe Multiagente
              </p>
              <div className="space-y-1.5">
                {agents.map((agent) => {
                  const Icon = getAgentIcon(agent.slug);
                  return (
                    <div
                      key={agent.slug}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-800/70 bg-[#0B1120]/90 px-2.5 py-2"
                    >
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900"
                        style={{ color: agent.accentColor }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-slate-200">{agent.name}</p>
                        <p className="truncate text-[10px] text-slate-500">{agent.specialty}</p>
                      </div>
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          agent.isActive ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                        title={agent.isActive ? 'Ativo' : 'Desativado'}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer: System Status + Admin Link */}
        <div className="border-t border-slate-800/80 p-3.5 space-y-2.5">
          {health && (
            <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0C1324] px-2.5 py-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Motor IA
              </span>
              <span className="font-mono text-[10px] text-cyan-300">
                {health.aiMode === 'gemini' ? health.aiModel : 'Base Local Segura'}
              </span>
            </div>
          )}
          <Link
            to="/admin"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#0F172A] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-200"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-violet-400" />
            Painel Administrativo
          </Link>
        </div>
      </aside>
    </>
  );
}
