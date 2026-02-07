import Database from 'better-sqlite3';
import { logger } from '../utils/logger';

export function initializeDatabase(db: Database.Database): void {
  logger.info('Initializing database schema...');

  // Subscriptions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      filters TEXT NOT NULL DEFAULT '{}',
      notification_type TEXT NOT NULL DEFAULT 'instant' CHECK(notification_type IN ('instant', 'daily')),
      active INTEGER NOT NULL DEFAULT 1,
      unsubscribe_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Email index for quick lookups and uniqueness
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_subscriptions_email ON subscriptions(email);
  `);

  // Active subscriptions index for efficient querying
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_subscriptions_active ON subscriptions(active);
  `);

  // Unsubscribe token index
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_subscriptions_unsubscribe_token ON subscriptions(unsubscribe_token);
  `);

  // Sent notifications table (to avoid duplicate emails)
  db.exec(`
    CREATE TABLE IF NOT EXISTS sent_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscription_id TEXT NOT NULL,
      bounty_id TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
      UNIQUE(subscription_id, bounty_id)
    );
  `);

  // Index for finding sent notifications
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sent_notifications_subscription ON sent_notifications(subscription_id);
  `);

  // Known bounties table (to track bounty changes)
  db.exec(`
    CREATE TABLE IF NOT EXISTS known_bounties (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      reward REAL,
      tags TEXT,
      status TEXT,
      first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Pending digest items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS pending_digest (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscription_id TEXT NOT NULL,
      bounty_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
      UNIQUE(subscription_id, bounty_id)
    );
  `);

  logger.info('Database schema initialized successfully');
}
