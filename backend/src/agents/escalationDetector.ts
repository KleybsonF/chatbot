import type { Message } from '../types/domain.js';
import { normalizeText } from '../utils/textUtils.js';
import type { SentimentResult } from './sentimentAnalyzer.js';

export type EscalationAction = 'none' | 'offer_transfer' | 'immediate_transfer' | 'decline_transfer';

export interface EscalationEvaluation {
  action: EscalationAction;
  category:
    | 'none'
    | 'explicit_request'
    | 'confirmed_offer'
    | 'declined_offer'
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
  /\b(atendimento humano|suporte humano|transferir para (um |uma )?(humano|atendente|pessoa)|me transfere|pode transferir|chamar atendente|preciso de uma pessoa)\b/i,
  /\b(nao quero robo|para de bot|sair do robo|quero alguem de verdade)\b/i,
];

const CONFIRM_YES_PATTERNS = [
  /^(sim|s|quero|quero sim|pode transferir|transfere|transfira|por favor|sim por favor|claro|com certeza|ok|pode ser|aceito|bora|pode sim|manda para o humano|sim transfere)[\s!.,?]*$/i,
  /\b(sim[, ]+(pode|quero|transfere|transfira|por favor))\b/i,
];

const DECLINE_NO_PATTERNS = [
  /^(nao|n|nao precisa|nao obrigado|nao obrigada|agora nao|deixa|prefiro continuar|continuar aqui|nao quero)[\s!.,?]*$/i,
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

  // 0. Verifica se a última mensagem do assistente OFERECEU transferência para humano
  const lastAgentMsg = [...params.history].reverse().find((m) => m.senderType === 'agent');
  if (lastAgentMsg?.metadata?.handoffOffered) {
    if (CONFIRM_YES_PATTERNS.some((rx) => rx.test(norm))) {
      return {
        action: 'immediate_transfer',
        category: 'confirmed_offer',
        subject: lastAgentMsg.metadata.offeredHandoffSubject || 'Atendimento humano confirmado',
        reason:
          lastAgentMsg.metadata.offeredHandoffReason ||
          'Estudante confirmou o desejo de ser transferido para atendimento humano.',
      };
    }

    if (DECLINE_NO_PATTERNS.some((rx) => rx.test(norm))) {
      return {
        action: 'decline_transfer',
        category: 'declined_offer',
        subject: 'Continuação no autoatendimento',
        reason: 'Estudante optou por não transferir para atendimento humano no momento.',
      };
    }
  }

  // 1. Pedido explícito para falar com humano -> transfere imediatamente
  if (EXPLICIT_HUMAN_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      action: 'immediate_transfer',
      category: 'explicit_request',
      subject: 'Solicitação de atendimento humano',
      reason: 'O estudante solicitou explicitamente transferência para um atendente humano.',
    };
  }

  // 2. Reclamação formal / ouvidoria / Procon -> oferece transferência antes de transferir de cara
  if (LEGAL_OR_FORMAL_COMPLAINT_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      action: 'offer_transfer',
      category: 'legal_or_formal_complaint',
      subject: 'Reclamação formal / Ouvidoria',
      reason: 'Mensagem menciona reclamação formal, ouvidoria ou órgão de defesa.',
    };
  }

  // 3. Solicitação de intervenção individual direta na conta do aluno -> oferece transferência
  if (INDIVIDUAL_ACTION_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      action: 'offer_transfer',
      category: 'individual_account_action',
      subject: 'Solicitação individual na conta do aluno',
      reason: 'Demanda requer consulta ou intervenção direta nos dados individuais do estudante.',
    };
  }

  // 4. Estudante relata que a orientação anterior do bot não resolveu -> oferece transferência
  const hadPreviousAgentReply = params.history.some(
    (m) => m.senderType === 'agent' && m.metadata?.intent !== 'boas_vindas'
  );
  if (hadPreviousAgentReply && REPEATED_FAILURE_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      action: 'offer_transfer',
      category: 'repeated_dissatisfaction',
      subject: 'Escalonamento por tentativa anterior sem sucesso',
      reason: 'O estudante informou que a orientação anterior do assistente não resolveu o problema.',
    };
  }

  // 5. Frustração realmente elevada (score >= 0.85) -> oferece transferência em vez de transferir de cara
  if (
    params.sentiment.sentiment === 'negative' &&
    params.sentiment.frustrationLevel === 'high' &&
    params.sentiment.score >= 0.85
  ) {
    return {
      action: 'offer_transfer',
      category: 'severe_frustration',
      subject: 'Atendimento prioritário — insatisfação identificada',
      reason: `Análise de sentimento identificou frustração elevada (${params.sentiment.rationale}).`,
    };
  }

  return {
    action: 'none',
    category: 'none',
    subject: '',
    reason: '',
  };
}
