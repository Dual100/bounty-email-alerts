import express from 'express';
import cron from 'node-cron';
import { config, validateConfig } from './config';
import { getDatabase, closeDatabase } from './database';
import { checkAndNotify, sendDailyDigests } from './services/notificationService';
import { logger } from './utils/logger';
import subscriptionRoutes from './routes/subscription';
import healthRoutes from './routes/health';

// Validate configuration
validateConfig();

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.debug(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// CORS for API access
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Routes
app.use('/api', subscriptionRoutes);
app.use('/', healthRoutes);

// Home page with subscribe form
app.get('/', (req, res) => {
  res.send(getHomePage());
});

// Initialize database on startup
getDatabase();

// Schedule cron jobs
let cronTask: cron.ScheduledTask | null = null;
let digestTask: cron.ScheduledTask | null = null;

function startCronJobs(): void {
  // Main check job (checks for new bounties and sends instant notifications)
  cronTask = cron.schedule(config.cronSchedule, async () => {
    logger.info('Running scheduled bounty check...');
    try {
      const result = await checkAndNotify();
      logger.info('Scheduled check completed', result);
    } catch (error) {
      logger.error('Scheduled check failed', { error: String(error) });
    }
  });

  logger.info(`Bounty check scheduled: ${config.cronSchedule}`);

  // Daily digest job (runs at configured hour)
  const digestSchedule = `0 ${config.dailyDigestHour} * * *`;
  digestTask = cron.schedule(digestSchedule, async () => {
    logger.info('Running daily digest...');
    try {
      const emailsSent = await sendDailyDigests();
      logger.info('Daily digest completed', { emailsSent });
    } catch (error) {
      logger.error('Daily digest failed', { error: String(error) });
    }
  });

  logger.info(`Daily digest scheduled: ${digestSchedule}`);
}

// Graceful shutdown
function shutdown(): void {
  logger.info('Shutting down...');

  if (cronTask) cronTask.stop();
  if (digestTask) digestTask.stop();

  closeDatabase();

  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
const server = app.listen(config.port, () => {
  logger.info(`Server running on port ${config.port}`);
  logger.info(`Environment: ${config.nodeEnv}`);
  logger.info(`Bounty API: ${config.bountyApiUrl}`);

  startCronJobs();
});

// Error handling
server.on('error', (error) => {
  logger.error('Server error', { error: String(error) });
  process.exit(1);
});

function getHomePage(): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Bounty Board Email Alerts</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
    }
    .container {
      background: white;
      border-radius: 16px;
      padding: 40px;
      max-width: 500px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
    }
    h1 {
      color: #1a202c;
      margin-bottom: 8px;
      font-size: 28px;
    }
    .subtitle {
      color: #64748b;
      margin-bottom: 24px;
    }
    .form-group {
      margin-bottom: 20px;
    }
    label {
      display: block;
      color: #475569;
      margin-bottom: 6px;
      font-weight: 500;
    }
    input, select {
      width: 100%;
      padding: 12px;
      border: 2px solid #e2e8f0;
      border-radius: 8px;
      font-size: 16px;
      transition: border-color 0.2s;
    }
    input:focus, select:focus {
      outline: none;
      border-color: #667eea;
    }
    .hint {
      color: #94a3b8;
      font-size: 12px;
      margin-top: 4px;
    }
    button {
      width: 100%;
      padding: 14px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
    }
    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }
    .message {
      padding: 12px;
      border-radius: 8px;
      margin-top: 16px;
      display: none;
    }
    .message.success {
      background-color: #f0fdf4;
      color: #16a34a;
      border: 1px solid #86efac;
    }
    .message.error {
      background-color: #fef2f2;
      color: #dc2626;
      border: 1px solid #fca5a5;
    }
    .advanced {
      margin-top: 20px;
      border-top: 1px solid #e2e8f0;
      padding-top: 20px;
    }
    .advanced-toggle {
      color: #667eea;
      cursor: pointer;
      font-size: 14px;
      user-select: none;
    }
    .advanced-content {
      display: none;
      margin-top: 16px;
    }
    .advanced-content.show { display: block; }
    .footer {
      text-align: center;
      margin-top: 24px;
      color: #94a3b8;
      font-size: 14px;
    }
    .footer a { color: #667eea; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Bounty Alerts</h1>
    <p class="subtitle">Get notified when new bounties are posted on <a href="${config.bountyApiUrl}" target="_blank">bounty.owockibot.xyz</a></p>

    <form id="subscribeForm">
      <div class="form-group">
        <label for="email">Email Address</label>
        <input type="email" id="email" name="email" required placeholder="you@example.com">
      </div>

      <div class="form-group">
        <label for="notificationType">Notification Type</label>
        <select id="notificationType" name="notificationType">
          <option value="instant">Instant - Get notified immediately</option>
          <option value="daily">Daily Digest - One email per day</option>
        </select>
      </div>

      <div class="advanced">
        <span class="advanced-toggle" onclick="toggleAdvanced()">+ Advanced Filters</span>
        <div class="advanced-content" id="advancedContent">
          <div class="form-group">
            <label for="tags">Tags (comma-separated)</label>
            <input type="text" id="tags" name="tags" placeholder="coding, design, video">
            <p class="hint">Only get alerts for bounties with these tags</p>
          </div>

          <div class="form-group">
            <label for="minReward">Minimum Reward (USDC)</label>
            <input type="number" id="minReward" name="minReward" min="0" placeholder="10">
            <p class="hint">Only get alerts for bounties above this amount</p>
          </div>

          <div class="form-group">
            <label for="keywords">Keywords (comma-separated)</label>
            <input type="text" id="keywords" name="keywords" placeholder="react, python, AI">
            <p class="hint">Only get alerts for bounties containing these words</p>
          </div>
        </div>
      </div>

      <button type="submit" id="submitBtn">Subscribe</button>

      <div class="message" id="message"></div>
    </form>

    <div class="footer">
      <p>Powered by <a href="https://bounty.owockibot.xyz" target="_blank">OwockiBot Bounty Board</a></p>
    </div>
  </div>

  <script>
    function toggleAdvanced() {
      const content = document.getElementById('advancedContent');
      const toggle = document.querySelector('.advanced-toggle');
      content.classList.toggle('show');
      toggle.textContent = content.classList.contains('show') ? '- Advanced Filters' : '+ Advanced Filters';
    }

    document.getElementById('subscribeForm').addEventListener('submit', async (e) => {
      e.preventDefault();

      const btn = document.getElementById('submitBtn');
      const msg = document.getElementById('message');
      btn.disabled = true;
      btn.textContent = 'Subscribing...';
      msg.style.display = 'none';

      const email = document.getElementById('email').value;
      const notificationType = document.getElementById('notificationType').value;
      const tags = document.getElementById('tags').value;
      const minReward = document.getElementById('minReward').value;
      const keywords = document.getElementById('keywords').value;

      const filters = {};
      if (tags) filters.tags = tags.split(',').map(t => t.trim()).filter(Boolean);
      if (minReward) filters.minReward = parseFloat(minReward);
      if (keywords) filters.keywords = keywords.split(',').map(k => k.trim()).filter(Boolean);

      try {
        const res = await fetch('/api/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, notificationType, filters })
        });

        const data = await res.json();

        msg.className = 'message ' + (data.success ? 'success' : 'error');
        msg.textContent = data.message;
        msg.style.display = 'block';

        if (data.success) {
          document.getElementById('subscribeForm').reset();
        }
      } catch (err) {
        msg.className = 'message error';
        msg.textContent = 'Failed to subscribe. Please try again.';
        msg.style.display = 'block';
      }

      btn.disabled = false;
      btn.textContent = 'Subscribe';
    });
  </script>
</body>
</html>
  `.trim();
}

export { app };
