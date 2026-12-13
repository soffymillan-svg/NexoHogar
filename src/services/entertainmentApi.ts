import type { FamilyLibraryItem } from '../types';

export type PlatformKey =
  | 'netflix'
  | 'prime_video'
  | 'disney_plus'
  | 'max'
  | 'paramount_plus'
  | 'apple_tv_plus'
  | 'crunchyroll'
  | 'mercado_play'
  | 'mubi'
  | 'claro_video'
  | 'pluto_tv';

export type AccessType = 'subscription' | 'rent' | 'buy' | 'free' | 'ads';

export interface PlatformAvailability {
  id: PlatformKey;
  name: string;
  accessTypes: AccessType[];
  url: string;
  verifiedInAR: boolean;
  logoUrl?: string;
}

export interface EntertainmentSummary {
  uid: string;
  source: 'tmdb' | 'tvmaze' | 'jikan' | 'anilist' | 'itunes';
  externalId: string;
  kind: 'movie' | 'series' | 'animation' | 'anime' | 'documentary';
  rawMediaType: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  year?: number;
  releaseDate?: string;
  posterUrl?: string;
  backdropUrl?: string;
  overview?: string;
  genres: string[];
  rating?: number;
  voteCount?: number;
  popularity?: number;
  language?: string;
  ageRating?: string;
  runtimeMinutes?: number;
  seasonsCount?: number;
  episodesCount?: number;
  seriesStatus?: 'returning' | 'ended' | 'upcoming' | 'miniseries' | 'other';
  country?: string;
  platforms: PlatformAvailability[];
  platformVerificationStatus: 'verified_ar' | 'verified_store_ar' | 'source_reported' | 'unverified';
  platformVerificationNote?: string;
  watchProvidersLink?: string;
  categories: string[];
  trailerUrl?: string;
  youtubeKey?: string;
}

export interface EntertainmentDetail extends EntertainmentSummary {
  cast: { name: string; character?: string; photoUrl?: string }[];
  creators: string[];
  studioOrNetwork?: string;
  similar: EntertainmentSummary[];
  recommendations: EntertainmentSummary[];
  sourceUrl?: string;
}

export interface OpenLibraryBookResult {
  id: string;
  title: string;
  author: string;
  year?: number;
  pages?: number;
  coverUrl?: string;
  url: string;
}

export interface WeeklyCatalogState {
  updatedAt: string;
  updatedAtMs: number;
  tmdbConfigured: boolean;
  region: string;
  sources: string[];
  items: EntertainmentSummary[];
}

export interface EntertainmentPreferences {
  favoriteGenres: string[];
  favoritePlatforms: PlatformKey[];
}

export interface PlatformBrandMeta {
  id: PlatformKey;
  name: string;
  shortName: string;
  officialUrl: string;
  bgHex: string;
  textHex: string;
  accentHex: string;
  badgeText: string;
  countryNote: string;
}

export const ARGENTINA_PLATFORMS: PlatformBrandMeta[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    shortName: 'Netflix',
    officialUrl: 'https://www.netflix.com/ar/',
    bgHex: '#E50914',
    textHex: '#FFFFFF',
    accentHex: '#B9090B',
    badgeText: 'N',
    countryNote: 'Suscripción en Argentina',
  },
  {
    id: 'prime_video',
    name: 'Amazon Prime Video',
    shortName: 'Prime Video',
    officialUrl: 'https://www.primevideo.com/',
    bgHex: '#00A8E1',
    textHex: '#FFFFFF',
    accentHex: '#0F171E',
    badgeText: 'prime',
    countryNote: 'Suscripción / Alquiler AR',
  },
  {
    id: 'disney_plus',
    name: 'Disney+',
    shortName: 'Disney+',
    officialUrl: 'https://www.disneyplus.com/es-ar',
    bgHex: '#113CCF',
    textHex: '#FFFFFF',
    accentHex: '#040714',
    badgeText: 'D+',
    countryNote: 'Disney+, Pixar, Marvel, Star y ESPN',
  },
  {
    id: 'max',
    name: 'Max',
    shortName: 'Max',
    officialUrl: 'https://www.max.com/ar/es',
    bgHex: '#002BE7',
    textHex: '#FFFFFF',
    accentHex: '#0B1340',
    badgeText: 'max',
    countryNote: 'HBO, Warner, DC y Discovery',
  },
  {
    id: 'paramount_plus',
    name: 'Paramount+',
    shortName: 'Paramount+',
    officialUrl: 'https://www.paramountplus.com/ar/',
    bgHex: '#0064FF',
    textHex: '#FFFFFF',
    accentHex: '#002776',
    badgeText: 'P+',
    countryNote: 'Cine Paramount, Nickelodeon y Showtime',
  },
  {
    id: 'apple_tv_plus',
    name: 'Apple TV+',
    shortName: 'Apple TV+',
    officialUrl: 'https://tv.apple.com/ar',
    bgHex: '#1D1D1F',
    textHex: '#FFFFFF',
    accentHex: '#3A3A3C',
    badgeText: 'TV+',
    countryNote: 'Originals Apple TV+ y tienda AR',
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    shortName: 'Crunchyroll',
    officialUrl: 'https://www.crunchyroll.com/es',
    bgHex: '#F47521',
    textHex: '#FFFFFF',
    accentHex: '#C2510B',
    badgeText: 'CR',
    countryNote: 'Anime en simultáneo y catálogo clásico',
  },
  {
    id: 'mercado_play',
    name: 'Mercado Play',
    shortName: 'Mercado Play',
    officialUrl: 'https://play.mercadolibre.com.ar/',
    bgHex: '#FFE600',
    textHex: '#111827',
    accentHex: '#2D3277',
    badgeText: 'MP',
    countryNote: 'Gratis con anuncios en Argentina',
  },
  {
    id: 'mubi',
    name: 'MUBI',
    shortName: 'MUBI',
    officialUrl: 'https://mubi.com/es/ar',
    bgHex: '#001489',
    textHex: '#FFFFFF',
    accentHex: '#1E293B',
    badgeText: 'M',
    countryNote: 'Cine de autor y festivales',
  },
];

export const PLATFORM_MAP: Record<PlatformKey, PlatformBrandMeta> = ARGENTINA_PLATFORMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {
    claro_video: {
      id: 'claro_video',
      name: 'Claro video',
      shortName: 'Claro video',
      officialUrl: 'https://www.clarovideo.com/argentina',
      bgHex: '#DA291C',
      textHex: '#FFFFFF',
      accentHex: '#991B1B',
      badgeText: 'CV',
      countryNote: 'Argentina',
    },
    pluto_tv: {
      id: 'pluto_tv',
      name: 'Pluto TV',
      shortName: 'Pluto TV',
      officialUrl: 'https://pluto.tv/',
      bgHex: '#111827',
      textHex: '#FACC15',
      accentHex: '#1F2937',
      badgeText: 'PTV',
      countryNote: 'Gratis con anuncios',
    },
  } as Record<PlatformKey, PlatformBrandMeta>
);

export const MOVIE_SUBCATEGORIES = [
  'Todas',
  'Acción',
  'Aventura',
  'Comedia',
  'Romance',
  'Terror',
  'Suspenso',
  'Ciencia ficción',
  'Fantasía',
  'Drama',
  'Policiales',
  'Animación',
  'Familia',
  'Clásicos del cine',
] as const;

export const SERIES_SUBCATEGORIES = [
  'Todas',
  'Series nuevas',
  'Series populares',
  'Series finalizadas',
  'Series en emisión',
  'Series cortas',
  'Miniseries',
  'Drama',
  'Comedia',
  'Policiales',
  'Suspenso',
  'Ciencia ficción',
] as const;

export const ANIMATION_SUBCATEGORIES = [
  'Todos',
  'Dibujos animados infantiles',
  'Películas animadas',
  'Series animadas',
  'Contenido familiar',
  'Clásicos animados',
] as const;

export const ANIME_SUBCATEGORIES = [
  'Todos',
  'Anime de estreno',
  'Series anime',
  'Películas anime',
  'Acción',
  'Aventura',
  'Fantasía',
  'Comedia',
] as const;

export const DOCUMENTARY_SUBCATEGORIES = [
  'Todos',
  'Documentales',
  'Naturaleza',
  'Deportes',
  'Programas de entretenimiento',
  'Para toda la familia',
] as const;

export const ALL_GENRE_OPTIONS = [
  'Acción',
  'Aventura',
  'Comedia',
  'Romance',
  'Terror',
  'Suspenso',
  'Ciencia ficción',
  'Fantasía',
  'Drama',
  'Policiales',
  'Animación',
  'Anime',
  'Familia',
  'Documental',
  'Deportes',
  'Historia',
] as const;

export const ACCESS_TYPE_LABELS: Record<AccessType, { label: string; short: string }> = {
  subscription: { label: 'Incluido en suscripción', short: 'Suscripción' },
  rent: { label: 'Disponible para alquilar', short: 'Alquiler' },
  buy: { label: 'Disponible para comprar', short: 'Compra' },
  free: { label: 'Gratis', short: 'Gratis' },
  ads: { label: 'Gratis con anuncios', short: 'Con anuncios' },
};

const WEEKLY_CACHE_KEY = 'nexohogar_entertainment_weekly_v2';
const PREFS_CACHE_KEY = 'nexohogar_entertainment_prefs_v2';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function loadPreferences(): EntertainmentPreferences {
  try {
    const raw = localStorage.getItem(PREFS_CACHE_KEY);
    if (!raw) return { favoriteGenres: [], favoritePlatforms: [] };
    const parsed = JSON.parse(raw) as Partial<EntertainmentPreferences>;
    return {
      favoriteGenres: Array.isArray(parsed.favoriteGenres)
        ? parsed.favoriteGenres.filter((x): x is string => typeof x === 'string')
        : [],
      favoritePlatforms: Array.isArray(parsed.favoritePlatforms)
        ? parsed.favoritePlatforms.filter((x): x is PlatformKey => typeof x === 'string')
        : [],
    };
  } catch {
    return { favoriteGenres: [], favoritePlatforms: [] };
  }
}

export function savePreferences(prefs: EntertainmentPreferences): void {
  try {
    localStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadCachedWeeklyCatalog(): WeeklyCatalogState | null {
  try {
    const raw = localStorage.getItem(WEEKLY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeeklyCatalogState;
    if (!parsed || !Array.isArray(parsed.items) || typeof parsed.updatedAtMs !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isWeeklyCacheStale(cache: WeeklyCatalogState | null): boolean {
  if (!cache || cache.items.length === 0) return true;
  return Date.now() - cache.updatedAtMs >= SEVEN_DAYS_MS;
}

function mergePreviousWithFresh(
  previousItems: EntertainmentSummary[],
  freshItems: EntertainmentSummary[]
): EntertainmentSummary[] {
  const byUid = new Map<string, EntertainmentSummary>();
  for (const item of freshItems) {
    byUid.set(item.uid, item);
  }
  // Retain relevant previous catalog titles without duplicates (cap total pool cleanly at 220)
  for (const old of previousItems) {
    if (byUid.size >= 220) break;
    if (!byUid.has(old.uid)) {
      byUid.set(old.uid, {
        ...old,
        categories: old.categories.filter((c) => c !== 'weekly_releases' && c !== 'trending'),
      });
    }
  }
  return Array.from(byUid.values());
}

export async function fetchEntertainmentStatus(): Promise<{
  tmdbConfigured: boolean;
  sources: string[];
}> {
  const res = await fetch('/api/entertainment/status');
  if (!res.ok) return { tmdbConfigured: false, sources: [] };
  const data = (await res.json()) as { tmdbConfigured?: boolean };
  return {
    tmdbConfigured: Boolean(data.tmdbConfigured),
    sources: [],
  };
}

export async function fetchWeeklyBillboard(force = false): Promise<WeeklyCatalogState> {
  const cached = loadCachedWeeklyCatalog();
  if (!force && cached && !isWeeklyCacheStale(cached)) {
    return cached;
  }

  const res = await fetch(`/api/entertainment/weekly${force ? '?force=1' : ''}`);
  if (!res.ok) {
    if (cached) return cached;
    throw new Error('No se pudo actualizar la cartelera semanal en este momento.');
  }

  const data = (await res.json()) as WeeklyCatalogState;
  const freshItems = Array.isArray(data.items) ? data.items : [];
  const mergedItems = cached ? mergePreviousWithFresh(cached.items, freshItems) : freshItems;

  const nextState: WeeklyCatalogState = {
    updatedAt: data.updatedAt || new Date().toISOString(),
    updatedAtMs: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
    tmdbConfigured: Boolean(data.tmdbConfigured),
    region: data.region || 'AR',
    sources: Array.isArray(data.sources) ? data.sources : [],
    items: mergedItems,
  };

  try {
    localStorage.setItem(WEEKLY_CACHE_KEY, JSON.stringify(nextState));
  } catch {
    // Fallback: store unmerged fresh items if previous + fresh exceeds quota
    try {
      localStorage.setItem(
        WEEKLY_CACHE_KEY,
        JSON.stringify({ ...nextState, items: freshItems.slice(0, 120) })
      );
    } catch {
      // Ignore
    }
  }

  return nextState;
}

export async function fetchPlatformCatalog(platform: PlatformKey): Promise<{
  platform: PlatformKey;
  platformName: string;
  officialUrl: string;
  tmdbConfigured: boolean;
  items: EntertainmentSummary[];
  note?: string;
}> {
  const res = await fetch(`/api/entertainment/platform?platform=${encodeURIComponent(platform)}`);
  if (!res.ok) {
    throw new Error('No se pudo consultar el catálogo de la plataforma.');
  }
  return (await res.json()) as {
    platform: PlatformKey;
    platformName: string;
    officialUrl: string;
    tmdbConfigured: boolean;
    items: EntertainmentSummary[];
    note?: string;
  };
}

export async function searchEntertainmentCatalog(params: {
  q: string;
  kind?: string;
  platform?: string;
  year?: string;
}): Promise<{ items: EntertainmentSummary[]; tmdbConfigured: boolean }> {
  const qs = new URLSearchParams();
  qs.set('q', params.q);
  if (params.kind && params.kind !== 'all') qs.set('kind', params.kind);
  if (params.platform && params.platform !== 'all') qs.set('platform', params.platform);
  if (params.year) qs.set('year', params.year);
  const res = await fetch(`/api/entertainment/search?${qs.toString()}`);
  if (!res.ok) {
    throw new Error('No se pudo completar la búsqueda en las fuentes externas.');
  }
  return (await res.json()) as { items: EntertainmentSummary[]; tmdbConfigured: boolean };
}

export async function fetchEntertainmentDetail(uid: string): Promise<EntertainmentDetail> {
  const res = await fetch(`/api/entertainment/detail?uid=${encodeURIComponent(uid)}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'No se pudo cargar la ficha completa del título.');
  }
  const data = (await res.json()) as { item: EntertainmentDetail };
  return data.item;
}

export async function searchOpenLibraryBooks(query: string): Promise<OpenLibraryBookResult[]> {
  const res = await fetch(`/api/entertainment/books?q=${encodeURIComponent(query)}`);
  if (!res.ok) {
    throw new Error('No se pudo consultar Open Library.');
  }
  const data = (await res.json()) as { books?: OpenLibraryBookResult[] };
  return Array.isArray(data.books) ? data.books : [];
}

export interface SearchFilterState {
  query: string;
  kind: 'all' | 'movie' | 'series' | 'animation' | 'anime' | 'documentary';
  genre: string;
  year: string;
  platform: 'all' | PlatformKey;
  language: string;
  ageRating: 'all' | 'family' | 'teen' | 'adult';
  duration: 'all' | 'short' | 'medium' | 'long';
  sortBy: 'relevance' | 'popular' | 'rating' | 'newest';
  onlyNew: boolean;
}

export const DEFAULT_FILTERS: SearchFilterState = {
  query: '',
  kind: 'all',
  genre: 'all',
  year: '',
  platform: 'all',
  language: 'all',
  ageRating: 'all',
  duration: 'all',
  sortBy: 'popular',
  onlyNew: false,
};

function matchesAgeFilter(ageRating: string | undefined, genres: string[], filter: SearchFilterState['ageRating']): boolean {
  if (filter === 'all') return true;
  const r = (ageRating || '').toUpperCase();
  if (filter === 'family') {
    if (r.includes('18') || r === 'R' || r === 'NC-17' || r === 'TV-MA') return false;
    return (
      r.includes('ATP') ||
      r === 'G' ||
      r === 'PG' ||
      r === 'TV-G' ||
      r === 'TV-Y' ||
      r === 'TV-Y7' ||
      genres.includes('Familia') ||
      genres.includes('Infantil') ||
      genres.includes('Animación')
    );
  }
  if (filter === 'teen') {
    return r.includes('13') || r.includes('12') || r === 'PG-13' || r === 'TV-14' || r.includes('16');
  }
  if (filter === 'adult') {
    return r.includes('18') || r.includes('16') || r === 'R' || r === 'TV-MA';
  }
  return true;
}

export function applyCatalogFilters(items: EntertainmentSummary[], filters: SearchFilterState): EntertainmentSummary[] {
  const currentYear = new Date().getFullYear();
  const qLower = filters.query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (qLower) {
      const hay = `${item.title} ${item.originalTitle || ''} ${item.genres.join(' ')} ${item.overview || ''}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    if (filters.kind !== 'all') {
      if (filters.kind === 'movie' && item.kind !== 'movie') return false;
      if (filters.kind === 'series' && item.kind !== 'series') return false;
      if (filters.kind === 'animation' && item.kind !== 'animation') return false;
      if (filters.kind === 'anime' && item.kind !== 'anime') return false;
      if (filters.kind === 'documentary' && item.kind !== 'documentary') return false;
    }
    if (filters.genre !== 'all') {
      if (!item.genres.some((g) => g.toLowerCase() === filters.genre.toLowerCase())) return false;
    }
    if (filters.year && /^\d{4}$/.test(filters.year.trim())) {
      if (String(item.year || '') !== filters.year.trim()) return false;
    }
    if (filters.platform !== 'all') {
      if (!item.platforms.some((p) => p.id === filters.platform)) return false;
    }
    if (filters.language !== 'all') {
      const lang = (item.language || '').toLowerCase();
      if (filters.language === 'es' && !lang.startsWith('es') && lang !== 'spanish') return false;
      if (filters.language === 'en' && !lang.startsWith('en') && lang !== 'english') return false;
      if (filters.language === 'ja' && !lang.startsWith('ja') && lang !== 'japanese') return false;
      if (filters.language === 'ko' && !lang.startsWith('ko') && lang !== 'korean') return false;
    }
    if (!matchesAgeFilter(item.ageRating, item.genres, filters.ageRating)) return false;

    if (filters.duration !== 'all' && item.runtimeMinutes) {
      if (filters.duration === 'short' && item.runtimeMinutes > 90) return false;
      if (filters.duration === 'medium' && (item.runtimeMinutes < 90 || item.runtimeMinutes > 130)) return false;
      if (filters.duration === 'long' && item.runtimeMinutes <= 130) return false;
    }
    if (filters.onlyNew) {
      const isRecentYear = item.year && item.year >= currentYear - 1;
      const hasNewCat = item.categories.some((c) =>
        ['weekly_releases', 'new_movies', 'new_series', 'new_seasons', 'upcoming'].includes(c)
      );
      if (!isRecentYear && !hasNewCat) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (filters.sortBy === 'rating') {
    sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (filters.sortBy === 'newest') {
    sorted.sort((a, b) => {
      const da = a.releaseDate || `${a.year || 0}-01-01`;
      const db = b.releaseDate || `${b.year || 0}-01-01`;
      return db.localeCompare(da);
    });
  } else if (filters.sortBy === 'popular') {
    sorted.sort((a, b) => (b.popularity || b.rating || 0) - (a.popularity || a.rating || 0));
  }

  return sorted;
}

export interface PersonalizedFeed {
  byPreferences: EntertainmentSummary[];
  likeFavorites: EntertainmentSummary[];
  similarSeries: EntertainmentSummary[];
  hiddenGems: EntertainmentSummary[];
  topWeekly: EntertainmentSummary[];
  familyNight: EntertainmentSummary[];
  watchToday: EntertainmentSummary[];
  favoriteAnchorTitle?: string;
}

export function buildPersonalizedFeed(
  catalog: EntertainmentSummary[],
  prefs: EntertainmentPreferences,
  savedList: FamilyLibraryItem[]
): PersonalizedFeed {
  const savedUids = new Set(
    savedList
      .filter((i) => i.externalSource && i.externalId)
      .map((i) =>
        i.externalSource === 'tmdb'
          ? `tmdb:${i.mediaSubtype === 'series' ? 'tv' : 'movie'}:${i.externalId}`
          : `${i.externalSource}:${i.externalId}`
      )
  );
  const completedOrFav = savedList.filter((i) => i.mediaType === 'movie' && (i.isFavorite || i.status === 'completed'));

  // Extract genres from saved favorites & completed titles + explicit user prefs
  const likedGenres = new Set<string>(prefs.favoriteGenres);
  for (const item of completedOrFav) {
    if (item.genresSummary) {
      item.genresSummary
        .split(/[·,]/)
        .map((g) => g.trim())
        .filter(Boolean)
        .forEach((g) => likedGenres.add(g));
    }
  }
  const likedPlatforms = new Set<PlatformKey>(prefs.favoritePlatforms);

  const unseen = catalog.filter((item) => !savedUids.has(item.uid));

  const scoreItem = (item: EntertainmentSummary): number => {
    let score = (item.rating || 6) * 2;
    for (const g of item.genres) {
      if (likedGenres.has(g)) score += 6;
    }
    for (const p of item.platforms) {
      if (likedPlatforms.has(p.id)) score += 7;
    }
    if (item.categories.includes('recommended')) score += 2;
    return score;
  };

  const byPreferences = [...unseen]
    .filter((i) => likedGenres.size === 0 && likedPlatforms.size === 0 ? true : i.genres.some((g) => likedGenres.has(g)) || i.platforms.some((p) => likedPlatforms.has(p.id)))
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, 14);

  const anchor = completedOrFav[0];
  const anchorGenres = anchor?.genresSummary
    ? anchor.genresSummary.split(/[·,]/).map((s) => s.trim().toLowerCase())
    : [];
  const likeFavorites = unseen
    .filter((i) =>
      anchorGenres.length > 0
        ? i.genres.some((g) => anchorGenres.includes(g.toLowerCase()))
        : (i.rating || 0) >= 7.2
    )
    .slice(0, 12);

  const similarSeries = unseen
    .filter((i) => i.kind === 'series' || i.kind === 'anime')
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, 12);

  // Hidden gems: high verified rating >= 7.2 with moderate popularity / vote count
  const hiddenGems = unseen
    .filter((i) => (i.rating || 0) >= 7.2 && (i.voteCount === undefined || i.voteCount < 1500))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 12);

  const topWeekly = [...catalog]
    .filter((i) => i.categories.includes('trending') || i.categories.includes('popular_movies') || i.categories.includes('popular_series'))
    .sort((a, b) => (b.popularity || b.rating || 0) - (a.popularity || a.rating || 0))
    .slice(0, 14);

  const familyNight = unseen
    .filter(
      (i) =>
        i.genres.includes('Familia') ||
        i.genres.includes('Animación') ||
        i.genres.includes('Infantil') ||
        i.kind === 'animation'
    )
    .slice(0, 12);

  const watchToday = [...unseen]
    .filter((i) => i.posterUrl && i.overview)
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, 8);

  return {
    byPreferences,
    likeFavorites,
    similarSeries,
    hiddenGems,
    topWeekly,
    familyNight,
    watchToday,
    favoriteAnchorTitle: anchor?.title,
  };
}

export function kindLabelEs(kind: EntertainmentSummary['kind']): string {
  switch (kind) {
    case 'movie':
      return 'Película';
    case 'series':
      return 'Serie';
    case 'animation':
      return 'Animación';
    case 'anime':
      return 'Anime';
    case 'documentary':
      return 'Documental';
  }
}

export function formatRelativeUpdateEs(isoOrMs: string | number): string {
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ts)) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}
