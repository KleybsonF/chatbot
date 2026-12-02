import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../backend/src/app.js';
import { initDatabase } from '../backend/src/database/index.js';

const app = createApp();
let dbReadyPromise: Promise<unknown> | null = null;

function ensureDbReady() {
  if (!dbReadyPromise) {
    dbReadyPromise = initDatabase().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  return dbReadyPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ensureDbReady();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
