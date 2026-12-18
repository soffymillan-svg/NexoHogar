import React, { useEffect, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Droplets,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { getCurrentSouthernSeason } from '../../data/gardenHorticultureCatalog';
import { todayISO, type HouseholdTask } from '../../types';
import { GardenWeatherWidget } from './GardenSharedUi';

const GARDEN_TASK_CATEGORIES = [
  'Riego',
  'Poda',
  'Fertilización',
  'Trasplante',
  'Siembra',
  'Plantación',
  'Limpieza',
  'Control de plagas',
  'Mantenimiento general',
] as const;

function addDays(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export const GardenCalendarAndCareTab: React.FC<{
  initialView?: 'month' | 'year' | 'watering';
}> = ({ initialView = 'month' }) => {
  const { canWrite, members, currentMember } = useApp();
  const editable = canWrite('garden');
  const { tasks, gardenPlants, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [viewMode, setViewMode] = useState<'month' | 'year' | 'watering'>(initialView);
  useEffect(() => {
    setViewMode(initialView);
  }, [initialView]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayISO().slice(0, 7)); // YYYY-MM
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

  // New / edit task form
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Riego');
  const [dueDate, setDueDate] = useState(todayISO());
  const [frequency, setFrequency] = useState<HouseholdTask['frequency']>('once');
  const [priority, setPriority] = useState<HouseholdTask['priority']>('medium');
  const [assigneeName, setAssigneeName] = useState(currentMember?.displayName || members[0]?.displayName || 'Familia');
  const [notes, setNotes] = useState('');
  const [sendAlert, setSendAlert] = useState(false);
  const [saving, setSaving] = useState(false);

  const gardenTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.area === 'garden')
        .slice()
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [tasks]
  );

  const pendingTasks = gardenTasks.filter((t) => t.status !== 'completed');
  const completedTasks = gardenTasks.filter((t) => t.status === 'completed');

  const season = getCurrentSouthernSeason();

  // Species-specific watering due checks (strictly from user's configured wateringEveryDays, never universal hardcoded)
  const plantWateringStatus = useMemo(() => {
    const today = todayISO();
    return gardenPlants
      .filter((p) => typeof p.wateringEveryDays === 'number' && p.wateringEveryDays > 0)
      .map((p) => {
        const base = p.lastWateredDate || p.incorporatedDate;
        const nextDue = addDays(base, p.wateringEveryDays || 3);
        const overdue = nextDue <= today;
        return { plant: p, nextDue, overdue };
      })
      .sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  }, [gardenPlants]);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setCategory('Riego');
    setDueDate(todayISO());
    setFrequency('once');
    setPriority('medium');
    setAssigneeName(currentMember?.displayName || members[0]?.displayName || 'Familia');
    setNotes('');
    setSendAlert(false);
  };

  const startEditTask = (t: HouseholdTask) => {
    setEditingTaskId(t.id);
    setTitle(t.title);
    setCategory(t.category || 'Riego');
    setDueDate(t.dueDate || todayISO());
    setFrequency(t.frequency || 'once');
    setPriority(t.priority || 'medium');
    setAssigneeName(t.assigneeName || 'Familia');
    setNotes(t.notes || '');
    setSendAlert(false);
  };

  const handleCreateOrUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !title.trim()) return;
    const cleanTitle = title.trim().slice(0, 140);
    const cleanAssignee = (assigneeName.trim() || 'Familia').slice(0, 80);
    const cleanDue = dueDate || todayISO();
    const cleanNotes = notes.trim().slice(0, 400);

    setSaving(true);
    try {
      if (editingTaskId) {
        await updateFamilyDoc('tasks', editingTaskId, {
          title: cleanTitle,
          category,
          assigneeName: cleanAssignee,
          dueDate: cleanDue,
          frequency,
          priority,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'tasks',
          {
            area: 'garden',
            title: cleanTitle,
            category,
            assigneeName: cleanAssignee,
            dueDate: cleanDue,
            frequency,
            estimatedMinutes: 20,
            priority,
            status: 'pending',
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'gtask',
          {
            title: `Jardín (${category}): ${cleanTitle}`,
            module: 'Jardín',
            isMilestone: false,
          }
        );
        if (sendAlert) {
          await createFamilyDoc(
            'notifications',
            {
              title: `Tarea de jardín: ${cleanTitle}`,
              message: `${category} programado para ${cleanDue} (${cleanAssignee}).`,
              module: 'Jardín',
              severity: priority === 'high' ? 'warning' : 'info',
              targetUid: 'all',
              dueDate: cleanDue,
              readBy: [],
            },
            'notif'
          );
        }
      }
      resetTaskForm();
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteAndRecur = async (t: HouseholdTask) => {
    if (!editable) return;
    const isNowCompleted = t.status === 'completed';
    if (isNowCompleted) {
      await updateFamilyDoc('tasks', t.id, { status: 'pending' });
      return;
    }
    await updateFamilyDoc('tasks', t.id, {
      status: 'completed',
      completedBy: currentMember?.displayName || 'Integrante',
      completedAt: new Date().toISOString().slice(0, 19),
    });

    if (t.frequency !== 'once') {
      const days =
        t.frequency === 'daily'
          ? 1
          : t.frequency === 'weekly'
          ? 7
          : t.frequency === 'biweekly'
          ? 14
          : 30;
      const nextDate = addDays(t.dueDate || todayISO(), days);
      await createFamilyDoc(
        'tasks',
        {
          area: 'garden',
          title: t.title,
          category: t.category,
          assigneeName: t.assigneeName,
          dueDate: nextDate,
          frequency: t.frequency,
          estimatedMinutes: t.estimatedMinutes || 20,
          priority: t.priority,
          status: 'pending',
          ...(t.notes ? { notes: t.notes } : {}),
        },
        'gtask'
      );
    }
  };

  const monthTasks = useMemo(
    () => gardenTasks.filter((t) => t.dueDate.startsWith(selectedMonth)),
    [gardenTasks, selectedMonth]
  );

  const MONTH_NAMES = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setViewMode('month')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
            viewMode === 'month'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" /> Calendario mensual y tareas
        </button>
        <button
          type="button"
          onClick={() => setViewMode('year')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
            viewMode === 'year'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Calendario anual (Hemisferio Sur)
        </button>
        <button
          type="button"
          onClick={() => setViewMode('watering')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
            viewMode === 'watering'
              ? 'bg-emerald-800 text-white'
              : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
          }`}
        >
          <Droplets className="w-3.5 h-3.5" /> Riego, mantenimiento y clima
        </button>
      </div>

      {/* Weather + Season Context */}
      {viewMode === 'watering' && <GardenWeatherWidget />}

      {/* Season Guide */}
      <div className="bg-emerald-950 text-white rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-300">
            Estación actual · {season.season} ({season.months})
          </p>
          <p className="text-sm font-medium text-emerald-50">{season.climateNote}</p>
        </div>
        <ul className="text-xs text-emerald-100 space-y-1 list-disc pl-4 max-w-md">
          {season.keyTasks.map((kt, idx) => (
            <li key={idx}>{kt}</li>
          ))}
        </ul>
      </div>

      {/* Species-specific Watering Tracking (if configured on Mis Plantas) */}
      {viewMode === 'watering' && (
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div>
            <h4 className="text-base font-bold text-stone-900 dark:text-white">
              Control de Riego según Frecuencia Configurada por Especie ({plantWateringStatus.length})
            </h4>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              No se aplican frecuencias fijas iguales para todas las especies; aquí figuran las plantas de &quot;Mis Plantas&quot; a las que asignaste su intervalo orientativo y puedes registrar el riego real al revisar el sustrato y la lluvia.
            </p>
          </div>
          {plantWateringStatus.length === 0 ? (
            <p className="text-xs text-stone-500 py-4 text-center">
              Configura el intervalo orientativo (días) al editar tus plantas en &quot;Mis Plantas&quot; para ver su próximo control aquí.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {plantWateringStatus.map(({ plant, nextDue, overdue }) => (
                <div
                  key={plant.id}
                  className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    overdue
                      ? 'bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800'
                      : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-stone-900 dark:text-white truncate">{plant.commonName}</p>
                    <p className="text-stone-500 dark:text-slate-400 truncate">{plant.location}</p>
                    <p className="tabular-nums mt-1 font-medium text-stone-700 dark:text-slate-300">
                      Próximo control: <strong>{nextDue}</strong> (cada {plant.wateringEveryDays} d)
                    </p>
                  </div>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => updateFamilyDoc('gardenPlants', plant.id, { lastWateredDate: todayISO() })}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold whitespace-nowrap shrink-0"
                    >
                      Regada hoy
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Monthly Planner + Task Form */}
      {viewMode !== 'year' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {editable && (
            <form
              onSubmit={handleCreateOrUpdateTask}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-stone-900 dark:text-white">
                  {editingTaskId ? 'Editar actividad de jardinería' : 'Programar actividad de jardinería'}
                </h4>
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="text-stone-400 hover:text-stone-700 inline-flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Cancelar
                  </button>
                )}
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Actividad *</span>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Podar rosales / Abonar cantero..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Tipo</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {GARDEN_TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Fecha</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Recurrencia</span>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as HouseholdTask['frequency'])}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="once">Una vez</option>
                    <option value="daily">Diaria</option>
                    <option value="weekly">Semanal</option>
                    <option value="biweekly">Quincenal</option>
                    <option value="monthly">Mensual</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Prioridad</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as HouseholdTask['priority'])}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="low">Baja</option>
                    <option value="medium">Media</option>
                    <option value="high">Alta</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Responsable</span>
                <input
                  type="text"
                  value={assigneeName}
                  onChange={(e) => setAssigneeName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Notas</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              {!editingTaskId && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendAlert}
                    onChange={(e) => setSendAlert(e.target.checked)}
                    className="accent-emerald-700"
                  />
                  <Bell className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Enviar notificación a la familia</span>
                </label>
              )}
              <div className="flex gap-2">
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 font-semibold"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                >
                  {editingTaskId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {saving ? 'Guardando...' : editingTaskId ? 'Guardar cambios' : 'Agendar en calendario'}
                </button>
              </div>
            </form>
          )}

          {/* Task list & Month Filter */}
          <div className={`${editable ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-bold text-stone-900 dark:text-white">
                  Agenda de Tareas ({monthTasks.length} en el mes · {pendingTasks.length} pendientes totales)
                </h4>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                />
              </div>

              {gardenTasks.length === 0 ? (
                <p className="text-xs text-stone-500 py-8 text-center">No hay tareas de jardinería programadas todavía.</p>
              ) : (
                <div className="space-y-2.5">
                  {gardenTasks.map((t) => (
                    <div
                      key={t.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                        t.status === 'completed'
                          ? 'bg-stone-50 dark:bg-slate-950/60 border-stone-200 dark:border-slate-800 opacity-75'
                          : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          disabled={!editable}
                          onClick={() => handleCompleteAndRecur(t)}
                          className={`mt-0.5 shrink-0 ${
                            t.status === 'completed'
                              ? 'text-emerald-600'
                              : 'text-stone-400 hover:text-emerald-600'
                          }`}
                          title="Completar / Reabrir"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`font-bold text-stone-900 dark:text-white ${
                              t.status === 'completed' ? 'line-through' : ''
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-stone-500 dark:text-slate-400">
                            {t.category} · {t.assigneeName} ·{' '}
                            {t.frequency === 'once' ? 'Única' : `Recurrente (${t.frequency})`}
                          </p>
                          {t.notes && <p className="text-stone-500 dark:text-slate-400 mt-0.5">{t.notes}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {editable && (
                          <input
                            type="date"
                            value={t.dueDate}
                            onChange={(e) => updateFamilyDoc('tasks', t.id, { dueDate: e.target.value })}
                            className="px-2 py-1 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 text-xs tabular-nums"
                            title="Reprogramar fecha"
                          />
                        )}
                        {editable && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditTask(t)}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700"
                              title="Editar actividad"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {confirmDeleteTaskId === t.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingTaskId === t.id) resetTaskForm();
                                  void deleteFamilyDoc('tasks', t.id);
                                  setConfirmDeleteTaskId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTaskId(t.id)}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600"
                                title="Eliminar actividad"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {completedTasks.length > 0 && (
                <p className="text-[11px] text-stone-500 dark:text-slate-400 pt-1">
                  Historial completado: {completedTasks.length} tarea{completedTasks.length > 1 ? 's' : ''} finalizada
                  {completedTasks.length > 1 ? 's' : ''}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Annual View (Hemisferio Sur) */}
      {viewMode === 'year' && (
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">
              Vista Anual {selectedYear} · Hemisferio Sur
            </h4>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y - 1)}
                className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-700"
              >
                {selectedYear - 1}
              </button>
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y + 1)}
                className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-700"
              >
                {selectedYear + 1}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {MONTH_NAMES.map((mName, idx) => {
              const mm = String(idx + 1).padStart(2, '0');
              const prefix = `${selectedYear}-${mm}`;
              const list = gardenTasks.filter((t) => t.dueDate.startsWith(prefix));
              return (
                <div
                  key={mName}
                  onClick={() => {
                    setSelectedMonth(prefix);
                    setViewMode('month');
                  }}
                  className="p-3.5 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 hover:border-emerald-500 cursor-pointer space-y-2 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-stone-900 dark:text-white">{mName}</span>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {list.length} act.
                    </span>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-[11px] text-stone-400">Sin actividades cargadas</p>
                  ) : (
                    <ul className="space-y-1 text-[11px] text-stone-600 dark:text-slate-300">
                      {list.slice(0, 3).map((t) => (
                        <li key={t.id} className="truncate">
                          {t.dueDate.slice(8)} · {t.title}
                        </li>
                      ))}
                      {list.length > 3 && <li className="text-emerald-700">+{list.length - 3} más...</li>}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
