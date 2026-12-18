import React, { createContext, useContext, useEffect, useState } from 'react';
import { ALL_MODULES, type ModuleKey } from '../types';

export type DisplayFontOption =
  | 'Outfit'
  | 'Bricolage Grotesque'
  | 'Plus Jakarta Sans'
  | 'Manrope'
  | 'Urbanist'
  | 'Fraunces'
  | 'Lora';

export type BodyFontOption = 'Plus Jakarta Sans' | 'Manrope' | 'DM Sans' | 'Outfit' | 'Lora';
export type MonoFontOption = 'JetBrains Mono' | 'Space Mono' | 'IBM Plex Mono';

export type LetterSpacingOption = 'tight' | 'normal' | 'relaxed' | 'wide';
export type FontWeightOption = 'normal' | 'medium' | 'semibold';
export type LineHeightOption = 'compact' | 'normal' | 'airy';
export type CanvasToneOption = 'slate' | 'pure' | 'stone' | 'midnight' | 'forest' | 'oled';
export type SurfaceStyleOption = 'clean' | 'elevated' | 'glass' | 'contrast';
export type RadiusScaleOption = 'sharp' | 'balanced' | 'modern' | 'pill';
export type GlassBlurOption = 'none' | 'subtle' | 'strong';
export type ContainerWidthOption = 'compact' | 'standard' | 'wide' | 'full';
export type DensityOption = 'compact' | 'comfortable' | 'spacious';
export type SidebarModeOption = 'expanded' | 'rail' | 'topbar';
export type MobileNavStyleOption = 'dock' | 'floating' | 'hidden';
export type DashboardColumnsOption = 'auto' | 'single' | 'split';

export type DashboardSectionId =
  | 'kpis'
  | 'today'
  | 'hoy_familia'
  | 'launchers'
  | 'tasks'
  | 'family'
  | 'shopping_repairs'
  | 'projects_loans'
  | 'board'
  | 'alerts'
  | 'fleet_pets'
  | 'events';

export const DASHBOARD_SECTION_META: Record<DashboardSectionId, { label: string; description: string }> = {
  kpis: { label: 'Indicadores clave (KPIs)', description: 'Ingresos, gastos, balance y avance de tareas' },
  today: { label: 'Agenda del día', description: 'Franja rápida con los eventos de hoy' },
  hoy_familia: { label: 'Hoy en Casa', description: 'Menú del día, cumpleaños cercanos, escuela y salud' },
  launchers: { label: 'Accesos directos', description: 'Grilla de acceso rápido a módulos del hogar' },
  tasks: { label: 'Tareas pendientes', description: 'Actividades por completar en casa y jardín' },
  family: { label: 'Familia y puntos', description: 'Reparto de tareas y puntaje por integrante' },
  shopping_repairs: { label: 'Compras y reparaciones', description: 'Resumen de lista activa y mantenimiento' },
  projects_loans: { label: 'Proyectos y préstamos', description: 'Avance de obras y herramientas prestadas' },
  board: { label: 'Tablón y votaciones', description: 'Notas fijadas, claves Wi-Fi y encuestas' },
  alerts: { label: 'Alertas y vencimientos', description: 'Facturas, stock, VTV, seguros y garantías' },
  fleet_pets: { label: 'Flota y mascotas', description: 'Vehículos y fichas de cuidado animal' },
  events: { label: 'Próximos eventos', description: 'Calendario y recordatorios cercanos' },
};

export interface UiPreferences {
  // Typography
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  monoFont: MonoFontOption;
  fontScale: number; // 0.88 - 1.24
  headingScale: number; // 0.9 - 1.3
  letterSpacing: LetterSpacingOption;
  fontWeightMode: FontWeightOption;
  lineHeightMode: LineHeightOption;

  // Colors & Surface
  canvasTone: CanvasToneOption;
  customAccentHex: string | null;
  surfaceStyle: SurfaceStyleOption;
  radiusScale: RadiusScaleOption;
  glassBlur: GlassBlurOption;

  // Layout & Responsive Navigation
  containerWidth: ContainerWidthOption;
  density: DensityOption;
  sidebarMode: SidebarModeOption;
  navRailCollapsed: boolean;
  navSubPanelVisible: boolean;
  navPanel2Width: number;
  navPanel3Width: number;
  mobileNavStyle: MobileNavStyleOption;
  mobileBottomTabs: ModuleKey[];
  showMobileModuleStrip: boolean;
  showFloatingStudioButton: boolean;

  // Live Studio & Content Customization
  liveEditMode: boolean;
  customGreetingTitle: string;
  customModuleLabels: Partial<Record<ModuleKey, string>>;
  pinnedModules: ModuleKey[];
  dashboardSections: DashboardSectionId[];
  hiddenDashboardSections: DashboardSectionId[];
  dashboardColumns: DashboardColumnsOption;

  // Accessibility & Privacy
  reducedMotion: boolean;
  highContrast: boolean;
  privacyHideAmounts: boolean;
}

export const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionId[] = [
  'kpis',
  'today',
  'hoy_familia',
  'launchers',
  'tasks',
  'family',
  'shopping_repairs',
  'projects_loans',
  'board',
  'alerts',
  'fleet_pets',
  'events',
];

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  displayFont: 'Outfit',
  bodyFont: 'Plus Jakarta Sans',
  monoFont: 'JetBrains Mono',
  fontScale: 1,
  headingScale: 1,
  letterSpacing: 'normal',
  fontWeightMode: 'normal',
  lineHeightMode: 'normal',

  canvasTone: 'slate',
  customAccentHex: null,
  surfaceStyle: 'clean',
  radiusScale: 'modern',
  glassBlur: 'subtle',

  containerWidth: 'wide',
  density: 'comfortable',
  sidebarMode: 'expanded',
  navRailCollapsed: false,
  navSubPanelVisible: true,
  navPanel2Width: 236,
  navPanel3Width: 214,
  mobileNavStyle: 'floating',
  mobileBottomTabs: ['dashboard', 'finances', 'shopping', 'chores'],
  showMobileModuleStrip: true,
  showFloatingStudioButton: true,

  liveEditMode: false,
  customGreetingTitle: '',
  customModuleLabels: {},
  pinnedModules: ['finances', 'shopping', 'chores', 'garden'],
  dashboardSections: DEFAULT_DASHBOARD_SECTIONS,
  hiddenDashboardSections: [],
  dashboardColumns: 'auto',

  reducedMotion: false,
  highContrast: false,
  privacyHideAmounts: false,
};

export interface UiPresetDefinition {
  id: string;
  name: string;
  description: string;
  recommendedTheme?: 'light' | 'dark';
  patch: Partial<UiPreferences>;
}

export const UI_PRESETS: UiPresetDefinition[] = [
  {
    id: 'moderno_editorial',
    name: 'Moderno Editorial',
    description: 'Outfit + Plus Jakarta Sans, bordes suaves, isla flotante en celular.',
    patch: {
      displayFont: 'Outfit',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
      fontScale: 1,
      headingScale: 1.05,
      letterSpacing: 'normal',
      fontWeightMode: 'normal',
      canvasTone: 'slate',
      surfaceStyle: 'clean',
      radiusScale: 'modern',
      density: 'comfortable',
      mobileNavStyle: 'floating',
      containerWidth: 'wide',
    },
  },
  {
    id: 'ultra_lectura_movil',
    name: 'Ultra Lectura Móvil',
    description: 'Letras más grandes (112%), peso medio, espaciado claro y alto contraste.',
    patch: {
      displayFont: 'Plus Jakarta Sans',
      bodyFont: 'Plus Jakarta Sans',
      fontScale: 1.12,
      headingScale: 1.1,
      letterSpacing: 'relaxed',
      fontWeightMode: 'medium',
      lineHeightMode: 'airy',
      canvasTone: 'pure',
      surfaceStyle: 'contrast',
      radiusScale: 'modern',
      density: 'spacious',
      highContrast: true,
      mobileNavStyle: 'dock',
    },
  },
  {
    id: 'ejecutivo_compacto',
    name: 'Ejecutivo Compacto PC',
    description: 'Manrope + JetBrains Mono, barra lateral de íconos y densidad compacta.',
    patch: {
      displayFont: 'Manrope',
      bodyFont: 'Manrope',
      monoFont: 'JetBrains Mono',
      fontScale: 0.94,
      headingScale: 0.96,
      letterSpacing: 'tight',
      density: 'compact',
      sidebarMode: 'rail',
      containerWidth: 'full',
      surfaceStyle: 'clean',
      radiusScale: 'balanced',
    },
  },
  {
    id: 'oled_nocturno',
    name: 'OLED Nocturno Puro',
    description: 'Negro absoluto #000, acento cristalino y contraste nítido para ahorro de batería.',
    recommendedTheme: 'dark',
    patch: {
      displayFont: 'Urbanist',
      bodyFont: 'DM Sans',
      canvasTone: 'oled',
      surfaceStyle: 'contrast',
      radiusScale: 'modern',
      fontScale: 1.02,
      highContrast: false,
      mobileNavStyle: 'floating',
    },
  },
  {
    id: 'calido_organico',
    name: 'Cálido Orgánico',
    description: 'Fraunces editorial en títulos sobre tonos piedra cálidos y bordes suaves.',
    recommendedTheme: 'light',
    patch: {
      displayFont: 'Fraunces',
      bodyFont: 'Plus Jakarta Sans',
      canvasTone: 'stone',
      surfaceStyle: 'elevated',
      radiusScale: 'pill',
      density: 'spacious',
      letterSpacing: 'normal',
      fontScale: 1.02,
    },
  },
  {
    id: 'minimal_cristal',
    name: 'Cristal Translúcido',
    description: 'Tarjetas con desenfoque suave y tipografía Bricolage Grotesque.',
    patch: {
      displayFont: 'Bricolage Grotesque',
      bodyFont: 'DM Sans',
      canvasTone: 'midnight',
      surfaceStyle: 'glass',
      glassBlur: 'strong',
      radiusScale: 'modern',
      density: 'comfortable',
    },
  },
];

const STORAGE_KEY = 'nexohogar_ui_ultra_v2';

function darkenHex(hex: string, ratio = 0.16): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#0f766e';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - ratio)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - ratio)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - ratio)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lightenHex(hex: string, amount = 0.9): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#f0fdfa';
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function loadInitialPreferences(): UiPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UI_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    const mergedSections = Array.isArray(parsed.dashboardSections) && parsed.dashboardSections.length > 0
      ? [
          ...parsed.dashboardSections.filter((s): s is DashboardSectionId => DEFAULT_DASHBOARD_SECTIONS.includes(s)),
          ...DEFAULT_DASHBOARD_SECTIONS.filter((s) => !parsed.dashboardSections!.includes(s)),
        ]
      : DEFAULT_DASHBOARD_SECTIONS;

    return {
      ...DEFAULT_UI_PREFERENCES,
      ...parsed,
      dashboardSections: mergedSections,
      hiddenDashboardSections: Array.isArray(parsed.hiddenDashboardSections)
        ? parsed.hiddenDashboardSections.filter((s): s is DashboardSectionId => DEFAULT_DASHBOARD_SECTIONS.includes(s))
        : [],
      mobileBottomTabs:
        Array.isArray(parsed.mobileBottomTabs) && parsed.mobileBottomTabs.length === 4
          ? parsed.mobileBottomTabs
          : DEFAULT_UI_PREFERENCES.mobileBottomTabs,
      navPanel2Width:
        typeof parsed.navPanel2Width === 'number'
          ? Math.min(320, Math.max(200, parsed.navPanel2Width))
          : DEFAULT_UI_PREFERENCES.navPanel2Width,
      navPanel3Width:
        typeof parsed.navPanel3Width === 'number'
          ? Math.min(320, Math.max(185, parsed.navPanel3Width))
          : DEFAULT_UI_PREFERENCES.navPanel3Width,
      pinnedModules: Array.isArray(parsed.pinnedModules)
        ? parsed.pinnedModules
        : DEFAULT_UI_PREFERENCES.pinnedModules,
      customModuleLabels:
        parsed.customModuleLabels && typeof parsed.customModuleLabels === 'object'
          ? parsed.customModuleLabels
          : {},
    };
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

export interface SubNavRequest {
  module: ModuleKey;
  subKey: string;
  tick: number;
}

interface UiPreferencesContextValue {
  prefs: UiPreferences;
  studioOpen: boolean;
  setStudioOpen: (open: boolean) => void;
  subNavRequest: SubNavRequest | null;
  requestSubNav: (module: ModuleKey, subKey: string) => void;
  updatePrefs: (patch: Partial<UiPreferences>) => void;
  applyPreset: (presetId: string) => UiPresetDefinition | null;
  resetPrefs: () => void;
  getModuleLabel: (key: ModuleKey) => string;
  setCustomModuleLabel: (key: ModuleKey, label: string) => void;
  togglePinnedModule: (key: ModuleKey) => void;
  reorderPinnedModule: (key: ModuleKey, direction: 'up' | 'down') => void;
  toggleDashboardSection: (id: DashboardSectionId) => void;
  moveDashboardSection: (id: DashboardSectionId, direction: 'up' | 'down') => void;
  exportPrefsJson: () => string;
  importPrefsJson: (raw: string) => boolean;
}

const UiPreferencesContext = createContext<UiPreferencesContextValue | null>(null);

export const UiPreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<UiPreferences>(loadInitialPreferences);
  const [studioOpen, setStudioOpen] = useState(false);
  const [subNavRequest, setSubNavRequest] = useState<SubNavRequest | null>(null);

  const requestSubNav = (module: ModuleKey, subKey: string) => {
    setSubNavRequest({ module, subKey, tick: Date.now() + Math.random() });
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }

    const root = document.documentElement;
    const displayStack =
      prefs.displayFont === 'Fraunces' || prefs.displayFont === 'Lora'
        ? `'${prefs.displayFont}', Georgia, serif`
        : `'${prefs.displayFont}', 'Plus Jakarta Sans', system-ui, sans-serif`;
    const bodyStack =
      prefs.bodyFont === 'Lora'
        ? `'Lora', Georgia, serif`
        : `'${prefs.bodyFont}', 'Plus Jakarta Sans', system-ui, sans-serif`;
    const monoStack = `'${prefs.monoFont}', ui-monospace, monospace`;

    root.style.setProperty('--font-display', displayStack);
    root.style.setProperty('--font-body', bodyStack);
    root.style.setProperty('--font-mono', monoStack);

    root.style.setProperty('--ui-font-scale', String(prefs.fontScale));
    root.style.setProperty('--ui-heading-scale', String(prefs.headingScale));

    const lsMap: Record<LetterSpacingOption, string> = {
      tight: '-0.015em',
      normal: '0em',
      relaxed: '0.02em',
      wide: '0.04em',
    };
    root.style.setProperty('--ui-letter-spacing', lsMap[prefs.letterSpacing]);

    const lhMap: Record<LineHeightOption, string> = {
      compact: '1.35',
      normal: '1.55',
      airy: '1.75',
    };
    root.style.setProperty('--ui-line-height', lhMap[prefs.lineHeightMode]);

    const weightMap: Record<FontWeightOption, string> = {
      normal: '400',
      medium: '500',
      semibold: '600',
    };
    root.style.setProperty('--ui-body-weight', weightMap[prefs.fontWeightMode]);

    const cardRadiusMap: Record<RadiusScaleOption, string> = {
      sharp: '8px',
      balanced: '14px',
      modern: '18px',
      pill: '26px',
    };
    const btnRadiusMap: Record<RadiusScaleOption, string> = {
      sharp: '6px',
      balanced: '10px',
      modern: '12px',
      pill: '9999px',
    };
    root.style.setProperty('--ui-radius-card', cardRadiusMap[prefs.radiusScale]);
    root.style.setProperty('--ui-radius-btn', btnRadiusMap[prefs.radiusScale]);

    const blurMap: Record<GlassBlurOption, string> = {
      none: '0px',
      subtle: '10px',
      strong: '22px',
    };
    root.style.setProperty('--ui-blur', blurMap[prefs.glassBlur]);

    if (prefs.customAccentHex && /^#[0-9a-fA-F]{6}$/.test(prefs.customAccentHex)) {
      root.style.setProperty('--accent-600', prefs.customAccentHex);
      root.style.setProperty('--accent-700', darkenHex(prefs.customAccentHex, 0.18));
      root.style.setProperty('--accent-500', prefs.customAccentHex);
      root.style.setProperty('--accent-50', lightenHex(prefs.customAccentHex, 0.91));
    } else {
      root.style.removeProperty('--accent-600');
      root.style.removeProperty('--accent-700');
      root.style.removeProperty('--accent-500');
      root.style.removeProperty('--accent-50');
    }

    root.setAttribute('data-canvas', prefs.canvasTone);
    root.setAttribute('data-surface', prefs.surfaceStyle);
    root.setAttribute('data-density', prefs.density);
    root.setAttribute('data-contrast', prefs.highContrast ? 'high' : 'normal');
    root.setAttribute('data-motion', prefs.reducedMotion ? 'reduced' : 'full');
    root.setAttribute('data-privacy', prefs.privacyHideAmounts ? 'true' : 'false');
  }, [prefs]);

  const updatePrefs = (patch: Partial<UiPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  };

  const applyPreset = (presetId: string) => {
    const found = UI_PRESETS.find((p) => p.id === presetId);
    if (!found) return null;
    setPrefs((prev) => ({ ...prev, ...found.patch }));
    return found;
  };

  const resetPrefs = () => {
    setPrefs(DEFAULT_UI_PREFERENCES);
  };

  const getModuleLabel = (key: ModuleKey): string => {
    const custom = prefs.customModuleLabels?.[key]?.trim();
    if (custom) return custom;
    return ALL_MODULES.find((m) => m.key === key)?.label || key;
  };

  const setCustomModuleLabel = (key: ModuleKey, label: string) => {
    setPrefs((prev) => {
      const next = { ...(prev.customModuleLabels || {}) };
      if (!label.trim()) {
        delete next[key];
      } else {
        next[key] = label.slice(0, 32);
      }
      return { ...prev, customModuleLabels: next };
    });
  };

  const togglePinnedModule = (key: ModuleKey) => {
    setPrefs((prev) => {
      const exists = prev.pinnedModules.includes(key);
      return {
        ...prev,
        pinnedModules: exists
          ? prev.pinnedModules.filter((k) => k !== key)
          : [...prev.pinnedModules, key],
      };
    });
  };

  const reorderPinnedModule = (key: ModuleKey, direction: 'up' | 'down') => {
    setPrefs((prev) => {
      const idx = prev.pinnedModules.indexOf(key);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.pinnedModules.length) return prev;
      const next = [...prev.pinnedModules];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, pinnedModules: next };
    });
  };

  const toggleDashboardSection = (id: DashboardSectionId) => {
    setPrefs((prev) => {
      const hidden = prev.hiddenDashboardSections.includes(id);
      return {
        ...prev,
        hiddenDashboardSections: hidden
          ? prev.hiddenDashboardSections.filter((s) => s !== id)
          : [...prev.hiddenDashboardSections, id],
      };
    });
  };

  const moveDashboardSection = (id: DashboardSectionId, direction: 'up' | 'down') => {
    setPrefs((prev) => {
      const idx = prev.dashboardSections.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.dashboardSections.length) return prev;
      const next = [...prev.dashboardSections];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, dashboardSections: next };
    });
  };

  const exportPrefsJson = () => JSON.stringify(prefs, null, 2);

  const importPrefsJson = (raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      if (!parsed || typeof parsed !== 'object') return false;
      setPrefs((prev) => ({
        ...prev,
        ...parsed,
        dashboardSections:
          Array.isArray(parsed.dashboardSections) && parsed.dashboardSections.length > 0
            ? parsed.dashboardSections.filter((s): s is DashboardSectionId => DEFAULT_DASHBOARD_SECTIONS.includes(s))
            : prev.dashboardSections,
      }));
      return true;
    } catch {
      return false;
    }
  };

  return (
    <UiPreferencesContext.Provider
      value={{
        prefs,
        studioOpen,
        setStudioOpen,
        subNavRequest,
        requestSubNav,
        updatePrefs,
        applyPreset,
        resetPrefs,
        getModuleLabel,
        setCustomModuleLabel,
        togglePinnedModule,
        reorderPinnedModule,
        toggleDashboardSection,
        moveDashboardSection,
        exportPrefsJson,
        importPrefsJson,
      }}
    >
      {children}
    </UiPreferencesContext.Provider>
  );
};

export function useUiPreferences(): UiPreferencesContextValue {
  const ctx = useContext(UiPreferencesContext);
  if (!ctx) throw new Error('useUiPreferences must be used within UiPreferencesProvider');
  return ctx;
}
