import { Router } from 'express';
import { z } from 'zod';
import { getDatabase } from '../database/index.js';
import { ChatService } from '../services/chatService.js';

export const integrationRoutes = Router();

const wahaIncomingSchema = z.object({
  conversationId: z.string().optional(),
  senderName: z.string().max(100).optional(),
  body: z.string().min(1).max(2000),
});

/**
 * Ponto de integração preparado para WhatsApp via WAHA + N8N.
 * Se WAHA_WEBHOOK_SECRET estiver definido no .env, exige o header X-Webhook-Secret.
 */
integrationRoutes.post('/waha/webhook', async (req, res, next) => {
  try {
    const configuredSecret = process.env.WAHA_WEBHOOK_SECRET?.trim();
    if (configuredSecret) {
      const provided = req.headers['x-webhook-secret'];
      if (provided !== configuredSecret) {
        res.status(401).json({ error: 'Token de webhook inválido.' });
        return;
      }
    }

    const parsed = wahaIncomingSchema.parse(req.body);
    const chatService = new ChatService(getDatabase());

    let conversationId = parsed.conversationId;
    if (!conversationId) {
      const created = await chatService.startConversation({
        studentName: parsed.senderName ?? 'Aluno WhatsApp',
        channel: 'whatsapp_waha',
      });
      conversationId = created.conversation.id;
    }

    const result = await chatService.sendMessage({
      conversationId,
      content: parsed.body,
      studentName: parsed.senderName,
    });

    res.json({
      conversationId: result.conversation.id,
      reply: result.agentMessage?.content ?? null,
      agentName: result.agentMessage?.agentName ?? null,
      status: result.conversation.status,
      handoffTriggered: Boolean(result.handoff),
      botSilenced: result.botSilenced,
    });
  } catch (err) {
    next(err);
  }
});
