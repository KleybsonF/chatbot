import { Router } from 'express';
import { z } from 'zod';
import { getDatabase } from '../database/index.js';
import { requireAdmin, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { runAllSevenScenarios } from '../services/diagnosticsService.js';
import { sanitizeUserText } from '../utils/security.js';

export const adminRoutes = Router();

// Todas as rotas administrativas exigem autenticação JWT
adminRoutes.use(requireAdmin);

adminRoutes.get('/metrics', async (_req, res, next) => {
  try {
    const metrics = await getDatabase().getDashboardMetrics();
    res.json(metrics);
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/conversations', async (req, res, next) => {
  try {
    const status = req.query.status as 'active' | 'resolved' | 'awaiting_human' | undefined;
    const agentSlug = req.query.agentSlug as string | undefined;
    const sentiment = req.query.sentiment as 'positive' | 'neutral' | 'negative' | undefined;
    const search = req.query.search as string | undefined;
    const conversations = await getDatabase().listConversations({
      status: status || undefined,
      agentSlug: agentSlug || undefined,
      sentiment: sentiment || undefined,
      search: search || undefined,
    });
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

adminRoutes.delete('/conversations', async (_req, res, next) => {
  try {
    const deletedCount = await getDatabase().clearAllConversations();
    res.json({ deletedCount });
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/conversations/:id', async (req, res, next) => {
  try {
    const detail = await getDatabase().getConversationDetail(String(req.params.id));
    if (!detail) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

const updateStatusSchema = z.object({
  status: z.enum(['active', 'resolved', 'awaiting_human']),
});

adminRoutes.patch('/conversations/:id/status', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const parsed = updateStatusSchema.parse(req.body);
    const db = getDatabase();
    const updated = await db.updateConversation(id, {
      status: parsed.status,
      closedAt: parsed.status === 'resolved' ? new Date().toISOString() : null,
    });
    if (!updated) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }
    if (parsed.status === 'resolved') {
      const handoffs = await db.listHandoffs(id);
      for (const h of handoffs) {
        if (h.status !== 'resolved') {
          await db.updateHandoff(h.id, { status: 'resolved' });
        }
      }
    }
    res.json({ conversation: updated });
  } catch (err) {
    next(err);
  }
});

const humanReplySchema = z.object({
  content: z.string().min(1, 'Digite uma mensagem para o aluno.').max(2000),
});

adminRoutes.post('/conversations/:id/messages', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const parsed = humanReplySchema.parse(req.body);
    const db = getDatabase();
    const conv = await db.getConversationById(id);
    if (!conv) {
      res.status(404).json({ error: 'Conversa não encontrada.' });
      return;
    }

    const message = await db.addMessage({
      conversationId: id,
      senderType: 'system',
      agentSlug: null,
      agentName: `Atendente Humano (${req.adminUser?.name || 'Equipe'})`,
      content: sanitizeUserText(parsed.content),
      metadata: { intent: 'resposta_humana' },
    });

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/handoffs', async (_req, res, next) => {
  try {
    const handoffs = await getDatabase().listHandoffs();
    res.json({ handoffs });
  } catch (err) {
    next(err);
  }
});

const updateHandoffSchema = z.object({
  status: z.enum(['pending', 'in_review', 'resolved']).optional(),
  notes: z.string().max(1000).nullable().optional(),
});

adminRoutes.patch('/handoffs/:id', async (req, res, next) => {
  try {
    const parsed = updateHandoffSchema.parse(req.body);
    const updated = await getDatabase().updateHandoff(String(req.params.id), parsed);
    if (!updated) {
      res.status(404).json({ error: 'Encaminhamento não encontrado.' });
      return;
    }
    res.json({ handoff: updated });
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/categories', async (_req, res, next) => {
  try {
    const categories = await getDatabase().listCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/knowledge', async (req, res, next) => {
  try {
    const categorySlug = req.query.categorySlug as string | undefined;
    const search = req.query.search as string | undefined;
    const publishedParam = req.query.published as string | undefined;
    const published =
      publishedParam === 'true' ? true : publishedParam === 'false' ? false : undefined;

    const articles = await getDatabase().listKnowledge({
      categorySlug: categorySlug || undefined,
      published,
      search: search || undefined,
    });
    res.json({ articles });
  } catch (err) {
    next(err);
  }
});

const knowledgeCreateSchema = z.object({
  title: z.string().min(3, 'Título muito curto.').max(200),
  categorySlug: z.string().min(2),
  questionOrTopic: z.string().min(5, 'Informe a pergunta ou assunto.').max(400),
  officialAnswer: z.string().min(10, 'Informe a resposta oficial.').max(4000),
  keywords: z.array(z.string().min(1)).default([]),
  published: z.boolean().default(true),
  isDemoData: z.boolean().default(false),
});

adminRoutes.post('/knowledge', async (req, res, next) => {
  try {
    const parsed = knowledgeCreateSchema.parse(req.body);
    const article = await getDatabase().createKnowledge(parsed);
    res.status(201).json({ article });
  } catch (err) {
    next(err);
  }
});

const knowledgeUpdateSchema = knowledgeCreateSchema.partial();

adminRoutes.put('/knowledge/:id', async (req, res, next) => {
  try {
    const parsed = knowledgeUpdateSchema.parse(req.body);
    const article = await getDatabase().updateKnowledge(String(req.params.id), parsed);
    if (!article) {
      res.status(404).json({ error: 'Artigo não encontrado.' });
      return;
    }
    res.json({ article });
  } catch (err) {
    next(err);
  }
});

adminRoutes.delete('/knowledge/:id', async (req, res, next) => {
  try {
    const deleted = await getDatabase().deleteKnowledge(String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Artigo não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRoutes.get('/agents', async (_req, res, next) => {
  try {
    const agents = await getDatabase().listAgents();
    res.json({ agents });
  } catch (err) {
    next(err);
  }
});

const updateAgentSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  specialty: z.string().min(2).max(200).optional(),
  description: z.string().min(5).max(800).optional(),
  systemInstructions: z.string().min(20).max(8000).optional(),
  isActive: z.boolean().optional(),
});

adminRoutes.put('/agents/:slug', async (req, res, next) => {
  try {
    const parsed = updateAgentSchema.parse(req.body);
    const agent = await getDatabase().updateAgent(String(req.params.slug), parsed);
    if (!agent) {
      res.status(404).json({ error: 'Agente não encontrado.' });
      return;
    }
    res.json({ agent });
  } catch (err) {
    next(err);
  }
});

adminRoutes.post('/diagnostics/run-scenarios', async (_req, res, next) => {
  try {
    const report = await runAllSevenScenarios(getDatabase());
    res.json(report);
  } catch (err) {
    next(err);
  }
});
