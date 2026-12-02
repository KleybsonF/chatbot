import type { Message, SentimentLabel } from '../types/domain.js';
import { normalizeText } from '../utils/textUtils.js';
import { getLLMClient } from './llmClient.js';

export type FrustrationLevel = 'low' | 'medium' | 'high';

export interface SentimentResult {
  sentiment: SentimentLabel;
  score: number;
  frustrationLevel: FrustrationLevel;
  method: 'gemini' | 'heuristic';
  rationale: string;
  triggers: string[];
}

const STRONG_NEGATIVE_TERMS = [
  'absurdo', 'inaceitavel', 'descaso', 'vergonha', 'pessimo', 'pessima', 'horrivel', 'terrivel',
  'ridiculo', 'palhacada', 'sacanagem', 'raiva', 'furioso', 'furiosa', 'indignado', 'indignada',
  'irritado', 'irritada', 'frustrado', 'frustrada', 'desesperado', 'desesperada', 'odeio',
  'nao aguento mais', 'perdendo a paciencia', 'sem paciencia', 'ninguem resolve', 'ninguem responde',
  'nao funciona nada', 'nao consigo de jeito nenhum', 'pior faculdade', 'pior atendimento',
  'cobranca indevida', 'lesado', 'lesada', 'procon', 'advogado', 'processar', 'justica',
  'ouvidoria', 'reclamacao formal', 'vou cancelar tudo', 'vou desistir', 'lixo', 'incompetencia',
];

const MODERATE_NEGATIVE_TERMS = [
  'reclamar', 'reclamacao', 'insatisfeito', 'insatisfeita', 'chateado', 'chateada',
  'preocupado', 'preocupada', 'demora', 'demorando', 'atrasado', 'erro', 'errado',
  'nao funcionou', 'nao resolveu', 'nao ajudou', 'nao consegui', 'nao entendeu',
  'continua com erro', 'continua igual', 'ja tentei', 'travou', 'bloqueado', 'recusado',
  'complicado', 'confuso', 'cansado', 'cansada', 'estressado', 'estressada', 'problema grave',
];

const POSITIVE_TERMS = [
  'obrigado', 'obrigada', 'muito obrigado', 'muito obrigada', 'valeu', 'agradeco', 'gratidao',
  'excelente', 'otimo', 'otima', 'perfeito', 'perfeita', 'maravilha', 'parabens', 'muito bom',
  'ajudou muito', 'resolveu', 'esclareceu', 'muito claro', 'show', 'top', 'adorei', 'gostei',
  'satisfeito', 'satisfeita', 'aliviado', 'aliviada', 'sensacional', 'legal', 'fantastico',
];

const NEGATED_POSITIVE_PATTERNS = [
  /\b(nao|nunca|nada|nem)\s+(ajudou|resolveu|gostei|funcionou|esclareceu|entendi|consegui|satisfeito|satisfeita|bom|otimo|claro)\b/i,
  /\b(sem\s+solucao|nao\s+me\s+ajudou|nao\s+serviu|nao\s+adiantou)\b/i,
];

const INTENSIFIERS = /\b(muito|demais|extremamente|totalmente|completamente|super|ja faz dias|varias vezes|de novo|novamente)\b/i;

export function classifySentimentHeuristic(text: string, history: Message[] = []): SentimentResult {
  const norm = normalizeText(text);
  const triggers: string[] = [];

  let negWeight = 0;
  let posWeight = 0;

  for (const term of STRONG_NEGATIVE_TERMS) {
    if (norm.includes(term)) {
      negWeight += 2.6;
      triggers.push(term);
    }
  }

  for (const term of MODERATE_NEGATIVE_TERMS) {
    if (norm.includes(term)) {
      negWeight += 1.3;
      triggers.push(term);
    }
  }

  for (const rx of NEGATED_POSITIVE_PATTERNS) {
    const m = norm.match(rx);
    if (m) {
      negWeight += 2.2;
      triggers.push(m[0]);
    }
  }

  for (const term of POSITIVE_TERMS) {
    if (norm.includes(term)) {
      // Não conta positivo se imediatamente precedido por negação
      const negated = new RegExp(`\\b(nao|nunca|nem)\\s+${term.replace(/\s+/g, '\\s+')}\\b`, 'i').test(norm);
      if (!negated) {
        posWeight += 1.6;
        triggers.push(term);
      }
    }
  }

  // Sinais de intensidade tipográfica (CAIXA ALTA prolongada ou múltiplas exclamações)
  const lettersOnly = text.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const upperLetters = text.replace(/[^A-ZÀ-Ý]/g, '');
  const isShouting = lettersOnly.length >= 12 && upperLetters.length / lettersOnly.length >= 0.7;
  const hasMultipleExclamations = /!{2,}|\?{3,}/.test(text);

  if (isShouting) {
    negWeight += 1.5;
    triggers.push('texto em caixa alta');
  }
  if (hasMultipleExclamations && negWeight > 0) {
    negWeight += 0.8;
    triggers.push('pontuação enfática');
  }
  if (INTENSIFIERS.test(norm) && negWeight > 0) {
    negWeight += 0.7;
  }

  // Contexto histórico: verifica se a última mensagem do aluno também era negativa (frustração crescente)
  const previousStudentMsgs = history.filter((m) => m.senderType === 'student').slice(-2);
  let priorNegativeCount = 0;
  for (const prev of previousStudentMsgs) {
    const prevNorm = normalizeText(prev.content);
    const hadNeg =
      STRONG_NEGATIVE_TERMS.some((t) => prevNorm.includes(t)) ||
      MODERATE_NEGATIVE_TERMS.some((t) => prevNorm.includes(t)) ||
      NEGATED_POSITIVE_PATTERNS.some((rx) => rx.test(prevNorm));
    if (hadNeg) priorNegativeCount++;
  }

  if (priorNegativeCount > 0 && negWeight > 0) {
    negWeight += priorNegativeCount * 0.9;
    triggers.push('frustração recorrente na conversa');
  }

  const uniqueTriggers = [...new Set(triggers)].slice(0, 5);

  if (negWeight > posWeight && negWeight >= 1.2) {
    const score = Number(Math.min(0.98, 0.58 + negWeight * 0.09).toFixed(3));
    const frustrationLevel: FrustrationLevel =
      negWeight >= 3.2 || (priorNegativeCount >= 1 && negWeight >= 2.2)
        ? 'high'
        : negWeight >= 1.8
          ? 'medium'
          : 'low';

    return {
      sentiment: 'negative',
      score,
      frustrationLevel,
      method: 'heuristic',
      rationale:
        frustrationLevel === 'high'
          ? `Frustração elevada ou insatisfação intensa detectada (${uniqueTriggers.join(', ')}).`
          : `Sinais de insatisfação, dificuldade ou preocupação detectados (${uniqueTriggers.join(', ')}).`,
      triggers: uniqueTriggers,
    };
  }

  if (posWeight > negWeight && posWeight >= 1.4) {
    const score = Number(Math.min(0.96, 0.62 + posWeight * 0.09).toFixed(3));
    return {
      sentiment: 'positive',
      score,
      frustrationLevel: 'low',
      method: 'heuristic',
      rationale: `Tom positivo ou de agradecimento identificado (${uniqueTriggers.join(', ')}).`,
      triggers: uniqueTriggers,
    };
  }

  return {
    sentiment: 'neutral',
    score: 0.5,
    frustrationLevel: 'low',
    method: 'heuristic',
    rationale: 'Tom informativo e objetivo, sem carga emocional predominante.',
    triggers: [],
  };
}

interface GeminiSentimentPayload {
  sentiment?: SentimentLabel;
  score?: number;
  frustrationLevel?: FrustrationLevel;
  rationale?: string;
  triggers?: string[];
}

export async function analyzeSentiment(text: string, history: Message[] = []): Promise<SentimentResult> {
  const heuristic = classifySentimentHeuristic(text, history);
  const llm = getLLMClient();

  if (!llm.isConfigured()) {
    return heuristic;
  }

  const recentContext = history
    .slice(-6)
    .map((m) => `${m.senderType === 'student' ? 'ALUNO' : 'ASSISTENTE'}: ${m.content}`)
    .join('\n');

  const systemPrompt = `Você é um analisador de sentimento especializado em atendimento estudantil universitário em português brasileiro.
Classifique o sentimento da mensagem atual do aluno considerando o histórico recente.
Retorne APENAS um JSON válido com as chaves exatas:
{
  "sentiment": "positive | neutral | negative",
  "score": 0.0 a 1.0 (intensidade/confiança da classificação),
  "frustrationLevel": "low | medium | high",
  "rationale": "Justificativa curta e objetiva em português",
  "triggers": ["até 4 palavras ou expressões que motivaram a classificação"]
}`;

  const userPrompt = `HISTÓRICO RECENTE:\n${recentContext || '(Início da conversa)'}\n\nMENSAGEM ATUAL DO ALUNO:\n"${text}"`;

  const raw = await llm.generateJson<GeminiSentimentPayload>(systemPrompt, userPrompt);
  if (raw && (raw.sentiment === 'positive' || raw.sentiment === 'neutral' || raw.sentiment === 'negative')) {
    const frustrationLevel: FrustrationLevel =
      raw.frustrationLevel === 'high' || raw.frustrationLevel === 'medium' || raw.frustrationLevel === 'low'
        ? raw.frustrationLevel
        : raw.sentiment === 'negative' && (raw.score ?? 0.7) >= 0.8
          ? 'high'
          : 'low';

    return {
      sentiment: raw.sentiment,
      score: typeof raw.score === 'number' ? Math.max(0, Math.min(1, Number(raw.score.toFixed(3)))) : heuristic.score,
      frustrationLevel: heuristic.frustrationLevel === 'high' ? 'high' : frustrationLevel,
      method: 'gemini',
      rationale: raw.rationale?.trim() || heuristic.rationale,
      triggers: Array.isArray(raw.triggers) ? raw.triggers.slice(0, 5).map(String) : heuristic.triggers,
    };
  }

  return heuristic;
}
