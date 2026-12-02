import type { SentimentLabel } from '../types/domain.js';
import { normalizeText } from '../utils/textUtils.js';

const POSITIVE_LEXICON = [
  'obrigado', 'obrigada', 'valeu', 'excelente', 'otimo', 'otima', 'perfeito', 'maravilha',
  'parabens', 'muito bom', 'ajudou muito', 'gratidao', 'legal', 'show', 'adoro', 'resolvido',
  'fantastico', 'agradeço', 'agradeco', 'top',
];

const NEGATIVE_LEXICON = [
  'absurdo', 'reclamacao', 'reclamar', 'pessimo', 'pessima', 'horrivel', 'raiva', 'irritado',
  'irritada', 'frustrado', 'frustrada', 'nao funciona', 'ninguem resolve', 'descaso', 'demora',
  'cobranca indevida', 'erro grave', 'indignado', 'indignada', 'insatisfeito', 'insatisfeita',
  'procon', 'processar', 'cancelar tudo', 'vergonha', 'estressado', 'cansado de esperar',
  'pior', 'terrivel', 'inaceitavel', 'nao consigo de jeito nenhum',
];

export interface HeuristicSentimentResult {
  sentiment: SentimentLabel;
  score: number;
  rationale: string;
}

export function classifySentimentHeuristic(text: string): HeuristicSentimentResult {
  const norm = normalizeText(text);
  let posHits = 0;
  let negHits = 0;

  for (const term of POSITIVE_LEXICON) {
    if (norm.includes(term)) posHits++;
  }
  for (const term of NEGATIVE_LEXICON) {
    if (norm.includes(term)) negHits++;
  }

  // Exclamation marks combined with negative words intensify negative sentiment
  if (negHits > posHits) {
    return {
      sentiment: 'negative',
      score: Math.min(0.95, 0.65 + negHits * 0.1),
      rationale: 'Classificação heurística: termos de insatisfação, reclamação ou frustração detectados na mensagem.',
    };
  }

  if (posHits > negHits) {
    return {
      sentiment: 'positive',
      score: Math.min(0.95, 0.65 + posHits * 0.1),
      rationale: 'Classificação heurística: termos de agradecimento ou satisfação detectados na mensagem.',
    };
  }

  return {
    sentiment: 'neutral',
    score: 0.5,
    rationale: 'Classificação heurística: tom informativo/objetivo sem carga emocional predominante.',
  };
}
