import { Router } from 'express';
import { z } from 'zod';
import { getDatabase } from '../database/index.js';
import { ChatService } from '../services/chatService.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';

export const chatRoutes = Router();

const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });

const startConversationSchema = z.object({
  studentName: z.string().max(100).optional().nullable(),
});

const sendMessageSchema = z.object({
  content: z.string().min(1, 'Digite uma mensagem.').max(2000, 'Mensagem muito longa (máximo 2000 caracteres).'),
  studentName: z.string().max(100).optional().nullable(),
});

chatRoutes.get('/agents', async (_req, res, next) => {
  try {
    const agents = await getDatabase().listAgents();
    // Expõe apenas informações públicas seguras (nunca expõe systemInstructions na área do aluno!)
    res.json({
      agents: agents.map((a) => ({
        slug: a.slug,
        name: a.name,
        specialty: a.specialty,
        description: a.description,
        isActive: a.isActive,
        isRouter: a.isRouter,
        accentColor: a.accentColor,
      })),
    });
  } catch (err) {
    next(err);
  }
});

chatRoutes.post('/conversations', chatLimiter, async (req, res, next) => {
  try {
    const parsed = startConversationSchema.parse(req.body ?? {});
    const chatService = new ChatService(getDatabase());
    const result = await chatService.startConversation({
      studentName: parsed.studentName,
      channel: 'web',
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

chatRoutes.get('/conversations/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const detail = await getDatabase().getConversationDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

chatRoutes.post('/conversations/:id/messages', chatLimiter, async (req, res, next) => {
  try {
    const parsed = sendMessageSchema.parse(req.body);
    const chatService = new ChatService(getDatabase());
    const result = await chatService.sendMessage({
      conversationId: String(req.params.id),
      content: parsed.content,
      studentName: parsed.studentName,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

chatRoutes.post('/conversations/:id/close', async (req, res, next) => {
  try {
    const updated = await getDatabase().updateConversation(String(req.params.id), {
      status: 'resolved',
      closedAt: new Date().toISOString(),
    });
    if (!updated) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
});
