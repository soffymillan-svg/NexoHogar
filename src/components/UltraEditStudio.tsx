import React, { useState } from 'react';
import {
  Accessibility,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  LayoutGrid,
  MonitorSmartphone,
  Moon,
  Palette,
  Pencil,
  RotateCcw,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DASHBOARD_SECTION_META,
  UI_PRESETS,
  useUiPreferences,
  type BodyFontOption,
  type CanvasToneOption,
  type ContainerWidthOption,
  type DashboardColumnsOption,
  type DensityOption,
  type DisplayFontOption,
  type FontWeightOption,
  type GlassBlurOption,
  type LetterSpacingOption,
  type LineHeightOption,
  type MobileNavStyleOption,
  type MonoFontOption,
  type RadiusScaleOption,
  type SidebarModeOption,
  type SurfaceStyleOption,
} from '../context/UiPreferencesContext';
import { ALL_MODULES, type AccentColor, type ModuleKey } from '../types';

type StudioTab = 'letras' | 'colores' | 'layout' | 'panel' | 'presets' | 'accesibilidad';

const DISPLAY_FONT_OPTIONS: Array<{ id: DisplayFontOption; label: string; tag: string }> = [
  { id: 'Outfit', label: 'Outfit', tag: 'Geométrica moderna' },
  { id: 'Bricolage Grotesque', label: 'Bricolage Grotesque', tag: 'Editorial expresiva' },
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', tag: 'Tech limpia' },
  { id: 'Manrope', label: 'Manrope', tag: 'Neogrotesca nítida' },
  { id: 'Urbanist', label: 'Urbanist', tag: 'Minimal estilizada' },
  { id: 'Fraunces', label: 'Fraunces', tag: 'Serif contemporánea' },
  { id: 'Lora', label: 'Lora', tag: 'Editorial clásica' },
];

const BODY_FONT_OPTIONS: Array<{ id: BodyFontOption; label: string; tag: string }> = [
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', tag: 'Máxima legibilidad' },
  { id: 'Manrope', label: 'Manrope', tag: 'Compacta clara' },
  { id: 'DM Sans', label: 'DM Sans', tag: 'Suave equilibrada' },
  { id: 'Outfit', label: 'Outfit', tag: 'Geométrica uniforme' },
  { id: 'Lora', label: 'Lora', tag: 'Lectura tipo revista' },
];

const MONO_FONT_OPTIONS: Array<{ id: MonoFontOption; label: string }> = [
  { id: 'JetBrains Mono', label: 'JetBrains Mono' },
  { id: 'Space Mono', label: 'Space Mono' },
  { id: 'IBM Plex Mono', label: 'IBM Plex Mono' },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: 'emerald', label: 'Esmeralda', swatch: '#0d9488' },
  { id: 'indigo', label: 'Índigo', swatch: '#4f46e5' },
  { id: 'amber', label: 'Ámbar', swatch: '#d97706' },
  { id: 'rose', label: 'Rosa', swatch: '#e11d48' },
  { id: 'slate', label: 'Grafito', swatch: '#334155' },
];

const QUICK_CUSTOM_HEX = ['#059669', '#0284c7', '#7c3aed', '#db2777', '#ea580c', '#16a34a'];

const CANVAS_TONES: Array<{ id: CanvasToneOption; label: string; lightSwatch: string; darkSwatch: string }> = [
  { id: 'slate', label: 'Slate moderno', lightSwatch: '#f4f6f9', darkSwatch: '#090d16' },
  { id: 'pure', label: 'Blanco / Negro puro', lightSwatch: '#ffffff', darkSwatch: '#09090b' },
  { id: 'stone', label: 'Piedra cálida', lightSwatch: '#f6f5f2', darkSwatch: '#141311' },
  { id: 'midnight', label: 'Azul profundo', lightSwatch: '#eef2f7', darkSwatch: '#060b19' },
  { id: 'forest', label: 'Bosque natural', lightSwatch: '#f1f6f3', darkSwatch: '#07130f' },
  { id: 'oled', label: 'OLED Negro 0%', lightSwatch: '#f8fafc', darkSwatch: '#000000' },
];

export const UltraEditStudio: React.FC = () => {
  const { theme, accentColor, setTheme, setAccentColor, canRead, isModuleEnabled } = useApp();
  const {
    prefs,
    studioOpen,
    setStudioOpen,
    updatePrefs,
    applyPreset,
    resetPrefs,
    getModuleLabel,
    setCustomModuleLabel,
    togglePinnedModule,
    toggleDashboardSection,
    moveDashboardSection,
    exportPrefsJson,
    importPrefsJson,
  } = useUiPreferences();

  const [tab, setTab] = useState<StudioTab>('letras');
  const [moduleSearch, setModuleSearch] = useState('');
  const [importDraft, setImportDraft] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [tmdbKeyInput, setTmdbKeyInput] = useState(() => localStorage.getItem('nh_tmdb_api_key') || '');
  const [tmdbKeySaved, setTmdbKeySaved] = useState(false);

  const handleSaveTmdbKey = () => {
    const trimmed = tmdbKeyInput.trim();
    if (trimmed) {
      localStorage.setItem('nh_tmdb_api_key', trimmed);
    } else {
      localStorage.removeItem('nh_tmdb_api_key');
    }
    setTmdbKeySaved(true);
    setTimeout(() => setTmdbKeySaved(false), 2500);
  };

  if (!studioOpen) return null;

  const availableModules = ALL_MODULES.filter((m) => isModuleEnabled(m.key) && canRead(m.key));
  const filteredModules = moduleSearch.trim()
    ? availableModules.filter(
        (m) =>
          m.label.toLowerCase().includes(moduleSearch.toLowerCase()) ||
          getModuleLabel(m.key).toLowerCase().includes(moduleSearch.toLowerCase())
      )
    : availableModules;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportPrefsJson());
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setImportDraft(exportPrefsJson());
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportPrefsJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexohogar-edicion-ultra.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch">
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={() => setStudioOpen(false)}
      />

      <aside
        aria-label="Modo Edición Ultra"
        className="relative z-10 w-full sm:w-[500px] max-w-full h-[90dvh] sm:h-full rounded-t-3xl sm:rounded-none sm:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Mobile grab bar */}
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />

        {/* Studio Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-bg text-white flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate leading-tight">Modo Edición Ultra</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Personalizá letras, diseño, PC, celular y secciones en vivo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStudioOpen(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Cerrar estudio de edición"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Action Strip */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updatePrefs({ liveEditMode: !prefs.liveEditMode })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              prefs.liveEditMode
                ? 'accent-bg text-white shadow-sm'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            {prefs.liveEditMode ? 'Edición en vivo: ACTIVA' : 'Activar edición en vivo'}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updatePrefs({ privacyHideAmounts: !prefs.privacyHideAmounts })}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                prefs.privacyHideAmounts
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
              title="Ocultar montos monetarios"
            >
              {prefs.privacyHideAmounts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>Privacidad</span>
            </button>

            <button
              type="button"
              onClick={() => void setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
            </button>
          </div>
        </div>

        {/* Section Tabs (always fully visible without clipping on mobile & PC) */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-1.5 shrink-0 bg-slate-50/50 dark:bg-slate-950/30">
          {(
            [
              { id: 'letras', label: 'Letras', icon: Type },
              { id: 'colores', label: 'Colores', icon: Palette },
              { id: 'layout', label: 'PC y Móvil', icon: MonitorSmartphone },
              { id: 'panel', label: 'Panel y Módulos', icon: LayoutGrid },
              { id: 'presets', label: 'Presets', icon: Wand2 },
              { id: 'accesibilidad', label: 'Accesibilidad', icon: Accessibility },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 min-h-[38px] rounded-xl text-[11px] sm:text-xs font-semibold transition-colors min-w-0 ${
                  active
                    ? 'accent-bg text-white shadow-xs'
                    : 'bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Controls Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* TAB 1: TYPOGRAPHY */}
          {tab === 'letras' && (
            <div className="space-y-5">
              {/* Live Typography Preview Card */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Vista previa en vivo</p>
                <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Resumen familiar NexoHogar
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Así se leen los títulos, tarjetas y montos tanto en tu celular como en pantalla grande.
                </p>
                <p className="font-mono text-sm font-semibold accent-text tabular-nums">$ 248.590,00 · 14:35 hs</p>
              </div>

              {/* Display Font */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Letra para Títulos
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DISPLAY_FONT_OPTIONS.map((f) => {
                    const selected = prefs.displayFont === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updatePrefs({ displayFont: f.id })}
                        className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                          selected
                            ? 'accent-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-sm font-bold truncate" style={{ fontFamily: `'${f.id}', sans-serif` }}>
                          {f.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{f.tag}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Body Font */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Letra para Textos y Menús
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BODY_FONT_OPTIONS.map((f) => {
                    const selected = prefs.bodyFont === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updatePrefs({ bodyFont: f.id })}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors ${
                          selected
                            ? 'accent-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-xs font-semibold truncate" style={{ fontFamily: `'${f.id}', sans-serif` }}>
                          {f.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{f.tag}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mono Font */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Letra Numérica / Finanzas
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {MONO_FONT_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updatePrefs({ monoFont: f.id })}
                      className={`px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors truncate ${
                        prefs.monoFont === f.id
                          ? 'accent-border accent-soft-bg'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                      style={{ fontFamily: `'${f.id}', monospace` }}
                    >
                      {f.label.replace(' Mono', '')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Base Size Slider + Quick Buttons */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tamaño general de letra
                  </span>
                  <span className="font-mono font-bold accent-text tabular-nums">
                    {Math.round(prefs.fontScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.88}
                  max={1.24}
                  step={0.02}
                  value={prefs.fontScale}
                  onChange={(e) => updatePrefs({ fontScale: Number(e.target.value) })}
                  className="w-full"
                  style={{ accentColor: 'var(--accent-600)' }}
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'Compacta', val: 0.92 },
                    { label: 'Estándar', val: 1 },
                    { label: 'Cómoda', val: 1.08 },
                    { label: 'Grande', val: 1.18 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => updatePrefs({ fontScale: opt.val })}
                      className={`py-1.5 rounded-lg border text-[11px] font-medium ${
                        Math.abs(prefs.fontScale - opt.val) < 0.015
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Heading Scale */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Escala de títulos
                  </span>
                  <span className="font-mono font-bold accent-text tabular-nums">
                    {Math.round(prefs.headingScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.3}
                  step={0.05}
                  value={prefs.headingScale}
                  onChange={(e) => updatePrefs({ headingScale: Number(e.target.value) })}
                  className="w-full"
                  style={{ accentColor: 'var(--accent-600)' }}
                />
              </div>

              {/* Letter Spacing & Weight & Line Height */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                    Separación entre letras
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'tight', label: 'Junta' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'relaxed', label: 'Amplia' },
                        { id: 'wide', label: 'Abierta' },
                      ] as Array<{ id: LetterSpacingOption; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePrefs({ letterSpacing: opt.id })}
                        className={`py-1.5 rounded-lg border text-xs font-medium ${
                          prefs.letterSpacing === opt.id
                            ? 'accent-bg text-white border-transparent'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                      Grosor de lectura
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'normal', label: 'Fino' },
                          { id: 'medium', label: 'Medio' },
                          { id: 'semibold', label: 'Fuerte' },
                        ] as Array<{ id: FontWeightOption; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePrefs({ fontWeightMode: opt.id })}
                          className={`py-1.5 rounded-lg border text-[11px] font-medium ${
                            prefs.fontWeightMode === opt.id
                              ? 'accent-bg text-white border-transparent'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                      Interlineado
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'compact', label: 'Corto' },
                          { id: 'normal', label: 'Normal' },
                          { id: 'airy', label: 'Aireado' },
                        ] as Array<{ id: LineHeightOption; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePrefs({ lineHeightMode: opt.id })}
                          className={`py-1.5 rounded-lg border text-[11px] font-medium ${
                            prefs.lineHeightMode === opt.id
                              ? 'accent-bg text-white border-transparent'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COLORS & SURFACES */}
          {tab === 'colores' && (
            <div className="space-y-5">
              {/* Accent Colors */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Color principal de botones y acentos
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {ACCENT_OPTIONS.map((a) => {
                    const active = !prefs.customAccentHex && accentColor === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          updatePrefs({ customAccentHex: null });
                          void setAccentColor(a.id);
                        }}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border text-[11px] font-medium ${
                          active ? 'accent-border accent-soft-bg' : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full border border-white shadow-sm" style={{ backgroundColor: a.swatch }} />
                        <span className="truncate">{a.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Hex Picker */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <label className="text-xs text-slate-600 dark:text-slate-300 font-medium">Color libre:</label>
                  <input
                    type="color"
                    value={prefs.customAccentHex || '#0d9488'}
                    onChange={(e) => updatePrefs({ customAccentHex: e.target.value })}
                    className="w-9 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  {QUICK_CUSTOM_HEX.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updatePrefs({ customAccentHex: hex })}
                      className={`w-6 h-6 rounded-full border-2 ${
                        prefs.customAccentHex === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                  {prefs.customAccentHex && (
                    <button
                      type="button"
                      onClick={() => updatePrefs({ customAccentHex: null })}
                      className="text-[11px] text-slate-500 hover:underline ml-auto"
                    >
                      Usar estándar
                    </button>
                  )}
                </div>
              </div>

              {/* Canvas Palette */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Tono de fondo general
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CANVAS_TONES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updatePrefs({ canvasTone: c.id })}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        prefs.canvasTone === c.id
                          ? 'accent-border accent-soft-bg'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-lg border border-slate-300 dark:border-slate-600 shrink-0"
                        style={{ backgroundColor: theme === 'dark' ? c.darkSwatch : c.lightSwatch }}
                      />
                      <span className="text-xs font-semibold truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Card Surface Style */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Estilo de tarjetas y paneles
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'clean', label: 'Bordes limpios', desc: 'Minimalista plano 1px' },
                      { id: 'elevated', label: 'Elevación suave', desc: 'Sombras modernas sutiles' },
                      { id: 'glass', label: 'Cristal translúcido', desc: 'Efecto vidrio esmerilado' },
                      { id: 'contrast', label: 'Alto contraste', desc: 'Contornos muy marcados' },
                    ] as Array<{ id: SurfaceStyleOption; label: string; desc: string }>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updatePrefs({ surfaceStyle: s.id })}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        prefs.surfaceStyle === s.id
                          ? 'accent-border accent-soft-bg'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <p className="text-xs font-bold">{s.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Radius & Blur */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                    Redondez de esquinas
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'sharp', label: 'Recto (8px)' },
                        { id: 'balanced', label: 'Medio (14px)' },
                        { id: 'modern', label: 'Moderno (18px)' },
                        { id: 'pill', label: 'Suave (26px)' },
                      ] as Array<{ id: RadiusScaleOption; label: string }>
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => updatePrefs({ radiusScale: r.id })}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium ${
                          prefs.radiusScale === r.id
                            ? 'accent-bg text-white border-transparent'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                    Desenfoque cristal
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Cero' },
                        { id: 'subtle', label: 'Sutil' },
                        { id: 'strong', label: 'Fuerte' },
                      ] as Array<{ id: GlassBlurOption; label: string }>
                    ).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => updatePrefs({ glassBlur: b.id })}
                        className={`py-1.5 rounded-lg border text-[11px] font-medium ${
                          prefs.glassBlur === b.id
                            ? 'accent-bg text-white border-transparent'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PC & MOBILE LAYOUT */}
          {tab === 'layout' && (
            <div className="space-y-5">
              {/* Desktop Width */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Ancho del contenido en PC
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'compact', label: 'Compacto' },
                      { id: 'standard', label: 'Estándar' },
                      { id: 'wide', label: 'Amplio' },
                      { id: 'full', label: 'Total 100%' },
                    ] as Array<{ id: ContainerWidthOption; label: string }>
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updatePrefs({ containerWidth: w.id })}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold ${
                        prefs.containerWidth === w.id
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Density */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Espaciado interno (Densidad)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'compact', label: 'Compacta' },
                      { id: 'comfortable', label: 'Equilibrada' },
                      { id: 'spacious', label: 'Espaciosa' },
                    ] as Array<{ id: DensityOption; label: string }>
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updatePrefs({ density: d.id })}
                      className={`py-2 rounded-xl border text-xs font-semibold ${
                        prefs.density === d.id
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Desktop Sidebar Mode */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Menú en computadora (PC)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'expanded', label: 'Sidebar completo' },
                      { id: 'rail', label: 'Solo íconos' },
                      { id: 'topbar', label: 'Barra superior' },
                    ] as Array<{ id: SidebarModeOption; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePrefs({ sidebarMode: m.id })}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold ${
                        prefs.sidebarMode === m.id
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Nav Style */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Barra inferior en celular (Mobile)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'floating', label: 'Isla flotante' },
                      { id: 'dock', label: 'Dock fijo' },
                      { id: 'hidden', label: 'Oculta' },
                    ] as Array<{ id: MobileNavStyleOption; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePrefs({ mobileNavStyle: m.id })}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold ${
                        prefs.mobileNavStyle === m.id
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Quick Tabs Customization */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  4 accesos rápidos de barra inferior móvil
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1, 2, 3].map((slotIdx) => (
                    <select
                      key={slotIdx}
                      value={prefs.mobileBottomTabs[slotIdx] || 'dashboard'}
                      onChange={(e) => {
                        const next = [...prefs.mobileBottomTabs];
                        next[slotIdx] = e.target.value as ModuleKey;
                        updatePrefs({ mobileBottomTabs: next });
                      }}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium"
                    >
                      {availableModules.map((mod) => (
                        <option key={mod.key} value={mod.key}>
                          Botón {slotIdx + 1}: {getModuleLabel(mod.key)}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>

              {/* Extra Toggles */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold">Cinta de accesos rápidos en celular</p>
                    <p className="text-[11px] text-slate-500">Muestra módulos fijados deslizables arriba del contenido</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.showMobileModuleStrip}
                    onChange={(e) => updatePrefs({ showMobileModuleStrip: e.target.checked })}
                    className="rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold">Botón flotante rápido de Edición Ultra</p>
                    <p className="text-[11px] text-slate-500">Acceso rápido en esquina inferior derecha en PC</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.showFloatingStudioButton}
                    onChange={(e) => updatePrefs({ showFloatingStudioButton: e.target.checked })}
                    className="rounded"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 4: DASHBOARD SECTIONS & MODULE CUSTOMIZATION */}
          {tab === 'panel' && (
            <div className="space-y-5">
              {/* Custom Greeting */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Título principal personalizado del Panel
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={prefs.customGreetingTitle}
                  onChange={(e) => updatePrefs({ customGreetingTitle: e.target.value })}
                  placeholder="Ej: Casa Familia Millán (dejar vacío para automático)"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>

              {/* Dashboard Columns */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Columnas del Panel Principal
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Automático' },
                      { id: 'single', label: '1 Columna' },
                      { id: 'split', label: '2 Columnas PC' },
                    ] as Array<{ id: DashboardColumnsOption; label: string }>
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updatePrefs({ dashboardColumns: c.id })}
                      className={`py-2 rounded-xl border text-xs font-semibold ${
                        prefs.dashboardColumns === c.id
                          ? 'accent-bg text-white border-transparent'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dashboard Sections Order & Visibility */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Orden y visibilidad de bloques del Panel
                </label>
                <div className="space-y-1.5">
                  {prefs.dashboardSections.map((secId, idx) => {
                    const meta = DASHBOARD_SECTION_META[secId];
                    const isHidden = prefs.hiddenDashboardSections.includes(secId);
                    return (
                      <div
                        key={secId}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                          isHidden
                            ? 'border-slate-200/60 dark:border-slate-800/60 opacity-55 bg-slate-50 dark:bg-slate-950'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{meta.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">{meta.description}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveDashboardSection(secId, 'up')}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="Subir bloque"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === prefs.dashboardSections.length - 1}
                            onClick={() => moveDashboardSection(secId, 'down')}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="Bajar bloque"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDashboardSection(secId)}
                            className={`p-1.5 rounded-lg border ${
                              isHidden
                                ? 'border-slate-200 dark:border-slate-700 text-slate-400'
                                : 'accent-border accent-text'
                            }`}
                            title={isHidden ? 'Mostrar bloque' : 'Ocultar bloque'}
                          >
                            {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Module Labels & Favorites */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Renombrar y fijar módulos favoritos
                  </label>
                </div>
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Filtrar módulo..."
                  className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {filteredModules.map((mod) => {
                    const isPinned = prefs.pinnedModules.includes(mod.key);
                    const customVal = prefs.customModuleLabels[mod.key] || '';
                    return (
                      <div key={mod.key} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => togglePinnedModule(mod.key)}
                          className={`p-2 rounded-xl border shrink-0 ${
                            isPinned
                              ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-500'
                              : 'border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                          title={isPinned ? 'Quitar de favoritos' : 'Fijar arriba en el menú'}
                        >
                          <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400' : ''}`} />
                        </button>
                        <input
                          type="text"
                          value={customVal}
                          onChange={(e) => setCustomModuleLabel(mod.key, e.target.value)}
                          placeholder={mod.label}
                          className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TMDB API Key Configuration Card */}
              <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-3 mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Clave de API de TMDB (Entretenimiento)</span>
                  </h3>
                  <a
                    href="https://www.themoviedb.org/settings/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    Obtener link
                  </a>
                </div>
                <p className="text-xs text-sky-700 dark:text-sky-300">
                  Configurá tu TMDB API Key para verificar en tiempo real disponibilidad exacta en Argentina (Netflix, Prime Video, Disney+, Max, etc.).
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={tmdbKeyInput}
                    onChange={(e) => setTmdbKeyInput(e.target.value)}
                    placeholder="Pega tu TMDB_API_KEY aquí..."
                    className="flex-1 min-h-[38px] rounded-xl border border-sky-200 dark:border-sky-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTmdbKey}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0 transition"
                  >
                    {tmdbKeySaved ? '¡Guardado!' : 'Guardar'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PRESETS & EXPORT/IMPORT */}
          {tab === 'presets' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Estilos completos con 1 clic
                </label>
                <div className="grid grid-cols-1 gap-2.5">
                  {UI_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const applied = applyPreset(preset.id);
                        if (applied?.recommendedTheme) {
                          void setTheme(applied.recommendedTheme);
                        }
                      }}
                      className="text-left p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[var(--accent-600)] transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 accent-text shrink-0" />
                          <span>{preset.name}</span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{preset.description}</p>
                      </div>
                      <span className="text-[11px] font-semibold accent-text shrink-0">Aplicar</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Respaldo y transferencia de estilo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedJson ? 'Copiado' : 'Copiar JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar JSON
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={importDraft}
                  onChange={(e) => setImportDraft(e.target.value)}
                  placeholder="Pegá acá un JSON exportado para aplicar esa configuración..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs font-mono"
                />
                {importFeedback && <p className="text-xs accent-text">{importFeedback}</p>}
                <button
                  type="button"
                  disabled={!importDraft.trim()}
                  onClick={() => {
                    const ok = importPrefsJson(importDraft);
                    setImportFeedback(ok ? 'Configuración aplicada correctamente.' : 'JSON inválido.');
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl accent-bg text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar estilo
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: ACCESSIBILITY & PRIVACY */}
          {tab === 'accesibilidad' && (
            <div className="space-y-3">
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="text-sm font-bold">Modo Privacidad de Dinero</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Difumina ingresos, gastos, saldos y cuentas hasta que pases el mouse o toques el importe.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.privacyHideAmounts}
                  onChange={(e) => updatePrefs({ privacyHideAmounts: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="text-sm font-bold">Alto contraste visual</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Oscurece/aclara textos secundarios y refuerza bordes de tarjetas para lectura exterior o vista cansada.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => updatePrefs({ highContrast: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="text-sm font-bold">Reducir animaciones</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Transiciones instantáneas y sin desplazamiento animado.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => updatePrefs({ reducedMotion: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={resetPrefs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer fábrica
          </button>

          <button
            type="button"
            onClick={() => setStudioOpen(false)}
            className="px-4 py-2 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold whitespace-nowrap"
          >
            Listo
          </button>
        </div>
      </aside>
    </div>
  );
};
