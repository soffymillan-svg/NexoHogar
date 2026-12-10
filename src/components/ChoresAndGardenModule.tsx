import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FastForward,
  Kanban,
  Layers,
  Link2,
  List,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { CHORE_PRESETS, GARDEN_PRESETS, todayISO, type HouseholdTask } from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';
import { taskPointsValue } from './BoardAndRewardsModule';

function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const HOME_QUICK_ACTIONS: { title: string; minutes: number; priority: HouseholdTask['priority'] }[] = [
  { title: 'Orden rápido de cocina', minutes: 15, priority: 'medium' },
  { title: 'Sacar basura y reciclaje', minutes: 10, priority: 'high' },
  { title: 'Lavado y colgado de ropa', minutes: 25, priority: 'medium' },
  { title: 'Aspirar / barrer living', minutes: 20, priority: 'low' },
];

const GARDEN_QUICK_ACTIONS: { title: string; minutes: number; priority: HouseholdTask['priority'] }[] = [
  { title: 'Riego general de plantas y macetas', minutes: 15, priority: 'high' },
  { title: 'Cortar césped y bordes', minutes: 45, priority: 'medium' },
  { title: 'Limpieza de hojas y patio', minutes: 20, priority: 'low' },
  { title: 'Control de pileta / cloro y pH', minutes: 15, priority: 'high' },
];

interface RoutinePack {
  id: string;
  label: string;
  items: { title: string; minutes: number; priority: HouseholdTask['priority'] }[];
}

const HOME_ROUTINE_PACKS: RoutinePack[] = [
  {
    id: 'kitchen_express',
    label: 'Pack Cocina express',
    items: [
      { title: 'Lavar platos y ordenar mesada', minutes: 15, priority: 'high' },
      { title: 'Limpiar cocina y hornallas', minutes: 15, priority: 'medium' },
      { title: 'Sacar basura y separar reciclaje', minutes: 10, priority: 'high' },
    ],
  },
  {
    id: 'bath_deep',
    label: 'Pack Baño completo',
    items: [
      { title: 'Lavar baños', minutes: 25, priority: 'high' },
      { title: 'Desinfectar griferías y espejos', minutes: 10, priority: 'medium' },
      { title: 'Cambiar toallas y repasar pisos', minutes: 10, priority: 'low' },
    ],
  },
  {
    id: 'weekend_reset',
    label: 'Pack Fin de semana',
    items: [
      { title: 'Cambiar sábanas y fundas', minutes: 20, priority: 'medium' },
      { title: 'Pasar aspiradora', minutes: 25, priority: 'medium' },
      { title: 'Limpiar heladera y freezer', minutes: 25, priority: 'medium' },
      { title: 'Ventilar todos los ambientes', minutes: 10, priority: 'low' },
    ],
  },
];

const GARDEN_ROUTINE_PACKS: RoutinePack[] = [
  {
    id: 'patio_water',
    label: 'Pack Riego y Patio',
    items: [
      { title: 'Regar plantas y macetas', minutes: 15, priority: 'high' },
      { title: 'Limpiar patios y veredas', minutes: 25, priority: 'medium' },
      { title: 'Revisar mangueras y aspersores', minutes: 10, priority: 'low' },
    ],
  },
  {
    id: 'pool_care',
    label: 'Pack Piscina',
    items: [
      { title: 'Mantener piscinas y medir cloro/pH', minutes: 15, priority: 'high' },
      { title: 'Pasar barrefondo y limpiar filtro de piscina', minutes: 35, priority: 'high' },
      { title: 'Barrer hojas secas y compostar', minutes: 20, priority: 'medium' },
    ],
  },
];

export const ChoresAndGardenModule: React.FC<{ area: 'home' | 'garden' }> = ({ area }) => {
  const { members, currentMember, canWrite } = useApp();
  const { tasks, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const presets = area === 'home' ? CHORE_PRESETS : GARDEN_PRESETS;
  const quickActions = area === 'home' ? HOME_QUICK_ACTIONS : GARDEN_QUICK_ACTIONS;
  const routinePacks = area === 'home' ? HOME_ROUTINE_PACKS : GARDEN_ROUTINE_PACKS;
  const modKey = area === 'home' ? 'chores' : 'garden';
  const editable = canWrite(modKey);
  const canSyncCalendar = canWrite('calendar');
  const today = todayISO();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState(presets[0]);
  const [customTitle, setCustomTitle] = useState('');
  const [assignee, setAssignee] = useState(currentMember?.displayName || 'Familia');
  const [dueDate, setDueDate] = useState(today);
  const [dueTime, setDueTime] = useState('10:00');
  const [frequency, setFrequency] = useState<HouseholdTask['frequency']>('weekly');
  const [duration, setDuration] = useState('30');
  const [priority, setPriority] = useState<HouseholdTask['priority']>('medium');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);

  const [filterStatus, setFilterStatus] = useState<'active' | 'completed'>('active');
  const [viewMode, setViewMode] = useState<'list' | 'board' | 'week' | 'members'>('list');
  const [quickFocus, setQuickFocus] = useState<'all' | 'today' | 'overdue' | 'mine'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | HouseholdTask['priority']>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  // Automation modal state
  const [showAutoModal, setShowAutoModal] = useState(false);
  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);
  const [selectedMemberUids, setSelectedMemberUids] = useState<string[]>([]);
  const [selectedPresets, setSelectedPresets] = useState<string[]>(() => presets.slice(0, 6));
  const [autoFreq, setAutoFreq] = useState<HouseholdTask['frequency']>('weekly');
  const [autoStartDate, setAutoStartDate] = useState(today);
  const [autoPriority, setAutoPriority] = useState<HouseholdTask['priority']>('medium');
  const [runningAuto, setRunningAuto] = useState(false);
  const [rotatingTasks, setRotatingTasks] = useState(false);

  const openAutomation = () => {
    setSelectedMemberUids(activeMembers.map((m) => m.uid));
    setSelectedPresets(presets.slice(0, 6));
    setAutoFreq('weekly');
    setAutoStartDate(today);
    setShowAutoModal(true);
  };

  const baseAreaTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.area === area)
        .filter((t) =>
          viewMode === 'board' ? true : filterStatus === 'completed' ? t.status === 'completed' : t.status !== 'completed'
        ),
    [tasks, area, filterStatus, viewMode]
  );

  const areaTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseAreaTasks
      .filter((t) => (memberFilter === 'all' ? true : t.assigneeName === memberFilter))
      .filter((t) => (priorityFilter === 'all' ? true : t.priority === priorityFilter))
      .filter((t) => {
        if (quickFocus === 'today') return t.dueDate === today;
        if (quickFocus === 'overdue') return t.status !== 'completed' && t.dueDate < today;
        if (quickFocus === 'mine' && currentMember) return t.assigneeName === currentMember.displayName;
        return true;
      })
      .filter((t) => (q ? `${t.title} ${t.assigneeName} ${t.notes || ''}`.toLowerCase().includes(q) : true))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [baseAreaTasks, memberFilter, priorityFilter, quickFocus, searchQuery, today, currentMember]);

  const workloadSummary = useMemo(() => {
    const areaAll = tasks.filter((t) => t.area === area);
    const pending = areaAll.filter((t) => t.status !== 'completed');
    const inProgressCount = pending.filter((t) => t.status === 'in_progress').length;
    const overdueItems = pending.filter((t) => t.dueDate < today);
    const todayItems = pending.filter((t) => t.dueDate === today);
    const todayMinutes = todayItems.reduce((s, t) => s + (t.estimatedMinutes || 0), 0);
    const completedCount = areaAll.filter((t) => t.status === 'completed').length;
    const totalCount = areaAll.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const byMember = new Map<string, { pending: number; mins: number; pts: number }>();
    for (const t of pending) {
      const prev = byMember.get(t.assigneeName) || { pending: 0, mins: 0, pts: 0 };
      prev.pending += 1;
      prev.mins += t.estimatedMinutes || 0;
      byMember.set(t.assigneeName, prev);
    }
    for (const t of areaAll) {
      if (t.status === 'completed') {
        const who = t.completedBy || t.assigneeName;
        const prev = byMember.get(who) || { pending: 0, mins: 0, pts: 0 };
        prev.pts += taskPointsValue(t);
        byMember.set(who, prev);
      }
    }

    return {
      pendingCount: pending.length,
      inProgressCount,
      overdueCount: overdueItems.length,
      overdueItems,
      todayCount: todayItems.length,
      todayItems,
      todayMinutes,
      completedCount,
      completionRate,
      byMember: Array.from(byMember.entries())
        .sort((a, b) => b[1].pts - a[1].pts || b[1].pending - a[1].pending)
        .slice(0, 8),
    };
  }, [tasks, area, today]);

  const tasksByMember = useMemo(() => {
    const map = new Map<string, HouseholdTask[]>();
    for (const t of areaTasks) {
      const who = t.assigneeName || 'Familia';
      const arr = map.get(who) || [];
      arr.push(t);
      map.set(who, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [areaTasks]);

  const weekGroups = useMemo(() => {
    const endWeek = addDaysISO(today, 7);
    const overdue = areaTasks.filter((t) => t.status !== 'completed' && t.dueDate < today);
    const dueToday = areaTasks.filter((t) => t.dueDate === today);
    const upcomingWeek = areaTasks.filter((t) => t.dueDate > today && t.dueDate <= endWeek);
    const later = areaTasks.filter((t) => t.dueDate > endWeek);
    return [
      { id: 'overdue', title: 'Atrasadas', tone: 'text-rose-600 dark:text-rose-400', items: overdue },
      { id: 'today', title: `Hoy (${today})`, tone: 'text-teal-600 dark:text-teal-400', items: dueToday },
      { id: 'week', title: 'Próximos 7 días', tone: 'text-slate-900 dark:text-white', items: upcomingWeek },
      { id: 'later', title: 'Más adelante', tone: 'text-slate-500', items: later },
    ].filter((g) => g.items.length > 0);
  }, [areaTasks, today]);

  const resetTaskForm = (closePanel = false) => {
    setEditingTaskId(null);
    setTitle(presets[0]);
    setCustomTitle('');
    setAssignee(currentMember?.displayName || 'Familia');
    setDueDate(todayISO());
    setDueTime('10:00');
    setFrequency('weekly');
    setDuration('30');
    setPriority('medium');
    setNotes('');
    setAttachmentId(undefined);
    if (closePanel) setShowCreateForm(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = (title === '__custom__' ? customTitle : title).trim().slice(0, 140);
    if (!finalTitle) return;
    const estMins = Math.min(1440, Math.max(5, Math.round(Number(duration) || 30)));
    if (editingTaskId) {
      await updateFamilyDoc('tasks', editingTaskId, {
        area,
        title: finalTitle,
        category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
        assigneeName: assignee.slice(0, 80),
        dueDate,
        dueTime: dueTime || deleteField(),
        frequency,
        estimatedMinutes: estMins,
        priority,
        notes: notes.trim() ? notes.trim().slice(0, 400) : deleteField(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      setFeedback(`Tarea "${finalTitle}" actualizada.`);
    } else {
      await createFamilyDoc(
        'tasks',
        {
          area,
          title: finalTitle,
          category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
          assigneeName: assignee.slice(0, 80),
          dueDate,
          ...(dueTime ? { dueTime } : {}),
          frequency,
          estimatedMinutes: estMins,
          priority,
          status: 'pending',
          ...(notes.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
          ...(attachmentId ? { attachmentId } : {}),
        },
        'tsk',
        { title: `Tarea programada: ${finalTitle}`, module: area === 'home' ? 'Hogar' : 'Jardín' }
      );
      setFeedback(`Tarea "${finalTitle}" programada para ${dueDate}.`);
    }
    resetTaskForm(true);
  };

  const handleCompleteTask = async (t: HouseholdTask) => {
    const completedBy = (currentMember?.displayName || 'Integrante').slice(0, 80);
    await updateFamilyDoc('tasks', t.id, {
      status: 'completed',
      completedBy,
      completedAt: todayISO(),
    });

    if (t.frequency !== 'once') {
      const stepDays =
        t.frequency === 'daily'
          ? 1
          : t.frequency === 'weekly'
          ? 7
          : t.frequency === 'biweekly'
          ? 14
          : 30;
      const nextDue = addDaysISO(t.dueDate || todayISO(), stepDays);

      let nextAssignee = t.assigneeName;
      if (activeMembers.length > 1) {
        const curIdx = activeMembers.findIndex((m) => m.displayName === t.assigneeName);
        if (curIdx >= 0) {
          nextAssignee = activeMembers[(curIdx + 1) % activeMembers.length].displayName;
        }
      }

      await createFamilyDoc(
        'tasks',
        {
          area: t.area,
          title: t.title.slice(0, 140),
          category: t.category.slice(0, 60),
          assigneeName: nextAssignee.slice(0, 80),
          dueDate: nextDue,
          ...(t.dueTime ? { dueTime: t.dueTime } : {}),
          frequency: t.frequency,
          estimatedMinutes: Math.min(1440, Math.max(1, t.estimatedMinutes || 30)),
          priority: t.priority,
          status: 'pending',
          ...(t.notes ? { notes: t.notes.slice(0, 400) } : {}),
        },
        'tsk'
      );
      setFeedback(`"${t.title}" completada. Se reprogramó para ${nextDue} (${nextAssignee}).`);
    }
  };

  const handleDuplicateTask = async (t: HouseholdTask) => {
    await createFamilyDoc(
      'tasks',
      {
        area: t.area,
        title: `${t.title} (copia)`.slice(0, 140),
        category: t.category.slice(0, 60),
        assigneeName: t.assigneeName.slice(0, 80),
        dueDate: today,
        ...(t.dueTime ? { dueTime: t.dueTime } : {}),
        frequency: t.frequency,
        estimatedMinutes: Math.min(1440, Math.max(1, t.estimatedMinutes || 30)),
        priority: t.priority,
        status: 'pending',
        ...(t.notes ? { notes: t.notes.slice(0, 400) } : {}),
      },
      'tsk'
    );
    setFeedback(`"${t.title}" duplicada para hoy.`);
  };

  const handleMoveOverdueToToday = async () => {
    if (workloadSummary.overdueItems.length === 0) return;
    setBatchBusy(true);
    try {
      for (const t of workloadSummary.overdueItems) {
        await updateFamilyDoc('tasks', t.id, { dueDate: today });
      }
      setFeedback(`${workloadSummary.overdueItems.length} tarea(s) atrasada(s) movida(s) a hoy.`);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleCompleteTodayBatch = async () => {
    if (workloadSummary.todayItems.length === 0) return;
    setBatchBusy(true);
    try {
      const count = workloadSummary.todayItems.length;
      for (const t of workloadSummary.todayItems) {
        await handleCompleteTask(t);
      }
      setFeedback(`${count} tarea(s) de hoy marcada(s) como cumplida(s).`);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleApplyRoutinePack = async (pack: RoutinePack) => {
    setBatchBusy(true);
    try {
      for (let i = 0; i < pack.items.length; i++) {
        const item = pack.items[i];
        const chosenAssignee =
          activeMembers.length > 0
            ? activeMembers[i % activeMembers.length].displayName
            : currentMember?.displayName || 'Familia';
        await createFamilyDoc(
          'tasks',
          {
            area,
            title: item.title.slice(0, 140),
            category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
            assigneeName: chosenAssignee.slice(0, 80),
            dueDate: today,
            dueTime: '10:00',
            frequency: 'once',
            estimatedMinutes: item.minutes,
            priority: item.priority,
            status: 'pending',
            notes: `Creada desde ${pack.label}`,
          },
          'tsk'
        );
      }
      setFeedback(`${pack.label}: se crearon ${pack.items.length} tareas para hoy.`);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleRunAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenMembers = activeMembers.filter((m) => selectedMemberUids.includes(m.uid));
    if (chosenMembers.length === 0 || selectedPresets.length === 0) return;

    setRunningAuto(true);
    try {
      for (let i = 0; i < selectedPresets.length; i++) {
        const taskName = selectedPresets[i];
        const member = chosenMembers[i % chosenMembers.length];
        const staggeredDate = addDaysISO(autoStartDate, Math.floor(i / chosenMembers.length));
        await createFamilyDoc(
          'tasks',
          {
            area,
            title: taskName.slice(0, 140),
            category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
            assigneeName: member.displayName.slice(0, 80),
            dueDate: staggeredDate,
            dueTime: '10:00',
            frequency: autoFreq,
            estimatedMinutes: 30,
            priority: autoPriority,
            status: 'pending',
            notes: member.inviteCode
              ? `Asignada automáticamente a integrante vinculado (${member.inviteCode})`
              : 'Asignada automáticamente por rotación familiar',
          },
          'tsk'
        );
      }

      const namesList = chosenMembers.map((m) => m.displayName).join(', ');
      await createFamilyDoc(
        'notifications',
        {
          title: `Automatización de ${area === 'home' ? 'Hogar' : 'Jardín'}`,
          message: `Se distribuyeron ${selectedPresets.length} tareas entre: ${namesList}.`.slice(0, 400),
          module: area === 'home' ? 'Hogar' : 'Jardín',
          severity: 'info',
          targetUid: 'all',
          dueDate: autoStartDate,
          readBy: [],
        },
        'ntf'
      );

      setFeedback(`Automatización lista: se repartieron ${selectedPresets.length} tareas entre ${namesList}.`);
      setShowAutoModal(false);
    } finally {
      setRunningAuto(false);
    }
  };

  const handleRotatePending = async () => {
    if (activeMembers.length < 2 || areaTasks.length === 0) return;
    setRotatingTasks(true);
    try {
      let updatedCount = 0;
      for (let i = 0; i < areaTasks.length; i++) {
        const task = areaTasks[i];
        const nextMember = activeMembers[i % activeMembers.length];
        if (task.assigneeName !== nextMember.displayName) {
          await updateFamilyDoc('tasks', task.id, { assigneeName: nextMember.displayName });
          updatedCount++;
        }
      }
      setFeedback(
        updatedCount > 0
          ? `Se rotaron ${updatedCount} tarea(s) pendiente(s) entre ${activeMembers.length} integrantes.`
          : 'Las tareas pendientes ya estaban repartidas equitativamente.'
      );
    } finally {
      setRotatingTasks(false);
    }
  };

  const linkedInviteCount = activeMembers.filter((m) => Boolean(m.inviteCode)).length;

  const handleQuickAdd = async (qa: { title: string; minutes: number; priority: HouseholdTask['priority'] }) => {
    await createFamilyDoc(
      'tasks',
      {
        area,
        title: qa.title.slice(0, 140),
        category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
        assigneeName: (currentMember?.displayName || 'Familia').slice(0, 80),
        dueDate: today,
        dueTime: '10:00',
        frequency: 'once',
        estimatedMinutes: qa.minutes,
        priority: qa.priority,
        status: 'pending',
      },
      'tsk',
      { title: `Tarea rápida: ${qa.title}`, module: area === 'home' ? 'Hogar' : 'Jardín' }
    );
    setFeedback(`"${qa.title}" agregada para hoy.`);
  };

  const handleExportCsv = () => {
    const headers = ['Tarea', 'Responsable', 'Fecha', 'Hora', 'Duración (min)', 'Frecuencia', 'Prioridad', 'Estado', 'Notas'];
    const lines = areaTasks.map((t) =>
      [t.title, t.assigneeName, t.dueDate, t.dueTime || '', t.estimatedMinutes, t.frequency, t.priority, t.status, t.notes || '']
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([`\ufeff${[headers.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${area === 'home' ? 'hogar_limpieza' : 'jardin_exteriores'}_${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderTaskRowActions = (t: HouseholdTask) => (
    <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
      <AttachmentPreviewButton
        attachmentId={t.attachmentId}
        label="Adjunto"
        title={`Tarea · ${t.title}`}
        compact
      />
      {canSyncCalendar && t.status !== 'completed' && (
        <button
          type="button"
          onClick={async () => {
            await createFamilyDoc(
              'events',
              {
                title: `${area === 'home' ? 'Hogar' : 'Jardín'}: ${t.title}`.slice(0, 140),
                category: 'errand',
                date: t.dueDate || today,
                time: t.dueTime || '10:00',
                assigneeName: (t.assigneeName || 'Familia').slice(0, 80),
                reminderLabel: 'Mismo día',
                notes: t.notes ? t.notes.slice(0, 400) : `Duración est. ${t.estimatedMinutes} min`,
              },
              'evt'
            );
            setFeedback(`"${t.title}" agendada en Calendario (${t.dueDate}).`);
          }}
          className="p-2 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
          title="Agendar en Calendario"
        >
          <CalendarPlus className="w-3.5 h-3.5" />
        </button>
      )}
      {editable && (
        <>
          {t.status !== 'completed' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  updateFamilyDoc('tasks', t.id, {
                    status: t.status === 'in_progress' ? 'pending' : 'in_progress',
                  })
                }
                className={`flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium whitespace-nowrap ${
                  t.status === 'in_progress'
                    ? 'border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Play className="w-3 h-3" />
                {t.status === 'in_progress' ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const nextD = addDaysISO(t.dueDate || today, 1);
                  await updateFamilyDoc('tasks', t.id, { dueDate: nextD });
                  setFeedback(`"${t.title}" pospuesta al ${nextD}.`);
                }}
                className="inline-flex items-center gap-1 px-2 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap tabular-nums"
                title="Posponer 1 día"
              >
                <FastForward className="w-3 h-3" />
                +1d
              </button>
              <button
                type="button"
                onClick={() => handleCompleteTask(t)}
                className="flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Cumplida
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => updateFamilyDoc('tasks', t.id, { status: 'pending' })}
              className="px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
            >
              Reabrir
            </button>
          )}
          <button
            type="button"
            onClick={() => handleDuplicateTask(t)}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Duplicar tarea para hoy"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTaskId(t.id);
              if (presets.includes(t.title)) {
                setTitle(t.title);
                setCustomTitle('');
              } else {
                setTitle('__custom__');
                setCustomTitle(t.title);
              }
              setAssignee(t.assigneeName);
              setDueDate(t.dueDate);
              setDueTime(t.dueTime || '10:00');
              setFrequency(t.frequency);
              setDuration(String(t.estimatedMinutes));
              setPriority(t.priority);
              setNotes(t.notes || '');
              setAttachmentId(t.attachmentId);
              setShowCreateForm(true);
            }}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Editar tarea"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (editingTaskId === t.id) resetTaskForm(true);
              deleteFamilyDoc('tasks', t.id);
            }}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            title="Eliminar tarea"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {area === 'home' ? 'Organización del Hogar y Limpieza' : 'Jardín y Espacios Exteriores'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {area === 'home'
              ? 'Packs por ambiente, reparto equitativo entre integrantes, vistas por persona o tablero y sincronización con calendario.'
              : 'Control de césped, riego, poda, plagas, piscina, packs de exteriores y rotación familiar.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={areaTasks.length === 0}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          {editable && (
            <>
              <button
                type="button"
                onClick={openAutomation}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 accent-text" />
                Automatizar ({activeMembers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingTaskId) resetTaskForm(true);
                  else setShowCreateForm((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {showCreateForm && !editingTaskId ? 'Cerrar formulario' : 'Programar tarea'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Pendientes / Hoy</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {workloadSummary.pendingCount}{' '}
            <span className="text-xs font-medium text-teal-600 dark:text-teal-400">· {workloadSummary.todayCount} hoy</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {workloadSummary.todayMinutes} min hoy · {workloadSummary.inProgressCount} en curso
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Atrasadas</p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              workloadSummary.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {workloadSummary.overdueCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {workloadSummary.overdueCount > 0 ? 'Requieren reprogramación' : 'Todo al día'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Cumplimiento</p>
          <p className="mt-1 text-xl font-bold accent-text tabular-nums">{workloadSummary.completionRate}%</p>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full accent-bg" style={{ width: `${workloadSummary.completionRate}%` }} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Cumplidas</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {workloadSummary.completedCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {workloadSummary.byMember[0]
              ? `Líder: ${workloadSummary.byMember[0][0]} (${workloadSummary.byMember[0][1].pts} pts)`
              : 'Sin puntos aún'}
          </p>
        </div>
      </div>

      {/* Focus Today / Overdue Batch Action Banner */}
      {editable && (workloadSummary.overdueCount > 0 || workloadSummary.todayCount > 0) && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                workloadSummary.overdueCount > 0 ? 'text-amber-600' : 'accent-text'
              }`}
            />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">
                Foco operativo de hoy ({today})
              </p>
              <p className="text-slate-500 mt-0.5 tabular-nums">
                {workloadSummary.todayCount > 0
                  ? `${workloadSummary.todayCount} tarea(s) para hoy (~${workloadSummary.todayMinutes} min). `
                  : 'Sin tareas pendientes para hoy. '}
                {workloadSummary.overdueCount > 0 && `${workloadSummary.overdueCount} atrasada(s) pendientes de reubicar.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {workloadSummary.overdueCount > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={handleMoveOverdueToToday}
                className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-medium text-amber-800 dark:text-amber-200 whitespace-nowrap disabled:opacity-50"
              >
                Mover atrasadas a hoy ({workloadSummary.overdueCount})
              </button>
            )}
            {workloadSummary.todayCount > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={handleCompleteTodayBatch}
                className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap disabled:opacity-50"
              >
                Completar hoy ({workloadSummary.todayCount})
              </button>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-0.5 text-teal-600 dark:text-teal-300">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Routine Packs & Quick 1-Tap Chips */}
      {editable && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mr-1">
              <Layers className="w-3.5 h-3.5 accent-text" />
              Packs rápidos por ambiente:
            </span>
            {routinePacks.map((pack) => (
              <button
                key={pack.id}
                type="button"
                disabled={batchBusy}
                onClick={() => handleApplyRoutinePack(pack)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
              >
                <Plus className="w-3 h-3 accent-text" />
                {pack.label} ({pack.items.length})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 mr-1">1 clic para hoy:</span>
            {quickActions.map((qa) => (
              <button
                key={qa.title}
                type="button"
                onClick={() => handleQuickAdd(qa)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3 h-3 accent-text" />
                {qa.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Task Form */}
      {editable && (showCreateForm || Boolean(editingTaskId)) && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingTaskId ? 'Editar tarea' : 'Programar nueva tarea'}
            </h2>
            <button
              type="button"
              onClick={() => resetTaskForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tarea ({presets.length} predefinidas)</label>
              <select
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {presets.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
                <option value="__custom__">+ Tarea personalizada...</option>
              </select>
            </div>

            {title === '__custom__' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nombre personalizado</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Describe la tarea"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable</label>
              <select
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="Familia">Todos / Rotativo</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}{m.inviteCode ? ` (Vinculado ${m.inviteCode})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha y hora</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs tabular-nums"
                />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as HouseholdTask['frequency'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="once">Una vez</option>
                <option value="daily">Diaria (auto-renueva)</option>
                <option value="weekly">Semanal (auto-renueva)</option>
                <option value="biweekly">Quincenal (auto-renueva)</option>
                <option value="monthly">Mensual (auto-renueva)</option>
                <option value="custom">Personalizada</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Duración est. (min)</label>
              <input
                type="number"
                min="5"
                max="480"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Prioridad</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as HouseholdTask['priority'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="low">Baja</option>
                <option value="medium">Media</option>
                <option value="high">Alta</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Notas / Indicaciones</label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalle opcional (productos a usar, sector, etc.)"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2 flex items-end">
              <AttachmentField
                attachmentId={attachmentId}
                onChange={setAttachmentId}
                label="Adjuntar foto / guía / PDF"
                compact
              />
            </div>

            <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row sm:items-end sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => resetTaskForm(true)}
                className="w-full sm:w-auto px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="w-full sm:w-auto px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {editingTaskId ? 'Guardar cambios' : 'Programar'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Main Workspace */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {viewMode !== 'board' && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFilterStatus('active')}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    filterStatus === 'active' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Pendientes
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('completed')}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    filterStatus === 'completed' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Historial cumplido
                </button>
              </div>
            )}

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'list' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'board' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                Tablero
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'week' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Agenda
              </button>
              <button
                type="button"
                onClick={() => setViewMode('members')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'members' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Por persona
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editable && filterStatus === 'active' && areaTasks.length > 0 && activeMembers.length > 1 && (
              <button
                type="button"
                disabled={rotatingTasks}
                onClick={handleRotatePending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 accent-text ${rotatingTasks ? 'animate-spin' : ''}`} />
                Rotar pendientes
              </button>
            )}
            <span className="text-xs text-slate-500">
              {linkedInviteCount > 0
                ? `${linkedInviteCount} integrante(s) vinculado(s)`
                : `${activeMembers.length} integrante(s) activo(s)`}
            </span>
          </div>
        </div>

        {/* Clickable Workload & Leaderboard Strip */}
        {workloadSummary.byMember.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="font-medium text-slate-700 dark:text-slate-300">Carga y puntos:</span>
            {workloadSummary.byMember.map(([name, st]) => {
              const selected = memberFilter === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setMemberFilter((prev) => (prev === name ? 'all' : name))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs tabular-nums transition-colors ${
                    selected
                      ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <strong className="font-semibold">{name}</strong>
                  <span>{st.pending}p ({st.mins}m)</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">{st.pts} pts</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Focus & Search Filters */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Todas'],
                ['today', `Hoy (${workloadSummary.todayCount})`],
                ['overdue', `Atrasadas (${workloadSummary.overdueCount})`],
                ...(currentMember ? [['mine', 'Mis tareas'] as const] : []),
              ] as const
            ).map(([fid, flbl]) => (
              <button
                key={fid}
                type="button"
                onClick={() => setQuickFocus(fid)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  quickFocus === fid
                    ? 'border-teal-500 bg-teal-50/80 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {flbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="relative sm:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tarea, responsable o nota..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
            >
              <option value="all">Todos los responsables</option>
              {currentMember && (
                <option value={currentMember.displayName}>Mis tareas ({currentMember.displayName})</option>
              )}
              {members
                .filter((m) => m.displayName !== currentMember?.displayName)
                .map((m) => (
                  <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                ))}
              <option value="Familia">Todos / Rotativo</option>
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
            >
              <option value="all">Todas las prioridades</option>
              <option value="high">Prioridad alta</option>
              <option value="medium">Prioridad media</option>
              <option value="low">Prioridad baja</option>
            </select>
          </div>
        </div>

        {/* Content Views */}
        {areaTasks.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            {filterStatus === 'active' ? 'No hay tareas pendientes para este filtro.' : 'Aún no hay tareas completadas en el historial.'}
          </p>
        ) : viewMode === 'board' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(
              [
                { status: 'pending', title: 'Pendientes', tone: 'text-slate-700 dark:text-slate-200' },
                { status: 'in_progress', title: 'En curso', tone: 'text-sky-600 dark:text-sky-400' },
                { status: 'completed', title: 'Completadas', tone: 'text-emerald-600 dark:text-emerald-400' },
              ] as const
            ).map((col) => {
              const colItems = areaTasks.filter((t) => t.status === col.status);
              return (
                <div key={col.status} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h3 className={`text-xs font-bold uppercase tracking-wider ${col.tone}`}>{col.title}</h3>
                    <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">{colItems.length}</span>
                  </div>
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {colItems.map((t) => (
                      <div key={t.id} className="py-2.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</p>
                          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                            +{taskPointsValue(t)} pts
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {t.assigneeName} · {t.dueDate} · {t.estimatedMinutes}m
                          {t.status !== 'completed' && t.dueDate < today ? ' · Vencida' : ''}
                        </p>
                        {editable && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {col.status !== 'completed' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFamilyDoc('tasks', t.id, {
                                      status: t.status === 'in_progress' ? 'pending' : 'in_progress',
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium"
                                >
                                  {t.status === 'in_progress' ? 'Pendiente' : 'En curso'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCompleteTask(t)}
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                                >
                                  Completar
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => updateFamilyDoc('tasks', t.id, { status: 'pending' })}
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                              >
                                Reabrir
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    {colItems.length === 0 && <p className="text-xs text-slate-400 py-4 text-center">Sin tareas</p>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'week' ? (
          <div className="space-y-4">
            {weekGroups.map((grp) => (
              <div key={grp.id} className="space-y-1">
                <h3 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b border-slate-200 dark:border-slate-800 ${grp.tone} tabular-nums`}>
                  {grp.title} ({grp.items.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {grp.items.map((t) => (
                    <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</p>
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                          <span>{t.assigneeName}</span>
                          <span>·</span>
                          <span className="font-mono">{t.dueDate} {t.dueTime || ''}</span>
                          <span>·</span>
                          <span>{t.estimatedMinutes} min</span>
                          <span>·</span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">+{taskPointsValue(t)} pts</span>
                        </p>
                      </div>
                      {renderTaskRowActions(t)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : viewMode === 'members' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {tasksByMember.map(([person, items]) => {
              const totalMins = items.reduce((s, t) => s + (t.estimatedMinutes || 0), 0);
              return (
                <div key={person} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{person}</h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {items.length} tarea(s) · {totalMins} min
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((t) => (
                      <div key={t.id} className="py-2.5 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {t.dueDate} {t.dueTime || ''} · {t.estimatedMinutes} min · +{taskPointsValue(t)} pts
                            </p>
                          </div>
                          {editable && t.status !== 'completed' && (
                            <select
                              aria-label={`Reasignar ${t.title}`}
                              value={t.assigneeName}
                              onChange={(e) => updateFamilyDoc('tasks', t.id, { assigneeName: e.target.value })}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-[11px]"
                            >
                              <option value="Familia">Todos / Rotativo</option>
                              {members.map((m) => (
                                <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                              ))}
                            </select>
                          )}
                        </div>
                        {renderTaskRowActions(t)}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {areaTasks.map((t) => (
              <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</p>
                    {t.status === 'in_progress' && (
                      <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">· En curso</span>
                    )}
                    {t.status !== 'completed' && t.dueDate < today && (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">· Vencida</span>
                    )}
                    {t.frequency !== 'once' && (
                      <span className="text-[11px] text-slate-400">
                        · {t.frequency === 'daily' ? 'Diaria' : t.frequency === 'weekly' ? 'Semanal' : t.frequency === 'biweekly' ? 'Quincenal' : 'Mensual'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                    {editable && t.status !== 'completed' ? (
                      <select
                        value={t.assigneeName}
                        onChange={(e) => updateFamilyDoc('tasks', t.id, { assigneeName: e.target.value })}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5 text-xs text-slate-700 dark:text-slate-200"
                        aria-label={`Reasignar ${t.title}`}
                      >
                        <option value="Familia">Todos / Rotativo</option>
                        {members.map((m) => (
                          <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{t.assigneeName}</span>
                    )}
                    <span>·</span>
                    <span className="font-mono tabular-nums">{t.dueDate} {t.dueTime || ''}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums"><Clock className="w-3 h-3" /> {t.estimatedMinutes} min</span>
                    <span>·</span>
                    {editable && t.status !== 'completed' ? (
                      <select
                        value={t.priority}
                        onChange={(e) => updateFamilyDoc('tasks', t.id, { priority: e.target.value })}
                        className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5 text-xs ${
                          t.priority === 'high' ? 'text-rose-600 font-medium' : 'text-slate-600 dark:text-slate-300'
                        }`}
                        aria-label={`Prioridad ${t.title}`}
                      >
                        <option value="low">Prioridad baja</option>
                        <option value="medium">Prioridad media</option>
                        <option value="high">Prioridad alta</option>
                      </select>
                    ) : (
                      <span className={t.priority === 'high' ? 'text-rose-600 font-medium' : ''}>
                        Prioridad {t.priority === 'high' ? 'alta' : t.priority === 'medium' ? 'media' : 'baja'}
                      </span>
                    )}
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                      <Trophy className="w-3 h-3" /> +{taskPointsValue(t)} pts
                    </span>
                    {t.completedBy && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-600">Cumplida por {t.completedBy}</span>
                      </>
                    )}
                  </div>
                  {t.notes && <p className="text-[11px] text-slate-400 mt-0.5">{t.notes}</p>}
                </div>

                {renderTaskRowActions(t)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Automation Modal */}
      {showAutoModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4">
          <form
            onSubmit={handleRunAutomation}
            className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 accent-text shrink-0" />
                  Automatizar tareas con la familia vinculada
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reparte rutinas equitativamente entre quienes se unieron mediante código familiar o invitación.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAutoModal(false)}
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 accent-text" />
                  Integrantes participantes ({selectedMemberUids.length} / {activeMembers.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMemberUids(activeMembers.map((m) => m.uid))}
                  className="text-[11px] accent-text hover:underline"
                >
                  Seleccionar todos
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeMembers.map((m) => {
                  const checked = selectedMemberUids.includes(m.uid);
                  return (
                    <label
                      key={m.uid}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedMemberUids((prev) =>
                              prev.includes(m.uid) ? prev.filter((id) => id !== m.uid) : [...prev, m.uid]
                            )
                          }
                        />
                        <span className="font-medium truncate">{m.displayName}</span>
                      </div>
                      {m.inviteCode ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                          <Link2 className="w-2.5 h-2.5" />
                          {m.inviteCode}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 shrink-0">Creador</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Frecuencia automática</label>
                <select
                  value={autoFreq}
                  onChange={(e) => setAutoFreq(e.target.value as HouseholdTask['frequency'])}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="daily">Diaria</option>
                  <option value="weekly">Semanal</option>
                  <option value="biweekly">Quincenal</option>
                  <option value="monthly">Mensual</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Fecha de inicio</label>
                <input
                  type="date"
                  required
                  value={autoStartDate}
                  onChange={(e) => setAutoStartDate(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Prioridad</label>
                <select
                  value={autoPriority}
                  onChange={(e) => setAutoPriority(e.target.value as HouseholdTask['priority'])}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="low">Baja</option>
                  <option value="medium">Media</option>
                  <option value="high">Alta</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Tareas a distribuir ({selectedPresets.length} seleccionadas)
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedPresets(presets.slice(0, 8))}
                    className="accent-text hover:underline"
                  >
                    Pack básico (8)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPresets([...presets])}
                    className="accent-text hover:underline"
                  >
                    Todas ({presets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPresets([])}
                    className="text-slate-500 hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
              </div>
              <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                {presets.map((p) => {
                  const checked = selectedPresets.includes(p);
                  return (
                    <label
                      key={p}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPresets((prev) =>
                            prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                          )
                        }
                      />
                      <span className="truncate">{p}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAutoModal(false)}
                className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={runningAuto || selectedMemberUids.length === 0 || selectedPresets.length === 0}
                className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
              >
                {runningAuto ? 'Creando...' : `Repartir (${selectedPresets.length})`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
