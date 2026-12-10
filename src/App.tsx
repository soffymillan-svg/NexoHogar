/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Calendar,
  Car,
  CheckSquare,
  Clock,
  FolderOpen,
  GraduationCap,
  Hammer,
  HeartPulse,
  History,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Package,
  PawPrint,
  Phone,
  PiggyBank,
  Plane,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Sun,
  Trees,
  Trophy,
  Users,
  Utensils,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { FamilyDataProvider, useFamilyData } from './context/FamilyDataContext';
import { AuthScreen } from './components/AuthScreen';
import { FamilyOnboarding } from './components/FamilyOnboarding';
import { DashboardModule } from './components/DashboardModule';
import { FinancesModule } from './components/FinancesModule';
import { FamilySettingsModule } from './components/FamilySettingsModule';
import { InventoryModule, ShoppingModule } from './components/ShoppingAndInventoryModule';
import { ChoresAndGardenModule } from './components/ChoresAndGardenModule';
import { GardenSuiteModule } from './components/GardenSuiteModule';
import { MaintenanceAndWarrantiesModule } from './components/MaintenanceAndWarrantiesModule';
import { ProjectsAndLoansModule } from './components/ProjectsAndLoansModule';
import { VehiclesModule } from './components/AssetsVehiclesProjectsModule';
import {
  CalendarModule,
  EducationModule,
  MealsModule,
  TravelAndCelebrationsModule,
} from './components/CalendarMealsEducationTravelModule';
import { CycleModule, HealthModule, PetsModule } from './components/HealthCyclePetsModule';
import {
  BillsModule,
  ContactsAndEmergencyModule,
  DocumentsModule,
  NotificationsModule,
  TimelineAndHistoryModule,
  UtilitiesModule,
} from './components/ArchiveBillsUtilitiesHistoryModule';
import { AssistantAndScannerModule } from './components/AssistantAndScannerModule';
import { FamilyBoardModule, RewardsAndWishlistModule } from './components/BoardAndRewardsModule';
import { FamilyChatModule } from './components/FamilyChatModule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ALL_MODULES, AVATAR_PRESETS, formatMoney, type ModuleKey } from './types';
import { subscribeForegroundPush, syncDevicePushTokenIfGranted } from './utils/pushNotifications';

const MODULE_ICONS: Record<ModuleKey, React.FC<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  chat: MessageCircle,
  assistant: Sparkles,
  board: StickyNote,
  notifications: Bell,
  finances: Wallet,
  savings: PiggyBank,
  bills: Receipt,
  utilities: Activity,
  shopping: ShoppingCart,
  inventory: Package,
  chores: CheckSquare,
  garden: Trees,
  maintenance: Wrench,
  vehicles: Car,
  projects: Hammer,
  loans: Wrench,
  warranties: ShieldCheck,
  calendar: Calendar,
  meals: Utensils,
  education: GraduationCap,
  travel: Plane,
  health: HeartPulse,
  cycle: Lock,
  pets: PawPrint,
  rewards: Trophy,
  emergency: ShieldAlert,
  documents: FolderOpen,
  contacts: Phone,
  timeline: Clock,
  history: History,
  family_settings: Users,
};

const GROUP_LABELS: Record<'principal' | 'economia' | 'hogar' | 'planificacion' | 'vida' | 'archivo', string> = {
  principal: 'Principal',
  economia: 'Economía',
  hogar: 'Hogar y Bienes',
  planificacion: 'Planificación',
  vida: 'Salud y Familia',
  archivo: 'Archivo y Red',
};

const MainShell: React.FC = () => {
  const {
    authUser,
    authReady,
    isEmailVerified,
    userProfile,
    memberships,
    activeFamilyId,
    activeFamily,
    currentMember,
    isAdmin,
    theme,
    setTheme,
    logout,
    switchFamily,
    canRead,
    isModuleEnabled,
  } = useApp();

  const {
    notifications,
    transactions,
    shoppingItems,
    inventory,
    tasks,
    vehicles,
    pets,
    events,
    bills,
    documents,
    contacts,
    projects,
    familyNotes,
    familyPolls,
    familyRewards,
    chatMessages,
  } = useFamilyData();

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [showFamilyCreateModal, setShowFamilyCreateModal] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [pushBanner, setPushBanner] = useState<{ title: string; body: string; moduleKey?: string } | null>(null);

  useEffect(() => {
    const parseModuleFromUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        const mod = parsed.searchParams.get('module') as ModuleKey | null;
        if (mod && ALL_MODULES.some((m) => m.key === mod)) {
          setActiveModule(mod);
        }
      } catch {
        // Ignore invalid URL
      }
    };

    parseModuleFromUrl(window.location.href);

    if ('serviceWorker' in navigator) {
      const onSwMessage = (event: MessageEvent) => {
        if (event.data && event.data.type === 'NEXOHOGAR_NAVIGATE' && typeof event.data.url === 'string') {
          parseModuleFromUrl(event.data.url);
        }
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!authUser || !isEmailVerified || !activeFamily) return;
    void syncDevicePushTokenIfGranted(authUser.uid);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeForegroundPush((payload) => {
      setPushBanner(payload);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setPushBanner(null), 6500);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, [authUser, isEmailVerified, activeFamily]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!authUser || !isEmailVerified || !activeFamily) return;
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && globalSearchOpen) {
        setGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser, isEmailVerified, activeFamily, globalSearchOpen]);

  const uid = authUser?.uid || '';
  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.readBy.includes(uid)).length,
    [notifications, uid]
  );
  const unreadChatCount = useMemo(
    () => chatMessages.filter((m) => !m.deleted && m.senderUid !== uid && !m.readBy?.includes(uid)).length,
    [chatMessages, uid]
  );

  const visibleModules = useMemo(
    () => ALL_MODULES.filter((m) => isModuleEnabled(m.key) && canRead(m.key)),
    [activeFamily, currentMember]
  );

  const globalSearchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || !activeFamily) return [];
    const cur = activeFamily.currency || 'ARS';
    const allowMod = (m: ModuleKey) => isModuleEnabled(m) && canRead(m);
    const hits: { id: string; module: ModuleKey; badge: string; title: string; subtitle: string }[] = [];

    for (const m of visibleModules) {
      if (m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)) {
        hits.push({ id: `mod_${m.key}`, module: m.key, badge: 'Módulo', title: m.label, subtitle: m.description });
      }
    }
    if (allowMod('board')) {
      for (const n of familyNotes) {
        if (`${n.title} ${n.content} ${n.authorName}`.toLowerCase().includes(q)) {
          hits.push({ id: `note_${n.id}`, module: 'board', badge: 'Tablón', title: n.title, subtitle: n.content.slice(0, 70) });
        }
      }
      for (const p of familyPolls) {
        if (`${p.question} ${p.options.join(' ')}`.toLowerCase().includes(q)) {
          hits.push({ id: `poll_${p.id}`, module: 'board', badge: 'Votación', title: p.question, subtitle: `${p.options.length} opciones · ${p.status === 'open' ? 'Abierta' : 'Cerrada'}` });
        }
      }
    }
    if (allowMod('rewards')) {
      for (const r of familyRewards) {
        if (`${r.title} ${r.description || ''} ${r.targetMemberName || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `rew_${r.id}`, module: 'rewards', badge: r.kind === 'wishlist' ? 'Deseos' : 'Premios', title: r.title, subtitle: `${r.pointsCost} pts${r.targetMemberName ? ` · ${r.targetMemberName}` : ''}` });
        }
      }
    }
    if (allowMod('chat')) {
      for (const msg of chatMessages) {
        if (!msg.deleted && `${msg.text} ${msg.senderName} ${msg.attachmentName || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `chat_${msg.id}`, module: 'chat', badge: 'Mensajes', title: msg.senderName, subtitle: msg.text || msg.attachmentName || 'Mensaje multimedia' });
        }
      }
    }
    if (allowMod('finances')) {
      for (const t of transactions) {
        if (`${t.description} ${t.category} ${t.memberName} ${t.accountName}`.toLowerCase().includes(q)) {
          hits.push({ id: `tx_${t.id}`, module: 'finances', badge: 'Finanzas', title: t.description, subtitle: `${t.date} · ${formatMoney(t.amount, cur)} · ${t.category}` });
        }
      }
    }
    if (allowMod('shopping')) {
      for (const s of shoppingItems) {
        if (`${s.name} ${s.category} ${s.assigneeName || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `shop_${s.id}`, module: 'shopping', badge: 'Compras', title: s.name, subtitle: `${s.quantity} · ${s.checked ? 'Comprado' : 'Pendiente'}` });
        }
      }
    }
    if (allowMod('inventory')) {
      for (const inv of inventory) {
        if (`${inv.name} ${inv.category} ${inv.location}`.toLowerCase().includes(q)) {
          hits.push({ id: `inv_${inv.id}`, module: 'inventory', badge: 'Inventario', title: inv.name, subtitle: `${inv.quantity} ${inv.unit} · ${inv.location}` });
        }
      }
    }
    if (allowMod('chores') || allowMod('garden')) {
      for (const t of tasks) {
        const mod: ModuleKey = t.area === 'garden' ? 'garden' : 'chores';
        if (allowMod(mod) && `${t.title} ${t.assigneeName} ${t.notes || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `tsk_${t.id}`, module: mod, badge: t.area === 'garden' ? 'Jardín' : 'Hogar', title: t.title, subtitle: `${t.assigneeName} · ${t.dueDate}` });
        }
      }
    }
    if (allowMod('vehicles')) {
      for (const v of vehicles) {
        if (`${v.make} ${v.model} ${v.plate}`.toLowerCase().includes(q)) {
          hits.push({ id: `veh_${v.id}`, module: 'vehicles', badge: 'Vehículos', title: `${v.make} ${v.model}`, subtitle: `${v.plate} · ${v.mileage.toLocaleString('es-AR')} km` });
        }
      }
    }
    if (allowMod('pets')) {
      for (const p of pets) {
        if (`${p.name} ${p.species} ${p.breed || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `pet_${p.id}`, module: 'pets', badge: 'Mascotas', title: p.name, subtitle: `${p.species}${p.breed ? ` · ${p.breed}` : ''}` });
        }
      }
    }
    if (allowMod('calendar')) {
      for (const ev of events) {
        if (`${ev.title} ${ev.location || ''} ${ev.assigneeName}`.toLowerCase().includes(q)) {
          hits.push({ id: `evt_${ev.id}`, module: 'calendar', badge: 'Agenda', title: ev.title, subtitle: `${ev.date} ${ev.time}` });
        }
      }
    }
    if (allowMod('bills')) {
      for (const b of bills) {
        if (`${b.serviceName} ${b.company}`.toLowerCase().includes(q)) {
          hits.push({ id: `bill_${b.id}`, module: 'bills', badge: 'Facturas', title: `${b.serviceName} (${b.company})`, subtitle: `Vence ${b.dueDate} · ${formatMoney(b.amount, cur)}` });
        }
      }
    }
    if (allowMod('documents')) {
      for (const d of documents) {
        if (d.isRestrictedToAdmins && !isAdmin) continue;
        if (`${d.title} ${d.fileName} ${d.folder}`.toLowerCase().includes(q)) {
          hits.push({ id: `doc_${d.id}`, module: 'documents', badge: 'Archivo', title: d.title, subtitle: `${d.folder} · ${d.fileName}` });
        }
      }
    }
    if (allowMod('contacts')) {
      for (const c of contacts) {
        if (`${c.name} ${c.specialty} ${c.phone}`.toLowerCase().includes(q)) {
          hits.push({ id: `cnt_${c.id}`, module: 'contacts', badge: 'Contactos', title: c.name, subtitle: `${c.specialty} · ${c.phone}` });
        }
      }
    }
    if (allowMod('projects')) {
      for (const pr of projects) {
        if (`${pr.title} ${pr.category}`.toLowerCase().includes(q)) {
          hits.push({ id: `prj_${pr.id}`, module: 'projects', badge: 'Proyectos', title: pr.title, subtitle: `${pr.progressPercent}% · ${pr.category}` });
        }
      }
    }

    return hits.slice(0, 25);
  }, [
    globalQuery,
    activeFamily,
    visibleModules,
    familyNotes,
    familyPolls,
    familyRewards,
    chatMessages,
    transactions,
    shoppingItems,
    inventory,
    tasks,
    vehicles,
    pets,
    events,
    bills,
    documents,
    contacts,
    projects,
    isAdmin,
    isModuleEnabled,
    canRead,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-slate-300 border-t-emerald-600 animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Cargando NexoHogar...</p>
        </div>
      </div>
    );
  }

  if (!authUser || !isEmailVerified) {
    return <AuthScreen />;
  }

  if (memberships.length === 0 || !activeFamily || showFamilyCreateModal) {
    return (
      <FamilyOnboarding
        onClose={memberships.length > 0 && activeFamily ? () => setShowFamilyCreateModal(false) : undefined}
      />
    );
  }

  const navigate = (mod: ModuleKey) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
    setDrawerSearch('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModule = () => {
    const allowed = visibleModules.some((m) => m.key === activeModule);
    const effectiveMod: ModuleKey = allowed ? activeModule : 'dashboard';

    switch (effectiveMod) {
      case 'dashboard':
        return <DashboardModule onNavigate={navigate} />;
      case 'chat':
        return <FamilyChatModule />;
      case 'assistant':
        return <AssistantAndScannerModule />;
      case 'board':
        return <FamilyBoardModule />;
      case 'notifications':
        return <NotificationsModule />;
      case 'finances':
        return <FinancesModule key="finances" initialTab="movements" />;
      case 'savings':
        return <FinancesModule key="savings" initialTab="goals" />;
      case 'bills':
        return <BillsModule />;
      case 'utilities':
        return <UtilitiesModule />;
      case 'shopping':
        return <ShoppingModule />;
      case 'inventory':
        return <InventoryModule />;
      case 'chores':
        return <ChoresAndGardenModule key="chores" area="home" />;
      case 'garden':
        return <GardenSuiteModule />;
      case 'maintenance':
        return <MaintenanceAndWarrantiesModule key="maintenance" initialTab="assets" />;
      case 'warranties':
        return <MaintenanceAndWarrantiesModule key="warranties" initialTab="warranties" />;
      case 'vehicles':
        return <VehiclesModule />;
      case 'projects':
        return <ProjectsAndLoansModule key="projects" mode="projects" />;
      case 'loans':
        return <ProjectsAndLoansModule key="loans" mode="loans" />;
      case 'calendar':
        return <CalendarModule />;
      case 'meals':
        return <MealsModule />;
      case 'education':
        return <EducationModule />;
      case 'travel':
        return <TravelAndCelebrationsModule />;
      case 'health':
        return <HealthModule />;
      case 'cycle':
        return <CycleModule />;
      case 'pets':
        return <PetsModule />;
      case 'rewards':
        return <RewardsAndWishlistModule />;
      case 'emergency':
        return <ContactsAndEmergencyModule key="emergency" mode="emergency" />;
      case 'documents':
        return <DocumentsModule />;
      case 'contacts':
        return <ContactsAndEmergencyModule key="contacts" mode="contacts" />;
      case 'timeline':
        return <TimelineAndHistoryModule key="timeline" mode="timeline" />;
      case 'history':
        return <TimelineAndHistoryModule key="history" mode="history" />;
      case 'family_settings':
        return <FamilySettingsModule />;
      default:
        return <DashboardModule onNavigate={navigate} />;
    }
  };

  const renderSidebarNav = (filterQuery = '') => {
    const q = filterQuery.trim().toLowerCase();
    const groups: Array<'principal' | 'economia' | 'hogar' | 'planificacion' | 'vida' | 'archivo'> = [
      'principal',
      'economia',
      'hogar',
      'planificacion',
      'vida',
      'archivo',
    ];

    const filteredAll = q
      ? visibleModules.filter(
          (m) => m.label.toLowerCase().includes(q) || GROUP_LABELS[m.group].toLowerCase().includes(q)
        )
      : visibleModules;

    if (q && filteredAll.length === 0) {
      return (
        <p className="px-3 py-6 text-center text-xs text-slate-400">
          Sin módulos que coincidan con "{filterQuery}".
        </p>
      );
    }

    return (
      <div className="space-y-5">
        {groups.map((grp) => {
          const mods = filteredAll.filter((m) => m.group === grp);
          if (mods.length === 0) return null;
          return (
            <div key={grp}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                {GROUP_LABELS[grp]}
              </p>
              <div className="space-y-0.5">
                {mods.map((m) => {
                  const Icon = MODULE_ICONS[m.key];
                  const active = activeModule === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => navigate(m.key)}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                        active
                          ? 'accent-bg text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{m.label}</span>
                      </span>
                      {m.key === 'notifications' && unreadNotifsCount > 0 && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                            active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {unreadNotifsCount}
                        </span>
                      )}
                      {m.key === 'chat' && unreadChatCount > 0 && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                            active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {unreadChatCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center shrink-0">
              <Home className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight truncate">NexoHogar</p>
              <p className="text-[11px] text-slate-500 truncate">{activeFamily.name}</p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarNav()}</div>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={currentMember?.photoURL || userProfile?.photoURL || AVATAR_PRESETS[0]}
                alt={currentMember?.displayName || userProfile?.displayName || 'Usuario'}
                className="w-7 h-7 rounded-lg object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{currentMember?.displayName || userProfile?.displayName}</p>
                <p className="text-[10px] text-slate-400 truncate">{activeFamily.currency}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Full Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-80 max-w-[88vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg accent-bg text-white flex items-center justify-center shrink-0">
                  <Home className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-sm block leading-tight">NexoHogar</span>
                  <span className="text-[11px] text-slate-500 truncate block">{activeFamily.name}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-3 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder="Buscar función o módulo..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-8 text-xs"
                />
                {drawerSearch && (
                  <button
                    type="button"
                    onClick={() => setDrawerSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3">{renderSidebarNav(drawerSearch)}</div>

            <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="grid grid-cols-2 gap-2">
                {canRead('family_settings') && (
                  <button
                    type="button"
                    onClick={() => navigate('family_settings')}
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5 accent-text" />
                    Familia y ajustes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                </button>
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowFamilyCreateModal(true);
                  }}
                  className="min-h-[36px] px-2 text-xs font-medium accent-text"
                >
                  + Otro espacio familiar
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="min-h-[36px] px-2 text-xs text-rose-600 font-medium flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Salir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
              aria-label="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>

            <select
              value={activeFamilyId || ''}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  setShowFamilyCreateModal(true);
                } else {
                  void switchFamily(e.target.value);
                }
              }}
              className="min-h-[38px] max-w-[170px] sm:max-w-[220px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium truncate"
              aria-label="Cambiar familia"
            >
              {memberships.map((m) => (
                <option key={m.familyId} value={m.familyId}>{m.familyName}</option>
              ))}
              <option value="__new__">+ Crear / Unirse a familia...</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:px-3 flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300"
              title="Buscador global (Ctrl+K)"
              aria-label="Buscador global"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Buscar en todo...</span>
              <span className="hidden lg:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">
                ⌘K
              </span>
            </button>

            <div className="lg:hidden">
              <PWAInstallButton compact />
            </div>

            {canRead('chat') && (
              <button
                type="button"
                onClick={() => navigate('chat')}
                className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                title="Mensajes familiares"
                aria-label="Mensajes familiares"
              >
                <MessageCircle className="w-4 h-4" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Notificaciones"
              aria-label="Notificaciones"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono flex items-center justify-center">
                  {unreadNotifsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              aria-label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('family_settings')}
              className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Configuración familiar"
              aria-label="Configuración familiar"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 pb-20 lg:pb-8 max-w-7xl w-full mx-auto">
          {renderModule()}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 h-14 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 z-30 grid grid-cols-5">
        {(
          [
            { key: 'dashboard' as ModuleKey, label: 'Panel', icon: LayoutDashboard },
            { key: 'finances' as ModuleKey, label: 'Finanzas', icon: Wallet },
            { key: 'shopping' as ModuleKey, label: 'Compras', icon: ShoppingCart },
            { key: 'chores' as ModuleKey, label: 'Tareas', icon: CheckSquare },
            { key: 'assistant' as ModuleKey, label: 'Asistente', icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeModule === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => navigate(tab.key)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'accent-text font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span
                className={`px-2.5 py-0.5 rounded-full transition-colors ${
                  isActive ? 'bg-slate-100 dark:bg-slate-800' : ''
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Search Modal */}
      {globalSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-[1px] p-3 sm:pt-16">
          <div className="fixed inset-0" onClick={() => setGlobalSearchOpen(false)} />
          <div className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-3.5 py-3 border-b border-slate-100 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Buscar gastos, compras, tareas, vehículos, notas, facturas, módulos..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none"
              />
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Cerrar buscador"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[65dvh] overflow-y-auto p-2">
              {!globalQuery.trim() ? (
                <div className="p-4 space-y-3">
                  <p className="text-xs text-slate-500">Accesos rápidos populares</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {visibleModules.slice(0, 9).map((m) => {
                      const Icon = MODULE_ICONS[m.key];
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => {
                            setGlobalSearchOpen(false);
                            setGlobalQuery('');
                            navigate(m.key);
                          }}
                          className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                        >
                          <Icon className="w-3.5 h-3.5 accent-text shrink-0" />
                          <span className="truncate">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : globalSearchResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No se encontraron resultados para "{globalQuery}".
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {globalSearchResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        setGlobalSearchOpen(false);
                        setGlobalQuery('');
                        navigate(hit.module);
                      }}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-xl text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{hit.title}</p>
                        <p className="text-xs text-slate-500 truncate">{hit.subtitle}</p>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                        {hit.badge}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {pushBanner && (
        <div className="fixed top-4 right-4 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{pushBanner.title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{pushBanner.body}</p>
            <button
              type="button"
              onClick={() => {
                const rawTarget = pushBanner.moduleKey as ModuleKey | undefined;
                const fallbackTarget: ModuleKey =
                  rawTarget && ALL_MODULES.some((m) => m.key === rawTarget)
                    ? rawTarget
                    : pushBanner.title.toLowerCase().includes('chat') || pushBanner.title.toLowerCase().includes('mensaje')
                    ? 'chat'
                    : 'notifications';
                setPushBanner(null);
                navigate(fallbackTarget);
              }}
              className="mt-1.5 text-[11px] font-semibold accent-text hover:underline"
            >
              Abrir en {pushBanner.moduleKey === 'chat' || pushBanner.title.toLowerCase().includes('chat') || pushBanner.title.toLowerCase().includes('mensaje') ? 'Mensajes' : 'Notificaciones'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPushBanner(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar alerta"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <FamilyDataProvider>
          <MainShell />
        </FamilyDataProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
