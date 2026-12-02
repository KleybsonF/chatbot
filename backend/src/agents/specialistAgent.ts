import type { AgentConfig, AIMode, KnowledgeArticle, Message } from '../types/domain.js';
import type { KnowledgeRetriever } from '../knowledge-base/retriever.js';
import { getLLMClient } from './llmClient.js';
import { buildSpecialistPrompt } from './promptBuilder.js';
import { buildLocalSpecialistResponse } from './localFallbackEngine.js';

interface GeminiSpecialistPayload {
  answer?: string;
  answeredFromKnowledgeBase?: boolean;
  requiresHumanHandoff?: boolean;
  handoffReason?: string;
  usedArticleIds?: string[];
}

export interface SpecialistResponse {
  answer: string;
  answeredFromKnowledgeBase: boolean;
  requiresHumanHandoff: boolean;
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
          'Este especialista não possui uma categoria de base de conhecimento vinculada no momento. Estou encaminhando sua solicitação para atendimento humano.',
        answeredFromKnowledgeBase: false,
        requiresHumanHandoff: true,
        handoffReason: `Especialista ${params.agent.name} sem categoria de base de conhecimento configurada.`,
        usedArticles: [],
        aiMode: getLLMClient().isConfigured() ? 'gemini' : 'local-fallback',
      };
    }

    // 1. Consulta estritamente a base de conhecimento da categoria do especialista
    // Se a mensagem for curta/follow-up, combinamos com a última mensagem do aluno para recuperar contexto
    let searchQuery = params.studentMessage;
    if (params.studentMessage.trim().split(/\s+/).length <= 4 && params.history.length > 0) {
      const prevStudentMsg = [...params.history].reverse().find((m) => m.senderType === 'student');
      if (prevStudentMsg) {
        searchQuery = `${params.studentMessage} ${prevStudentMsg.content}`;
      }
    }

    const retrieval = await this.retriever.searchByCategory(params.agent.categorySlug, searchQuery, 3);
    const candidateArticles = retrieval.articles.map((r) => r.article);

    // 2. Se o retriever detectou ausência explícita de dado sensível/específico (ex: valor exato de multa),
    // bloqueia imediatamente qualquer chance de alucinação e aciona encaminhamento humano!
    if (retrieval.missingSpecificInfoReason) {
      const fallback = buildLocalSpecialistResponse({ agent: params.agent, retrieval });
      return {
        answer: fallback.answer,
        answeredFromKnowledgeBase: false,
        requiresHumanHandoff: true,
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
        const requiresHandoff = Boolean(raw.requiresHumanHandoff) || raw.answeredFromKnowledgeBase === false;

        return {
          answer: raw.answer.trim(),
          answeredFromKnowledgeBase: Boolean(raw.answeredFromKnowledgeBase),
          requiresHumanHandoff: requiresHandoff,
          handoffReason: requiresHandoff
            ? raw.handoffReason?.trim() ||
              `Informações insuficientes na base do ${params.agent.name} para responder com segurança.`
            : undefined,
          usedArticles: usedArticles.length > 0 ? usedArticles : raw.answeredFromKnowledgeBase ? candidateArticles.slice(0, 1) : [],
          aiMode: 'gemini',
        };
      }
    }

    // 3. Fallback local estritamente fundamentado na base de conhecimento
    const local = buildLocalSpecialistResponse({ agent: params.agent, retrieval });
    const usedSet = new Set(local.usedArticleIds);
    return {
      answer: local.answer,
      answeredFromKnowledgeBase: local.answeredFromKnowledgeBase,
      requiresHumanHandoff: local.requiresHumanHandoff,
      handoffReason: local.handoffReason || undefined,
      usedArticles: candidateArticles.filter((a) => usedSet.has(a.id)),
      aiMode: 'local-fallback',
    };
  }
}
