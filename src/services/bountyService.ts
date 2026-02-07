import { config } from '../config';
import { logger } from '../utils/logger';
import type { Bounty, BountyStats, SubscriptionFilters } from '../types';

export async function fetchBounties(): Promise<Bounty[]> {
  try {
    const response = await fetch(`${config.bountyApiUrl}/bounties`);

    if (!response.ok) {
      throw new Error(`Failed to fetch bounties: ${response.status} ${response.statusText}`);
    }

    const data: unknown = await response.json();

    // Handle different possible API response formats
    const rawBounties = Array.isArray(data) ? data : (data as { bounties?: unknown[] })?.bounties || [];
    const bounties = rawBounties as Record<string, unknown>[];

    logger.info(`Fetched ${bounties.length} bounties from API`);
    return bounties.map(normalizeBounty);
  } catch (error) {
    logger.error('Error fetching bounties', { error: String(error) });
    throw error;
  }
}

export async function fetchBountyById(id: string): Promise<Bounty | null> {
  try {
    const response = await fetch(`${config.bountyApiUrl}/bounties/${id}`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch bounty: ${response.status} ${response.statusText}`);
    }

    const data: unknown = await response.json();
    return normalizeBounty(data as Record<string, unknown>);
  } catch (error) {
    logger.error('Error fetching bounty by ID', { id, error: String(error) });
    throw error;
  }
}

export async function fetchStats(): Promise<BountyStats> {
  try {
    const response = await fetch(`${config.bountyApiUrl}/stats`);

    if (!response.ok) {
      throw new Error(`Failed to fetch stats: ${response.status} ${response.statusText}`);
    }

    return await response.json() as BountyStats;
  } catch (error) {
    logger.error('Error fetching stats', { error: String(error) });
    throw error;
  }
}

export function matchesBountyFilters(bounty: Bounty, filters: SubscriptionFilters): boolean {
  // If no filters, match all
  if (!filters || Object.keys(filters).length === 0) {
    return true;
  }

  // Check minimum reward
  if (filters.minReward !== undefined && filters.minReward > 0) {
    if (bounty.reward < filters.minReward) {
      return false;
    }
  }

  // Check tags (match any)
  if (filters.tags && filters.tags.length > 0) {
    const bountyTagsLower = bounty.tags.map(t => t.toLowerCase());
    const filterTagsLower = filters.tags.map(t => t.toLowerCase().replace(/^#/, ''));

    const hasMatchingTag = filterTagsLower.some(filterTag =>
      bountyTagsLower.some(bountyTag =>
        bountyTag.includes(filterTag) || filterTag.includes(bountyTag)
      )
    );

    if (!hasMatchingTag) {
      return false;
    }
  }

  // Check keywords (match any in title or description)
  if (filters.keywords && filters.keywords.length > 0) {
    const searchText = `${bounty.title} ${bounty.description}`.toLowerCase();
    const keywordsLower = filters.keywords.map(k => k.toLowerCase());

    const hasMatchingKeyword = keywordsLower.some(keyword =>
      searchText.includes(keyword)
    );

    if (!hasMatchingKeyword) {
      return false;
    }
  }

  return true;
}

function normalizeBounty(data: Record<string, unknown>): Bounty {
  return {
    id: String(data.id || data._id || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    reward: Number(data.reward || 0),
    tags: normalizeTags(data.tags),
    status: normalizeStatus(data.status),
    createdAt: String(data.createdAt || data.created_at || new Date().toISOString()),
    updatedAt: data.updatedAt || data.updated_at ? String(data.updatedAt || data.updated_at) : undefined,
  };
}

function normalizeTags(tags: unknown): string[] {
  if (Array.isArray(tags)) {
    return tags.map(t => String(t));
  }
  if (typeof tags === 'string') {
    return tags.split(',').map(t => t.trim()).filter(Boolean);
  }
  return [];
}

function normalizeStatus(status: unknown): 'open' | 'claimed' | 'completed' {
  const s = String(status || 'open').toLowerCase();
  if (s === 'claimed' || s === 'in_progress' || s === 'in-progress') return 'claimed';
  if (s === 'completed' || s === 'done' || s === 'closed') return 'completed';
  return 'open';
}
