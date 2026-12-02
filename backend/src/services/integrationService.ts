import { logger } from '../utils/logger.js';

export interface N8NHandoffPayload {
  handoffId: string;
  conversationId: string;
  studentName: string | null;
  subject: string;
  reason: string;
  createdAt: string;
}

export async function notifyN8NHandoff(payload: N8NHandoffPayload): Promise<void> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Source': 'central-do-aluno-instituto-horizonte',
      },
      body: JSON.stringify({
        event: 'handoff.created',
        ...payload,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      logger.warn('N8N webhook returned non-2xx status', { status: response.status });
    } else {
      logger.info('N8N handoff webhook dispatched', { handoffId: payload.handoffId });
    }
  } catch (err) {
    logger.warn('N8N webhook dispatch failed (non-blocking)', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
