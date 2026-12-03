import type { AgentConfig, AIMode, KnowledgeArticle, Message } from '../types/domain.js';
import type { KnowledgeRetriever } from '../knowledge-base/retriever.js';
import { getLLMClient } from './llmClient.js';
import { buildSpecialistPrompt } from './promptBuilder.js';
import { buildLocalSpecialistResponse } from './localFallbackEngine.js';

interface GeminiSpecialistPayload {
  answer?: string;
  answeredFromKnowledgeBase?: boolean;
  offerHumanHandoff?: boolean;
  requiresHumanHandoff?: boolean;
  handoffReason?: string;
  usedArticleIds?: string[];
}

export interface SpecialistResponse {
  answer: string;
  answeredFromKnowledgeBase: boolean;
  requiresHumanHandoff: boolean;
  offerHumanHandoff: boolean;
  handoffReason?: string;
  usedArticles: KnowledgeArticle[];
  aiMode: AIMode;
}

export class SpecialistAgent {
  constructor(private readonly retriever: KnowledgeRetriever) {}

  async respond(params: {
    agent: AgentConfig;
    history: Message[];
    studentMessage: string;
  }): Promise<SpecialistResponse> {
    if (!params.agent.categorySlug) {
      return {
        answer:
          'Este especialista não possui uma categoria de base de conhecimento vinculada no momento. Deseja que eu transfira sua conversa para um atendente humano? *(Responda **Sim** para transferir.)*',
        answeredFromKnowledgeBase: false,
        requiresHumanHandoff: false,
        offerHumanHandoff: true,
        handoffReason: `Especialista ${params.agent.name} sem categoria de base de conhecimento configurada.`,
        usedArticles: [],
        aiMode: getLLMClient().isConfigured() ? 'gemini' : 'local-fallback',
      };
    }

    let searchQuery = params.studentMessage;
    if (params.studentMessage.trim().split(/\s+/).length <= 4 && params.history.length > 0) {
      const prevStudentMsg = [...params.history].reverse().find((m) => m.senderType === 'student');
      if (prevStudentMsg) {
        searchQuery = `${params.studentMessage} ${prevStudentMsg.content}`;
      }
    }

    const retrieval = await this.retriever.searchByCategory(params.agent.categorySlug, searchQuery, 3);
    const candidateArticles = retrieval.articles.map((r) => r.article);

    // Proteção anti-alucinação: não inventa valores/multas ausentes e PERGUNTA se o aluno quer transferir
    if (retrieval.missingSpecificInfoReason) {
      const fallback = buildLocalSpecialistResponse({ agent: params.agent, retrieval });
      return {
        answer: fallback.answer,
        answeredFromKnowledgeBase: false,
        requiresHumanHandoff: false,
        offerHumanHandoff: true,
        handoffReason: retrieval.missingSpecificInfoReason,
        usedArticles: [],
        aiMode: getLLMClient().isConfigured() ? 'gemini' : 'local-fallback',
      };
    }

    const llm = getLLMClient();
    if (llm.isConfigured()) {
      const { systemPrompt, userPrompt } = buildSpecialistPrompt({
        agent: params.agent,
        history: params.history,
        studentMessage: params.studentMessage,
        kbArticles: candidateArticles,
      });

      const raw = await llm.generateJson<GeminiSpecialistPayload>(systemPrompt, userPrompt);
      if (raw && raw.answer?.trim()) {
        const usedIds = new Set(raw.usedArticleIds ?? []);
        const usedArticles = candidateArticles.filter((a) => usedIds.has(a.id));
        const shouldOfferHandoff =
          Boolean(raw.offerHumanHandoff) ||
          Boolean(raw.requiresHumanHandoff) ||
          raw.answeredFromKnowledgeBase === false;

        return {
          answer: raw.answer.trim(),
          answeredFromKnowledgeBase: Boolean(raw.answeredFromKnowledgeBase),
          requiresHumanHandoff: false,
          offerHumanHandoff: shouldOfferHandoff,
          handoffReason: shouldOfferHandoff
            ? raw.handoffReason?.trim() ||
              `Informações insuficientes na base do ${params.agent.name} para responder com segurança.`
            : undefined,
          usedArticles:
            usedArticles.length > 0
              ? usedArticles
              : raw.answeredFromKnowledgeBase
                ? candidateArticles.slice(0, 1)
                : [],
          aiMode: 'gemini',
        };
      }
    }

    const local = buildLocalSpecialistResponse({ agent: params.agent, retrieval });
    const usedSet = new Set(local.usedArticleIds);
    return {
      answer: local.answer,
      answeredFromKnowledgeBase: local.answeredFromKnowledgeBase,
      requiresHumanHandoff: local.requiresHumanHandoff,
      offerHumanHandoff: local.offerHumanHandoff,
      handoffReason: local.handoffReason || undefined,
      usedArticles: candidateArticles.filter((a) => usedSet.has(a.id)),
      aiMode: 'local-fallback',
    };
  }
}
