import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Baby,
  Bell,
  BookOpen,
  Cake,
  Calendar,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Dices,
  Eye,
  EyeOff,
  FileCheck2,
  Film,
  Flame,
  FolderOpen,
  GraduationCap,
  Hammer,
  Handshake,
  HeartPulse,
  KeyRound,
  PawPrint,
  Pencil,
  Pin,
  Plus,
  ShoppingCart,
  Sliders,
  Sparkles,
  StickyNote,
  Tag,
  Trophy,
  Users,
  Utensils,
  Vote,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  DASHBOARD_SECTION_META,
  useUiPreferences,
  type DashboardSectionId,
} from '../context/UiPreferencesContext';
import {
  VEHICLE_TYPE_LABELS,
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type ModuleKey,
} from '../types';
import { AttachmentField } from './AttachmentField';
import { taskPointsValue } from './BoardAndRewardsModule';

interface Props {
  onNavigate: (mod: ModuleKey) => void;
}

const FULL_WIDTH_SECTIONS: DashboardSectionId[] = ['kpis', 'today', 'hoy_familia', 'launchers'];

export const DashboardModule: React.FC<Props> = ({ onNavigate }) => {
  const { authUser, activeFamily, currentMember, members, canRead, canWrite, isModuleEnabled } = useApp();
  const {
    prefs,
    setStudioOpen,
    updatePrefs,
    getModuleLabel,
    moveDashboardSection,
    toggleDashboardSection,
  } = useUiPreferences();

  const {
    transactions,
    financeAccounts,
    shoppingItems,
    tasks,
    repairs,
    events,
    bills,
    inventory,
    vehicles,
    assets,
    projects,
    loans,
    meals,
    educationItems,
    healthRecords,
    pets,
    petLogs,
    notifications,
    familyNotes,
    familyPolls,
    familyRewards,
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
    createFamilyDoc,
    updateFamilyDoc,
  } = useFamilyData();

  const [quickModal, setQuickModal] = useState<'expense' | 'shopping' | 'task' | 'event' | 'repair' | 'note' | null>(null);
  const [saving, setSaving] = useState(false);
  const [digestCopied, setDigestCopied] = useState(false);
  const [pushBannerDismissed, setPushBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nexohogar_dash_push_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const uid = authUser?.uid || '';

  // Quick form states
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expCat, setExpCat] = useState('Supermercado');
  const [expAttachmentId, setExpAttachmentId] = useState<string | undefined>(undefined);

  const [shopName, setShopName] = useState('');
  const [shopQty, setShopQty] = useState('1 u');
  const [shopEst, setShopEst] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskArea, setTaskArea] = useState<'home' | 'garden'>('home');
  const [taskAssignee, setTaskAssignee] = useState(currentMember?.displayName || 'Familia');

  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState(todayISO());
  const [evtTime, setEvtTime] = useState('10:00');

  const [repTarget, setRepTarget] = useState('');
  const [repIssue, setRepIssue] = useState('');
  const [repCost, setRepCost] = useState('');
  const [repAttachmentId, setRepAttachmentId] = useState<string | undefined>(undefined);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCat, setNoteCat] = useState<'aviso' | 'wifi_claves' | 'acuerdo' | 'recado'>('aviso');

  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();
  const currentMonth = today.slice(0, 7);
  const plus14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const linkedInviteCount = useMemo(
    () => activeMembers.filter((m) => Boolean(m.inviteCode)).length,
    [activeMembers]
  );

  const stats = useMemo(() => {
    const monthTx = transactions.filter((t) => t.date.startsWith(currentMonth));
    const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = monthTx.filter((t) => t.type !== 'income').reduce((s, t) => s + t.amount, 0);
    const pendingTasks = tasks.filter((t) => t.status !== 'completed');
    const doneTasks = tasks.filter((t) => t.status === 'completed');
    const taskPct = tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0;

    const pendingShopping = shoppingItems.filter((i) => !i.checked);
    const completedShopping = shoppingItems.filter((i) => i.checked);
    const shoppingEstimatedTotal = shoppingItems.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const shoppingSpentTotal = completedShopping.reduce(
      (s, i) => s + (typeof i.actualPrice === 'number' ? i.actualPrice : i.estimatedPrice || 0),
      0
    );

    const pendingRepairs = repairs.filter((r) => r.status !== 'completed');
    const upcomingBills = bills.filter((b) => b.status !== 'paid');
    const upcomingEvents = [...events]
      .filter((e) => e.date >= today)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const todayEvents = upcomingEvents.filter((e) => e.date === today);
    const liquidAccounts = financeAccounts.filter((a) => a.kind === 'account');
    const accountBalanceTotal = liquidAccounts.reduce((s, a) => s + (a.currentAmount || 0), 0);

    const activeProjects = projects.filter((p) => p.status !== 'completed');
    const avgProjectProgress =
      activeProjects.length > 0
        ? Math.round(activeProjects.reduce((s, p) => s + p.progressPercent, 0) / activeProjects.length)
        : 0;

    const activeLoans = loans.filter((l) => l.status !== 'returned');
    const overdueLoans = activeLoans.filter(
      (l) => l.status === 'overdue' || Boolean(l.expectedReturnDate && l.expectedReturnDate < today)
    );

    const upcomingPetCare = petLogs
      .filter((l) => Boolean(l.nextDueDate) && l.nextDueDate! <= plus14)
      .sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''));

    const alerts: { id: string; title: string; detail: string; module: ModuleKey; level: 'urgent' | 'warning' }[] = [];

    for (const b of upcomingBills) {
      if (b.status === 'overdue' || b.dueDate <= plus14) {
        alerts.push({
          id: `bill_${b.id}`,
          title: `Factura ${b.serviceName} (${b.company})`,
          detail: `Vence ${b.dueDate} · ${formatMoney(b.amount, currency)}`,
          module: 'bills',
          level: b.dueDate < today || b.status === 'overdue' ? 'urgent' : 'warning',
        });
      }
    }

    for (const inv of inventory) {
      if (inv.quantity <= inv.minStock || inv.condition === 'low' || inv.condition === 'missing' || inv.condition === 'expired') {
        alerts.push({
          id: `inv_${inv.id}`,
          title: `Stock crítico: ${inv.name}`,
          detail: `Disponible: ${inv.quantity} ${inv.unit} · ${inv.location}`,
          module: 'inventory',
          level: inv.condition === 'missing' || inv.condition === 'expired' ? 'urgent' : 'warning',
        });
      }
    }

    for (const v of vehicles) {
      if (v.vtvExpiry && v.vtvExpiry <= plus14) {
        alerts.push({
          id: `vtv_${v.id}`,
          title: `${v.vtvExpiry < today ? 'VTV vencida' : 'VTV próxima'}: ${v.make} ${v.model}`,
          detail: `Vence ${v.vtvExpiry}`,
          module: 'vehicles',
          level: v.vtvExpiry < today ? 'urgent' : 'warning',
        });
      }
      if (v.insuranceExpiry && v.insuranceExpiry <= plus14) {
        alerts.push({
          id: `ins_${v.id}`,
          title: `${v.insuranceExpiry < today ? 'Seguro vencido' : 'Seguro próximo'}: ${v.make} ${v.model}`,
          detail: `Vence ${v.insuranceExpiry}`,
          module: 'vehicles',
          level: v.insuranceExpiry < today ? 'urgent' : 'warning',
        });
      }
      if (v.nextOilChangeKm && v.mileage >= v.nextOilChangeKm) {
        alerts.push({
          id: `oil_${v.id}`,
          title: `Service aceite: ${v.make} ${v.model}`,
          detail: `${v.mileage.toLocaleString('es-AR')} km alcanzados`,
          module: 'vehicles',
          level: 'warning',
        });
      }
    }

    for (const loan of overdueLoans) {
      alerts.push({
        id: `loan_${loan.id}`,
        title: `Préstamo vencido: ${loan.itemName}`,
        detail: `${loan.direction === 'lent' ? 'Prestado a' : 'Pedido a'} ${loan.personName}${
          loan.expectedReturnDate ? ` · Esperado ${loan.expectedReturnDate}` : ''
        }`,
        module: 'loans',
        level: 'urgent',
      });
    }

    for (const log of upcomingPetCare) {
      const pet = pets.find((p) => p.id === log.petId);
      alerts.push({
        id: `pet_${log.id}`,
        title: `Mascota (${pet?.name || 'Sin nombre'}): ${log.title}`,
        detail: `Próximo control: ${log.nextDueDate}`,
        module: 'pets',
        level: log.nextDueDate && log.nextDueDate < today ? 'urgent' : 'warning',
      });
    }

    for (const a of assets) {
      if (a.warrantyExpiry && a.warrantyExpiry >= today && a.warrantyExpiry <= plus14) {
        alerts.push({
          id: `war_${a.id}`,
          title: `Garantía próxima a vencer: ${a.name}`,
          detail: `Hasta ${a.warrantyExpiry}`,
          module: 'warranties',
          level: 'warning',
        });
      }
    }

    const memberStats = activeMembers.map((m) => {
      const assignedPending = pendingTasks.filter((t) => t.assigneeName === m.displayName).length;
      const memberDoneTasks = doneTasks.filter(
        (t) => t.completedBy === m.displayName || (!t.completedBy && t.assigneeName === m.displayName)
      );
      const taskPts = memberDoneTasks.reduce((sum, t) => sum + taskPointsValue(t), 0);
      const bonusPts = familyRewards
        .filter((r) => r.kind === 'bonus' && r.targetMemberName === m.displayName)
        .reduce((sum, r) => sum + (r.pointsCost || 0), 0);
      const spentPts = familyRewards
        .filter(
          (r) =>
            r.kind === 'reward' &&
            r.status !== 'available' &&
            (r.claimedByUid === m.uid || r.claimedByName === m.displayName)
        )
        .reduce((sum, r) => sum + (r.pointsCost || 0), 0);
      return {
        member: m,
        assignedPending,
        assignedDone: memberDoneTasks.length,
        availablePoints: Math.max(0, taskPts + bonusPts - spentPts),
      };
    });

    const pinnedNotes = familyNotes.filter((n) => n.pinned);
    const openPolls = familyPolls.filter((p) => p.status === 'open');
    const availableRewards = familyRewards.filter((r) => r.kind === 'reward' && r.status === 'available');

    return {
      income,
      expenses,
      balance: income - expenses,
      liquidAccountCount: liquidAccounts.length,
      accountBalanceTotal,
      pendingTasks,
      doneTasks,
      taskPct,
      pendingShopping,
      shoppingEstimatedTotal,
      shoppingSpentTotal,
      pendingRepairs,
      upcomingBills,
      upcomingEvents,
      todayEvents,
      activeProjects,
      avgProjectProgress,
      activeLoans,
      overdueLoans,
      upcomingPetCare,
      alerts,
      memberStats,
      pinnedNotes,
      openPolls,
      availableRewards,
    };
  }, [
    transactions,
    financeAccounts,
    currentMonth,
    tasks,
    shoppingItems,
    repairs,
    bills,
    events,
    today,
    plus14,
    inventory,
    vehicles,
    assets,
    projects,
    loans,
    pets,
    petLogs,
    activeMembers,
    familyNotes,
    familyPolls,
    familyRewards,
    currency,
  ]);

  const moduleLaunchers = useMemo(() => {
    const all: {
      mod: ModuleKey;
      label: string;
      metric: string;
      icon: React.FC<{ className?: string }>;
    }[] = [
      {
        mod: 'board',
        label: getModuleLabel('board'),
        metric: `${stats.pinnedNotes.length} fijadas · ${stats.openPolls.length} enc.`,
        icon: StickyNote,
      },
      {
        mod: 'rewards',
        label: getModuleLabel('rewards'),
        metric: `${stats.availableRewards.length} premios`,
        icon: Trophy,
      },
      {
        mod: 'vehicles',
        label: getModuleLabel('vehicles'),
        metric: `${vehicles.length} ${vehicles.length === 1 ? 'unidad' : 'unidades'}`,
        icon: Car,
      },
      {
        mod: 'pets',
        label: getModuleLabel('pets'),
        metric: `${pets.length} · ${stats.upcomingPetCare.length} avisos`,
        icon: PawPrint,
      },
      {
        mod: 'projects',
        label: getModuleLabel('projects'),
        metric: `${stats.activeProjects.length} activos`,
        icon: Hammer,
      },
      {
        mod: 'loans',
        label: getModuleLabel('loans'),
        metric:
          stats.overdueLoans.length > 0
            ? `${stats.overdueLoans.length} vencidos`
            : `${stats.activeLoans.length} activos`,
        icon: Handshake,
      },
      {
        mod: 'chores',
        label: getModuleLabel('chores'),
        metric: `${stats.pendingTasks.filter((t) => t.area === 'home').length} pend.`,
        icon: Sparkles,
      },
      {
        mod: 'shopping',
        label: getModuleLabel('shopping'),
        metric: `${stats.pendingShopping.length} items`,
        icon: ShoppingCart,
      },
      {
        mod: 'documents',
        label: getModuleLabel('documents'),
        metric: 'Nube familiar',
        icon: FolderOpen,
      },
      {
        mod: 'finances',
        label: getModuleLabel('finances'),
        metric: formatMoney(stats.balance, currency),
        icon: Wallet,
      },
      {
        mod: 'expenses_split',
        label: getModuleLabel('expenses_split'),
        metric: `${sharedExpenses.filter((e) => !e.settled).length} abiertos`,
        icon: ArrowLeftRight,
      },
      {
        mod: 'routines',
        label: getModuleLabel('routines'),
        metric: `${familyRoutines.filter((r) => r.active && r.completedDates.includes(today)).length}/${familyRoutines.filter((r) => r.active).length} hoy`,
        icon: Flame,
      },
      {
        mod: 'child_growth',
        label: getModuleLabel('child_growth'),
        metric: `${growthRecords.length} registros`,
        icon: Baby,
      },
      {
        mod: 'family_library',
        label: getModuleLabel('family_library'),
        metric: `${familyLibrary.filter((i) => i.status === 'pending').length} pendientes`,
        icon: Film,
      },
      {
        mod: 'guest_guide',
        label: getModuleLabel('guest_guide'),
        metric: `${homeGuides.length} fichas`,
        icon: KeyRound,
      },
      {
        mod: 'family_turns',
        label: getModuleLabel('family_turns'),
        metric: `${familyTurns.filter((t) => t.kind === 'rotation').length} colas`,
        icon: Dices,
      },
      {
        mod: 'price_compare',
        label: getModuleLabel('price_compare'),
        metric: `${priceRecords.length} precios · ${dealCoupons.length} prom.`,
        icon: Tag,
      },
      {
        mod: 'procedures',
        label: getModuleLabel('procedures'),
        metric: `${familyProcedures.filter((p) => p.status !== 'resolved').length} activos`,
        icon: FileCheck2,
      },
      {
        mod: 'family_memories',
        label: getModuleLabel('family_memories'),
        metric: `${familyMemories.length} recuerdos`,
        icon: Camera,
      },
    ];
    return all.filter((item) => isModuleEnabled(item.mod) && canRead(item.mod));
  }, [
    getModuleLabel,
    stats.pinnedNotes.length,
    stats.openPolls.length,
    stats.availableRewards.length,
    vehicles.length,
    pets.length,
    stats.upcomingPetCare.length,
    stats.activeProjects.length,
    stats.overdueLoans.length,
    stats.activeLoans.length,
    stats.pendingTasks,
    stats.pendingShopping.length,
    stats.balance,
    sharedExpenses,
    familyRoutines,
    growthRecords.length,
    familyLibrary,
    homeGuides.length,
    familyTurns,
    priceRecords.length,
    dealCoupons.length,
    familyProcedures,
    familyMemories.length,
    today,
    currency,
    isModuleEnabled,
    canRead,
  ]);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickModal) return;
    setSaving(true);
    try {
      if (quickModal === 'expense') {
        const amt = Number(expAmt);
        if (!Number.isFinite(amt) || amt <= 0) return;
        await createFamilyDoc(
          'finances',
          {
            type: 'variable_expense',
            amount: amt,
            date: today,
            time: nowTimeHHMM(),
            description: expDesc.trim(),
            category: expCat,
            memberUid: currentMember?.uid || 'family',
            memberName: currentMember?.displayName || 'Integrante',
            paymentMethod: 'Efectivo / Débito',
            accountName: 'Caja familiar',
            isRecurring: false,
            ...(expAttachmentId ? { receiptAttachmentId: expAttachmentId } : {}),
          },
          'tx',
          { title: `Gasto: ${expDesc.trim()}`, module: 'Finanzas', amount: amt }
        );
        setExpDesc('');
        setExpAmt('');
        setExpAttachmentId(undefined);
      } else if (quickModal === 'shopping') {
        await createFamilyDoc(
          'shoppingItems',
          {
            listId: 'general',
            name: shopName.trim(),
            quantity: shopQty.trim() || '1 u',
            estimatedPrice: Math.max(0, Number(shopEst) || 0),
            category: 'Supermercado',
            assigneeName: currentMember?.displayName || 'Cualquiera',
            checked: false,
          },
          'si'
        );
        setShopName('');
        setShopEst('');
      } else if (quickModal === 'task') {
        await createFamilyDoc(
          'tasks',
          {
            area: taskArea,
            title: taskTitle.trim(),
            category: taskArea === 'home' ? 'Limpieza' : 'Jardín',
            assigneeName: taskAssignee || currentMember?.displayName || 'Familia',
            dueDate: today,
            frequency: 'once',
            estimatedMinutes: 30,
            priority: 'medium',
            status: 'pending',
          },
          'tsk'
        );
        setTaskTitle('');
      } else if (quickModal === 'event') {
        await createFamilyDoc(
          'events',
          {
            title: evtTitle.trim(),
            category: 'event',
            date: evtDate,
            time: evtTime,
            assigneeName: currentMember?.displayName || 'Familia',
            reminderLabel: '1 día antes',
          },
          'evt'
        );
        setEvtTitle('');
      } else if (quickModal === 'repair') {
        if (!repTarget.trim() || !repIssue.trim()) return;
        const costVal = Math.max(0, Number(repCost) || 0);
        await createFamilyDoc(
          'repairs',
          {
            targetName: repTarget.trim(),
            date: today,
            issue: repIssue.trim(),
            cost: costVal,
            status: 'pending',
            ...(repAttachmentId ? { receiptAttachmentId: repAttachmentId } : {}),
          },
          'rep',
          { title: `Reparación: ${repTarget.trim()}`, module: 'Mantenimiento', amount: costVal }
        );
        setRepTarget('');
        setRepIssue('');
        setRepCost('');
        setRepAttachmentId(undefined);
      } else if (quickModal === 'note') {
        if (!noteTitle.trim() || !noteContent.trim()) return;
        await createFamilyDoc(
          'familyNotes',
          {
            title: noteTitle.trim(),
            content: noteContent.trim(),
            category: noteCat,
            color: 'amber',
            pinned: true,
            authorName: currentMember?.displayName || 'Integrante',
          },
          'note'
        );
        setNoteTitle('');
        setNoteContent('');
      }
      setQuickModal(null);
    } finally {
      setSaving(false);
    }
  };

  const wrapEditableSection = (
    secId: DashboardSectionId,
    content: React.ReactNode,
    isFullWidth: boolean
  ) => {
    if (!content) return null;
    const idx = prefs.dashboardSections.indexOf(secId);
    const meta = DASHBOARD_SECTION_META[secId];
    return (
      <div
        key={secId}
        className={`${isFullWidth ? 'lg:col-span-2' : ''} ${
          prefs.liveEditMode
            ? 'relative rounded-2xl border-2 border-dashed accent-border p-2 accent-soft-bg'
            : ''
        }`}
      >
        {prefs.liveEditMode && (
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 dark:border-slate-700/80 text-xs">
            <span className="font-semibold accent-text truncate">{meta.label}</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={idx <= 0}
                onClick={() => moveDashboardSection(secId, 'up')}
                className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                title="Mover arriba"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === prefs.dashboardSections.length - 1}
                onClick={() => moveDashboardSection(secId, 'down')}
                className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                title="Mover abajo"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleDashboardSection(secId)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-600 text-[11px] font-medium"
                title="Ocultar sección"
              >
                <EyeOff className="w-3 h-3" />
                <span>Ocultar</span>
              </button>
            </div>
          </div>
        )}
        {content}
      </div>
    );
  };

  const renderSectionContent = (secId: DashboardSectionId): React.ReactNode => {
    switch (secId) {
      case 'kpis':
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="text-left ui-surface-card ui-section-pad hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Ingresos del mes</span>
                <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums privacy-amount truncate">
                {formatMoney(stats.income, currency)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="text-left ui-surface-card ui-section-pad hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Gastos del mes</span>
                <Wallet className="w-4 h-4 text-rose-600 shrink-0" />
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums privacy-amount truncate">
                {formatMoney(stats.expenses, currency)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="text-left ui-surface-card ui-section-pad hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Balance familiar</span>
                <Wallet className="w-4 h-4 accent-text shrink-0" />
              </div>
              <p
                className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums privacy-amount truncate ${
                  stats.balance >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatMoney(stats.balance, currency)}
              </p>
              {stats.liquidAccountCount > 0 && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums privacy-amount truncate">
                  En {stats.liquidAccountCount} {stats.liquidAccountCount === 1 ? 'cuenta' : 'cuentas'}:{' '}
                  {formatMoney(stats.accountBalanceTotal, currency)}
                </p>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('chores')}
              className="text-left ui-surface-card ui-section-pad hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">Tareas del hogar</span>
                <CheckCircle2 className="w-4 h-4 accent-text shrink-0" />
              </div>
              <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                {stats.pendingTasks.length} pendientes
              </p>
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full accent-bg transition-all" style={{ width: `${stats.taskPct}%` }} />
                </div>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {stats.doneTasks.length}/{tasks.length}
                </span>
              </div>
            </button>
          </div>
        );

      case 'today':
        if (stats.todayEvents.length === 0 || !isModuleEnabled('calendar') || !canRead('calendar')) {
          return prefs.liveEditMode ? (
            <div className="ui-surface-card p-3 text-xs text-slate-500">
              Agenda de hoy (sin eventos para hoy — visible automáticamente cuando cargues citas).
            </div>
          ) : null;
        }
        return (
          <section className="ui-surface-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Calendar className="w-4 h-4 accent-text shrink-0" />
              <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Agenda de hoy ({stats.todayEvents.length}):
                </span>
                {stats.todayEvents.slice(0, 3).map((ev) => (
                  <span key={ev.id} className="text-slate-600 dark:text-slate-300 truncate">
                    <strong className="font-mono tabular-nums">{ev.time}</strong> · {ev.title}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-medium accent-text hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              Ver calendario
            </button>
          </section>
        );

      case 'hoy_familia': {
        const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const todayWeekday = weekdays[new Date().getDay()];
        const slotOrder: Record<string, number> = { breakfast: 0, lunch: 1, snack: 2, dinner: 3 };
        const slotLabel: Record<string, string> = {
          breakfast: 'Desayuno',
          lunch: 'Almuerzo',
          snack: 'Merienda',
          dinner: 'Cena',
        };
        const todayMeals = meals
          .filter((m) => m.entryType === 'plan' && m.dayOfWeek === todayWeekday)
          .sort((a, b) => (slotOrder[a.mealSlot] ?? 9) - (slotOrder[b.mealSlot] ?? 9));

        const nowDate = new Date();
        const todayStartMs = Date.UTC(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
        const upcomingCelebrations = events
          .filter((ev) => ev.category === 'birthday' || ev.category === 'anniversary')
          .map((ev) => {
            const [, mm, dd] = ev.date.split('-').map(Number);
            if (!mm || !dd) return null;
            let nextOcc = Date.UTC(nowDate.getFullYear(), mm - 1, dd);
            if (nextOcc < todayStartMs) {
              nextOcc = Date.UTC(nowDate.getFullYear() + 1, mm - 1, dd);
            }
            const daysLeft = Math.round((nextOcc - todayStartMs) / 86400_000);
            return { ev, daysLeft };
          })
          .filter((x): x is { ev: (typeof events)[number]; daysLeft: number } => x !== null && x.daysLeft <= 30)
          .sort((a, b) => a.daysLeft - b.daysLeft);

        const pendingSchool = educationItems
          .filter((ed) => ed.status !== 'completed')
          .sort((a, b) => (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99'));

        const upcomingHealth = healthRecords
          .filter((hr) => hr.date >= today)
          .sort((a, b) => a.date.localeCompare(b.date));

        return (
          <section className="ui-surface-card ui-section-pad space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Utensils className="w-4 h-4 accent-text" />
                Hoy en Casa · {todayWeekday}
              </h2>
              <span className="text-[11px] text-slate-500">
                Menú del día, cumpleaños cercanos, escuela y turnos médicos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Menú de Hoy */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 accent-text" />
                    Menú de hoy
                  </span>
                  {canRead('meals') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('meals')}
                      className="text-[11px] font-medium accent-text hover:underline"
                    >
                      Ver semana
                    </button>
                  )}
                </div>
                {todayMeals.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin comidas asignadas para {todayWeekday}.</p>
                ) : (
                  <div className="space-y-1">
                    {todayMeals.map((m) => (
                      <p key={m.id} className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        <span className="text-slate-400">{slotLabel[m.mealSlot]}:</span>{' '}
                        <strong className="font-medium text-slate-900 dark:text-white">{m.title}</strong>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Cumpleaños & Aniversarios */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Cake className="w-3.5 h-3.5 text-rose-500" />
                    Cumpleaños (≤30d)
                  </span>
                  {canRead('calendar') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('calendar')}
                      className="text-[11px] font-medium accent-text hover:underline"
                    >
                      Agenda
                    </button>
                  )}
                </div>
                {upcomingCelebrations.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin cumpleaños ni aniversarios en los próximos 30 días.</p>
                ) : (
                  <div className="space-y-1">
                    {upcomingCelebrations.slice(0, 3).map(({ ev, daysLeft }) => (
                      <div key={ev.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-slate-800 dark:text-slate-200 font-medium">{ev.title}</span>
                        <span
                          className={`font-mono text-[11px] shrink-0 ${
                            daysLeft === 0 ? 'text-rose-600 font-bold' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {daysLeft === 0 ? '¡Hoy!' : `En ${daysLeft}d`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Escuela y Tareas Escolares */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-indigo-500" />
                    Escuela ({pendingSchool.length})
                  </span>
                  {canRead('education') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('education')}
                      className="text-[11px] font-medium accent-text hover:underline"
                    >
                      Abrir
                    </button>
                  )}
                </div>
                {pendingSchool.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin entregas, exámenes o cuotas escolares pendientes.</p>
                ) : (
                  <div className="space-y-1">
                    {pendingSchool.slice(0, 3).map((ed) => (
                      <p key={ed.id} className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        <strong className="font-medium text-slate-900 dark:text-white">{ed.studentName}:</strong>{' '}
                        {ed.title}
                        {ed.date ? <span className="text-slate-400 font-mono"> ({ed.date.slice(5)})</span> : ''}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Salud & Turnos Médicos */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-emerald-600" />
                    Salud ({upcomingHealth.length})
                  </span>
                  {canRead('health') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('health')}
                      className="text-[11px] font-medium accent-text hover:underline"
                    >
                      Ver ficha
                    </button>
                  )}
                </div>
                {upcomingHealth.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin turnos médicos ni vacunas próximas agendadas.</p>
                ) : (
                  <div className="space-y-1">
                    {upcomingHealth.slice(0, 3).map((hr) => (
                      <p key={hr.id} className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        <strong className="font-medium text-slate-900 dark:text-white">{hr.memberName}:</strong>{' '}
                        {hr.title} <span className="font-mono text-slate-400">({hr.date.slice(5)})</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'launchers':
        if (moduleLaunchers.length === 0) return null;
        return (
          <section className="ui-surface-card ui-section-pad">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Accesos directos del centro familiar
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {moduleLaunchers.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.mod}
                    type="button"
                    onClick={() => onNavigate(item.mod)}
                    className="text-left rounded-xl border border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 transition-colors group"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-4 h-4 accent-text" />
                      <ArrowRight className="w-3 h-3 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white mt-2 truncate">{item.label}</p>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums privacy-amount">{item.metric}</p>
                  </button>
                );
              })}
            </div>
          </section>
        );

      case 'tasks':
        return (
          <section className="ui-surface-card ui-section-pad h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Actividades y tareas pendientes
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('chores')}
                className="text-xs font-medium accent-text hover:underline whitespace-nowrap"
              >
                Ver todas
              </button>
            </div>
            {stats.pendingTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                No hay tareas pendientes por ahora.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.pendingTasks.slice(0, 5).map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {task.assigneeName} · {task.dueDate} · {task.area === 'garden' ? 'Jardín' : 'Hogar'}
                      </p>
                    </div>
                    {canWrite('chores') && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFamilyDoc('tasks', task.id, {
                            status: 'completed',
                            completedBy: currentMember?.displayName || 'Integrante',
                            completedAt: new Date().toISOString().slice(0, 16),
                          })
                        }
                        className="px-3 min-h-[38px] sm:min-h-[34px] text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                      >
                        Completar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case 'family':
        return (
          <section className="ui-surface-card ui-section-pad h-full">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 accent-text" />
                Familia vinculada, tareas y puntos
              </h2>
              <div className="flex items-center gap-3">
                {canRead('rewards') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('rewards')}
                    className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Premios
                  </button>
                )}
                {canWrite('chores') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('chores')}
                    className="text-xs font-medium accent-text hover:underline"
                  >
                    Automatizar reparto
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {stats.memberStats.map(({ member, assignedPending, assignedDone, availablePoints }) => (
                <div
                  key={member.uid}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {member.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {member.inviteCode ? 'Vinculado por código' : 'Administrador / fundador'}
                    </p>
                  </div>
                  <div className="text-right shrink-0 text-[11px] font-mono tabular-nums">
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      {assignedPending} pend.
                    </span>
                    <span className="text-slate-400 mx-1">·</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {assignedDone} ok
                    </span>
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                      {availablePoints} pts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case 'shopping_repairs':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 h-full">
            <section className="ui-surface-card ui-section-pad space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 accent-text" />
                  Compras ({stats.pendingShopping.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('shopping')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Abrir
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Estimado</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums privacy-amount">
                    {formatMoney(stats.shoppingEstimatedTotal, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Gastado</span>
                  <span className="font-mono font-semibold text-emerald-600 tabular-nums privacy-amount">
                    {formatMoney(stats.shoppingSpentTotal, currency)}
                  </span>
                </div>
              </div>
              {stats.pendingShopping.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">Lista de compras al día.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {stats.pendingShopping.slice(0, 5).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="text-slate-800 dark:text-slate-200 truncate text-xs">{item.name}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums shrink-0 font-mono">
                        {item.quantity}
                        {item.estimatedPrice > 0 ? ` · ${formatMoney(item.estimatedPrice, currency)}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="ui-surface-card ui-section-pad space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 accent-text" />
                  Reparaciones ({stats.pendingRepairs.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('maintenance')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Abrir
                </button>
              </div>
              {stats.pendingRepairs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">Sin reparaciones pendientes.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {stats.pendingRepairs.slice(0, 5).map((rep) => (
                    <li key={rep.id} className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-slate-800 dark:text-slate-200 truncate font-medium text-xs">{rep.targetName}</p>
                        {rep.cost > 0 && (
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums privacy-amount shrink-0">
                            {formatMoney(rep.cost, currency)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{rep.issue}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        );

      case 'projects_loans':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 h-full">
            <section className="ui-surface-card ui-section-pad space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Hammer className="w-4 h-4 accent-text" />
                  Proyectos activos ({stats.activeProjects.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Abrir
                </button>
              </div>
              {stats.activeProjects.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">Sin proyectos en curso.</p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Avance promedio</span>
                    <span className="font-mono font-semibold accent-text">{stats.avgProjectProgress}%</span>
                  </div>
                  {stats.activeProjects.slice(0, 3).map((p) => (
                    <div key={p.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{p.title}</span>
                        <span className="font-mono text-[11px] text-slate-500">{p.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full accent-bg" style={{ width: `${p.progressPercent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="ui-surface-card ui-section-pad space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Handshake className="w-4 h-4 accent-text" />
                  Préstamos ({stats.activeLoans.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('loans')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Abrir
                </button>
              </div>
              {stats.activeLoans.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">Sin herramientas ni objetos prestados.</p>
              ) : (
                <div className="space-y-2">
                  {stats.activeLoans.slice(0, 3).map((loan) => {
                    const isOverdue = Boolean(loan.expectedReturnDate && loan.expectedReturnDate < today);
                    return (
                      <div key={loan.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className={`font-medium truncate ${isOverdue ? 'text-rose-600' : 'text-slate-800 dark:text-slate-200'}`}>
                            {loan.itemName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {loan.direction === 'lent' ? 'A' : 'De'} {loan.personName}
                            {loan.expectedReturnDate ? ` · ${loan.expectedReturnDate}` : ''}
                          </p>
                        </div>
                        {canWrite('loans') && (
                          <button
                            type="button"
                            onClick={() =>
                              updateFamilyDoc('loans', loan.id, {
                                status: 'returned',
                                returnedDate: today,
                              })
                            }
                            className="px-3 min-h-[36px] sm:min-h-[32px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                          >
                            Devuelto
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );

      case 'board':
        if ((stats.pinnedNotes.length === 0 && stats.openPolls.length === 0) || !canRead('board')) {
          return prefs.liveEditMode ? (
            <div className="ui-surface-card p-3 text-xs text-slate-500">
              Tablón y votaciones (sin notas fijadas o encuestas abiertas ahora).
            </div>
          ) : null;
        }
        return (
          <section className="ui-surface-card ui-section-pad space-y-3 h-full">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Pin className="w-4 h-4 accent-text" />
                Tablón y votaciones
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="text-xs font-medium accent-text hover:underline"
              >
                Abrir tablón
              </button>
            </div>
            {stats.pinnedNotes.slice(0, 2).map((n) => (
              <div key={n.id} className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-3">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 whitespace-pre-wrap line-clamp-3">
                  {n.content}
                </p>
              </div>
            ))}
            {stats.openPolls.slice(0, 1).map((poll) => {
              const totalVotes = Object.keys(poll.votes || {}).length;
              const myChoice = uid ? poll.votes?.[uid] : undefined;
              return (
                <div key={poll.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Vote className="w-3.5 h-3.5 accent-text shrink-0" />
                    {poll.question}
                  </p>
                  <div className="space-y-1.5">
                    {poll.options.map((opt, idx) => {
                      const count = Object.values(poll.votes || {}).filter((v) => v === idx).length;
                      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      const selected = myChoice === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!canWrite('board') || !uid}
                          onClick={() =>
                            updateFamilyDoc('familyPolls', poll.id, {
                              votes: { ...(poll.votes || {}), [uid]: idx },
                            })
                          }
                          className={`w-full text-left rounded-lg border px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors ${
                            selected
                              ? 'accent-border accent-soft-bg font-semibold text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <span className="truncate">{opt}</span>
                          <span className="font-mono text-[11px] shrink-0">{pct}%</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        );

      case 'alerts':
        return (
          <section className="ui-surface-card ui-section-pad h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Alertas y próximos vencimientos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium accent-text hover:underline"
              >
                Bandeja ({notifications.length})
              </button>
            </div>
            {stats.alerts.length === 0 && stats.upcomingBills.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                Sin vencimientos urgentes ni alertas pendientes.
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.alerts.slice(0, 6).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => onNavigate(al.module)}
                    className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <p
                      className={`text-xs font-semibold ${
                        al.level === 'urgent' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {al.level === 'urgent' ? 'Urgente' : 'Atención'} · {al.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{al.detail}</p>
                  </button>
                ))}
                {stats.alerts.length === 0 &&
                  stats.upcomingBills.slice(0, 3).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onNavigate('bills')}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                        <span>{b.serviceName} ({b.company})</span>
                        <span className="tabular-nums privacy-amount">{formatMoney(b.amount, currency)}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">Vence: {b.dueDate}</p>
                    </button>
                  ))}
              </div>
            )}
          </section>
        );

      case 'fleet_pets':
        return (
          <section className="ui-surface-card ui-section-pad space-y-4 h-full">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Car className="w-4 h-4 accent-text" />
                  Flota familiar ({vehicles.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('vehicles')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Garaje 3D
                </button>
              </div>
              {vehicles.length === 0 ? (
                <p className="text-xs text-slate-500">Sin vehículos cargados.</p>
              ) : (
                <div className="space-y-2">
                  {vehicles.slice(0, 3).map((v) => (
                    <div key={v.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: v.colorHex || '#cbd5e1' }}
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {v.make} {v.model} ({VEHICLE_TYPE_LABELS[v.vehicleType]})
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {v.plate} · {v.mileage.toLocaleString('es-AR')} km
                          </p>
                        </div>
                      </div>
                      {v.nextOilChangeKm ? (
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          Aceite {v.nextOilChangeKm.toLocaleString('es-AR')}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <PawPrint className="w-4 h-4 accent-text" />
                  Mascotas ({pets.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('pets')}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  Ver fichas
                </button>
              </div>
              {pets.length === 0 ? (
                <p className="text-xs text-slate-500">Sin mascotas registradas.</p>
              ) : (
                <div className="space-y-1.5">
                  {pets.slice(0, 3).map((pet) => (
                    <div key={pet.id} className="flex items-center justify-between text-xs py-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {pet.name} <span className="text-slate-400">({pet.species})</span>
                      </span>
                      <span className="text-[11px] text-slate-500 truncate max-w-[150px]">
                        {typeof pet.weightKg === 'number' && pet.weightKg > 0 ? `${pet.weightKg} kg · ` : ''}
                        {pet.vetName || pet.feedingPlan}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );

      case 'events':
        return (
          <section className="ui-surface-card ui-section-pad h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 accent-text" />
                Próximos eventos y recordatorios
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium accent-text hover:underline"
              >
                Agenda
              </button>
            </div>
            {stats.upcomingEvents.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                No hay eventos próximos programados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.upcomingEvents.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{ev.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ev.assigneeName}{ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      {ev.date} {ev.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
    }
  };

  const visibleSections = prefs.dashboardSections.filter(
    (s) => !prefs.hiddenDashboardSections.includes(s)
  );
  const gridColsClass =
    prefs.dashboardColumns === 'single'
      ? 'grid-cols-1'
      : 'grid-cols-1 lg:grid-cols-2';

  return (
    <div className="space-y-5">
      {/* Header & Quick Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {new Date().toLocaleDateString('es-AR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}{' '}
            · {activeMembers.length} integrantes activos
            {linkedInviteCount > 0 ? ` (${linkedInviteCount} vinculados por código)` : ''}
          </p>
          {prefs.liveEditMode ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={60}
                value={prefs.customGreetingTitle}
                onChange={(e) => updatePrefs({ customGreetingTitle: e.target.value })}
                placeholder={`Resumen de ${activeFamily?.name}`}
                className="font-display text-xl font-bold rounded-xl border accent-border bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-white min-w-[260px]"
              />
              <span className="text-[11px] accent-text font-medium">
                Título editable en vivo
              </span>
            </div>
          ) : (
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5 tracking-tight">
              {prefs.customGreetingTitle.trim() || `Resumen de ${activeFamily?.name}`}
            </h1>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap">
          {canWrite('finances') && (
            <button
              type="button"
              onClick={() => setQuickModal('expense')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Registrar gasto</span>
            </button>
          )}
          {canWrite('shopping') && (
            <button
              type="button"
              onClick={() => setQuickModal('shopping')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span>Agregar compra</span>
            </button>
          )}
          {canWrite('chores') && (
            <button
              type="button"
              onClick={() => setQuickModal('task')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span>Crear tarea</span>
            </button>
          )}
          {canWrite('maintenance') && (
            <button
              type="button"
              onClick={() => setQuickModal('repair')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>Reparación</span>
            </button>
          )}
          {canWrite('calendar') && (
            <button
              type="button"
              onClick={() => setQuickModal('event')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>Recordatorio</span>
            </button>
          )}
          {canWrite('board') && (
            <button
              type="button"
              onClick={() => setQuickModal('note')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <StickyNote className="w-3.5 h-3.5 shrink-0" />
              <span>Nota / Clave</span>
            </button>
          )}
          {isModuleEnabled('assistant') && canRead('assistant') && (
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 accent-text shrink-0" />
              <span>Asistente / OCR</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
              const wd = weekdays[new Date().getDay()];
              const slotName: Record<string, string> = { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena' };
              const mealsToday = meals.filter((m) => m.entryType === 'plan' && m.dayOfWeek === wd);
              const lines = [
                `📋 *Parte Diario · ${activeFamily?.name || 'Familia'}* (${today})`,
                '',
                `🍽️ *Menú de hoy (${wd}):*`,
                ...(mealsToday.length > 0
                  ? mealsToday.map((m) => `- ${slotName[m.mealSlot] || m.mealSlot}: ${m.title}`)
                  : ['- Sin comidas planificadas']),
                '',
                `📅 *Agenda de hoy (${stats.todayEvents.length}):*`,
                ...(stats.todayEvents.length > 0
                  ? stats.todayEvents.slice(0, 5).map((ev) => `- ${ev.time} ${ev.title}`)
                  : ['- Sin eventos para hoy']),
                '',
                `✅ *Tareas pendientes (${stats.pendingTasks.length}):*`,
                ...(stats.pendingTasks.length > 0
                  ? stats.pendingTasks.slice(0, 5).map((t) => `- ${t.title} (${t.assigneeName})`)
                  : ['- Todo al día']),
                '',
                `🛒 *Compras pendientes:* ${stats.pendingShopping.length} artículo(s)`,
                `⚠️ *Alertas activas:* ${stats.alerts.length}`,
              ];
              navigator.clipboard?.writeText(lines.join('\n'));
              setDigestCopied(true);
              setTimeout(() => setDigestCopied(false), 2600);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            title="Copiar resumen del día para compartir en WhatsApp"
          >
            {digestCopied ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span>{digestCopied ? 'Parte copiado' : 'Parte WhatsApp'}</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Sliders className="w-3.5 h-3.5 accent-text shrink-0" />
            <span>Personalizar UI</span>
          </button>
        </div>
      </div>

      {/* Live Edit Quick Controls Bar */}
      {prefs.liveEditMode && (
        <div className="ui-surface-card p-3 flex flex-wrap items-center justify-between gap-3 accent-border">
          <div className="flex items-center gap-2 text-xs">
            <Pencil className="w-4 h-4 accent-text" />
            <span className="font-semibold">Columnas del panel:</span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'single', label: '1 Columna' },
                  { id: 'split', label: '2 Columnas' },
                ] as const
              ).map((colOpt) => (
                <button
                  key={colOpt.id}
                  type="button"
                  onClick={() => updatePrefs({ dashboardColumns: colOpt.id })}
                  className={`px-2.5 py-1 text-xs font-medium ${
                    prefs.dashboardColumns === colOpt.id
                      ? 'accent-bg text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {colOpt.label}
                </button>
              ))}
            </div>
          </div>

          {prefs.hiddenDashboardSections.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500">Bloques ocultos:</span>
              {prefs.hiddenDashboardSections.map((hid) => (
                <button
                  key={hid}
                  type="button"
                  onClick={() => toggleDashboardSection(hid)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium hover:accent-soft-bg"
                >
                  <Eye className="w-3 h-3 accent-text" />
                  <span>{DASHBOARD_SECTION_META[hid].label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mobile/Desktop Push Activation Shortcut */}
      {isModuleEnabled('notifications') &&
        canRead('notifications') &&
        !pushBannerDismissed &&
        typeof Notification !== 'undefined' &&
        Notification.permission !== 'granted' && (
          <div className="rounded-2xl border accent-border accent-soft-bg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 accent-text shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Activa las alertas push en este dispositivo
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Recibe mensajes familiares, vencimientos y avisos en pantalla bloqueada incluso con la app cerrada.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="px-3.5 py-2 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium whitespace-nowrap"
              >
                Configurar avisos
              </button>
              <button
                type="button"
                onClick={() => {
                  setPushBannerDismissed(true);
                  try {
                    localStorage.setItem('nexohogar_dash_push_dismissed', '1');
                  } catch {
                    // ignore
                  }
                }}
                className="px-2.5 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
              >
                Ocultar
              </button>
            </div>
          </div>
        )}

      {/* Ordered, Reorderable Dashboard Blocks */}
      <div className={`grid ${gridColsClass} gap-4 sm:gap-5 items-stretch`}>
        {visibleSections.map((secId) => {
          const isFull =
            prefs.dashboardColumns === 'single' || FULL_WIDTH_SECTIONS.includes(secId);
          return wrapEditableSection(secId, renderSectionContent(secId), isFull);
        })}
      </div>

      {/* Quick Action Modal */}
      {quickModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {quickModal === 'expense' && 'Registro rápido de gasto'}
              {quickModal === 'shopping' && 'Agregar producto a compras'}
              {quickModal === 'task' && 'Nueva tarea del hogar'}
              {quickModal === 'repair' && 'Registrar reparación rápida'}
              {quickModal === 'event' && 'Programar recordatorio o evento'}
              {quickModal === 'note' && 'Fijar nota o clave en el tablón'}
            </h3>
            <form onSubmit={handleQuickSubmit} className="mt-4 space-y-4">
              {quickModal === 'expense' && (
                <>
                  <input
                    type="text"
                    required
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Descripción (ej. Compra verdulería)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={expAmt}
                      onChange={(e) => setExpAmt(e.target.value)}
                      placeholder="Importe"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm tabular-nums"
                    />
                    <select
                      value={expCat}
                      onChange={(e) => setExpCat(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="Supermercado">Supermercado</option>
                      <option value="Carnicería">Carnicería</option>
                      <option value="Verdulería">Verdulería</option>
                      <option value="Farmacia">Farmacia</option>
                      <option value="Combustible">Combustible</option>
                      <option value="Transporte">Transporte</option>
                      <option value="Otros">Otros</option>
                    </select>
                  </div>
                  <AttachmentField
                    attachmentId={expAttachmentId}
                    onChange={setExpAttachmentId}
                    label="Adjuntar comprobante o factura (opcional)"
                    compact
                  />
                </>
              )}

              {quickModal === 'shopping' && (
                <>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Producto (ej. Leche entera)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={shopQty}
                      onChange={(e) => setShopQty(e.target.value)}
                      placeholder="Cantidad (ej. 2 litros)"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={shopEst}
                      onChange={(e) => setShopEst(e.target.value)}
                      placeholder="Monto estimado"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm tabular-nums"
                    />
                  </div>
                </>
              )}

              {quickModal === 'task' && (
                <>
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Tarea (ej. Limpiar cocina)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={taskArea}
                      onChange={(e) => setTaskArea(e.target.value as 'home' | 'garden')}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="home">Organización del hogar</option>
                      <option value="garden">Jardín y exteriores</option>
                    </select>
                    <select
                      value={taskAssignee}
                      onChange={(e) => setTaskAssignee(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="Familia">Toda la familia</option>
                      {activeMembers.map((m) => (
                        <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {quickModal === 'repair' && (
                <>
                  <input
                    type="text"
                    required
                    value={repTarget}
                    onChange={(e) => setRepTarget(e.target.value)}
                    placeholder="Objeto / ambiente (ej. Canilla cocina)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={repIssue}
                    onChange={(e) => setRepIssue(e.target.value)}
                    placeholder="Falla detectada"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={repCost}
                    onChange={(e) => setRepCost(e.target.value)}
                    placeholder="Presupuesto / costo estimado"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm tabular-nums"
                  />
                  <AttachmentField
                    attachmentId={repAttachmentId}
                    onChange={setRepAttachmentId}
                    label="Adjuntar foto o presupuesto (opcional)"
                    compact
                  />
                </>
              )}

              {quickModal === 'event' && (
                <>
                  <input
                    type="text"
                    required
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="Título del evento o recordatorio"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      required
                      value={evtDate}
                      onChange={(e) => setEvtDate(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    />
                    <input
                      type="time"
                      required
                      value={evtTime}
                      onChange={(e) => setEvtTime(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    />
                  </div>
                </>
              )}

              {quickModal === 'note' && (
                <>
                  <select
                    value={noteCat}
                    onChange={(e) => setNoteCat(e.target.value as typeof noteCat)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  >
                    <option value="aviso">Aviso importante</option>
                    <option value="wifi_claves">Wi-Fi y Claves</option>
                    <option value="acuerdo">Acuerdo familiar</option>
                    <option value="recado">Recado / Nota</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Título (ej. Clave Wi-Fi o Recordatorio)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
                  />
                  <textarea
                    required
                    rows={3}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Escribí el mensaje o dato útil para toda la familia..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                  />
                </>
              )}

              <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickModal(null)}
                  className="px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 min-h-[44px] sm:min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
