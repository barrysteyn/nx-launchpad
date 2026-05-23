import pino from 'pino';
import PinoPretty from 'pino-pretty';

const isDevelopment = !process.env['ENVIRONMENT'] || process.env['ENVIRONMENT'] === 'development';

export const logger = pino(
  {
    name: process.env['SERVICE_NAME'] ?? 'app',
    level: process.env['LOG_LEVEL'] ?? 'info',
  },
  isDevelopment ? PinoPretty({ colorize: true, sync: true }) : undefined,
);

export const flushLogger = (): Promise<void> =>
  new Promise((resolve) => logger.flush(() => resolve()));
