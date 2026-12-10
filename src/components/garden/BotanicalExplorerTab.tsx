import React, { useEffect, useState } from 'react';
import {
  Compass,
  ExternalLink,
  GitCompare,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  BOTANICAL_PLANTING_GUIDES,
  getCurrentSouthernSeason,
} from '../../data/gardenHorticultureCatalog';
import {
  fetchFullBotanicalSpeciesSheet,
  fetchGardenApiStatus,
  fetchSimilarPlantsForSpecies,
  searchUnifiedBotanicalCatalog,
  type BotanicalSpeciesSheet,
  type GardenApiStatus,
  type SimilarPlantCandidate,
  type UnifiedSearchHit,
} from '../../services/gardenApi';
import { ApiMissingNotice, PlantPhoto } from './GardenSharedUi';

const LANDSCAPE_FILTERS = [
  'Sol directo',
  'Sombra',
  'Media sombra',
  'Poco riego',
  'Riego frecuente',
  'Clima cálido',
  'Resistencia al frío',
  'Flores',
  'Hojas decorativas',
  'Árboles',
  'Arbustos',
  'Trepadoras',
  'Cubresuelos',
  'Nativas',
  'Perennes',
  'Bajo mantenimiento',
] as const;

export const BotanicalExplorerTab: React.FC<{
  initialQuery?: string;
  initialSubView?: 'search' | 'catalog' | 'similar' | 'landscape';
  onOpenSheet: (sheet: BotanicalSpeciesSheet) => void;
  onAddToCollection: (hit: { commonName: string; scientificName: string; imageUrl?: string | null; source?: string }) => void;
}> = ({ initialQuery = '', initialSubView = 'search', onOpenSheet, onAddToCollection }) => {
  const [subView, setSubView] = useState<'search' | 'catalog' | 'similar' | 'landscape'>(initialSubView);
  const [apiStatus, setApiStatus] = useState<GardenApiStatus | null>(null);
  const [queryText, setQueryText] = useState(initialQuery);
  const [sunFilter, setSunFilter] = useState('');
  const [waterFilter, setWaterFilter] = useState('');
  const [cycleFilter, setCycleFilter] = useState('');
  const [indoorFilter, setIndoorFilter] = useState('');

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [hits, setHits] = useState<UnifiedSearchHit[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [perenualWarn, setPerenualWarn] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  // Similar comparator state
  const [simTargetQuery, setSimTargetQuery] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simBaseSheet, setSimBaseSheet] = useState<BotanicalSpeciesSheet | null>(null);
  const [simList, setSimList] = useState<SimilarPlantCandidate[]>([]);
  const [simError, setSimError] = useState<string | null>(null);

  // Landscape tags
  const [selectedLandscapeTags, setSelectedLandscapeTags] = useState<string[]>(['Sol directo']);

  useEffect(() => {
    void fetchGardenApiStatus().then(setApiStatus);
  }, []);

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  useEffect(() => {
    if (initialQuery.trim()) {
      setQueryText(initialQuery);
      void runSearch(initialQuery);
    }
  }, [initialQuery]);

  const runSearch = async (overrideQ?: string) => {
    const q = (overrideQ ?? queryText).trim();
    const hasFilters = Boolean(sunFilter || waterFilter || cycleFilter || indoorFilter);
    if (!q && !hasFilters) {
      setSearchError('Ingresa un nombre común, científico o selecciona filtros botánicos.');
      return;
    }
    setLoadingSearch(true);
    setSearchError(null);
    setPerenualWarn(null);
    try {
      const res = await searchUnifiedBotanicalCatalog(q, {
        ...(sunFilter ? { sunlight: sunFilter } : {}),
        ...(waterFilter ? { watering: waterFilter } : {}),
        ...(cycleFilter ? { cycle: cycleFilter } : {}),
        ...(indoorFilter ? { indoor: indoorFilter } : {}),
      });
      setHits(res.hits);
      setFromCache(Boolean(res.fromCache));
      if (!res.perenualAvailable && res.perenualError) {
        setPerenualWarn(res.perenualError);
      }
      if (res.hits.length === 0) {
        setSearchError('No se encontraron especies en las bases consultadas para esa búsqueda.');
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Error consultando bases botánicas.');
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleOpenHit = async (hit: UnifiedSearchHit) => {
    setOpeningKey(hit.key);
    try {
      const sheet = await fetchFullBotanicalSpeciesSheet({
        scientificName: hit.scientificName,
        commonName: hit.commonName,
        perenualId: hit.perenualId,
        gbifKey: hit.gbifKey,
        inatTaxonId: hit.inatTaxonId,
        sourceHint: hit.sources.join(' + '),
      });
      onOpenSheet(sheet);
    } finally {
      setOpeningKey(null);
    }
  };

  const handleRunSimilarLookup = async (e?: React.FormEvent, customName?: string) => {
    e?.preventDefault();
    const q = (customName ?? simTargetQuery).trim();
    if (!q) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const baseSheet = await fetchFullBotanicalSpeciesSheet({ scientificName: q, sourceHint: 'Búsqueda comparativa' });
      setSimBaseSheet(baseSheet);
      const list = await fetchSimilarPlantsForSpecies(baseSheet);
      setSimList(list);
      if (list.length === 0) {
        setSimError('No se hallaron especies similares o del mismo género/familia en las fuentes externas consultadas.');
      }
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Error consultando especies similares.');
    } finally {
      setSimLoading(false);
    }
  };

  const toggleLandscapeTag = (tag: string) => {
    setSelectedLandscapeTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const season = getCurrentSouthernSeason();
  const filteredLandscapeGuides = BOTANICAL_PLANTING_GUIDES.filter((g) =>
    selectedLandscapeTags.length === 0 ? true : selectedLandscapeTags.every((t) => g.tags.includes(t))
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSubView('search')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'search'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          Buscador botánico externo
        </button>
        <button
          type="button"
          onClick={() => setSubView('catalog')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'catalog'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Catálogo botánico (Perenual / GBIF / iNat)
        </button>
        <button
          type="button"
          onClick={() => setSubView('similar')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'similar'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5" />
          Plantas similares y alternativas
        </button>
        <button
          type="button"
          onClick={() => setSubView('landscape')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'landscape'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          Paisajismo y ubicación (Concordia)
        </button>
      </div>

      {apiStatus && !apiStatus.perenualConfigured && (
        <ApiMissingNotice
          title="Perenual sin clave configurada — GBIF e iNaturalist siguen activos"
          missingKey="PERENUAL_API_KEY"
          setupUrl="https://perenual.com/docs/api"
          description="Las búsquedas en GBIF (taxonomía, sinónimos y presencia) e iNaturalist (observaciones y fotos reales) funcionan sin clave. Para sumar características detalladas y guías de cuidado de Perenual, configura PERENUAL_API_KEY en el servidor."
        />
      )}

      {/* VIEW: SEARCH & CATALOG */}
      {(subView === 'search' || subView === 'catalog') && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-white">
                  {subView === 'search' ? 'Buscador Botánico Multi-Fuente' : 'Explorador de Catálogo Botánico'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Consulta directa a Perenual, GBIF Backbone Taxonomy e iNaturalist (sin generación de texto por IA).
                </p>
              </div>
              {fromCache && (
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Modo sin conexión · Resultado cacheado
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSearch();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Nombre científico o común (ej: Lavandula angustifolia, Rosa, Monstera, Jacaranda...)"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={loadingSearch}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap disabled:opacity-60"
              >
                {loadingSearch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Consultar bases botánicas
              </button>
            </form>

            {/* Filters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <select
                value={sunFilter}
                onChange={(e) => setSunFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 text-stone-800 dark:text-slate-200"
              >
                <option value="">Luz: Cualquiera</option>
                <option value="full_sun">Sol directo</option>
                <option value="part_shade">Media sombra</option>
                <option value="full_shade">Sombra</option>
              </select>
              <select
                value={waterFilter}
                onChange={(e) => setWaterFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 text-stone-800 dark:text-slate-200"
              >
                <option value="">Riego: Cualquiera</option>
                <option value="frequent">Frecuente</option>
                <option value="average">Moderado</option>
                <option value="minimum">Poco riego</option>
              </select>
              <select
                value={cycleFilter}
                onChange={(e) => setCycleFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 text-stone-800 dark:text-slate-200"
              >
                <option value="">Ciclo: Cualquiera</option>
                <option value="perennial">Perenne</option>
                <option value="annual">Anual</option>
                <option value="biennial">Bienal</option>
              </select>
              <select
                value={indoorFilter}
                onChange={(e) => setIndoorFilter(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 text-stone-800 dark:text-slate-200"
              >
                <option value="">Ubicación: Todas</option>
                <option value="1">Interior</option>
                <option value="0">Exterior</option>
              </select>
            </div>

            {/* Quick verified species lookup suggestions */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-stone-500 dark:text-slate-400 mr-1">Consultas rápidas:</span>
              {['Lavandula angustifolia', 'Monstera deliciosa', 'Jacaranda mimosifolia', 'Salvia rosmarinus', 'Gardenia jasminoides', 'Bougainvillea spectabilis'].map(
                (sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setQueryText(sp);
                      void runSearch(sp);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-stone-700 dark:text-slate-300 font-medium transition-colors"
                  >
                    {sp}
                  </button>
                )
              )}
            </div>

            {perenualWarn && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Nota Perenual: {perenualWarn} (mostrando resultados verificados de GBIF e iNaturalist).
              </p>
            )}
            {searchError && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{searchError}</p>
            )}
          </div>

          {hits.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {hits.map((h) => (
                <div
                  key={h.key}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
                >
                  <PlantPhoto src={h.imageUrl} alt={h.scientificName} className="w-full h-44" />
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-stone-900 dark:text-white line-clamp-1">
                        {h.commonName || h.scientificName}
                      </h4>
                      <p className="text-xs italic text-emerald-800 dark:text-emerald-400 truncate">
                        {h.scientificName}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400">
                        {h.family ? `Familia ${h.family}` : 'Taxonomía externa'} · {h.sources.join(' · ')}
                      </p>
                      {(h.sunlight || h.watering || h.cycle) && (
                        <p className="text-xs text-stone-600 dark:text-slate-300 pt-1">
                          {[h.sunlight, h.watering, h.cycle].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={openingKey === h.key}
                        onClick={() => handleOpenHit(h)}
                        className="flex-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {openingKey === h.key ? 'Abriendo...' : 'Ficha completa'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAddToCollection({
                            commonName: h.commonName || h.scientificName,
                            scientificName: h.scientificName,
                            imageUrl: h.imageUrl,
                            source: h.sources[0],
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Guardar
                      </button>
                      <a
                        href={h.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl border border-stone-200 dark:border-slate-700 text-stone-500 hover:text-emerald-700"
                        title="Abrir fuente externa"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW: SIMILAR PLANTS & ALTERNATIVES */}
      {subView === 'similar' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-white">PLANTAS SIMILARES Y ALTERNATIVAS</h3>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Busca cualquier especie para comparar alternativas reales por parentesco botánico (mismo género/familia en GBIF) y similitud de requerimientos (Perenual).
              </p>
            </div>
            <form onSubmit={(e) => handleRunSimilarLookup(e)} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={simTargetQuery}
                onChange={(e) => setSimTargetQuery(e.target.value)}
                placeholder="Ej: Lavandula angustifolia, Rosa chinensis, Handroanthus impetiginosus..."
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={simLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
              >
                {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
                Comparar alternativas
              </button>
            </form>
            {simError && <p className="text-xs text-rose-700 dark:text-rose-300">{simError}</p>}
          </div>

          {simBaseSheet && simList.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-stone-500 dark:text-slate-400">Especie base de referencia</p>
                  <h4 className="text-base font-bold text-stone-900 dark:text-white">
                    {simBaseSheet.primaryCommonName} · <span className="italic font-normal">{simBaseSheet.scientificName}</span>
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSheet(simBaseSheet)}
                  className="px-3 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold"
                >
                  Ver ficha de referencia
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 dark:bg-slate-950 text-stone-600 dark:text-slate-300">
                    <tr>
                      <th className="p-3 font-semibold">Alternativa</th>
                      <th className="p-3 font-semibold">Criterio de similitud</th>
                      <th className="p-3 font-semibold">Familia / Género</th>
                      <th className="p-3 font-semibold">Luz y Riego</th>
                      <th className="p-3 font-semibold">Fuente</th>
                      <th className="p-3 font-semibold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                    {simList.map((cand) => (
                      <tr key={cand.key} className="hover:bg-stone-50 dark:hover:bg-slate-800/40">
                        <td className="p-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <PlantPhoto src={cand.imageUrl} alt={cand.scientificName} className="w-12 h-12 rounded-lg shrink-0" />
                            <div>
                              <p className="font-bold text-stone-900 dark:text-white">
                                {cand.commonName || cand.scientificName}
                              </p>
                              <p className="italic text-stone-500 dark:text-slate-400">{cand.scientificName}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 block">
                            {cand.similarityKind === 'parentesco_botanico' ? 'Parentesco botánico' : 'Rasgos y uso similares'}
                          </span>
                          <span className="text-stone-500 dark:text-slate-400">{cand.similarityReason}</span>
                        </td>
                        <td className="p-3 text-stone-700 dark:text-slate-300">
                          {[cand.family, cand.genus].filter(Boolean).join(' · ') || 'No disponible'}
                        </td>
                        <td className="p-3 text-stone-700 dark:text-slate-300">
                          {[cand.sunlight, cand.watering, cand.cycle].filter(Boolean).join(' · ') || 'Consultar ficha'}
                        </td>
                        <td className="p-3">
                          <a
                            href={cand.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            {cand.sourceName} <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              const sheet = await fetchFullBotanicalSpeciesSheet({
                                scientificName: cand.scientificName,
                                commonName: cand.commonName,
                                perenualId: cand.perenualId,
                                gbifKey: cand.gbifKey,
                                inatTaxonId: cand.inatTaxonId,
                                sourceHint: cand.sourceName,
                              });
                              onOpenSheet(sheet);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold whitespace-nowrap"
                          >
                            Abrir ficha
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW: LANDSCAPE RECOMMENDER (CONCORDIA / HEMISFERIO SUR) */}
      {subView === 'landscape' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  Paisajismo Adaptado · {season.season} ({season.months})
                </p>
                <h3 className="text-base font-bold text-stone-900 dark:text-white mt-0.5">
                  Recomendador de Especies por Condiciones del Lugar (Concordia / Hemisferio Sur)
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">
                  Filtra por exposición, riego, clima o porte para consultar directamente su ficha verificada en GBIF, iNaturalist y Perenual.
                </p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200 max-w-sm">
                <span className="font-semibold flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" /> Clima regional Concordia:
                </span>
                {season.climateNote}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LANDSCAPE_FILTERS.map((tag) => {
                const active = selectedLandscapeTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleLandscapeTag(tag)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-emerald-500'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
              {selectedLandscapeTags.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedLandscapeTags([])}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          {filteredLandscapeGuides.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-center space-y-2">
              <p className="text-sm font-semibold text-stone-700 dark:text-slate-300">
                Ninguna guía preseleccionada combina todos esos filtros simultáneamente.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubView('search');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold"
              >
                Buscar directamente en Perenual / GBIF
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredLandscapeGuides.map((g) => (
                <div
                  key={g.scientificName}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <h4 className="text-base font-bold text-stone-900 dark:text-white">{g.name}</h4>
                    <p className="text-xs italic text-emerald-700 dark:text-emerald-400">{g.scientificName}</p>
                    <p className="text-xs text-stone-600 dark:text-slate-300">{g.note}</p>
                    <p className="text-[11px] text-stone-500 dark:text-slate-400 pt-1">
                      {g.tags.join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={openingKey === g.scientificName}
                      onClick={async () => {
                        setOpeningKey(g.scientificName);
                        try {
                          const sheet = await fetchFullBotanicalSpeciesSheet({
                            scientificName: g.scientificName,
                            commonName: g.name,
                            sourceHint: 'Paisajismo Concordia + Bases Botánicas',
                          });
                          onOpenSheet(sheet);
                        } finally {
                          setOpeningKey(null);
                        }
                      }}
                      className="flex-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {openingKey === g.scientificName ? 'Consultando APIs...' : 'Ver ficha externa completa'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddToCollection({
                          commonName: g.name,
                          scientificName: g.scientificName,
                          source: 'Paisajismo Concordia',
                        })
                      }
                      className="px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800"
                    >
                      + Colección
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
