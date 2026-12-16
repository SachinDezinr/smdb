"use client";

import React, { useState, useEffect } from 'react';
import { Navigation } from '@/components/layout/Navigation';
import { supabase } from '@/lib/supabase';
import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getCachedProfile, fetchProfileData, clearCachedProfile, setCachedAuthState } from '@/lib/profileStore';
import { clearCachedStats, clearCachedSocialCircle } from '@/lib/pageDataStore';
import { clearCollectionCache } from '@/lib/collectionStore';
import { resetCatalogWatched } from '@/lib/catalogStore';
import { getUserBadge } from '@/lib/badges';
import { ProfileHero } from '@/components/profile/ProfileHero';
import { PersonalInfoSection } from '@/components/profile/PersonalInfoSection';
import { SecuritySection } from '@/components/profile/SecuritySection';
import { SocialLinksSection } from '@/components/profile/SocialLinksSection';
import { DangerZoneSection } from '@/components/profile/DangerZoneSection';
import { BadgeTiersModal } from '@/components/profile/BadgeTiersModal';

const Profile = () => {
  // Read the cache ONCE (not on every render)
  const [cached] = useState(() => getCachedProfile());

  const [user, setUser] = useState<any>(cached?.user ?? null);
  const [username, setUsername] = useState<string>(cached?.username ?? '');
  const [joinedDate, setJoinedDate] = useState<string>(cached?.joinedDate ?? '');
  const [pendingCount, setPendingCount] = useState<number>(cached?.pendingCount ?? 0);
  const [friendsCount, setFriendsCount] = useState<number>(cached?.friendsCount ?? 0);
  const [watchedCount, setWatchedCount] = useState<number>(cached?.watchedCount ?? 0);
  const [showTiersModal, setShowTiersModal] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    const syncProfile = async () => {
      // 1) No cache? Get the user from the LOCAL session (no network call)
      //    so the page can render immediately instead of showing a skeleton.
      if (!cached?.user) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (!session) {
          navigate(`/login?return_to=${encodeURIComponent('/profile')}`, { replace: true });
          return;
        }
        setUser(session.user);
      }

      // 2) Refresh in the background. NOT forced: profileStore should skip
      //    the network if its cache is still fresh (TTL) and dedupe in-flight calls.
      try {
        const data = await fetchProfileData(false);
        if (!isMounted || !data) return;

        setUser(data.user);
        setUsername(data.username);
        setJoinedDate(data.joinedDate);
        setPendingCount(data.pendingCount);
        setFriendsCount(data.friendsCount);
        setWatchedCount(data.watchedCount);
      } catch (error) {
        console.error('Profile refresh failed:', error);
      }
    };

    syncProfile();

    return () => {
      isMounted = false;
    };
    // Run once per mount. `navigate` can change identity on route changes
    // in some React Router setups, which would re-trigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    if (user?.id) {
      clearCachedProfile(user.id);
      clearCachedStats(user.id);
      clearCachedSocialCircle(user.id);
      clearCollectionCache(user.id);
    } else {
      clearCachedProfile();
      clearCachedStats();
      clearCachedSocialCircle();
      clearCollectionCache();
    }
    resetCatalogWatched();
    setCachedAuthState(false);

    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.error('Sign out failed:', error);
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const currentBadge = getUserBadge(watchedCount).current;

  return (
    <div className="flex min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      <Navigation />

      <main className="flex-1 p-5 md:p-8 lg:p-12 pb-28 lg:pb-12 max-w-5xl mx-auto w-full">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary mb-1">
            <Sparkles size={14} /> Account & Preferences
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
            Settings & <span className="text-primary">Profile</span>
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Manage your account credentials, social connections, and system preferences.
          </p>
        </header>

        {user ? (
          <>
            <ProfileHero
              user={user}
              username={username}
              joinedDate={joinedDate}
              watchedCount={watchedCount}
              friendsCount={friendsCount}
              pendingCount={pendingCount}
              onOpenBadgeModal={() => setShowTiersModal(true)}
            />

            <div className="space-y-6">
              <PersonalInfoSection
                user={user}
                initialUsername={username}
                onUsernameUpdated={(newUsername) => setUsername(newUsername)}
              />

              <SecuritySection />

              <SocialLinksSection pendingCount={pendingCount} />

              <DangerZoneSection onLogout={handleLogout} />
            </div>
          </>
        ) : (
          <div className="space-y-6 animate-pulse">
            <div className="h-56 bg-neutral-900/60 rounded-3xl border border-white/10" />
            <div className="h-44 bg-neutral-950/70 rounded-3xl border border-white/10" />
          </div>
        )}
      </main>

      {currentBadge && (
        <BadgeTiersModal
          isOpen={showTiersModal}
          onClose={() => setShowTiersModal(false)}
          currentBadge={currentBadge}
          watchedCount={watchedCount}
        />
      )}
    </div>
  );
};

export default Profile;