import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Bug,
  Calculator,
  Calendar,
  Camera,
  Compass,
  Droplets,
  Flower2,
  GitCompare,
  LayoutDashboard,
  Leaf,
  Package,
  PencilRuler,
  Search,
  ShieldCheck,
  Sprout,
  Stethoscope,
} from 'lucide-react';
import { useUiPreferences } from '../context/UiPreferencesContext';
import {
  type BotanicalSpeciesSheet,
  type PlantNetCandidate,
} from '../services/gardenApi';
import { BotanicalExplorerTab } from './garden/BotanicalExplorerTab';
import { DiagnosticsTab } from './garden/DiagnosticsTab';
import { GardenCalculatorsTab } from './garden/GardenCalculatorsTab';
import { GardenCalendarAndCareTab } from './garden/GardenCalendarAndCareTab';
import {
  GardenDashboardTab,
  type GardenSubModuleId,
} from './garden/GardenDashboardTab';
import { GardenDesigner2DTab } from './garden/GardenDesigner2DTab';
import { GardenMaterialsTab } from './garden/GardenMaterialsTab';
import { GardenReportsAndSourcesTab } from './garden/GardenReportsAndSourcesTab';
import { BotanicalSpeciesSheetModal } from './garden/GardenSharedUi';
import { HuertaTab } from './garden/HuertaTab';
import { MyPlantsTab, type PrefillNewPlant } from './garden/MyPlantsTab';
import { PlantIdentifierTab } from './garden/PlantIdentifierTab';

interface NavTabItem {
  id: GardenSubModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const GARDEN_NAV_TABS: NavTabItem[] = [
  { id: 'panel', label: 'Panel Principal', icon: LayoutDashboard },
  { id: 'identify', label: 'Identificar Planta', icon: Camera },
  { id: 'search', label: 'Buscador Botánico', icon: Search },
  { id: 'similar', label: 'Plantas Similares', icon: GitCompare },
  { id: 'catalog', label: 'Catálogo', icon: BookOpen },
  { id: 'myplants', label: 'Mis Plantas', icon: Flower2 },
  { id: 'diagnostics', label: 'Diagnóstico', icon: Stethoscope },
  { id: 'pests', label: 'Plagas y Enfermedades', icon: Bug },
  { id: 'designer', label: 'Diseñador 2D', icon: PencilRuler },
  { id: 'landscape', label: 'Paisajismo', icon: Compass },
  { id: 'calendar', label: 'Calendario', icon: Calendar },
  { id: 'watering', label: 'Riego y Clima', icon: Droplets },
  { id: 'calculators', label: 'Calculadoras', icon: Calculator },
  { id: 'huerta', label: 'Huerta y Cultivos', icon: Sprout },
  { id: 'materials', label: 'Materiales', icon: Package },
  { id: 'reports', label: 'Informes', icon: BarChart3 },
  { id: 'sources', label: 'Fuentes', icon: ShieldCheck },
];

export const GardenSuiteModule: React.FC = () => {
  const [activeTab, setActiveTab] = useState<GardenSubModuleId>('panel');
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module === 'garden') {
      setActiveTab(subNavRequest.subKey as GardenSubModuleId);
    }
  }, [subNavRequest]);
  const [searchPrefill, setSearchPrefill] = useState<string>('');
  const [prefillNewPlant, setPrefillNewPlant] = useState<PrefillNewPlant | null>(null);
  const [activeSheet, setActiveSheet] = useState<BotanicalSpeciesSheet | null>(null);

  const handleOpenSheet = (sheet: BotanicalSpeciesSheet) => {
    setActiveSheet(sheet);
  };

  const handleAddCandidateToCollection = (cand: PlantNetCandidate, firstPhotoDataUrl?: string) => {
    setPrefillNewPlant({
      commonName: cand.commonNames[0] || cand.scientificName,
      scientificName: cand.scientificName,
      speciesSource: cand.source,
      speciesExternalId: cand.gbifId || cand.powoId || '',
      familyName: cand.family,
      genusName: cand.genus,
      externalPhotoUrl: cand.images[0]?.url || '',
      initialPhotoDataUrl: firstPhotoDataUrl,
    });
    setActiveTab('myplants');
  };

  const handleAddSearchHitToCollection = (hit: {
    commonName: string;
    scientificName: string;
    imageUrl?: string | null;
    source?: string;
  }) => {
    setPrefillNewPlant({
      commonName: hit.commonName || hit.scientificName,
      scientificName: hit.scientificName,
      speciesSource: hit.source || 'Catálogo botánico',
      externalPhotoUrl: hit.imageUrl || '',
    });
    setActiveTab('myplants');
  };

  const handleAddSheetToCollection = (sheet: BotanicalSpeciesSheet) => {
    setPrefillNewPlant({
      commonName: sheet.primaryCommonName || sheet.scientificName,
      scientificName: sheet.scientificName,
      speciesSource: sheet.identificacion.fuenteIdentificacion.value || 'Fichas botánicas externas',
      speciesExternalId: String(sheet.perenualId || sheet.gbifKey || sheet.inatTaxonId || ''),
      familyName: sheet.identificacion.familia.value || '',
      genusName: sheet.identificacion.genero.value || '',
      externalPhotoUrl: sheet.mainImageUrl || '',
    });
    setActiveSheet(null);
    setActiveTab('myplants');
  };

  const handleGoToManualSearch = (prefill?: string) => {
    setSearchPrefill(prefill || '');
    setActiveTab('search');
  };

  const explorerSubView: 'search' | 'catalog' | 'similar' | 'landscape' =
    activeTab === 'catalog'
      ? 'catalog'
      : activeTab === 'similar'
      ? 'similar'
      : activeTab === 'landscape'
      ? 'landscape'
      : 'search';

  return (
    <div className="space-y-5">
      {/* Top Sticky Subnavigation */}
      <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-stone-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Leaf className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-stone-900 dark:text-slate-100 leading-tight">
                Jardín y Espacios Exteriores
              </h1>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Botánica verificada, paisajismo 2D, diagnóstico fitosanitario y huerta familiar
              </p>
            </div>
          </div>

          {activeTab !== 'panel' && (
            <button
              type="button"
              onClick={() => setActiveTab('panel')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver al Panel Principal
            </button>
          )}
        </div>

        <nav
          aria-label="Subsecciones de Jardín"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin"
        >
          {GARDEN_NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-stone-100/80 dark:bg-slate-800/80 text-stone-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-800 dark:hover:text-emerald-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active View Content */}
      {activeTab === 'panel' && (
        <GardenDashboardTab
          onNavigateTab={(tab) => setActiveTab(tab)}
          onOpenSheet={handleOpenSheet}
        />
      )}

      {activeTab === 'identify' && (
        <PlantIdentifierTab
          onOpenSheet={handleOpenSheet}
          onQuickSaveToCollection={handleAddCandidateToCollection}
          onGoToManualSearch={handleGoToManualSearch}
        />
      )}

      {(activeTab === 'search' ||
        activeTab === 'similar' ||
        activeTab === 'catalog' ||
        activeTab === 'landscape') && (
        <BotanicalExplorerTab
          initialQuery={searchPrefill}
          initialSubView={explorerSubView}
          onOpenSheet={handleOpenSheet}
          onAddToCollection={handleAddSearchHitToCollection}
        />
      )}

      {activeTab === 'myplants' && (
        <MyPlantsTab
          prefillPlant={prefillNewPlant}
          onClearPrefill={() => setPrefillNewPlant(null)}
          onOpenSheet={handleOpenSheet}
        />
      )}

      {(activeTab === 'diagnostics' || activeTab === 'pests') && <DiagnosticsTab />}

      {activeTab === 'designer' && <GardenDesigner2DTab />}

      {(activeTab === 'calendar' || activeTab === 'watering') && (
        <GardenCalendarAndCareTab
          initialView={activeTab === 'watering' ? 'watering' : 'month'}
        />
      )}

      {activeTab === 'calculators' && <GardenCalculatorsTab />}

      {activeTab === 'huerta' && <HuertaTab />}

      {activeTab === 'materials' && <GardenMaterialsTab />}

      {(activeTab === 'reports' || activeTab === 'sources') && (
        <GardenReportsAndSourcesTab
          initialSubView={activeTab === 'sources' ? 'sources' : 'reports'}
        />
      )}

      {/* Global Verified Botanical Species Sheet Modal */}
      <BotanicalSpeciesSheetModal
        sheet={activeSheet}
        onClose={() => setActiveSheet(null)}
        onAddPlantToCollection={handleAddSheetToCollection}
        onSelectSpecies={(nextSheet) => setActiveSheet(nextSheet)}
      />
    </div>
  );
};
