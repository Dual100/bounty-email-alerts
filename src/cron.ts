/**
 * Standalone cron runner for bounty notifications
 * Run this separately from the main server if needed
 * Usage: node dist/cron.js [check|digest]
 */

import { config, validateConfig } from './config';
import { getDatabase, closeDatabase } from './database';
import { checkAndNotify, sendDailyDigests } from './services/notificationService';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  const command = process.argv[2] || 'check';

  validateConfig();
  getDatabase();

  logger.info(`Running cron command: ${command}`);

  try {
    switch (command) {
      case 'check':
        // Check for new bounties and send instant notifications
        const checkResult = await checkAndNotify();
        logger.info('Check completed', checkResult);
        break;

      case 'digest':
        // Send daily digest emails
        const digestResult = await sendDailyDigests();
        logger.info('Digest completed', { emailsSent: digestResult });
        break;

      default:
        logger.error(`Unknown command: ${command}`);
        console.error('Usage: node dist/cron.js [check|digest]');
        process.exit(1);
    }
  } catch (error) {
    logger.error('Cron job failed', { error: String(error) });
    process.exit(1);
  } finally {
    closeDatabase();
  }
}

main();
