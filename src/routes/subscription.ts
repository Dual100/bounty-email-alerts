import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import {
  createSubscription,
  getSubscriptionByEmail,
  getSubscriptionByToken,
  deactivateSubscription,
  updateSubscription,
} from '../database';
import { sendEmail, createWelcomeEmail } from '../services/emailService';
import { logger } from '../utils/logger';
import type { SubscribeRequest, SubscriptionFilters } from '../types';

const router = Router();

// Subscribe to alerts
router.post(
  '/subscribe',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('filters').optional().isObject().withMessage('Filters must be an object'),
    body('filters.tags').optional().isArray().withMessage('Tags must be an array'),
    body('filters.minReward').optional().isNumeric().withMessage('Min reward must be a number'),
    body('filters.keywords').optional().isArray().withMessage('Keywords must be an array'),
    body('notificationType')
      .optional()
      .isIn(['instant', 'daily'])
      .withMessage('Notification type must be "instant" or "daily"'),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
      return;
    }

    try {
      const { email, filters = {}, notificationType = 'instant' } = req.body as SubscribeRequest;

      // Check if already subscribed
      const existing = getSubscriptionByEmail(email);
      if (existing) {
        // Update existing subscription
        const updated = updateSubscription(existing.id, {
          filters: filters as SubscriptionFilters,
          notificationType,
          active: true,
        });

        logger.info('Subscription updated', { email, id: existing.id });

        res.json({
          success: true,
          message: 'Subscription updated successfully',
          subscriptionId: existing.id,
        });
        return;
      }

      // Create new subscription
      const id = uuidv4();
      const unsubscribeToken = uuidv4();

      const subscription = createSubscription(
        id,
        email,
        filters as SubscriptionFilters,
        notificationType,
        unsubscribeToken
      );

      logger.info('New subscription created', { email, id });

      // Send welcome email
      const welcomeEmail = createWelcomeEmail(subscription);
      await sendEmail(welcomeEmail);

      res.status(201).json({
        success: true,
        message: 'Subscribed successfully! Check your email for confirmation.',
        subscriptionId: id,
      });
    } catch (error) {
      logger.error('Error creating subscription', { error: String(error) });
      res.status(500).json({
        success: false,
        message: 'Failed to create subscription',
      });
    }
  }
);

// Unsubscribe (GET for email link clicks)
router.get('/unsubscribe/:token', async (req: Request, res: Response): Promise<void> => {
  try {
    const token = req.params.token as string;

    const subscription = getSubscriptionByToken(token);
    if (!subscription) {
      res.status(404).send(unsubscribeHtml(false, 'Subscription not found or already unsubscribed.'));
      return;
    }

    const deactivated = deactivateSubscription(token);
    if (deactivated) {
      logger.info('Subscription deactivated', { email: subscription.email });
      res.send(unsubscribeHtml(true, 'You have been unsubscribed successfully.'));
    } else {
      res.status(500).send(unsubscribeHtml(false, 'Failed to unsubscribe. Please try again.'));
    }
  } catch (error) {
    logger.error('Error unsubscribing', { error: String(error) });
    res.status(500).send(unsubscribeHtml(false, 'An error occurred. Please try again.'));
  }
});

// Unsubscribe (POST for API calls)
router.post('/unsubscribe/:token', async (req: Request, res: Response): Promise<void> => {
  try {
    const token = req.params.token as string;

    const subscription = getSubscriptionByToken(token);
    if (!subscription) {
      res.status(404).json({
        success: false,
        message: 'Subscription not found or already unsubscribed',
      });
      return;
    }

    const deactivatedViaApi = deactivateSubscription(token);
    if (deactivatedViaApi) {
      logger.info('Subscription deactivated via API', { email: subscription.email });
      res.json({
        success: true,
        message: 'Unsubscribed successfully',
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Failed to unsubscribe',
      });
    }
  } catch (error) {
    logger.error('Error unsubscribing via API', { error: String(error) });
    res.status(500).json({
      success: false,
      message: 'An error occurred',
    });
  }
});

// Update subscription
router.put(
  '/subscription/:token',
  [
    body('filters').optional().isObject().withMessage('Filters must be an object'),
    body('notificationType')
      .optional()
      .isIn(['instant', 'daily'])
      .withMessage('Notification type must be "instant" or "daily"'),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array(),
      });
      return;
    }

    try {
      const token = req.params.token as string;
      const { filters, notificationType } = req.body;

      const subscription = getSubscriptionByToken(token);
      if (!subscription) {
        res.status(404).json({
          success: false,
          message: 'Subscription not found',
        });
        return;
      }

      const updates: { filters?: SubscriptionFilters; notificationType?: 'instant' | 'daily' } = {};
      if (filters !== undefined) updates.filters = filters;
      if (notificationType !== undefined) updates.notificationType = notificationType;

      updateSubscription(subscription.id, updates);

      logger.info('Subscription updated via API', { email: subscription.email });

      res.json({
        success: true,
        message: 'Subscription updated successfully',
      });
    } catch (error) {
      logger.error('Error updating subscription', { error: String(error) });
      res.status(500).json({
        success: false,
        message: 'An error occurred',
      });
    }
  }
);

function unsubscribeHtml(success: boolean, message: string): string {
  const bgColor = success ? '#f0fdf4' : '#fef2f2';
  const textColor = success ? '#16a34a' : '#dc2626';
  const icon = success ? '&#10003;' : '&#10005;';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Unsubscribe - Bounty Alerts</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      margin: 0;
      background-color: #f8fafc;
    }
    .container {
      text-align: center;
      padding: 40px;
      background-color: white;
      border-radius: 12px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      max-width: 400px;
    }
    .icon {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background-color: ${bgColor};
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 0 auto 20px;
      font-size: 32px;
      color: ${textColor};
    }
    h1 { color: #1a202c; margin-bottom: 12px; }
    p { color: #64748b; }
  </style>
</head>
<body>
  <div class="container">
    <div class="icon">${icon}</div>
    <h1>${success ? 'Unsubscribed' : 'Error'}</h1>
    <p>${message}</p>
  </div>
</body>
</html>
  `.trim();
}

export default router;
