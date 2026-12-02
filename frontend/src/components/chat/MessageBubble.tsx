import {
  AlertTriangle,
  BookOpen,
  Compass,
  CreditCard,
  FileCheck2,
  FileText,
  GitBranch,
  Headset,
  UserRound,
} from 'lucide-react';
import type { Message } from '../../types';
import { AGENT_THEME, formatTime } from '../../utils/formatters';
import { AgentBadge } from '../ui/Badges';

function renderFormattedText(content: string) {
  const lines = content.split('\n');
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={i} className="h-2" />;
    }

    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-slate-100">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part}</span>;
    });

    if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-400" />
          <p className="leading-relaxed">{parts}</p>
        </div>
      );
    }

    return (
      <p key={i} className="leading-relaxed">
        {parts}
      </p>
    );
  });
}

function getAgentIcon(slug?: string | null) {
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

export function MessageBubble({ message }: { message: Message }) {
  const isStudent = message.senderType === 'student';

  if (isStudent) {
    return (
      <div className="animate-fade-up flex justify-end gap-3">
        <div className="max-w-[82%] sm:max-w-[72%]">
          <div className="rounded-2xl rounded-tr-sm border border-blue-500/30 bg-gradient-to-br from-blue-600/90 to-blue-700/90 px-4 py-3 text-sm text-white shadow-lg shadow-blue-950/30">
            <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
          </div>
          <p className="mt-1 text-right text-[11px] text-slate-500">{formatTime(message.createdAt)}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/80 text-slate-300">
          <UserRound className="h-4 w-4" />
        </div>
      </div>
    );
  }

  if (message.senderType === 'system') {
    return (
      <div className="animate-fade-up flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
          <Headset className="h-4 w-4" />
        </div>
        <div className="max-w-[88%] sm:max-w-[78%] space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              {message.agentName || 'Atendente Humano'}
            </span>
            <span className="text-[11px] text-slate-500">{formatTime(message.createdAt)}</span>
          </div>
          <div className="rounded-2xl rounded-tl-sm border border-emerald-500/30 bg-[#0C1D1B] px-4 py-3.5 text-sm text-slate-100 shadow-lg shadow-black/25">
            <div className="space-y-1">{renderFormattedText(message.content)}</div>
          </div>
        </div>
      </div>
    );
  }

  const slug = message.agentSlug || 'generalist';
  const theme = AGENT_THEME[slug] ?? AGENT_THEME.generalist;
  const Icon = getAgentIcon(slug);
  const meta = message.metadata || {};

  return (
    <div className="animate-fade-up flex items-start gap-3">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${theme.iconBg}`}
      >
        <Icon className="h-4 w-4" />
      </div>

      <div className="max-w-[88%] sm:max-w-[78%] space-y-1.5">
        {/* Agent Identity Header */}
        <div className="flex flex-wrap items-center gap-2">
          <AgentBadge slug={slug} name={message.agentName} />
          {meta.routedBy && slug !== 'generalist' && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <GitBranch className="h-3 w-3 text-slate-500" />
              encaminhado pelo Generalista
            </span>
          )}
          <span className="text-[11px] text-slate-500">{formatTime(message.createdAt)}</span>
        </div>

        {/* Message Card */}
        <div
          className={`rounded-2xl rounded-tl-sm border bg-[#0E1629] px-4 py-3.5 text-sm text-slate-200 shadow-lg shadow-black/25 ${
            meta.handoffTriggered ? 'border-amber-500/40' : 'border-slate-800/90'
          }`}
        >
          <div className="space-y-1">{renderFormattedText(message.content)}</div>

          {/* Grounded Knowledge Base Sources */}
          {meta.kbArticleTitles && meta.kbArticleTitles.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                <FileText className="h-3 w-3 text-cyan-400" />
                Base consultada:
              </span>
              {meta.kbArticleTitles.map((title) => (
                <span
                  key={title}
                  className="rounded-md border border-slate-700/70 bg-slate-900/90 px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {title}
                </span>
              ))}
            </div>
          )}

          {/* Human Handoff Notice */}
          {meta.handoffTriggered && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold">Encaminhado para atendimento humano</p>
                {meta.handoffReason && (
                  <p className="mt-0.5 text-[11px] text-amber-200/80">Motivo registrado: {meta.handoffReason}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
