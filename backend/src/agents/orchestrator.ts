import type { DatabaseRepository } from '../database/repository.js';
import type { AgentConfig, AgentSlug, AIMode, KnowledgeArticle, Message, SentimentLabel } from '../types/domain.js';
import { KnowledgeRetriever } from '../knowledge-base/retriever.js';
import { GeneralistAgent } from './generalistAgent.js';
import { SpecialistAgent } from './specialistAgent.js';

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
  sentimentRationale: string;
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
    const [allAgents, publishedArticles] = await Promise.all([
      this.db.listAgents(),
      this.db.listKnowledge({ published: true }),
    ]);
    const generalist = allAgents.find((a) => a.slug === 'generalist') ?? allAgents[0];
    const specialists = allAgents.filter((a) => a.slug !== 'generalist');

    // Passo 1: Agente Generalista interpreta a mensagem, classifica intenção e sentimento
    const routing = await this.generalistAgent.route({
      generalist,
      specialists,
      history: params.history,
      studentMessage: params.studentMessage,
      currentAgentSlug: params.currentAgentSlug,
      publishedArticles,
    });

    // Passo 2: Pedido explícito ou triagem para atendimento humano
    if (routing.requiresHumanHandoff) {
      return {
        replyText:
          'Compreendo perfeitamente. Vou encaminhar sua conversa agora mesmo para o atendimento humano da equipe do Instituto Horizonte.\n\nRegistramos o assunto da sua solicitação e alteramos o status do atendimento para **Aguardando atendimento humano**. Assim que um atendente da equipe assumir o chamado, dará continuidade por meio dos canais institucionais.',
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
        sentiment: routing.sentiment,
        sentimentRationale: routing.sentimentRationale,
        aiMode: routing.aiMode,
      };
    }

    // Passo 3: Mensagem fora do escopo, ambígua ou saudação -> Generalista responde sem inventar dados de especialistas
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
        sentiment: routing.sentiment,
        sentimentRationale: routing.sentimentRationale,
        aiMode: routing.aiMode,
      };
    }

    // Passo 4: Encaminhamento para o Especialista selecionado
    const targetSpecialist = specialists.find((s) => s.slug === routing.targetAgent);
    if (!targetSpecialist || !targetSpecialist.isActive) {
      return {
        replyText: `No momento, o agente especialista para o assunto **${routing.subject}** está temporariamente desativado na configuração da central. Para garantir que você seja atendido com segurança, encaminhei sua conversa para o atendimento humano.`,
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
        sentiment: routing.sentiment,
        sentimentRationale: routing.sentimentRationale,
        aiMode: routing.aiMode,
      };
    }

    // Passo 5: Especialista consulta sua base exclusiva e gera resposta fundamentada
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
      sentiment: routing.sentiment,
      sentimentRationale: routing.sentimentRationale,
      aiMode: specialistResult.aiMode,
    };
  }
}
