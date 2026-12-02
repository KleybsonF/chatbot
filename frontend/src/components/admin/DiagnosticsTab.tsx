import { useState } from 'react';
import { CheckCircle2, FlaskConical, Loader2, Play, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import type { DiagnosticsReport } from '../../types';
import { AgentBadge } from '../ui/Badges';

function renderBoldInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-semibold text-slate-100">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function DiagnosticsTab() {
  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSuite = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runDiagnostics();
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar bateria de testes.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/90 bg-[#0B1120] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <FlaskConical className="h-4 w-4 text-violet-400" />
            Bateria de Validação Multiagente (7 Cenários Obrigatórios)
          </div>
          <p className="text-xs text-slate-400">
            Executa em tempo real todos os cenários previstos (Matrícula, Financeiro, Acadêmico, Ambiguidade,
            Anti-alucinação, Mudança de Assunto e Encaminhamento Humano) contra o orquestrador e a base ativa.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void runSuite()}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-950/40 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50"
        >
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? 'Executando testes...' : 'Executar os 7 cenários agora'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-4">
              <p className="text-xs text-slate-400">Total de cenários</p>
              <p className="mt-1 text-2xl font-bold text-white">{report.total}</p>
            </div>
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
              <p className="text-xs text-emerald-300">Aprovados</p>
              <p className="mt-1 text-2xl font-bold text-emerald-200">{report.passed}</p>
            </div>
            <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4">
              <p className="text-xs text-rose-300">Reprovados</p>
              <p className="mt-1 text-2xl font-bold text-rose-200">{report.failed}</p>
            </div>
          </div>

          <div className="space-y-3">
            {report.results.map((r) => (
              <div
                key={r.id}
                className={`rounded-2xl border bg-[#0B1120] p-4 ${
                  r.passed ? 'border-emerald-500/25' : 'border-rose-500/35'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {r.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    )}
                    <h4 className="text-sm font-bold text-white">{r.name}</h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AgentBadge slug={r.actualAgentSlug} name={r.actualAgentName} />
                    {r.handoffTriggered && (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                        Handoff humano acionado
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-500">{r.aiMode}</span>
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-300">
                  <span className="font-semibold text-slate-400">Pergunta:</span> "{r.prompt}"
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  <span className="font-semibold text-slate-500">Esperado:</span> {r.expectedSummary}
                </p>
                <p className="mt-1 text-xs text-emerald-300/90">{r.assertionNotes}</p>

                <div className="mt-3 rounded-xl border border-slate-800/80 bg-[#070B16] p-3 text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
                  {renderBoldInline(r.actualReply)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
