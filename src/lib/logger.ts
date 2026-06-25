type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const IS_PROD = import.meta.env.PROD;

function log(level: LogLevel, message: string, context?: unknown) {
  if (IS_PROD && level === 'debug') return;

  const entry = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(context !== undefined ? { context } : {}),
  };

  switch (level) {
    case 'error':
      console.error(`[${entry.timestamp}] ERROR: ${message}`, context ?? '');
      break;
    case 'warn':
      console.warn(`[${entry.timestamp}] WARN: ${message}`, context ?? '');
      break;
    case 'info':
      if (!IS_PROD) console.info(`[${entry.timestamp}] INFO: ${message}`, context ?? '');
      break;
    case 'debug':
      console.debug(`[${entry.timestamp}] DEBUG: ${message}`, context ?? '');
      break;
  }

  return entry;
}

export const logger = {
  debug: (msg: string, ctx?: unknown) => log('debug', msg, ctx),
  info: (msg: string, ctx?: unknown) => log('info', msg, ctx),
  warn: (msg: string, ctx?: unknown) => log('warn', msg, ctx),
  error: (msg: string, ctx?: unknown) => log('error', msg, ctx),
};
