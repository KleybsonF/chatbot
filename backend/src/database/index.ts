import path from 'node:path';
import type { DatabaseRepository } from './repository.js';
import { SqliteRepository } from './sqliteRepository.js';
import { SupabaseRepository } from './supabaseRepository.js';
import { PostgresRepository } from './postgresRepository.js';
import { hashPassword } from '../utils/security.js';
import { logger } from '../utils/logger.js';

let repositoryInstance: DatabaseRepository | null = null;

function detectPostgresUrl(): string {
  const direct =
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    '';
  if (direct.trim()) return direct.trim();

  // Suporta prefixos customizados criados no Vercel Storage (ex.: STORAGE_DATABASE_URL, NEON_POSTGRES_URL)
  for (const [key, val] of Object.entries(process.env)) {
    if (
      val &&
      /^(postgres|postgresql):\/\//i.test(val.trim()) &&
      /(DATABASE_URL|POSTGRES_URL)$/i.test(key)
    ) {
      return val.trim();
    }
  }
  return '';
}

export async function initDatabase(overrideSqlitePath?: string): Promise<DatabaseRepository> {
  if (repositoryInstance && !overrideSqlitePath) {
    return repositoryInstance;
  }

  const driverPref = (process.env.DATABASE_DRIVER || 'auto').toLowerCase();
  const postgresUrl = detectPostgresUrl();
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  let repo: DatabaseRepository;

  if (!overrideSqlitePath && (driverPref === 'postgres' || (driverPref === 'auto' && postgresUrl))) {
    if (!postgresUrl) {
      throw new Error('DATABASE_DRIVER=postgres exige POSTGRES_URL ou DATABASE_URL configurado.');
    }
    repo = new PostgresRepository(postgresUrl);
  } else if (!overrideSqlitePath && (driverPref === 'supabase' || (driverPref === 'auto' && supabaseUrl && supabaseKey))) {
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('DATABASE_DRIVER=supabase exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY configurados.');
    }
    repo = new SupabaseRepository(supabaseUrl, supabaseKey);
  } else {
    const defaultSqlitePath = process.env.VERCEL
      ? '/tmp/central_do_aluno.sqlite'
      : path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || './data/central_do_aluno.sqlite');
    const dbPath = overrideSqlitePath ?? defaultSqlitePath;
    repo = new SqliteRepository(dbPath);
  }

  await repo.init();

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@institutohorizonte.edu.br';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Horizonte@2026';
  await repo.ensureAdminUser('Administrador Instituto Horizonte', adminEmail, hashPassword(adminPassword));

  logger.info('Database ready', { driver: repo.driverName });
  repositoryInstance = repo;
  return repo;
}

export function getDatabase(): DatabaseRepository {
  if (!repositoryInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return repositoryInstance;
}

export function resetDatabaseInstance(): void {
  repositoryInstance = null;
}
