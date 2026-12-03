import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  MessageSquare,
  MessagesSquare,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardMetrics, SystemHealth } from '../../types';
import { SENTIMENT_CONFIG } from '../../utils/formatters';

interface OverviewTabProps {
  metrics: DashboardMetrics | null;
  health: SystemHealth | null;
}

export function OverviewTab({ metrics, health }: OverviewTabProps) {
  if (!metrics) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-8 text-center text-sm text-slate-400">
        Carregando indicadores...
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total de conversas',
      value: metrics.totalConversations,
      icon: MessagesSquare,
      accent: 'text-blue-400 bg-blue-500/12 border-blue-500/25',
    },
    {
      label: 'Em andamento',
      value: metrics.activeConversations,
      icon: Activity,
      accent: 'text-cyan-400 bg-cyan-500/12 border-cyan-500/25',
    },
    {
      label: 'Finalizadas',
      value: metrics.resolvedConversations,
      icon: CheckCircle2,
      accent: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25',
    },
    {
      label: 'Encaminhadas p/ humano',
      value: metrics.awaitingHumanConversations,
      icon: AlertTriangle,
      accent: 'text-amber-400 bg-amber-500/12 border-amber-500/25',
    },
    {
      label: 'Total de mensagens',
      value: metrics.totalMessages,
      icon: MessageSquare,
      accent: 'text-violet-400 bg-violet-500/12 border-violet-500/25',
    },
  ];

  const sentimentData = metrics.sentimentDistribution.map((s) => ({
    ...s,
    color: SENTIMENT_CONFIG[s.sentiment]?.color ?? '#94A3B8',
  }));
  const totalSentiments = sentimentData.reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-4 shadow-lg shadow-black/20"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{kpi.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-xl border ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-white">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Agent Distribution */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Distribuição de atendimentos por agente</h3>
              <p className="text-xs text-slate-400">Total de respostas enviadas por cada agente multiagente</p>
            </div>
            <Bot className="h-4 w-4 text-blue-400" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.agentDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="agentName"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: '#1E293B' }}
                  tickLine={false}
                  tickFormatter={(v: string) => v.replace('Especialista em ', '').replace('Especialista ', '')}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.06)' }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="count" name="Respostas" radius={[8, 8, 0, 0]} maxBarSize={52}>
                  {metrics.agentDistribution.map((entry) => (
                    <Cell key={entry.agentSlug} fill={entry.color || '#3B82F6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sentiment Distribution */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Análise de sentimento</h3>
              <p className="text-xs text-slate-400">Classificação das conversas registradas</p>
            </div>
            <Sparkles className="h-4 w-4 text-violet-400" />
          </div>

          {totalSentiments === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-500">
              Nenhuma conversa registrada ainda.
            </div>
          ) : (
            <>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sentimentData}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={4}
                    >
                      {sentimentData.map((entry) => (
                        <Cell key={entry.sentiment} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F1F5F9',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {sentimentData.map((s) => (
                  <div
                    key={s.sentiment}
                    className="rounded-xl border border-slate-800/80 bg-[#080D1A] px-2.5 py-2 text-center"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="text-[11px] text-slate-400">{s.label}</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-white">{s.count}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Top Subjects + Architecture & Integrations Status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-5">
          <h3 className="text-sm font-semibold text-white">Assuntos mais frequentes</h3>
          <p className="text-xs text-slate-400">Principais demandas identificadas pelo Agente Generalista</p>

          {metrics.topSubjects.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500">Sem assuntos registrados até o momento.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {metrics.topSubjects.map((item) => {
                const max = Math.max(...metrics.topSubjects.map((t) => t.count), 1);
                const pct = Math.round((item.count / max) * 100);
                return (
                  <div key={item.subject} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-slate-200">{item.subject}</span>
                      <span className="font-mono text-slate-400">{item.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-violet-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Infraestrutura e Integrações</h3>
              <p className="text-xs text-slate-400">Estado real dos conectores configurados no backend</p>
            </div>
            <Database className="h-4 w-4 text-cyan-400" />
          </div>

          {health && (
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080D1A] px-3.5 py-2.5">
                <span className="text-slate-300">Banco de dados ativo</span>
                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                  {health.databaseDriver === 'postgres'
                    ? 'PostgreSQL (Vercel Storage)'
                    : health.databaseDriver === 'supabase'
                      ? 'Supabase (PostgreSQL)'
                      : 'SQLite Persistente Local'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080D1A] px-3.5 py-2.5">
                <span className="text-slate-300">Motor de Inteligência Artificial</span>
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                    health.aiMode === 'gemini'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {health.aiMode === 'gemini' ? `Gemini API (${health.aiModel})` : 'Fallback Local (defina GEMINI_API_KEY)'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080D1A] px-3.5 py-2.5">
                <span className="text-slate-300">Webhook N8N (Encaminhamentos)</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {health.integrations.n8nWebhookConfigured ? 'Configurado' : 'Preparado (N8N_WEBHOOK_URL)'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080D1A] px-3.5 py-2.5">
                <span className="text-slate-300">Endpoint WhatsApp WAHA</span>
                <span className="font-mono text-[11px] text-emerald-300">POST /api/integrations/waha/webhook</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
