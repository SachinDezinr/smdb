"use client";

import React, { memo, useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Plus, Film, User, Users, Loader2, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ContentItem, fetchCredits, fetchTvSeasons, getCachedTvSeason, getSeasonDisplayText, isSeriesMediaType } from '@/lib/tmdb';

interface ContentCardProps {
  item: ContentItem;
  isWatched?: boolean;
  onToggleWatched?: (id: number) => void;
  showReleaseDate?: boolean;
  showCategory?: boolean;
}

// Static helpers live out here so they aren't re-created for every card on
// every render.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const CATEGORY_LABELS: Record<string, string> = {
  movie: 'Movie',
  tv: 'Series',
  anime: 'Anime',
  'k-drama': 'K-Drama',
};

// Release dates are plain calendar dates ("2026-10-03"), which JS parses as
// UTC midnight - so read them back with the UTC getters. The local getters
// show the previous day (and previous year, for 1 Jan releases) anywhere
// west of UTC.
const formatDate = (dateStr: string) => {
  if (!dateStr || dateStr === "TBA") return "TBA";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "TBA";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
};

const getReleaseYear = (dateStr: string) => {
  const date = new Date(dateStr);
  return Number.isNaN(date.getTime()) ? "" : date.getUTCFullYear();
};

// Compared against the viewer's LOCAL date. toISOString() is UTC, so for the
// first hours of the day in e.g. India it still says "yesterday" and a title
// releasing today would be treated as upcoming.
const getLocalToday = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

type CreditsData = { director?: string; cast?: string[] };

// One request per title, shared by every card showing it and by the hover
// prefetch below. A failed request is dropped so the next click can retry.
const creditsRequests = new Map<string, Promise<CreditsData | null>>();

const loadCredits = (id: number, mediaType: string): Promise<CreditsData | null> => {
  const type = mediaType === 'movie' ? 'movie' : 'tv';
  const key = `${type}-${id}`;
  let request = creditsRequests.get(key);
  if (!request) {
    request = fetchCredits(id, type);
    creditsRequests.set(key, request);
    request.catch(() => creditsRequests.delete(key));
  }
  return request;
};

// memo: this renders in grids of dozens of cards, and without it every card
// re-rendered whenever the page above it did (a keystroke in the search box,
// the scroll-to-top button appearing, etc.).
export const ContentCard = memo(function ContentCard({
  item,
  isWatched,
  onToggleWatched,
  showReleaseDate,
  showCategory,
}: ContentCardProps) {
  const isSeries = isSeriesMediaType(item.media_type);

  const [showCredits, setShowCredits] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [credits, setCredits] = useState<CreditsData | null>(null);
  const [loadingCredits, setLoadingCredits] = useState(false);
  const [seasons, setSeasons] = useState<number | undefined>(() =>
    isSeries ? item.season_count || getCachedTvSeason(item.id) : undefined
  );

  // Lazy-load the season count for series - but only when we don't already
  // have it. This used to fetch on every series card's mount even when
  // item.season_count (or the cache) already had the answer, i.e. one extra
  // request per series card on every page.
  useEffect(() => {
    if (!isSeries) return;

    const known = item.season_count || getCachedTvSeason(item.id);
    if (known) {
      setSeasons(known);
      return;
    }

    let isMounted = true;
    fetchTvSeasons(item.id)
      .then((count) => {
        if (isMounted && typeof count === 'number') {
          setSeasons(count);
        }
      })
      .catch(() => {
        // Season count is decorative; the card just omits it on failure.
      });

    return () => {
      isMounted = false;
    };
  }, [item.id, item.season_count, isSeries]);

  const seasonText = isSeries ? getSeasonDisplayText(seasons) : '';

  const isFuture = useMemo(() => {
    const date = item.release_date;
    if (!date || date === "TBA") return false;
    return date > getLocalToday();
  }, [item.release_date]);

  // Upcoming/future cards show credits on click instead of toggling "watched".
  const opensCredits = showReleaseDate || isFuture;

  // Start loading credits before the click lands, so the overlay usually
  // opens with its data already there. Hover waits a beat so sweeping the
  // mouse across the grid doesn't fire a request per card; pointer-down
  // covers touch screens, which have no hover.
  const hoverTimer = useRef<number | undefined>(undefined);

  const prefetchCredits = () => {
    if (!opensCredits || credits) return;
    loadCredits(item.id, item.media_type).then(setCredits).catch(() => {});
  };

  const handlePointerEnter = () => {
    if (!opensCredits) return;
    hoverTimer.current = window.setTimeout(prefetchCredits, 150);
  };

  const handlePointerLeave = () => window.clearTimeout(hoverTimer.current);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const handlePosterClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    // For upcoming/future items, toggle credits info
    if (opensCredits) {
      if (showCredits) {
        setShowCredits(false);
        return;
      }

      // Open right away - the overlay shows its spinner while the credits
      // load. This used to open only AFTER the request finished, so the click
      // looked dead for the whole TMDB round trip (and the spinner never
      // showed, because the overlay it lives in wasn't open yet).
      setShowCredits(true);

      if (!credits) {
        setLoadingCredits(true);
        try {
          setCredits(await loadCredits(item.id, item.media_type));
        } catch (err) {
          console.error("Failed to fetch credits", err);
        } finally {
          setLoadingCredits(false);
        }
      }
      return;
    }

    if (!onToggleWatched) return;

    // Calculate vertical click position within poster (0 = top, 1 = bottom)
    const rect = e.currentTarget.getBoundingClientRect();
    const clickY = (e.clientY - rect.top) / rect.height;

    // Center zone is roughly between 28% and 72% height
    const isCenterClick = clickY >= 0.28 && clickY <= 0.72;

    if (isCenterClick) {
      // Direct center click triggers the toggle action immediately
      onToggleWatched(item.id);
    } else {
      // Top or bottom click toggles visibility of the action button overlay
      setShowOverlay(prev => !prev);
    }
  };

  const handleActionClick = (e: React.MouseEvent<Element>) => {
    e.stopPropagation();
    if (onToggleWatched) {
      onToggleWatched(item.id);
    }
  };

  const hasPoster = item.poster_path && item.poster_path !== "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.02 }}
      className="group relative flex flex-col gap-2.5 w-full"
    >
      <div 
        onClick={handlePosterClick}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={prefetchCredits}
        className={cn(
          "relative aspect-[2/3] overflow-hidden rounded-2xl transition-[border-color,border-width,box-shadow] duration-300 bg-neutral-900 cursor-pointer shadow-lg select-none",
          isWatched 
            ? "border-[2px] border-primary ring-2 ring-primary/50 cinematic-glow" 
            : "border border-white/10 group-hover:border-white/25"
        )}
      >
        {hasPoster ? (
          <img
            src={item.poster_path}
            alt={item.title}
            className={cn(
              "w-full h-full object-cover transition-[filter,transform,opacity] duration-500 pointer-events-none",
              showCredits || showOverlay ? "blur-sm scale-105 opacity-60" : "group-hover:scale-105",
              isWatched && "brightness-[0.92]"
            )}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className={cn(
            "w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-neutral-900 via-neutral-950 to-primary/10 relative",
            (showCredits || showOverlay) && "blur-md opacity-30"
          )}>
            <Film className="text-primary/30 mb-3" size={40} strokeWidth={1.5} />
            <span className="text-xs font-semibold text-white/90 line-clamp-3 leading-snug tracking-tight">
              {item.title} {seasonText && <span className="text-white/70 font-medium text-[11px] ml-1">{seasonText}</span>}
            </span>
          </div>
        )}

        {/* Category Pill */}
        {showCategory && (
          <div className="absolute top-2.5 left-2.5 z-20">
            <span className="bg-black/75 backdrop-blur-md text-primary text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-lg border border-primary/20 uppercase shadow-md">
              {CATEGORY_LABELS[item.media_type] ?? item.media_type}
            </span>
          </div>
        )}

        {/* Watched Badge on Top-Right */}
        {isWatched && (
          <motion.div 
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="absolute top-2.5 right-2.5 bg-primary text-black p-1.5 rounded-full shadow-lg z-20 font-bold"
          >
            <CheckCircle2 size={16} />
          </motion.div>
        )}

        {/* Action Button Overlay: Appears on top/bottom click or on desktop hover */}
        {!showReleaseDate && !isFuture && onToggleWatched && (
          <div 
            className={cn(
              "absolute inset-0 z-30 flex items-center justify-center p-3 transition-opacity duration-200 pointer-events-none",
              showOverlay ? "opacity-100 bg-black/40 backdrop-blur-xs pointer-events-auto" : "opacity-0 lg:group-hover:opacity-100 lg:group-hover:pointer-events-auto"
            )}
          >
            <button
              type="button"
              onClick={handleActionClick}
              className={cn(
                "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition shadow-xl active:scale-95",
                isWatched 
                  ? "bg-primary text-black border border-primary hover:bg-primary/90" 
                  : "bg-black/85 text-primary border border-primary/40 hover:bg-primary hover:text-black hover:border-primary backdrop-blur-md"
              )}
            >
              {isWatched ? (
                <>
                  <Check size={14} />
                  <span>Watched</span>
                </>
              ) : (
                <>
                  <Plus size={14} />
                  <span>Add to Collection</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Credits Overlay for Upcoming Titles */}
        <AnimatePresence>
          {showCredits && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 p-4 flex flex-col justify-center gap-3.5 z-30 bg-black/80 backdrop-blur-md"
            >
              {loadingCredits ? (
                <div className="flex justify-center"><Loader2 className="animate-spin text-primary" size={24} /></div>
              ) : (
                <>
                  <div className="space-y-0.5">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-primary flex items-center gap-1">
                      <User size={11} /> Director
                    </p>
                    <p className="text-xs font-semibold text-white truncate drop-shadow-md">{credits?.director || "Unknown"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-primary flex items-center gap-1">
                      <Users size={11} /> Main Cast
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {credits?.cast?.map((name, i) => (
                        <span key={i} className="text-[10px] bg-white/15 backdrop-blur-sm px-2 py-0.5 rounded-md text-white/90 font-medium truncate max-w-full border border-white/10">
                          {name}
                        </span>
                      )) || <span className="text-[11px] text-white/60">N/A</span>}
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col gap-1 px-0.5">
        <h3 className="font-semibold text-sm md:text-base leading-tight line-clamp-2 group-hover:text-primary transition-colors tracking-tight text-white/95">
          {item.title}
          {seasonText && (
            <span className="text-white/70 font-medium text-xs md:text-sm ml-1 inline-block whitespace-nowrap">
              {seasonText}
            </span>
          )}
        </h3>
        
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          {showReleaseDate || isFuture ? (
            <p className="font-medium truncate text-[11px]">
              <span className="text-primary/90 font-semibold uppercase tracking-wider text-[10px]">Release:</span> {formatDate(item.release_date)}
            </p>
          ) : (
            <div className="flex items-center gap-1.5 font-medium">
              <span className="text-primary font-bold text-xs">★</span>
              <span className="text-white/90 text-xs font-semibold">{item.vote_average > 0 ? item.vote_average.toFixed(1) : "N/A"}</span>
            </div>
          )}
          {item.release_date && !showReleaseDate && !isFuture && (
            <span className="text-muted-foreground text-[11px] font-medium">
              {getReleaseYear(item.release_date)}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
});