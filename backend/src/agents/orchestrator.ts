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
  offerHumanHandoff: boolean;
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

    // Passo 1: Avaliação dedicada de escalonamento humano
    // Só transfere imediatamente quando o aluno PEDE explicitamente ou CONFIRMA uma oferta anterior.
    // Nos demais casos (frustração, reclamação, ação individual, falha repetida), PERGUNTA antes se deseja transferir.
    const escalation = evaluateHumanEscalation({
      studentMessage: params.studentMessage,
      history: params.history,
      sentiment: sentimentResult,
    });

    if (escalation.action === 'immediate_transfer') {
      return {
        replyText:
          'Perfeito! Estou transferindo seu atendimento agora mesmo para um atendente humano da equipe do Instituto Horizonte.\n\nSua conversa foi registrada com o status **Aguardando atendimento humano** e os assistentes digitais foram pausados neste atendimento para que nossa equipe dê continuidade diretamente com você. Caso queira deixar informações adicionais enquanto aguarda, suas mensagens continuarão salvas no histórico.',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: `escalonamento_${escalation.category}`,
        subject: escalation.subject,
        confidence: 0.96,
        usedArticles: [],
        requiresHumanHandoff: true,
        offerHumanHandoff: false,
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

    if (escalation.action === 'decline_transfer') {
      return {
        replyText:
          'Sem problemas! Continuamos por aqui no autoatendimento. Me conte como posso ajudar você agora ou sobre qual outro assunto deseja tirar dúvida.',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: 'continuacao_sem_transferencia',
        subject: escalation.subject,
        confidence: 0.95,
        usedArticles: [],
        requiresHumanHandoff: false,
        offerHumanHandoff: false,
        clarificationRequested: true,
        outOfScope: false,
        sentiment: sentimentResult.sentiment,
        sentimentScore: sentimentResult.score,
        sentimentMethod: sentimentResult.method,
        sentimentRationale: sentimentResult.rationale,
        frustrationLevel: sentimentResult.frustrationLevel,
        aiMode: sentimentResult.method === 'gemini' ? 'gemini' : 'local-fallback',
      };
    }

    if (escalation.action === 'offer_transfer') {
      return {
        replyText:
          'Entendo a importância da sua situação e quero garantir que você tenha o melhor suporte possível. Como este caso pode exigir análise direta da nossa equipe administrativa, **você gostaria que eu transferisse este atendimento para um atendente humano?**\n\n*(Se quiser ser transferido agora, basta responder **Sim**. Se preferir tentar resolver por aqui ou explicar mais detalhes, pode continuar escrevendo normalmente.)*',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: `oferta_transferencia_${escalation.category}`,
        subject: escalation.subject,
        confidence: 0.9,
        usedArticles: [],
        requiresHumanHandoff: false,
        offerHumanHandoff: true,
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

    const finalSentiment: SentimentLabel =
      sentimentResult.sentiment === 'negative'
        ? 'negative'
        : routing.sentiment === 'negative'
          ? 'negative'
          : sentimentResult.sentiment !== 'neutral'
            ? sentimentResult.sentiment
            : routing.sentiment;

    // Passo 3: Se o roteador LLM sugerir handoff mas não foi pedido explícito, PERGUNTA antes se deseja transferir
    if (routing.requiresHumanHandoff) {
      return {
        replyText:
          'Analisei sua solicitação e acredito que nossa equipe humana poderá analisar este caso com mais segurança.\n\n**Deseja que eu transfira esta conversa para um atendente humano agora?** *(Responda **Sim** para confirmar a transferência ou me conte mais detalhes se preferir continuar por aqui.)*',
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: routing.intent,
        subject: routing.subject,
        confidence: routing.confidence,
        usedArticles: [],
        requiresHumanHandoff: false,
        offerHumanHandoff: true,
        handoffReason:
          routing.handoffReason || 'Solicitação sugerida para atendimento humano pelo Agente Generalista.',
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
        offerHumanHandoff: false,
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
        replyText: `No momento, o agente especialista para o assunto **${routing.subject}** está temporariamente desativado na configuração da central.\n\n**Deseja que eu transfira sua conversa para um atendente humano?** *(Responda **Sim** para confirmar.)*`,
        respondingAgent: generalist,
        routedBy: generalist.slug,
        intent: routing.intent,
        subject: routing.subject,
        confidence: routing.confidence,
        usedArticles: [],
        requiresHumanHandoff: false,
        offerHumanHandoff: true,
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
      offerHumanHandoff: specialistResult.offerHumanHandoff,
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
