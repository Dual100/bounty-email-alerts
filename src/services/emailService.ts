import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { config } from '../config';
import { logger } from '../utils/logger';
import type { Bounty, Subscription, EmailContent } from '../types';

let transporter: Transporter | null = null;

export function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
    logger.info('Email transporter created');
  }
  return transporter;
}

export async function verifyConnection(): Promise<boolean> {
  try {
    await getTransporter().verify();
    logger.info('SMTP connection verified');
    return true;
  } catch (error) {
    logger.error('SMTP connection verification failed', { error: String(error) });
    return false;
  }
}

export async function sendEmail(content: EmailContent): Promise<boolean> {
  try {
    const info = await getTransporter().sendMail({
      from: config.smtp.from,
      to: content.to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    logger.info('Email sent', { messageId: info.messageId, to: content.to });
    return true;
  } catch (error) {
    logger.error('Failed to send email', { error: String(error), to: content.to });
    return false;
  }
}

export function createBountyAlertEmail(bounty: Bounty, subscription: Subscription): EmailContent {
  const unsubscribeUrl = `${config.appUrl}/unsubscribe/${subscription.unsubscribeToken}`;
  const bountyUrl = `${config.bountyApiUrl}/bounties/${bounty.id}`;

  const tagsHtml = bounty.tags.map(tag => `<span style="display: inline-block; background-color: #e2e8f0; color: #475569; padding: 2px 8px; border-radius: 4px; font-size: 12px; margin-right: 4px;">#${tag}</span>`).join('');

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px 8px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">New Bounty Alert!</h1>
  </div>

  <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
    <h2 style="color: #1a202c; margin-top: 0;">${escapeHtml(bounty.title)}</h2>

    <div style="background-color: #f0fdf4; border: 1px solid #86efac; padding: 12px; border-radius: 6px; margin-bottom: 16px;">
      <span style="font-size: 24px; font-weight: bold; color: #16a34a;">$${bounty.reward} USDC</span>
    </div>

    <p style="color: #475569;">${escapeHtml(bounty.description)}</p>

    <div style="margin: 16px 0;">
      ${tagsHtml}
    </div>

    <a href="${bountyUrl}" style="display: inline-block; background-color: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500;">View Bounty</a>
  </div>

  <div style="text-align: center; margin-top: 20px; color: #94a3b8; font-size: 12px;">
    <p>You received this email because you subscribed to bounty alerts on <a href="${config.bountyApiUrl}" style="color: #667eea;">bounty.owockibot.xyz</a></p>
    <p><a href="${unsubscribeUrl}" style="color: #94a3b8;">Unsubscribe</a></p>
  </div>
</body>
</html>
  `.trim();

  const text = `
New Bounty Alert!

${bounty.title}

Reward: $${bounty.reward} USDC

${bounty.description}

Tags: ${bounty.tags.map(t => `#${t}`).join(' ')}

View Bounty: ${bountyUrl}

---
Unsubscribe: ${unsubscribeUrl}
  `.trim();

  return {
    to: subscription.email,
    subject: `New Bounty: ${bounty.title} ($${bounty.reward} USDC)`,
    html,
    text,
  };
}

export function createDigestEmail(bounties: Bounty[], subscription: Subscription): EmailContent {
  const unsubscribeUrl = `${config.appUrl}/unsubscribe/${subscription.unsubscribeToken}`;

  const bountyListHtml = bounties.map(bounty => {
    const bountyUrl = `${config.bountyApiUrl}/bounties/${bounty.id}`;
    const tagsHtml = bounty.tags.slice(0, 3).map(tag => `<span style="display: inline-block; background-color: #e2e8f0; color: #475569; padding: 2px 6px; border-radius: 3px; font-size: 11px; margin-right: 3px;">#${tag}</span>`).join('');

    return `
      <div style="border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-bottom: 12px;">
        <a href="${bountyUrl}" style="color: #1a202c; text-decoration: none; font-weight: 500; font-size: 16px;">${escapeHtml(bounty.title)}</a>
        <div style="margin: 8px 0;">
          <span style="font-weight: bold; color: #16a34a;">$${bounty.reward} USDC</span>
        </div>
        <p style="color: #64748b; font-size: 14px; margin: 8px 0;">${escapeHtml(bounty.description.substring(0, 100))}${bounty.description.length > 100 ? '...' : ''}</p>
        <div>${tagsHtml}</div>
      </div>
    `;
  }).join('');

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px 8px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Daily Bounty Digest</h1>
    <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0 0;">${bounties.length} new ${bounties.length === 1 ? 'bounty' : 'bounties'} matching your filters</p>
  </div>

  <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
    ${bountyListHtml}

    <a href="${config.bountyApiUrl}" style="display: inline-block; background-color: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500; margin-top: 12px;">View All Bounties</a>
  </div>

  <div style="text-align: center; margin-top: 20px; color: #94a3b8; font-size: 12px;">
    <p>You received this email because you subscribed to daily bounty digests on <a href="${config.bountyApiUrl}" style="color: #667eea;">bounty.owockibot.xyz</a></p>
    <p><a href="${unsubscribeUrl}" style="color: #94a3b8;">Unsubscribe</a></p>
  </div>
</body>
</html>
  `.trim();

  const text = `
Daily Bounty Digest

${bounties.length} new ${bounties.length === 1 ? 'bounty' : 'bounties'} matching your filters:

${bounties.map(b => `
- ${b.title}
  Reward: $${b.reward} USDC
  ${b.description.substring(0, 100)}${b.description.length > 100 ? '...' : ''}
  Tags: ${b.tags.map(t => `#${t}`).join(' ')}
`).join('\n')}

View all bounties: ${config.bountyApiUrl}

---
Unsubscribe: ${unsubscribeUrl}
  `.trim();

  return {
    to: subscription.email,
    subject: `Bounty Digest: ${bounties.length} new ${bounties.length === 1 ? 'bounty' : 'bounties'}`,
    html,
    text,
  };
}

export function createWelcomeEmail(subscription: Subscription): EmailContent {
  const unsubscribeUrl = `${config.appUrl}/unsubscribe/${subscription.unsubscribeToken}`;
  const { filters, notificationType } = subscription;

  let filterSummary = 'All bounties';
  const filterParts: string[] = [];

  if (filters.tags && filters.tags.length > 0) {
    filterParts.push(`Tags: ${filters.tags.map(t => `#${t}`).join(', ')}`);
  }
  if (filters.minReward && filters.minReward > 0) {
    filterParts.push(`Min reward: $${filters.minReward} USDC`);
  }
  if (filters.keywords && filters.keywords.length > 0) {
    filterParts.push(`Keywords: ${filters.keywords.join(', ')}`);
  }

  if (filterParts.length > 0) {
    filterSummary = filterParts.join(' | ');
  }

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px 8px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Welcome to Bounty Alerts!</h1>
  </div>

  <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
    <p>You've successfully subscribed to bounty alerts from <a href="${config.bountyApiUrl}" style="color: #667eea;">bounty.owockibot.xyz</a>.</p>

    <div style="background-color: #f8fafc; border-radius: 6px; padding: 16px; margin: 16px 0;">
      <h3 style="margin-top: 0; color: #1a202c;">Your Subscription Settings</h3>
      <p style="margin: 8px 0;"><strong>Notification type:</strong> ${notificationType === 'instant' ? 'Instant alerts' : 'Daily digest'}</p>
      <p style="margin: 8px 0;"><strong>Filters:</strong> ${filterSummary}</p>
    </div>

    <p>You'll receive ${notificationType === 'instant' ? 'an email immediately when a matching bounty is posted' : 'a daily email summarizing new matching bounties'}.</p>

    <a href="${config.bountyApiUrl}" style="display: inline-block; background-color: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500;">Browse Current Bounties</a>
  </div>

  <div style="text-align: center; margin-top: 20px; color: #94a3b8; font-size: 12px;">
    <p><a href="${unsubscribeUrl}" style="color: #94a3b8;">Unsubscribe</a></p>
  </div>
</body>
</html>
  `.trim();

  const text = `
Welcome to Bounty Alerts!

You've successfully subscribed to bounty alerts from bounty.owockibot.xyz.

Your Subscription Settings:
- Notification type: ${notificationType === 'instant' ? 'Instant alerts' : 'Daily digest'}
- Filters: ${filterSummary}

You'll receive ${notificationType === 'instant' ? 'an email immediately when a matching bounty is posted' : 'a daily email summarizing new matching bounties'}.

Browse current bounties: ${config.bountyApiUrl}

---
Unsubscribe: ${unsubscribeUrl}
  `.trim();

  return {
    to: subscription.email,
    subject: 'Welcome to Bounty Alerts!',
    html,
    text,
  };
}

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, m => map[m] || m);
}
