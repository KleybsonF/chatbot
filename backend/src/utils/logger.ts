type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function formatLog(level: LogLevel, message: string, context?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  const safeContext = context ? ` ${JSON.stringify(redactSensitive(context))}` : '';
  return `[${timestamp}] [${level}] ${message}${safeContext}`;
}

const SENSITIVE_KEYS = ['password', 'passwordhash', 'token', 'apikey', 'secret', 'authorization', 'cpf'];

function redactSensitive(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.some((k) => key.toLowerCase().includes(k))) {
      result[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = redactSensitive(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export const logger = {
  info(message: string, context?: Record<string, unknown>) {
    console.log(formatLog('INFO', message, context));
  },
  warn(message: string, context?: Record<string, unknown>) {
    console.warn(formatLog('WARN', message, context));
  },
  error(message: string, context?: Record<string, unknown>) {
    console.error(formatLog('ERROR', message, context));
  },
  debug(message: string, context?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(formatLog('DEBUG', message, context));
    }
  },
};
