import { Router } from 'express';
import { getDatabase } from '../database/index.js';
import { getLLMClient } from '../agents/llmClient.js';

export const healthRoutes = Router();

healthRoutes.get('/', (_req, res) => {
  const db = getDatabase();
  const llm = getLLMClient();
  res.json({
    status: 'ok',
    service: 'Central do Aluno — Instituto Horizonte API',
    timestamp: new Date().toISOString(),
    databaseDriver: db.driverName,
    aiMode: llm.isConfigured() ? 'gemini' : 'local-fallback',
    aiModel: llm.isConfigured() ? llm.getModelName() : 'deterministic-kb-grounded',
    integrations: {
      supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      geminiConfigured: llm.isConfigured(),
      n8nWebhookConfigured: Boolean(process.env.N8N_WEBHOOK_URL?.trim()),
      wahaWebhookReady: true,
    },
  });
});
