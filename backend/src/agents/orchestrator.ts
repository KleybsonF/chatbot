import type { DatabaseRepository } from '../database/repository.js';
import type { AgentConfig, AgentSlug, AIMode, KnowledgeArticle, Message, SentimentLabel } from '../types/domain.js';
import { KnowledgeRetriever } from '../knowledge-base/retriever.js';
import { GeneralistAgent } from './generalistAgent.js';
import { SpecialistAgent } from './specialistAgent.js';
import { analyzeSentiment, type FrustrationLevel } from './sentimentAnalyzer.js';
import { evaluateHumanEscalation } from './escalationDetector.js';

export interface OrchestrationOutput {
  replyText: string;
  respondingAgent: AgentConfig;
  routedBy: string;
  intent: string;
  subject: string;
  confidence: number;
  usedArticles: KnowledgeArticle[];
  requiresHumanHandoff: boolean;
  handoffReason?: string;
  clarificationRequested: boolean;
  outOfScope: boolean;
  sentiment: SentimentLabel;
  sentimentScore: number;
  sentimentMethod: 'gemini' | 'heuristic';
  sentimentRationale: string;
  frustrationLevel: FrustrationLevel;
  aiMode: AIMode;
}

export class MultiAgentOrchestrator {
  private generalistAgent: GeneralistAgent;
  private specialistAgent: SpecialistAgent;

  constructor(private readonly db: DatabaseRepository) {
    const retriever = new KnowledgeRetriever(db);
    this.generalistAgent = new GeneralistAgent();
    this.specialistAgent = new SpecialistAgent(retriever);
  }

  async processMessage(params: {
    studentMessage: string;
    history: Message[];
    currentAgentSlug?: AgentSlug;
  }): Promise<OrchestrationOutput> {
    const [allAgents, publishedArticles, sentimentResult] = await Promise.all([
      this.db.listAgents(),
      this.db.listKnowledge({ published: true }),
      analyzeSentiment(params.studentMessage, params.history),
    ]);

    const generalist = allAgents.find((a) => a.slug === 'generalist') ?? allAgents[0];
    const specialists = allAgents.filter((a) => a.slug !== 'generalist');

    // Passo 1: Avaliação dedicada de escalonamento humano (pedido explícito, frustração alta,
    // reclamação formal/ouvidoria, ação individual na conta ou falha repetida de atendimento anterior)
    const escalation = evaluateHumanEscalation({
      studentMessage: params.studentMessage,
      history: params.history,
      sentiment: sentimentResult,
    });

    if (escalation.shouldEscalate) {
      return {
        replyText:
          'Entendi a sua situação e vou transferir seu atendimento agora mesmo para um atendente humano da equipe do Instituto Horizonte.\n\nSua conversa foi registrada com o status **Aguardando atendimento humano**. A partir deste momento, os assistentes digitais serão pausados nesta conversa para que nossa equipe humana dê continuidade diretamente com você. Caso queira complementar com mais informações enquanto aguarda, suas mensagens continuarão sendo registradas no histórico.',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: `escalonamento_${escalation.category}`,
        subject: escalation.subject,
        confidence: 0.96,
        usedArticles: [],
        requiresHumanHandoff: true,
        handoffReason: escalation.reason,
        clarificationRequested: false,
        outOfScope: false,
        sentiment: sentimentResult.sentiment,
        sentimentScore: sentimentResult.score,
        sentimentMethod: sentimentResult.method,
        sentimentRationale: sentimentResult.rationale,
        frustrationLevel: sentimentResult.frustrationLevel,
        aiMode: sentimentResult.method === 'gemini' ? 'gemini' : 'local-fallback',
      };
    }

    // Passo 2: Agente Generalista interpreta a mensagem e classifica intenção/roteamento
    const routing = await this.generalistAgent.route({
      generalist,
      specialists,
      history: params.history,
      studentMessage: params.studentMessage,
      currentAgentSlug: params.currentAgentSlug,
      publishedArticles,
    });

    // Consolida sentimento dando prioridade à análise dedicada (evita perder sinais negativos)
    const finalSentiment: SentimentLabel =
      sentimentResult.sentiment === 'negative'
        ? 'negative'
        : routing.sentiment === 'negative'
          ? 'negative'
          : sentimentResult.sentiment !== 'neutral'
            ? sentimentResult.sentiment
            : routing.sentiment;

    // Passo 3: Se o próprio roteador LLM sinalizou encaminhamento humano
    if (routing.requiresHumanHandoff) {
      return {
        replyText:
          'Compreendo perfeitamente. Vou transferir sua conversa agora mesmo para o atendimento humano da equipe do Instituto Horizonte.\n\nSua conversa foi marcada como **Aguardando atendimento humano** e os assistentes digitais não enviarão novas respostas automáticas neste atendimento. Você ainda pode deixar informações adicionais aqui, que ficarão salvas para o atendente.',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: routing.intent,
        subject: routing.subject,
        confidence: routing.confidence,
        usedArticles: [],
        requiresHumanHandoff: true,
        handoffReason:
          routing.handoffReason || 'Solicitação encaminhada para atendimento humano pelo Agente Generalista.',
        clarificationRequested: false,
        outOfScope: false,
        sentiment: finalSentiment,
        sentimentScore: sentimentResult.score,
        sentimentMethod: sentimentResult.method,
        sentimentRationale: sentimentResult.rationale,
        frustrationLevel: sentimentResult.frustrationLevel,
        aiMode: routing.aiMode,
      };
    }

    // Passo 4: Mensagem fora do escopo, ambígua ou saudação -> Generalista responde sem inventar dados
    if (routing.outOfScope || routing.requiresClarification || routing.targetAgent === 'generalist') {
      const reply =
        routing.clarificationQuestion ||
        'Para que eu encaminhe você ao especialista correto (Matrícula e Documentação, Financeiro ou Acadêmico), poderia me informar um pouco mais de detalhes sobre a sua dúvida?';

      return {
        replyText: reply,
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: routing.intent,
        subject: routing.subject,
        confidence: routing.confidence,
        usedArticles: [],
        requiresHumanHandoff: false,
        clarificationRequested: routing.requiresClarification,
        outOfScope: routing.outOfScope,
        sentiment: finalSentiment,
        sentimentScore: sentimentResult.score,
        sentimentMethod: sentimentResult.method,
        sentimentRationale: sentimentResult.rationale,
        frustrationLevel: sentimentResult.frustrationLevel,
        aiMode: routing.aiMode,
      };
    }

    // Passo 5: Encaminhamento para o Especialista selecionado
    const targetSpecialist = specialists.find((s) => s.slug === routing.targetAgent);
    if (!targetSpecialist || !targetSpecialist.isActive) {
      return {
        replyText: `No momento, o agente especialista para o assunto **${routing.subject}** está temporariamente desativado na configuração da central. Encaminhei sua conversa para o atendimento humano e pausei as respostas automáticas neste atendimento.`,
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: routing.intent,
        subject: routing.subject,
        confidence: routing.confidence,
        usedArticles: [],
        requiresHumanHandoff: true,
        handoffReason: `Especialista "${routing.targetAgent}" inativo ou indisponível no painel administrativo.`,
        clarificationRequested: false,
        outOfScope: false,
        sentiment: finalSentiment,
        sentimentScore: sentimentResult.score,
        sentimentMethod: sentimentResult.method,
        sentimentRationale: sentimentResult.rationale,
        frustrationLevel: sentimentResult.frustrationLevel,
        aiMode: routing.aiMode,
      };
    }

    // Passo 6: Especialista consulta exclusivamente sua base de conhecimento
    const specialistResult = await this.specialistAgent.respond({
      agent: targetSpecialist,
      history: params.history,
      studentMessage: params.studentMessage,
    });

    return {
      replyText: specialistResult.answer,
      respondingAgent: targetSpecialist,
      routedBy: generalist.slug,
      intent: routing.intent,
      subject: routing.subject,
      confidence: routing.confidence,
      usedArticles: specialistResult.usedArticles,
      requiresHumanHandoff: specialistResult.requiresHumanHandoff,
      handoffReason: specialistResult.handoffReason,
      clarificationRequested: false,
      outOfScope: false,
      sentiment: finalSentiment,
      sentimentScore: sentimentResult.score,
      sentimentMethod: sentimentResult.method,
      sentimentRationale: sentimentResult.rationale,
      frustrationLevel: sentimentResult.frustrationLevel,
      aiMode: specialistResult.aiMode,
    };
  }
}
