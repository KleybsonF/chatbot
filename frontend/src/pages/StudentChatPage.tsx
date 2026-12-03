import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Headset,
  Loader2,
  Menu,
  MessageSquarePlus,
  RefreshCw,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { ChatSidebar } from '../components/chat/ChatSidebar';
import { MessageBubble } from '../components/chat/MessageBubble';
import { WelcomeSuggestions } from '../components/chat/WelcomeSuggestions';
import { AgentBadge, StatusBadge } from '../components/ui/Badges';
import { shortId } from '../utils/formatters';

export function StudentChatPage() {
  const {
    conversation,
    messages,
    recentConversations,
    agents,
    health,
    studentName,
    setStudentName,
    isInitializing,
    isSending,
    error,
    lastFailedMessage,
    startNewConversation,
    selectConversation,
    sendMessage,
    clearError,
  } = useChat();

  const [input, setInput] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await sendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const showSuggestions = messages.length <= 1 && !isInitializing;

  return (
    <div className="flex h-screen overflow-hidden bg-[#060913] text-slate-100">
      <ChatSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        studentName={studentName}
        onStudentNameChange={setStudentName}
        activeConversationId={conversation?.id}
        recentConversations={recentConversations}
        agents={agents}
        health={health}
        onNewConversation={() => void startNewConversation()}
        onSelectConversation={(id) => void selectConversation(id)}
      />

      {/* Main Chat Canvas */}
      <main className="relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.09),_transparent_55%)]">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#080D1A]/85 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800/80 lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold text-slate-100 sm:text-base">
                  Assistente Virtual — Instituto Horizonte
                </h1>
                <span className="hidden items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Online
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {conversation && (
                  <>
                    <span className="font-mono text-[11px] text-slate-500">{shortId(conversation.id)}</span>
                    <span className="text-slate-700">•</span>
                    <span className="truncate max-w-[200px] sm:max-w-[320px]">{conversation.subject}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {conversation && (
              <>
                <div className="hidden md:block">
                  <AgentBadge slug={conversation.currentAgentSlug} name={conversation.currentAgentName} />
                </div>
                <StatusBadge status={conversation.status} />
              </>
            )}
          </div>
        </header>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {/* Institutional Welcome Banner when fresh */}
            {showSuggestions && (
              <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0D162B] via-[#0B1222] to-[#11152B] p-5 shadow-xl shadow-black/25">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
                    <Sparkles className="h-4 w-4" />
                    Atendimento Inteligente Multiagente
                  </div>
                  {!conversation && (
                    <button
                      type="button"
                      onClick={() => void startNewConversation()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-950/50 transition hover:from-blue-500 hover:to-cyan-400"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Iniciar nova conversa
                    </button>
                  )}
                </div>
                <h2 className="mt-1.5 text-lg font-bold tracking-tight text-white sm:text-xl">
                  Central do Aluno — Instituto Horizonte
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">
                  {conversation
                    ? 'Escreva sua dúvida livremente. Nosso Agente Generalista identifica o assunto automaticamente e direciona você ao especialista em Matrícula e Documentação, Financeiro ou Acadêmico, consultando nossa base oficial.'
                    : 'Clique em "Iniciar nova conversa" para abrir um atendimento (que permanecerá salvo mesmo antes da primeira mensagem) ou selecione uma das perguntas frequentes abaixo.'}
                </p>
              </div>
            )}

            {isInitializing ? (
              <div className="flex items-center justify-center py-16 text-sm text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-400" />
                Conectando à Central do Aluno...
              </div>
            ) : (
              messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
            )}

            {/* Typing Indicator (apenas enquanto agentes digitais estão ativos) */}
            {isSending && conversation?.status !== 'awaiting_human' && (
              <div className="animate-fade-up flex items-start gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-400">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-slate-800/90 bg-[#0E1629] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-cyan-400" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-blue-400" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-violet-400" />
                    </div>
                    <span className="text-xs text-slate-400">
                      Analisando intenção e consultando a base de conhecimento...
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Banner de atendimento humano ativo (agentes digitais silenciados) */}
            {conversation?.status === 'awaiting_human' && !isInitializing && (
              <div className="animate-fade-up flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-300">
                  <Headset className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-amber-200">
                    Atendimento transferido para a equipe humana — agentes digitais pausados
                  </p>
                  <p className="leading-relaxed text-amber-100/80">
                    Os assistentes virtuais não enviarão novas respostas automáticas nesta conversa. Você pode enviar
                    informações adicionais abaixo para ficarem registradas no histórico do atendente ou iniciar uma
                    <strong> Nova conversa</strong> no menu lateral para outro assunto.
                  </p>
                </div>
              </div>
            )}

            {/* Quick FAQ Suggestions */}
            {showSuggestions && (
              <WelcomeSuggestions onSelect={(q) => void sendMessage(q)} disabled={isSending} />
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Error Recovery Bar */}
        {error && (
          <div className="mx-auto w-full max-w-3xl px-4 pb-2 sm:px-6">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastFailedMessage && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedMessage)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-500/30"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Tentar novamente
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearError}
                  className="text-rose-300 hover:text-white"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Composer */}
        <footer className="border-t border-slate-800/80 bg-[#080D1A]/90 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2.5 rounded-2xl border border-slate-700/80 bg-[#0C1324] p-2 shadow-xl shadow-black/30 transition focus-within:border-blue-500/60 focus-within:ring-2 focus-within:ring-blue-500/15">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  conversation?.status === 'awaiting_human'
                    ? 'Envie informações adicionais para o atendente humano (agentes digitais pausados)...'
                    : 'Digite sua dúvida sobre matrícula, documentos, boletos, aulas ou notas...'
                }
                maxLength={2000}
                disabled={isSending || isInitializing}
                className="max-h-36 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending || isInitializing}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-950/50 transition hover:from-blue-500 hover:to-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Enviar mensagem"
              >
                {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                Respostas baseadas exclusivamente na base de conhecimento do Instituto Horizonte.
              </span>
              <span>Enter para enviar • Shift+Enter para nova linha</span>
            </div>
          </form>
        </footer>
      </main>
    </div>
  );
}
