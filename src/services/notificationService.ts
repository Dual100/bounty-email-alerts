import {
  getActiveSubscriptionsByType,
  hasNotificationBeenSent,
  recordSentNotification,
  getKnownBountyIds,
  saveKnownBounty,
  addToPendingDigest,
  getPendingDigestBounties,
  clearPendingDigest,
} from '../database';
import { fetchBounties, matchesBountyFilters } from './bountyService';
import {
  sendEmail,
  createBountyAlertEmail,
  createDigestEmail,
} from './emailService';
import { logger } from '../utils/logger';
import type { Bounty, Subscription } from '../types';

export async function checkAndNotify(): Promise<{ newBounties: number; emailsSent: number }> {
  logger.info('Starting bounty check and notification process...');

  let newBountiesCount = 0;
  let emailsSentCount = 0;

  try {
    // Fetch current bounties from the API
    const bounties = await fetchBounties();

    // Get known bounty IDs
    const knownIds = getKnownBountyIds();

    // Find new bounties (not seen before)
    const newBounties = bounties.filter(b => !knownIds.has(b.id));

    // Update known bounties
    for (const bounty of bounties) {
      saveKnownBounty(bounty);
    }

    if (newBounties.length === 0) {
      logger.info('No new bounties found');
      return { newBounties: 0, emailsSent: 0 };
    }

    logger.info(`Found ${newBounties.length} new bounties`);
    newBountiesCount = newBounties.length;

    // Process instant notifications
    const instantSubscriptions = getActiveSubscriptionsByType('instant');
    logger.info(`Processing ${instantSubscriptions.length} instant subscriptions`);

    for (const subscription of instantSubscriptions) {
      for (const bounty of newBounties) {
        // Check if this bounty matches the subscription filters
        if (!matchesBountyFilters(bounty, subscription.filters)) {
          continue;
        }

        // Check if we already sent this notification
        if (hasNotificationBeenSent(subscription.id, bounty.id)) {
          continue;
        }

        // Send the email
        const emailContent = createBountyAlertEmail(bounty, subscription);
        const sent = await sendEmail(emailContent);

        if (sent) {
          recordSentNotification(subscription.id, bounty.id);
          emailsSentCount++;
          logger.info('Instant notification sent', {
            email: subscription.email,
            bountyId: bounty.id,
            bountyTitle: bounty.title,
          });
        }
      }
    }

    // Queue bounties for daily digest subscribers
    const dailySubscriptions = getActiveSubscriptionsByType('daily');
    logger.info(`Queueing for ${dailySubscriptions.length} daily digest subscriptions`);

    for (const subscription of dailySubscriptions) {
      for (const bounty of newBounties) {
        if (!matchesBountyFilters(bounty, subscription.filters)) {
          continue;
        }

        if (hasNotificationBeenSent(subscription.id, bounty.id)) {
          continue;
        }

        addToPendingDigest(subscription.id, bounty.id);
      }
    }

    logger.info('Bounty check completed', {
      newBounties: newBountiesCount,
      emailsSent: emailsSentCount,
    });

    return { newBounties: newBountiesCount, emailsSent: emailsSentCount };
  } catch (error) {
    logger.error('Error in checkAndNotify', { error: String(error) });
    throw error;
  }
}

export async function sendDailyDigests(): Promise<number> {
  logger.info('Starting daily digest send...');

  let emailsSent = 0;

  try {
    const dailySubscriptions = getActiveSubscriptionsByType('daily');
    logger.info(`Processing ${dailySubscriptions.length} daily digest subscriptions`);

    // Fetch all bounties to get current data
    const bounties = await fetchBounties();
    const bountyMap = new Map<string, Bounty>(bounties.map(b => [b.id, b]));

    for (const subscription of dailySubscriptions) {
      const pendingBountyIds = getPendingDigestBounties(subscription.id);

      if (pendingBountyIds.length === 0) {
        continue;
      }

      // Get bounty details for pending items
      const pendingBounties: Bounty[] = [];
      for (const bountyId of pendingBountyIds) {
        const bounty = bountyMap.get(bountyId);
        if (bounty) {
          pendingBounties.push(bounty);
        }
      }

      if (pendingBounties.length === 0) {
        clearPendingDigest(subscription.id);
        continue;
      }

      // Send digest email
      const emailContent = createDigestEmail(pendingBounties, subscription);
      const sent = await sendEmail(emailContent);

      if (sent) {
        // Mark all as sent
        for (const bounty of pendingBounties) {
          recordSentNotification(subscription.id, bounty.id);
        }
        clearPendingDigest(subscription.id);
        emailsSent++;

        logger.info('Daily digest sent', {
          email: subscription.email,
          bountyCount: pendingBounties.length,
        });
      }
    }

    logger.info('Daily digest send completed', { emailsSent });
    return emailsSent;
  } catch (error) {
    logger.error('Error sending daily digests', { error: String(error) });
    throw error;
  }
}
