import type { DatabaseRepository } from '../database/repository.js';
import type { KnowledgeArticle } from '../types/domain.js';
import { normalizeText, stemPtLite, tokenizePt } from '../utils/textUtils.js';

export interface RetrievedKnowledge {
  article: KnowledgeArticle;
  score: number;
  matchedTerms: string[];
}

export interface RetrievalResult {
  articles: RetrievedKnowledge[];
  hasSufficientCoverage: boolean;
  missingSpecificInfoReason?: string;
}

const SPECIFIC_UNSUPPORTED_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  {
    regex:
      /\b(valor exato|quanto e a multa|percentual da multa|porcentagem da multa|taxa de multa|multa por atraso|juros por dia|juros de atraso|valor da multa|quanto de juros)\b/i,
    reason: 'Consulta sobre valor ou percentual exato de multa/juros por atraso não cadastrado na base oficial.',
  },
  {
    regex:
      /\b(quanto custa a mensalidade|valor da mensalidade|preco do curso|valor exato da taxa|quanto custa a segunda via|valor do desconto exato|percentual de bolsa|desconto de \d+%)\b/i,
    reason: 'Consulta sobre valores monetários exatos ou percentuais de desconto/taxa não cadastrados na base oficial.',
  },
  {
    regex:
      /\b(minha nota na|qual foi minha nota|quantas faltas eu tenho|meu saldo devedor|quanto eu devo|confirmar meu estorno agora|cancelar minha matricula agora|trancar minha matricula agora)\b/i,
    reason: 'Solicitação dependente de consulta a dados individuais do estudante ou execução administrativa direta.',
  },
];

export class KnowledgeRetriever {
  constructor(private readonly db: DatabaseRepository) {}

  async searchByCategory(
    categorySlug: string,
    query: string,
    maxResults = 3
  ): Promise<RetrievalResult> {
    const publishedArticles = await this.db.listKnowledge({
      categorySlug,
      published: true,
    });

    const normalizedQuery = normalizeText(query);
    const queryTokens = tokenizePt(query);
    const queryStems = new Set(queryTokens.map(stemPtLite));

    // Proteção anti-alucinação para perguntas por valores exatos, multas/juros ou dados pessoais
    for (const pattern of SPECIFIC_UNSUPPORTED_PATTERNS) {
      if (pattern.regex.test(normalizedQuery)) {
        const hasExplicitNumericPolicyAnswer = publishedArticles.some((art) => {
          const hay = normalizeText(`${art.title} ${art.questionOrTopic} ${art.officialAnswer} ${art.keywords.join(' ')}`);
          if (/multa|juros/.test(normalizedQuery)) {
            return /\b(multa|juros)\b/.test(hay) && /(\d+%|\br\$|\d+,\d{2})/.test(art.officialAnswer.toLowerCase());
          }
          if (/mensalidade|preco|custa|desconto|bolsa|taxa/.test(normalizedQuery)) {
            return /(\br\$|\d+%|\d+,\d{2})/.test(art.officialAnswer.toLowerCase());
          }
          return false;
        });

        if (!hasExplicitNumericPolicyAnswer) {
          return {
            articles: [],
            hasSufficientCoverage: false,
            missingSpecificInfoReason: pattern.reason,
          };
        }
      }
    }

    if (publishedArticles.length === 0 || queryTokens.length === 0) {
      return { articles: [], hasSufficientCoverage: false };
    }

    // Calcula frequência documental (DF) na categoria para dar maior peso a termos específicos (ex.: "tcc", "fies", "diploma")
    const docFreq = new Map<string, number>();
    const articleCache = publishedArticles.map((article) => {
      const normTitle = normalizeText(article.title);
      const normQuestion = normalizeText(article.questionOrTopic);
      const normAnswer = normalizeText(article.officialAnswer);
      const normKeywords = article.keywords.map(normalizeText).filter(Boolean);

      const titleStems = new Set(tokenizePt(normTitle).map(stemPtLite));
      const questionStems = new Set(tokenizePt(normQuestion).map(stemPtLite));
      const answerStems = new Set(tokenizePt(normAnswer).map(stemPtLite));
      const allStems = new Set([...titleStems, ...questionStems, ...answerStems]);

      for (const stem of allStems) {
        docFreq.set(stem, (docFreq.get(stem) ?? 0) + 1);
      }

      return { article, normTitle, normQuestion, normKeywords, titleStems, questionStems, answerStems };
    });

    const totalDocs = publishedArticles.length;
    const scored: RetrievedKnowledge[] = [];

    for (const item of articleCache) {
      let score = 0;
      const matchedTerms = new Set<string>();

      // 1. Match de frases/palavras-chave exatas (sinal mais forte)
      for (const kw of item.normKeywords) {
        const kwRegex = new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i');
        if (kwRegex.test(normalizedQuery)) {
          const wordCount = kw.split(' ').length;
          score += wordCount >= 2 ? 6.2 : 3.8;
          matchedTerms.add(kw);
        } else {
          const kwStems = tokenizePt(kw).map(stemPtLite);
          const overlap = kwStems.filter((t) => queryStems.has(t));
          if (kwStems.length >= 2 && overlap.length === kwStems.length) {
            score += 4.2;
            matchedTerms.add(kw);
          }
        }
      }

      // 2. Match ponderado por IDF em Título, Pergunta e Resposta
      for (const token of queryTokens) {
        const stem = stemPtLite(token);
        const df = docFreq.get(stem) ?? 1;
        const idf = Math.log(1 + totalDocs / df) + 0.5;

        if (item.titleStems.has(stem)) {
          score += 2.2 * idf;
          matchedTerms.add(token);
        }
        if (item.questionStems.has(stem)) {
          score += 1.6 * idf;
          matchedTerms.add(token);
        }
        if (item.answerStems.has(stem)) {
          score += 0.45 * idf;
        }
      }

      const normalizedScore = Number((score / Math.max(1, Math.sqrt(queryTokens.length))).toFixed(3));

      if (normalizedScore >= 1.45) {
        scored.push({
          article: item.article,
          score: normalizedScore,
          matchedTerms: [...matchedTerms],
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, maxResults);

    return {
      articles: top,
      hasSufficientCoverage: top.length > 0 && top[0].score >= 1.7,
    };
  }
}
