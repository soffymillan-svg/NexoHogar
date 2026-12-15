/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Baby,
  Backpack,
  Bell,
  Calendar,
  CalendarClock,
  Camera,
  Car,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Coins,
  Dices,
  FileCheck2,
  Film,
  Flame,
  FolderOpen,
  GraduationCap,
  Hammer,
  Handshake,
  HeartPulse,
  History,
  Home,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Package,
  PawPrint,
  Pencil,
  Phone,
  PiggyBank,
  Plane,
  Receipt,
  Repeat,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Sparkles,
  Star,
  StickyNote,
  Sun,
  Tag,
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
import { UiPreferencesProvider, useUiPreferences } from './context/UiPreferencesContext';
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
import { ExpensesSplitModule } from './components/ExpensesSplitModule';
import { RoutinesAndHabitsModule } from './components/RoutinesAndHabitsModule';
import { ChildGrowthModule } from './components/ChildGrowthModule';
import { FamilyLibraryModule } from './components/FamilyLibraryModule';
import { GuestGuideAndKeysModule } from './components/GuestGuideAndKeysModule';
import { FamilyTurnsAndWheelModule } from './components/FamilyTurnsAndWheelModule';
import { PriceCompareModule } from './components/PriceCompareModule';
import { ProceduresModule } from './components/ProceduresModule';
import { FamilyMemoriesModule } from './components/FamilyMemoriesModule';
import { FamilyBudgetsModule, FamilySubscriptionsModule } from './components/SmartEconomyModules';
import { FamilyPacklistsModule, FamilyShiftsModule } from './components/FamilyOrganizationModules';
import { FamilyAllowancesModule, FamilyMeetingsModule } from './components/FamilyWellbeingModules';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { UltraEditStudio } from './components/UltraEditStudio';
import { FamiliaGpsSuite } from './components/FamiliaGpsSuite';
import { ALL_MODULES, AVATAR_PRESETS, formatMoney, type ModuleGroupKey, type ModuleKey } from './types';
import { subscribeForegroundPush, syncDevicePushTokenIfGranted } from './utils/pushNotifications';

const MODULE_ICONS: Record<ModuleKey, React.FC<{ className?: string }>> = {
  familia_gps: MapPin,
  dashboard: LayoutDashboard,
  chat: MessageCircle,
  assistant: Sparkles,
  board: StickyNote,
  family_turns: Dices,
  notifications: Bell,
  finances: Wallet,
  expenses_split: ArrowLeftRight,
  price_compare: Tag,
  savings: PiggyBank,
  bills: Receipt,
  utilities: Activity,
  family_budgets: Layers,
  family_subscriptions: Repeat,
  shopping: ShoppingCart,
  inventory: Package,
  chores: CheckSquare,
  garden: Trees,
  maintenance: Wrench,
  vehicles: Car,
  projects: Hammer,
  loans: Wrench,
  warranties: ShieldCheck,
  guest_guide: KeyRound,
  family_shifts: CalendarClock,
  family_packlists: Backpack,
  calendar: Calendar,
  procedures: FileCheck2,
  meals: Utensils,
  education: GraduationCap,
  travel: Plane,
  family_library: Film,
  family_allowances: Coins,
  family_meetings: Handshake,
  health: HeartPulse,
  routines: Flame,
  child_growth: Baby,
  family_memories: Camera,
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

const GROUP_LABELS: Record<ModuleGroupKey, string> = {
  principal: 'Principal',
  economia: 'Economía',
  finanzas_pro: 'Economía Inteligente',
  hogar: 'Hogar y Bienes',
  organizacion: 'Organización Familiar',
  planificacion: 'Planificación',
  familia_bienestar: 'Acuerdos y Familia',
  vida: 'Salud y Familia',
  archivo: 'Archivo y Red',
};

const MainShell: React.FC = () => {
  const {
    authUser,
    authReady,
    isEmailVerified,
    userProfile,
    privateInfo,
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
    canWrite,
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
    sharedExpenses,
    familyRoutines,
    growthRecords,
    familyLibrary,
    homeGuides,
    familyTurns,
    priceRecords,
    dealCoupons,
    familyProcedures,
    familyMemories,
    familyBudgets,
    familySubscriptions,
    familyShifts,
    familyPacklists,
    familyAllowances,
    familyMeetings,
    createFamilyDoc,
  } = useFamilyData();

  const { prefs, studioOpen, setStudioOpen, updatePrefs, getModuleLabel } = useUiPreferences();

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [appMode, setAppMode] = useState<'gps' | 'nexohogar'>(() => {
    if (typeof window !== 'undefined') {
      const modParam = new URLSearchParams(window.location.search).get('module');
      if (modParam === 'familia_gps') return 'gps';
    }
    return 'nexohogar';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [showFamilyCreateModal, setShowFamilyCreateModal] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [sosOpen, setSosOpen] = useState(false);
  const [sosCustomMsg, setSosCustomMsg] = useState('');
  const [sosSending, setSosSending] = useState(false);
  const [sosSentOk, setSosSentOk] = useState<string | null>(null);
  const [pushBanner, setPushBanner] = useState<{ title: string; body: string; moduleKey?: string } | null>(null);

  useEffect(() => {
    const parseModuleFromUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        const mod = parsed.searchParams.get('module') as ModuleKey | null;
        if (mod && ALL_MODULES.some((m) => m.key === mod)) {
          setActiveModule(mod);
          setAppMode(mod === 'familia_gps' ? 'gps' : 'nexohogar');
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
      } else if (e.key === 'Escape') {
        if (globalSearchOpen) setGlobalSearchOpen(false);
        if (sosOpen) setSosOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser, isEmailVerified, activeFamily, globalSearchOpen, sosOpen]);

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
    if (allowMod('expenses_split')) {
      for (const se of sharedExpenses) {
        if (`${se.title} ${se.groupName} ${se.paidByName}`.toLowerCase().includes(q)) {
          hits.push({ id: `se_${se.id}`, module: 'expenses_split', badge: 'Compartidos', title: se.title, subtitle: `${se.groupName} · ${formatMoney(se.amount, cur)}` });
        }
      }
    }
    if (allowMod('routines')) {
      for (const rt of familyRoutines) {
        if (`${rt.title} ${rt.assigneeName} ${rt.category}`.toLowerCase().includes(q)) {
          hits.push({ id: `rt_${rt.id}`, module: 'routines', badge: 'Rutinas', title: rt.title, subtitle: `${rt.assigneeName} · ${rt.category}` });
        }
      }
    }
    if (allowMod('child_growth')) {
      for (const gr of growthRecords) {
        if (`${gr.childName} ${gr.milestone || ''} ${gr.clothingSize || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `gr_${gr.id}`, module: 'child_growth', badge: 'Crecimiento', title: gr.childName, subtitle: `${gr.date}${gr.weightKg ? ` · ${gr.weightKg} kg` : ''}${gr.heightCm ? ` · ${gr.heightCm} cm` : ''}` });
        }
      }
    }
    if (allowMod('family_library')) {
      for (const lib of familyLibrary) {
        if (`${lib.title} ${lib.creatorOrAuthor || ''} ${lib.platformOrLocation || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `lib_${lib.id}`, module: 'family_library', badge: 'Ocio', title: lib.title, subtitle: `${lib.platformOrLocation || lib.mediaType}` });
        }
      }
    }
    if (allowMod('guest_guide')) {
      for (const hg of homeGuides) {
        if (`${hg.title} ${hg.content} ${hg.location || ''} ${hg.keyHolderName || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `hg_${hg.id}`, module: 'guest_guide', badge: 'Guía Hogar', title: hg.title, subtitle: hg.location || hg.content.slice(0, 60) });
        }
      }
    }
    if (allowMod('family_turns')) {
      for (const ft of familyTurns) {
        if (`${ft.title} ${ft.participants.join(' ')}`.toLowerCase().includes(q)) {
          hits.push({ id: `ft_${ft.id}`, module: 'family_turns', badge: 'Turnos', title: ft.title, subtitle: `${ft.participants.length} participantes` });
        }
      }
    }
    if (allowMod('price_compare')) {
      for (const pr of priceRecords) {
        if (`${pr.productName} ${pr.brand || ''} ${pr.storeName}`.toLowerCase().includes(q)) {
          hits.push({ id: `prc_${pr.id}`, module: 'price_compare', badge: 'Precios', title: pr.productName, subtitle: `${pr.storeName} · ${formatMoney(pr.price, cur)}` });
        }
      }
      for (const dc of dealCoupons) {
        if (`${dc.title} ${dc.storeOrBank} ${dc.codeOrCardNumber || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `dc_${dc.id}`, module: 'price_compare', badge: dc.kind === 'loyalty_card' ? 'Tarjeta' : 'Oferta', title: dc.title, subtitle: dc.storeOrBank });
        }
      }
    }
    if (allowMod('procedures')) {
      for (const proc of familyProcedures) {
        if (`${proc.title} ${proc.entityOrCompany} ${proc.referenceCode || ''} ${proc.personName}`.toLowerCase().includes(q)) {
          hits.push({ id: `proc_${proc.id}`, module: 'procedures', badge: proc.kind === 'claim' ? 'Reclamo' : 'Trámite', title: proc.title, subtitle: `${proc.entityOrCompany} · ${proc.personName}` });
        }
      }
    }
    if (allowMod('family_memories')) {
      for (const mem of familyMemories) {
        if (`${mem.title} ${mem.album} ${mem.location || ''} ${mem.taggedMembers.join(' ')}`.toLowerCase().includes(q)) {
          hits.push({ id: `mem_${mem.id}`, module: 'family_memories', badge: mem.kind === 'capsule' ? 'Cápsula' : 'Recuerdo', title: mem.title, subtitle: `${mem.album} · ${mem.memoryDate}` });
        }
      }
    }
    if (allowMod('family_budgets')) {
      for (const b of familyBudgets) {
        if (`${b.category} ${b.monthKey} ${b.notes || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `bdg_${b.id}`, module: 'family_budgets', badge: 'Presupuesto', title: b.category, subtitle: `${b.monthKey} · Tope ${formatMoney(b.budgetLimit, cur)}` });
        }
      }
    }
    if (allowMod('family_subscriptions')) {
      for (const s of familySubscriptions) {
        if (`${s.name} ${s.category} ${s.paymentMethod || ''} ${s.ownerName || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `sub_${s.id}`, module: 'family_subscriptions', badge: s.kind === 'installment' ? 'Cuotas' : 'Suscripción', title: s.name, subtitle: `${formatMoney(s.amount, cur)} · Día ${s.billingDay}` });
        }
      }
    }
    if (allowMod('family_shifts')) {
      for (const sh of familyShifts) {
        if (`${sh.title} ${sh.dayOfWeek} ${sh.responsibleName} ${sh.passengerOrTarget || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `shf_${sh.id}`, module: 'family_shifts', badge: 'Traslado', title: sh.title, subtitle: `${sh.dayOfWeek} ${sh.timeSlot} · ${sh.responsibleName}` });
        }
      }
    }
    if (allowMod('family_packlists')) {
      for (const pk of familyPacklists) {
        if (`${pk.title} ${pk.ownerName} ${pk.items.join(' ')}`.toLowerCase().includes(q)) {
          hits.push({ id: `pck_${pk.id}`, module: 'family_packlists', badge: 'Mochila', title: pk.title, subtitle: `${pk.ownerName} · ${pk.items.length} elementos` });
        }
      }
    }
    if (allowMod('family_allowances')) {
      for (const al of familyAllowances) {
        if (`${al.memberName} ${al.goalName || ''} ${al.notes || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `alw_${al.id}`, module: 'family_allowances', badge: 'Mesada', title: al.memberName, subtitle: `Saldo ${formatMoney(al.balance, cur)}${al.goalName ? ` · Meta: ${al.goalName}` : ''}` });
        }
      }
    }
    if (allowMod('family_meetings')) {
      for (const mt of familyMeetings) {
        if (`${mt.title} ${mt.proposedBy} ${mt.responsibleName || ''} ${mt.notes || ''}`.toLowerCase().includes(q)) {
          hits.push({ id: `mt_${mt.id}`, module: 'family_meetings', badge: mt.kind === 'agreement' ? 'Acuerdo' : 'Reunión', title: mt.title, subtitle: `${mt.meetingDate} · ${mt.proposedBy}` });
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
    sharedExpenses,
    familyRoutines,
    growthRecords,
    familyLibrary,
    homeGuides,
    familyTurns,
    priceRecords,
    dealCoupons,
    familyProcedures,
    familyMemories,
    familyBudgets,
    familySubscriptions,
    familyShifts,
    familyPacklists,
    familyAllowances,
    familyMeetings,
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

  if (appMode === 'gps') {
    return (
      <FamiliaGpsSuite
        fullScreenMode
        onSwitchToNexoHogar={() => {
          setActiveModule('dashboard');
          setAppMode('nexohogar');
        }}
        onOpenFamilyOnboarding={() => setShowFamilyCreateModal(true)}
      />
    );
  }

  const navigate = (mod: ModuleKey) => {
    if (mod === 'familia_gps') {
      setAppMode('gps');
      setMobileMenuOpen(false);
      return;
    }
    setActiveModule(mod);
    setMobileMenuOpen(false);
    setDrawerSearch('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModule = () => {
    const allowed = visibleModules.some((m) => m.key === activeModule);
    const effectiveMod: ModuleKey = allowed ? activeModule : 'dashboard';

    switch (effectiveMod) {
      case 'familia_gps':
        return (
          <FamiliaGpsSuite
            fullScreenMode={false}
            onSwitchToNexoHogar={() => navigate('dashboard')}
            onOpenFamilyOnboarding={() => setShowFamilyCreateModal(true)}
          />
        );
      case 'dashboard':
        return <DashboardModule onNavigate={navigate} />;
      case 'chat':
        return <FamilyChatModule />;
      case 'assistant':
        return <AssistantAndScannerModule />;
      case 'board':
        return <FamilyBoardModule />;
      case 'family_turns':
        return <FamilyTurnsAndWheelModule />;
      case 'notifications':
        return <NotificationsModule />;
      case 'finances':
        return <FinancesModule key="finances" initialTab="movements" />;
      case 'expenses_split':
        return <ExpensesSplitModule />;
      case 'price_compare':
        return <PriceCompareModule />;
      case 'savings':
        return <FinancesModule key="savings" initialTab="goals" />;
      case 'bills':
        return <BillsModule />;
      case 'utilities':
        return <UtilitiesModule />;
      case 'family_budgets':
        return <FamilyBudgetsModule />;
      case 'family_subscriptions':
        return <FamilySubscriptionsModule />;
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
      case 'guest_guide':
        return <GuestGuideAndKeysModule />;
      case 'vehicles':
        return <VehiclesModule />;
      case 'projects':
        return <ProjectsAndLoansModule key="projects" mode="projects" />;
      case 'loans':
        return <ProjectsAndLoansModule key="loans" mode="loans" />;
      case 'family_shifts':
        return <FamilyShiftsModule />;
      case 'family_packlists':
        return <FamilyPacklistsModule />;
      case 'calendar':
        return <CalendarModule />;
      case 'procedures':
        return <ProceduresModule />;
      case 'meals':
        return <MealsModule />;
      case 'education':
        return <EducationModule />;
      case 'travel':
        return <TravelAndCelebrationsModule />;
      case 'family_library':
        return <FamilyLibraryModule />;
      case 'family_allowances':
        return <FamilyAllowancesModule />;
      case 'family_meetings':
        return <FamilyMeetingsModule />;
      case 'health':
        return <HealthModule />;
      case 'routines':
        return <RoutinesAndHabitsModule />;
      case 'child_growth':
        return <ChildGrowthModule />;
      case 'family_memories':
        return <FamilyMemoriesModule />;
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

  const renderSidebarNav = (filterQuery = '', compactRail = false) => {
    const q = filterQuery.trim().toLowerCase();
    const groups: ModuleGroupKey[] = [
      'principal',
      'economia',
      'finanzas_pro',
      'hogar',
      'organizacion',
      'planificacion',
      'familia_bienestar',
      'vida',
      'archivo',
    ];

    const filteredAll = q
      ? visibleModules.filter(
          (m) =>
            m.label.toLowerCase().includes(q) ||
            getModuleLabel(m.key).toLowerCase().includes(q) ||
            GROUP_LABELS[m.group].toLowerCase().includes(q)
        )
      : visibleModules;

    if (q && filteredAll.length === 0) {
      return (
        <p className="px-3 py-6 text-center text-xs text-slate-400">
          Sin módulos que coincidan con "{filterQuery}".
        </p>
      );
    }

    const pinnedList = !q
      ? visibleModules.filter((m) => prefs.pinnedModules.includes(m.key))
      : [];

    const renderNavButton = (m: (typeof ALL_MODULES)[number]) => {
      const Icon = MODULE_ICONS[m.key];
      const active = activeModule === m.key;
      const displayLabel = getModuleLabel(m.key);
      return (
        <button
          key={m.key}
          type="button"
          onClick={() => navigate(m.key)}
          title={displayLabel}
          className={`w-full min-h-[42px] flex items-center ${
            compactRail ? 'justify-center px-2' : 'justify-between px-3'
          } gap-2 py-2 rounded-xl text-xs font-medium transition-colors text-left relative ${
            active
              ? 'accent-bg text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
          }`}
        >
          <span className={`flex items-center gap-2.5 min-w-0 ${compactRail ? 'justify-center' : ''}`}>
            <Icon className="w-4 h-4 shrink-0" />
            {!compactRail && <span className="truncate">{displayLabel}</span>}
          </span>
          {!compactRail && m.key === 'notifications' && unreadNotifsCount > 0 && (
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
              }`}
            >
              {unreadNotifsCount}
            </span>
          )}
          {!compactRail && m.key === 'chat' && unreadChatCount > 0 && (
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              {unreadChatCount}
            </span>
          )}
          {compactRail && ((m.key === 'notifications' && unreadNotifsCount > 0) || (m.key === 'chat' && unreadChatCount > 0)) && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
          )}
        </button>
      );
    };

    return (
      <div className="space-y-5">
        {pinnedList.length > 0 && !compactRail && (
          <div>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1.5 flex items-center gap-1.5">
              <Star className="w-3 h-3 fill-amber-400" />
              Favoritos
            </p>
            <div className="space-y-0.5">{pinnedList.map((m) => renderNavButton(m))}</div>
          </div>
        )}

        {groups.map((grp) => {
          const mods = filteredAll.filter((m) => m.group === grp);
          if (mods.length === 0) return null;
          return (
            <div key={grp}>
              {!compactRail && (
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  {GROUP_LABELS[grp]}
                </p>
              )}
              <div className="space-y-0.5">{mods.map((m) => renderNavButton(m))}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const allowedActive = visibleModules.some((m) => m.key === activeModule);
  const currentModuleKey: ModuleKey = allowedActive ? activeModule : 'dashboard';
  const currentModuleLabel = getModuleLabel(currentModuleKey);

  const isSidebarExpanded = prefs.sidebarMode === 'expanded';
  const isSidebarRail = prefs.sidebarMode === 'rail';
  const isTopbarOnly = prefs.sidebarMode === 'topbar';

  const containerMaxClass =
    prefs.containerWidth === 'compact'
      ? 'max-w-5xl'
      : prefs.containerWidth === 'standard'
      ? 'max-w-7xl'
      : prefs.containerWidth === 'wide'
      ? 'max-w-[1460px]'
      : 'max-w-none';

  const mobileTabsList = Array.from(
    new Set(prefs.mobileBottomTabs.filter((k) => visibleModules.some((m) => m.key === k)))
  ).slice(0, 4);
  const mobileBarModules: ModuleKey[] =
    mobileTabsList.length >= 2
      ? mobileTabsList
      : (['dashboard', 'finances', 'shopping', 'chores'] as ModuleKey[]).filter((k) =>
          visibleModules.some((m) => m.key === k)
        );

  const mobileQuickStripModules = visibleModules.filter(
    (m) => m.key === 'dashboard' || prefs.pinnedModules.includes(m.key)
  );

  return (
    <div className="min-h-screen ui-canvas-bg text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar (Expanded or Compact Icon Rail) */}
      {!isTopbarOnly && (
        <aside
          className={`hidden lg:flex lg:flex-col ${
            isSidebarRail ? 'lg:w-[76px]' : 'lg:w-[268px]'
          } lg:fixed lg:inset-y-0 border-r border-slate-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-30 transition-all duration-200`}
        >
          <div className={`h-16 px-3.5 flex items-center ${isSidebarRail ? 'justify-center' : 'justify-between'} border-b border-slate-100 dark:border-slate-800`}>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left"
              title="Ir al Panel Principal"
            >
              <div className="w-9 h-9 rounded-xl accent-bg text-white flex items-center justify-center shrink-0 shadow-sm">
                <Home className="w-4 h-4" />
              </div>
              {!isSidebarRail && (
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold tracking-tight truncate">NexoHogar</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{activeFamily.name}</p>
                </div>
              )}
            </button>
            {!isSidebarRail && (
              <button
                type="button"
                onClick={() => updatePrefs({ sidebarMode: 'rail' })}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Contraer barra lateral"
              >
                <Menu className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isSidebarRail ? (
            <div className="px-3 pt-3 pb-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Filtrar módulo..."
                  className="w-full min-h-[34px] rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 pl-8 pr-7 text-xs outline-none focus:border-[var(--accent-600)]"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => updatePrefs({ sidebarMode: 'expanded' })}
              className="mx-auto mt-3 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Expandir barra lateral"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <div className="flex-1 overflow-y-auto px-3 py-3">{renderSidebarNav(isSidebarRail ? '' : sidebarSearch, isSidebarRail)}</div>

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            {!isSidebarRail && <PWAInstallButton />}
            <div className={`flex items-center ${isSidebarRail ? 'justify-center' : 'justify-between'} gap-2 px-1.5 py-1`}>
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={currentMember?.photoURL || userProfile?.photoURL || AVATAR_PRESETS[0]}
                  alt={currentMember?.displayName || userProfile?.displayName || 'Usuario'}
                  className="w-7 h-7 rounded-lg object-cover shrink-0"
                />
                {!isSidebarRail && (
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{currentMember?.displayName || userProfile?.displayName}</p>
                    <p className="text-[10px] text-slate-400 truncate">{activeFamily.currency}</p>
                  </div>
                )}
              </div>
              {!isSidebarRail && (
                <button
                  type="button"
                  onClick={logout}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Full Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-[88vw] max-w-sm bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10 shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center shrink-0">
                  <Home className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="font-display font-bold text-sm block leading-tight">NexoHogar</span>
                  <span className="text-[11px] text-slate-500 truncate block">{activeFamily.name}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-3 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 shrink-0 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder="Buscar módulo o función..."
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 text-xs"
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

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setStudioOpen(true);
                }}
                className="w-full min-h-[42px] px-3 rounded-xl accent-bg text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
              >
                <Sliders className="w-4 h-4" />
                Modo Edición Ultra (Letras, Diseño y Panel)
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3">{renderSidebarNav(drawerSearch)}</div>

            <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="grid grid-cols-2 gap-2">
                {canRead('family_settings') && (
                  <button
                    type="button"
                    onClick={() => navigate('family_settings')}
                    className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5 accent-text" />
                    Familia y ajustes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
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
                  className="min-h-[38px] px-2 text-xs font-medium accent-text"
                >
                  + Otro espacio familiar
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="min-h-[38px] px-2 text-xs text-rose-600 font-medium flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Salir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          isSidebarExpanded ? 'lg:pl-[268px]' : isSidebarRail ? 'lg:pl-[76px]' : ''
        }`}
      >
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
              aria-label="Abrir menú"
            >
              <Menu className="w-4 h-4" />
            </button>

            {isTopbarOnly && (
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="hidden lg:flex items-center gap-2 shrink-0"
              >
                <div className="w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center">
                  <Home className="w-4 h-4" />
                </div>
                <span className="font-display text-sm font-bold tracking-tight">NexoHogar</span>
              </button>
            )}

            {/* Mobile compact title + integrated family switcher */}
            <div className="md:hidden min-w-0 flex-1 flex flex-col justify-center">
              <span className="font-display text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                {currentModuleLabel}
              </span>
              <div className="relative inline-flex items-center max-w-full">
                <select
                  value={activeFamilyId || ''}
                  onChange={(e) => {
                    if (e.target.value === '__new__') {
                      setShowFamilyCreateModal(true);
                    } else {
                      void switchFamily(e.target.value);
                    }
                  }}
                  className="appearance-none bg-transparent border-0 p-0 pr-4 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full outline-none leading-tight cursor-pointer"
                  aria-label="Cambiar familia"
                >
                  {memberships.map((m) => (
                    <option key={m.familyId} value={m.familyId}>{m.familyName}</option>
                  ))}
                  <option value="__new__">+ Crear / Unirse a familia...</option>
                </select>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0 -ml-3.5 pointer-events-none" />
              </div>
            </div>

            {/* Tablet & Desktop module breadcrumb + family select */}
            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs text-slate-400">/</span>
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                  {currentModuleLabel}
                </span>
              </div>

              <select
                value={activeFamilyId || ''}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setShowFamilyCreateModal(true);
                  } else {
                    void switchFamily(e.target.value);
                  }
                }}
                className="min-h-[38px] max-w-[210px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium truncate"
                aria-label="Cambiar familia"
              >
                {memberships.map((m) => (
                  <option key={m.familyId} value={m.familyId}>{m.familyName}</option>
                ))}
                <option value="__new__">+ Crear / Unirse a familia...</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAppMode('gps')}
              className="w-9 h-9 sm:w-auto sm:min-h-[40px] sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
              title="Abrir FAMILIA GPS en pantalla completa"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">FAMILIA GPS</span>
            </button>

            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="w-9 h-9 sm:w-auto sm:min-w-[40px] sm:min-h-[40px] sm:px-3 flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
              title="Buscador global (Ctrl+K)"
              aria-label="Buscador global"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">Buscar...</span>
              <span className="hidden xl:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">
                ⌘K
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStudioOpen(!studioOpen)}
              className={`${
                prefs.showMobileModuleStrip ? 'hidden sm:flex' : 'flex'
              } w-9 h-9 sm:w-auto sm:min-w-[40px] sm:min-h-[40px] sm:px-3 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                prefs.liveEditMode || studioOpen
                  ? 'accent-bg text-white shadow-sm'
                  : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Modo Edición Ultra"
              aria-label="Abrir Modo Edición Ultra"
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">
                {prefs.liveEditMode ? 'Editando UI' : 'Edición Ultra'}
              </span>
            </button>

            <div className="hidden sm:block lg:hidden">
              <PWAInstallButton compact />
            </div>

            {canRead('chat') && (
              <button
                type="button"
                onClick={() => navigate('chat')}
                className="relative w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                title="Mensajes familiares"
                aria-label="Mensajes familiares"
              >
                <MessageCircle className="w-4 h-4" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono flex items-center justify-center tabular-nums">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            )}

            {(canRead('emergency') || canRead('contacts') || canRead('health')) && (
              <button
                type="button"
                onClick={() => {
                  setSosSentOk(null);
                  setSosOpen(true);
                }}
                className="w-9 h-9 sm:w-auto sm:min-w-[40px] sm:min-h-[40px] sm:px-2.5 flex items-center justify-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-xs font-bold transition-colors whitespace-nowrap"
                title="Centro de Emergencia Familiar SOS"
                aria-label="Centro de Emergencia SOS"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">SOS</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="relative w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Notificaciones"
              aria-label="Notificaciones"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono flex items-center justify-center tabular-nums">
                  {unreadNotifsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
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

        {/* Desktop Topbar Horizontal Module Ribbon (when sidebarMode === 'topbar') */}
        {isTopbarOnly && (
          <div className="hidden lg:flex items-center gap-1.5 overflow-x-auto no-scrollbar px-6 py-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur border-b border-slate-200/70 dark:border-slate-800/80">
            {visibleModules.map((m) => {
              const Icon = MODULE_ICONS[m.key];
              const active = currentModuleKey === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => navigate(m.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{getModuleLabel(m.key)}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile Quick Module Strip (scrollable, thumb-ready) */}
        {prefs.showMobileModuleStrip && (
          <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar px-2.5 sm:px-4 py-2 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className={`sm:hidden inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                prefs.liveEditMode
                  ? 'accent-bg border-transparent text-white'
                  : 'accent-border accent-soft-bg accent-text'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Editar UI</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="sm:hidden inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-xl text-xs font-medium whitespace-nowrap shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            {mobileQuickStripModules.map((m) => {
              const Icon = MODULE_ICONS[m.key];
              const active = currentModuleKey === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => navigate(m.key)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'accent-bg text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{getModuleLabel(m.key)}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              Todos ({visibleModules.length})
            </button>
          </div>
        )}

        {/* Live Edit Mode Banner */}
        {prefs.liveEditMode && (
          <div className="accent-bg text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">Modo Edición en Vivo activo:</span>
              <span className="opacity-90">
                Podés reordenar o esconder secciones del Panel y ajustar tipografías en el Studio.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 font-semibold whitespace-nowrap"
              >
                Abrir Studio
              </button>
              <button
                type="button"
                onClick={() => updatePrefs({ liveEditMode: false })}
                className="px-2.5 py-1 rounded-lg bg-white accent-text font-semibold whitespace-nowrap"
              >
                Finalizar
              </button>
            </div>
          </div>
        )}

        <main
          className={`flex-1 w-full mx-auto transition-all ${containerMaxClass} ${
            prefs.density === 'compact'
              ? `p-2.5 sm:p-4 ${prefs.mobileNavStyle !== 'hidden' ? 'pb-24' : 'pb-6'} lg:pb-6`
              : prefs.density === 'spacious'
              ? `p-4 sm:p-8 ${prefs.mobileNavStyle !== 'hidden' ? 'pb-24' : 'pb-10'} lg:pb-10`
              : `p-3 sm:p-6 ${prefs.mobileNavStyle !== 'hidden' ? 'pb-24' : 'pb-8'} lg:pb-8`
          }`}
        >
          {renderModule()}
        </main>
      </div>

      {/* Desktop Floating Ultra Edit Trigger */}
      {prefs.showFloatingStudioButton && !studioOpen && (
        <button
          type="button"
          onClick={() => setStudioOpen(true)}
          className="hidden lg:inline-flex items-center gap-2 fixed bottom-5 right-5 z-30 px-4 py-2.5 rounded-full accent-bg accent-bg-hover text-white text-xs font-semibold shadow-lg hover:scale-[1.02] transition-transform"
          title="Personalizar interfaz, letras y diseño"
        >
          <Sliders className="w-4 h-4" />
          <span>Edición Ultra</span>
        </button>
      )}

      {/* Mobile Bottom Navigation (Customizable Floating Island or Dock) */}
      {prefs.mobileNavStyle !== 'hidden' && (
        <nav
          aria-label="Navegación rápida móvil"
          style={{ gridTemplateColumns: `repeat(${mobileBarModules.length + 1}, minmax(0, 1fr))` }}
          className={
            prefs.mobileNavStyle === 'floating'
              ? 'lg:hidden fixed bottom-2.5 inset-x-3 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xl z-30 grid px-1'
              : 'lg:hidden fixed bottom-0 inset-x-0 h-14 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-30 grid'
          }
        >
          {mobileBarModules.map((modKey) => {
            const Icon = MODULE_ICONS[modKey];
            const isActive = currentModuleKey === modKey;
            return (
              <button
                key={modKey}
                type="button"
                onClick={() => navigate(modKey)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors px-1 ${
                  isActive ? 'accent-text font-semibold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`px-2.5 py-0.5 rounded-full transition-colors ${
                    isActive ? 'accent-soft-bg' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate max-w-full">{getModuleLabel(modKey)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 px-1"
          >
            <span className="px-2.5 py-0.5 rounded-full">
              <Menu className="w-4 h-4" />
            </span>
            <span className="truncate">Menú</span>
          </button>
        </nav>
      )}

      {/* Global Search Modal */}
      {globalSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:pt-16">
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
                          <span className="truncate">{getModuleLabel(m.key)}</span>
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

      {/* SOS Emergency Center Modal */}
      {sosOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4">
          <div className="fixed inset-0" onClick={() => setSosOpen(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-900 shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />
            <div className="px-5 py-4 border-b border-rose-100 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    Centro de Emergencia SOS
                  </h2>
                  <p className="text-[11px] text-rose-700 dark:text-rose-300 truncate">
                    Llamadas rápidas, ficha médica y alerta inmediata a toda la familia
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSosOpen(false)}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 shrink-0"
                aria-label="Cerrar centro de emergencia"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {sosSentOk && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{sosSentOk}</span>
                </div>
              )}

              {/* 1-Tap Urgent Family Alert */}
              {canWrite('notifications') && (
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Enviar alerta urgente a toda la familia</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Necesito ayuda urgente en casa.',
                      'Emergencia médica, por favor comuníquense ya.',
                      'Revisen el celular urgente por favor.',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSosCustomMsg(preset)}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-rose-400 text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const text = sosCustomMsg.trim() || 'Alerta de emergencia familiar. Por favor comuníquense cuanto antes.';
                      setSosSending(true);
                      try {
                        const sender = currentMember?.displayName || userProfile?.displayName || 'Un integrante';
                        await createFamilyDoc(
                          'notifications',
                          {
                            title: `SOS URGENTE · ${sender}`,
                            message: text.slice(0, 380),
                            module: 'Emergencia',
                            severity: 'urgent',
                            targetUid: 'all',
                            readBy: [],
                          },
                          'ntf'
                        );
                        setSosCustomMsg('');
                        setSosSentOk('Alerta SOS enviada a toda la familia y activada como notificación push.');
                      } finally {
                        setSosSending(false);
                      }
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      maxLength={350}
                      value={sosCustomMsg}
                      onChange={(e) => setSosCustomMsg(e.target.value)}
                      placeholder="Escribe un aviso urgente personalizado..."
                      className="flex-1 min-h-[40px] rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={sosSending}
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sosSending ? 'Enviando...' : 'Enviar SOS'}
                    </button>
                  </form>
                </div>
              )}

              {/* Emergency Contacts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Teléfonos de Emergencia ({contacts.filter((c) => c.isEmergency).length})
                  </h3>
                  {canRead('emergency') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSosOpen(false);
                        navigate('emergency');
                      }}
                      className="text-xs font-medium accent-text hover:underline"
                    >
                      Administrar ficha
                    </button>
                  )}
                </div>
                {contacts.filter((c) => c.isEmergency).length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No hay contactos marcados como emergencia aún. Agrégalos en Seguridad y Emergencias o Contactos.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {contacts
                      .filter((c) => c.isEmergency)
                      .map((c) => {
                        const cleanDigits = c.phone.replace(/[^\d]/g, '');
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{c.name}</p>
                              <p className="text-xs text-slate-500 truncate">
                                {c.specialty} · <span className="font-mono">{c.phone}</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                Llamar
                              </a>
                              {cleanDigits.length >= 8 && (
                                <a
                                  href={`https://wa.me/${cleanDigits}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Personal Medical Info & Family Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tu ficha médica rápida
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Grupo sanguíneo:</span>{' '}
                    {privateInfo?.bloodType || 'Sin cargar'}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Alergias:</span>{' '}
                    {privateInfo?.allergies || 'Sin alergias registradas'}
                  </p>
                  {privateInfo?.emergencyNotes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{privateInfo.emergencyNotes}</p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Protocolo e información del hogar
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Obra social / seguro:</span>{' '}
                    {activeFamily.insuranceSummary || 'Sin detallar'}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Documentos físicos:</span>{' '}
                    {activeFamily.documentsLocationNote || 'Sin detallar'}
                  </p>
                  {activeFamily.emergencyInstructions && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeFamily.emergencyInstructions}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <UltraEditStudio />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  const [mapsQuotaAlert, setMapsQuotaAlert] = useState<{ type: string; message: string } | null>(() => {
    if (typeof window !== 'undefined' && window.__GMP_QUOTA_ERROR__) {
      return window.__GMP_QUOTA_ERROR__;
    }
    return null;
  });

  useEffect(() => {
    const onQuotaExceeded = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type: string; message: string }>).detail;
      setMapsQuotaAlert(
        detail || {
          type: 'QuotaExceeded',
          message: 'Se alcanzó el límite o error de clave en Google Maps Platform.',
        }
      );
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <UiPreferencesProvider>
        <AppProvider>
          <FamilyDataProvider>
            <div className="min-h-[100dvh] flex flex-col">
              {mapsQuotaAlert && (
                <div
                  role="alert"
                  className="sticky top-0 z-[100] bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 shadow-md shrink-0"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Aviso de cuota / clave de Google Maps ({mapsQuotaAlert.type}): la clave de demostración alcanzó su límite o requiere configuración.
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-bold"
                    >
                      Ver guía de solución
                    </a>
                    <button
                      type="button"
                      onClick={() => setMapsQuotaAlert(null)}
                      className="p-1 rounded hover:bg-black/10"
                      aria-label="Ocultar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              <div className="flex-1 min-h-0 flex flex-col">
                <MainShell />
              </div>
            </div>
          </FamilyDataProvider>
        </AppProvider>
      </UiPreferencesProvider>
    </ErrorBoundary>
  );
}
