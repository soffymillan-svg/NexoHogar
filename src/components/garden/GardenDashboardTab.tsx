import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bug,
  Calculator,
  Calendar,
  Camera,
  CheckCircle2,
  Compass,
  Droplets,
  ExternalLink,
  Flower2,
  GitCompare,
  Heart,
  LayoutGrid,
  Leaf,
  Loader2,
  Package,
  PencilRuler,
  Search,
  Sprout,
  Stethoscope,
} from 'lucide-react';
import { useFamilyData } from '../../context/FamilyDataContext';
import { getCurrentSouthernSeason } from '../../data/gardenHorticultureCatalog';
import {
  fetchFullBotanicalSpeciesSheet,
  fetchGardenApiStatus,
  getSourceTraceabilityLog,
  searchUnifiedBotanicalCatalog,
  type BotanicalSpeciesSheet,
  type GardenApiStatus,
  type GardenSourceRecord,
  type UnifiedSearchHit,
} from '../../services/gardenApi';
import { todayISO } from '../../types';
import { GardenWeatherWidget, PlantPhoto } from './GardenSharedUi';

export type GardenSubModuleId =
  | 'panel'
  | 'identify'
  | 'search'
  | 'similar'
  | 'catalog'
  | 'diagnostics'
  | 'myplants'
  | 'designer'
  | 'landscape'
  | 'calendar'
  | 'calculators'
  | 'watering'
  | 'pests'
  | 'huerta'
  | 'materials'
  | 'reports'
  | 'sources';

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

interface QuickFunctionItem {
  id: GardenSubModuleId;
  num: number;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const FIFTEEN_FUNCTIONS: QuickFunctionItem[] = [
  {
    id: 'identify',
    num: 1,
    label: 'Identificar plantas',
    desc: 'Reconocimiento fotográfico oficial con Pl@ntNet v2 (hasta 5 fotos)',
    icon: Camera,
    accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900',
  },
  {
    id: 'search',
    num: 2,
    label: 'Buscar plantas',
    desc: 'Consultas en vivo a Perenual, GBIF e iNaturalist',
    icon: Search,
    accent: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-900',
  },
  {
    id: 'similar',
    num: 3,
    label: 'Plantas similares',
    desc: 'Alternativas por parentesco botánico o rasgos y cuidados',
    icon: GitCompare,
    accent: 'text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200 dark:border-cyan-900',
  },
  {
    id: 'catalog',
    num: 4,
    label: 'Catálogo botánico',
    desc: 'Explorador taxonómico con fichas completas verificadas',
    icon: BookOpen,
    accent: 'text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-950/50 border-green-200 dark:border-green-900',
  },
  {
    id: 'diagnostics',
    num: 5,
    label: 'Diagnóstico de plantas',
    desc: 'Análisis por síntomas, fotos y registros de Perenual/INTA/RHS',
    icon: Stethoscope,
    accent: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900',
  },
  {
    id: 'myplants',
    num: 6,
    label: 'Mis plantas',
    desc: 'Colección del hogar, historial de crecimiento y fotos reales',
    icon: Flower2,
    accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900',
  },
  {
    id: 'designer',
    num: 7,
    label: 'Diseñador de jardines',
    desc: 'Planos 2D interactivos con 11 estilos editables y materiales',
    icon: PencilRuler,
    accent: 'text-lime-700 dark:text-lime-300 bg-lime-50 dark:bg-lime-950/50 border-lime-200 dark:border-lime-900',
  },
  {
    id: 'landscape',
    num: 8,
    label: 'Paisajismo',
    desc: 'Recomendación por exposición, clima regional y estilo verde',
    icon: Compass,
    accent: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-900',
  },
  {
    id: 'calendar',
    num: 9,
    label: 'Calendario de jardinería',
    desc: 'Agenda mensual/anual del hemisferio sur y alertas',
    icon: Calendar,
    accent: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-900',
  },
  {
    id: 'calculators',
    num: 10,
    label: 'Calculadoras',
    desc: 'Superficie, sustrato, macetas, césped, cercos, riego y abono',
    icon: Calculator,
    accent: 'text-stone-700 dark:text-stone-300 bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700',
  },
  {
    id: 'watering',
    num: 11,
    label: 'Riego y mantenimiento',
    desc: 'Frecuencias, clima Open-Meteo y tareas activas',
    icon: Droplets,
    accent: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-900',
  },
  {
    id: 'pests',
    num: 12,
    label: 'Plagas y enfermedades',
    desc: 'Fichas fitosanitarias documentadas y seguridad familiar',
    icon: Bug,
    accent: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900',
  },
  {
    id: 'huerta',
    num: 13,
    label: 'Huerta y cultivos',
    desc: 'Bancales, calendario INTA ProHuerta, asociaciones y rotación',
    icon: Sprout,
    accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900',
  },
  {
    id: 'materials',
    num: 14,
    label: 'Materiales y herramientas',
    desc: 'Inventario del jardín, sustratos y costos por proyecto',
    icon: Package,
    accent: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900',
  },
  {
    id: 'reports',
    num: 15,
    label: 'Informes y estadísticas',
    desc: 'Gráficos de salud, gastos, exportación Excel/PDF y fuentes',
    icon: BarChart3,
    accent: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-900',
  },
];

const SHOWCASE_TAXA_QUERIES = ['Lavandula angustifolia', 'Monstera deliciosa', 'Citrus limon', 'Rosmarinus officinalis'];

export const GardenDashboardTab: React.FC<{
  onNavigateTab: (tab: GardenSubModuleId) => void;
  onOpenSheet: (sheet: BotanicalSpeciesSheet) => void;
}> = ({ onNavigateTab, onOpenSheet }) => {
  const {
    gardenPlants,
    gardenDesigns,
    gardenDiagnostics,
    gardenCrops,
    gardenMaterials,
    tasks,
  } = useFamilyData();

  const [apiStatus, setApiStatus] = useState<GardenApiStatus | null>(null);
  const [recentSources, setRecentSources] = useState<GardenSourceRecord[]>([]);
  const [showcaseHits, setShowcaseHits] = useState<UnifiedSearchHit[]>([]);
  const [loadingShowcase, setLoadingShowcase] = useState(false);
  const [openingSci, setOpeningSci] = useState<string | null>(null);

  const today = todayISO();
  const season = getCurrentSouthernSeason();

  useEffect(() => {
    void fetchGardenApiStatus().then(setApiStatus);
    setRecentSources(getSourceTraceabilityLog().slice(0, 6));

    // Fetch real botanical showcase photos strictly from external iNaturalist/GBIF APIs (never AI)
    let cancelled = false;
    setLoadingShowcase(true);
    void (async () => {
      try {
        const collected: UnifiedSearchHit[] = [];
        for (const taxon of SHOWCASE_TAXA_QUERIES) {
          const res = await searchUnifiedBotanicalCatalog(taxon);
          const withPhoto = res.hits.find((h) => h.imageUrl);
          if (withPhoto) collected.push(withPhoto);
        }
        if (!cancelled) setShowcaseHits(collected);
      } catch {
        // Silent fallback: cards still work offline or with user's gardenPlants photos
      } finally {
        if (!cancelled) setLoadingShowcase(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const gardenTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.area === 'garden')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [tasks]
  );

  const pendingTasks = useMemo(
    () => gardenTasks.filter((t) => t.status !== 'completed'),
    [gardenTasks]
  );

  const upcomingWaterings = useMemo(() => {
    return gardenPlants
      .filter((p) => (p.wateringEveryDays ?? 0) > 0)
      .map((p) => {
        const base = p.lastWateredDate || p.incorporatedDate || today;
        const nextDate = addDaysIso(base, p.wateringEveryDays || 3);
        return {
          plant: p,
          nextDate,
          overdue: nextDate < today,
          isToday: nextDate === today,
        };
      })
      .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  }, [gardenPlants, today]);

  const favoritePlants = useMemo(
    () => gardenPlants.filter((p) => p.isFavorite),
    [gardenPlants]
  );

  const recentIdentifications = useMemo(
    () =>
      recentSources.filter(
        (s) => s.sourceName === 'Pl@ntNet' || s.queriedTopic.toLowerCase().includes('identific') || s.queriedTopic.toLowerCase().includes('ficha')
      ),
    [recentSources]
  );

  const maintenanceAlerts = useMemo(() => {
    const alerts: Array<{ title: string; detail: string; severity: 'high' | 'medium'; target: GardenSubModuleId }> = [];

    const overdueWaterCount = upcomingWaterings.filter((w) => w.overdue).length;
    if (overdueWaterCount > 0) {
      alerts.push({
        title: `${overdueWaterCount} planta(s) con riego atrasado`,
        detail: 'Revisá la programación de riego y ajustá según lluvia.',
        severity: 'high',
        target: 'watering',
      });
    }

    const overdueTasks = pendingTasks.filter((t) => t.dueDate < today);
    if (overdueTasks.length > 0) {
      alerts.push({
        title: `${overdueTasks.length} tarea(s) de jardín vencida(s)`,
        detail: `Próxima: ${overdueTasks[0].title}`,
        severity: 'high',
        target: 'calendar',
      });
    }

    const stressedPlants = gardenPlants.filter((p) => p.healthStatus !== 'saludable');
    if (stressedPlants.length > 0) {
      alerts.push({
        title: `${stressedPlants.length} planta(s) en observación o tratamiento`,
        detail: stressedPlants.slice(0, 2).map((p) => p.commonName).join(', '),
        severity: 'medium',
        target: 'diagnostics',
      });
    }

    const openDiagnostics = gardenDiagnostics.filter((d) => d.status !== 'resolved');
    if (openDiagnostics.length > 0) {
      alerts.push({
        title: `${openDiagnostics.length} diagnóstico(s) fitosanitario(s) activo(s)`,
        detail: 'Seguimiento de plagas, hongos o síntomas en curso.',
        severity: 'medium',
        target: 'pests',
      });
    }

    const readyHarvests = gardenCrops.filter(
      (c) =>
        c.status === 'cosecha' ||
        (c.expectedHarvestDate && c.expectedHarvestDate <= addDaysIso(today, 5) && c.status !== 'finalizado')
    );
    if (readyHarvests.length > 0) {
      alerts.push({
        title: `${readyHarvests.length} cultivo(s) de huerta próximo(s) a cosecha`,
        detail: readyHarvests.slice(0, 2).map((c) => c.cropName).join(', '),
        severity: 'medium',
        target: 'huerta',
      });
    }

    return alerts;
  }, [upcomingWaterings, pendingTasks, today, gardenPlants, gardenDiagnostics, gardenCrops]);

  const handleOpenShowcaseSheet = async (hit: UnifiedSearchHit) => {
    setOpeningSci(hit.scientificName);
    try {
      const sheet = await fetchFullBotanicalSpeciesSheet({
        scientificName: hit.scientificName,
        commonName: hit.commonName,
        perenualId: hit.perenualId,
        gbifKey: hit.gbifKey,
        inatTaxonId: hit.inatTaxonId,
      });
      onOpenSheet(sheet);
    } finally {
      setOpeningSci(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-900 via-emerald-800 to-stone-900 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-200">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                <Leaf className="w-3.5 h-3.5" />
                Centro Botánico y Paisajismo · {season.season}
              </span>
              <span className="text-emerald-400">·</span>
              <span>Fuentes externas reales: Pl@ntNet, Perenual, GBIF, iNaturalist, INTA y Open-Meteo</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Panel Principal de Jardín y Espacios Exteriores
            </h2>
            <p className="text-sm text-emerald-100/90 max-w-2xl">
              Identificá especies por fotografía real, consultá fichas taxonómicas verificadas, diseñá canteros en 2D y organizá riegos, huerta y sanidad vegetal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('identify')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-900 text-sm font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Identificar Planta
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('search')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700/80 hover:bg-emerald-700 text-white border border-emerald-500/40 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Buscador Botánico
            </button>
          </div>
        </div>

        {/* External API Live Connectivity Strip */}
        <div className="mt-4 pt-3.5 border-t border-emerald-700/60 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-emerald-100/90">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${apiStatus?.plantnetConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            Pl@ntNet: {apiStatus?.plantnetConfigured ? 'Conectado' : 'Requiere PLANTNET_API_KEY'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${apiStatus?.perenualConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            Perenual: {apiStatus?.perenualConfigured ? 'Conectado' : 'Requiere PERENUAL_API_KEY'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            GBIF Taxonomía: Activo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            iNaturalist Fotos: Activo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Open-Meteo Clima: Activo
          </span>
        </div>
      </div>

      {/* Weather & Maintenance Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <GardenWeatherWidget />
        </div>
        <div className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-stone-900 dark:text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Alertas de mantenimiento ({maintenanceAlerts.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Ver agenda
              </button>
            </div>
            {maintenanceAlerts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 p-3.5 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Sin alertas críticas de riego, plagas ni tareas vencidas por el momento.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {maintenanceAlerts.slice(0, 4).map((al, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onNavigateTab(al.target)}
                    className={`w-full text-left rounded-xl p-2.5 border transition-colors flex items-center justify-between gap-2 ${
                      al.severity === 'high'
                        ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 hover:bg-rose-100/70'
                        : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 hover:bg-amber-100/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 dark:text-slate-100 truncate">{al.title}</p>
                      <p className="text-[11px] text-stone-600 dark:text-slate-300 truncate">{al.detail}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-3">
            Estación actual (Hemisferio Sur): <strong className="text-stone-700 dark:text-slate-200">{season.season}</strong> — {season.climateNote}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('myplants')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-emerald-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Plantas registradas</p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">{gardenPlants.length}</p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">En colección</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('watering')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-sky-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Próximos riegos</p>
          <p className="text-2xl font-bold text-sky-700 dark:text-sky-400 mt-1 tabular-nums">{upcomingWaterings.length}</p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
            {upcomingWaterings.filter((w) => w.overdue || w.isToday).length} para hoy/atrasados
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('calendar')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-amber-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Tareas pendientes</p>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">{pendingTasks.length}</p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">Agenda jardín</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('myplants')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-rose-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Plantas favoritas</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{favoritePlants.length}</p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">Destacadas</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('designer')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-lime-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Proyectos de jardín</p>
          <p className="text-2xl font-bold text-lime-700 dark:text-lime-400 mt-1 tabular-nums">{gardenDesigns.length}</p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">Planos 2D</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('huerta')}
          className="text-left rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-emerald-400 transition-colors"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">Huerta &amp; Insumos</p>
          <p className="text-2xl font-bold text-stone-800 dark:text-slate-100 mt-1 tabular-nums">
            {gardenCrops.length} / {gardenMaterials.length}
          </p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">Cultivos / Materiales</p>
        </button>
      </div>

      {/* Live Operational Lists: Upcoming Waterings, Pending Tasks, Identifications & Favorites/Designs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Próximos riegos + Tareas pendientes */}
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-stone-900 dark:text-slate-100 flex items-center gap-2">
              <Droplets className="w-4 h-4 text-sky-600" />
              Próximos riegos y tareas pendientes
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('watering')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Ir a Riego
            </button>
          </div>

          <div className="space-y-2">
            {upcomingWaterings.slice(0, 3).map((item) => (
              <div
                key={item.plant.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 dark:border-slate-800 p-2.5 bg-stone-50/70 dark:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 dark:text-slate-100 truncate">
                    Riego: {item.plant.commonName}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                    {item.plant.location} · cada {item.plant.wateringEveryDays} días
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                    item.overdue
                      ? 'text-rose-600 dark:text-rose-400'
                      : item.isToday
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-sky-700 dark:text-sky-400'
                  }`}
                >
                  {item.overdue ? `Atrasado (${item.nextDate})` : item.isToday ? 'Hoy' : item.nextDate}
                </span>
              </div>
            ))}

            {pendingTasks.slice(0, 3).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 dark:border-slate-800 p-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 dark:text-slate-100 truncate">{t.title}</p>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                    {t.category} · {t.assigneeName || 'Familia'}
                  </p>
                </div>
                <span className="text-xs font-medium text-stone-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                  {t.dueDate}
                </span>
              </div>
            ))}

            {upcomingWaterings.length === 0 && pendingTasks.length === 0 && (
              <p className="text-xs text-stone-500 dark:text-slate-400 py-3">
                Todavía no hay riegos programados ni tareas pendientes. Agregá plantas o programá labores en el calendario.
              </p>
            )}
          </div>
        </div>

        {/* Últimas identificaciones + Favoritas + Proyectos */}
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-stone-900 dark:text-slate-100 flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-500" />
              Favoritas, proyectos e identificaciones recientes
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('sources')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Registro de fuentes
            </button>
          </div>

          {/* Favoritas */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400 mb-1.5">
              Plantas favoritas ({favoritePlants.length})
            </p>
            {favoritePlants.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Marcá estrellas o corazones en Mis Plantas para destacar tus especies preferidas.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {favoritePlants.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onNavigateTab('myplants')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-rose-100/70"
                  >
                    <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                    <span>{p.commonName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Proyectos de jardines */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400 mb-1.5">
              Proyectos de jardines ({gardenDesigns.length})
            </p>
            {gardenDesigns.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Creá tu primer plano 2D en el Diseñador de Jardines usando plantillas editables.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {gardenDesigns.slice(0, 4).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onNavigateTab('designer')}
                    className="text-left rounded-xl border border-stone-200 dark:border-slate-800 p-2 hover:border-emerald-400 transition-colors"
                  >
                    <p className="text-xs font-semibold text-stone-900 dark:text-slate-100 truncate">{d.name}</p>
                    <p className="text-[11px] text-stone-500 dark:text-slate-400">
                      {d.styleTemplate} · {d.widthM}×{d.lengthM} m
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Últimas identificaciones */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400 mb-1.5">
              Últimas identificaciones y consultas ({recentIdentifications.length})
            </p>
            {recentIdentifications.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Las identificaciones con Pl@ntNet y consultas botánicas quedan registradas automáticamente aquí.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recentIdentifications.slice(0, 3).map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-stone-700 dark:text-slate-200">
                      <strong>{rec.sourceName}:</strong> {rec.queriedTopic}
                    </span>
                    <a
                      href={rec.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                    >
                      Fuente
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 15 Quick Access Functions Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-stone-900 dark:text-slate-100 flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-emerald-600" />
            Accesos rápidos a las 15 funciones del módulo
          </h3>
          <span className="text-xs text-stone-500 dark:text-slate-400">Seleccioná un área</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {FIFTEEN_FUNCTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateTab(item.id)}
                className="group text-left rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-emerald-500 dark:hover:border-emerald-500 transition-all flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-semibold text-stone-400 dark:text-slate-500 tabular-nums">
                    {String(item.num).padStart(2, '0')}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                    {item.label}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real Botanical Photography Showcase (iNaturalist & Registered Garden Plants) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-slate-100">
              Fotografías reales de especies y tu jardín
            </h3>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Imágenes botánicas reales de iNaturalist (con licencia) y ejemplares registrados en tu hogar.
            </p>
          </div>
          {loadingShowcase && (
            <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Cargando fotos reales...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {showcaseHits.map((hit) => (
            <div
              key={hit.key}
              className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <PlantPhoto src={hit.imageUrl} alt={hit.commonName || hit.scientificName} className="w-full h-40" />
                <div className="p-3.5">
                  <p className="text-sm font-bold text-stone-900 dark:text-slate-100 truncate">
                    {hit.commonName || hit.scientificName}
                  </p>
                  <p className="text-xs italic text-stone-500 dark:text-slate-400 truncate">{hit.scientificName}</p>
                  <p className="text-[11px] text-stone-400 dark:text-slate-500 mt-1">
                    Fuente: {hit.sources.join(' + ')}
                  </p>
                </div>
              </div>
              <div className="px-3.5 pb-3.5">
                <button
                  type="button"
                  disabled={openingSci === hit.scientificName}
                  onClick={() => handleOpenShowcaseSheet(hit)}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  {openingSci === hit.scientificName ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Abriendo ficha...
                    </>
                  ) : (
                    <>
                      Ver ficha botánica
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}

          {showcaseHits.length === 0 &&
            gardenPlants.slice(0, 4).map((p) => (
              <div
                key={p.id}
                onClick={() => onNavigateTab('myplants')}
                className="cursor-pointer rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-emerald-400 transition-colors"
              >
                <PlantPhoto src={p.externalPhotoUrl} alt={p.commonName} className="w-full h-40" />
                <div className="p-3.5">
                  <p className="text-sm font-bold text-stone-900 dark:text-slate-100 truncate">{p.commonName}</p>
                  <p className="text-xs italic text-stone-500 dark:text-slate-400 truncate">
                    {p.scientificName || 'Sin nombre científico'}
                  </p>
                  <p className="text-[11px] text-stone-400 dark:text-slate-500 mt-1">{p.location}</p>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
