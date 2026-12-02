import type { AgentConfig, AgentSlug, KnowledgeArticle, Message, RoutingDecision, SentimentLabel } from '../types/domain.js';
import { getLLMClient } from './llmClient.js';
import { buildGeneralistRouterPrompt } from './promptBuilder.js';
import { routeWithLocalFallback } from './localFallbackEngine.js';

interface GeminiRouterPayload {
  intent?: string;
  targetAgent?: string;
  subject?: string;
  confidence?: number;
  requiresClarification?: boolean;
  clarificationQuestion?: string;
  requiresHumanHandoff?: boolean;
  handoffReason?: string;
  outOfScope?: boolean;
  sentiment?: SentimentLabel;
  sentimentRationale?: string;
}

export class GeneralistAgent {
  async route(params: {
    generalist: AgentConfig;
    specialists: AgentConfig[];
    history: Message[];
    studentMessage: string;
    currentAgentSlug?: AgentSlug;
    publishedArticles?: KnowledgeArticle[];
  }): Promise<RoutingDecision> {
    const llm = getLLMClient();
    const validSlugs = new Set<string>(['generalist', ...params.specialists.map((s) => s.slug)]);

    if (llm.isConfigured()) {
      const { systemPrompt, userPrompt } = buildGeneralistRouterPrompt({
        generalist: params.generalist,
        specialists: params.specialists,
        history: params.history,
        studentMessage: params.studentMessage,
      });

      const raw = await llm.generateJson<GeminiRouterPayload>(systemPrompt, userPrompt);
      if (raw && raw.targetAgent && validSlugs.has(raw.targetAgent)) {
        const sentiment: SentimentLabel =
          raw.sentiment === 'positive' || raw.sentiment === 'negative' || raw.sentiment === 'neutral'
            ? raw.sentiment
            : 'neutral';

        return {
          intent: raw.intent || 'triagem_geral',
          targetAgent: raw.targetAgent as AgentSlug,
          subject: raw.subject?.trim() || 'Atendimento Geral',
          confidence: typeof raw.confidence === 'number' ? Math.max(0, Math.min(1, raw.confidence)) : 0.85,
          requiresClarification: Boolean(raw.requiresClarification),
          clarificationQuestion: raw.clarificationQuestion?.trim() || undefined,
          requiresHumanHandoff: Boolean(raw.requiresHumanHandoff),
          handoffReason: raw.handoffReason?.trim() || undefined,
          outOfScope: Boolean(raw.outOfScope),
          sentiment,
          sentimentRationale: raw.sentimentRationale?.trim() || 'Classificado pelo Agente Generalista via Gemini API.',
          aiMode: 'gemini',
        };
      }
    }

    return routeWithLocalFallback({
      studentMessage: params.studentMessage,
      history: params.history,
      currentAgentSlug: params.currentAgentSlug,
      specialists: params.specialists,
      publishedArticles: params.publishedArticles,
    });
  }
}
