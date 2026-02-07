import { Router, Request, Response } from 'express';
import { getDatabase } from '../database';
import { verifyConnection } from '../services/emailService';
import { config } from '../config';

const router = Router();

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  services: {
    database: { status: 'ok' | 'error'; message?: string };
    smtp: { status: 'ok' | 'error' | 'unchecked'; message?: string };
    bountyApi: { status: 'ok' | 'error'; message?: string };
  };
}

router.get('/health', async (req: Request, res: Response): Promise<void> => {
  const health: HealthStatus = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    services: {
      database: { status: 'ok' },
      smtp: { status: 'unchecked' },
      bountyApi: { status: 'ok' },
    },
  };

  // Check database
  try {
    const db = getDatabase();
    db.prepare('SELECT 1').get();
  } catch (error) {
    health.services.database = { status: 'error', message: String(error) };
    health.status = 'unhealthy';
  }

  // Check SMTP (only if deep check requested)
  if (req.query.deep === 'true') {
    try {
      const smtpOk = await verifyConnection();
      health.services.smtp = smtpOk ? { status: 'ok' } : { status: 'error', message: 'SMTP verification failed' };
      if (!smtpOk) health.status = 'degraded';
    } catch (error) {
      health.services.smtp = { status: 'error', message: String(error) };
      health.status = 'degraded';
    }
  }

  // Check bounty API
  try {
    const response = await fetch(`${config.bountyApiUrl}/stats`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`API returned ${response.status}`);
    }
  } catch (error) {
    health.services.bountyApi = { status: 'error', message: String(error) };
    health.status = 'degraded';
  }

  const statusCode = health.status === 'healthy' ? 200 : health.status === 'degraded' ? 200 : 503;
  res.status(statusCode).json(health);
});

// Simple liveness check
router.get('/live', (_req: Request, res: Response): void => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Readiness check
router.get('/ready', async (_req: Request, res: Response): Promise<void> => {
  try {
    const db = getDatabase();
    db.prepare('SELECT 1').get();
    res.json({ status: 'ready', timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'not ready', timestamp: new Date().toISOString() });
  }
});

export default router;
