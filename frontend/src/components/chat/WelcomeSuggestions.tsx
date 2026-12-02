import { ArrowUpRight, BookOpen, Calendar, CreditCard, FileCheck2, FileText, GraduationCap } from 'lucide-react';

const FAQ_SUGGESTIONS = [
  {
    text: 'Como faço minha matrícula?',
    tag: 'Matrícula',
    icon: GraduationCap,
    accent: 'text-blue-400 group-hover:border-blue-500/40',
  },
  {
    text: 'Quais documentos preciso apresentar?',
    tag: 'Documentação',
    icon: FileCheck2,
    accent: 'text-blue-400 group-hover:border-blue-500/40',
  },
  {
    text: 'Como consigo meu boleto?',
    tag: 'Financeiro',
    icon: CreditCard,
    accent: 'text-cyan-400 group-hover:border-cyan-500/40',
  },
  {
    text: 'Quando começam as aulas?',
    tag: 'Acadêmico',
    icon: Calendar,
    accent: 'text-violet-400 group-hover:border-violet-500/40',
  },
  {
    text: 'Como faço para solicitar uma declaração?',
    tag: 'Secretaria',
    icon: FileText,
    accent: 'text-blue-400 group-hover:border-blue-500/40',
  },
  {
    text: 'Como posso consultar minhas disciplinas?',
    tag: 'Acadêmico',
    icon: BookOpen,
    accent: 'text-violet-400 group-hover:border-violet-500/40',
  },
];

interface WelcomeSuggestionsProps {
  onSelect: (question: string) => void;
  disabled?: boolean;
}

export function WelcomeSuggestions({ onSelect, disabled }: WelcomeSuggestionsProps) {
  return (
    <div className="animate-fade-up mt-4">
      <p className="mb-2.5 text-xs font-medium text-slate-400">
        Perguntas frequentes — ou escreva livremente qualquer dúvida abaixo:
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {FAQ_SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.text}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(item.text)}
              className={`group flex items-start justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-[#0C1324]/90 p-3 text-left transition hover:bg-[#111B33] disabled:opacity-50 ${item.accent}`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {item.tag}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-200 group-hover:text-white">{item.text}</p>
              </div>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-300" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
