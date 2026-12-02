import type { ConversationStatus, SentimentLabel } from '../types';

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function shortId(id: string): string {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

export const STATUS_CONFIG: Record<
  ConversationStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  active: {
    label: 'Em andamento',
    badgeClass: 'bg-blue-500/12 text-blue-300 border-blue-500/25',
    dotClass: 'bg-blue-400',
  },
  resolved: {
    label: 'Finalizada',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
    dotClass: 'bg-emerald-400',
  },
  awaiting_human: {
    label: 'Aguardando atendimento humano',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-400',
  },
};

export const SENTIMENT_CONFIG: Record<
  SentimentLabel,
  { label: string; badgeClass: string; color: string }
> = {
  positive: {
    label: 'Positivo',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
    color: '#10B981',
  },
  neutral: {
    label: 'Neutro',
    badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-600/40',
    color: '#94A3B8',
  },
  negative: {
    label: 'Negativo',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    color: '#F43F5E',
  },
};

export const AGENT_THEME: Record<
  string,
  { shortName: string; badgeClass: string; iconBg: string; borderAccent: string }
> = {
  generalist: {
    shortName: 'Generalista',
    badgeClass: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    iconBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    borderAccent: 'border-sky-500/30',
  },
  enrollment: {
    shortName: 'Matrícula e Documentação',
    badgeClass: 'bg-blue-500/12 text-blue-300 border-blue-500/25',
    iconBg: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    borderAccent: 'border-blue-500/30',
  },
  financial: {
    shortName: 'Financeiro',
    badgeClass: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/25',
    iconBg: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    borderAccent: 'border-cyan-500/30',
  },
  academic: {
    shortName: 'Acadêmico',
    badgeClass: 'bg-violet-500/12 text-violet-300 border-violet-500/25',
    iconBg: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    borderAccent: 'border-violet-500/30',
  },
};
