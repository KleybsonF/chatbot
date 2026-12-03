import type { DatabaseRepository } from '../database/repository.js';
import type { Conversation, HandoffRecord, Message } from '../types/domain.js';
import { MultiAgentOrchestrator } from '../agents/orchestrator.js';
import { analyzeSentiment } from '../agents/sentimentAnalyzer.js';
import { maskPersonalDataForLogs, sanitizeUserText } from '../utils/security.js';
import { logger } from '../utils/logger.js';
import { notifyN8NHandoff } from './integrationService.js';

export const WELCOME_MESSAGE =
  'Olá! Seja bem-vindo à Central do Aluno do Instituto Horizonte. Sou seu assistente virtual e estou aqui para ajudar com questões acadêmicas, financeiras, matrículas e documentação. Como posso ajudar hoje?';

export interface SendMessageResult {
  conversation: Conversation;
  studentMessage: Message;
  agentMessage: Message | null;
  handoff: HandoffRecord | null;
  botSilenced: boolean;
}

export class ChatService {
  private orchestrator: MultiAgentOrchestrator;

  constructor(private readonly db: DatabaseRepository) {
    this.orchestrator = new MultiAgentOrchestrator(db);
  }

  async startConversation(input?: {
    studentName?: string | null;
    channel?: 'web' | 'whatsapp_waha' | 'api';
  }): Promise<{ conversation: Conversation; messages: Message[] }> {
    const cleanName = input?.studentName ? sanitizeUserText(input.studentName).slice(0, 100) : null;
    const conversation = await this.db.createConversation({
      studentName: cleanName,
      channel: input?.channel ?? 'web',
      subject: 'Recepção inicial',
    });

    const welcomeMsg = await this.db.addMessage({
      conversationId: conversation.id,
      senderType: 'agent',
      agentSlug: 'generalist',
      agentName: 'Agente Generalista',
      content: WELCOME_MESSAGE,
      metadata: {
        intent: 'boas_vindas',
        confidence: 1,
      },
    });

    return { conversation, messages: [welcomeMsg] };
  }

  async sendMessage(params: {
    conversationId: string;
    content: string;
    studentName?: string | null;
  }): Promise<SendMessageResult> {
    const conversation = await this.db.getConversationById(params.conversationId);
    if (!conversation) {
      throw Object.assign(new Error('Conversa não encontrada.'), { statusCode: 404 });
    }

    const cleanContent = sanitizeUserText(params.content);
    if (!cleanContent) {
      throw Object.assign(new Error('A mensagem não pode estar vazia.'), { statusCode: 400 });
    }

    if (params.studentName && !conversation.studentName) {
      await this.db.updateConversation(conversation.id, {
        studentName: sanitizeUserText(params.studentName).slice(0, 100),
      });
    }

    // 1. Carrega histórico anterior antes de gravar a nova mensagem
    const priorHistory = await this.db.listMessages(conversation.id);

    // 2. Persiste a mensagem do aluno
    const studentMessage = await this.db.addMessage({
      conversationId: conversation.id,
      senderType: 'student',
      content: cleanContent,
    });

    logger.info('Processing student message', {
      conversationId: conversation.id,
      status: conversation.status,
      preview: maskPersonalDataForLogs(cleanContent.slice(0, 120)),
    });

    // REGRA CRÍTICA: Uma vez transferida para atendimento humano, NENHUM agente digital
    // deve enviar novas mensagens automáticas nesta conversa.
    if (conversation.status === 'awaiting_human') {
      const sentiment = await analyzeSentiment(cleanContent, priorHistory);

      await this.db.createSentimentAnalysis({
        conversationId: conversation.id,
        messageId: studentMessage.id,
        sentiment: sentiment.sentiment,
        score: sentiment.score,
        method: sentiment.method,
        rationale: sentiment.rationale,
      });

      const updatedConversation = await this.db.updateConversation(conversation.id, {
        sentiment: sentiment.sentiment,
      });

      logger.info('Digital agents silenced (conversation awaiting human)', {
        conversationId: conversation.id,
        sentiment: sentiment.sentiment,
      });

      return {
        conversation: updatedConversation ?? conversation,
        studentMessage,
        agentMessage: null,
        handoff: null,
        botSilenced: true,
      };
    }

    // 3. Orquestra os agentes (Sentimento -> Escalonamento -> Generalista -> Especialista -> Base de Conhecimento)
    const orchestration = await this.orchestrator.processMessage({
      studentMessage: cleanContent,
      history: priorHistory,
      currentAgentSlug: conversation.currentAgentSlug,
    });

    // 4. Registra classificação de sentimento detalhada
    await this.db.createSentimentAnalysis({
      conversationId: conversation.id,
      messageId: studentMessage.id,
      sentiment: orchestration.sentiment,
      score: orchestration.sentimentScore,
      method: orchestration.sentimentMethod,
      rationale: orchestration.sentimentRationale,
    });

    // 5. Se necessário, registra encaminhamento para atendimento humano
    let handoff: HandoffRecord | null = null;
    if (orchestration.requiresHumanHandoff) {
      handoff = await this.db.createHandoff({
        conversationId: conversation.id,
        triggerMessageId: studentMessage.id,
        subject: orchestration.subject,
        reason: orchestration.handoffReason || 'Encaminhamento automático para atendimento humano.',
      });

      void notifyN8NHandoff({
        handoffId: handoff.id,
        conversationId: conversation.id,
        studentName: conversation.studentName,
        subject: orchestration.subject,
        reason: handoff.reason,
        createdAt: handoff.createdAt,
      });
    }

    // 6. Persiste resposta do agente com metadados completos de auditoria
    const agentMessage = await this.db.addMessage({
      conversationId: conversation.id,
      senderType: 'agent',
      agentSlug: orchestration.respondingAgent.slug,
      agentName: orchestration.respondingAgent.name,
      content: orchestration.replyText,
      metadata: {
        routedBy: orchestration.routedBy,
        intent: orchestration.intent,
        confidence: orchestration.confidence,
        kbArticleIds: orchestration.usedArticles.map((a) => a.id),
        kbArticleTitles: orchestration.usedArticles.map((a) => a.title),
        aiMode: orchestration.aiMode,
        handoffTriggered: orchestration.requiresHumanHandoff,
        handoffOffered: orchestration.offerHumanHandoff,
        offeredHandoffSubject: orchestration.offerHumanHandoff ? orchestration.subject : undefined,
        offeredHandoffReason: orchestration.offerHumanHandoff ? orchestration.handoffReason : undefined,
        handoffId: handoff?.id,
        handoffReason: orchestration.handoffReason,
        clarificationRequested: orchestration.clarificationRequested,
        outOfScope: orchestration.outOfScope,
      },
    });

    // 7. Atualiza estado consolidado da conversa
    const nextStatus = orchestration.requiresHumanHandoff
      ? 'awaiting_human'
      : conversation.status === 'resolved'
        ? 'active'
        : conversation.status;

    const shouldUpdateSubject =
      orchestration.subject &&
      orchestration.subject !== 'Continuação do atendimento' &&
      orchestration.subject !== 'Recepção inicial' &&
      orchestration.subject !== 'Encerramento cordial';

    const updatedConversation = await this.db.updateConversation(conversation.id, {
      subject: shouldUpdateSubject ? orchestration.subject : conversation.subject,
      currentAgentSlug: orchestration.respondingAgent.slug,
      status: nextStatus,
      sentiment: orchestration.sentiment,
      closedAt: nextStatus === 'active' ? null : conversation.closedAt,
    });

    return {
      conversation: updatedConversation ?? conversation,
      studentMessage,
      agentMessage,
      handoff,
      botSilenced: false,
    };
  }
}
