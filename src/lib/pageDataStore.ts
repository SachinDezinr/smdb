export interface StatsData {
  total: number;
  totalMovies: number;
  totalSeries: number;
  topCategory: string;
  yearTotal: number;
  avgRating: string;
  counts: {
    movie: number;
    tv: number;
    anime: number;
    kdrama: number;
  };
  yearCounts: {
    movie: number;
    tv: number;
    anime: number;
    kdrama: number;
  };
}

export interface SocialCircleData {
  friends: any[];
  incomingRequests: any[];
  sentRequests: any[];
}

const statsCacheByUser = new Map<string, { stats: StatsData; timestamp: number }>();
const socialCacheByUser = new Map<string, { data: SocialCircleData; timestamp: number }>();

const STATS_TTL = 1000 * 60 * 5; // 5 minutes
const SOCIAL_TTL = 1000 * 60 * 3; // 3 minutes

export const getCachedStats = (userId?: string): StatsData | null => {
  if (!userId) return null;
  const entry = statsCacheByUser.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= STATS_TTL) {
    statsCacheByUser.delete(userId);
    return null;
  }
  return entry.stats;
};

export const setCachedStats = (userId: string, stats: StatsData) => {
  if (!userId) return;
  statsCacheByUser.set(userId, { stats, timestamp: Date.now() });
};

export const clearCachedStats = (userId?: string) => {
  if (userId) {
    statsCacheByUser.delete(userId);
  } else {
    statsCacheByUser.clear();
  }
};

export const getCachedSocialCircle = (userId?: string): SocialCircleData | null => {
  if (!userId) return null;
  const entry = socialCacheByUser.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= SOCIAL_TTL) {
    socialCacheByUser.delete(userId);
    return null;
  }
  return entry.data;
};

export const setCachedSocialCircle = (userId: string, data: SocialCircleData) => {
  if (!userId) return;
  socialCacheByUser.set(userId, { data, timestamp: Date.now() });
};

export const clearCachedSocialCircle = (userId?: string) => {
  if (userId) {
    socialCacheByUser.delete(userId);
  } else {
    socialCacheByUser.clear();
  }
};