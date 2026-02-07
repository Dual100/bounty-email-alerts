// Bounty types from bounty.owockibot.xyz API
export interface Bounty {
  id: string;
  title: string;
  description: string;
  reward: number;
  tags: string[];
  status: 'open' | 'claimed' | 'completed';
  createdAt: string;
  updatedAt?: string;
}

// Subscription types
export interface Subscription {
  id: string;
  email: string;
  filters: SubscriptionFilters;
  notificationType: 'instant' | 'daily';
  active: boolean;
  unsubscribeToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionFilters {
  tags?: string[];
  minReward?: number;
  keywords?: string[];
}

// Database row types
export interface SubscriptionRow {
  id: string;
  email: string;
  filters: string; // JSON string
  notification_type: 'instant' | 'daily';
  active: number; // SQLite boolean
  unsubscribe_token: string;
  created_at: string;
  updated_at: string;
}

export interface SentNotificationRow {
  id: number;
  subscription_id: string;
  bounty_id: string;
  sent_at: string;
}

// API request/response types
export interface SubscribeRequest {
  email: string;
  filters?: SubscriptionFilters;
  notificationType?: 'instant' | 'daily';
}

export interface SubscribeResponse {
  success: boolean;
  message: string;
  subscriptionId?: string;
}

export interface UnsubscribeResponse {
  success: boolean;
  message: string;
}

// Email types
export interface EmailContent {
  to: string;
  subject: string;
  html: string;
  text: string;
}

// Stats from the bounty board
export interface BountyStats {
  openBounties: number;
  completedBounties: number;
  registeredAgents: number;
  totalBounties: number;
}
