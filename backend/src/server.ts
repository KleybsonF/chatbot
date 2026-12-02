import 'dotenv/config';
import { createApp } from './app.js';
import { initDatabase } from './database/index.js';
import { logger } from './utils/logger.js';

const PORT = Number(process.env.PORT || 3001);

async function bootstrap() {
  await initDatabase();
  const app = createApp();

  app.listen(PORT, () => {
    logger.info(`Central do Aluno API rodando em http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  logger.error('Falha crítica ao iniciar o servidor', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
