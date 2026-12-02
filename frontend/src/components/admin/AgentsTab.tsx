import { useCallback, useEffect, useState } from 'react';
import { Bot, Check, Loader2, Power, Save } from 'lucide-react';
import { api } from '../../services/api';
import type { AdminAgent } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export function AgentsTab() {
  const [agents, setAgents] = useState<AdminAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState<string>('generalist');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [description, setDescription] = useState('');
  const [systemInstructions, setSystemInstructions] = useState('');
  const [isActive, setIsActive] = useState(true);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listAdminAgents();
      setAgents(res.agents);
      const current = res.agents.find((a) => a.slug === selectedSlug) ?? res.agents[0];
      if (current) {
        setSelectedSlug(current.slug);
        setName(current.name);
        setSpecialty(current.specialty);
        setDescription(current.description);
        setSystemInstructions(current.systemInstructions);
        setIsActive(current.isActive);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedSlug]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const selectAgent = (agent: AdminAgent) => {
    setSelectedSlug(agent.slug);
    setName(agent.name);
    setSpecialty(agent.specialty);
    setDescription(agent.description);
    setSystemInstructions(agent.systemInstructions);
    setIsActive(agent.isActive);
    setSavedToast(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedToast(null);
    try {
      const res = await api.updateAdminAgent(selectedSlug, {
        name,
        specialty,
        description,
        systemInstructions,
        isActive,
      });
      setAgents((prev) => prev.map((a) => (a.slug === res.agent.slug ? res.agent : a)));
      setSavedToast('Instruções do agente salvas no banco de dados com sucesso.');
      setTimeout(() => setSavedToast(null), 3500);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
      </div>
    );
  }

  const activeAgent = agents.find((a) => a.slug === selectedSlug);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 animate-fade-up">
      {/* Agents Roster */}
      <div className="space-y-3">
        {agents.map((agent) => {
          const isSelected = agent.slug === selectedSlug;
          return (
            <button
              key={agent.slug}
              type="button"
              onClick={() => selectAgent(agent)}
              className={`w-full rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? 'border-blue-500/45 bg-blue-500/10 shadow-lg shadow-blue-950/30'
                  : 'border-slate-800/90 bg-[#0B1120] hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#070B16]"
                    style={{ color: agent.accentColor }}
                  >
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{agent.name}</p>
                    <p className="text-[11px] text-slate-400">{agent.specialty}</p>
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    agent.isActive
                      ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  {agent.isActive ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              <p className="mt-2.5 line-clamp-2 text-xs text-slate-400">{agent.description}</p>
            </button>
          );
        })}
      </div>

      {/* Live System Prompt Editor */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 lg:col-span-2 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white">{activeAgent?.name}</h3>
            <p className="text-xs text-slate-400">
              Slug: <span className="font-mono text-cyan-300">{selectedSlug}</span>
              {activeAgent?.updatedAt && <> • Atualizado em {formatDateTime(activeAgent.updatedAt)}</>}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            disabled={activeAgent?.isRouter}
            title={activeAgent?.isRouter ? 'O Agente Generalista é o roteador principal' : 'Ativar ou desativar agente'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              isActive
                ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {isActive ? 'Agente ativo' : 'Agente desativado'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Nome de exibição</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Especialidade</label>
            <input
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Descrição do papel</label>
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Instruções de Sistema (Prompt Engineering: Role, Contexto, Restrições e Few-shot)
            </label>
            <span className="text-[11px] text-slate-500">Aplicado em tempo real sem editar código</span>
          </div>
          <textarea
            rows={14}
            required
            value={systemInstructions}
            onChange={(e) => setSystemInstructions(e.target.value)}
            className="w-full rounded-xl border border-slate-800 bg-[#070B16] p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-blue-500/60"
          />
        </div>

        {savedToast && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2.5 text-xs text-emerald-200">
            <Check className="h-4 w-4 text-emerald-400" />
            {savedToast}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-950/40 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar instruções do agente
          </button>
        </div>
      </form>
    </div>
  );
}
