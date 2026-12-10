export const INFO_NO_DISPONIBLE = 'INFORMACIÓN NO DISPONIBLE EN LAS FUENTES CONSULTADAS';

export interface GardenApiStatus {
  plantnetConfigured: boolean;
  perenualConfigured: boolean;
  gbifConfigured: boolean;
  inaturalistConfigured: boolean;
  openMeteoConfigured: boolean;
  checkedAt?: string;
}

export interface GardenSourceRecord {
  id: string;
  sourceName: 'Pl@ntNet' | 'Perenual' | 'GBIF' | 'iNaturalist' | 'Open-Meteo' | 'INTA / Extensión Agrícola' | string;
  sourceUrl: string;
  queriedAt: string;
  speciesId?: string;
  queriedTopic: string;
  verificationStatus: 'Confirmada' | 'Aproximada';
}

export interface PlantNetImageRef {
  url: string;
  organ?: string;
  author?: string;
  license?: string;
}

export interface PlantNetCandidate {
  score: number;
  scorePercent: number;
  scientificName: string;
  scientificNameFull?: string;
  commonNames: string[];
  family: string;
  genus: string;
  gbifId?: string;
  powoId?: string;
  images: PlantNetImageRef[];
  source: string;
  sourceUrl: string;
}

export interface PlantNetIdentifyResponse {
  source: string;
  sourceUrl: string;
  bestMatch?: string;
  remainingIdentificationRequests?: number;
  notFound?: boolean;
  message?: string;
  results: PlantNetCandidate[];
  queriedAt?: string;
}

export interface BotanicalField {
  value: string | null;
  source: string | null;
  sourceUrl?: string;
}

export interface ObservationPhoto {
  url: string;
  attribution: string;
  licenseCode: string | null;
  placeGuess: string | null;
  observedOn: string | null;
  observationUrl: string;
}

export interface BotanicalSpeciesSheet {
  id: string;
  queryKey: string;
  primaryCommonName: string;
  scientificName: string;
  perenualId?: number;
  gbifKey?: number;
  inatTaxonId?: number;
  mainImageUrl: string | null;
  mainImageAttribution?: string;
  photos: ObservationPhoto[];
  observationsCount: number | null;
  gbifOccurrenceCount: number | null;
  sampleCountries: string[];
  identificacion: {
    nombreComun: BotanicalField;
    nombreCientifico: BotanicalField;
    familia: BotanicalField;
    genero: BotanicalField;
    origen: BotanicalField;
    sinonimos: BotanicalField;
    clasificacionTaxonomica: BotanicalField;
    fuenteIdentificacion: BotanicalField;
  };
  caracteristicas: {
    tipoPlanta: BotanicalField;
    altura: BotanicalField;
    anchura: BotanicalField;
    tipoFollaje: BotanicalField;
    colorHojas: BotanicalField;
    colorFlores: BotanicalField;
    epocaFloracion: BotanicalField;
    fructificacion: BotanicalField;
    velocidadCrecimiento: BotanicalField;
    cicloVida: BotanicalField;
  };
  cuidados: {
    exposicionSolar: BotanicalField;
    riego: BotanicalField;
    humedad: BotanicalField;
    temperatura: BotanicalField;
    suelo: BotanicalField;
    drenaje: BotanicalField;
    fertilizacion: BotanicalField;
    poda: BotanicalField;
    trasplante: BotanicalField;
    reproduccion: BotanicalField;
  };
  ubicacion: {
    interior: BotanicalField;
    exterior: BotanicalField;
    jardines: BotanicalField;
    patios: BotanicalField;
    terrazas: BotanicalField;
    balcones: BotanicalField;
    macetas: BotanicalField;
    canteros: BotanicalField;
    cercosVivos: BotanicalField;
  };
  rawExternalLinks: Array<{ label: string; url: string; source: string }>;
  fetchedAt: string;
}

export interface UnifiedSearchHit {
  key: string;
  scientificName: string;
  commonName: string | null;
  family: string | null;
  genus: string | null;
  imageUrl: string | null;
  perenualId?: number;
  gbifKey?: number;
  inatTaxonId?: number;
  sunlight?: string | null;
  watering?: string | null;
  cycle?: string | null;
  indoor?: boolean | null;
  sources: string[];
  externalUrl: string;
}

export interface SimilarPlantCandidate {
  key: string;
  scientificName: string;
  commonName: string | null;
  family: string | null;
  genus: string | null;
  imageUrl: string | null;
  similarityKind: 'parentesco_botanico' | 'rasgos_similares' | 'visual_y_rasgos';
  similarityReason: string;
  sunlight: string | null;
  watering: string | null;
  cycle: string | null;
  growthRate: string | null;
  leafColor: string | null;
  height: string | null;
  soil: string | null;
  ornamentalUse: string | null;
  perenualId?: number;
  gbifKey?: number;
  inatTaxonId?: number;
  sourceName: string;
  sourceUrl: string;
}

export interface PerenualPestItem {
  id: number;
  common_name: string;
  scientific_name?: string;
  other_name?: string[];
  family?: string;
  description?: Array<{ subtitle?: string; description?: string }>;
  solution?: Array<{ subtitle?: string; description?: string }>;
  host?: string[];
  images?: Array<{ thumbnail?: string; regular_url?: string; original_url?: string }>;
}

export interface WeatherForecastData {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  current: {
    temperature: number;
    humidity: number;
    precipitation: number;
    rain: number;
    windSpeed: number;
    weatherCode: number;
  };
  daily: Array<{
    date: string;
    weatherCode: number;
    tempMax: number;
    tempMin: number;
    precipitationSum: number;
    precipitationProb: number;
    windMax: number;
  }>;
  sourceUrl: string;
}

export interface GardenLocationSetting {
  name: string;
  latitude: number;
  longitude: number;
}

export const DEFAULT_GARDEN_LOCATION: GardenLocationSetting = {
  name: 'Concordia, Entre Ríos, Argentina',
  latitude: -31.3929,
  longitude: -58.0209,
};

const CACHE_STORAGE_KEY = 'nexohogar_garden_api_cache_v1';
const SOURCES_STORAGE_KEY = 'nexohogar_garden_sources_v1';
const LOCATION_STORAGE_KEY = 'nexohogar_garden_location_v1';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CacheEntry<T>>;
    const entry = map[key];
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    return entry.value;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T, ttlMs: number): void {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, CacheEntry<T>>;
    map[key] = { value, expiresAt: Date.now() + ttlMs };
    const entries = Object.entries(map);
    if (entries.length > 70) {
      entries.sort((a, b) => a[1].expiresAt - b[1].expiresAt);
      const trimmed = Object.fromEntries(entries.slice(-60));
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore quota errors
  }
}

export function getSavedGardenLocation(): GardenLocationSetting {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return DEFAULT_GARDEN_LOCATION;
    const parsed = JSON.parse(raw) as Partial<GardenLocationSetting>;
    if (
      typeof parsed.name === 'string' &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number'
    ) {
      return { name: parsed.name, latitude: parsed.latitude, longitude: parsed.longitude };
    }
  } catch {
    // ignore
  }
  return DEFAULT_GARDEN_LOCATION;
}

export function saveGardenLocation(loc: GardenLocationSetting): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore
  }
}

export function getSourceTraceabilityLog(): GardenSourceRecord[] {
  try {
    const raw = localStorage.getItem(SOURCES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function clearSourceTraceabilityLog(): void {
  try {
    localStorage.removeItem(SOURCES_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function recordSourceConsultation(entry: Omit<GardenSourceRecord, 'id' | 'queriedAt'>): void {
  try {
    const list = getSourceTraceabilityLog();
    const rec: GardenSourceRecord = {
      id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      queriedAt: new Date().toISOString(),
      ...entry,
    };
    const next = [rec, ...list].slice(0, 150);
    localStorage.setItem(SOURCES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export class GardenApiError extends Error {
  status: number;
  code?: string;
  missingKey?: string;
  setupUrl?: string;
  constructor(message: string, status: number, extra?: { code?: string; missingKey?: string; setupUrl?: string }) {
    super(message);
    this.status = status;
    this.code = extra?.code;
    this.missingKey = extra?.missingKey;
    this.setupUrl = extra?.setupUrl;
  }
}

async function postGardenApi<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new GardenApiError(
      typeof data.error === 'string' ? data.error : `Error HTTP ${res.status}`,
      res.status,
      {
        code: typeof data.code === 'string' ? data.code : undefined,
        missingKey: typeof data.missingKey === 'string' ? data.missingKey : undefined,
        setupUrl: typeof data.setupUrl === 'string' ? data.setupUrl : undefined,
      }
    );
  }
  return data as T;
}

export async function fetchGardenApiStatus(): Promise<GardenApiStatus> {
  const res = await fetch('/api/garden/status');
  if (!res.ok) {
    return {
      plantnetConfigured: false,
      perenualConfigured: false,
      gbifConfigured: true,
      inaturalistConfigured: true,
      openMeteoConfigured: true,
    };
  }
  return (await res.json()) as GardenApiStatus;
}

export async function identifyPlantWithPlantNet(params: {
  images: Array<{ imageBase64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; organ: 'leaf' | 'flower' | 'fruit' | 'bark' | 'auto' }>;
  project?: string;
}): Promise<PlantNetIdentifyResponse> {
  const res = await postGardenApi<PlantNetIdentifyResponse>('/api/garden/identify', params);
  recordSourceConsultation({
    sourceName: 'Pl@ntNet',
    sourceUrl: res.sourceUrl || 'https://identify.plantnet.org/',
    speciesId: res.results?.[0]?.scientificName || undefined,
    queriedTopic: `Identificación fotográfica (${params.images.length} foto${params.images.length > 1 ? 's' : ''})`,
    verificationStatus: res.results?.length ? (res.results[0].score >= 0.35 ? 'Confirmada' : 'Aproximada') : 'Aproximada',
  });
  return res;
}

export async function searchUnifiedBotanicalCatalog(
  queryText: string,
  filters?: { sunlight?: string; watering?: string; cycle?: string; indoor?: string; edible?: string }
): Promise<{
  hits: UnifiedSearchHit[];
  perenualAvailable: boolean;
  perenualError?: string;
  fromCache?: boolean;
}> {
  const q = queryText.trim();
  const filterKey = JSON.stringify(filters || {});
  const cacheKey = `search:${q.toLowerCase()}:${filterKey}`;
  if (!navigator.onLine) {
    const cached = readCache<{ hits: UnifiedSearchHit[]; perenualAvailable: boolean; perenualError?: string }>(cacheKey);
    if (cached) return { ...cached, fromCache: true };
  }

  const hitsMap = new Map<string, UnifiedSearchHit>();
  let perenualAvailable = true;
  let perenualError: string | undefined;

  const [perenualRes, inatRes, gbifRes] = await Promise.allSettled([
    postGardenApi<{ sourceUrl: string; data: { data?: Array<Record<string, unknown>> } }>('/api/garden/perenual', {
      action: 'species-list',
      q: q || undefined,
      page: 1,
      ...(filters || {}),
    }),
    q
      ? postGardenApi<{ sourceUrl: string; data: { results?: Array<Record<string, unknown>> } }>('/api/garden/inaturalist', {
          action: 'taxa-search',
          q,
          perPage: 12,
        })
      : Promise.resolve(null),
    q
      ? postGardenApi<{ sourceUrl: string; data: { results?: Array<Record<string, unknown>> } }>('/api/garden/gbif', {
          action: 'search',
          q,
          limit: 12,
        })
      : Promise.resolve(null),
  ]);

  if (perenualRes.status === 'fulfilled' && perenualRes.value) {
    const rows = Array.isArray(perenualRes.value.data?.data) ? perenualRes.value.data.data : [];
    recordSourceConsultation({
      sourceName: 'Perenual',
      sourceUrl: perenualRes.value.sourceUrl,
      queriedTopic: `Búsqueda catálogo: "${q || 'filtros'}" (${rows.length} resultados)`,
      verificationStatus: 'Confirmada',
    });
    for (const r of rows) {
      const sciArr = Array.isArray(r.scientific_name) ? r.scientific_name : [];
      const sciName = (typeof sciArr[0] === 'string' ? sciArr[0] : typeof r.scientific_name === 'string' ? r.scientific_name : '').trim();
      const common = typeof r.common_name === 'string' ? r.common_name.trim() : null;
      const key = (sciName || common || String(r.id)).toLowerCase();
      const defaultImg = (r.default_image && typeof r.default_image === 'object' ? r.default_image : {}) as Record<string, unknown>;
      const imgUrl =
        (typeof defaultImg.medium_url === 'string' && defaultImg.medium_url) ||
        (typeof defaultImg.regular_url === 'string' && defaultImg.regular_url) ||
        (typeof defaultImg.thumbnail === 'string' && defaultImg.thumbnail) ||
        null;
      const sunlightStr = Array.isArray(r.sunlight) ? r.sunlight.join(', ') : typeof r.sunlight === 'string' ? r.sunlight : null;
      const pid = typeof r.id === 'number' ? r.id : undefined;

      hitsMap.set(key, {
        key,
        scientificName: sciName || common || `Especie #${r.id}`,
        commonName: common,
        family: typeof r.family === 'string' ? r.family : null,
        genus: sciName ? sciName.split(' ')[0] : null,
        imageUrl: imgUrl,
        perenualId: pid,
        sunlight: sunlightStr,
        watering: typeof r.watering === 'string' ? r.watering : null,
        cycle: typeof r.cycle === 'string' ? r.cycle : null,
        indoor: typeof r.indoor === 'boolean' ? r.indoor : null,
        sources: ['Perenual'],
        externalUrl: pid ? `https://perenual.com/plant-species-database-search-finder/species/${pid}` : 'https://perenual.com/',
      });
    }
  } else if (perenualRes.status === 'rejected') {
    perenualAvailable = false;
    perenualError = perenualRes.reason instanceof Error ? perenualRes.reason.message : 'Perenual no disponible';
  }

  if (inatRes.status === 'fulfilled' && inatRes.value) {
    const rows = Array.isArray(inatRes.value.data?.results) ? inatRes.value.data.results : [];
    recordSourceConsultation({
      sourceName: 'iNaturalist',
      sourceUrl: inatRes.value.sourceUrl,
      queriedTopic: `Búsqueda taxones: "${q}" (${rows.length} resultados)`,
      verificationStatus: 'Confirmada',
    });
    for (const t of rows) {
      const sciName = typeof t.name === 'string' ? t.name.trim() : '';
      if (!sciName) continue;
      const key = sciName.toLowerCase();
      const common = typeof t.preferred_common_name === 'string' ? t.preferred_common_name.trim() : null;
      const defPhoto = (t.default_photo && typeof t.default_photo === 'object' ? t.default_photo : {}) as Record<string, unknown>;
      const imgUrl =
        (typeof defPhoto.medium_url === 'string' && defPhoto.medium_url) ||
        (typeof defPhoto.square_url === 'string' && defPhoto.square_url) ||
        null;
      const tid = typeof t.id === 'number' ? t.id : undefined;
      const existing = hitsMap.get(key);
      if (existing) {
        if (!existing.commonName && common) existing.commonName = common;
        if (!existing.imageUrl && imgUrl) existing.imageUrl = imgUrl;
        if (tid) existing.inatTaxonId = tid;
        if (!existing.sources.includes('iNaturalist')) existing.sources.push('iNaturalist');
      } else {
        hitsMap.set(key, {
          key,
          scientificName: sciName,
          commonName: common,
          family: typeof t.iconic_taxon_name === 'string' ? t.iconic_taxon_name : null,
          genus: sciName.split(' ')[0] || null,
          imageUrl: imgUrl,
          inatTaxonId: tid,
          sources: ['iNaturalist'],
          externalUrl: tid ? `https://www.inaturalist.org/taxa/${tid}` : 'https://www.inaturalist.org/',
        });
      }
    }
  }

  if (gbifRes.status === 'fulfilled' && gbifRes.value) {
    const rows = Array.isArray(gbifRes.value.data?.results) ? gbifRes.value.data.results : [];
    recordSourceConsultation({
      sourceName: 'GBIF',
      sourceUrl: gbifRes.value.sourceUrl,
      queriedTopic: `Búsqueda taxonómica: "${q}" (${rows.length} especies)`,
      verificationStatus: 'Confirmada',
    });
    for (const g of rows) {
      const sciName =
        (typeof g.canonicalName === 'string' && g.canonicalName.trim()) ||
        (typeof g.scientificName === 'string' && g.scientificName.trim()) ||
        '';
      if (!sciName) continue;
      const key = sciName.toLowerCase();
      const gKey = typeof g.key === 'number' ? g.key : undefined;
      const fam = typeof g.family === 'string' ? g.family : null;
      const gen = typeof g.genus === 'string' ? g.genus : null;
      const vernList = Array.isArray(g.vernacularNames) ? g.vernacularNames : [];
      const esVern = vernList.find((v: unknown) => (v as { language?: string })?.language === 'spa') as { vernacularName?: string } | undefined;
      const anyVern = vernList[0] as { vernacularName?: string } | undefined;
      const common = esVern?.vernacularName || anyVern?.vernacularName || null;

      const existing = hitsMap.get(key);
      if (existing) {
        if (!existing.family && fam) existing.family = fam;
        if (!existing.genus && gen) existing.genus = gen;
        if (!existing.commonName && common) existing.commonName = common;
        if (gKey) existing.gbifKey = gKey;
        if (!existing.sources.includes('GBIF')) existing.sources.push('GBIF');
      } else {
        hitsMap.set(key, {
          key,
          scientificName: sciName,
          commonName: common,
          family: fam,
          genus: gen,
          imageUrl: null,
          gbifKey: gKey,
          sources: ['GBIF'],
          externalUrl: gKey ? `https://www.gbif.org/species/${gKey}` : 'https://www.gbif.org/',
        });
      }
    }
  }

  const hits = Array.from(hitsMap.values());
  const payload = { hits, perenualAvailable, perenualError };
  if (hits.length > 0) {
    writeCache(cacheKey, payload, 1000 * 60 * 60 * 24 * 3);
  }
  return payload;
}

function emptyField(): BotanicalField {
  return { value: null, source: null };
}

function fieldFrom(value: unknown, source: string, sourceUrl?: string): BotanicalField {
  if (value === null || value === undefined) return emptyField();
  if (typeof value === 'boolean') {
    return { value: value ? 'Sí' : 'No', source, sourceUrl };
  }
  if (Array.isArray(value)) {
    const clean = value.map((v) => String(v).trim()).filter(Boolean);
    return clean.length ? { value: clean.join(', '), source, sourceUrl } : emptyField();
  }
  const str = String(value).trim();
  if (!str || str === 'null' || str === 'undefined') return emptyField();
  return { value: str, source, sourceUrl };
}

function translatePerenualWatering(w?: string): string | null {
  if (!w) return null;
  const map: Record<string, string> = {
    Frequent: 'Frecuente',
    Average: 'Moderado / regular',
    Minimum: 'Bajo / espaciado',
    None: 'Mínimo / nulo',
  };
  return map[w] || w;
}

function translatePerenualSunlight(s: unknown): string | null {
  const arr = Array.isArray(s) ? s : typeof s === 'string' ? [s] : [];
  const map: Record<string, string> = {
    full_sun: 'Sol directo',
    'full sun': 'Sol directo',
    part_shade: 'Media sombra',
    'part shade': 'Media sombra',
    'filtered shade': 'Luz filtrada',
    full_shade: 'Sombra',
    'full shade': 'Sombra',
  };
  const out = arr.map((item) => map[String(item).toLowerCase()] || String(item)).filter(Boolean);
  return out.length ? Array.from(new Set(out)).join(', ') : null;
}

export async function fetchFullBotanicalSpeciesSheet(params: {
  scientificName: string;
  commonName?: string | null;
  perenualId?: number;
  gbifKey?: number;
  inatTaxonId?: number;
  sourceHint?: string;
}): Promise<BotanicalSpeciesSheet> {
  const sciClean = params.scientificName.trim();
  const cacheKey = `sheet:${sciClean.toLowerCase()}:${params.perenualId || ''}:${params.gbifKey || ''}:${params.inatTaxonId || ''}`;
  const cached = readCache<BotanicalSpeciesSheet>(cacheKey);
  if (cached && (!navigator.onLine || Date.now() - new Date(cached.fetchedAt).getTime() < 1000 * 60 * 60 * 12)) {
    return cached;
  }

  // 1. Resolve GBIF Key via species/match if not known
  let resolvedGbifKey = params.gbifKey;
  let gbifMatchData: Record<string, unknown> | null = null;
  if (!resolvedGbifKey && sciClean) {
    try {
      const mRes = await postGardenApi<{ sourceUrl: string; data: Record<string, unknown> }>('/api/garden/gbif', {
        action: 'match',
        name: sciClean,
      });
      gbifMatchData = mRes.data;
      if (typeof mRes.data.usageKey === 'number') {
        resolvedGbifKey = mRes.data.usageKey;
      }
    } catch {
      // non-fatal
    }
  }

  // 2. Resolve iNaturalist Taxon ID if not known
  let resolvedInatId = params.inatTaxonId;
  if (!resolvedInatId && sciClean) {
    try {
      const iSearch = await postGardenApi<{ data: { results?: Array<Record<string, unknown>> } }>('/api/garden/inaturalist', {
        action: 'taxa-search',
        q: sciClean,
        perPage: 5,
      });
      const first = (iSearch.data?.results || [])[0];
      if (first && typeof first.id === 'number') {
        resolvedInatId = first.id;
      }
    } catch {
      // non-fatal
    }
  }

  // 3. Resolve Perenual ID if not known (best effort)
  let resolvedPerenualId = params.perenualId;
  if (!resolvedPerenualId && sciClean) {
    try {
      const pList = await postGardenApi<{ data: { data?: Array<Record<string, unknown>> } }>('/api/garden/perenual', {
        action: 'species-list',
        q: sciClean,
        page: 1,
      });
      const first = (pList.data?.data || [])[0];
      if (first && typeof first.id === 'number') {
        resolvedPerenualId = first.id;
      }
    } catch {
      // Perenual key might be missing or rate limited; handled gracefully
    }
  }

  // 4. Parallel fetches from all available authorities
  const [gbifDetailRes, inatDetailRes, perenualDetailRes, perenualCareRes] = await Promise.allSettled([
    resolvedGbifKey
      ? postGardenApi<{ sourceUrl: string; data: Record<string, unknown> }>('/api/garden/gbif', {
          action: 'detail',
          key: resolvedGbifKey,
        })
      : Promise.resolve(null),
    resolvedInatId
      ? postGardenApi<{ sourceUrl: string; data: Record<string, unknown> }>('/api/garden/inaturalist', {
          action: 'taxon-detail',
          id: resolvedInatId,
        })
      : Promise.resolve(null),
    resolvedPerenualId
      ? postGardenApi<{ sourceUrl: string; data: Record<string, unknown> }>('/api/garden/perenual', {
          action: 'species-details',
          id: resolvedPerenualId,
        })
      : Promise.resolve(null),
    resolvedPerenualId
      ? postGardenApi<{ sourceUrl: string; data: { data?: Array<Record<string, unknown>> } }>('/api/garden/perenual', {
          action: 'care-guide',
          species_id: resolvedPerenualId,
        })
      : Promise.resolve(null),
  ]);

  const gbifData = gbifDetailRes.status === 'fulfilled' && gbifDetailRes.value ? gbifDetailRes.value : null;
  const inatData = inatDetailRes.status === 'fulfilled' && inatDetailRes.value ? inatDetailRes.value : null;
  const perenualDetail = perenualDetailRes.status === 'fulfilled' && perenualDetailRes.value ? perenualDetailRes.value : null;
  const perenualCare = perenualCareRes.status === 'fulfilled' && perenualCareRes.value ? perenualCareRes.value : null;

  const rawExternalLinks: Array<{ label: string; url: string; source: string }> = [];

  if (gbifData) {
    rawExternalLinks.push({ label: 'Ver taxonomía en GBIF', url: gbifData.sourceUrl, source: 'GBIF' });
    recordSourceConsultation({
      sourceName: 'GBIF',
      sourceUrl: gbifData.sourceUrl,
      speciesId: sciClean,
      queriedTopic: `Ficha taxonómica completa (${sciClean})`,
      verificationStatus: 'Confirmada',
    });
  }
  if (inatData) {
    rawExternalLinks.push({ label: 'Ver observaciones en iNaturalist', url: inatData.sourceUrl, source: 'iNaturalist' });
    recordSourceConsultation({
      sourceName: 'iNaturalist',
      sourceUrl: inatData.sourceUrl,
      speciesId: sciClean,
      queriedTopic: `Observaciones e imágenes reales (${sciClean})`,
      verificationStatus: 'Confirmada',
    });
  }
  if (perenualDetail) {
    rawExternalLinks.push({ label: 'Ver ficha botánica en Perenual', url: perenualDetail.sourceUrl, source: 'Perenual' });
    recordSourceConsultation({
      sourceName: 'Perenual',
      sourceUrl: perenualDetail.sourceUrl,
      speciesId: String(resolvedPerenualId),
      queriedTopic: `Ficha de especie y características (${sciClean})`,
      verificationStatus: 'Confirmada',
    });
  }

  // Extract GBIF fields
  const gSpecies = (gbifData?.data?.species || gbifMatchData || {}) as Record<string, unknown>;
  const gSynonymsArr = Array.isArray((gbifData?.data?.synonyms as { results?: unknown[] })?.results)
    ? ((gbifData?.data?.synonyms as { results: Array<{ canonicalName?: string; scientificName?: string }> }).results)
    : [];
  const gVernacularArr = Array.isArray((gbifData?.data?.vernacularNames as { results?: unknown[] })?.results)
    ? ((gbifData?.data?.vernacularNames as { results: Array<{ vernacularName?: string; language?: string }> }).results)
    : [];
  const gOccObj = (gbifData?.data?.occurrences || {}) as { count?: number; results?: Array<{ country?: string }> };
  const sampleCountries = Array.from(
    new Set((gOccObj.results || []).map((o) => o.country).filter((c): c is string => Boolean(c)))
  ).slice(0, 8);

  // Extract iNaturalist fields
  const iTaxonWrap = (inatData?.data?.taxon as { results?: Array<Record<string, unknown>> } | undefined)?.results?.[0] || {};
  const iObsList = Array.isArray((inatData?.data?.observations as { results?: unknown[] })?.results)
    ? ((inatData?.data?.observations as { results: Array<Record<string, unknown>> }).results)
    : [];
  const iDefPhoto = (iTaxonWrap.default_photo || {}) as Record<string, unknown>;
  const photos: ObservationPhoto[] = [];

  if (typeof iDefPhoto.medium_url === 'string' && iDefPhoto.medium_url) {
    photos.push({
      url: iDefPhoto.medium_url,
      attribution: String(iDefPhoto.attribution || 'iNaturalist'),
      licenseCode: typeof iDefPhoto.license_code === 'string' ? iDefPhoto.license_code : null,
      placeGuess: null,
      observedOn: null,
      observationUrl: inatData?.sourceUrl || 'https://www.inaturalist.org/',
    });
  }

  for (const obs of iObsList) {
    const obsPhotos = Array.isArray(obs.photos) ? obs.photos : [];
    const ph = obsPhotos[0] as Record<string, unknown> | undefined;
    const rawUrl = typeof ph?.url === 'string' ? ph.url.replace('/square.', '/medium.') : '';
    if (rawUrl) {
      photos.push({
        url: rawUrl,
        attribution: String(ph?.attribution || (obs.user as { login?: string })?.login || 'iNaturalist observer'),
        licenseCode: typeof ph?.license_code === 'string' ? ph.license_code : null,
        placeGuess: typeof obs.place_guess === 'string' ? obs.place_guess : null,
        observedOn: typeof obs.observed_on === 'string' ? obs.observed_on : null,
        observationUrl: typeof obs.uri === 'string' ? obs.uri : `https://www.inaturalist.org/observations/${obs.id}`,
      });
    }
  }

  // Extract Perenual fields
  const p = (perenualDetail?.data || {}) as Record<string, unknown>;
  const pUrl = perenualDetail?.sourceUrl;
  const pDefImg = (p.default_image || {}) as Record<string, unknown>;
  const pImgUrl =
    (typeof pDefImg.regular_url === 'string' && pDefImg.regular_url) ||
    (typeof pDefImg.medium_url === 'string' && pDefImg.medium_url) ||
    null;

  if (pImgUrl && !photos.some((x) => x.url === pImgUrl)) {
    photos.unshift({
      url: pImgUrl,
      attribution: String(pDefImg.license_name || 'Perenual Botanical Database'),
      licenseCode: typeof pDefImg.license === 'number' ? String(pDefImg.license) : null,
      placeGuess: null,
      observedOn: null,
      observationUrl: pUrl || 'https://perenual.com/',
    });
  }

  // Extract Perenual Care Guide sections (watering, sunlight, pruning)
  const careSections = Array.isArray((perenualCare?.data?.data?.[0] as { section?: unknown[] } | undefined)?.section)
    ? ((perenualCare?.data?.data?.[0] as { section: Array<{ type?: string; description?: string }> }).section)
    : [];
  const careByType = (t: string) =>
    careSections.find((s) => (s.type || '').toLowerCase() === t.toLowerCase())?.description || null;

  const pDimensions = (p.dimensions || {}) as { min_value?: number; max_value?: number; unit?: string };
  const heightStr =
    typeof pDimensions.min_value === 'number' || typeof pDimensions.max_value === 'number'
      ? `${pDimensions.min_value ?? '?'} - ${pDimensions.max_value ?? '?'} ${pDimensions.unit || 'ft'}`
      : null;

  const taxonomyParts = [
    gSpecies.kingdom ? `Reino: ${gSpecies.kingdom}` : '',
    gSpecies.phylum ? `Filo: ${gSpecies.phylum}` : '',
    gSpecies.class ? `Clase: ${gSpecies.class}` : '',
    gSpecies.order ? `Orden: ${gSpecies.order}` : '',
    gSpecies.family ? `Familia: ${gSpecies.family}` : '',
    gSpecies.genus ? `Género: ${gSpecies.genus}` : '',
  ].filter(Boolean);

  const esVernaculars = gVernacularArr
    .filter((v) => v.language === 'spa' || v.language === 'es')
    .map((v) => v.vernacularName)
    .filter(Boolean);
  const resolvedCommon =
    params.commonName ||
    (typeof iTaxonWrap.preferred_common_name === 'string' && iTaxonWrap.preferred_common_name) ||
    (typeof p.common_name === 'string' && p.common_name) ||
    esVernaculars[0] ||
    (gVernacularArr[0]?.vernacularName ?? null);

  const wateringGuide = careByType('watering') || translatePerenualWatering(typeof p.watering === 'string' ? p.watering : undefined);
  const sunlightGuide = careByType('sunlight') || translatePerenualSunlight(p.sunlight);
  const pruningGuide =
    careByType('pruning') ||
    (Array.isArray(p.pruning_month) && p.pruning_month.length
      ? `Meses documentados (hemisferio ref. fuente): ${p.pruning_month.join(', ')}`
      : null);

  const sheet: BotanicalSpeciesSheet = {
    id: `${sciClean.toLowerCase().replace(/\s+/g, '_')}`,
    queryKey: cacheKey,
    primaryCommonName: resolvedCommon || sciClean,
    scientificName: String(gSpecies.canonicalName || p.scientific_name || iTaxonWrap.name || sciClean),
    perenualId: resolvedPerenualId,
    gbifKey: resolvedGbifKey,
    inatTaxonId: resolvedInatId,
    mainImageUrl: photos[0]?.url || null,
    mainImageAttribution: photos[0]?.attribution,
    photos: photos.slice(0, 10),
    observationsCount: typeof iTaxonWrap.observations_count === 'number' ? iTaxonWrap.observations_count : null,
    gbifOccurrenceCount: typeof gOccObj.count === 'number' ? gOccObj.count : null,
    sampleCountries,
    identificacion: {
      nombreComun: resolvedCommon
        ? fieldFrom(
            resolvedCommon,
            typeof iTaxonWrap.preferred_common_name === 'string'
              ? 'iNaturalist'
              : typeof p.common_name === 'string'
              ? 'Perenual'
              : 'GBIF',
            inatData?.sourceUrl || pUrl || gbifData?.sourceUrl
          )
        : emptyField(),
      nombreCientifico: fieldFrom(
        gSpecies.canonicalName || p.scientific_name || iTaxonWrap.name || sciClean,
        gbifData ? 'GBIF' : iNaturalistNameOr(inatData, perenualDetail),
        gbifData?.sourceUrl || inatData?.sourceUrl || pUrl
      ),
      familia: fieldFrom(gSpecies.family || p.family, gSpecies.family ? 'GBIF' : 'Perenual', gbifData?.sourceUrl || pUrl),
      genero: fieldFrom(gSpecies.genus, 'GBIF', gbifData?.sourceUrl),
      origen: fieldFrom(p.origin, 'Perenual', pUrl),
      sinonimos: fieldFrom(
        gSynonymsArr.map((s) => s.canonicalName || s.scientificName).filter(Boolean).slice(0, 8),
        'GBIF',
        gbifData?.sourceUrl
      ),
      clasificacionTaxonomica: fieldFrom(taxonomyParts.length ? taxonomyParts.join(' > ') : null, 'GBIF', gbifData?.sourceUrl),
      fuenteIdentificacion: fieldFrom(
        params.sourceHint || [gbifData ? 'GBIF' : '', inatData ? 'iNaturalist' : '', perenualDetail ? 'Perenual' : ''].filter(Boolean).join(' + '),
        'Registro de consulta',
        gbifData?.sourceUrl || inatData?.sourceUrl || pUrl
      ),
    },
    caracteristicas: {
      tipoPlanta: fieldFrom(p.type, 'Perenual', pUrl),
      altura: fieldFrom(heightStr, 'Perenual', pUrl),
      anchura: emptyField(), // Perenual v2 species details usually omits spread width cleanly
      tipoFollaje: fieldFrom(
        p.deciduous === true ? 'Caduca (decidua)' : p.evergreen === true ? 'Perenne (siempreverde)' : null,
        'Perenual',
        pUrl
      ),
      colorHojas: fieldFrom(p.leaf_color, 'Perenual', pUrl),
      colorFlores: fieldFrom(p.flower_color, 'Perenual', pUrl),
      epocaFloracion: fieldFrom(p.flowering_season, 'Perenual', pUrl),
      fructificacion: fieldFrom(
        p.fruits === true ? `Sí${p.fruiting_season ? ` (${p.fruiting_season})` : ''}` : p.fruits === false ? 'No ornamental / sin fruto destacado' : null,
        'Perenual',
        pUrl
      ),
      velocidadCrecimiento: fieldFrom(p.growth_rate, 'Perenual', pUrl),
      cicloVida: fieldFrom(p.cycle, 'Perenual', pUrl),
    },
    cuidados: {
      exposicionSolar: fieldFrom(sunlightGuide, perenualCare ? 'Perenual Care Guide' : 'Perenual', pUrl),
      riego: fieldFrom(
        wateringGuide
          ? `${wateringGuide}${
              (p.watering_general_benchmark as { value?: string; unit?: string } | undefined)?.value
                ? ` · Ref. ${(p.watering_general_benchmark as { value?: string; unit?: string }).value} ${
                    (p.watering_general_benchmark as { unit?: string }).unit || ''
                  }`
                : ''
            }`
          : null,
        perenualCare ? 'Perenual Care Guide' : 'Perenual',
        pUrl
      ),
      humedad: emptyField(),
      temperatura: fieldFrom(
        (p.hardiness as { min?: string; max?: string } | undefined)?.min
          ? `Zonas USDA ${(p.hardiness as { min?: string; max?: string }).min} a ${(p.hardiness as { max?: string }).max}`
          : null,
        'Perenual',
        pUrl
      ),
      suelo: fieldFrom(p.soil, 'Perenual', pUrl),
      drenaje: emptyField(),
      fertilizacion: emptyField(),
      poda: fieldFrom(pruningGuide, perenualCare ? 'Perenual Care Guide' : 'Perenual', pUrl),
      trasplante: emptyField(),
      reproduccion: fieldFrom(p.propagation, 'Perenual', pUrl),
    },
    ubicacion: {
      interior: fieldFrom(typeof p.indoor === 'boolean' ? p.indoor : null, 'Perenual', pUrl),
      exterior: fieldFrom(typeof p.indoor === 'boolean' ? !p.indoor : null, 'Perenual', pUrl),
      jardines: fieldFrom(p.attracts || p.type ? 'Apta según exposición solar documentada' : null, 'Perenual', pUrl),
      patios: emptyField(),
      terrazas: emptyField(),
      balcones: emptyField(),
      macetas: fieldFrom(typeof p.indoor === 'boolean' && p.indoor ? 'Sí (apta en interior/maceta)' : null, 'Perenual', pUrl),
      canteros: emptyField(),
      cercosVivos: emptyField(),
    },
    rawExternalLinks,
    fetchedAt: new Date().toISOString(),
  };

  writeCache(cacheKey, sheet, 1000 * 60 * 60 * 24 * 7);
  return sheet;
}

function iNaturalistNameOr(inat: unknown, perenual: unknown): string {
  if (inat) return 'iNaturalist';
  if (perenual) return 'Perenual';
  return 'Consulta externa';
}

export async function fetchSimilarPlantsForSpecies(sheet: BotanicalSpeciesSheet): Promise<SimilarPlantCandidate[]> {
  const results: SimilarPlantCandidate[] = [];
  const seen = new Set<string>([sheet.scientificName.toLowerCase()]);

  // 1. Botanical kinship via GBIF (same genus or same family)
  try {
    const genusName = sheet.identificacion.genero.value;
    const familyName = sheet.identificacion.familia.value;
    const queryTerm = genusName || familyName;
    if (queryTerm) {
      const gbifSim = await postGardenApi<{ sourceUrl: string; data: { results?: Array<Record<string, unknown>> } }>(
        '/api/garden/gbif',
        { action: 'search', q: queryTerm, limit: 12 }
      );
      const rows = Array.isArray(gbifSim.data?.results) ? gbifSim.data.results : [];
      for (const r of rows) {
        const sci = String(r.canonicalName || r.scientificName || '').trim();
        if (!sci || seen.has(sci.toLowerCase())) continue;
        seen.add(sci.toLowerCase());
        const gKey = typeof r.key === 'number' ? r.key : undefined;
        const rFam = typeof r.family === 'string' ? r.family : null;
        const rGen = typeof r.genus === 'string' ? r.genus : null;
        results.push({
          key: sci.toLowerCase(),
          scientificName: sci,
          commonName: null,
          family: rFam,
          genus: rGen,
          imageUrl: null,
          similarityKind: 'parentesco_botanico',
          similarityReason:
            rGen && genusName && rGen === genusName
              ? `Mismo género (${genusName})`
              : `Misma familia (${rFam || familyName || 'botánica'})`,
          sunlight: null,
          watering: null,
          cycle: null,
          growthRate: null,
          leafColor: null,
          height: null,
          soil: null,
          ornamentalUse: null,
          gbifKey: gKey,
          sourceName: 'GBIF',
          sourceUrl: gKey ? `https://www.gbif.org/species/${gKey}` : gbifSim.sourceUrl,
        });
        if (results.length >= 6) break;
      }
    }
  } catch {
    // non-fatal
  }

  // 2. Trait-based similar plants via Perenual (same sunlight / watering attributes)
  try {
    const rawSun = sheet.cuidados.exposicionSolar.value?.toLowerCase() || '';
    const sunParam = rawSun.includes('sol') ? 'full_sun' : rawSun.includes('media') ? 'part_shade' : rawSun.includes('sombra') ? 'full_shade' : '';
    const rawWater = sheet.cuidados.riego.value?.toLowerCase() || '';
    const waterParam = rawWater.includes('frecuente') ? 'frequent' : rawWater.includes('bajo') ? 'minimum' : rawWater.includes('moderado') ? 'average' : '';

    if (sunParam || waterParam) {
      const pSim = await postGardenApi<{ sourceUrl: string; data: { data?: Array<Record<string, unknown>> } }>(
        '/api/garden/perenual',
        {
          action: 'species-list',
          page: 1,
          ...(sunParam ? { sunlight: sunParam } : {}),
          ...(waterParam ? { watering: waterParam } : {}),
        }
      );
      const rows = Array.isArray(pSim.data?.data) ? pSim.data.data : [];
      for (const r of rows) {
        const sciArr = Array.isArray(r.scientific_name) ? r.scientific_name : [];
        const sci = String(sciArr[0] || r.scientific_name || r.common_name || '').trim();
        if (!sci || seen.has(sci.toLowerCase())) continue;
        seen.add(sci.toLowerCase());
        const defImg = (r.default_image || {}) as Record<string, unknown>;
        const imgUrl = (typeof defImg.medium_url === 'string' && defImg.medium_url) || (typeof defImg.thumbnail === 'string' && defImg.thumbnail) || null;
        const pid = typeof r.id === 'number' ? r.id : undefined;

        results.push({
          key: sci.toLowerCase(),
          scientificName: sci,
          commonName: typeof r.common_name === 'string' ? r.common_name : null,
          family: typeof r.family === 'string' ? r.family : null,
          genus: sci.split(' ')[0] || null,
          imageUrl: imgUrl,
          similarityKind: 'rasgos_similares',
          similarityReason: `Requerimientos equivalentes (${translatePerenualSunlight(r.sunlight) || 'luz'} / ${
            translatePerenualWatering(typeof r.watering === 'string' ? r.watering : undefined) || 'riego'
          })`,
          sunlight: translatePerenualSunlight(r.sunlight),
          watering: translatePerenualWatering(typeof r.watering === 'string' ? r.watering : undefined),
          cycle: typeof r.cycle === 'string' ? r.cycle : null,
          growthRate: null,
          leafColor: null,
          height: null,
          soil: null,
          ornamentalUse: null,
          perenualId: pid,
          sourceName: 'Perenual',
          sourceUrl: pid ? `https://perenual.com/plant-species-database-search-finder/species/${pid}` : pSim.sourceUrl,
        });
        if (results.length >= 12) break;
      }
    }
  } catch {
    // Perenual key might not be set
  }

  // Enrich GBIF kinship photos from iNaturalist (real CC photographs) for top 4 without imageUrl
  await Promise.allSettled(
    results
      .filter((r) => !r.imageUrl)
      .slice(0, 4)
      .map(async (item) => {
        try {
          const iRes = await postGardenApi<{ data: { results?: Array<Record<string, unknown>> } }>('/api/garden/inaturalist', {
            action: 'taxa-search',
            q: item.scientificName,
            perPage: 1,
          });
          const first = (iRes.data?.results || [])[0];
          const dp = (first?.default_photo || {}) as Record<string, unknown>;
          if (typeof dp.medium_url === 'string') {
            item.imageUrl = dp.medium_url;
          }
          if (typeof first?.id === 'number') {
            item.inatTaxonId = first.id;
          }
          if (!item.commonName && typeof first?.preferred_common_name === 'string') {
            item.commonName = first.preferred_common_name;
          }
        } catch {
          // ignore
        }
      })
  );

  return results;
}

export async function searchPerenualPests(queryText: string): Promise<{
  items: PerenualPestItem[];
  sourceUrl: string;
  available: boolean;
  error?: string;
}> {
  try {
    const res = await postGardenApi<{ sourceUrl: string; data: { data?: PerenualPestItem[] } }>('/api/garden/perenual', {
      action: 'pest-disease',
      q: queryText.trim() || undefined,
      page: 1,
    });
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    recordSourceConsultation({
      sourceName: 'Perenual',
      sourceUrl: res.sourceUrl,
      queriedTopic: `Consulta fitosanitaria: "${queryText || 'catálogo general'}" (${items.length} registros)`,
      verificationStatus: 'Confirmada',
    });
    return { items, sourceUrl: res.sourceUrl, available: true };
  } catch (err) {
    return {
      items: [],
      sourceUrl: 'https://perenual.com/plant-pest-disease-search-finder',
      available: false,
      error: err instanceof Error ? err.message : 'Perenual no disponible',
    };
  }
}

export async function fetchWeatherForecast(loc: GardenLocationSetting): Promise<WeatherForecastData> {
  const cacheKey = `weather:${loc.latitude.toFixed(3)},${loc.longitude.toFixed(3)}`;
  const cached = readCache<WeatherForecastData>(cacheKey);
  if (cached && (!navigator.onLine || Date.now() - new Date(cached.fetchedAt).getTime() < 1000 * 60 * 90)) {
    return cached;
  }

  const res = await postGardenApi<{ sourceUrl: string; data: Record<string, unknown> }>('/api/garden/weather', {
    action: 'forecast',
    lat: loc.latitude,
    lon: loc.longitude,
  });

  const d = res.data || {};
  const curr = (d.current || {}) as Record<string, unknown>;
  const daily = (d.daily || {}) as Record<string, unknown>;
  const dates = Array.isArray(daily.time) ? (daily.time as string[]) : [];
  const codes = Array.isArray(daily.weather_code) ? (daily.weather_code as number[]) : [];
  const tMax = Array.isArray(daily.temperature_2m_max) ? (daily.temperature_2m_max as number[]) : [];
  const tMin = Array.isArray(daily.temperature_2m_min) ? (daily.temperature_2m_min as number[]) : [];
  const pSum = Array.isArray(daily.precipitation_sum) ? (daily.precipitation_sum as number[]) : [];
  const pProb = Array.isArray(daily.precipitation_probability_max) ? (daily.precipitation_probability_max as number[]) : [];
  const wMax = Array.isArray(daily.wind_speed_10m_max) ? (daily.wind_speed_10m_max as number[]) : [];

  const forecast: WeatherForecastData = {
    locationName: loc.name,
    latitude: loc.latitude,
    longitude: loc.longitude,
    timezone: String(d.timezone || 'America/Argentina/Buenos_Aires'),
    fetchedAt: new Date().toISOString(),
    current: {
      temperature: Number(curr.temperature_2m ?? 0),
      humidity: Number(curr.relative_humidity_2m ?? 0),
      precipitation: Number(curr.precipitation ?? 0),
      rain: Number(curr.rain ?? 0),
      windSpeed: Number(curr.wind_speed_10m ?? 0),
      weatherCode: Number(curr.weather_code ?? 0),
    },
    daily: dates.map((date, idx) => ({
      date,
      weatherCode: Number(codes[idx] ?? 0),
      tempMax: Number(tMax[idx] ?? 0),
      tempMin: Number(tMin[idx] ?? 0),
      precipitationSum: Number(pSum[idx] ?? 0),
      precipitationProb: Number(pProb[idx] ?? 0),
      windMax: Number(wMax[idx] ?? 0),
    })),
    sourceUrl: res.sourceUrl || 'https://open-meteo.com/',
  };

  recordSourceConsultation({
    sourceName: 'Open-Meteo',
    sourceUrl: forecast.sourceUrl,
    queriedTopic: `Pronóstico meteorológico (${loc.name})`,
    verificationStatus: 'Confirmada',
  });

  writeCache(cacheKey, forecast, 1000 * 60 * 90);
  return forecast;
}

export async function searchWeatherLocations(queryText: string): Promise<Array<GardenLocationSetting & { country?: string; admin1?: string }>> {
  const res = await postGardenApi<{ data: { results?: Array<Record<string, unknown>> } }>('/api/garden/weather', {
    action: 'geocode',
    q: queryText.trim(),
  });
  const rows = Array.isArray(res.data?.results) ? res.data.results : [];
  return rows.map((r) => ({
    name: `${r.name}${r.admin1 ? `, ${r.admin1}` : ''}${r.country ? `, ${r.country}` : ''}`,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    country: typeof r.country === 'string' ? r.country : undefined,
    admin1: typeof r.admin1 === 'string' ? r.admin1 : undefined,
  }));
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Despejado';
  if (code <= 3) return 'Parcialmente nublado';
  if (code <= 48) return 'Niebla / neblina';
  if (code <= 57) return 'Llovizna';
  if (code <= 67) return 'Lluvia';
  if (code <= 77) return 'Nieve / granizo fino';
  if (code <= 82) return 'Chaparrones';
  if (code >= 95) return 'Tormenta eléctrica';
  return 'Variable';
}
