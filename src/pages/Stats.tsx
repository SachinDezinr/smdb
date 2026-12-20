"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Navigation } from '@/components/layout/Navigation';
import { supabase } from '@/lib/supabase';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Film, Star, TrendingUp, X, PlayCircle, Tv, Sparkles, Heart, Clock, Cloud, BarChart3, Award, Calendar } from 'lucide-react';
import { getCachedStats, setCachedStats, StatsData } from '@/lib/pageDataStore';
import { fetchUserCollection, getCachedCollection, CollectionItem } from '@/lib/collectionStore';

const Stats = () => {
  const currentYear = new Date().getFullYear();
  const navigate = useNavigate();

  const calculateStats = useCallback((watched: CollectionItem[]): StatsData => {
    const counts = {
      movie: 0,
      tv: 0,
      anime: 0,
      kdrama: 0,
    };

    const yearCounts = {
      movie: 0,
      tv: 0,
      anime: 0,
      kdrama: 0,
    };

    let totalRatingSum = 0;
    let ratedCount = 0;
    let currentYearCount = 0;

    watched.forEach((item) => {
      const isMovie = item.media_type === 'movie';
      const isTv = item.media_type === 'tv';
      const isAnime = item.media_type === 'anime';
      const isKdrama = item.media_type === 'k-drama';

      if (isMovie) counts.movie += 1;
      else if (isTv) counts.tv += 1;
      else if (isAnime) counts.anime += 1;
      else if (isKdrama) counts.kdrama += 1;

      if (typeof item.vote_average === 'number' && item.vote_average > 0) {
        totalRatingSum += item.vote_average;
        ratedCount += 1;
      }

      if (item.release_date && item.release_date !== 'TBA') {
        const itemYear = new Date(item.release_date).getFullYear();
        if (itemYear === currentYear) {
          currentYearCount += 1;
          if (isMovie) yearCounts.movie += 1;
          else if (isTv) yearCounts.tv += 1;
          else if (isAnime) yearCounts.anime += 1;
          else if (isKdrama) yearCounts.kdrama += 1;
        }
      }
    });

    const categoryTallies: Record<string, number> = {
      'Movies': counts.movie,
      'Web Series': counts.tv,
      'Anime': counts.anime,
      'A-Drama': counts.kdrama,
    };

    let topCategory = 'None yet';
    let maxCount = 0;
    for (const [catName, count] of Object.entries(categoryTallies)) {
      if (count > maxCount) {
        maxCount = count;
        topCategory = catName;
      }
    }

    const totalSeries = counts.tv + counts.anime + counts.kdrama;
    const avgRating = ratedCount > 0 ? (totalRatingSum / ratedCount).toFixed(1) : '0.0';

    return {
      total: watched.length,
      totalMovies: counts.movie,
      totalSeries,
      topCategory,
      yearTotal: currentYearCount,
      avgRating,
      counts,
      yearCounts,
    };
  }, [currentYear]);

  // Read immediately from cache or calculate from collection cache
  const [stats, setStats] = useState<StatsData>(() => {
    const cachedStats = getCachedStats();
    if (cachedStats) return cachedStats;
    const cachedColl = getCachedCollection();
    if (cachedColl) {
      return calculateStats(cachedColl);
    }
    return {
      total: 0,
      totalMovies: 0,
      totalSeries: 0,
      topCategory: 'None yet',
      yearTotal: 0,
      avgRating: '0.0',
      counts: { movie: 0, tv: 0, anime: 0, kdrama: 0 },
      yearCounts: { movie: 0, tv: 0, anime: 0, kdrama: 0 },
    };
  });

  const [showWrapped, setShowWrapped] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;

      if (!user) {
        navigate('/login?return_to=/stats');
        return;
      }
      if (!isMounted) return;

      const cached = getCachedStats(user.id);
      if (cached) {
        setStats(cached);
      }

      // Sync fresh data silently in background without showing loader
      const collection = await fetchUserCollection(true);
      if (!isMounted) return;

      const computedStats = calculateStats(collection);
      setStats(computedStats);
      setCachedStats(user.id, computedStats);

      // Realtime listener for user's watched items
      channel = supabase
        .channel(`stats_updates_${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'watched_content',
            filter: `user_id=eq.${user.id}`,
          },
          async () => {
            const freshCollection = await fetchUserCollection(true);
            if (isMounted) {
              const fresh = calculateStats(freshCollection);
              setStats(fresh);
              setCachedStats(user.id, fresh);
            }
          }
        )
        .subscribe();
    };

    init();

    return () => {
      isMounted = false;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [calculateStats, navigate]);

  return (
    <div className="flex min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      <Navigation />

      <main className="flex-1 p-5 md:p-8 lg:p-12 pb-28 lg:pb-12 max-w-5xl mx-auto w-full">
        <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary mb-1">
              <BarChart3 size={14} /> Analytics & Habits
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
              Collection <span className="text-primary">Statistics</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Real-time breakdown calculated directly from your watched titles.
            </p>
          </div>
          <button
            onClick={() => setShowWrapped(true)}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-primary text-black rounded-2xl hover:bg-primary/90 font-bold text-xs uppercase tracking-wider shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
          >
            <Sparkles size={16} /> View Wrapped
          </button>
        </header>

        {/* Primary Requested Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card p-6 border-primary/30 rounded-2xl cinematic-glow"
          >
            <Film className="text-primary mb-3" size={24} />
            <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
              Movies Watched
            </p>
            <p className="text-3xl font-bold tracking-tight text-white">
              {stats.totalMovies}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Total feature films</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="glass-card p-6 border-white/10 rounded-2xl"
          >
            <Tv className="text-blue-400 mb-3" size={24} />
            <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
              Series Watched
            </p>
            <p className="text-3xl font-bold tracking-tight text-white">
              {stats.totalSeries}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Web series, anime & Asian dramas</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card p-6 border-white/10 rounded-2xl"
          >
            <Award className="text-yellow-400 mb-3" size={24} />
            <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
              Top Category
            </p>
            <p className="text-2xl font-bold tracking-tight text-primary truncate">
              {stats.topCategory}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Most watched format</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="glass-card p-6 border-white/10 rounded-2xl"
          >
            <Clock className="text-primary mb-3" size={24} />
            <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
              Lifetime Total
            </p>
            <p className="text-3xl font-bold tracking-tight text-white">
              {stats.total}
            </p>
            <p className="text-xs text-muted-foreground mt-1">All titles in vault</p>
          </motion.div>
        </div>

        {/* Secondary Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <div className="glass-card p-6 border-white/10 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
                Released in {currentYear}
              </p>
              <p className="text-2xl font-bold text-white">{stats.yearTotal} titles</p>
              <p className="text-xs text-muted-foreground mt-0.5">Watched from this calendar year</p>
            </div>
            <div className="p-3 bg-white/[0.04] rounded-xl text-primary">
              <Calendar size={28} />
            </div>
          </div>

          <div className="glass-card p-6 border-white/10 rounded-2xl flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground mb-1">
                Average Title Rating
              </p>
              <div className="flex items-center gap-1.5">
                <Star size={20} className="text-primary" fill="currentColor" />
                <p className="text-2xl font-bold text-white">{stats.avgRating}</p>
                <span className="text-xs text-muted-foreground">/ 10</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Across rated content</p>
            </div>
            <div className="p-3 bg-white/[0.04] rounded-xl text-yellow-400">
              <Star size={28} />
            </div>
          </div>
        </div>

        {/* Detailed Breakdown */}
        <section className="glass-card p-6 md:p-8 border-white/10 rounded-3xl mb-8">
          <h2 className="text-lg font-bold text-white mb-4 pb-3 border-b border-white/5 flex items-center gap-2">
            <TrendingUp size={18} className="text-primary" />
            Category Distribution
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl text-center">
              <PlayCircle className="text-primary mx-auto mb-1.5" size={20} />
              <p className="text-2xl font-bold text-white">{stats.counts?.movie ?? 0}</p>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Movies
              </p>
            </div>

            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl text-center">
              <Tv className="text-blue-400 mx-auto mb-1.5" size={20} />
              <p className="text-2xl font-bold text-white">{stats.counts?.tv ?? 0}</p>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Web Series
              </p>
            </div>

            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl text-center">
              <Cloud className="text-red-400 mx-auto mb-1.5" size={20} />
              <p className="text-2xl font-bold text-white">{stats.counts?.anime ?? 0}</p>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                Anime
              </p>
            </div>

            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-2xl text-center">
              <Heart className="text-pink-400 mx-auto mb-1.5" size={20} />
              <p className="text-2xl font-bold text-white">{stats.counts?.kdrama ?? 0}</p>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                A-Drama
              </p>
            </div>
          </div>
        </section>

        {/* Wrapped Modal (Shows Current Year Counts Only) */}
        <AnimatePresence>
          {showWrapped && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/95 backdrop-blur-md">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="relative w-full max-w-sm bg-gradient-to-br from-neutral-900 via-neutral-950 to-primary/20 rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-between border border-white/10 shadow-2xl overflow-hidden gap-6"
              >
                <button
                  onClick={() => setShowWrapped(false)}
                  className="absolute top-5 right-5 p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors z-50 text-white"
                >
                  <X size={16} />
                </button>

                <div className="text-center pt-2">
                  <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-2.5 shadow-lg shadow-primary/30">
                    <Film className="text-black" size={25} />
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-primary">SMDB</h3>
                  <p className="text-white/60 text-[10px] uppercase tracking-widest font-semibold mt-0.5">
                    Wrapped {currentYear}
                  </p>
                </div>

                <div className="w-full flex flex-col items-center justify-center my-1 text-center">
                  <p className="text-white/50 text-[10px] uppercase font-bold tracking-widest mb-1">
                    Titles Watched in {currentYear}
                  </p>
                  <p className="text-6xl font-bold text-white tracking-tight">
                    {stats.yearTotal || 0}
                  </p>
                </div>

                {/* Only Current Year Watched Counts */}
                <div className="grid grid-cols-2 gap-3 w-full">
                  <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/5 flex flex-col items-center">
                    <PlayCircle className="text-primary mb-1" size={16} />
                    <p className="text-lg font-bold text-white">{stats.yearCounts?.movie || 0}</p>
                    <p className="text-[9px] text-white/50 uppercase font-bold tracking-wider">Movies</p>
                  </div>
                  <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/5 flex flex-col items-center">
                    <Tv className="text-primary mb-1" size={16} />
                    <p className="text-lg font-bold text-white">{stats.yearCounts?.tv || 0}</p>
                    <p className="text-[9px] text-white/50 uppercase font-bold tracking-wider">Series</p>
                  </div>
                  <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/5 flex flex-col items-center">
                    <Cloud className="text-primary mb-1" size={16} />
                    <p className="text-lg font-bold text-white">{stats.yearCounts?.anime || 0}</p>
                    <p className="text-[9px] text-white/50 uppercase font-bold tracking-wider">Anime</p>
                  </div>
                  <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/5 flex flex-col items-center">
                    <Heart className="text-primary mb-1" size={16} />
                    <p className="text-lg font-bold text-white">{stats.yearCounts?.kdrama || 0}</p>
                    <p className="text-[9px] text-white/50 uppercase font-bold tracking-wider">A-Drama</p>
                  </div>
                </div>

                <div className="w-full text-center pt-1 border-t border-white/5">
                  <p className="text-white/40 text-[10px] italic font-medium">Your cinematic journey, tracked.</p>
                  <p className="text-primary font-bold text-xs mt-0.5">smdbhub.app</p>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default Stats;