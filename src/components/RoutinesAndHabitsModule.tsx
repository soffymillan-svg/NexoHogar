import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Flame,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { todayISO, type FamilyRoutine } from '../types';

const TIME_SLOTS: { id: FamilyRoutine['timeOfDay']; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'morning', label: 'Mañana', icon: Sun },
  { id: 'afternoon', label: 'Tarde', icon: Sunset },
  { id: 'evening', label: 'Noche', icon: Moon },
  { id: 'anytime', label: 'Todo el día', icon: Sparkles },
];

const ROUTINE_TEMPLATES: Array<{
  title: string;
  timeOfDay: FamilyRoutine['timeOfDay'];
  category: string;
  targetPerWeek: number;
  notes: string;
}> = [
  { title: 'Tender la cama y ventilar cuarto', timeOfDay: 'morning', category: 'Hogar', targetPerWeek: 7, notes: '10 minutos al despertar' },
  { title: 'Preparar mochila y ropa escolar', timeOfDay: 'evening', category: 'Escuela', targetPerWeek: 5, notes: 'Dejar listo antes de cenar' },
  { title: 'Tomar 2 litros de agua', timeOfDay: 'anytime', category: 'Salud', targetPerWeek: 7, notes: 'Hidratación diaria' },
  { title: 'Lectura sin pantallas (20 min)', timeOfDay: 'evening', category: 'Bienestar', targetPerWeek: 5, notes: 'Antes de dormir' },
  { title: 'Orden express de 15 minutos', timeOfDay: 'afternoon', category: 'Hogar', targetPerWeek: 7, notes: 'Guardar juguetes, calzado y mesada' },
  { title: 'Caminata o actividad física', timeOfDay: 'afternoon', category: 'Salud', targetPerWeek: 4, notes: '30 minutos al aire libre o en casa' },
];

function getLastNDaysISO(days: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

function dayShortLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const labels = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  return labels[d.getDay()] || '';
}

function computeStreak(completedDates: string[], today: string): number {
  const set = new Set(completedDates);
  let streak = 0;
  const cursor = new Date(`${today}T12:00:00`);
  if (!set.has(today)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 120; i++) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const day = String(cursor.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${day}`;
    if (!set.has(iso)) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const RoutinesAndHabitsModule: React.FC = () => {
  const { members, currentMember, canWrite } = useApp();
  const { familyRoutines, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('routines');
  const today = todayISO();
  const last7Days = useMemo(() => getLastNDaysISO(7), []);

  const [filterSlot, setFilterSlot] = useState<'all' | FamilyRoutine['timeOfDay']>('all');
  const [filterMember, setFilterMember] = useState('all');
  const [showInactive, setShowInactive] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<FamilyRoutine['timeOfDay']>('morning');
  const [assigneeName, setAssigneeName] = useState(currentMember?.displayName || 'Toda la familia');
  const [category, setCategory] = useState('Hogar');
  const [targetPerWeek, setTargetPerWeek] = useState(7);
  const [reminderTime, setReminderTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const memberOptions = useMemo(() => {
    const list = ['Toda la familia', ...members.filter((m) => m.status === 'active').map((m) => m.displayName)];
    return Array.from(new Set(list));
  }, [members]);

  const filteredRoutines = useMemo(() => {
    return familyRoutines
      .filter((r) => (showInactive ? true : r.active))
      .filter((r) => (filterSlot === 'all' ? true : r.timeOfDay === filterSlot))
      .filter((r) => (filterMember === 'all' ? true : r.assigneeName === filterMember))
      .sort((a, b) => {
        const order = { morning: 0, afternoon: 1, evening: 2, anytime: 3 };
        return order[a.timeOfDay] - order[b.timeOfDay] || a.title.localeCompare(b.title);
      });
  }, [familyRoutines, showInactive, filterSlot, filterMember]);

  const summary = useMemo(() => {
    const activeList = familyRoutines.filter((r) => r.active);
    const doneToday = activeList.filter((r) => r.completedDates.includes(today)).length;
    const pct = activeList.length > 0 ? Math.round((doneToday / activeList.length) * 100) : 0;
    const bestStreak = activeList.reduce((max, r) => Math.max(max, computeStreak(r.completedDates, today)), 0);
    return { totalActive: activeList.length, doneToday, pct, bestStreak };
  }, [familyRoutines, today]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setTimeOfDay('morning');
    setAssigneeName(currentMember?.displayName || 'Toda la familia');
    setCategory('Hogar');
    setTargetPerWeek(7);
    setReminderTime('');
    setNotes('');
    setShowForm(false);
  };

  const startEdit = (r: FamilyRoutine) => {
    setEditingId(r.id);
    setTitle(r.title);
    setTimeOfDay(r.timeOfDay);
    setAssigneeName(r.assigneeName);
    setCategory(r.category);
    setTargetPerWeek(r.targetPerWeek);
    setReminderTime(r.reminderTime || '');
    setNotes(r.notes || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await updateFamilyDoc('familyRoutines', editingId, {
          title: title.trim().slice(0, 120),
          timeOfDay,
          assigneeName: assigneeName.trim().slice(0, 80) || 'Toda la familia',
          category: category.trim().slice(0, 60) || 'General',
          targetPerWeek: Math.min(7, Math.max(1, Number(targetPerWeek) || 7)),
          reminderTime: reminderTime.trim() ? reminderTime.trim().slice(0, 10) : deleteField(),
          notes: notes.trim() ? notes.trim().slice(0, 300) : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyRoutines',
          {
            title: title.trim().slice(0, 120),
            timeOfDay,
            assigneeName: assigneeName.trim().slice(0, 80) || 'Toda la familia',
            category: category.trim().slice(0, 60) || 'General',
            targetPerWeek: Math.min(7, Math.max(1, Number(targetPerWeek) || 7)),
            completedDates: [],
            active: true,
            ...(reminderTime.trim() ? { reminderTime: reminderTime.trim().slice(0, 10) } : {}),
            ...(notes.trim() ? { notes: notes.trim().slice(0, 300) } : {}),
          },
          'rut',
          { title: `Nueva rutina: ${title.trim()}`, module: 'Rutinas' }
        );
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const toggleDate = async (routine: FamilyRoutine, isoDate: string) => {
    if (!editable) return;
    const exists = routine.completedDates.includes(isoDate);
    const nextDates = exists
      ? routine.completedDates.filter((d) => d !== isoDate)
      : [...routine.completedDates, isoDate].sort().slice(-110);
    await updateFamilyDoc('familyRoutines', routine.id, { completedDates: nextDates });
  };

  const installTemplate = async (tpl: (typeof ROUTINE_TEMPLATES)[number]) => {
    if (!editable) return;
    await createFamilyDoc(
      'familyRoutines',
      {
        title: tpl.title,
        timeOfDay: tpl.timeOfDay,
        assigneeName: filterMember !== 'all' ? filterMember : 'Toda la familia',
        category: tpl.category,
        targetPerWeek: tpl.targetPerWeek,
        completedDates: [],
        active: true,
        notes: tpl.notes,
      },
      'rut'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Rutinas Diarias y Hábitos Familiares
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organiza rutinas de mañana, tarde y noche para adultos y niños con seguimiento semanal y rachas.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 accent-text" />
              Plantillas rápidas
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Nueva rutina
            </button>
          </div>
        )}
      </div>

      {/* Daily Progress Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="ui-surface-card p-4 md:col-span-2 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Progreso de hoy</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {summary.doneToday} de {summary.totalActive} rutinas completadas ({summary.pct}%)
              </p>
            </div>
            <CheckCircle2 className={`w-7 h-7 ${summary.pct === 100 && summary.totalActive > 0 ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'}`} />
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full accent-bg transition-all duration-300"
              style={{ width: `${summary.pct}%` }}
            />
          </div>
        </div>

        <div className="ui-surface-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Mejor racha activa</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {summary.bestStreak} {summary.bestStreak === 1 ? 'día' : 'días'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Constancia diaria</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Flame className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Quick Templates Drawer */}
      {showTemplates && editable && (
        <div className="ui-surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Agregar hábitos familiares sugeridos en 1 toque
            </p>
            <button type="button" onClick={() => setShowTemplates(false)} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {ROUTINE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => void installTemplate(tpl)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors space-y-1"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">+ {tpl.title}</p>
                <p className="text-[11px] text-slate-500">
                  {TIME_SLOTS.find((s) => s.id === tpl.timeOfDay)?.label} · {tpl.targetPerWeek}x/sem · {tpl.notes}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterSlot('all')}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border ${
              filterSlot === 'all'
                ? 'accent-bg text-white border-transparent'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todos los momentos
          </button>
          {TIME_SLOTS.map((slot) => {
            const Icon = slot.icon;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => setFilterSlot(slot.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 ${
                  filterSlot === slot.id
                    ? 'accent-bg text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {slot.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterMember}
            onChange={(e) => setFilterMember(e.target.value)}
            className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todos los integrantes</option>
            {memberOptions.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded"
            />
            Pausadas
          </label>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && editable && (
        <form onSubmit={handleSave} className="ui-surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar rutina' : 'Crear nueva rutina o hábito'}
            </h2>
            <button type="button" onClick={resetForm} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre del hábito / rutina</label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Lavar dientes, Leer 20 min..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Momento del día</label>
              <select
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value as FamilyRoutine['timeOfDay'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              >
                {TIME_SLOTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable</label>
              <select
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              >
                {memberOptions.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <input
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Salud, Hogar, Escuela, Bienestar"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Meta semanal (días por semana)</label>
              <input
                type="number"
                min={1}
                max={7}
                value={targetPerWeek}
                onChange={(e) => setTargetPerWeek(Number(e.target.value))}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Horario sugerido (opcional)</label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
          </div>
          <input
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nota o detalle breve (opcional)"
            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={resetForm} className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar rutina'}
            </button>
          </div>
        </form>
      )}

      {/* Routines List */}
      {filteredRoutines.length === 0 ? (
        <div className="ui-surface-card p-10 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            No hay rutinas cargadas para este filtro
          </p>
          <p className="text-xs text-slate-500">
            Usa "Plantillas rápidas" o crea tu primera rutina diaria.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRoutines.map((r) => {
            const doneToday = r.completedDates.includes(today);
            const streak = computeStreak(r.completedDates, today);
            const weekDone = last7Days.filter((d) => r.completedDates.includes(d)).length;
            const slotMeta = TIME_SLOTS.find((s) => s.id === r.timeOfDay) || TIME_SLOTS[3];
            const SlotIcon = slotMeta.icon;

            return (
              <div
                key={r.id}
                className={`ui-surface-card p-4 space-y-3.5 ${!r.active ? 'opacity-65' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <SlotIcon className="w-3.5 h-3.5 accent-text shrink-0" />
                      <span>{slotMeta.label}</span>
                      {r.reminderTime && <span className="tabular-nums">· {r.reminderTime}</span>}
                      <span>· {r.assigneeName}</span>
                      <span>· {r.category}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {r.title}
                    </h3>
                    {r.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{r.notes}</p>}
                  </div>

                  {editable && (
                    <button
                      type="button"
                      onClick={() => void toggleDate(r, today)}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                        doneToday
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {doneToday ? 'Hecho hoy' : 'Marcar hoy'}
                    </button>
                  )}
                </div>

                {/* 7-day interactive grid */}
                <div className="grid grid-cols-7 gap-1.5 pt-1">
                  {last7Days.map((iso) => {
                    const checked = r.completedDates.includes(iso);
                    const isToday = iso === today;
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={!editable}
                        onClick={() => void toggleDate(r, iso)}
                        title={iso}
                        className={`min-h-[40px] rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors ${
                          checked
                            ? 'accent-bg text-white border-transparent font-semibold'
                            : isToday
                            ? 'border-emerald-400 dark:border-emerald-700 text-slate-700 dark:text-slate-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        <span>{dayShortLabel(iso)}</span>
                        <span className="tabular-nums">{iso.slice(8)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                      <Flame className="w-3.5 h-3.5" /> {streak}d racha
                    </span>
                    <span className="text-slate-500">
                      Últimos 7 días: <strong className="text-slate-800 dark:text-slate-200">{weekDone}/{r.targetPerWeek}</strong>
                    </span>
                  </div>

                  {editable && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void updateFamilyDoc('familyRoutines', r.id, { active: !r.active })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title={r.active ? 'Pausar rutina' : 'Reactivar rutina'}
                      >
                        {r.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(r)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === r.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('familyRoutines', r.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-medium"
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
