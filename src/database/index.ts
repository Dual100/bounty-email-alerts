import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { config } from '../config';
import { initializeDatabase } from './schema';
import { logger } from '../utils/logger';
import type { Subscription, SubscriptionRow, SubscriptionFilters, Bounty } from '../types';

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    // Ensure data directory exists
    const dbDir = path.dirname(config.databasePath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    db = new Database(config.databasePath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    initializeDatabase(db);
    logger.info('Database connection established', { path: config.databasePath });
  }
  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

// Subscription operations
export function createSubscription(
  id: string,
  email: string,
  filters: SubscriptionFilters,
  notificationType: 'instant' | 'daily',
  unsubscribeToken: string
): Subscription {
  const database = getDatabase();

  const stmt = database.prepare(`
    INSERT INTO subscriptions (id, email, filters, notification_type, unsubscribe_token)
    VALUES (?, ?, ?, ?, ?)
  `);

  stmt.run(id, email, JSON.stringify(filters), notificationType, unsubscribeToken);

  return getSubscriptionById(id)!;
}

export function getSubscriptionById(id: string): Subscription | null {
  const database = getDatabase();
  const row = database.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as SubscriptionRow | undefined;
  return row ? rowToSubscription(row) : null;
}

export function getSubscriptionByEmail(email: string): Subscription | null {
  const database = getDatabase();
  const row = database.prepare('SELECT * FROM subscriptions WHERE email = ? AND active = 1').get(email) as SubscriptionRow | undefined;
  return row ? rowToSubscription(row) : null;
}

export function getSubscriptionByToken(token: string): Subscription | null {
  const database = getDatabase();
  const row = database.prepare('SELECT * FROM subscriptions WHERE unsubscribe_token = ?').get(token) as SubscriptionRow | undefined;
  return row ? rowToSubscription(row) : null;
}

export function getActiveSubscriptions(): Subscription[] {
  const database = getDatabase();
  const rows = database.prepare('SELECT * FROM subscriptions WHERE active = 1').all() as SubscriptionRow[];
  return rows.map(rowToSubscription);
}

export function getActiveSubscriptionsByType(type: 'instant' | 'daily'): Subscription[] {
  const database = getDatabase();
  const rows = database.prepare('SELECT * FROM subscriptions WHERE active = 1 AND notification_type = ?').all(type) as SubscriptionRow[];
  return rows.map(rowToSubscription);
}

export function updateSubscription(
  id: string,
  updates: Partial<Pick<Subscription, 'filters' | 'notificationType' | 'active'>>
): Subscription | null {
  const database = getDatabase();

  const setClauses: string[] = ['updated_at = datetime("now")'];
  const values: (string | number)[] = [];

  if (updates.filters !== undefined) {
    setClauses.push('filters = ?');
    values.push(JSON.stringify(updates.filters));
  }
  if (updates.notificationType !== undefined) {
    setClauses.push('notification_type = ?');
    values.push(updates.notificationType);
  }
  if (updates.active !== undefined) {
    setClauses.push('active = ?');
    values.push(updates.active ? 1 : 0);
  }

  values.push(id);

  const stmt = database.prepare(`UPDATE subscriptions SET ${setClauses.join(', ')} WHERE id = ?`);
  stmt.run(...values);

  return getSubscriptionById(id);
}

export function deactivateSubscription(token: string): boolean {
  const database = getDatabase();
  const result = database.prepare(`
    UPDATE subscriptions SET active = 0, updated_at = datetime('now')
    WHERE unsubscribe_token = ?
  `).run(token);
  return result.changes > 0;
}

// Sent notifications operations
export function hasNotificationBeenSent(subscriptionId: string, bountyId: string): boolean {
  const database = getDatabase();
  const row = database.prepare(`
    SELECT 1 FROM sent_notifications WHERE subscription_id = ? AND bounty_id = ?
  `).get(subscriptionId, bountyId);
  return !!row;
}

export function recordSentNotification(subscriptionId: string, bountyId: string): void {
  const database = getDatabase();
  database.prepare(`
    INSERT OR IGNORE INTO sent_notifications (subscription_id, bounty_id)
    VALUES (?, ?)
  `).run(subscriptionId, bountyId);
}

// Known bounties operations
export function getKnownBountyIds(): Set<string> {
  const database = getDatabase();
  const rows = database.prepare('SELECT id FROM known_bounties').all() as { id: string }[];
  return new Set(rows.map(r => r.id));
}

export function saveKnownBounty(bounty: Bounty): void {
  const database = getDatabase();
  database.prepare(`
    INSERT INTO known_bounties (id, title, description, reward, tags, status)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      reward = excluded.reward,
      tags = excluded.tags,
      status = excluded.status,
      last_seen_at = datetime('now')
  `).run(
    bounty.id,
    bounty.title,
    bounty.description,
    bounty.reward,
    JSON.stringify(bounty.tags),
    bounty.status
  );
}

// Pending digest operations
export function addToPendingDigest(subscriptionId: string, bountyId: string): void {
  const database = getDatabase();
  database.prepare(`
    INSERT OR IGNORE INTO pending_digest (subscription_id, bounty_id)
    VALUES (?, ?)
  `).run(subscriptionId, bountyId);
}

export function getPendingDigestBounties(subscriptionId: string): string[] {
  const database = getDatabase();
  const rows = database.prepare(`
    SELECT bounty_id FROM pending_digest WHERE subscription_id = ?
  `).all(subscriptionId) as { bounty_id: string }[];
  return rows.map(r => r.bounty_id);
}

export function clearPendingDigest(subscriptionId: string): void {
  const database = getDatabase();
  database.prepare('DELETE FROM pending_digest WHERE subscription_id = ?').run(subscriptionId);
}

// Helper function
function rowToSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    email: row.email,
    filters: JSON.parse(row.filters) as SubscriptionFilters,
    notificationType: row.notification_type,
    active: row.active === 1,
    unsubscribeToken: row.unsubscribe_token,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
