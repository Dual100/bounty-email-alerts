import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  // Server
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Bounty API
  bountyApiUrl: process.env.BOUNTY_API_URL || 'https://bounty.owockibot.xyz',

  // SMTP
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Bounty Alerts <alerts@example.com>',
  },

  // Database
  databasePath: process.env.DATABASE_PATH || path.join(__dirname, '../data/subscriptions.db'),

  // Cron
  cronSchedule: process.env.CRON_SCHEDULE || '0 * * * *', // Every hour by default
  dailyDigestHour: parseInt(process.env.DAILY_DIGEST_HOUR || '9', 10),

  // App
  appUrl: process.env.APP_URL || 'http://localhost:3000',
};

// Validate required config
export function validateConfig(): void {
  const errors: string[] = [];

  if (!config.smtp.user) {
    errors.push('SMTP_USER is required');
  }
  if (!config.smtp.pass) {
    errors.push('SMTP_PASS is required');
  }

  if (errors.length > 0 && config.nodeEnv === 'production') {
    throw new Error(`Configuration errors:\n${errors.join('\n')}`);
  }

  if (errors.length > 0) {
    console.warn('Configuration warnings (non-production):', errors);
  }
}
