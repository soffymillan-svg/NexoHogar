import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Droplets,
  ExternalLink,
  GitCompare,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import {
  describeWeatherCode,
  fetchFullBotanicalSpeciesSheet,
  fetchSimilarPlantsForSpecies,
  fetchWeatherForecast,
  getSavedGardenLocation,
  INFO_NO_DISPONIBLE,
  saveGardenLocation,
  searchWeatherLocations,
  type BotanicalField,
  type BotanicalSpeciesSheet,
  type GardenLocationSetting,
  type SimilarPlantCandidate,
  type WeatherForecastData,
} from '../../services/gardenApi';

export const PlantPhoto: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-40' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 to-stone-100 dark:from-emerald-950/50 dark:to-slate-900 border border-emerald-200/70 dark:border-emerald-900/50 text-emerald-700/70 dark:text-emerald-400/70 select-none`}
      >
        <Leaf className="w-7 h-7 mb-1 opacity-75" />
        <span className="text-[11px] font-medium px-2 text-center line-clamp-1 opacity-80">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-stone-100 dark:bg-slate-800`}
    />
  );
};

const FieldRow: React.FC<{ label: string; field: BotanicalField }> = ({ label, field }) => {
  const hasVal = Boolean(field.value && field.value.trim().length > 0);
  return (
    <div className="py-2.5 border-b border-stone-100 dark:border-slate-800 last:border-b-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">{label}</p>
        {hasVal ? (
          <p className="text-sm text-stone-900 dark:text-slate-100 mt-0.5 break-words">{field.value}</p>
        ) : (
          <p className="text-xs italic text-stone-400 dark:text-slate-500 mt-0.5">{INFO_NO_DISPONIBLE}</p>
        )}
      </div>
      {hasVal && field.source && (
        <div className="shrink-0 flex items-center gap-1.5">
          {field.sourceUrl ? (
            <a
              href={field.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              {field.source}
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <span className="text-[11px] text-stone-500 dark:text-slate-400 whitespace-nowrap">{field.source}</span>
          )}
        </div>
      )}
    </div>
  );
};

export const BotanicalSpeciesSheetModal: React.FC<{
  sheet: BotanicalSpeciesSheet | null;
  loading?: boolean;
  onClose: () => void;
  onAddPlantToCollection?: (sheet: BotanicalSpeciesSheet) => void;
  onSelectSpecies?: (next: BotanicalSpeciesSheet) => void;
}> = ({ sheet, loading = false, onClose, onAddPlantToCollection, onSelectSpecies }) => {
  const [activeSection, setActiveSection] = useState<'ficha' | 'fotos' | 'similares'>('ficha');
  const [similarList, setSimilarList] = useState<SimilarPlantCandidate[]>([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [similarLoadedFor, setSimilarLoadedFor] = useState<string>('');
  const [openingSci, setOpeningSci] = useState<string | null>(null);

  useEffect(() => {
    setActiveSection('ficha');
    setSimilarList([]);
    setSimilarLoadedFor('');
  }, [sheet?.id]);

  const handleLoadSimilar = async () => {
    if (!sheet) return;
    setActiveSection('similares');
    if (similarLoadedFor === sheet.id && similarList.length > 0) return;
    setLoadingSimilar(true);
    try {
      const list = await fetchSimilarPlantsForSpecies(sheet);
      setSimilarList(list);
      setSimilarLoadedFor(sheet.id);
    } finally {
      setLoadingSimilar(false);
    }
  };

  const handleOpenSimilarSheet = async (cand: SimilarPlantCandidate) => {
    if (!onSelectSpecies) return;
    setOpeningSci(cand.scientificName);
    try {
      const nextSheet = await fetchFullBotanicalSpeciesSheet({
        scientificName: cand.scientificName,
        commonName: cand.commonName,
        perenualId: cand.perenualId,
        gbifKey: cand.gbifKey,
        inatTaxonId: cand.inatTaxonId,
        sourceHint: cand.sourceName,
      });
      onSelectSpecies(nextSheet);
    } finally {
      setOpeningSci(null);
    }
  };

  if (!sheet && !loading) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-emerald-950 text-white">
          <div className="min-w-0">
            {loading || !sheet ? (
              <div className="flex items-center gap-2 text-emerald-100">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm font-medium">Consultando GBIF, iNaturalist y Perenual...</span>
              </div>
            ) : (
              <>
                <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
                  Ficha Botánica Completa · Fuentes Verificadas
                </p>
                <h3 className="text-xl font-bold truncate mt-0.5">{sheet.primaryCommonName}</h3>
                <p className="text-sm italic text-emerald-100/90 truncate">{sheet.scientificName}</p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Cerrar ficha"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation sub-tabs */}
        {sheet && !loading && (
          <div className="px-5 py-2.5 border-b border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveSection('ficha')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeSection === 'ficha'
                    ? 'bg-emerald-700 text-white'
                    : 'text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-800'
                }`}
              >
                Ficha técnica (4 secciones)
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('fotos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeSection === 'fotos'
                    ? 'bg-emerald-700 text-white'
                    : 'text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-800'
                }`}
              >
                Galería y observaciones ({sheet.photos.length})
              </button>
              <button
                type="button"
                onClick={handleLoadSimilar}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeSection === 'similares'
                    ? 'bg-emerald-700 text-white'
                    : 'text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-800'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                Plantas similares
              </button>
            </div>

            {onAddPlantToCollection && (
              <button
                type="button"
                onClick={() => onAddPlantToCollection(sheet)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar a Mis Plantas
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading || !sheet ? (
            <div className="py-16 flex flex-col items-center justify-center text-stone-500 dark:text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-3" />
              <p className="text-sm font-medium">Recuperando taxonomía, registros reales y ficha de especie...</p>
            </div>
          ) : activeSection === 'ficha' ? (
            <>
              {/* Hero photo + external source bar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800">
                  <PlantPhoto src={sheet.mainImageUrl} alt={sheet.scientificName} className="w-full h-48" />
                  {sheet.mainImageAttribution && (
                    <p className="px-3 py-1.5 text-[11px] text-stone-500 dark:text-slate-400 bg-stone-50 dark:bg-slate-950 truncate">
                      Foto: {sheet.mainImageAttribution}
                    </p>
                  )}
                </div>

                <div className="md:col-span-2 bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-stone-500 dark:text-slate-400 block">Observaciones iNaturalist</span>
                      <span className="text-base font-bold text-stone-900 dark:text-white tabular-nums">
                        {sheet.observationsCount !== null ? sheet.observationsCount.toLocaleString('es-AR') : 'N/D'}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 dark:text-slate-400 block">Registros GBIF</span>
                      <span className="text-base font-bold text-stone-900 dark:text-white tabular-nums">
                        {sheet.gbifOccurrenceCount !== null ? sheet.gbifOccurrenceCount.toLocaleString('es-AR') : 'N/D'}
                      </span>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <span className="text-stone-500 dark:text-slate-400 block">Presencia muestreada</span>
                      <span className="text-xs font-medium text-stone-800 dark:text-slate-200">
                        {sheet.sampleCountries.length > 0 ? sheet.sampleCountries.join(' · ') : 'No especificada'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-stone-200 dark:border-slate-800 flex flex-wrap gap-2">
                    {sheet.rawExternalLinks.map((lnk) => (
                      <a
                        key={lnk.url}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:border-emerald-500 transition-colors"
                      >
                        {lnk.label}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4 Required Sections */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                  <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wide pb-2 border-b border-emerald-100 dark:border-emerald-900/50">
                    1. Identificación
                  </h4>
                  <FieldRow label="Nombre común" field={sheet.identificacion.nombreComun} />
                  <FieldRow label="Nombre científico" field={sheet.identificacion.nombreCientifico} />
                  <FieldRow label="Familia" field={sheet.identificacion.familia} />
                  <FieldRow label="Género" field={sheet.identificacion.genero} />
                  <FieldRow label="Origen" field={sheet.identificacion.origen} />
                  <FieldRow label="Sinónimos" field={sheet.identificacion.sinonimos} />
                  <FieldRow label="Clasificación taxonómica" field={sheet.identificacion.clasificacionTaxonomica} />
                  <FieldRow label="Fuente de identificación" field={sheet.identificacion.fuenteIdentificacion} />
                </section>

                <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                  <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wide pb-2 border-b border-emerald-100 dark:border-emerald-900/50">
                    2. Características
                  </h4>
                  <FieldRow label="Tipo de planta" field={sheet.caracteristicas.tipoPlanta} />
                  <FieldRow label="Altura" field={sheet.caracteristicas.altura} />
                  <FieldRow label="Anchura" field={sheet.caracteristicas.anchura} />
                  <FieldRow label="Tipo de follaje" field={sheet.caracteristicas.tipoFollaje} />
                  <FieldRow label="Color de hojas" field={sheet.caracteristicas.colorHojas} />
                  <FieldRow label="Color de flores" field={sheet.caracteristicas.colorFlores} />
                  <FieldRow label="Época de floración" field={sheet.caracteristicas.epocaFloracion} />
                  <FieldRow label="Fructificación" field={sheet.caracteristicas.fructificacion} />
                  <FieldRow label="Velocidad de crecimiento" field={sheet.caracteristicas.velocidadCrecimiento} />
                  <FieldRow label="Ciclo de vida" field={sheet.caracteristicas.cicloVida} />
                </section>

                <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                  <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wide pb-2 border-b border-emerald-100 dark:border-emerald-900/50">
                    3. Cuidados
                  </h4>
                  <FieldRow label="Exposición solar" field={sheet.cuidados.exposicionSolar} />
                  <FieldRow label="Riego" field={sheet.cuidados.riego} />
                  <FieldRow label="Humedad" field={sheet.cuidados.humedad} />
                  <FieldRow label="Temperatura" field={sheet.cuidados.temperatura} />
                  <FieldRow label="Suelo" field={sheet.cuidados.suelo} />
                  <FieldRow label="Drenaje" field={sheet.cuidados.drenaje} />
                  <FieldRow label="Fertilización" field={sheet.cuidados.fertilizacion} />
                  <FieldRow label="Poda" field={sheet.cuidados.poda} />
                  <FieldRow label="Trasplante" field={sheet.cuidados.trasplante} />
                  <FieldRow label="Reproducción" field={sheet.cuidados.reproduccion} />
                </section>

                <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                  <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wide pb-2 border-b border-emerald-100 dark:border-emerald-900/50">
                    4. Ubicación
                  </h4>
                  <FieldRow label="Interior" field={sheet.ubicacion.interior} />
                  <FieldRow label="Exterior" field={sheet.ubicacion.exterior} />
                  <FieldRow label="Jardines" field={sheet.ubicacion.jardines} />
                  <FieldRow label="Patios" field={sheet.ubicacion.patios} />
                  <FieldRow label="Terrazas" field={sheet.ubicacion.terrazas} />
                  <FieldRow label="Balcones" field={sheet.ubicacion.balcones} />
                  <FieldRow label="Macetas" field={sheet.ubicacion.macetas} />
                  <FieldRow label="Canteros" field={sheet.ubicacion.canteros} />
                  <FieldRow label="Cercos vivos" field={sheet.ubicacion.cercosVivos} />
                </section>
              </div>
            </>
          ) : activeSection === 'fotos' ? (
            <div className="space-y-4">
              <p className="text-xs text-stone-600 dark:text-slate-400">
                Fotografías reales obtenidas de observaciones documentadas en iNaturalist / Perenual respetando licencia y atribución de cada autor.
              </p>
              {sheet.photos.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-slate-400 py-8 text-center">
                  {INFO_NO_DISPONIBLE}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {sheet.photos.map((ph, idx) => (
                    <div
                      key={`${ph.url}_${idx}`}
                      className="rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-col"
                    >
                      <PlantPhoto src={ph.url} alt={`${sheet.scientificName} #${idx + 1}`} className="w-full h-44" />
                      <div className="p-3 text-xs space-y-1 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="font-medium text-stone-800 dark:text-slate-200 truncate">{ph.attribution}</p>
                          <p className="text-stone-500 dark:text-slate-400">
                            {ph.licenseCode ? `Licencia: ${ph.licenseCode.toUpperCase()}` : 'Atribución registrada'}
                            {ph.observedOn ? ` · ${ph.observedOn}` : ''}
                          </p>
                          {ph.placeGuess && (
                            <p className="text-stone-500 dark:text-slate-400 truncate">{ph.placeGuess}</p>
                          )}
                        </div>
                        <a
                          href={ph.observationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline pt-1"
                        >
                          Ver registro original <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-stone-900 dark:text-white">
                    Plantas Similares y Alternativas ({sheet.scientificName})
                  </h4>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    Diferenciando parentesco botánico (misma familia/género en GBIF) de similitud en requerimientos (Perenual).
                  </p>
                </div>
              </div>

              {loadingSimilar ? (
                <div className="py-12 flex flex-col items-center justify-center text-stone-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mb-2" />
                  <p className="text-xs">Consultando especies relacionadas en GBIF, Perenual e iNaturalist...</p>
                </div>
              ) : similarList.length === 0 ? (
                <div className="p-6 rounded-xl border border-stone-200 dark:border-slate-800 text-center text-sm text-stone-500 dark:text-slate-400">
                  No se encontraron alternativas registradas en las fuentes consultadas para esta especie.
                </div>
              ) : (
                <div className="overflow-x-auto border border-stone-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-slate-950 text-stone-600 dark:text-slate-300 border-b border-stone-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3 font-semibold">Especie</th>
                        <th className="p-3 font-semibold">Tipo de relación</th>
                        <th className="p-3 font-semibold">Familia / Género</th>
                        <th className="p-3 font-semibold">Luz / Riego</th>
                        <th className="p-3 font-semibold">Fuente</th>
                        <th className="p-3 font-semibold text-right">Ficha</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                      {similarList.map((cand) => (
                        <tr key={cand.key} className="hover:bg-stone-50 dark:hover:bg-slate-800/40">
                          <td className="p-3">
                            <div className="flex items-center gap-2.5 min-w-[180px]">
                              <PlantPhoto src={cand.imageUrl} alt={cand.scientificName} className="w-11 h-11 rounded-lg shrink-0" />
                              <div className="min-w-0">
                                <p className="font-semibold text-stone-900 dark:text-white truncate">
                                  {cand.commonName || cand.scientificName}
                                </p>
                                <p className="italic text-stone-500 dark:text-slate-400 truncate">{cand.scientificName}</p>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300 block">
                              {cand.similarityKind === 'parentesco_botanico' ? 'Parentesco botánico' : 'Rasgos similares'}
                            </span>
                            <span className="text-stone-500 dark:text-slate-400">{cand.similarityReason}</span>
                          </td>
                          <td className="p-3 text-stone-700 dark:text-slate-300">
                            {[cand.family, cand.genus].filter(Boolean).join(' · ') || 'No disponible'}
                          </td>
                          <td className="p-3 text-stone-700 dark:text-slate-300">
                            {[cand.sunlight, cand.watering].filter(Boolean).join(' · ') || 'No disponible'}
                          </td>
                          <td className="p-3">
                            <a
                              href={cand.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                            >
                              {cand.sourceName}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                          <td className="p-3 text-right">
                            {onSelectSpecies && (
                              <button
                                type="button"
                                disabled={openingSci === cand.scientificName}
                                onClick={() => handleOpenSimilarSheet(cand)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold whitespace-nowrap disabled:opacity-50"
                              >
                                {openingSci === cand.scientificName ? 'Cargando...' : 'Abrir ficha'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const GardenWeatherWidget: React.FC<{
  compact?: boolean;
  onWeatherLoaded?: (data: WeatherForecastData) => void;
}> = ({ compact = false, onWeatherLoaded }) => {
  const [location, setLocation] = useState<GardenLocationSetting>(() => getSavedGardenLocation());
  const [weather, setWeather] = useState<WeatherForecastData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingLocation, setEditingLocation] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<GardenLocationSetting[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  const loadWeather = async (loc: GardenLocationSetting) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchWeatherForecast(loc);
      setWeather(data);
      onWeatherLoaded?.(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar el pronóstico meteorológico.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWeather(location);
  }, [location.latitude, location.longitude]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setSearchingCity(true);
    try {
      const list = await searchWeatherLocations(cityQuery);
      setCityResults(list);
    } catch {
      setCityResults([]);
    } finally {
      setSearchingCity(false);
    }
  };

  const selectCity = (city: GardenLocationSetting) => {
    saveGardenLocation(city);
    setLocation(city);
    setEditingLocation(false);
    setCityResults([]);
    setCityQuery('');
  };

  const nextRainDay = weather?.daily.slice(0, 3).find((d) => d.precipitationSum >= 5 || d.precipitationProb >= 60);
  const frostDay = weather?.daily.slice(0, 5).find((d) => d.tempMin <= 2.5);
  const heatDay = weather?.daily.slice(0, 3).find((d) => d.tempMax >= 34);

  return (
    <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <MapPin className="w-3.5 h-3.5" />
            <span>Clima Agronómico Real · Open-Meteo</span>
          </div>
          <h4 className="text-base font-bold text-stone-900 dark:text-white truncate mt-0.5">{location.name}</h4>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditingLocation((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Cambiar localidad
          </button>
          <a
            href={weather?.sourceUrl || 'https://open-meteo.com/'}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-lg text-stone-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
            title="Fuente Open-Meteo"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {editingLocation && (
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-2">
          <form onSubmit={handleCitySearch} className="flex gap-2">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Ej: Concordia, Paraná, Montevideo, Buenos Aires..."
              className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={searchingCity}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              {searchingCity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              Buscar
            </button>
          </form>
          {cityResults.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {cityResults.map((c, idx) => (
                <button
                  key={`${c.name}_${idx}`}
                  type="button"
                  onClick={() => selectCity(c)}
                  className="text-left px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 hover:border-emerald-500 text-stone-800 dark:text-slate-200"
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-stone-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          Consultando pronóstico real...
        </div>
      ) : error ? (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      ) : weather ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
              <div className="flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                <Thermometer className="w-3.5 h-3.5" />
                Actual
              </div>
              <p className="text-xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {weather.current.temperature.toFixed(1)} °C
              </p>
              <p className="text-[11px] text-stone-600 dark:text-slate-400">{describeWeatherCode(weather.current.weatherCode)}</p>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-slate-400 font-medium">
                <Droplets className="w-3.5 h-3.5 text-sky-600" />
                Humedad
              </div>
              <p className="text-xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {weather.current.humidity}%
              </p>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">Precip. hoy: {weather.current.precipitation} mm</p>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-slate-400 font-medium">
                <Wind className="w-3.5 h-3.5 text-emerald-600" />
                Viento
              </div>
              <p className="text-xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {weather.current.windSpeed.toFixed(0)} km/h
              </p>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">Condición exterior</p>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-slate-400 font-medium">
                <CloudRain className="w-3.5 h-3.5 text-indigo-600" />
                Lluvia 7 días
              </div>
              <p className="text-xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {weather.daily.reduce((s, d) => s + d.precipitationSum, 0).toFixed(1)} mm
              </p>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">Acumulado estimado</p>
            </div>
          </div>

          {/* Informative advisories (never auto-modify tasks) */}
          <div className="space-y-2">
            {nextRainDay && (
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
                <CloudRain className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Aviso informativo de lluvia ({nextRainDay.date}):</strong> Se pronostican{' '}
                  <span className="tabular-nums font-semibold">{nextRainDay.precipitationSum} mm</span> ({nextRainDay.precipitationProb}% prob.).
                  Evalúa postergar manualmente el riego en suelo abierto si corresponde a tus especies.
                </span>
              </div>
            )}
            {frostDay && (
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 flex items-start gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
                <Snowflake className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Alerta por temperatura mínima baja ({frostDay.date}):</strong> Mínima pronosticada de{' '}
                  <span className="tabular-nums font-semibold">{frostDay.tempMin} °C</span>. Protege especies sensibles a heladas y macetas expuestas.
                </span>
              </div>
            )}
            {heatDay && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Sun className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Aviso de calor intenso ({heatDay.date}):</strong> Máxima de{' '}
                  <span className="tabular-nums font-semibold">{heatDay.tempMax} °C</span>. Revisa humedad de sustratos en macetas y evita pulverizaciones al mediodía.
                </span>
              </div>
            )}
            {!nextRainDay && !frostDay && !heatDay && (
              <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Sin alertas climáticas extremas en los próximos días; mantener controles según requerimientos de cada especie.</span>
              </div>
            )}
          </div>

          {!compact && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
              {weather.daily.map((d) => (
                <div
                  key={d.date}
                  className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 text-xs space-y-1"
                >
                  <p className="font-semibold text-stone-800 dark:text-slate-200 tabular-nums">{d.date.slice(5)}</p>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">{describeWeatherCode(d.weatherCode)}</p>
                  <p className="font-bold text-stone-900 dark:text-white tabular-nums">
                    {Math.round(d.tempMin)}° / {Math.round(d.tempMax)}°
                  </p>
                  <p className="text-[11px] text-sky-700 dark:text-sky-400 tabular-nums">
                    {d.precipitationSum} mm · {d.precipitationProb}%
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

export const ApiMissingNotice: React.FC<{
  title: string;
  missingKey: string;
  setupUrl: string;
  description: string;
}> = ({ title, missingKey, setupUrl, description }) => (
  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100 space-y-2">
    <div className="flex items-start gap-2.5">
      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      <div className="text-xs space-y-1">
        <p className="font-bold text-sm">{title}</p>
        <p>{description}</p>
        <p className="font-mono text-[11px] bg-white/70 dark:bg-slate-900/80 px-2 py-1 rounded border border-amber-300 dark:border-amber-800 inline-block">
          Variable requerida en servidor (.env / Vercel): {missingKey}
        </p>
      </div>
    </div>
    <div className="pl-7">
      <a
        href={setupUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:underline"
      >
        Obtener clave oficial aquí <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  </div>
);

export { Sparkles };
