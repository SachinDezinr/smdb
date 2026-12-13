import { MediaType, Region, ContentItem } from './tmdb';

export interface CatalogState {
  activeCategory: MediaType;
  activeRegion: Region;
  searchQuery: string;
  expandedYears: number[];
  yearData: Record<number, ContentItem[]>;
  yearPages: Record<number, number>;
  watchedIds: number[];
}

const currentYear = new Date().getFullYear();

const defaultCatalogState: CatalogState = {
  activeCategory: 'movie',
  activeRegion: 'all',
  searchQuery: '',
  expandedYears: [currentYear],
  yearData: {},
  yearPages: {},
  watchedIds: [],
};

let catalogState: CatalogState = { ...defaultCatalogState };

export const getCatalogState = (): CatalogState => catalogState;

export const setCatalogState = (newState: Partial<CatalogState>) => {
  catalogState = { ...catalogState, ...newState };
};

export const resetCatalogWatched = () => {
  catalogState.watchedIds = [];
};