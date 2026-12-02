import type { ConversationStatus, SentimentLabel } from '../../types';
import { AGENT_THEME, SENTIMENT_CONFIG, STATUS_CONFIG } from '../../utils/formatters';

export function StatusBadge({ status }: { status: ConversationStatus }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.active;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

export function SentimentBadge({ sentiment }: { sentiment: SentimentLabel }) {
  const cfg = SENTIMENT_CONFIG[sentiment] ?? SENTIMENT_CONFIG.neutral;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
    >
      {cfg.label}
    </span>
  );
}

export function AgentBadge({
  slug,
  name,
}: {
  slug?: string | null;
  name?: string | null;
}) {
  const key = slug || 'generalist';
  const theme = AGENT_THEME[key] ?? AGENT_THEME.generalist;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide ${theme.badgeClass}`}
    >
      {name || theme.shortName}
    </span>
  );
}
