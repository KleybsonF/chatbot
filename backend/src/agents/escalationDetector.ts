import type { Message } from '../types/domain.js';
import { normalizeText } from '../utils/textUtils.js';
import type { SentimentResult } from './sentimentAnalyzer.js';

export interface EscalationEvaluation {
  shouldEscalate: boolean;
  category:
    | 'none'
    | 'explicit_request'
    | 'severe_frustration'
    | 'repeated_dissatisfaction'
    | 'legal_or_formal_complaint'
    | 'individual_account_action';
  subject: string;
  reason: string;
}

const EXPLICIT_HUMAN_PATTERNS = [
  /\b(falar com (uma |um )?(pessoa|humano|atendente|alguem|real|especialista humano|secretaria|financeiro|coordenador|setor))\b/i,
  /\b(quero (um |uma )?(atendente|humano|pessoa|suporte humano))\b/i,
  /\b(atendimento humano|suporte humano|transferir para (um |uma )?(humano|atendente|pessoa)|me transfere|chamar atendente|preciso de uma pessoa)\b/i,
  /\b(nao quero robo|para de bot|sair do robo|quero alguem de verdade|tem alguem ai)\b/i,
];

const LEGAL_OR_FORMAL_COMPLAINT_PATTERNS = [
  /\b(procon|advogado|processar|acao judicial|justica|ouvidoria|reclamacao formal|denuncia|mec denuncia)\b/i,
];

const REPEATED_FAILURE_PATTERNS = [
  /\b(isso nao ajudou|nao ajudou em nada|nao resolveu|continua sem funcionar|continua dando erro|ja fiz isso e nao funcionou|ja tentei isso|voce nao entendeu|nao respondeu minha duvida|nao adiantou)\b/i,
];

const INDIVIDUAL_ACTION_PATTERNS = [
  /\b(desbloqueia meu|desbloquear meu|altera meu vencimento agora|cancela minha matricula agora|tranca minha matricula agora|estorna meu|devolve meu dinheiro|meu boleto veio com valor errado|cobranca indevida no meu|paguei e bloquearam meu acesso)\b/i,
];

export function evaluateHumanEscalation(params: {
  studentMessage: string;
  history: Message[];
  sentiment: SentimentResult;
}): EscalationEvaluation {
  const norm = normalizeText(params.studentMessage);

  // 1. Pedido explícito para falar com humano
  if (EXPLICIT_HUMAN_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      shouldEscalate: true,
      category: 'explicit_request',
      subject: 'Solicitação de atendimento humano',
      reason: 'O estudante solicitou explicitamente transferência para um atendente humano.',
    };
  }

  // 2. Reclamação formal / risco legal / ouvidoria
  if (LEGAL_OR_FORMAL_COMPLAINT_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      shouldEscalate: true,
      category: 'legal_or_formal_complaint',
      subject: 'Reclamação formal / Ouvidoria',
      reason: 'Mensagem menciona reclamação formal, ouvidoria ou órgão de defesa, exigindo tratamento humano imediato.',
    };
  }

  // 3. Solicitação de ação administrativa individual sobre a conta do aluno
  if (INDIVIDUAL_ACTION_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      shouldEscalate: true,
      category: 'individual_account_action',
      subject: 'Solicitação individual na conta do aluno',
      reason: 'Demanda requer consulta ou intervenção direta nos dados individuais do estudante por um atendente humano.',
    };
  }

  // 4. Estudante relata que a orientação anterior do bot não resolveu (loop de insatisfação)
  const hadPreviousAgentReply = params.history.some(
    (m) => m.senderType === 'agent' && m.metadata?.intent !== 'boas_vindas'
  );
  if (hadPreviousAgentReply && REPEATED_FAILURE_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      shouldEscalate: true,
      category: 'repeated_dissatisfaction',
      subject: 'Escalonamento por tentativa anterior sem sucesso',
      reason: 'O estudante informou que a orientação anterior do assistente não resolveu o problema.',
    };
  }

  // 5. Frustração elevada detectada pelo sistema de sentimento
  if (params.sentiment.sentiment === 'negative' && params.sentiment.frustrationLevel === 'high') {
    return {
      shouldEscalate: true,
      category: 'severe_frustration',
      subject: 'Atendimento prioritário — insatisfação identificada',
      reason: `Análise de sentimento identificou frustração elevada (${params.sentiment.rationale}).`,
    };
  }

  return {
    shouldEscalate: false,
    category: 'none',
    subject: '',
    reason: '',
  };
}
