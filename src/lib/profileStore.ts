import { supabase } from './supabase';

export interface ProfileData {
  user: any;
  username: string;
  joinedDate: string;
  pendingCount: number;
  friendsCount: number;
  watchedCount: number;
}

const profileCacheByUser = new Map<string, { profile: ProfileData; timestamp: number }>();
let cachedAuthState: boolean | null = null;
const CACHE_TTL = 1000 * 60 * 3; // 3 minutes

// In-flight promise to deduplicate simultaneous requests (e.g. Navigation + Profile mounting together)
let inFlightProfilePromise: Promise<ProfileData | null> | null = null;

export const getCachedProfile = (userId?: string): ProfileData | null => {
  if (userId) {
    const entry = profileCacheByUser.get(userId);
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= CACHE_TTL) {
      profileCacheByUser.delete(userId);
      return null;
    }
    return entry.profile;
  }

  // Fallback to latest entry if userId not provided
  if (profileCacheByUser.size > 0) {
    const latest = Array.from(profileCacheByUser.values()).pop();
    if (latest && Date.now() - latest.timestamp < CACHE_TTL) {
      return latest.profile;
    }
  }
  return null;
};

export const getCachedAuthState = (): boolean | null => {
  if (cachedAuthState !== null) return cachedAuthState;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.includes('supabase.auth.token') || key.startsWith('sb-'))) {
        const item = localStorage.getItem(key);
        if (item && (item.includes('access_token') || item.includes('user'))) {
          cachedAuthState = true;
          return true;
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
};

export const setCachedAuthState = (isAuth: boolean) => {
  cachedAuthState = isAuth;
};

export const setCachedProfile = (userId: string, data: Partial<ProfileData>) => {
  if (!userId) return;
  const existing = profileCacheByUser.get(userId);
  if (existing) {
    existing.profile = { ...existing.profile, ...data };
    existing.timestamp = Date.now();
  }
};

export const fetchProfileData = async (force = false): Promise<ProfileData | null> => {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    cachedAuthState = false;
    return null;
  }

  const userId = user.id;
  cachedAuthState = true;

  const cached = getCachedProfile(userId);
  if (!force && cached) {
    return cached;
  }

  if (inFlightProfilePromise) {
    return inFlightProfilePromise;
  }

  inFlightProfilePromise = (async () => {
    let joinedDate = '';
    if (user.created_at) {
      const date = new Date(user.created_at);
      joinedDate = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }

    try {
      const [pendingRes, friendsRes, watchedRes, profileRes] = await Promise.all([
        supabase
          .from('friends')
          .select('id')
          .eq('friend_id', userId)
          .eq('status', 'pending'),
        supabase
          .from('friends')
          .select('id')
          .eq('user_id', userId)
          .eq('status', 'accepted'),
        supabase
          .from('watched_content')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('profiles')
          .select('username')
          .eq('id', userId)
          .maybeSingle(),
      ]);

      const resolvedUsername =
        profileRes.data?.username?.trim() ||
        user.user_metadata?.username?.trim() ||
        '';

      const profileData: ProfileData = {
        user,
        username: resolvedUsername,
        joinedDate,
        pendingCount: pendingRes.data?.length || 0,
        friendsCount: friendsRes.data?.length || 0,
        watchedCount: watchedRes.count || 0,
      };

      profileCacheByUser.set(userId, { profile: profileData, timestamp: Date.now() });
      return profileData;
    } catch (err) {
      console.error('[profileStore] Error fetching profile data:', err);
      return cached;
    } finally {
      inFlightProfilePromise = null;
    }
  })();

  return inFlightProfilePromise;
};

export const clearCachedProfile = (userId?: string) => {
  if (userId) {
    profileCacheByUser.delete(userId);
  } else {
    profileCacheByUser.clear();
  }
  cachedAuthState = false;
};