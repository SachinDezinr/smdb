"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Navigation } from '@/components/layout/Navigation';
import { ContentCard } from '@/components/content/ContentCard';
import { supabase } from '@/lib/supabase';
import { Search, Library, Trash2, ChevronUp, Plus, Film, Tv, Cloud, Heart, BarChart3, Calendar, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';
import { fetchUserCollection, getCachedCollection, removeCollectionItem, CollectionItem } from '@/lib/collectionStore';
import { setCatalogState, getCatalogState } from '@/lib/catalogStore';
import { showError, showSuccess } from '@/utils/toast';

const Collection = () => {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [watchedItems, setWatchedItems] = useState<CollectionItem[]>(() => {
    return getCachedCollection() || [];
  });
  
  // If we already have items from cache, do NOT block with loading spinner
  const [loading, setLoading] = useState<boolean>(() => {
    const cached = getCachedCollection();
    return !cached || cached.length === 0;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(12);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('all');
  const navigate = useNavigate();

  const currentYear = new Date().getFullYear();

  const syncCollection = useCallback(async (userId: string) => {
    const cached = getCachedCollection(userId);
    if (cached && cached.length > 0) {
      setWatchedItems(cached);
      setLoading(false);
    }

    // Always fetch fresh data silently in the background
    try {
      const freshItems = await fetchUserCollection(true);
      setWatchedItems(freshItems);
    } catch (err) {
      console.warn('[Collection] Background sync error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        navigate('/login?return_to=/collection');
        return;
      }
      if (!isMounted) return;

      setCurrentUserId(user.id);
      await syncCollection(user.id);
    };

    init();

    const handleScroll = () => setShowScrollTop(window.scrollY > 400);
    window.addEventListener('scroll', handleScroll);
    return () => {
      isMounted = false;
      window.removeEventListener('scroll', handleScroll);
    };
  }, [syncCollection, navigate]);

  const removeWatched = useCallback(async (contentId: number) => {
    if (!currentUserId) return;
    if (!confirm("Are you sure you want to remove this from your collection?")) return;

    try {
      const { error } = await supabase
        .from('watched_content')
        .delete()
        .eq('content_id', contentId)
        .eq('user_id', currentUserId);

      if (error) {
        showError("Could not remove item. Please try again.");
        return;
      }

      removeCollectionItem(currentUserId, contentId);
      setWatchedItems((prev) => prev.filter((item) => item.content_id !== contentId));

      const currentWatchedIds = getCatalogState().watchedIds;
      setCatalogState({
        watchedIds: currentWatchedIds.filter((wid) => wid !== contentId),
      });

      showSuccess("Item removed from collection");
    } catch {
      showError("An unexpected error occurred while deleting.");
    }
  }, [currentUserId]);

  const stats = useMemo(() => ({
    total: watchedItems.length,
    movies: watchedItems.filter((i) => i.media_type === 'movie').length,
    tv: watchedItems.filter((i) => i.media_type === 'tv').length,
    anime: watchedItems.filter((i) => i.media_type === 'anime').length,
    kdrama: watchedItems.filter((i) => i.media_type === 'k-drama').length,
    currentYear: watchedItems.filter((i) => {
      if (!i.release_date || i.release_date === "TBA") return false;
      return new Date(i.release_date).getFullYear() === currentYear;
    }).length,
  }), [watchedItems, currentYear]);

  const filteredItems = useMemo(() => {
    const trimmedQuery = searchQuery.trim().toLowerCase();
    return watchedItems.filter((item) => {
      const matchesSearch = !trimmedQuery || (item.title || '').toLowerCase().includes(trimmedQuery);

      let matchesTab = false;
      if (activeTab === 'all') {
        matchesTab = true;
      } else if (['movie', 'tv', 'anime', 'k-drama'].includes(activeTab)) {
        matchesTab = item.media_type === activeTab;
      } else if (activeTab === currentYear.toString()) {
        const itemYear = item.release_date && item.release_date !== "TBA"
          ? new Date(item.release_date).getFullYear().toString()
          : "";
        matchesTab = itemYear === activeTab;
      }

      return matchesSearch && matchesTab;
    });
  }, [watchedItems, searchQuery, activeTab, currentYear]);

  const displayedItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const displayedCards = useMemo(
    () =>
      displayedItems.map((item) => ({
        raw: item,
        contentItem: {
          id: item.content_id,
          title: item.title,
          poster_path: item.poster_path,
          release_date: item.release_date || '',
          vote_average: item.vote_average || 0,
          media_type: item.media_type,
          genre_ids: [],
          overview: '',
          season_count: item.season_count,
        },
      })),
    [displayedItems]
  );

  const statCards = [
    { id: 'all', label: 'All', value: stats.total, icon: Library, color: 'text-purple-400' },
    { id: 'movie', label: 'Movies', value: stats.movies, icon: Film, color: 'text-primary' },
    { id: 'tv', label: 'Series', value: stats.tv, icon: Tv, color: 'text-blue-400' },
    { id: 'anime', label: 'Anime', value: stats.anime, icon: Cloud, color: 'text-red-400' },
    { id: 'k-drama', label: 'A-Drama', value: stats.kdrama, icon: Heart, color: 'text-pink-400' },
    { id: currentYear.toString(), label: currentYear.toString(), value: stats.currentYear, icon: Calendar, color: 'text-emerald-400' },
  ];

  return (
    <div className="flex min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      <Navigation />
      
      <main className="flex-1 p-5 md:p-8 lg:p-12 pb-28 lg:pb-12 max-w-7xl mx-auto w-full">
        <header className="mb-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary mb-1">
                <CheckCircle2 size={14} /> Personal Vault
              </div>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
                Your <span className="text-primary">Collection</span>
              </h1>
              <p className="text-muted-foreground text-sm mt-1">Manage and filter your tracked watch history.</p>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
              <div className="relative group flex-1 sm:w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
                <input
                  type="text"
                  placeholder="Search collection..."
                  className="w-full bg-white/[0.04] border border-white/10 rounded-2xl py-3 pl-11 pr-10 text-sm text-white placeholder-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 transition-all"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <button 
                onClick={() => navigate('/stats')}
                className="lg:hidden flex items-center justify-center gap-2 px-5 py-3 bg-primary/10 text-primary border border-primary/20 rounded-2xl hover:bg-primary hover:text-black transition-all font-bold text-xs uppercase tracking-wider"
              >
                <BarChart3 size={16} />
                Detailed Stats
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {statCards.map((stat, i) => (
              <motion.button
                key={stat.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => { setActiveTab(stat.id); setVisibleCount(12); }}
                className={cn(
                  "glass-card p-4 rounded-2xl border flex flex-col items-center text-center group transition-all relative overflow-hidden",
                  activeTab === stat.id 
                    ? "border-primary/60 bg-primary/10 cinematic-glow scale-[1.03]" 
                    : "border-white/10 hover:border-white/20 bg-white/[0.03]"
                )}
              >
                {activeTab === stat.id && (
                  <div className="absolute top-0 left-0 w-full h-1 bg-primary" />
                )}
                <stat.icon className={cn("mb-2 transition-transform group-hover:scale-110", stat.color)} size={22} />
                <p className="text-2xl font-bold text-white tracking-tight">{stat.value}</p>
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mt-0.5">{stat.label}</p>
              </motion.button>
            ))}
          </div>
        </header>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-[18px] md:gap-6 animate-pulse">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] bg-white/[0.04] rounded-2xl border border-white/5" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center opacity-50 space-y-2">
            <Library size={56} className="mb-2 text-primary/30" />
            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white">No Titles Found</h2>
            <p className="text-muted-foreground text-xs">
              {searchQuery ? `No titles matching "${searchQuery}" in this tab.` : 'Try switching category tabs or logging more content.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-[18px] md:gap-6">
              {displayedCards.map(({ raw, contentItem }) => (
                <div key={raw.content_id} className="relative group">
                  <ContentCard
                    item={contentItem}
                    isWatched={true}
                  />
                  <button
                    onClick={() => removeWatched(raw.content_id)}
                    className="absolute top-2.5 left-2.5 p-2 bg-red-500/90 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow-md z-30"
                    title="Remove from watched"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {visibleCount < filteredItems.length && (
              <div className="mt-12 flex justify-center">
                <button
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                  className="flex items-center gap-2 px-8 py-3.5 bg-white/[0.04] hover:bg-white/[0.08] rounded-2xl transition-all font-bold text-xs uppercase tracking-wider text-white border border-white/10"
                >
                  <Plus size={16} />
                  Load More Titles
                </button>
              </div>
            )}
          </>
        )}

        <AnimatePresence>
          {showScrollTop && (
            <motion.button
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="fixed bottom-24 right-6 p-4 bg-primary text-black rounded-full shadow-2xl z-50 hover:scale-110 transition-transform"
            >
              <ChevronUp size={20} />
            </motion.button>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default Collection;