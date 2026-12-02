import { useState } from 'react';
import { ArrowLeft, GraduationCap, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

interface AdminLoginPageProps {
  onLogin: (email: string, password: string) => Promise<unknown>;
}

export function AdminLoginPage({ onLogin }: AdminLoginPageProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@institutohorizonte.edu.br');
  const [password, setPassword] = useState('Horizonte@2026');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onLogin(email, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#060913] bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.14),_transparent_55%)] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/35 bg-gradient-to-br from-blue-600/25 via-cyan-500/15 to-violet-600/25 text-blue-300 shadow-lg shadow-blue-950/50">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">Painel Administrativo</h1>
          <p className="mt-1 text-sm text-slate-400">Central do Aluno — Instituto Horizonte</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 shadow-2xl shadow-black/50 space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">E-mail institucional</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#070B16] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none transition focus:border-blue-500/60"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Senha</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#070B16] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none transition focus:border-blue-500/60"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Entrar no painel
          </button>

          <div className="rounded-xl border border-slate-800/80 bg-[#080D1A] p-3 text-[11px] text-slate-400">
            <p className="font-semibold text-slate-300">Credenciais padrão (ambiente acadêmico):</p>
            <p className="mt-1 font-mono text-slate-400">admin@institutohorizonte.edu.br / Horizonte@2026</p>
            <p className="mt-1 text-[10px] text-slate-500">
              Configuráveis via variáveis <code className="text-cyan-400">ADMIN_EMAIL</code> e{' '}
              <code className="text-cyan-400">ADMIN_PASSWORD</code> no backend.
            </p>
          </div>
        </form>

        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-blue-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para a Área do Aluno
          </Link>
        </div>
      </div>
    </div>
  );
}
