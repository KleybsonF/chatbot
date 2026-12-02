import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookMarked,
  Bot,
  FlaskConical,
  GraduationCap,
  LogOut,
  Menu,
  MessagesSquare,
  RefreshCw,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import type { DashboardMetrics, SystemHealth } from '../types';
import type { AdminSessionUser } from '../hooks/useAdminAuth';
import { OverviewTab } from '../components/admin/OverviewTab';
import { ConversationsTab } from '../components/admin/ConversationsTab';
import { KnowledgeBaseTab } from '../components/admin/KnowledgeBaseTab';
import { AgentsTab } from '../components/admin/AgentsTab';
import { DiagnosticsTab } from '../components/admin/DiagnosticsTab';

type TabKey = 'overview' | 'conversations' | 'knowledge' | 'agents' | 'diagnostics';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof BarChart3 }> = [
  { key: 'overview', label: 'Indicadores', icon: BarChart3 },
  { key: 'conversations', label: 'Conversas', icon: MessagesSquare },
  { key: 'knowledge', label: 'Base de Conhecimento', icon: BookMarked },
  { key: 'agents', label: 'Agentes Multiagente', icon: Bot },
  { key: 'diagnostics', label: 'Testes (7 Cenários)', icon: FlaskConical },
];

interface AdminDashboardPageProps {
  user: AdminSessionUser;
  onLogout: () => void;
}

export function AdminDashboardPage({ user, onLogout }: AdminDashboardPageProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const loadHeaderData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [m, h] = await Promise.all([api.getMetrics(), api.getHealth()]);
      setMetrics(m);
      setHealth(h);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHeaderData();
  }, [loadHeaderData]);

  const currentNav = NAV_ITEMS.find((n) => n.key === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex h-screen overflow-hidden bg-[#060913] text-slate-100">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-800/80 bg-[#080D1A] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/35 bg-gradient-to-br from-blue-600/25 via-cyan-500/15 to-violet-600/30 text-violet-300">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Painel Admin</p>
              <p className="text-[11px] text-slate-400">Instituto Horizonte</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'border-blue-500/35 bg-blue-500/12 text-white'
                    : 'border-transparent text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                {item.key === 'conversations' && metrics && metrics.awaitingHumanConversations > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                    {metrics.awaitingHumanConversations}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3 space-y-2">
          <Link
            to="/"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#0C1324] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-blue-500/40 hover:text-blue-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Área do Aluno (Chat)
          </Link>

          <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#0B1120] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-200">{user.name}</p>
              <p className="truncate text-[10px] text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sair"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#080D1A]/85 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">{currentNav.label}</h1>
              <p className="text-xs text-slate-400">Gestão da Central do Aluno — Instituto Horizonte</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadHeaderData()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0C1324] px-3 py-2 text-xs font-medium text-slate-300 hover:border-blue-500/40 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-cyan-400' : ''}`} />
            Atualizar
          </button>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-7xl">
            {activeTab === 'overview' && <OverviewTab metrics={metrics} health={health} />}
            {activeTab === 'conversations' && <ConversationsTab onMutated={() => void loadHeaderData()} />}
            {activeTab === 'knowledge' && <KnowledgeBaseTab />}
            {activeTab === 'agents' && <AgentsTab />}
            {activeTab === 'diagnostics' && <DiagnosticsTab />}
          </div>
        </main>
      </div>
    </div>
  );
}
