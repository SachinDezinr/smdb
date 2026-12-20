import { supabase } from './supabase';
import { MediaType } from './tmdb';

export interface CollectionItem {
  id?: string;
  user_id: string;
  content_id: number;
  title: string;
  poster_path: string;
  release_date?: string;
  vote_average?: number;
  media_type: MediaType;
  season_count?: number;
  created_at?: string;
}

interface UserCacheEntry {
  items: CollectionItem[];
  timestamp: number;
}

// User-scoped cache isolation: Map<userId, UserCacheEntry>
const collectionCacheByUser = new Map<string, UserCacheEntry>();
const CACHE_TTL = 1000 * 60 * 5; // 5 minutes

export const getCachedCollection = (userId?: string): CollectionItem[] | null => {
  if (userId) {
    const entry = collectionCacheByUser.get(userId);
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= CACHE_TTL) {
      collectionCacheByUser.delete(userId);
      return null;
    }
    return entry.items;
  }

  // Fallback to latest entry if userId not provided
  if (collectionCacheByUser.size > 0) {
    const latest = Array.from(collectionCacheByUser.values()).pop();
    if (latest && Date.now() - latest.timestamp < CACHE_TTL) {
      return latest.items;
    }
  }
  return null;
};

export const setCachedCollection = (userId: string, items: CollectionItem[]) => {
  if (!userId) return;
  collectionCacheByUser.set(userId, {
    items,
    timestamp: Date.now(),
  });
};

export const clearCollectionCache = (userId?: string) => {
  if (userId) {
    collectionCacheByUser.delete(userId);
  } else {
    collectionCacheByUser.clear();
  }
};

export const fetchUserCollection = async (force = false): Promise<CollectionItem[]> => {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) {
    return [];
  }

  const userId = user.id;
  const cached = getCachedCollection(userId);
  if (!force && cached !== null) {
    return cached;
  }

  try {
    const { data, error } = await supabase
      .from('watched_content')
      .select('id, user_id, content_id, title, poster_path, release_date, vote_average, media_type, season_count, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[collectionStore] Database error fetching collection:', error.message);
      return cached || [];
    }

    const normalizedItems: CollectionItem[] = (data || []).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      content_id: Number(row.content_id),
      title: (row.title || 'Untitled').trim(),
      poster_path: row.poster_path || '',
      release_date: row.release_date || '',
      vote_average: typeof row.vote_average === 'number' ? row.vote_average : 0,
      media_type: (row.media_type as MediaType) || 'movie',
      season_count: row.season_count ? Number(row.season_count) : undefined,
      created_at: row.created_at || new Date().toISOString(),
    }));

    setCachedCollection(userId, normalizedItems);
    return normalizedItems;
  } catch (err) {
    console.error('[collectionStore] Unexpected error loading collection:', err);
    return cached || [];
  }
};

export const removeCollectionItem = (userId: string, contentId: number) => {
  const entry = collectionCacheByUser.get(userId);
  if (entry) {
    entry.items = entry.items.filter((item) => item.content_id !== contentId);
  }
};

export const addCollectionItem = (item: CollectionItem) => {
  if (!item.user_id) return;
  const entry = collectionCacheByUser.get(item.user_id);
  if (entry) {
    const exists = entry.items.some((i) => i.content_id === item.content_id);
    if (!exists) {
      entry.items = [item, ...entry.items];
    }
  } else {
    setCachedCollection(item.user_id, [item]);
  }
};