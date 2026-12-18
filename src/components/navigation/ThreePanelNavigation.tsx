import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Compass,
  Folder,
  FolderOpen,
  Home,
  LayoutGrid,
  LogOut,
  MapPin,
  Minus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Users,
  Wallet,
  Wrench,
  X,
  CalendarClock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { useUiPreferences } from '../../context/UiPreferencesContext';
import {
  ALL_MODULES,
  AVATAR_PRESETS,
  formatMoney,
  type ModuleKey,
} from '../../types';
import { PWAInstallButton } from '../PWAControls';
import {
  MODULE_RELATED_ACCESS,
  MODULE_SUBMODULES,
  NAV_CATEGORIES,
  findCategoryForModule,
  type NavCategoryId,
} from './navigationConfig';

interface ThreePanelNavigationProps {
  activeModule: ModuleKey;
  visibleModules: (typeof ALL_MODULES)[number][];
  moduleIcons: Record<ModuleKey, React.FC<{ className?: string }>>;
  unreadNotifsCount: number;
  unreadChatCount: number;
  onNavigate: (mod: ModuleKey) => void;
  onOpenFamilyModal: () => void;
  onOpenGps: () => void;
  onOpenSos: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  hideDesktopDock?: boolean;
}

const CATEGORY_ICONS: Record<NavCategoryId, React.FC<{ className?: string }>> = {
  inicio: Home,
  familia: Users,
  finanzas: Wallet,
  compras: ShoppingBag,
  hogar: Wrench,
  organizacion: CalendarClock,
  herramientas: Compass,
  configuracion: Settings,
  todas: LayoutGrid,
};

const BrandSparkGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
  </svg>
);

export const ThreePanelNavigation: React.FC<ThreePanelNavigationProps> = ({
  activeModule,
  visibleModules,
  moduleIcons,
  unreadNotifsCount,
  unreadChatCount,
  onNavigate,
  onOpenFamilyModal,
  onOpenGps,
  onOpenSos,
  mobileOpen,
  onCloseMobile,
  hideDesktopDock = false,
}) => {
  const {
    activeFamily,
    activeFamilyId,
    memberships,
    currentMember,
    userProfile,
    theme,
    setTheme,
    switchFamily,
    logout,
    canRead,
  } = useApp();

  const {
    transactions,
    repairs,
    assets,
    shoppingItems,
    tasks,
    events,
    documents,
    familyDreams,
    bills,
    contacts,
  } = useFamilyData();

  const {
    prefs,
    studioOpen,
    setStudioOpen,
    requestSubNav,
    updatePrefs,
    getModuleLabel,
    togglePinnedModule,
    reorderPinnedModule,
  } = useUiPreferences();

  const [selectedCategory, setSelectedCategory] = useState<NavCategoryId>(() =>
    findCategoryForModule(activeModule)
  );
  const [expandedModuleInMenu, setExpandedModuleInMenu] = useState<ModuleKey | null>(activeModule);
  const [activeSubKey, setActiveSubKey] = useState<string>('');
  const [menuSearch, setMenuSearch] = useState('');
  const [editingFavorites, setEditingFavorites] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobilePanelView, setMobilePanelView] = useState<'menu' | 'sub'>('menu');

  const draggingPanelRef = useRef<'p2' | 'p3' | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartWidthRef = useRef(0);

  // Sync selected category when activeModule changes externally (e.g. dashboard cards or global search)
  useEffect(() => {
    setExpandedModuleInMenu(activeModule);
    const matchingCat = findCategoryForModule(activeModule);
    setSelectedCategory((prev) => (prev === 'todas' ? 'todas' : matchingCat));
    const defaultSubs = MODULE_SUBMODULES[activeModule];
    setActiveSubKey(defaultSubs && defaultSubs.length > 0 ? defaultSubs[0].subKey : '');
  }, [activeModule]);

  // Smooth horizontal drag resize for Panel 2 & Panel 3
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!draggingPanelRef.current) return;
      const delta = e.clientX - dragStartXRef.current;
      if (draggingPanelRef.current === 'p2') {
        const next = Math.min(320, Math.max(200, dragStartWidthRef.current + delta));
        updatePrefs({ navPanel2Width: next });
      } else {
        const next = Math.min(320, Math.max(185, dragStartWidthRef.current + delta));
        updatePrefs({ navPanel3Width: next });
      }
    };
    const handleMouseUp = () => {
      draggingPanelRef.current = null;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [updatePrefs]);

  const visibleModuleSet = useMemo(
    () => new Set(visibleModules.map((m) => m.key)),
    [visibleModules]
  );

  // Available categories filtered by visible modules
  const availableCategories = useMemo(() => {
    return NAV_CATEGORIES.filter((cat) => {
      if (cat.id === 'todas') return true;
      return cat.modules.some((mk) => visibleModuleSet.has(mk));
    });
  }, [visibleModuleSet]);

  const activeCategoryDef = useMemo(
    () => availableCategories.find((c) => c.id === selectedCategory) || availableCategories[0],
    [availableCategories, selectedCategory]
  );

  // Modules displayed in Panel 2 for current category
  const categoryModules = useMemo(() => {
    if (selectedCategory === 'todas') return visibleModules;
    const allowedKeys = activeCategoryDef?.modules || [];
    return allowedKeys
      .filter((k) => visibleModuleSet.has(k))
      .map((k) => visibleModules.find((m) => m.key === k)!)
      .filter(Boolean);
  }, [selectedCategory, activeCategoryDef, visibleModules, visibleModuleSet]);

  // Reorderable Favorites visible to user
  const favoriteModules = useMemo(() => {
    return prefs.pinnedModules
      .filter((k) => visibleModuleSet.has(k))
      .map((k) => visibleModules.find((m) => m.key === k)!)
      .filter(Boolean);
  }, [prefs.pinnedModules, visibleModules, visibleModuleSet]);

  // Instant search across categories, modules, and real submodules
  const searchResults = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return null;

    const categoryHits = availableCategories.filter(
      (c) =>
        c.id !== 'todas' &&
        (c.label.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
    );

    const moduleHits = visibleModules.filter((m) => {
      const custom = getModuleLabel(m.key).toLowerCase();
      return (
        custom.includes(q) ||
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });

    const submoduleHits: {
      module: ModuleKey;
      moduleLabel: string;
      subKey: string;
      label: string;
    }[] = [];

    for (const m of visibleModules) {
      const subs = MODULE_SUBMODULES[m.key];
      if (!subs) continue;
      for (const s of subs) {
        if (s.label.toLowerCase().includes(q)) {
          submoduleHits.push({
            module: m.key,
            moduleLabel: getModuleLabel(m.key),
            subKey: s.subKey,
            label: s.label,
          });
        }
      }
    }

    return {
      categoryHits,
      moduleHits,
      submoduleHits: submoduleHits.slice(0, 14),
    };
  }, [menuSearch, availableCategories, visibleModules, getModuleLabel]);

  const handleSelectCategory = (catId: NavCategoryId) => {
    setSelectedCategory(catId);
    setMenuSearch('');
    const def = NAV_CATEGORIES.find((c) => c.id === catId);
    if (catId === 'configuracion' && visibleModuleSet.has('family_settings')) {
      onNavigate('family_settings');
      return;
    }
    if (def && def.modules.length > 0) {
      const firstVisible = def.modules.find((mk) => visibleModuleSet.has(mk));
      if (firstVisible && !def.modules.includes(activeModule)) {
        onNavigate(firstVisible);
      }
    }
  };

  const handleSelectModule = (modKey: ModuleKey) => {
    onNavigate(modKey);
    setExpandedModuleInMenu((prev) => (prev === modKey ? modKey : modKey));
    const subs = MODULE_SUBMODULES[modKey];
    if (subs && subs.length > 0 && !prefs.navSubPanelVisible) {
      updatePrefs({ navSubPanelVisible: true });
    }
  };

  const handleSelectSubmodule = (modKey: ModuleKey, subKey: string) => {
    if (activeModule !== modKey) {
      onNavigate(modKey);
    }
    setActiveSubKey(subKey);
    requestSubNav(modKey, subKey);
    onCloseMobile();
  };

  const currentModuleDef = useMemo(
    () => visibleModules.find((m) => m.key === activeModule) || visibleModules[0],
    [visibleModules, activeModule]
  );

  // Real live recent records for Panel 3
  const contextualRecentItems = useMemo(() => {
    const cur = activeFamily?.currency ?? 'ARS';
    switch (activeModule) {
      case 'maintenance':
        return [
          ...repairs.slice(0, 3).map((r) => ({
            id: `rep_${r.id}`,
            label: `${r.targetName}: ${r.issue}`,
            meta: r.date,
            subKey: 'repairs',
          })),
          ...assets.slice(0, 2).map((a) => ({
            id: `ast_${a.id}`,
            label: a.name,
            meta: a.category,
            subKey: 'assets',
          })),
        ].slice(0, 5);
      case 'finances':
        return transactions.slice(0, 5).map((t) => ({
          id: t.id,
          label: t.description,
          meta: `${formatMoney(t.amount, cur)} · ${t.date}`,
          subKey: 'movements',
        }));
      case 'documents':
        return documents.slice(0, 5).map((d) => ({
          id: d.id,
          label: d.title,
          meta: d.folder,
          subKey: d.folder,
        }));
      case 'shopping':
        return shoppingItems
          .filter((s) => !s.checked)
          .slice(0, 5)
          .map((s) => ({
            id: s.id,
            label: s.name,
            meta: `${s.quantity} · ${s.category}`,
            subKey: '',
          }));
      case 'family_dreams':
        return familyDreams.slice(0, 5).map((d) => ({
          id: d.id,
          label: d.title,
          meta: `${d.category} · ${formatMoney(d.savedAmount, cur)}`,
          subKey: d.category,
        }));
      case 'bills':
        return bills.slice(0, 5).map((b) => ({
          id: b.id,
          label: b.serviceName,
          meta: `Vence ${b.dueDate} · ${formatMoney(b.amount, cur)}`,
          subKey: '',
        }));
      case 'calendar':
        return events.slice(0, 5).map((ev) => ({
          id: ev.id,
          label: ev.title,
          meta: `${ev.date} ${ev.time}`,
          subKey: '',
        }));
      case 'chores':
        return tasks
          .filter((t) => t.status !== 'completed')
          .slice(0, 5)
          .map((t) => ({
            id: t.id,
            label: t.title,
            meta: `${t.assigneeName} · ${t.dueDate}`,
            subKey: '',
          }));
      case 'contacts':
        return contacts.slice(0, 5).map((c) => ({
          id: c.id,
          label: c.name,
          meta: `${c.specialty} · ${c.phone}`,
          subKey: '',
        }));
      default:
        return [];
    }
  }, [
    activeModule,
    activeFamily?.currency,
    repairs,
    assets,
    transactions,
    documents,
    shoppingItems,
    familyDreams,
    bills,
    events,
    tasks,
    contacts,
  ]);

  const activeSubmodules = MODULE_SUBMODULES[activeModule] || [];

  const relatedAccessLinks = useMemo(() => {
    const curated = (MODULE_RELATED_ACCESS[activeModule] || []).filter((r) =>
      visibleModuleSet.has(r.module)
    );
    if (curated.length > 0) return curated;
    return categoryModules
      .filter((m) => m.key !== activeModule)
      .slice(0, 4)
      .map((m) => ({ module: m.key, label: getModuleLabel(m.key) }));
  }, [activeModule, visibleModuleSet, categoryModules, getModuleLabel]);

  const relatedFavorites = useMemo(() => {
    const catSet = new Set(activeCategoryDef?.modules || []);
    const sameCat = favoriteModules.filter((m) => catSet.has(m.key) && m.key !== activeModule);
    return (sameCat.length > 0 ? sameCat : favoriteModules.filter((m) => m.key !== activeModule)).slice(
      0,
      4
    );
  }, [favoriteModules, activeCategoryDef, activeModule]);

  // Document counts per folder when documents is active
  const documentFolderCounts = useMemo(() => {
    if (activeModule !== 'documents') return new Map<string, number>();
    const counts = new Map<string, number>();
    counts.set('all', documents.length);
    for (const d of documents) {
      counts.set(d.folder, (counts.get(d.folder) || 0) + 1);
    }
    return counts;
  }, [activeModule, documents]);

  const cyclePanelWidths = () => {
    if (prefs.navPanel2Width < 225) {
      updatePrefs({ navPanel2Width: 236, navPanel3Width: 214 });
    } else if (prefs.navPanel2Width < 265) {
      updatePrefs({ navPanel2Width: 276, navPanel3Width: 248 });
    } else {
      updatePrefs({ navPanel2Width: 210, navPanel3Width: 192 });
    }
  };

  // Renders Panel 1 (Icon Rail)
  const renderPanel1Rail = (isMobile = false) => (
    <aside
      aria-label="Categorías principales"
      className={`${
        isMobile ? 'w-[58px]' : 'w-[60px]'
      } shrink-0 h-full flex flex-col items-center py-3.5 justify-between rounded-[24px] bg-[#F5F6F8] dark:bg-[#111520] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_6px_24px_-10px_rgba(15,23,42,0.08)]`}
    >
      {/* Top Emblem + Categories */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('inicio');
            onNavigate('dashboard');
            if (isMobile) setMobilePanelView('menu');
          }}
          title="NexoHogar · Inicio"
          className="w-10 h-10 rounded-full flex items-center justify-center text-slate-900 dark:text-white hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors mb-1"
        >
          <BrandSparkGlyph className="w-4 h-4" />
        </button>

        {availableCategories.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const isActive = selectedCategory === cat.id;
          const hasUnread =
            cat.id === 'inicio' && (unreadNotifsCount > 0 || unreadChatCount > 0);

          return (
            <React.Fragment key={cat.id}>
              {cat.sectionDividerBefore && (
                <div
                  className="my-1.5 flex flex-col items-center gap-1.5 py-1"
                  aria-hidden="true"
                >
                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700" />
                  <span className="w-1 h-1 rounded-full bg-slate-400 dark:bg-slate-600" />
                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700" />
                </div>
              )}

              <div className="relative group w-full flex items-center justify-center">
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1.5 w-1 h-4 rounded-l-full bg-slate-900 dark:bg-white transition-all duration-200"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleSelectCategory(cat.id);
                    if (isMobile) setMobilePanelView('menu');
                  }}
                  title={cat.label}
                  aria-label={cat.label}
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-[0_2px_8px_rgba(15,23,42,0.08)] scale-[1.03]'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px] stroke-[1.6]" />
                  {hasUnread && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#F5F6F8] dark:ring-[#111520]" />
                  )}
                </button>

                {/* Desktop Smooth Hover Tooltip */}
                {!isMobile && (
                  <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[54px] z-50 px-2.5 py-1 rounded-lg bg-[#141518] dark:bg-white text-white dark:text-slate-950 text-[11px] font-medium whitespace-nowrap shadow-lg">
                    {cat.label}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom Rail Actions */}
      <div className="flex flex-col items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 w-10">
        {!isMobile && (
          <button
            type="button"
            onClick={() => {
              if (prefs.sidebarMode === 'rail') {
                updatePrefs({ sidebarMode: 'expanded', navRailCollapsed: false });
              } else {
                updatePrefs({ navRailCollapsed: true });
              }
            }}
            title={prefs.sidebarMode === 'rail' ? 'Expandir menú completo' : 'Contraer barra de iconos'}
            aria-label={prefs.sidebarMode === 'rail' ? 'Expandir menú completo' : 'Contraer barra de iconos'}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800 transition-colors"
          >
            {prefs.sidebarMode === 'rail' ? (
              <PanelLeftOpen className="w-4 h-4 stroke-[1.6]" />
            ) : (
              <PanelLeftClose className="w-4 h-4 stroke-[1.6]" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setProfileMenuOpen((v) => !v);
            if (isMobile) setMobilePanelView('menu');
          }}
          title={`${currentMember?.displayName || userProfile?.displayName || 'Perfil'} · ${activeFamily?.name || ''}`}
          className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-white dark:ring-slate-800 shadow-xs shrink-0"
        >
          <img
            src={currentMember?.photoURL || userProfile?.photoURL || AVATAR_PRESETS[0]}
            alt={currentMember?.displayName || userProfile?.displayName || 'Perfil'}
            className="w-full h-full object-cover"
          />
        </button>
      </div>
    </aside>
  );

  // Renders Panel 2 (Main Menu)
  const renderPanel2MainMenu = (isMobile = false) => {
    const unreadFor = (key: ModuleKey) => {
      if (key === 'notifications') return unreadNotifsCount;
      if (key === 'chat') return unreadChatCount;
      return 0;
    };

    const renderModuleRow = (m: (typeof ALL_MODULES)[number]) => {
      const Icon = moduleIcons[m.key];
      const isActive = activeModule === m.key;
      const isExpanded = expandedModuleInMenu === m.key;
      const subs = MODULE_SUBMODULES[m.key];
      const hasSubs = Boolean(subs && subs.length > 0);
      const countBadge = unreadFor(m.key);
      const label = getModuleLabel(m.key);

      return (
        <div key={m.key} className="space-y-1">
          <div
            className={`group flex items-center justify-between gap-1.5 rounded-full transition-all duration-150 px-3 min-h-[38px] ${
              isActive
                ? 'bg-[#141518] dark:bg-white text-white dark:text-slate-950 shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                handleSelectModule(m.key);
                if (isMobile && hasSubs) {
                  setMobilePanelView('sub');
                } else if (isMobile && !hasSubs) {
                  onCloseMobile();
                }
              }}
              className="flex-1 min-w-0 flex items-center gap-2.5 py-1.5 text-left"
            >
              <Icon className="w-[16px] h-[16px] stroke-[1.6] shrink-0" />
              <span className="text-[12.5px] font-medium truncate">{label}</span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {countBadge > 0 && (
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold flex items-center justify-center tabular-nums ${
                    isActive
                      ? 'bg-white text-slate-950 dark:bg-slate-900 dark:text-white'
                      : 'bg-[#141518] text-white dark:bg-white dark:text-slate-950'
                  }`}
                >
                  {countBadge}
                </span>
              )}

              {hasSubs && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedModuleInMenu((prev) => (prev === m.key ? null : m.key));
                    if (activeModule !== m.key) handleSelectModule(m.key);
                  }}
                  aria-label={isExpanded ? `Contraer ${label}` : `Desplegar ${label}`}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                    isActive
                      ? 'text-white/80 hover:text-white dark:text-slate-900/70 dark:hover:text-slate-950'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {isExpanded ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </div>

          {/* Inline Tree Submodules (Reference Style: hairline vertical line + white active capsule) */}
          {hasSubs && isExpanded && subs && (
            <div className="ml-5 pl-3 border-l border-slate-300/80 dark:border-slate-700/80 space-y-0.5 py-0.5">
              {subs.slice(0, 4).map((sub) => {
                const subActive = activeModule === m.key && activeSubKey === sub.subKey;
                return (
                  <button
                    key={sub.subKey}
                    type="button"
                    onClick={() => handleSelectSubmodule(m.key, sub.subKey)}
                    className={`w-full flex items-center gap-2 px-3 min-h-[32px] rounded-full text-[11.5px] transition-all text-left ${
                      subActive
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white font-semibold shadow-[0_1px_4px_rgba(15,23,42,0.06)]'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                    <span className="truncate">{sub.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    };

    return (
      <div
        style={!isMobile ? { width: `${prefs.navPanel2Width}px` } : undefined}
        className={`${
          isMobile ? 'flex-1' : 'shrink-0'
        } h-full flex flex-col bg-[#F7F8FA] dark:bg-[#121622]`}
      >
        {/* Top Header */}
        <div className="px-4 pt-4 pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {prefs.navRailCollapsed && !isMobile && (
              <button
                type="button"
                onClick={() => updatePrefs({ navRailCollapsed: false })}
                title="Mostrar barra de iconos"
                className="p-1.5 rounded-full hover:bg-white dark:hover:bg-slate-800 text-slate-500"
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
              </button>
            )}
            <BrandSparkGlyph className="w-4 h-4 text-slate-900 dark:text-white shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Menú · {activeCategoryDef?.label || 'Inicio'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={cyclePanelWidths}
                  title="Ajustar ancho de paneles"
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ navSubPanelVisible: !prefs.navSubPanelVisible })}
                  title={prefs.navSubPanelVisible ? 'Ocultar panel contextual' : 'Mostrar panel contextual'}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800"
                >
                  {prefs.navSubPanelVisible ? (
                    <PanelRightClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" />
                  )}
                </button>
              </>
            )}
            {isMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                aria-label="Cerrar navegación"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Modern Search Bar */}
        <div className="px-3.5 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Buscar módulo, categoría..."
              className="w-full min-h-[36px] rounded-full bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] pl-8 pr-7 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-slate-400 dark:focus:border-slate-600"
            />
            {menuSearch && (
              <button
                type="button"
                onClick={() => setMenuSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto px-3 py-1 space-y-4">
          {searchResults ? (
            <div className="space-y-3">
              {searchResults.categoryHits.length === 0 &&
                searchResults.moduleHits.length === 0 &&
                searchResults.submoduleHits.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Sin resultados para "{menuSearch}".
                  </p>
                )}

              {searchResults.categoryHits.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[11px] font-medium text-slate-400">Categorías</p>
                  {searchResults.categoryHits.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.id];
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleSelectCategory(cat.id)}
                        className="w-full flex items-center gap-2.5 px-3 min-h-[34px] rounded-full text-xs text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-left"
                      >
                        <Icon className="w-3.5 h-3.5 stroke-[1.6]" />
                        <span className="truncate font-medium">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {searchResults.moduleHits.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[11px] font-medium text-slate-400">Módulos</p>
                  {searchResults.moduleHits.map((m) => renderModuleRow(m))}
                </div>
              )}

              {searchResults.submoduleHits.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 text-[11px] font-medium text-slate-400">Submódulos</p>
                  {searchResults.submoduleHits.map((hit) => (
                    <button
                      key={`${hit.module}_${hit.subKey}`}
                      type="button"
                      onClick={() => {
                        setMenuSearch('');
                        handleSelectSubmodule(hit.module, hit.subKey);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 min-h-[34px] rounded-full text-xs text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-left"
                    >
                      <span className="truncate font-medium">{hit.label}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 truncate max-w-[90px]">
                        {hit.moduleLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Favorites Section */}
              {favoriteModules.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                      <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                      Favoritos ({favoriteModules.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingFavorites((v) => !v)}
                      className="text-[10px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {editingFavorites ? 'Listo' : 'Ordenar'}
                    </button>
                  </div>

                  {editingFavorites ? (
                    <div className="space-y-1 pt-0.5">
                      {favoriteModules.map((m, idx) => (
                        <div
                          key={`fav_edit_${m.key}`}
                          className="flex items-center justify-between gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800/80 text-xs"
                        >
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {getModuleLabel(m.key)}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => reorderPinnedModule(m.key, 'up')}
                              className="p-1 text-slate-500 disabled:opacity-30"
                              aria-label="Subir favorito"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === favoriteModules.length - 1}
                              onClick={() => reorderPinnedModule(m.key, 'down')}
                              className="p-1 text-slate-500 disabled:opacity-30"
                              aria-label="Bajar favorito"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePinnedModule(m.key)}
                              className="p-1 text-rose-500"
                              aria-label="Quitar de favoritos"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {favoriteModules.map((m) => {
                        const Icon = moduleIcons[m.key];
                        const isActive = activeModule === m.key;
                        return (
                          <button
                            key={`fav_${m.key}`}
                            type="button"
                            onClick={() => {
                              handleSelectModule(m.key);
                              if (isMobile) onCloseMobile();
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 min-h-[34px] rounded-full text-xs transition-colors text-left ${
                              isActive
                                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white font-semibold shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 stroke-[1.6] shrink-0" />
                            <span className="truncate">{getModuleLabel(m.key)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-slate-200/70 dark:border-slate-800/80" />

              {/* Category Modules */}
              <div className="space-y-1">
                <p className="px-2 text-[11px] font-medium text-slate-400">
                  {selectedCategory === 'todas'
                    ? `Todos los módulos (${categoryModules.length})`
                    : `Módulos de ${activeCategoryDef?.label || ''}`}
                </p>
                <div className="space-y-0.5">{categoryModules.map((m) => renderModuleRow(m))}</div>
              </div>
            </>
          )}
        </div>

        {/* Bottom Family Profile Area */}
        <div className="p-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
          {profileMenuOpen && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-black/[0.06] dark:border-white/[0.08] p-2.5 space-y-2 shadow-sm">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-slate-400 px-1">Hogar activo</p>
                <select
                  value={activeFamilyId || ''}
                  onChange={(e) => {
                    if (e.target.value === '__new__') {
                      setProfileMenuOpen(false);
                      onOpenFamilyModal();
                    } else {
                      void switchFamily(e.target.value);
                    }
                  }}
                  className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium"
                >
                  {memberships.map((m) => (
                    <option key={m.familyId} value={m.familyId}>
                      {m.familyName}
                    </option>
                  ))}
                  <option value="__new__">+ Crear o cambiar hogar...</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {canRead('family_settings') && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onNavigate('family_settings');
                      onCloseMobile();
                    }}
                    className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-medium flex items-center justify-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Settings className="w-3 h-3" /> Ajustes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-medium flex items-center justify-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {theme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
                  {theme === 'dark' ? 'Claro' : 'Oscuro'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenFamilyModal();
                  onCloseMobile();
                }}
                className="w-full min-h-[32px] px-2 rounded-xl text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
              >
                Cambiar o unir otro hogar...
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-full py-1 px-1 hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors"
            >
              <img
                src={currentMember?.photoURL || userProfile?.photoURL || AVATAR_PRESETS[0]}
                alt={currentMember?.displayName || userProfile?.displayName || 'Usuario'}
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {currentMember?.displayName || userProfile?.displayName || 'Usuario'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeFamily?.name || 'Hogar'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Renders Panel 3 (Contextual Submenu & Secondary Accesses)
  const renderPanel3Submenu = (isMobile = false) => {
    const isFav = prefs.pinnedModules.includes(activeModule);
    const modLabel = currentModuleDef ? getModuleLabel(currentModuleDef.key) : 'Módulo';

    return (
      <div
        style={!isMobile ? { width: `${prefs.navPanel3Width}px` } : undefined}
        className={`${
          isMobile ? 'flex-1' : 'shrink-0'
        } h-full flex flex-col bg-[#F1F3F6] dark:bg-[#0D1018] border-l border-black/[0.05] dark:border-white/[0.06]`}
      >
        {/* Top Context Header */}
        <div className="px-4 pt-4 pb-3 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 truncate">Submódulo y accesos</p>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">{modLabel}</h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => togglePinnedModule(activeModule)}
              title={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
              className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-amber-500 hover:bg-white/70 dark:hover:bg-slate-800"
            >
              <Star
                className={`w-3.5 h-3.5 ${isFav ? 'text-amber-500 fill-amber-400' : ''}`}
              />
            </button>
            {isMobile && (
              <button
                type="button"
                onClick={() => setMobilePanelView('menu')}
                className="px-2 py-1 rounded-full bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200"
              >
                Volver
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Panel 3 Content */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {/* 1. Real Submodules / Folders */}
          {activeSubmodules.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>
                  {activeModule === 'documents'
                    ? `Carpetas (${activeSubmodules.length})`
                    : `Secciones (${activeSubmodules.length})`}
                </span>
                <FolderOpen className="w-3.5 h-3.5" />
              </div>

              <div className="space-y-0.5 pt-0.5">
                {activeSubmodules.map((sub) => {
                  const active = activeSubKey === sub.subKey;
                  const folderCount =
                    activeModule === 'documents' ? documentFolderCounts.get(sub.subKey) : undefined;
                  return (
                    <button
                      key={sub.subKey}
                      type="button"
                      onClick={() => handleSelectSubmodule(activeModule, sub.subKey)}
                      className={`w-full flex items-center justify-between gap-2 px-3 min-h-[34px] rounded-full text-xs transition-all text-left ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white font-semibold shadow-[0_1px_6px_rgba(15,23,42,0.06)]'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Folder className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                        <span className="truncate">{sub.label}</span>
                      </span>
                      {folderCount !== undefined && (
                        <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                          {folderCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Live Recent Items */}
          {contextualRecentItems.length > 0 && (
            <div className="space-y-1.5">
              <p className="px-2 text-[11px] font-medium text-slate-400">
                Recientes ({contextualRecentItems.length})
              </p>
              <div className="space-y-1">
                {contextualRecentItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.subKey) handleSelectSubmodule(activeModule, item.subKey);
                      else onCloseMobile();
                    }}
                    className="w-full px-3 py-1.5 rounded-2xl hover:bg-white/80 dark:hover:bg-slate-800/60 text-left transition-colors"
                  >
                    <p className="text-[11.5px] font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.label}
                    </p>
                    <p className="text-[10.5px] text-slate-400 truncate tabular-nums">
                      {item.meta}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 3. Related Secondary Modules */}
          {relatedAccessLinks.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-[11px] font-medium text-slate-400">Accesos relacionados</p>
              <div className="space-y-0.5">
                {relatedAccessLinks.map((rel) => {
                  const Icon = moduleIcons[rel.module];
                  return (
                    <button
                      key={rel.module}
                      type="button"
                      onClick={() => {
                        onNavigate(rel.module);
                        onCloseMobile();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 min-h-[34px] rounded-full text-xs text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/60 text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 stroke-[1.6] shrink-0" />
                        <span className="truncate">{rel.label}</span>
                      </span>
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Related Favorites */}
          {relatedFavorites.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-[11px] font-medium text-slate-400">Favoritos</p>
              <div className="space-y-0.5">
                {relatedFavorites.map((fav) => {
                  const Icon = moduleIcons[fav.key];
                  return (
                    <button
                      key={`rel_fav_${fav.key}`}
                      type="button"
                      onClick={() => {
                        onNavigate(fav.key);
                        onCloseMobile();
                      }}
                      className="w-full flex items-center gap-2 px-3 min-h-[32px] rounded-full text-xs text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/60 text-left"
                    >
                      <Icon className="w-3.5 h-3.5 stroke-[1.6] shrink-0" />
                      <span className="truncate">{getModuleLabel(fav.key)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Quick Actions */}
          <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
            <p className="px-2 text-[11px] font-medium text-slate-400">Acciones rápidas</p>
            <button
              type="button"
              onClick={() => {
                onOpenGps();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2 px-3 min-h-[34px] rounded-full text-xs text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-left"
            >
              <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">Abrir FAMILIA GPS</span>
            </button>

            {(canRead('emergency') || canRead('contacts') || canRead('health')) && (
              <button
                type="button"
                onClick={() => {
                  onOpenSos();
                  onCloseMobile();
                }}
                className="w-full flex items-center gap-2 px-3 min-h-[34px] rounded-full text-xs text-rose-700 dark:text-rose-400 hover:bg-white dark:hover:bg-slate-800 text-left"
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Emergencia SOS</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setStudioOpen(!studioOpen);
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2 px-3 min-h-[34px] rounded-full text-xs text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-left"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Personalizar apariencia</span>
            </button>

            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop 3-Panel Navigation Shell */}
      {!hideDesktopDock && (
        <div className="hidden lg:flex items-stretch gap-2.5 p-2.5 pr-0 h-screen sticky top-0 z-30 select-none shrink-0">
          {(!prefs.navRailCollapsed || prefs.sidebarMode === 'rail') && renderPanel1Rail(false)}

          {prefs.sidebarMode !== 'rail' && (
            <div className="flex items-stretch h-full rounded-[24px] overflow-hidden border border-black/[0.06] dark:border-white/[0.08] shadow-[0_6px_28px_-10px_rgba(15,23,42,0.09)]">
              {renderPanel2MainMenu(false)}

              {/* Subtle Resize Handle for Panel 2 */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Ajustar ancho del menú principal"
                onMouseDown={(e) => {
                  draggingPanelRef.current = 'p2';
                  dragStartXRef.current = e.clientX;
                  dragStartWidthRef.current = prefs.navPanel2Width;
                }}
                className="w-1 cursor-col-resize bg-transparent hover:bg-slate-300/60 dark:hover:bg-slate-700/60 transition-colors"
              />

              {prefs.navSubPanelVisible && (
                <>
                  {renderPanel3Submenu(false)}
                  {/* Resize Handle for Panel 3 */}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Ajustar ancho del panel contextual"
                    onMouseDown={(e) => {
                      draggingPanelRef.current = 'p3';
                      dragStartXRef.current = e.clientX;
                      dragStartWidthRef.current = prefs.navPanel3Width;
                    }}
                    className="w-1 cursor-col-resize bg-transparent hover:bg-slate-300/60 dark:hover:bg-slate-700/60 transition-colors"
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mobile / Tablet 3-Panel Overlay Navigation */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex p-2">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex items-stretch gap-2 w-full max-w-[440px] h-full">
            {renderPanel1Rail(true)}

            <div className="flex-1 min-w-0 h-full rounded-[24px] overflow-hidden border border-black/[0.06] dark:border-white/[0.08] shadow-2xl flex flex-col bg-[#F7F8FA] dark:bg-[#121622]">
              <div className="px-3 pt-2.5 flex items-center gap-1 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                <button
                  type="button"
                  onClick={() => setMobilePanelView('menu')}
                  className={`flex-1 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    mobilePanelView === 'menu'
                      ? 'bg-[#141518] text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-500'
                  }`}
                >
                  Menú
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePanelView('sub')}
                  className={`flex-1 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    mobilePanelView === 'sub'
                      ? 'bg-[#141518] text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-500'
                  }`}
                >
                  Submódulos
                </button>
              </div>
              <div className="flex-1 min-h-0 flex">
                {mobilePanelView === 'menu'
                  ? renderPanel2MainMenu(true)
                  : renderPanel3Submenu(true)}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
