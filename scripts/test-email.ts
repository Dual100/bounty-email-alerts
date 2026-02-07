/**
 * Test script to verify SMTP configuration works
 * Usage: npx ts-node scripts/test-email.ts <recipient-email>
 */

import dotenv from 'dotenv';
dotenv.config();

import { getTransporter, verifyConnection } from '../src/services/emailService';

async function main() {
  const recipientEmail = process.argv[2];

  if (!recipientEmail) {
    console.error('Usage: npx ts-node scripts/test-email.ts <recipient-email>');
    process.exit(1);
  }

  console.log('Testing SMTP connection...');

  const connected = await verifyConnection();
  if (!connected) {
    console.error('SMTP connection failed. Check your credentials.');
    process.exit(1);
  }

  console.log('SMTP connection successful!');
  console.log(`Sending test email to ${recipientEmail}...`);

  try {
    const transporter = getTransporter();

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || 'Test <test@example.com>',
      to: recipientEmail,
      subject: 'Bounty Alerts - Test Email',
      html: `
        <h1>Test Email</h1>
        <p>If you're reading this, your SMTP configuration is working correctly!</p>
        <p>Sent at: ${new Date().toISOString()}</p>
      `,
      text: 'This is a test email from Bounty Alerts. If you see this, SMTP is configured correctly.',
    });

    console.log('Test email sent successfully!');
    console.log('Message ID:', info.messageId);
  } catch (error) {
    console.error('Failed to send test email:', error);
    process.exit(1);
  }
}

main();
