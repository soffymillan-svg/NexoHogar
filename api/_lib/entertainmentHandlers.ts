export interface EntertainmentHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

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

const REQUEST_TIMEOUT_MS = 14_000;
const USER_AGENT = 'NexoHogarEntertainmentHub/2.0 (+https://nexohogar.app)';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const PLATFORM_REGISTRY: Record<
  PlatformKey,
  { name: string; tmdbIds: number[]; officialUrl: string; shortName: string }
> = {
  netflix: {
    name: 'Netflix',
    tmdbIds: [8],
    officialUrl: 'https://www.netflix.com/ar/',
    shortName: 'Netflix',
  },
  prime_video: {
    name: 'Amazon Prime Video',
    tmdbIds: [119, 9],
    officialUrl: 'https://www.primevideo.com/',
    shortName: 'Prime Video',
  },
  disney_plus: {
    name: 'Disney+',
    tmdbIds: [337],
    officialUrl: 'https://www.disneyplus.com/es-ar',
    shortName: 'Disney+',
  },
  max: {
    name: 'Max',
    tmdbIds: [1899, 384],
    officialUrl: 'https://www.max.com/ar/es',
    shortName: 'Max',
  },
  paramount_plus: {
    name: 'Paramount+',
    tmdbIds: [531],
    officialUrl: 'https://www.paramountplus.com/ar/',
    shortName: 'Paramount+',
  },
  apple_tv_plus: {
    name: 'Apple TV+',
    tmdbIds: [350, 2],
    officialUrl: 'https://tv.apple.com/ar',
    shortName: 'Apple TV+',
  },
  crunchyroll: {
    name: 'Crunchyroll',
    tmdbIds: [283],
    officialUrl: 'https://www.crunchyroll.com/es',
    shortName: 'Crunchyroll',
  },
  mercado_play: {
    name: 'Mercado Play',
    tmdbIds: [2141],
    officialUrl: 'https://play.mercadolibre.com.ar/',
    shortName: 'Mercado Play',
  },
  mubi: {
    name: 'MUBI',
    tmdbIds: [11],
    officialUrl: 'https://mubi.com/es/ar',
    shortName: 'MUBI',
  },
  claro_video: {
    name: 'Claro video',
    tmdbIds: [167],
    officialUrl: 'https://www.clarovideo.com/argentina',
    shortName: 'Claro video',
  },
  pluto_tv: {
    name: 'Pluto TV',
    tmdbIds: [300],
    officialUrl: 'https://pluto.tv/',
    shortName: 'Pluto TV',
  },
};

const TMDB_ID_TO_PLATFORM = new Map<number, PlatformKey>();
for (const [key, info] of Object.entries(PLATFORM_REGISTRY) as [PlatformKey, (typeof PLATFORM_REGISTRY)[PlatformKey]][]) {
  for (const id of info.tmdbIds) {
    TMDB_ID_TO_PLATFORM.set(id, key);
  }
}

const TMDB_GENRE_ES: Record<number, string> = {
  28: 'Acción',
  12: 'Aventura',
  16: 'Animación',
  35: 'Comedia',
  80: 'Policiales',
  99: 'Documental',
  18: 'Drama',
  10751: 'Familia',
  14: 'Fantasía',
  36: 'Historia',
  27: 'Terror',
  10402: 'Música',
  9648: 'Suspenso',
  10749: 'Romance',
  878: 'Ciencia ficción',
  10770: 'Película de TV',
  53: 'Suspenso',
  10752: 'Bélica',
  37: 'Western',
  10759: 'Acción',
  10762: 'Infantil',
  10763: 'Noticias',
  10764: 'Entretenimiento',
  10765: 'Ciencia ficción',
  10766: 'Telenovela',
  10767: 'Entretenimiento',
  10768: 'Política',
};

const GENRE_TRANSLATION_MAP: Record<string, string> = {
  action: 'Acción',
  'action & adventure': 'Acción',
  adventure: 'Aventura',
  animation: 'Animación',
  comedy: 'Comedia',
  crime: 'Policiales',
  documentary: 'Documental',
  drama: 'Drama',
  family: 'Familia',
  fantasy: 'Fantasía',
  history: 'Historia',
  horror: 'Terror',
  music: 'Música',
  mystery: 'Suspenso',
  romance: 'Romance',
  'science fiction': 'Ciencia ficción',
  'sci-fi': 'Ciencia ficción',
  'sci-fi & fantasy': 'Ciencia ficción',
  thriller: 'Suspenso',
  war: 'Bélica',
  western: 'Western',
  sports: 'Deportes',
  supernatural: 'Fantasía',
  suspense: 'Suspenso',
  kids: 'Infantil',
  children: 'Infantil',
  'kids & family': 'Familia',
  nature: 'Naturaleza',
  reality: 'Entretenimiento',
  'talk-show': 'Entretenimiento',
  'game-show': 'Entretenimiento',
  slice_of_life: 'Drama',
  'slice of life': 'Drama',
  'award winning': 'Clásicos',
  classic: 'Clásicos',
  espionage: 'Suspenso',
  legal: 'Drama',
  medical: 'Drama',
  superhero: 'Acción',
  anime: 'Anime',
};

function normalizeGenre(raw: string): string {
  const clean = raw.trim();
  const key = clean.toLowerCase();
  if (GENRE_TRANSLATION_MAP[key]) return GENRE_TRANSLATION_MAP[key];
  if (key.includes('terror') || key.includes('horror')) return 'Terror';
  if (key.includes('comed')) return 'Comedia';
  if (key.includes('animac') || key.includes('animat')) return 'Animación';
  if (key.includes('document')) return 'Documental';
  if (key.includes('famil') || key.includes('infantil')) return 'Familia';
  if (key.includes('fantas')) return 'Fantasía';
  if (key.includes('ficc') || key.includes('sci')) return 'Ciencia ficción';
  if (key.includes('suspens') || key.includes('thriller') || key.includes('mister')) return 'Suspenso';
  if (key.includes('polici') || key.includes('crim')) return 'Policiales';
  if (key.includes('romanc')) return 'Romance';
  if (key.includes('avent')) return 'Aventura';
  if (key.includes('acci') || key.includes('action')) return 'Acción';
  if (key.includes('deport') || key.includes('sport')) return 'Deportes';
  if (key.includes('natur')) return 'Naturaleza';
  if (key.includes('drama')) return 'Drama';
  return clean;
}

function stripHtml(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseYear(dateStr: unknown): number | undefined {
  if (typeof dateStr !== 'string') return undefined;
  const m = dateStr.match(/\b(19\d{2}|20\d{2})\b/);
  return m ? Number(m[1]) : undefined;
}

function getTmdbAuth(): { mode: 'bearer' | 'key'; value: string } | null {
  const raw = (process.env.TMDB_API_KEY || process.env.TMDB_READ_TOKEN || '').trim();
  if (!raw) return null;
  if (raw.startsWith('eyJ') || raw.length > 60) {
    return { mode: 'bearer', value: raw };
  }
  return { mode: 'key', value: raw };
}

async function fetchJson(
  url: string,
  headers?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(headers ?? {}),
      },
    });
    const text = await res.text();
    let data: unknown = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = {};
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTmdb(pathWithQuery: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const auth = getTmdbAuth();
  if (!auth) return { ok: false, status: 401, data: {} };
  const sep = pathWithQuery.includes('?') ? '&' : '?';
  const url =
    auth.mode === 'key'
      ? `https://api.themoviedb.org/3${pathWithQuery}${sep}api_key=${encodeURIComponent(auth.value)}`
      : `https://api.themoviedb.org/3${pathWithQuery}`;
  const headers = auth.mode === 'bearer' ? { Authorization: `Bearer ${auth.value}` } : undefined;
  const res = await fetchJson(url, headers);
  return {
    ok: res.ok,
    status: res.status,
    data: (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>,
  };
}

function mapPlatformNameToKey(name: string): PlatformKey | null {
  const n = name.toLowerCase();
  if (n.includes('netflix')) return 'netflix';
  if (n.includes('amazon') || n.includes('prime video')) return 'prime_video';
  if (n.includes('disney')) return 'disney_plus';
  if (n === 'max' || n.includes('hbo max') || n.includes('max ')) return 'max';
  if (n.includes('paramount')) return 'paramount_plus';
  if (n.includes('apple')) return 'apple_tv_plus';
  if (n.includes('crunchyroll')) return 'crunchyroll';
  if (n.includes('mercado play')) return 'mercado_play';
  if (n.includes('mubi')) return 'mubi';
  if (n.includes('claro')) return 'claro_video';
  if (n.includes('pluto')) return 'pluto_tv';
  return null;
}

function inferKindFromTmdb(
  mediaType: 'movie' | 'tv',
  genreIds: number[],
  originLang?: string
): EntertainmentSummary['kind'] {
  if (genreIds.includes(99)) return 'documentary';
  if (genreIds.includes(16)) {
    if (originLang === 'ja') return 'anime';
    return 'animation';
  }
  return mediaType === 'movie' ? 'movie' : 'series';
}

function mapTmdbListItem(
  raw: Record<string, unknown>,
  forcedMediaType?: 'movie' | 'tv',
  forcedCategory?: string,
  forcedPlatform?: PlatformKey
): EntertainmentSummary | null {
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const mediaType: 'movie' | 'tv' =
    forcedMediaType ?? (raw.media_type === 'tv' || (!raw.title && typeof raw.name === 'string') ? 'tv' : 'movie');
  const title = typeof raw.title === 'string' && raw.title.trim()
    ? raw.title.trim()
    : typeof raw.name === 'string' && raw.name.trim()
    ? raw.name.trim()
    : '';
  if (!title) return null;

  const originalTitle =
    typeof raw.original_title === 'string'
      ? raw.original_title
      : typeof raw.original_name === 'string'
      ? raw.original_name
      : undefined;
  const releaseDate =
    typeof raw.release_date === 'string'
      ? raw.release_date
      : typeof raw.first_air_date === 'string'
      ? raw.first_air_date
      : undefined;
  const genreIds = Array.isArray(raw.genre_ids)
    ? raw.genre_ids.map((g) => Number(g)).filter((g) => Number.isFinite(g))
    : [];
  const genres = Array.from(
    new Set(
      genreIds
        .map((gid) => TMDB_GENRE_ES[gid])
        .filter((g): g is string => Boolean(g))
    )
  );
  const lang = typeof raw.original_language === 'string' ? raw.original_language : undefined;
  const kind = inferKindFromTmdb(mediaType, genreIds, lang);
  if (kind === 'anime' && !genres.includes('Anime')) {
    genres.push('Anime');
  }

  const posterPath = typeof raw.poster_path === 'string' ? raw.poster_path : '';
  const backdropPath = typeof raw.backdrop_path === 'string' ? raw.backdrop_path : '';
  const platforms: PlatformAvailability[] = [];
  if (forcedPlatform) {
    const p = PLATFORM_REGISTRY[forcedPlatform];
    platforms.push({
      id: forcedPlatform,
      name: p.name,
      accessTypes: ['subscription'],
      url: p.officialUrl,
      verifiedInAR: true,
    });
  }

  return {
    uid: `tmdb:${mediaType}:${id}`,
    source: 'tmdb',
    externalId: String(id),
    kind,
    rawMediaType: mediaType,
    title,
    originalTitle: originalTitle !== title ? originalTitle : undefined,
    year: parseYear(releaseDate),
    releaseDate,
    posterUrl: posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : undefined,
    backdropUrl: backdropPath ? `https://image.tmdb.org/t/p/w1280${backdropPath}` : undefined,
    overview: typeof raw.overview === 'string' && raw.overview.trim() ? raw.overview.trim() : undefined,
    genres,
    rating:
      typeof raw.vote_average === 'number' && raw.vote_average > 0
        ? Math.round(raw.vote_average * 10) / 10
        : undefined,
    voteCount: typeof raw.vote_count === 'number' ? raw.vote_count : undefined,
    popularity: typeof raw.popularity === 'number' ? raw.popularity : undefined,
    language: lang,
    country: Array.isArray(raw.origin_country) && typeof raw.origin_country[0] === 'string'
      ? raw.origin_country[0]
      : undefined,
    platforms,
    platformVerificationStatus: forcedPlatform ? 'verified_ar' : 'unverified',
    platformVerificationNote: forcedPlatform
      ? 'Catálogo disponible en Argentina según TMDB / JustWatch'
      : 'Abrí la ficha para consultar plataformas disponibles en Argentina',
    categories: forcedCategory ? [forcedCategory] : [],
  };
}

function mapTvMazeShow(raw: Record<string, unknown>, extraCategories: string[] = []): EntertainmentSummary | null {
  const id = Number(raw.id);
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!Number.isFinite(id) || !name) return null;

  const genresRaw = Array.isArray(raw.genres) ? raw.genres.filter((g): g is string => typeof g === 'string') : [];
  const genres = Array.from(new Set(genresRaw.map(normalizeGenre)));
  const rawType = typeof raw.type === 'string' ? raw.type : '';
  const isAnim = rawType === 'Animation' || genres.includes('Animación');
  const isDoc = rawType === 'Documentary' || genres.includes('Documental');
  const isSports = rawType === 'Sports' || genres.includes('Deportes');
  if (isSports && !genres.includes('Deportes')) genres.push('Deportes');

  const lang = typeof raw.language === 'string' ? raw.language : undefined;
  let kind: EntertainmentSummary['kind'] = 'series';
  if (isDoc) kind = 'documentary';
  else if (isAnim) kind = lang?.toLowerCase() === 'japanese' ? 'anime' : 'animation';

  const img = (raw.image && typeof raw.image === 'object' ? raw.image : {}) as Record<string, unknown>;
  const posterUrl =
    typeof img.original === 'string'
      ? img.original.replace(/^http:\/\//, 'https://')
      : typeof img.medium === 'string'
      ? img.medium.replace(/^http:\/\//, 'https://')
      : undefined;

  const ratingObj = (raw.rating && typeof raw.rating === 'object' ? raw.rating : {}) as Record<string, unknown>;
  const rating = typeof ratingObj.average === 'number' ? ratingObj.average : undefined;

  const webChannel = (raw.webChannel && typeof raw.webChannel === 'object' ? raw.webChannel : null) as
    | Record<string, unknown>
    | null;
  const network = (raw.network && typeof raw.network === 'object' ? raw.network : null) as
    | Record<string, unknown>
    | null;

  const channelName =
    typeof webChannel?.name === 'string'
      ? webChannel.name
      : typeof network?.name === 'string'
      ? network.name
      : undefined;
  const countryObj =
    (webChannel?.country && typeof webChannel.country === 'object'
      ? webChannel.country
      : network?.country && typeof network.country === 'object'
      ? network.country
      : null) as Record<string, unknown> | null;
  const country = typeof countryObj?.name === 'string' ? countryObj.name : undefined;

  const platforms: PlatformAvailability[] = [];
  if (typeof webChannel?.name === 'string') {
    const pKey = mapPlatformNameToKey(webChannel.name);
    if (pKey) {
      platforms.push({
        id: pKey,
        name: PLATFORM_REGISTRY[pKey].name,
        accessTypes: ['subscription'],
        url: PLATFORM_REGISTRY[pKey].officialUrl,
        verifiedInAR: false,
      });
    }
  }

  const statusStr = typeof raw.status === 'string' ? raw.status : '';
  const seriesStatus: EntertainmentSummary['seriesStatus'] =
    statusStr === 'Running'
      ? 'returning'
      : statusStr === 'Ended'
      ? 'ended'
      : statusStr === 'In Development' || statusStr === 'To Be Determined'
      ? 'upcoming'
      : 'other';

  const premiered = typeof raw.premiered === 'string' ? raw.premiered : undefined;
  const weight = typeof raw.weight === 'number' ? raw.weight : undefined;
  const overview = stripHtml(raw.summary);

  return {
    uid: `tvmaze:${id}`,
    source: 'tvmaze',
    externalId: String(id),
    kind,
    rawMediaType: 'tv',
    title: name,
    year: parseYear(premiered),
    releaseDate: premiered,
    posterUrl,
    backdropUrl: posterUrl,
    overview: overview || undefined,
    genres,
    rating,
    popularity: weight,
    language: lang,
    runtimeMinutes: typeof raw.averageRuntime === 'number' ? raw.averageRuntime : typeof raw.runtime === 'number' ? raw.runtime : undefined,
    seriesStatus,
    country,
    platforms,
    platformVerificationStatus: platforms.length > 0 ? 'source_reported' : 'unverified',
    platformVerificationNote:
      platforms.length > 0
        ? `Estreno/emisión original en ${channelName}. Disponibilidad exacta en Argentina no verificada sin TMDB.`
        : channelName
        ? `Cadena original: ${channelName}. Disponibilidad en Argentina no verificada.`
        : 'Disponibilidad en plataformas de Argentina no verificada.',
    categories: extraCategories,
  };
}

function mapJikanAnime(raw: Record<string, unknown>, extraCategories: string[] = []): EntertainmentSummary | null {
  const malId = Number(raw.mal_id);
  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : typeof raw.title_english === 'string'
      ? raw.title_english.trim()
      : '';
  if (!Number.isFinite(malId) || !title) return null;

  const images = (raw.images && typeof raw.images === 'object' ? raw.images : {}) as Record<string, unknown>;
  const jpg = (images.jpg && typeof images.jpg === 'object' ? images.jpg : {}) as Record<string, unknown>;
  const webp = (images.webp && typeof images.webp === 'object' ? images.webp : {}) as Record<string, unknown>;
  const posterUrl =
    (typeof webp.large_image_url === 'string' && webp.large_image_url) ||
    (typeof jpg.large_image_url === 'string' && jpg.large_image_url) ||
    (typeof jpg.image_url === 'string' ? jpg.image_url : undefined);

  const genresArr: string[] = ['Anime'];
  if (Array.isArray(raw.genres)) {
    for (const g of raw.genres) {
      if (g && typeof g === 'object' && typeof (g as { name?: unknown }).name === 'string') {
        genresArr.push(normalizeGenre((g as { name: string }).name));
      }
    }
  }
  if (Array.isArray(raw.themes)) {
    for (const t of raw.themes) {
      if (t && typeof t === 'object' && typeof (t as { name?: unknown }).name === 'string') {
        genresArr.push(normalizeGenre((t as { name: string }).name));
      }
    }
  }

  const aired = (raw.aired && typeof raw.aired === 'object' ? raw.aired : {}) as Record<string, unknown>;
  const airedFrom = typeof aired.from === 'string' ? aired.from.slice(0, 10) : undefined;
  const year = typeof raw.year === 'number' ? raw.year : parseYear(airedFrom);

  const trailer = (raw.trailer && typeof raw.trailer === 'object' ? raw.trailer : {}) as Record<string, unknown>;
  const youtubeKey = typeof trailer.youtube_id === 'string' && trailer.youtube_id ? trailer.youtube_id : undefined;
  const trailerUrl =
    typeof trailer.url === 'string' && trailer.url
      ? trailer.url
      : youtubeKey
      ? `https://www.youtube.com/watch?v=${youtubeKey}`
      : undefined;

  const platforms: PlatformAvailability[] = [];
  if (Array.isArray(raw.streaming)) {
    for (const st of raw.streaming) {
      if (st && typeof st === 'object' && typeof (st as { name?: unknown }).name === 'string') {
        const pKey = mapPlatformNameToKey((st as { name: string }).name);
        if (pKey && !platforms.some((p) => p.id === pKey)) {
          platforms.push({
            id: pKey,
            name: PLATFORM_REGISTRY[pKey].name,
            accessTypes: ['subscription'],
            url:
              typeof (st as { url?: unknown }).url === 'string' && (st as { url: string }).url.startsWith('https://')
                ? (st as { url: string }).url
                : PLATFORM_REGISTRY[pKey].officialUrl,
            verifiedInAR: false,
          });
        }
      }
    }
  }

  const rawType = typeof raw.type === 'string' ? raw.type : 'TV';
  const statusStr = typeof raw.status === 'string' ? raw.status : '';
  const seriesStatus: EntertainmentSummary['seriesStatus'] =
    statusStr.includes('Currently Airing')
      ? 'returning'
      : statusStr.includes('Finished')
      ? 'ended'
      : statusStr.includes('Not yet')
      ? 'upcoming'
      : 'other';

  const durationStr = typeof raw.duration === 'string' ? raw.duration : '';
  const durMatch = durationStr.match(/(\d+)\s*min/);
  const runtimeMinutes = durMatch ? Number(durMatch[1]) : undefined;

  return {
    uid: `jikan:${malId}`,
    source: 'jikan',
    externalId: String(malId),
    kind: 'anime',
    rawMediaType: rawType === 'Movie' ? 'movie' : 'tv',
    title,
    originalTitle: typeof raw.title_japanese === 'string' ? raw.title_japanese : undefined,
    year,
    releaseDate: airedFrom,
    posterUrl,
    backdropUrl: posterUrl,
    overview: typeof raw.synopsis === 'string' ? raw.synopsis.replace(/\[Written by MAL Rewrite\]/gi, '').trim() : undefined,
    genres: Array.from(new Set(genresArr)),
    rating: typeof raw.score === 'number' ? raw.score : undefined,
    voteCount: typeof raw.scored_by === 'number' ? raw.scored_by : undefined,
    popularity: typeof raw.members === 'number' ? Math.round(raw.members / 1000) : undefined,
    language: 'ja',
    ageRating: typeof raw.rating === 'string' ? raw.rating.split(' - ')[0] : undefined,
    runtimeMinutes,
    episodesCount: typeof raw.episodes === 'number' ? raw.episodes : undefined,
    seriesStatus,
    country: 'Japón',
    platforms,
    platformVerificationStatus: platforms.length > 0 ? 'source_reported' : 'unverified',
    platformVerificationNote:
      platforms.length > 0
        ? 'Plataformas informadas por MyAnimeList (verificá disponibilidad en tu cuenta AR).'
        : 'Abrí la ficha completa o buscá en Crunchyroll / Netflix.',
    categories: extraCategories,
    trailerUrl,
    youtubeKey,
  };
}

async function fetchAniList(query: string, variables: Record<string, unknown> = {}): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Record<string, unknown> };
    return json.data || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mapAniListMedia(raw: Record<string, unknown>, extraCategories: string[] = []): EntertainmentSummary | null {
  const id = Number(raw.id);
  const titleObj = (raw.title && typeof raw.title === 'object' ? raw.title : {}) as Record<string, unknown>;
  const title =
    (typeof titleObj.english === 'string' && titleObj.english.trim()) ||
    (typeof titleObj.romaji === 'string' && titleObj.romaji.trim()) ||
    '';
  if (!Number.isFinite(id) || !title) return null;

  const cover = (raw.coverImage && typeof raw.coverImage === 'object' ? raw.coverImage : {}) as Record<string, unknown>;
  const posterUrl =
    (typeof cover.extraLarge === 'string' && cover.extraLarge) ||
    (typeof cover.large === 'string' ? cover.large : undefined);
  const backdropUrl =
    typeof raw.bannerImage === 'string' && raw.bannerImage ? raw.bannerImage : posterUrl;

  const genresArr: string[] = ['Anime'];
  if (Array.isArray(raw.genres)) {
    for (const g of raw.genres) {
      if (typeof g === 'string' && g.trim()) genresArr.push(normalizeGenre(g));
    }
  }

  const sd = (raw.startDate && typeof raw.startDate === 'object' ? raw.startDate : {}) as Record<string, unknown>;
  const year = typeof raw.seasonYear === 'number' ? raw.seasonYear : typeof sd.year === 'number' ? sd.year : undefined;
  const releaseDate =
    typeof sd.year === 'number' && typeof sd.month === 'number' && typeof sd.day === 'number'
      ? `${sd.year}-${String(sd.month).padStart(2, '0')}-${String(sd.day).padStart(2, '0')}`
      : undefined;

  const trailer = (raw.trailer && typeof raw.trailer === 'object' ? raw.trailer : null) as Record<string, unknown> | null;
  const youtubeKey =
    trailer && trailer.site === 'youtube' && typeof trailer.id === 'string' ? trailer.id : undefined;
  const trailerUrl = youtubeKey ? `https://www.youtube.com/watch?v=${youtubeKey}` : undefined;

  const platforms: PlatformAvailability[] = [];
  if (Array.isArray(raw.externalLinks)) {
    for (const link of raw.externalLinks as Record<string, unknown>[]) {
      const site = typeof link.site === 'string' ? link.site : '';
      const url = typeof link.url === 'string' ? link.url : '';
      const pKey = mapPlatformNameToKey(site);
      if (pKey && !platforms.some((p) => p.id === pKey)) {
        platforms.push({
          id: pKey,
          name: PLATFORM_REGISTRY[pKey].name,
          accessTypes: ['subscription'],
          url: url.startsWith('https://') ? url : PLATFORM_REGISTRY[pKey].officialUrl,
          verifiedInAR: false,
        });
      }
    }
  }

  const statusStr = typeof raw.status === 'string' ? raw.status : '';
  const seriesStatus: EntertainmentSummary['seriesStatus'] =
    statusStr === 'RELEASING'
      ? 'returning'
      : statusStr === 'FINISHED'
      ? 'ended'
      : statusStr === 'NOT_YET_RELEASED'
      ? 'upcoming'
      : 'other';

  const formatStr = typeof raw.format === 'string' ? raw.format : 'TV';
  const avgScore = typeof raw.averageScore === 'number' && raw.averageScore > 0 ? Math.round((raw.averageScore / 10) * 10) / 10 : undefined;

  return {
    uid: `anilist:${id}`,
    source: 'anilist',
    externalId: String(id),
    kind: 'anime',
    rawMediaType: formatStr === 'MOVIE' ? 'movie' : 'tv',
    title,
    originalTitle: typeof titleObj.native === 'string' ? titleObj.native : undefined,
    year,
    releaseDate,
    posterUrl,
    backdropUrl,
    overview: stripHtml(raw.description) || undefined,
    genres: Array.from(new Set(genresArr)),
    rating: avgScore,
    popularity: typeof raw.popularity === 'number' ? Math.round(raw.popularity / 100) : undefined,
    language: 'ja',
    runtimeMinutes: typeof raw.duration === 'number' ? raw.duration : undefined,
    episodesCount: typeof raw.episodes === 'number' ? raw.episodes : undefined,
    seriesStatus,
    country: 'Japón',
    platforms,
    platformVerificationStatus: platforms.length > 0 ? 'source_reported' : 'unverified',
    platformVerificationNote:
      platforms.length > 0
        ? 'Plataformas informadas por AniList (verificá disponibilidad en tu cuenta AR).'
        : 'Abrí la ficha completa o consultá en Crunchyroll / Netflix.',
    categories: extraCategories,
    trailerUrl,
    youtubeKey,
  };
}

function mapItunesRssEntry(raw: Record<string, unknown>, extraCategories: string[] = []): EntertainmentSummary | null {
  const idObj = (raw.id && typeof raw.id === 'object' ? raw.id : {}) as Record<string, unknown>;
  const idAttrs = (idObj.attributes && typeof idObj.attributes === 'object' ? idObj.attributes : {}) as Record<string, unknown>;
  const itunesId = typeof idAttrs['im:id'] === 'string' ? idAttrs['im:id'] : '';
  const nameObj = (raw['im:name'] && typeof raw['im:name'] === 'object' ? raw['im:name'] : {}) as Record<string, unknown>;
  const title = typeof nameObj.label === 'string' ? nameObj.label.trim() : '';
  if (!itunesId || !title) return null;

  const imgs = Array.isArray(raw['im:image']) ? raw['im:image'] : [];
  const lastImg = imgs[imgs.length - 1] as { label?: unknown } | undefined;
  const posterUrl =
    typeof lastImg?.label === 'string'
      ? lastImg.label.replace(/\/\d+x\d+bb\./, '/600x600bb.').replace(/^http:\/\//, 'https://')
      : undefined;

  const summaryObj = (raw.summary && typeof raw.summary === 'object' ? raw.summary : {}) as Record<string, unknown>;
  const overview = typeof summaryObj.label === 'string' ? summaryObj.label.trim() : undefined;

  const catObj = (raw.category && typeof raw.category === 'object' ? raw.category : {}) as Record<string, unknown>;
  const catAttrs = (catObj.attributes && typeof catObj.attributes === 'object' ? catObj.attributes : {}) as Record<string, unknown>;
  const rawGenre = typeof catAttrs.label === 'string' ? catAttrs.label : '';
  const genres = rawGenre ? [normalizeGenre(rawGenre)] : [];

  const relObj = (raw['im:releaseDate'] && typeof raw['im:releaseDate'] === 'object' ? raw['im:releaseDate'] : {}) as Record<string, unknown>;
  const relLabel = typeof relObj.label === 'string' ? relObj.label.slice(0, 10) : undefined;

  let storeUrl = PLATFORM_REGISTRY.apple_tv_plus.officialUrl;
  const links = Array.isArray(raw.link) ? raw.link : [];
  for (const l of links) {
    if (l && typeof l === 'object') {
      const attrs = ((l as { attributes?: unknown }).attributes || {}) as Record<string, unknown>;
      if (typeof attrs.href === 'string' && attrs.href.startsWith('https://')) {
        storeUrl = attrs.href;
        break;
      }
    }
  }

  let kind: EntertainmentSummary['kind'] = 'movie';
  if (genres.includes('Documental')) kind = 'documentary';
  else if (genres.includes('Animación')) kind = 'animation';

  return {
    uid: `itunes:${itunesId}`,
    source: 'itunes',
    externalId: itunesId,
    kind,
    rawMediaType: 'movie',
    title,
    year: parseYear(relLabel),
    releaseDate: relLabel,
    posterUrl,
    backdropUrl: posterUrl,
    overview,
    genres,
    country: 'Catálogo Argentina',
    platforms: [
      {
        id: 'apple_tv_plus',
        name: 'Apple TV / iTunes Store AR',
        accessTypes: ['rent', 'buy'],
        url: storeUrl,
        verifiedInAR: true,
      },
    ],
    platformVerificationStatus: 'verified_store_ar',
    platformVerificationNote: 'Alquiler o compra verificado en Apple TV / iTunes Store Argentina.',
    categories: extraCategories,
  };
}

function mapItunesSearchItem(raw: Record<string, unknown>, extraCategories: string[] = []): EntertainmentSummary | null {
  const trackId = Number(raw.trackId);
  const title = typeof raw.trackName === 'string' ? raw.trackName.trim() : '';
  if (!Number.isFinite(trackId) || !title) return null;

  const art = typeof raw.artworkUrl100 === 'string' ? raw.artworkUrl100 : '';
  const posterUrl = art
    ? art.replace(/\/\d+x\d+bb\./, '/600x600bb.').replace(/^http:\/\//, 'https://')
    : undefined;
  const genre = typeof raw.primaryGenreName === 'string' ? normalizeGenre(raw.primaryGenreName) : '';
  const genres = genre ? [genre] : [];
  const releaseDate = typeof raw.releaseDate === 'string' ? raw.releaseDate.slice(0, 10) : undefined;
  const overview =
    typeof raw.longDescription === 'string' && raw.longDescription.trim()
      ? raw.longDescription.trim()
      : typeof raw.shortDescription === 'string'
      ? raw.shortDescription.trim()
      : undefined;

  const accessTypes: AccessType[] = [];
  if (typeof raw.trackRentalPrice === 'number' && raw.trackRentalPrice > 0) accessTypes.push('rent');
  if (typeof raw.trackPrice === 'number' && raw.trackPrice > 0) accessTypes.push('buy');
  if (accessTypes.length === 0) accessTypes.push('buy');

  let kind: EntertainmentSummary['kind'] = 'movie';
  if (genres.includes('Documental')) kind = 'documentary';
  else if (genres.includes('Animación')) kind = 'animation';

  const url =
    typeof raw.trackViewUrl === 'string' && raw.trackViewUrl.startsWith('https://')
      ? raw.trackViewUrl
      : PLATFORM_REGISTRY.apple_tv_plus.officialUrl;

  return {
    uid: `itunes:${trackId}`,
    source: 'itunes',
    externalId: String(trackId),
    kind,
    rawMediaType: 'movie',
    title,
    year: parseYear(releaseDate),
    releaseDate,
    posterUrl,
    backdropUrl: posterUrl,
    overview,
    genres,
    ageRating: typeof raw.contentAdvisoryRating === 'string' ? raw.contentAdvisoryRating : undefined,
    runtimeMinutes:
      typeof raw.trackTimeMillis === 'number' && raw.trackTimeMillis > 0
        ? Math.round(raw.trackTimeMillis / 60000)
        : undefined,
    country: typeof raw.country === 'string' ? raw.country : 'AR',
    platforms: [
      {
        id: 'apple_tv_plus',
        name: 'Apple TV / iTunes Store AR',
        accessTypes,
        url,
        verifiedInAR: true,
      },
    ],
    platformVerificationStatus: 'verified_store_ar',
    platformVerificationNote: 'Alquiler o compra verificado en Apple TV / iTunes Store Argentina.',
    categories: extraCategories,
  };
}

function mergeCatalogItems(lists: EntertainmentSummary[][]): EntertainmentSummary[] {
  const byUid = new Map<string, EntertainmentSummary>();
  const seenTitleKind = new Set<string>();

  for (const list of lists) {
    for (const item of list) {
      const existing = byUid.get(item.uid);
      if (existing) {
        existing.categories = Array.from(new Set([...existing.categories, ...item.categories]));
        for (const p of item.platforms) {
          const ep = existing.platforms.find((x) => x.id === p.id);
          if (!ep) existing.platforms.push(p);
          else {
            ep.accessTypes = Array.from(new Set([...ep.accessTypes, ...p.accessTypes]));
            ep.verifiedInAR = ep.verifiedInAR || p.verifiedInAR;
          }
        }
        if (!existing.overview && item.overview) existing.overview = item.overview;
        if (!existing.posterUrl && item.posterUrl) existing.posterUrl = item.posterUrl;
        if (!existing.backdropUrl && item.backdropUrl) existing.backdropUrl = item.backdropUrl;
        continue;
      }

      const normKey = `${item.title.toLowerCase().replace(/[^a-záéíóúñ0-9]/g, '')}:${item.rawMediaType}`;
      if (item.source !== 'tmdb' && seenTitleKind.has(normKey)) {
        continue;
      }
      seenTitleKind.add(normKey);
      byUid.set(item.uid, { ...item, categories: [...item.categories], platforms: [...item.platforms] });
    }
  }

  return Array.from(byUid.values());
}

// 7-day in-memory server cache for weekly catalog
let weeklyCache: {
  updatedAt: string;
  updatedAtMs: number;
  tmdbEnabled: boolean;
  items: EntertainmentSummary[];
  sources: string[];
} | null = null;

export function handleEntertainmentStatusRequest(): EntertainmentHandlerResult {
  return {
    status: 200,
    body: {
      tmdbConfigured: Boolean(getTmdbAuth()),
      tvmazeConfigured: true,
      jikanConfigured: true,
      itunesArConfigured: true,
      openLibraryConfigured: true,
      region: 'AR',
      checkedAt: new Date().toISOString(),
    },
  };
}

export async function handleWeeklyBillboardRequest(forceRefresh = false): Promise<EntertainmentHandlerResult> {
  const tmdbEnabled = Boolean(getTmdbAuth());
  const now = Date.now();
  if (
    !forceRefresh &&
    weeklyCache &&
    weeklyCache.tmdbEnabled === tmdbEnabled &&
    now - weeklyCache.updatedAtMs < SEVEN_DAYS_MS &&
    weeklyCache.items.length > 0
  ) {
    return {
      status: 200,
      body: {
        updatedAt: weeklyCache.updatedAt,
        updatedAtMs: weeklyCache.updatedAtMs,
        tmdbConfigured: tmdbEnabled,
        region: 'AR',
        sources: weeklyCache.sources,
        items: weeklyCache.items,
      },
    };
  }

  const buckets: EntertainmentSummary[][] = [];
  const activeSources: string[] = [];

  if (tmdbEnabled) {
    activeSources.push('TMDB Argentina (AR)');
    const todayIso = new Date().toISOString().slice(0, 10);
    const [
      trendingRes,
      nowPlayingRes,
      upcomingRes,
      popMovieRes,
      onAirTvRes,
      popTvRes,
      netflixRes,
      primeRes,
      disneyRes,
      maxRes,
      paramountRes,
      appleTvRes,
      docsRes,
      familyRes,
    ] = await Promise.all([
      fetchTmdb('/trending/all/week?language=es-AR'),
      fetchTmdb('/movie/now_playing?language=es-AR&region=AR&page=1'),
      fetchTmdb('/movie/upcoming?language=es-AR&region=AR&page=1'),
      fetchTmdb('/movie/popular?language=es-AR&region=AR&page=1'),
      fetchTmdb('/tv/on_the_air?language=es-AR&page=1'),
      fetchTmdb('/tv/popular?language=es-AR&page=1'),
      fetchTmdb('/discover/tv?language=es-AR&watch_region=AR&with_watch_providers=8&sort_by=popularity.desc'),
      fetchTmdb('/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=119&sort_by=popularity.desc'),
      fetchTmdb('/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=337&sort_by=popularity.desc'),
      fetchTmdb('/discover/tv?language=es-AR&watch_region=AR&with_watch_providers=1899|384&sort_by=popularity.desc'),
      fetchTmdb('/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=531&sort_by=popularity.desc'),
      fetchTmdb('/discover/tv?language=es-AR&watch_region=AR&with_watch_providers=350&sort_by=popularity.desc'),
      fetchTmdb('/discover/movie?language=es-AR&watch_region=AR&with_genres=99&sort_by=popularity.desc'),
      fetchTmdb('/discover/movie?language=es-AR&watch_region=AR&with_genres=10751,16&sort_by=popularity.desc'),
    ]);

    const extractTmdb = (
      res: { ok: boolean; data: Record<string, unknown> },
      media: 'movie' | 'tv' | undefined,
      cat: string,
      plat?: PlatformKey
    ): EntertainmentSummary[] => {
      if (!res.ok || !Array.isArray(res.data.results)) return [];
      return res.data.results
        .slice(0, 18)
        .map((r) => mapTmdbListItem(r as Record<string, unknown>, media, cat, plat))
        .filter((x): x is EntertainmentSummary => Boolean(x));
    };

    buckets.push(extractTmdb(trendingRes, undefined, 'trending'));
    buckets.push(extractTmdb(nowPlayingRes, 'movie', 'weekly_releases'));
    buckets.push(extractTmdb(nowPlayingRes, 'movie', 'new_movies'));
    buckets.push(
      extractTmdb(upcomingRes, 'movie', 'upcoming').filter(
        (m) => !m.releaseDate || m.releaseDate >= todayIso
      )
    );
    buckets.push(extractTmdb(popMovieRes, 'movie', 'popular_movies'));
    buckets.push(extractTmdb(onAirTvRes, 'tv', 'new_seasons'));
    buckets.push(extractTmdb(onAirTvRes, 'tv', 'new_series'));
    buckets.push(extractTmdb(popTvRes, 'tv', 'popular_series'));
    buckets.push(extractTmdb(netflixRes, 'tv', 'weekly_releases', 'netflix'));
    buckets.push(extractTmdb(primeRes, 'movie', 'recommended', 'prime_video'));
    buckets.push(extractTmdb(disneyRes, 'movie', 'recommended', 'disney_plus'));
    buckets.push(extractTmdb(maxRes, 'tv', 'recommended', 'max'));
    buckets.push(extractTmdb(paramountRes, 'movie', 'recommended', 'paramount_plus'));
    buckets.push(extractTmdb(appleTvRes, 'tv', 'recommended', 'apple_tv_plus'));
    buckets.push(extractTmdb(docsRes, 'movie', 'recommended'));
    buckets.push(extractTmdb(familyRes, 'movie', 'recommended'));
  }

  // Always fetch zero-key real public APIs: AniList (Anime), TVMaze (Series), Apple TV AR (Movies)
  const aniQuery = `query {
    trending: Page(perPage: 16) {
      media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
        id title { romaji english native } format status seasonYear episodes duration averageScore popularity
        description(asHtml: false) genres coverImage { extraLarge large } bannerImage
        startDate { year month day } trailer { id site }
        externalLinks { site url }
      }
    }
    popular: Page(perPage: 14) {
      media(type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
        id title { romaji english native } format status seasonYear episodes duration averageScore popularity
        description(asHtml: false) genres coverImage { extraLarge large } bannerImage
        startDate { year month day } trailer { id site }
        externalLinks { site url }
      }
    }
    upcoming: Page(perPage: 10) {
      media(type: ANIME, status: NOT_YET_RELEASED, isAdult: false, sort: POPULARITY_DESC) {
        id title { romaji english native } format status seasonYear episodes duration averageScore popularity
        description(asHtml: false) genres coverImage { extraLarge large } bannerImage
        startDate { year month day } trailer { id site }
        externalLinks { site url }
      }
    }
  }`;

  const [tvmazeScheduleRes, tvmazeShowsRes, itunesTopRes, aniData] = await Promise.all([
    fetchJson('https://api.tvmaze.com/schedule/web?date=' + new Date().toISOString().slice(0, 10)),
    fetchJson('https://api.tvmaze.com/shows?page=1'),
    fetchJson('https://itunes.apple.com/ar/rss/topmovies/limit=25/json'),
    fetchAniList(aniQuery),
  ]);

  if (aniData) {
    activeSources.push('AniList (Anime)');
    const aniTrend = ((aniData.trending as { media?: Record<string, unknown>[] })?.media || [])
      .map((m) => mapAniListMedia(m, ['weekly_releases', 'new_series', 'trending']))
      .filter((x): x is EntertainmentSummary => Boolean(x));
    const aniPop = ((aniData.popular as { media?: Record<string, unknown>[] })?.media || [])
      .map((m) => mapAniListMedia(m, ['popular_series', 'recommended']))
      .filter((x): x is EntertainmentSummary => Boolean(x));
    const aniUp = ((aniData.upcoming as { media?: Record<string, unknown>[] })?.media || [])
      .map((m) => mapAniListMedia(m, ['upcoming']))
      .filter((x): x is EntertainmentSummary => Boolean(x));
    buckets.push(aniTrend, aniPop, aniUp);
  }

  if (itunesTopRes.ok) {
    const feed = ((itunesTopRes.data as { feed?: { entry?: unknown[] } }).feed?.entry || []) as Record<string, unknown>[];
    if (feed.length > 0) {
      activeSources.push('Apple TV / iTunes Argentina');
      buckets.push(
        feed
          .map((e, idx) =>
            mapItunesRssEntry(e, idx < 10 ? ['popular_movies', 'trending', 'new_movies'] : ['popular_movies', 'recommended'])
          )
          .filter((x): x is EntertainmentSummary => Boolean(x))
      );
    }
  }

  if (tvmazeScheduleRes.ok && Array.isArray(tvmazeScheduleRes.data)) {
    activeSources.push('TVMaze');
    const seenTvIds = new Set<number>();
    const webShows: EntertainmentSummary[] = [];
    for (const ep of tvmazeScheduleRes.data as Record<string, unknown>[]) {
      const embedded = (ep._embedded && typeof ep._embedded === 'object' ? ep._embedded : {}) as Record<string, unknown>;
      const show = (embedded.show && typeof embedded.show === 'object' ? embedded.show : null) as Record<string, unknown> | null;
      if (!show || typeof show.id !== 'number' || seenTvIds.has(show.id)) continue;
      seenTvIds.add(show.id);
      const mapped = mapTvMazeShow(show, ['weekly_releases', 'new_seasons']);
      if (mapped && mapped.posterUrl) webShows.push(mapped);
      if (webShows.length >= 22) break;
    }
    buckets.push(webShows);
  }

  if (tvmazeShowsRes.ok && Array.isArray(tvmazeShowsRes.data)) {
    const shows = (tvmazeShowsRes.data as Record<string, unknown>[])
      .filter((s) => typeof (s.rating as { average?: unknown })?.average === 'number')
      .sort((a, b) => Number((b.rating as { average?: number })?.average || 0) - Number((a.rating as { average?: number })?.average || 0))
      .slice(0, 32)
      .map((s) => mapTvMazeShow(s, ['popular_series', 'recommended']))
      .filter((x): x is EntertainmentSummary => Boolean(x));
    buckets.push(shows);
  }

  const items = mergeCatalogItems(buckets);
  const updatedAt = new Date().toISOString();
  weeklyCache = {
    updatedAt,
    updatedAtMs: now,
    tmdbEnabled,
    items,
    sources: Array.from(new Set(activeSources)),
  };

  return {
    status: 200,
    body: {
      updatedAt,
      updatedAtMs: now,
      tmdbConfigured: tmdbEnabled,
      region: 'AR',
      sources: weeklyCache.sources,
      items,
    },
  };
}

export async function handlePlatformCatalogRequest(rawParams: unknown): Promise<EntertainmentHandlerResult> {
  const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as {
    platform?: unknown;
  };
  const platformKey = (typeof params.platform === 'string' ? params.platform.trim() : '') as PlatformKey;
  if (!platformKey || !(platformKey in PLATFORM_REGISTRY)) {
    return { status: 400, body: { error: 'Plataforma inválida.' } };
  }

  const tmdbEnabled = Boolean(getTmdbAuth());
  const reg = PLATFORM_REGISTRY[platformKey];

  if (!tmdbEnabled) {
    // Fallback strictly to what real public sources can verify for this platform
    const weekly = await handleWeeklyBillboardRequest(false);
    const allItems = Array.isArray(weekly.body.items) ? (weekly.body.items as EntertainmentSummary[]) : [];
    const matching = allItems.filter((item) => item.platforms.some((p) => p.id === platformKey));
    return {
      status: 200,
      body: {
        platform: platformKey,
        platformName: reg.name,
        officialUrl: reg.officialUrl,
        tmdbConfigured: false,
        items: matching,
        note:
          platformKey === 'apple_tv_plus'
            ? 'Catálogo real obtenido desde Apple TV / iTunes Argentina.'
            : platformKey === 'crunchyroll'
            ? 'Catálogo obtenido desde MyAnimeList / Jikan.'
            : `Para ver la cartelera completa y verificada en Argentina de ${reg.name}, configurá TMDB_API_KEY en el servidor.`,
      },
    };
  }

  const providerIds = reg.tmdbIds.join('|');
  const [popMovies, newMovies, popTv, newTv, kidsRes] = await Promise.all([
    fetchTmdb(`/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=${providerIds}&sort_by=popularity.desc&page=1`),
    fetchTmdb(`/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=${providerIds}&sort_by=primary_release_date.desc&vote_count.gte=15&page=1`),
    fetchTmdb(`/discover/tv?language=es-AR&watch_region=AR&with_watch_providers=${providerIds}&sort_by=popularity.desc&page=1`),
    fetchTmdb(`/discover/tv?language=es-AR&watch_region=AR&with_watch_providers=${providerIds}&sort_by=first_air_date.desc&vote_count.gte=10&page=1`),
    fetchTmdb(`/discover/movie?language=es-AR&watch_region=AR&with_watch_providers=${providerIds}&with_genres=16,10751&sort_by=popularity.desc&page=1`),
  ]);

  const mapBucket = (res: { ok: boolean; data: Record<string, unknown> }, media: 'movie' | 'tv', cat: string) => {
    if (!res.ok || !Array.isArray(res.data.results)) return [];
    return res.data.results
      .slice(0, 18)
      .map((r) => mapTmdbListItem(r as Record<string, unknown>, media, cat, platformKey))
      .filter((x): x is EntertainmentSummary => Boolean(x));
  };

  const items = mergeCatalogItems([
    mapBucket(popMovies, 'movie', 'popular_movies'),
    mapBucket(newMovies, 'movie', 'new_movies'),
    mapBucket(popTv, 'tv', 'popular_series'),
    mapBucket(newTv, 'tv', 'new_series'),
    mapBucket(kidsRes, 'movie', 'family_animation'),
  ]);

  return {
    status: 200,
    body: {
      platform: platformKey,
      platformName: reg.name,
      officialUrl: reg.officialUrl,
      tmdbConfigured: true,
      items,
    },
  };
}

export async function handleEntertainmentSearchRequest(rawParams: unknown): Promise<EntertainmentHandlerResult> {
  const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as {
    q?: unknown;
    kind?: unknown;
    genre?: unknown;
    year?: unknown;
    platform?: unknown;
    language?: unknown;
  };

  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const kind = typeof params.kind === 'string' ? params.kind.trim() : 'all';
  const platform = typeof params.platform === 'string' ? params.platform.trim() : 'all';
  const year = typeof params.year === 'string' && /^\d{4}$/.test(params.year.trim()) ? params.year.trim() : '';
  const tmdbEnabled = Boolean(getTmdbAuth());

  if (!q) {
    const weekly = await handleWeeklyBillboardRequest(false);
    return {
      status: 200,
      body: {
        items: weekly.body.items || [],
        tmdbConfigured: tmdbEnabled,
      },
    };
  }

  const buckets: EntertainmentSummary[][] = [];
  const tasks: Promise<void>[] = [];

  if (tmdbEnabled) {
    tasks.push(
      (async () => {
        const endpoint =
          kind === 'movie' || kind === 'documentary'
            ? `/search/movie?language=es-AR&query=${encodeURIComponent(q)}&include_adult=false${year ? `&year=${year}` : ''}`
            : kind === 'series'
            ? `/search/tv?language=es-AR&query=${encodeURIComponent(q)}&include_adult=false${year ? `&first_air_date_year=${year}` : ''}`
            : `/search/multi?language=es-AR&query=${encodeURIComponent(q)}&include_adult=false`;
        const res = await fetchTmdb(endpoint);
        if (res.ok && Array.isArray(res.data.results)) {
          const mediaHint = kind === 'movie' || kind === 'documentary' ? 'movie' : kind === 'series' ? 'tv' : undefined;
          buckets.push(
            res.data.results
              .filter((r) => (r as { media_type?: string }).media_type !== 'person')
              .slice(0, 20)
              .map((r) => mapTmdbListItem(r as Record<string, unknown>, mediaHint, 'search'))
              .filter((x): x is EntertainmentSummary => Boolean(x))
          );
        }
      })()
    );
  }

  if (kind === 'all' || kind === 'anime' || kind === 'animation') {
    tasks.push(
      (async () => {
        const aniSearchQuery = `query ($search: String) {
          Page(perPage: 12) {
            media(search: $search, type: ANIME, isAdult: false) {
              id title { romaji english native } format status seasonYear episodes duration averageScore popularity
              description(asHtml: false) genres coverImage { extraLarge large } bannerImage
              startDate { year month day } trailer { id site }
              externalLinks { site url }
            }
          }
        }`;
        const data = await fetchAniList(aniSearchQuery, { search: q });
        const media = ((data?.Page as { media?: Record<string, unknown>[] })?.media || []);
        if (media.length > 0) {
          buckets.push(
            media.map((m) => mapAniListMedia(m, ['search'])).filter((x): x is EntertainmentSummary => Boolean(x))
          );
        }
      })()
    );
  }

  if (kind === 'all' || kind === 'series' || kind === 'animation' || kind === 'documentary') {
    tasks.push(
      (async () => {
        const res = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
        if (res.ok && Array.isArray(res.data)) {
          buckets.push(
            (res.data as { show?: Record<string, unknown> }[])
              .slice(0, 12)
              .map((row) => (row.show ? mapTvMazeShow(row.show, ['search']) : null))
              .filter((x): x is EntertainmentSummary => Boolean(x))
          );
        }
      })()
    );
  }

  if (kind === 'all' || kind === 'movie' || kind === 'animation' || kind === 'documentary') {
    tasks.push(
      (async () => {
        const res = await fetchJson(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=ar&media=movie&limit=12`
        );
        if (res.ok && Array.isArray((res.data as { results?: unknown[] }).results)) {
          buckets.push(
            ((res.data as { results: Record<string, unknown>[] }).results || [])
              .map((r) => mapItunesSearchItem(r, ['search']))
              .filter((x): x is EntertainmentSummary => Boolean(x))
          );
        }
      })()
    );
  }

  await Promise.all(tasks);
  let items = mergeCatalogItems(buckets);

  if (platform && platform !== 'all') {
    items = items.filter((item) => item.platforms.some((p) => p.id === platform));
  }

  return {
    status: 200,
    body: {
      query: q,
      tmdbConfigured: tmdbEnabled,
      items,
    },
  };
}

export async function handleEntertainmentDetailRequest(rawParams: unknown): Promise<EntertainmentHandlerResult> {
  const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as {
    uid?: unknown;
    source?: unknown;
    id?: unknown;
    mediaType?: unknown;
  };

  let source = typeof params.source === 'string' ? params.source.trim() : '';
  let id = typeof params.id === 'string' ? params.id.trim() : '';
  let mediaType: 'movie' | 'tv' = params.mediaType === 'tv' ? 'tv' : 'movie';

  if (typeof params.uid === 'string' && params.uid.includes(':')) {
    const parts = params.uid.split(':');
    if (parts[0] === 'tmdb' && parts.length === 3) {
      source = 'tmdb';
      mediaType = parts[1] === 'tv' ? 'tv' : 'movie';
      id = parts[2];
    } else if (parts.length === 2) {
      source = parts[0];
      id = parts[1];
    }
  }

  if (!source || !id) {
    return { status: 400, body: { error: 'Falta identificar el título solicitado.' } };
  }

  if (source === 'tmdb') {
    if (!getTmdbAuth()) {
      return { status: 503, body: { error: 'TMDB_API_KEY no está configurada en el servidor.' } };
    }
    const append =
      mediaType === 'movie'
        ? 'credits,videos,release_dates,watch/providers,recommendations,similar'
        : 'credits,videos,content_ratings,watch/providers,recommendations,similar';
    const res = await fetchTmdb(`/${mediaType}/${encodeURIComponent(id)}?language=es-AR&append_to_response=${append}`);
    if (!res.ok) {
      return { status: 404, body: { error: 'No se encontró la ficha solicitada en TMDB.' } };
    }
    const d = res.data;

    let overview = typeof d.overview === 'string' ? d.overview.trim() : '';
    if (!overview) {
      const enRes = await fetchTmdb(`/${mediaType}/${encodeURIComponent(id)}?language=en-US`);
      if (enRes.ok && typeof enRes.data.overview === 'string') {
        overview = enRes.data.overview.trim();
      }
    }

    const genresList = Array.isArray(d.genres)
      ? d.genres
          .map((g) => (g && typeof g === 'object' ? (g as { id?: number; name?: string }) : null))
          .filter((g): g is { id?: number; name?: string } => Boolean(g))
      : [];
    const genreIds = genresList.map((g) => Number(g.id)).filter((n) => Number.isFinite(n));
    const genres = Array.from(
      new Set(
        genresList
          .map((g) => (g.id && TMDB_GENRE_ES[g.id]) || (g.name ? normalizeGenre(g.name) : ''))
          .filter(Boolean)
      )
    );
    const lang = typeof d.original_language === 'string' ? d.original_language : undefined;
    const kind = inferKindFromTmdb(mediaType, genreIds, lang);

    // Credits
    const credits = (d.credits && typeof d.credits === 'object' ? d.credits : {}) as Record<string, unknown>;
    const cast = Array.isArray(credits.cast)
      ? credits.cast.slice(0, 10).map((c) => {
          const obj = c as Record<string, unknown>;
          return {
            name: String(obj.name || ''),
            character: typeof obj.character === 'string' ? obj.character : undefined,
            photoUrl: typeof obj.profile_path === 'string' ? `https://image.tmdb.org/t/p/w185${obj.profile_path}` : undefined,
          };
        })
      : [];
    const creators: string[] = [];
    if (Array.isArray(d.created_by)) {
      for (const cr of d.created_by) {
        if (cr && typeof cr === 'object' && typeof (cr as { name?: unknown }).name === 'string') {
          creators.push((cr as { name: string }).name);
        }
      }
    }
    if (creators.length === 0 && Array.isArray(credits.crew)) {
      for (const crew of credits.crew as Record<string, unknown>[]) {
        if (crew.job === 'Director' && typeof crew.name === 'string') {
          creators.push(crew.name);
        }
      }
    }

    // Videos (YouTube trailer)
    const videosObj = (d.videos && typeof d.videos === 'object' ? d.videos : {}) as { results?: Record<string, unknown>[] };
    let videos = Array.isArray(videosObj.results) ? videosObj.results : [];
    if (videos.length === 0) {
      const enVidRes = await fetchTmdb(`/${mediaType}/${encodeURIComponent(id)}/videos?language=en-US`);
      if (enVidRes.ok && Array.isArray(enVidRes.data.results)) {
        videos = enVidRes.data.results as Record<string, unknown>[];
      }
    }
    const ytTrailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
      videos.find((v) => v.site === 'YouTube');
    const youtubeKey = typeof ytTrailer?.key === 'string' ? ytTrailer.key : undefined;
    const trailerUrl = youtubeKey ? `https://www.youtube.com/watch?v=${youtubeKey}` : undefined;

    // Certification (AR priority, then US)
    let ageRating: string | undefined;
    if (mediaType === 'movie') {
      const relDates = ((d.release_dates as { results?: unknown[] })?.results || []) as Record<string, unknown>[];
      const arEntry = relDates.find((r) => r.iso_3166_1 === 'AR') || relDates.find((r) => r.iso_3166_1 === 'US');
      const certs = Array.isArray(arEntry?.release_dates) ? (arEntry.release_dates as Record<string, unknown>[]) : [];
      const found = certs.find((c) => typeof c.certification === 'string' && c.certification.trim());
      if (found) ageRating = String(found.certification).trim();
    } else {
      const contentRatings = ((d.content_ratings as { results?: unknown[] })?.results || []) as Record<string, unknown>[];
      const arRating = contentRatings.find((r) => r.iso_3166_1 === 'AR') || contentRatings.find((r) => r.iso_3166_1 === 'US');
      if (arRating && typeof arRating.rating === 'string' && arRating.rating.trim()) {
        ageRating = arRating.rating.trim();
      }
    }

    // Watch providers AR
    const wpRoot = (d['watch/providers'] && typeof d['watch/providers'] === 'object'
      ? d['watch/providers']
      : {}) as { results?: Record<string, unknown> };
    const arProviders = (wpRoot.results?.AR && typeof wpRoot.results.AR === 'object' ? wpRoot.results.AR : null) as
      | Record<string, unknown>
      | null;
    const platformMap = new Map<PlatformKey, PlatformAvailability>();

    const ingestBucket = (arr: unknown, accessType: AccessType) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr as Record<string, unknown>[]) {
        const pid = Number(item.provider_id);
        const key = TMDB_ID_TO_PLATFORM.get(pid);
        if (!key) continue;
        const reg = PLATFORM_REGISTRY[key];
        const logoUrl = typeof item.logo_path === 'string' ? `https://image.tmdb.org/t/p/w92${item.logo_path}` : undefined;
        const existing = platformMap.get(key);
        if (existing) {
          if (!existing.accessTypes.includes(accessType)) existing.accessTypes.push(accessType);
        } else {
          platformMap.set(key, {
            id: key,
            name: reg.name,
            accessTypes: [accessType],
            url: reg.officialUrl,
            verifiedInAR: true,
            logoUrl,
          });
        }
      }
    };

    if (arProviders) {
      ingestBucket(arProviders.flatrate, 'subscription');
      ingestBucket(arProviders.free, 'free');
      ingestBucket(arProviders.ads, 'ads');
      ingestBucket(arProviders.rent, 'rent');
      ingestBucket(arProviders.buy, 'buy');
    }

    const platforms = Array.from(platformMap.values());
    const watchProvidersLink = typeof arProviders?.link === 'string' ? arProviders.link : undefined;

    const extractRelated = (block: unknown): EntertainmentSummary[] => {
      const results = (block && typeof block === 'object' ? (block as { results?: unknown[] }).results : null) || [];
      return results
        .slice(0, 10)
        .map((r) => mapTmdbListItem(r as Record<string, unknown>, mediaType))
        .filter((x): x is EntertainmentSummary => Boolean(x));
    };

    const title = String(d.title || d.name || '');
    const releaseDate =
      typeof d.release_date === 'string'
        ? d.release_date
        : typeof d.first_air_date === 'string'
        ? d.first_air_date
        : undefined;
    const runtimeMinutes =
      typeof d.runtime === 'number' && d.runtime > 0
        ? d.runtime
        : Array.isArray(d.episode_run_time) && typeof d.episode_run_time[0] === 'number'
        ? d.episode_run_time[0]
        : undefined;

    const prodCountries = Array.isArray(d.production_countries) ? (d.production_countries as Record<string, unknown>[]) : [];
    const country =
      typeof prodCountries[0]?.name === 'string'
        ? prodCountries[0].name
        : Array.isArray(d.origin_country) && typeof d.origin_country[0] === 'string'
        ? d.origin_country[0]
        : undefined;

    const detail: EntertainmentDetail = {
      uid: `tmdb:${mediaType}:${id}`,
      source: 'tmdb',
      externalId: id,
      kind,
      rawMediaType: mediaType,
      title,
      originalTitle:
        typeof d.original_title === 'string' && d.original_title !== title
          ? d.original_title
          : typeof d.original_name === 'string' && d.original_name !== title
          ? d.original_name
          : undefined,
      year: parseYear(releaseDate),
      releaseDate,
      posterUrl: typeof d.poster_path === 'string' ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : undefined,
      backdropUrl: typeof d.backdrop_path === 'string' ? `https://image.tmdb.org/t/p/w1280${d.backdrop_path}` : undefined,
      overview: overview || undefined,
      genres,
      rating: typeof d.vote_average === 'number' && d.vote_average > 0 ? Math.round(d.vote_average * 10) / 10 : undefined,
      voteCount: typeof d.vote_count === 'number' ? d.vote_count : undefined,
      popularity: typeof d.popularity === 'number' ? d.popularity : undefined,
      language: lang,
      ageRating,
      runtimeMinutes,
      seasonsCount: typeof d.number_of_seasons === 'number' ? d.number_of_seasons : undefined,
      episodesCount: typeof d.number_of_episodes === 'number' ? d.number_of_episodes : undefined,
      country,
      platforms,
      platformVerificationStatus: platforms.length > 0 ? 'verified_ar' : 'unverified',
      platformVerificationNote:
        platforms.length > 0
          ? 'Disponibilidad verificada en Argentina mediante TMDB / JustWatch.'
          : 'No se registraron plataformas activas en Argentina en TMDB / JustWatch en este momento.',
      watchProvidersLink,
      categories: [],
      trailerUrl,
      youtubeKey,
      cast,
      creators: Array.from(new Set(creators)),
      similar: extractRelated(d.similar),
      recommendations: extractRelated(d.recommendations),
      sourceUrl: `https://www.themoviedb.org/${mediaType}/${id}`,
    };

    return { status: 200, body: { item: detail } };
  }

  if (source === 'tvmaze') {
    const res = await fetchJson(
      `https://api.tvmaze.com/shows/${encodeURIComponent(id)}?embed[]=cast&embed[]=seasons`
    );
    if (!res.ok || !res.data || typeof res.data !== 'object') {
      return { status: 404, body: { error: 'No se encontró la serie en TVMaze.' } };
    }
    const raw = res.data as Record<string, unknown>;
    const base = mapTvMazeShow(raw);
    if (!base) return { status: 404, body: { error: 'Ficha de TVMaze no disponible.' } };

    const embedded = (raw._embedded && typeof raw._embedded === 'object' ? raw._embedded : {}) as Record<string, unknown>;
    const castRaw = Array.isArray(embedded.cast) ? (embedded.cast as Record<string, unknown>[]) : [];
    const seasonsRaw = Array.isArray(embedded.seasons) ? (embedded.seasons as Record<string, unknown>[]) : [];

    const cast = castRaw.slice(0, 10).map((c) => {
      const person = (c.person || {}) as Record<string, unknown>;
      const char = (c.character || {}) as Record<string, unknown>;
      const img = (person.image || {}) as Record<string, unknown>;
      return {
        name: String(person.name || ''),
        character: typeof char.name === 'string' ? char.name : undefined,
        photoUrl: typeof img.medium === 'string' ? img.medium.replace(/^http:\/\//, 'https://') : undefined,
      };
    });

    const totalEpisodes = seasonsRaw.reduce((acc, s) => acc + (typeof s.episodeOrder === 'number' ? s.episodeOrder : 0), 0);

    const detail: EntertainmentDetail = {
      ...base,
      seasonsCount: seasonsRaw.length > 0 ? seasonsRaw.length : undefined,
      episodesCount: totalEpisodes > 0 ? totalEpisodes : undefined,
      cast,
      creators: [],
      similar: [],
      recommendations: [],
      sourceUrl: typeof raw.url === 'string' ? raw.url : undefined,
    };
    return { status: 200, body: { item: detail } };
  }

  if (source === 'jikan') {
    const fullRes = await fetchJson(`https://api.jikan.moe/v4/anime/${encodeURIComponent(id)}/full`);
    const raw = (fullRes.data as { data?: Record<string, unknown> })?.data;
    if (!fullRes.ok || !raw) {
      return { status: 404, body: { error: 'No se encontró el anime solicitado.' } };
    }
    const base = mapJikanAnime(raw);
    if (!base) return { status: 404, body: { error: 'Ficha de anime no disponible.' } };

    await new Promise((r) => setTimeout(r, 380));
    const recsRes = await fetchJson(`https://api.jikan.moe/v4/anime/${encodeURIComponent(id)}/recommendations`);

    const studios = Array.isArray(raw.studios)
      ? (raw.studios as Record<string, unknown>[])
          .map((s) => (typeof s.name === 'string' ? s.name : ''))
          .filter(Boolean)
      : [];

    const recList = Array.isArray((recsRes.data as { data?: unknown[] })?.data)
      ? ((recsRes.data as { data: Record<string, unknown>[] }).data || []).slice(0, 8).map((r) => {
          const entry = (r.entry || {}) as Record<string, unknown>;
          const imgs = (entry.images as { jpg?: { image_url?: string } })?.jpg?.image_url;
          const malId = Number(entry.mal_id);
          return {
            uid: `jikan:${malId}`,
            source: 'jikan' as const,
            externalId: String(malId),
            kind: 'anime' as const,
            rawMediaType: 'tv' as const,
            title: String(entry.title || ''),
            posterUrl: imgs,
            genres: ['Anime'],
            platforms: [],
            platformVerificationStatus: 'unverified' as const,
            categories: [],
          };
        }).filter((x) => x.title)
      : [];

    const detail: EntertainmentDetail = {
      ...base,
      cast: [],
      creators: studios,
      studioOrNetwork: studios[0],
      similar: recList,
      recommendations: recList,
      sourceUrl: typeof raw.url === 'string' ? raw.url : undefined,
    };
    return { status: 200, body: { item: detail } };
  }

  if (source === 'anilist') {
    const aniDetailQuery = `query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id title { romaji english native } format status seasonYear episodes duration averageScore popularity
        description(asHtml: false) genres coverImage { extraLarge large } bannerImage siteUrl
        startDate { year month day } trailer { id site }
        externalLinks { site url }
        studios(isMain: true) { nodes { name } }
        characters(sort: ROLE, perPage: 8) {
          edges { role node { name { full } image { medium } } }
        }
        recommendations(perPage: 8, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id title { romaji english } format seasonYear averageScore genres coverImage { large }
            }
          }
        }
      }
    }`;
    const data = await fetchAniList(aniDetailQuery, { id: Number(id) });
    const raw = data?.Media as Record<string, unknown> | undefined;
    if (!raw) {
      return { status: 404, body: { error: 'No se encontró el anime solicitado.' } };
    }
    const base = mapAniListMedia(raw);
    if (!base) return { status: 404, body: { error: 'Ficha de anime no disponible.' } };

    const studioNodes = ((raw.studios as { nodes?: { name?: string }[] })?.nodes || [])
      .map((n) => n.name || '')
      .filter(Boolean);
    const charEdges = ((raw.characters as { edges?: Record<string, unknown>[] })?.edges || []);
    const cast = charEdges.slice(0, 8).map((e) => {
      const node = (e.node || {}) as Record<string, unknown>;
      const nameObj = (node.name || {}) as Record<string, unknown>;
      const imgObj = (node.image || {}) as Record<string, unknown>;
      return {
        name: String(nameObj.full || ''),
        character: typeof e.role === 'string' ? e.role : undefined,
        photoUrl: typeof imgObj.medium === 'string' ? imgObj.medium : undefined,
      };
    }).filter((c) => c.name);

    const recNodes = ((raw.recommendations as { nodes?: { mediaRecommendation?: Record<string, unknown> }[] })?.nodes || []);
    const recs = recNodes
      .map((n) => (n.mediaRecommendation ? mapAniListMedia(n.mediaRecommendation) : null))
      .filter((x): x is EntertainmentSummary => Boolean(x));

    const detail: EntertainmentDetail = {
      ...base,
      cast,
      creators: studioNodes,
      studioOrNetwork: studioNodes[0],
      similar: recs,
      recommendations: recs,
      sourceUrl: typeof raw.siteUrl === 'string' ? raw.siteUrl : undefined,
    };
    return { status: 200, body: { item: detail } };
  }

  if (source === 'itunes') {
    const res = await fetchJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=ar`);
    const rows = Array.isArray((res.data as { results?: unknown[] })?.results)
      ? ((res.data as { results: Record<string, unknown>[] }).results || [])
      : [];
    const first = rows[0];
    if (!res.ok || !first) {
      return { status: 404, body: { error: 'No se encontró la película en Apple TV / iTunes AR.' } };
    }
    const base = mapItunesSearchItem(first);
    if (!base) return { status: 404, body: { error: 'Ficha no disponible.' } };

    const creators = typeof first.artistName === 'string' && first.artistName.trim() ? [first.artistName.trim()] : [];
    const detail: EntertainmentDetail = {
      ...base,
      cast: [],
      creators,
      similar: [],
      recommendations: [],
      sourceUrl: typeof first.trackViewUrl === 'string' ? first.trackViewUrl : undefined,
    };
    return { status: 200, body: { item: detail } };
  }

  return { status: 400, body: { error: 'Fuente no soportada.' } };
}

export async function handleBooksSearchRequest(rawParams: unknown): Promise<EntertainmentHandlerResult> {
  const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as { q?: unknown };
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  if (!q) {
    return { status: 400, body: { error: 'Ingresá el título o autor del libro para buscar.' } };
  }

  const res = await fetchJson(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,author_name,first_publish_year,cover_i,subject,language,number_of_pages_median`
  );
  if (!res.ok) {
    return { status: 502, body: { error: 'No se pudo consultar Open Library en este momento.' } };
  }

  const docs = Array.isArray((res.data as { docs?: unknown[] }).docs)
    ? ((res.data as { docs: Record<string, unknown>[] }).docs || [])
    : [];

  const books = docs
    .map((d) => {
      const key = typeof d.key === 'string' ? d.key : '';
      const title = typeof d.title === 'string' ? d.title.trim() : '';
      if (!key || !title) return null;
      const authors = Array.isArray(d.author_name) ? d.author_name.filter((a): a is string => typeof a === 'string') : [];
      const coverId = typeof d.cover_i === 'number' ? d.cover_i : undefined;
      return {
        id: key,
        title,
        author: authors.slice(0, 2).join(', ') || 'Autor desconocido',
        year: typeof d.first_publish_year === 'number' ? d.first_publish_year : undefined,
        pages: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : undefined,
        coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : undefined,
        url: `https://openlibrary.org${key}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return { status: 200, body: { books } };
}
