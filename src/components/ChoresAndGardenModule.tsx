import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import { CalendarPlus, CheckCircle2, Clock, Link2, Pencil, Play, Plus, RefreshCw, Search, Sparkles, Trash2, Trophy, Users, X } from 'lucide-react';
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

export const ChoresAndGardenModule: React.FC<{ area: 'home' | 'garden' }> = ({ area }) => {
  const { members, currentMember, canWrite } = useApp();
  const { tasks, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const presets = area === 'home' ? CHORE_PRESETS : GARDEN_PRESETS;
  const modKey = area === 'home' ? 'chores' : 'garden';
  const editable = canWrite(modKey);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState(presets[0]);
  const [customTitle, setCustomTitle] = useState('');
  const [assignee, setAssignee] = useState(currentMember?.displayName || 'Familia');
  const [dueDate, setDueDate] = useState(todayISO());
  const [dueTime, setDueTime] = useState('10:00');
  const [frequency, setFrequency] = useState<HouseholdTask['frequency']>('weekly');
  const [duration, setDuration] = useState('30');
  const [priority, setPriority] = useState<HouseholdTask['priority']>('medium');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [filterStatus, setFilterStatus] = useState<'active' | 'completed'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | HouseholdTask['priority']>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Automation modal / drawer state
  const [showAutoModal, setShowAutoModal] = useState(false);
  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);
  const [selectedMemberUids, setSelectedMemberUids] = useState<string[]>([]);
  const [selectedPresets, setSelectedPresets] = useState<string[]>(() => presets.slice(0, 6));
  const [autoFreq, setAutoFreq] = useState<HouseholdTask['frequency']>('weekly');
  const [autoStartDate, setAutoStartDate] = useState(todayISO());
  const [autoPriority, setAutoPriority] = useState<HouseholdTask['priority']>('medium');
  const [runningAuto, setRunningAuto] = useState(false);
  const [rotatingTasks, setRotatingTasks] = useState(false);

  const openAutomation = () => {
    setSelectedMemberUids(activeMembers.map((m) => m.uid));
    setSelectedPresets(presets.slice(0, 6));
    setAutoFreq('weekly');
    setAutoStartDate(todayISO());
    setShowAutoModal(true);
  };

  const baseAreaTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.area === area)
        .filter((t) => (filterStatus === 'completed' ? t.status === 'completed' : t.status !== 'completed')),
    [tasks, area, filterStatus]
  );

  const areaTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseAreaTasks
      .filter((t) => (memberFilter === 'all' ? true : t.assigneeName === memberFilter))
      .filter((t) => (priorityFilter === 'all' ? true : t.priority === priorityFilter))
      .filter((t) => (q ? `${t.title} ${t.assigneeName} ${t.notes || ''}`.toLowerCase().includes(q) : true))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [baseAreaTasks, memberFilter, priorityFilter, searchQuery]);

  const workloadSummary = useMemo(() => {
    const areaAll = tasks.filter((t) => t.area === area);
    const pending = areaAll.filter((t) => t.status !== 'completed');
    const inProgressCount = pending.filter((t) => t.status === 'in_progress').length;
    const overdueCount = pending.filter((t) => t.dueDate < todayISO()).length;
    const completedCount = areaAll.filter((t) => t.status === 'completed').length;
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
      overdueCount,
      completedCount,
      byMember: Array.from(byMember.entries()).slice(0, 6),
    };
  }, [tasks, area]);

  const resetTaskForm = () => {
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
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = (title === '__custom__' ? customTitle : title).trim();
    if (!finalTitle) return;
    if (editingTaskId) {
      await updateFamilyDoc('tasks', editingTaskId, {
        area,
        title: finalTitle,
        category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
        assigneeName: assignee,
        dueDate,
        dueTime,
        frequency,
        estimatedMinutes: Math.max(5, Math.round(Number(duration) || 30)),
        priority,
        notes: notes.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
    } else {
      await createFamilyDoc(
        'tasks',
        {
          area,
          title: finalTitle,
          category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
          assigneeName: assignee,
          dueDate,
          dueTime,
          frequency,
          estimatedMinutes: Math.max(5, Math.round(Number(duration) || 30)),
          priority,
          status: 'pending',
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          ...(attachmentId ? { attachmentId } : {}),
        },
        'tsk',
        { title: `Tarea programada: ${finalTitle}`, module: area === 'home' ? 'Hogar' : 'Jardín' }
      );
    }
    resetTaskForm();
  };

  const handleCompleteTask = async (t: HouseholdTask) => {
    const completedBy = currentMember?.displayName || 'Integrante';
    await updateFamilyDoc('tasks', t.id, {
      status: 'completed',
      completedBy,
      completedAt: todayISO(),
    });

    // Auto-schedule next occurrence for recurring tasks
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

      // Rotate to next linked member if multiple active members exist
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
          title: t.title,
          category: t.category,
          assigneeName: nextAssignee,
          dueDate: nextDue,
          ...(t.dueTime ? { dueTime: t.dueTime } : {}),
          frequency: t.frequency,
          estimatedMinutes: t.estimatedMinutes,
          priority: t.priority,
          status: 'pending',
          ...(t.notes ? { notes: t.notes } : {}),
        },
        'tsk'
      );
      setFeedback(`"${t.title}" completada. Se reprogramó automáticamente para ${nextDue} (${nextAssignee}).`);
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
            title: taskName,
            category: area === 'home' ? 'Limpieza y orden' : 'Jardín y exteriores',
            assigneeName: member.displayName,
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
          message: `Se distribuyeron ${selectedPresets.length} tareas entre: ${namesList}.`,
          module: area === 'home' ? 'Hogar' : 'Jardín',
          severity: 'info',
          targetUid: 'all',
          dueDate: autoStartDate,
          readBy: [],
        },
        'ntf'
      );

      setFeedback(
        `Automatización lista: se crearon y repartieron ${selectedPresets.length} tareas entre ${chosenMembers.length} integrante(s) vinculado(s) (${namesList}).`
      );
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
          ? `Se rotaron ${updatedCount} tarea(s) pendiente(s) de forma equitativa entre ${activeMembers.length} integrantes.`
          : 'Las tareas pendientes ya estaban repartidas equitativamente.'
      );
    } finally {
      setRotatingTasks(false);
    }
  };

  const linkedInviteCount = activeMembers.filter((m) => Boolean(m.inviteCode)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {area === 'home' ? 'Organización del Hogar y Limpieza' : 'Jardín y Espacios Exteriores'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {area === 'home'
              ? 'Calendario de tareas domésticas, responsables, rotación automática con la familia vinculada y comprobantes.'
              : 'Control de césped, riego, poda, plagas, piscina, canaletas, automatización familiar y adjuntos.'}
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={openAutomation}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">Automatizar tareas con familia ({activeMembers.length})</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 text-teal-600 dark:text-teal-300"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {editingTaskId ? 'Editar tarea' : 'Programar nueva tarea'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tarea ({presets.length} predefinidas)</label>
              <select
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Describe la tarea"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable</label>
              <select
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as HouseholdTask['frequency'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Prioridad</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as HouseholdTask['priority'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalle opcional (productos a usar, sector, etc.)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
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

            <div className="sm:col-span-2 lg:col-span-2 flex flex-col-reverse sm:flex-row sm:items-end sm:justify-end gap-2">
              {editingTaskId && (
                <button
                  type="button"
                  onClick={resetTaskForm}
                  className="w-full sm:w-auto px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="w-full sm:w-auto px-5 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {editingTaskId ? 'Guardar cambios' : 'Programar'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterStatus('active')}
              className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'active' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              Pendientes
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('completed')}
              className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'completed' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              Historial cumplido
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editable && filterStatus === 'active' && areaTasks.length > 0 && activeMembers.length > 1 && (
              <button
                type="button"
                disabled={rotatingTasks}
                onClick={handleRotatePending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 accent-text ${rotatingTasks ? 'animate-spin' : ''}`} />
                Rotar pendientes
              </button>
            )}
            <span className="text-xs text-slate-500">
              {linkedInviteCount > 0
                ? `${linkedInviteCount} integrante(s) vinculado(s) por código familiar`
                : `${activeMembers.length} integrante(s) activo(s)`}
            </span>
          </div>
        </div>

        {/* Summary & Filters Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
            <span className="text-slate-500 block text-[11px]">Pendientes</span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{workloadSummary.pendingCount}</span>
          </div>
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
            <span className="text-slate-500 block text-[11px]">En curso</span>
            <span className="font-bold text-sky-600 dark:text-sky-400 tabular-nums">{workloadSummary.inProgressCount}</span>
          </div>
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
            <span className="text-slate-500 block text-[11px]">Atrasadas</span>
            <span className={`font-bold tabular-nums ${workloadSummary.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {workloadSummary.overdueCount}
            </span>
          </div>
          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
            <span className="text-slate-500 block text-[11px]">Cumplidas</span>
            <span className="font-bold text-emerald-600 tabular-nums">{workloadSummary.completedCount}</span>
          </div>
        </div>

        {workloadSummary.byMember.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="font-medium text-slate-700 dark:text-slate-300">Carga por integrante:</span>
            {workloadSummary.byMember.map(([name, st]) => (
              <span key={name} className="tabular-nums">
                <strong className="text-slate-700 dark:text-slate-200">{name}</strong>: {st.pending} pend. ({st.mins}m) · {st.pts} pts
              </span>
            ))}
          </div>
        )}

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

        {areaTasks.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            {filterStatus === 'active' ? 'No hay tareas pendientes para este filtro.' : 'Aún no hay tareas completadas en el historial.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {areaTasks.map((t) => (
              <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</p>
                    {t.status === 'in_progress' && (
                      <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">· En curso</span>
                    )}
                    {t.status !== 'completed' && t.dueDate < todayISO() && (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">· Vencida</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                    <span>{t.assigneeName}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{t.dueDate} {t.dueTime || ''}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {t.estimatedMinutes} min</span>
                    <span>·</span>
                    <span className={t.priority === 'high' ? 'text-rose-600 font-medium' : ''}>
                      Prioridad {t.priority === 'high' ? 'alta' : t.priority === 'medium' ? 'media' : 'baja'}
                    </span>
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
                  </p>
                  {t.notes && <p className="text-[11px] text-slate-400 mt-0.5">{t.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
                  <AttachmentPreviewButton
                    attachmentId={t.attachmentId}
                    label="Ver adjunto"
                    title={`Tarea · ${t.title}`}
                    compact
                  />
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
                            className={`flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-xl border text-xs font-medium ${
                              t.status === 'in_progress'
                                ? 'border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                            title={t.status === 'in_progress' ? 'Pausar tarea' : 'Marcar en curso'}
                          >
                            <Play className="w-3 h-3" />
                            {t.status === 'in_progress' ? 'Pausar' : 'Iniciar'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextD = addDaysISO(t.dueDate || todayISO(), 1);
                              await updateFamilyDoc('tasks', t.id, { dueDate: nextD });
                              setFeedback(`"${t.title}" pospuesta al ${nextD}.`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            title="Posponer 1 día"
                          >
                            <CalendarPlus className="w-3 h-3" />
                            +1d
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCompleteTask(t)}
                            className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Cumplida
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateFamilyDoc('tasks', t.id, { status: 'pending' })}
                          className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          Reabrir
                        </button>
                      )}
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
                        }}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Editar tarea"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingTaskId === t.id) resetTaskForm();
                          deleteFamilyDoc('tasks', t.id);
                        }}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Eliminar tarea"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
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

            {/* Active / Linked Members Selector */}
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

            {/* Settings */}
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

            {/* Presets Checklist */}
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
                className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={runningAuto || selectedMemberUids.length === 0 || selectedPresets.length === 0}
                className="px-4 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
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
