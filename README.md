# Bounty Board Email Alerts System

Email notification system for [bounty.owockibot.xyz](https://bounty.owockibot.xyz) - Get notified when new bounties matching your criteria are posted.

## Features

- **Email Subscription**: Subscribe with your email to receive bounty alerts
- **Flexible Filters**: Filter by tags, minimum reward amount, and keywords
- **Notification Types**:
  - **Instant**: Get notified immediately when a matching bounty is posted
  - **Daily Digest**: Receive a summary email once per day
- **Easy Unsubscribe**: One-click unsubscribe from any email
- **Web Interface**: Simple subscription form at the root URL
- **REST API**: Full API for subscription management
- **Health Checks**: Built-in health, liveness, and readiness endpoints

## Quick Start

### Prerequisites

- Node.js 18+
- SMTP server credentials (Gmail, SendGrid, Mailgun, etc.)

### Installation

```bash
# Clone or navigate to the project
cd email-alerts-system

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env

# Edit .env with your settings
nano .env

# Build TypeScript
npm run build

# Start the server
npm start
```

### Development

```bash
# Run in development mode with ts-node
npm run dev
```

## Configuration

All configuration is done via environment variables. See `.env.example` for all options.

### Required Settings

| Variable | Description | Example |
|----------|-------------|---------|
| `SMTP_HOST` | SMTP server hostname | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_USER` | SMTP username/email | `alerts@example.com` |
| `SMTP_PASS` | SMTP password/app password | `your-app-password` |
| `SMTP_FROM` | From address for emails | `Bounty Alerts <alerts@example.com>` |

### Optional Settings

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `BOUNTY_API_URL` | Bounty board API URL | `https://bounty.owockibot.xyz` |
| `DATABASE_PATH` | SQLite database path | `./data/subscriptions.db` |
| `CRON_SCHEDULE` | Bounty check schedule | `0 * * * *` (hourly) |
| `DAILY_DIGEST_HOUR` | Hour for daily digest (UTC) | `9` |
| `APP_URL` | Public URL for unsubscribe links | `http://localhost:3000` |

### Gmail Setup

For Gmail, use an App Password:

1. Enable 2-Factor Authentication on your Google account
2. Go to [App Passwords](https://myaccount.google.com/apppasswords)
3. Generate a new app password for "Mail"
4. Use this password as `SMTP_PASS`

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

## API Reference

### Subscribe to Alerts

```http
POST /api/subscribe
Content-Type: application/json

{
  "email": "user@example.com",
  "notificationType": "instant",
  "filters": {
    "tags": ["coding", "design"],
    "minReward": 10,
    "keywords": ["react", "python"]
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "Subscribed successfully! Check your email for confirmation.",
  "subscriptionId": "uuid-here"
}
```

### Unsubscribe

```http
GET /unsubscribe/:token
```

Or via API:

```http
POST /api/unsubscribe/:token
```

### Update Subscription

```http
PUT /api/subscription/:token
Content-Type: application/json

{
  "notificationType": "daily",
  "filters": {
    "minReward": 20
  }
}
```

### Health Check

```http
GET /health
GET /health?deep=true  # Includes SMTP verification
GET /live              # Liveness probe
GET /ready             # Readiness probe
```

## Filter Options

### Tags

Filter bounties by category tags. Matches any of the specified tags.

```json
{
  "tags": ["coding", "design", "video"]
}
```

### Minimum Reward

Only receive notifications for bounties above a certain USDC amount.

```json
{
  "minReward": 25
}
```

### Keywords

Match bounties containing specific keywords in title or description.

```json
{
  "keywords": ["react", "AI", "python"]
}
```

## Cron Jobs

The system uses two scheduled jobs:

1. **Bounty Check** (default: every hour)
   - Fetches new bounties from the API
   - Sends instant notifications to matching subscribers
   - Queues bounties for daily digest subscribers

2. **Daily Digest** (default: 9:00 AM UTC)
   - Sends summary emails to daily digest subscribers
   - Clears pending digest queue

### Manual Cron Execution

```bash
# Run bounty check manually
npm run cron

# Or specifically
node dist/cron.js check

# Send daily digests manually
node dist/cron.js digest
```

### Custom Cron Schedule

Use standard cron syntax:

```env
# Every 30 minutes
CRON_SCHEDULE=*/30 * * * *

# Every 6 hours
CRON_SCHEDULE=0 */6 * * *

# Every day at midnight
CRON_SCHEDULE=0 0 * * *
```

## Database

The system uses SQLite for persistent storage. The database is created automatically on first run.

### Tables

- `subscriptions` - Email subscriptions and filters
- `sent_notifications` - Tracking sent emails (prevents duplicates)
- `known_bounties` - Bounty cache for detecting new entries
- `pending_digest` - Queue for daily digest emails

### Backup

```bash
# Copy the SQLite database file
cp data/subscriptions.db data/subscriptions.backup.db
```

## Deployment

### Docker

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "dist/index.js"]
```

```bash
docker build -t bounty-alerts .
docker run -p 3000:3000 --env-file .env bounty-alerts
```

### Railway / Render / Fly.io

1. Connect your repository
2. Set environment variables in the dashboard
3. Build command: `npm run build`
4. Start command: `npm start`

### PM2

```bash
npm install -g pm2
pm2 start dist/index.js --name bounty-alerts
pm2 save
pm2 startup
```

## Monitoring

### Logs

Logs are output to stdout in structured format:

```
[2024-01-15T10:30:00.000Z] [INFO] Server running on port 3000
[2024-01-15T10:30:05.000Z] [INFO] Fetched 25 bounties from API
[2024-01-15T10:30:06.000Z] [INFO] Found 3 new bounties
```

### Health Endpoint

Monitor `/health` for system status:

```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "version": "1.0.0",
  "services": {
    "database": { "status": "ok" },
    "smtp": { "status": "ok" },
    "bountyApi": { "status": "ok" }
  }
}
```

## Troubleshooting

### SMTP Connection Failed

- Verify SMTP credentials
- Check if your email provider requires app passwords
- Ensure firewall allows outbound SMTP connections

### No Emails Received

- Check spam/junk folder
- Verify SMTP_FROM is a valid sender
- Check logs for send errors

### Duplicate Emails

- The system tracks sent notifications in the database
- If database was reset, duplicates may occur
- Each bounty+subscription pair only receives one notification

## License

MIT

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request
