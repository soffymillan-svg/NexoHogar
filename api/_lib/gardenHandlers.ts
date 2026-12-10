export interface GardenHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

const REQUEST_TIMEOUT_MS = 18_000;
const USER_AGENT = 'NexoHogarBotanicalExplorer/1.0 (+https://nexohogar.app)';

async function fetchJsonWithTimeout(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    let data: unknown = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { rawText: text.slice(0, 500) };
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function handleGardenStatusRequest(): GardenHandlerResult {
  return {
    status: 200,
    body: {
      plantnetConfigured: Boolean(process.env.PLANTNET_API_KEY?.trim()),
      perenualConfigured: Boolean(process.env.PERENUAL_API_KEY?.trim()),
      gbifConfigured: true,
      inaturalistConfigured: true,
      openMeteoConfigured: true,
      checkedAt: new Date().toISOString(),
    },
  };
}

export async function handlePlantNetIdentifyRequest(rawBody: unknown): Promise<GardenHandlerResult> {
  const apiKey = process.env.PLANTNET_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        code: 'API_KEY_MISSING',
        missingKey: 'PLANTNET_API_KEY',
        setupUrl: 'https://my.plantnet.org/',
        error:
          'Pl@ntNet requiere configurar la variable de entorno PLANTNET_API_KEY en el servidor para identificar fotografías.',
      },
    };
  }

  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      images?: unknown;
      project?: unknown;
    };

    const allowedProjects = new Set([
      'all',
      'weurope',
      'canada',
      'the-plant-list',
      'useful',
      'k-world-flora',
      'south-america',
    ]);
    const requestedProject = cleanStr(body.project, 40) || 'all';
    const project = allowedProjects.has(requestedProject) ? requestedProject : 'all';

    if (!Array.isArray(body.images) || body.images.length === 0 || body.images.length > 5) {
      return {
        status: 400,
        body: { error: 'Debes enviar entre 1 y 5 fotografías válidas.' },
      };
    }

    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const allowedOrgans = new Set(['leaf', 'flower', 'fruit', 'bark', 'auto']);

    const formData = new FormData();
    let validCount = 0;

    for (let i = 0; i < body.images.length; i += 1) {
      const item = body.images[i] as { imageBase64?: unknown; mimeType?: unknown; organ?: unknown };
      const mime = cleanStr(item?.mimeType, 40);
      const b64Raw = typeof item?.imageBase64 === 'string' ? item.imageBase64 : '';
      const b64 = b64Raw.replace(/^data:[^;]+;base64,/, '').trim();
      const organ = cleanStr(item?.organ, 20);

      if (!allowedMimes.has(mime) || b64.length < 32 || b64.length > 7_000_000) {
        return {
          status: 400,
          body: { error: `La fotografía #${i + 1} tiene un formato no soportado o supera el tamaño permitido.` },
        };
      }

      const buffer = Buffer.from(b64, 'base64');
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const blob = new Blob([buffer], { type: mime });
      formData.append('images', blob, `plant_${i + 1}.${ext}`);
      formData.append('organs', allowedOrgans.has(organ) ? organ : 'auto');
      validCount += 1;
    }

    if (validCount === 0) {
      return { status: 400, body: { error: 'No se recibieron imágenes válidas.' } };
    }

    const endpoint = `https://my-api.plantnet.org/v2/identify/${encodeURIComponent(project)}?api-key=${encodeURIComponent(
      apiKey
    )}&include-related-images=true&lang=es&nb-results=5`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
        },
      });
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      payload = { rawText: text.slice(0, 500) };
    }

    if (res.status === 404) {
      return {
        status: 200,
        body: {
          source: 'Pl@ntNet',
          sourceUrl: 'https://identify.plantnet.org/',
          notFound: true,
          results: [],
          message: 'Pl@ntNet no encontró ninguna especie coincidente para estas fotografías.',
          queriedAt: new Date().toISOString(),
        },
      };
    }

    if (!res.ok) {
      const apiMsg = typeof payload.message === 'string' ? payload.message : `Pl@ntNet respondió HTTP ${res.status}.`;
      return {
        status: res.status === 401 || res.status === 403 ? res.status : res.status === 429 ? 429 : 502,
        body: {
          error: apiMsg,
          source: 'Pl@ntNet',
          status: res.status,
        },
      };
    }

    const rawResults = Array.isArray(payload.results) ? payload.results : [];
    const results = rawResults
      .slice(0, 5)
      .map((r: unknown) => {
        const rec = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
        const species = (rec.species && typeof rec.species === 'object' ? rec.species : {}) as Record<string, unknown>;
        const familyObj = (species.family && typeof species.family === 'object' ? species.family : {}) as Record<
          string,
          unknown
        >;
        const genusObj = (species.genus && typeof species.genus === 'object' ? species.genus : {}) as Record<
          string,
          unknown
        >;
        const gbifObj = (rec.gbif && typeof rec.gbif === 'object' ? rec.gbif : {}) as Record<string, unknown>;
        const powoObj = (rec.powo && typeof rec.powo === 'object' ? rec.powo : {}) as Record<string, unknown>;
        const rawImgs = Array.isArray(rec.images) ? rec.images : [];
        const images = rawImgs
          .map((img: unknown) => {
            const im = (img && typeof img === 'object' ? img : {}) as Record<string, unknown>;
            const urlObj = (im.url && typeof im.url === 'object' ? im.url : {}) as Record<string, unknown>;
            const url =
              cleanStr(urlObj.m, 500) || cleanStr(urlObj.s, 500) || cleanStr(urlObj.o, 500) || '';
            return {
              url,
              organ: cleanStr(im.organ, 30),
              author: cleanStr(im.author, 120),
              license: cleanStr(im.license, 60),
            };
          })
          .filter((im) => Boolean(im.url));

        const score = typeof rec.score === 'number' ? rec.score : 0;
        const sciName = cleanStr(species.scientificNameWithoutAuthor, 160) || cleanStr(species.scientificName, 180);
        return {
          score,
          scorePercent: Math.round(score * 1000) / 10,
          scientificName: sciName,
          scientificNameFull: cleanStr(species.scientificName, 200),
          commonNames: Array.isArray(species.commonNames)
            ? species.commonNames.filter((c): c is string => typeof c === 'string').slice(0, 8)
            : [],
          family: cleanStr(familyObj.scientificNameWithoutAuthor, 100) || cleanStr(familyObj.scientificName, 100),
          genus: cleanStr(genusObj.scientificNameWithoutAuthor, 100) || cleanStr(genusObj.scientificName, 100),
          gbifId: cleanStr(gbifObj.id, 40) || undefined,
          powoId: cleanStr(powoObj.id, 60) || undefined,
          images,
          source: 'Pl@ntNet',
          sourceUrl: cleanStr(gbifObj.id, 40)
            ? `https://www.gbif.org/species/${cleanStr(gbifObj.id, 40)}`
            : `https://identify.plantnet.org/k-world-flora/species/${encodeURIComponent(sciName)}/data`,
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      status: 200,
      body: {
        source: 'Pl@ntNet',
        sourceUrl: 'https://identify.plantnet.org/',
        bestMatch: cleanStr(payload.bestMatch, 180),
        remainingIdentificationRequests:
          typeof payload.remainingIdentificationRequests === 'number' ? payload.remainingIdentificationRequests : undefined,
        results,
        queriedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error('Error en /api/garden/identify:', err);
    return {
      status: 502,
      body: { error: err instanceof Error ? err.message : 'Error al conectar con Pl@ntNet.' },
    };
  }
}

export async function handlePerenualProxyRequest(rawParams: unknown): Promise<GardenHandlerResult> {
  const apiKey = process.env.PERENUAL_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        code: 'API_KEY_MISSING',
        missingKey: 'PERENUAL_API_KEY',
        setupUrl: 'https://perenual.com/docs/api',
        error:
          'Perenual requiere configurar la variable de entorno PERENUAL_API_KEY en el servidor para consultar fichas detalladas, guías de cuidado y plagas.',
      },
    };
  }

  try {
    const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as Record<string, unknown>;
    const action = cleanStr(params.action, 40) || 'species-list';

    let targetUrl = '';
    let publicRefUrl = 'https://perenual.com/plant-species-database-search-finder';

    if (action === 'species-list') {
      const qs = new URLSearchParams({ key: apiKey });
      const q = cleanStr(params.q, 120);
      if (q) qs.set('q', q);
      const page = cleanNum(params.page, 1, 1, 100);
      qs.set('page', String(page));

      const sunlight = cleanStr(params.sunlight, 40);
      const watering = cleanStr(params.watering, 30);
      const cycle = cleanStr(params.cycle, 30);
      const indoor = cleanStr(params.indoor, 10);
      const edible = cleanStr(params.edible, 10);
      if (sunlight) qs.set('sunlight', sunlight);
      if (watering) qs.set('watering', watering);
      if (cycle) qs.set('cycle', cycle);
      if (indoor === '1' || indoor === '0') qs.set('indoor', indoor);
      if (edible === '1' || edible === '0') qs.set('edible', edible);

      targetUrl = `https://perenual.com/api/v2/species-list?${qs.toString()}`;
      publicRefUrl = q
        ? `https://perenual.com/plant-species-database-search-finder?q=${encodeURIComponent(q)}`
        : 'https://perenual.com/plant-species-database-search-finder';
    } else if (action === 'species-details') {
      const id = cleanNum(params.id, 0, 1, 9_999_999);
      if (!id) {
        return { status: 400, body: { error: 'ID de especie Perenual inválido.' } };
      }
      targetUrl = `https://perenual.com/api/v2/species/details/${Math.floor(id)}?key=${encodeURIComponent(apiKey)}`;
      publicRefUrl = `https://perenual.com/plant-species-database-search-finder/species/${Math.floor(id)}`;
    } else if (action === 'care-guide') {
      const qs = new URLSearchParams({ key: apiKey });
      const speciesId = cleanNum(params.species_id, 0, 1, 9_999_999);
      const q = cleanStr(params.q, 120);
      if (speciesId) qs.set('species_id', String(Math.floor(speciesId)));
      else if (q) qs.set('q', q);
      targetUrl = `https://perenual.com/api/species-care-guide-list?${qs.toString()}`;
      publicRefUrl = 'https://perenual.com/docs/api';
    } else if (action === 'pest-disease') {
      const qs = new URLSearchParams({ key: apiKey });
      const q = cleanStr(params.q, 120);
      const page = cleanNum(params.page, 1, 1, 50);
      if (q) qs.set('q', q);
      qs.set('page', String(page));
      targetUrl = `https://perenual.com/api/pest-disease-list?${qs.toString()}`;
      publicRefUrl = 'https://perenual.com/plant-pest-disease-search-finder';
    } else {
      return { status: 400, body: { error: 'Acción Perenual no permitida.' } };
    }

    const res = await fetchJsonWithTimeout(targetUrl);
    if (!res.ok) {
      return {
        status: res.status === 429 ? 429 : res.status === 401 || res.status === 403 ? res.status : 502,
        body: {
          error: `Perenual respondió HTTP ${res.status}`,
          source: 'Perenual',
          details: res.data,
        },
      };
    }

    return {
      status: 200,
      body: {
        source: 'Perenual',
        sourceUrl: publicRefUrl,
        action,
        data: res.data,
        queriedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error('Error en /api/garden/perenual:', err);
    return { status: 502, body: { error: err instanceof Error ? err.message : 'Error al consultar Perenual.' } };
  }
}

export async function handleGbifProxyRequest(rawParams: unknown): Promise<GardenHandlerResult> {
  try {
    const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as Record<string, unknown>;
    const action = cleanStr(params.action, 40) || 'search';

    if (action === 'match') {
      const name = cleanStr(params.name, 160);
      if (!name) return { status: 400, body: { error: 'Debes indicar un nombre científico para verificar en GBIF.' } };
      const url = `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(name)}&verbose=true`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) return { status: 502, body: { error: `GBIF match HTTP ${res.status}` } };
      const dataObj = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>;
      const usageKey = typeof dataObj.usageKey === 'number' ? dataObj.usageKey : undefined;
      return {
        status: 200,
        body: {
          source: 'GBIF',
          sourceUrl: usageKey ? `https://www.gbif.org/species/${usageKey}` : url,
          data: res.data,
          queriedAt: new Date().toISOString(),
        },
      };
    }

    if (action === 'search') {
      const q = cleanStr(params.q, 140);
      const higherTaxonKey = cleanNum(params.higherTaxonKey, 0, 1, 999_999_999);
      const limit = Math.floor(cleanNum(params.limit, 12, 1, 30));
      const qs = new URLSearchParams({
        datasetKey: 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c', // GBIF Backbone Taxonomy
        rank: 'SPECIES',
        status: 'ACCEPTED',
        limit: String(limit),
      });
      if (q) qs.set('q', q);
      if (higherTaxonKey) qs.set('highertaxonKey', String(Math.floor(higherTaxonKey)));
      if (!q && !higherTaxonKey) {
        return { status: 400, body: { error: 'Se requiere término de búsqueda o higherTaxonKey.' } };
      }
      const url = `https://api.gbif.org/v1/species/search?${qs.toString()}`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) return { status: 502, body: { error: `GBIF search HTTP ${res.status}` } };
      return {
        status: 200,
        body: {
          source: 'GBIF',
          sourceUrl: q ? `https://www.gbif.org/species/search?q=${encodeURIComponent(q)}` : 'https://www.gbif.org/',
          data: res.data,
          queriedAt: new Date().toISOString(),
        },
      };
    }

    if (action === 'detail') {
      const key = Math.floor(cleanNum(params.key, 0, 1, 999_999_999));
      if (!key) return { status: 400, body: { error: 'TaxonKey GBIF inválido.' } };
      const [detailRes, synRes, vernRes, occRes] = await Promise.allSettled([
        fetchJsonWithTimeout(`https://api.gbif.org/v1/species/${key}`),
        fetchJsonWithTimeout(`https://api.gbif.org/v1/species/${key}/synonyms?limit=15`),
        fetchJsonWithTimeout(`https://api.gbif.org/v1/species/${key}/vernacularNames?limit=25`),
        fetchJsonWithTimeout(`https://api.gbif.org/v1/occurrence/search?taxonKey=${key}&limit=10`),
      ]);
      const detail = detailRes.status === 'fulfilled' && detailRes.value.ok ? detailRes.value.data : null;
      if (!detail) return { status: 502, body: { error: 'No se pudo obtener la ficha taxonómica en GBIF.' } };
      return {
        status: 200,
        body: {
          source: 'GBIF',
          sourceUrl: `https://www.gbif.org/species/${key}`,
          data: {
            species: detail,
            synonyms: synRes.status === 'fulfilled' && synRes.value.ok ? synRes.value.data : { results: [] },
            vernacularNames: vernRes.status === 'fulfilled' && vernRes.value.ok ? vernRes.value.data : { results: [] },
            occurrences: occRes.status === 'fulfilled' && occRes.value.ok ? occRes.value.data : { results: [], count: 0 },
          },
          queriedAt: new Date().toISOString(),
        },
      };
    }

    return { status: 400, body: { error: 'Acción GBIF no permitida.' } };
  } catch (err) {
    console.error('Error en /api/garden/gbif:', err);
    return { status: 502, body: { error: err instanceof Error ? err.message : 'Error al consultar GBIF.' } };
  }
}

export async function handleINaturalistProxyRequest(rawParams: unknown): Promise<GardenHandlerResult> {
  try {
    const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as Record<string, unknown>;
    const action = cleanStr(params.action, 40) || 'taxa-search';

    if (action === 'taxa-search') {
      const q = cleanStr(params.q, 140);
      if (!q) return { status: 400, body: { error: 'Indica el nombre de la planta a buscar en iNaturalist.' } };
      const perPage = Math.floor(cleanNum(params.perPage, 12, 1, 24));
      // iconic_taxa=Plantae ensures botanical results
      const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(
        q
      )}&taxon_id=47126&locale=es&per_page=${perPage}&is_active=true`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) return { status: 502, body: { error: `iNaturalist HTTP ${res.status}` } };
      return {
        status: 200,
        body: {
          source: 'iNaturalist',
          sourceUrl: `https://www.inaturalist.org/search?q=${encodeURIComponent(q)}`,
          data: res.data,
          queriedAt: new Date().toISOString(),
        },
      };
    }

    if (action === 'taxon-detail') {
      const id = Math.floor(cleanNum(params.id, 0, 1, 999_999_999));
      if (!id) return { status: 400, body: { error: 'ID de taxón iNaturalist inválido.' } };
      const [taxonRes, obsRes] = await Promise.allSettled([
        fetchJsonWithTimeout(`https://api.inaturalist.org/v1/taxa/${id}?locale=es`),
        fetchJsonWithTimeout(
          `https://api.inaturalist.org/v1/observations?taxon_id=${id}&photos=true&quality_grade=research&per_page=10&locale=es`
        ),
      ]);
      const taxonData = taxonRes.status === 'fulfilled' && taxonRes.value.ok ? taxonRes.value.data : null;
      if (!taxonData) return { status: 502, body: { error: 'No se pudo obtener el taxón en iNaturalist.' } };
      return {
        status: 200,
        body: {
          source: 'iNaturalist',
          sourceUrl: `https://www.inaturalist.org/taxa/${id}`,
          data: {
            taxon: taxonData,
            observations: obsRes.status === 'fulfilled' && obsRes.value.ok ? obsRes.value.data : { results: [] },
          },
          queriedAt: new Date().toISOString(),
        },
      };
    }

    if (action === 'observations') {
      const taxonId = Math.floor(cleanNum(params.taxonId, 0, 0, 999_999_999));
      const q = cleanStr(params.q, 140);
      const lat = cleanStr(params.lat, 30);
      const lng = cleanStr(params.lng, 30);
      const qs = new URLSearchParams({
        photos: 'true',
        quality_grade: 'research',
        per_page: '12',
        locale: 'es',
        iconic_taxa: 'Plantae',
      });
      if (taxonId) qs.set('taxon_id', String(taxonId));
      else if (q) qs.set('q', q);
      if (lat && lng && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
        qs.set('lat', lat);
        qs.set('lng', lng);
        qs.set('radius', '120');
      }
      const url = `https://api.inaturalist.org/v1/observations?${qs.toString()}`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) return { status: 502, body: { error: `iNaturalist observations HTTP ${res.status}` } };
      return {
        status: 200,
        body: {
          source: 'iNaturalist',
          sourceUrl: taxonId
            ? `https://www.inaturalist.org/observations?taxon_id=${taxonId}`
            : 'https://www.inaturalist.org/observations',
          data: res.data,
          queriedAt: new Date().toISOString(),
        },
      };
    }

    return { status: 400, body: { error: 'Acción iNaturalist no permitida.' } };
  } catch (err) {
    console.error('Error en /api/garden/inaturalist:', err);
    return { status: 502, body: { error: err instanceof Error ? err.message : 'Error al consultar iNaturalist.' } };
  }
}

export async function handleOpenMeteoWeatherRequest(rawParams: unknown): Promise<GardenHandlerResult> {
  try {
    const params = (rawParams && typeof rawParams === 'object' ? rawParams : {}) as Record<string, unknown>;
    const action = cleanStr(params.action, 30) || 'forecast';

    if (action === 'geocode') {
      const q = cleanStr(params.q, 120);
      if (!q) return { status: 400, body: { error: 'Ingresa el nombre de una ciudad para buscar.' } };
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        q
      )}&count=6&language=es&format=json`;
      const res = await fetchJsonWithTimeout(url);
      if (!res.ok) return { status: 502, body: { error: `Open-Meteo geocoding HTTP ${res.status}` } };
      return {
        status: 200,
        body: {
          source: 'Open-Meteo',
          sourceUrl: 'https://open-meteo.com/',
          data: res.data,
          queriedAt: new Date().toISOString(),
        },
      };
    }

    // Default: Concordia, Entre Ríos, Argentina
    const lat = cleanNum(params.lat, -31.3929, -90, 90);
    const lon = cleanNum(params.lon, -58.0209, -180, 180);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=7`;
    const res = await fetchJsonWithTimeout(url);
    if (!res.ok) return { status: 502, body: { error: `Open-Meteo forecast HTTP ${res.status}` } };

    return {
      status: 200,
      body: {
        source: 'Open-Meteo',
        sourceUrl: 'https://open-meteo.com/',
        latitude: lat,
        longitude: lon,
        data: res.data,
        queriedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error('Error en /api/garden/weather:', err);
    return { status: 502, body: { error: err instanceof Error ? err.message : 'Error al consultar Open-Meteo.' } };
  }
}
