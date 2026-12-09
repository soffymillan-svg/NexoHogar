import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Heart,
  MapPin,
  Pencil,
  Plane,
  Plus,
  ShoppingCart,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type CalendarEvent,
  type EducationItem,
  type MealEntry,
  type TripOrCelebration,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

const EVENT_CATEGORY_LABELS: Record<CalendarEvent['category'], string> = {
  birthday: 'Cumpleaños',
  anniversary: 'Aniversario',
  medical: 'Turno médico',
  meeting: 'Reunión',
  school: 'Evento escolar',
  event: 'Evento familiar',
  errand: 'Trámite',
  reservation: 'Reserva',
  travel: 'Viaje',
};

const DAYS_OF_WEEK = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const MEAL_SLOT_LABELS: Record<MealEntry['mealSlot'], string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  snack: 'Merienda',
  dinner: 'Cena',
};

const EDU_TYPE_LABELS: Record<EducationItem['itemType'], string> = {
  schedule: 'Horario escolar',
  homework: 'Tarea',
  exam: 'Examen',
  meeting: 'Reunión',
  fee: 'Cuota escolar',
  supply: 'Útiles / Materiales',
};

export const CalendarModule: React.FC = () => {
  const { members, currentMember, canWrite } = useApp();
  const { events, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const editable = canWrite('calendar');

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO());

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CalendarEvent['category']>('event');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [assigneeName, setAssigneeName] = useState(currentMember?.displayName || 'Familia');
  const [reminderLabel, setReminderLabel] = useState('1 hora antes');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [filterCat, setFilterCat] = useState<string>('all');

  const monthStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOffset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Monday = 0

  const monthEvents = useMemo(
    () =>
      events
        .filter((e) => e.date.startsWith(monthStr))
        .filter((e) => filterCat === 'all' || e.category === filterCat)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [events, monthStr, filterCat]
  );

  const selectedDayEvents = useMemo(
    () =>
      events
        .filter((e) => e.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [events, selectedDate]
  );

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const resetForm = () => {
    setEditingEventId(null);
    setTitle('');
    setCategory('event');
    setDate(selectedDate);
    setTime('10:00');
    setLocation('');
    setAssigneeName(currentMember?.displayName || 'Familia');
    setReminderLabel('1 hora antes');
    setNotes('');
    setAttachmentId(undefined);
  };

  const startEditEvent = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setTitle(ev.title);
    setCategory(ev.category);
    setDate(ev.date);
    setTime(ev.time);
    setLocation(ev.location || '');
    setAssigneeName(ev.assigneeName || 'Familia');
    setReminderLabel(ev.reminderLabel || '1 hora antes');
    setNotes(ev.notes || '');
    setAttachmentId(ev.attachmentId);
    setSelectedDate(ev.date);
    const [yy, mm] = ev.date.split('-').map(Number);
    if (yy && mm) {
      setViewYear(yy);
      setViewMonth(mm - 1);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingEventId) {
      await updateFamilyDoc('events', editingEventId, {
        title: title.trim(),
        category,
        date,
        time: time || '09:00',
        location: location.trim(),
        assigneeName,
        reminderLabel: reminderLabel.trim(),
        notes: notes.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      resetForm();
      return;
    }
    await createFamilyDoc(
      'events',
      {
        title: title.trim(),
        category,
        date,
        time: time || '09:00',
        ...(location.trim() ? { location: location.trim() } : {}),
        assigneeName,
        ...(reminderLabel.trim() ? { reminderLabel: reminderLabel.trim() } : {}),
        ...(attachmentId ? { attachmentId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      'evt',
      { title: `Evento agendado: ${title.trim()}`, module: 'Calendario' }
    );
    resetForm();
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('es-AR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Calendario y Agenda Familiar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cumpleaños, turnos médicos, eventos escolares, trámites, reservas y recordatorios compartidos.
          </p>
        </div>
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="w-full sm:w-auto min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
        >
          <option value="all">Todas las categorías</option>
          {Object.entries(EVENT_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {editable && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingEventId ? 'Editar evento o recordatorio' : 'Agendar nuevo evento o recordatorio'}
            </h2>
            {editingEventId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título del evento"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CalendarEvent['category'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {Object.entries(EVENT_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
              />
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
              />
            </div>
            <select
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="Familia">Toda la familia</option>
              {members.map((m) => (
                <option key={m.uid} value={m.displayName}>{m.displayName}</option>
              ))}
            </select>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Lugar / Dirección (opcional)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={reminderLabel}
              onChange={(e) => setReminderLabel(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="En el momento">Recordatorio: en el momento</option>
              <option value="30 minutos antes">30 minutos antes</option>
              <option value="1 hora antes">1 hora antes</option>
              <option value="1 día antes">1 día antes</option>
              <option value="1 semana antes">1 semana antes</option>
            </select>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas adicionales"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingEventId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingEventId ? 'Guardar cambios' : 'Agendar'}
            </button>
          </div>
          <AttachmentField
            attachmentId={attachmentId}
            onChange={setAttachmentId}
            label="Adjuntar orden médica, entrada, reserva o archivo (PDF / imagen / doc)"
            compact
          />
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold capitalize text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-slate-400" />
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 mb-2">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-[50px] sm:min-h-[64px] rounded-xl bg-slate-50/50 dark:bg-slate-950/30" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const iso = `${monthStr}-${String(dayNum).padStart(2, '0')}`;
              const dayEvents = monthEvents.filter((ev) => ev.date === iso);
              const isSelected = selectedDate === iso;
              const isToday = iso === todayISO();
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(iso);
                    setDate(iso);
                  }}
                  className={`min-h-[50px] sm:min-h-[64px] rounded-xl p-1 sm:p-1.5 text-left border transition-colors flex flex-col justify-between overflow-hidden ${
                    isSelected
                      ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isToday ? 'font-bold accent-text' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {dayEvents.length > 0 && (
                    <span className="inline-flex items-center justify-center rounded-md px-1 py-0.5 text-[10px] font-semibold accent-text bg-teal-50 dark:bg-teal-950/40 truncate max-w-full">
                      <span className="sm:hidden">{dayEvents.length}</span>
                      <span className="hidden sm:inline">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agenda del <span className="font-mono">{selectedDate}</span>
            </h2>
            <p className="text-xs text-slate-500">Haz clic en cualquier día del calendario para consultar o agendar.</p>
          </div>

          {selectedDayEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No hay eventos registrados para este día.</p>
          ) : (
            <div className="space-y-2.5">
              {selectedDayEvents.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{ev.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono">{ev.time}</span> · {EVENT_CATEGORY_LABELS[ev.category]} · {ev.assigneeName}
                    </p>
                    {ev.location && (
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3" /> {ev.location}
                      </p>
                    )}
                    {ev.notes && <p className="text-xs text-slate-400 mt-1">{ev.notes}</p>}
                    {ev.attachmentId && (
                      <div className="mt-1.5">
                        <AttachmentPreviewButton attachmentId={ev.attachmentId} label="Ver archivo" title={ev.title} compact />
                      </div>
                    )}
                  </div>
                  {editable && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditEvent(ev)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar evento"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFamilyDoc('events', ev.id)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar evento"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Próximos eventos del mes</h3>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {monthEvents.map((ev) => (
                <div key={ev.id} className="text-xs flex items-center justify-between gap-2 py-1">
                  <span className="truncate text-slate-700 dark:text-slate-300">{ev.title}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono text-slate-400">{ev.date}</span>
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditEvent(ev)}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          title="Editar evento"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFamilyDoc('events', ev.id)}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar evento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {monthEvents.length === 0 && <p className="text-xs text-slate-400">Sin eventos en este mes.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const MealsModule: React.FC = () => {
  const { canWrite } = useApp();
  const { meals, inventory, shoppingLists, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const editable = canWrite('meals');

  const [tab, setTab] = useState<'plan' | 'recipes'>('plan');
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<MealEntry['entryType']>('plan');
  const [dayOfWeek, setDayOfWeek] = useState('Lunes');
  const [mealSlot, setMealSlot] = useState<MealEntry['mealSlot']>('lunch');
  const [title, setTitle] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const weeklyPlan = useMemo(() => meals.filter((m) => m.entryType === 'plan'), [meals]);
  const recipes = useMemo(() => meals.filter((m) => m.entryType === 'recipe'), [meals]);

  const resetMealForm = () => {
    setEditingMealId(null);
    setTitle('');
    setIngredientsText('');
    setInstructions('');
  };

  const startEditMeal = (m: MealEntry) => {
    setEditingMealId(m.id);
    setEntryType(m.entryType);
    setDayOfWeek(m.dayOfWeek || 'Lunes');
    setMealSlot(m.mealSlot);
    setTitle(m.title);
    setIngredientsText(m.ingredients.join(', '));
    setInstructions(m.instructions || '');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ingredients = ingredientsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);

    if (editingMealId) {
      await updateFamilyDoc('meals', editingMealId, {
        entryType,
        dayOfWeek: entryType === 'plan' ? dayOfWeek : deleteField(),
        mealSlot,
        title: title.trim(),
        ingredients,
        instructions: instructions.trim(),
      });
      resetMealForm();
      return;
    }

    await createFamilyDoc(
      'meals',
      {
        entryType,
        ...(entryType === 'plan' ? { dayOfWeek } : {}),
        mealSlot,
        title: title.trim(),
        isFavorite: false,
        ingredients,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      },
      'mel',
      { title: `${entryType === 'plan' ? 'Menú' : 'Receta'}: ${title.trim()}`, module: 'Cocina' }
    );
    resetMealForm();
  };

  const pushMissingIngredientsToShopping = async () => {
    setFeedback(null);
    const allNeeded = new Set<string>();
    weeklyPlan.forEach((m) => {
      m.ingredients.forEach((ing) => allNeeded.add(ing.trim()));
    });
    if (allNeeded.size === 0) {
      setFeedback('Agrega ingredientes a tus comidas planificadas de la semana primero.');
      return;
    }

    const inStockNames = inventory
      .filter((i) => i.quantity > 0 && i.condition !== 'missing' && i.condition !== 'expired')
      .map((i) => i.name.toLowerCase());

    const missing = Array.from(allNeeded).filter(
      (ing) => !inStockNames.some((stock) => stock.includes(ing.toLowerCase()) || ing.toLowerCase().includes(stock))
    );

    if (missing.length === 0) {
      setFeedback('Todos los ingredientes del menú semanal figuran disponibles en el inventario.');
      return;
    }

    let listId = shoppingLists[0]?.id;
    if (!listId) {
      listId = await createFamilyDoc(
        'shoppingLists',
        { name: 'Ingredientes del Menú Semanal', scope: 'shared', isFrequent: false },
        'lst'
      );
    }

    for (const itemName of missing.slice(0, 25)) {
      await createFamilyDoc(
        'shoppingItems',
        {
          listId,
          name: itemName,
          quantity: '1 unid.',
          estimatedPrice: 0,
          category: 'Supermercado',
          checked: false,
        },
        'itm'
      );
    }
    setFeedback(`Se enviaron ${missing.length} ingredientes faltantes a la lista de compras.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Cocina, Menú Semanal y Recetario</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organiza las comidas de lunes a domingo, guarda recetas favoritas y envía ingredientes faltantes a Compras.
          </p>
        </div>
        {canWrite('shopping') && (
          <button
            type="button"
            onClick={pushMissingIngredientsToShopping}
            className="w-full sm:w-auto justify-center min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            Enviar ingredientes faltantes a Compras
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingMealId ? 'Editar comida o receta' : 'Agregar comida o receta'}
              </h2>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setEntryType('plan')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${entryType === 'plan' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Menú semanal
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('recipe')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${entryType === 'recipe' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Receta
                </button>
              </div>
            </div>
            {editingMealId && (
              <button
                type="button"
                onClick={resetMealForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Milanesas con puré"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            {entryType === 'plan' && (
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            )}
            <select
              value={mealSlot}
              onChange={(e) => setMealSlot(e.target.value as MealEntry['mealSlot'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {Object.entries(MEAL_SLOT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              type="text"
              value={ingredientsText}
              onChange={(e) => setIngredientsText(e.target.value)}
              placeholder="Ingredientes (separados por coma)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Preparación o notas"
              className="sm:col-span-2 lg:col-span-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingMealId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingMealId ? 'Guardar cambios' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('plan')}
          className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium ${tab === 'plan' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
        >
          Plan semanal ({weeklyPlan.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('recipes')}
          className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium ${tab === 'recipes' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
        >
          Recetario ({recipes.length})
        </button>
      </div>

      {tab === 'plan' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const dayMeals = weeklyPlan.filter((m) => m.dayOfWeek === day);
            return (
              <div key={day} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-slate-400" />
                  {day}
                </h3>
                {dayMeals.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin comidas planificadas.</p>
                ) : (
                  <div className="space-y-2">
                    {dayMeals.map((m) => (
                      <div key={m.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-500">{MEAL_SLOT_LABELS[m.mealSlot]}</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{m.title}</p>
                          {m.ingredients.length > 0 && (
                            <p className="text-[11px] text-slate-400 mt-1">{m.ingredients.join(', ')}</p>
                          )}
                        </div>
                        {editable && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditMeal(m)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              title="Editar comida"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteFamilyDoc('meals', m.id)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                              title="Eliminar comida"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recipes.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-slate-400" />
                    {r.title}
                  </h3>
                  <p className="text-xs text-slate-500">{MEAL_SLOT_LABELS[r.mealSlot]}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {editable && (
                    <button
                      type="button"
                      onClick={() => updateFamilyDoc('meals', r.id, { isFavorite: !r.isFavorite })}
                      className={`p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg ${r.isFavorite ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'}`}
                      title="Marcar favorita"
                    >
                      <Heart className={`w-4 h-4 ${r.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      onClick={() => startEditMeal(r)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar receta"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      onClick={() => deleteFamilyDoc('meals', r.id)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar receta"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              {r.ingredients.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium">Ingredientes:</span> {r.ingredients.join(', ')}
                </p>
              )}
              {r.instructions && <p className="text-xs text-slate-500">{r.instructions}</p>}
            </div>
          ))}
          {recipes.length === 0 && (
            <p className="text-sm text-slate-500 col-span-full py-8 text-center">No hay recetas guardadas todavía.</p>
          )}
        </div>
      )}
    </div>
  );
};

export const EducationModule: React.FC = () => {
  const { members, canWrite } = useApp();
  const { educationItems, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const editable = canWrite('education');

  const [editingEduId, setEditingEduId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState(members.find((m) => m.role === 'child')?.displayName || members[0]?.displayName || 'Estudiante');
  const [itemType, setItemType] = useState<EducationItem['itemType']>('homework');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [filterStudent, setFilterStudent] = useState('all');

  const students = useMemo(() => {
    const names = new Set<string>();
    members.forEach((m) => names.add(m.displayName));
    educationItems.forEach((e) => names.add(e.studentName));
    return Array.from(names);
  }, [members, educationItems]);

  const filtered = educationItems
    .filter((i) => filterStudent === 'all' || i.studentName === filterStudent)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const resetEduForm = () => {
    setEditingEduId(null);
    setTitle('');
    setSubject('');
    setTime('');
    setAmount('');
    setNotes('');
    setAttachmentId(undefined);
  };

  const startEditEdu = (item: EducationItem) => {
    setEditingEduId(item.id);
    setStudentName(item.studentName);
    setItemType(item.itemType);
    setSubject(item.subject);
    setTitle(item.title);
    setDate(item.date || '');
    setTime(item.time || '');
    setAmount(typeof item.amount === 'number' ? String(item.amount) : '');
    setNotes(item.notes || '');
    setAttachmentId(item.attachmentId);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim() || !studentName.trim()) return;
    if (editingEduId) {
      await updateFamilyDoc('education', editingEduId, {
        studentName: studentName.trim(),
        itemType,
        subject: subject.trim(),
        title: title.trim(),
        date: date || '',
        time: time.trim(),
        amount: amount.trim() ? Math.max(0, Number(amount) || 0) : deleteField(),
        notes: notes.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      resetEduForm();
      return;
    }
    await createFamilyDoc(
      'education',
      {
        studentName: studentName.trim(),
        itemType,
        subject: subject.trim(),
        title: title.trim(),
        ...(date ? { date } : {}),
        ...(time.trim() ? { time: time.trim() } : {}),
        ...(amount ? { amount: Number(amount) || 0 } : {}),
        status: 'pending',
        ...(attachmentId ? { attachmentId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      'edu',
      { title: `Escolar (${studentName.trim()}): ${title.trim()}`, module: 'Educación' }
    );
    resetEduForm();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Escolar y Educación</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Horarios, materias, tareas, exámenes, reuniones escolares, cuotas y útiles por alumno.
          </p>
        </div>
        <select
          value={filterStudent}
          onChange={(e) => setFilterStudent(e.target.value)}
          className="w-full sm:w-auto min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
        >
          <option value="all">Todos los alumnos</option>
          {students.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingEduId ? 'Editar registro escolar' : 'Nuevo registro escolar'}
            </h2>
            {editingEduId && (
              <button
                type="button"
                onClick={resetEduForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Nombre del alumno/a"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={itemType}
              onChange={(e) => setItemType(e.target.value as EducationItem['itemType'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {Object.entries(EDU_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Materia / Institución"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título o detalle"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="Horario (ej: Lunes 08:00)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Importe cuota/material (opcional)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingEduId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingEduId ? 'Guardar cambios' : 'Guardar'}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas o materiales necesarios"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <AttachmentField
              attachmentId={attachmentId}
              onChange={setAttachmentId}
              label="Adjuntar boletín, tarea o comprobante de cuota"
              compact
            />
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay registros escolares cargados.</p>
        ) : (
          filtered.map((item) => (
            <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className={`text-sm font-medium ${item.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                  {item.title}
                </p>
                <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1"><GraduationCap className="w-3.5 h-3.5" /> {item.studentName}</span>
                  <span>·</span>
                  <span>{EDU_TYPE_LABELS[item.itemType]}</span>
                  <span>·</span>
                  <span>{item.subject}</span>
                  {item.date && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{item.date} {item.time || ''}</span>
                    </>
                  )}
                  {typeof item.amount === 'number' && item.amount > 0 && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{formatMoney(item.amount)}</span>
                    </>
                  )}
                </p>
                {item.notes && <p className="text-xs text-slate-400 mt-1">{item.notes}</p>}
              </div>
              {editable && (
                <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                  <AttachmentPreviewButton attachmentId={item.attachmentId} label="Adjunto" title={item.title} compact />
                  <button
                    type="button"
                    onClick={() =>
                      updateFamilyDoc('education', item.id, {
                        status: item.status === 'completed' ? 'pending' : 'completed',
                      })
                    }
                    className="flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 ${item.status === 'completed' ? 'text-emerald-600' : 'text-slate-400'}`} />
                    {item.status === 'completed' ? 'Completado' : 'Marcar listo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditEdu(item)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    title="Editar registro"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFamilyDoc('education', item.id)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                    title="Eliminar registro"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const TravelAndCelebrationsModule: React.FC = () => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { trips, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('travel');

  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [kind, setKind] = useState<TripOrCelebration['kind']>('trip');
  const [title, setTitle] = useState('');
  const [destinationOrVenue, setDestinationOrVenue] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState('');
  const [budget, setBudget] = useState('');
  const [spent, setSpent] = useState('0');
  const [lodgingOrTheme, setLodgingOrTheme] = useState('');
  const [transportOrGifts, setTransportOrGifts] = useState('');
  const [itinerary, setItinerary] = useState('');
  const [checklist, setChecklist] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [expenseDrafts, setExpenseDrafts] = useState<Record<string, { amount: string; desc: string; syncFinance: boolean }>>({});

  const resetTripForm = () => {
    setEditingTripId(null);
    setTitle('');
    setDestinationOrVenue('');
    setEndDate('');
    setBudget('');
    setSpent('0');
    setLodgingOrTheme('');
    setTransportOrGifts('');
    setItinerary('');
    setChecklist('');
    setAttachmentId(undefined);
  };

  const startEditTrip = (t: TripOrCelebration) => {
    setEditingTripId(t.id);
    setKind(t.kind);
    setTitle(t.title);
    setDestinationOrVenue(t.destinationOrVenue || '');
    setStartDate(t.startDate);
    setEndDate(t.endDate || '');
    setBudget(String(t.budget));
    setSpent(String(t.spent));
    setLodgingOrTheme(t.lodgingOrTheme || '');
    setTransportOrGifts(t.transportOrGifts || '');
    setItinerary(t.itinerary || '');
    setChecklist(t.checklist || '');
    setAttachmentId(t.attachmentId);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingTripId) {
      await updateFamilyDoc('trips', editingTripId, {
        kind,
        title: title.trim(),
        destinationOrVenue: destinationOrVenue.trim(),
        startDate,
        endDate: endDate || '',
        budget: Math.max(0, Number(budget) || 0),
        spent: Math.max(0, Number(spent) || 0),
        lodgingOrTheme: lodgingOrTheme.trim(),
        transportOrGifts: transportOrGifts.trim(),
        itinerary: itinerary.trim(),
        checklist: checklist.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      resetTripForm();
      return;
    }
    await createFamilyDoc(
      'trips',
      {
        kind,
        title: title.trim(),
        ...(destinationOrVenue.trim() ? { destinationOrVenue: destinationOrVenue.trim() } : {}),
        startDate,
        ...(endDate ? { endDate } : {}),
        budget: Number(budget) || 0,
        spent: Number(spent) || 0,
        ...(lodgingOrTheme.trim() ? { lodgingOrTheme: lodgingOrTheme.trim() } : {}),
        ...(transportOrGifts.trim() ? { transportOrGifts: transportOrGifts.trim() } : {}),
        ...(itinerary.trim() ? { itinerary: itinerary.trim() } : {}),
        ...(checklist.trim() ? { checklist: checklist.trim() } : {}),
        ...(attachmentId ? { attachmentId } : {}),
      },
      'trp',
      { title: `${kind === 'trip' ? 'Viaje' : 'Celebración'}: ${title.trim()}`, module: 'Viajes y Eventos', amount: Number(budget) || 0, isMilestone: true }
    );
    resetTripForm();
  };

  const handleLogTripExpense = async (t: TripOrCelebration) => {
    const draft = expenseDrafts[t.id] || { amount: '', desc: '', syncFinance: true };
    const addAmt = Math.max(0, Number(draft.amount) || 0);
    if (addAmt <= 0) return;
    await updateFamilyDoc('trips', t.id, { spent: t.spent + addAmt });
    if (draft.syncFinance && canWrite('finances') && authUser) {
      const desc = draft.desc.trim() ? `${t.title}: ${draft.desc.trim()}` : `${t.kind === 'trip' ? 'Viaje' : 'Celebración'}: ${t.title}`;
      await createFamilyDoc(
        'finances',
        {
          type: 'extraordinary_expense',
          amount: addAmt,
          date: todayISO(),
          time: nowTimeHHMM(),
          description: desc.slice(0, 140),
          category: 'Entretenimiento',
          memberUid: authUser.uid,
          memberName: currentMember?.displayName || 'Integrante',
          paymentMethod: 'Débito',
          accountName: 'Caja familiar',
          isRecurring: false,
          ...(t.attachmentId ? { receiptAttachmentId: t.attachmentId } : {}),
        },
        'tx',
        { title: desc, module: 'Finanzas', amount: addAmt }
      );
    }
    setExpenseDrafts((prev) => ({
      ...prev,
      [t.id]: { amount: '', desc: '', syncFinance: draft.syncFinance },
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Viajes, Vacaciones y Celebraciones</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Planifica escapadas, alojamientos, itinerarios, equipaje, cumpleaños, invitados y presupuestos.
        </p>
      </div>

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingTripId ? 'Editar plan' : 'Nuevo plan'}
              </h2>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setKind('trip')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${kind === 'trip' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Viaje / Vacación
                </button>
                <button
                  type="button"
                  onClick={() => setKind('celebration')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${kind === 'celebration' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Cumpleaños / Fiesta
                </button>
              </div>
            </div>
            {editingTripId && (
              <button
                type="button"
                onClick={resetTripForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'trip' ? 'Ej: Vacaciones de Invierno' : 'Ej: Cumpleaños de Sofía'}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={destinationOrVenue}
              onChange={(e) => setDestinationOrVenue(e.target.value)}
              placeholder={kind === 'trip' ? 'Destino' : 'Salón o lugar'}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="Fecha fin"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min="0"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Presupuesto estimado"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="text"
              value={lodgingOrTheme}
              onChange={(e) => setLodgingOrTheme(e.target.value)}
              placeholder={kind === 'trip' ? 'Alojamiento / Reserva' : 'Temática / Invitados'}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={transportOrGifts}
              onChange={(e) => setTransportOrGifts(e.target.value)}
              placeholder={kind === 'trip' ? 'Transporte / Vuelos' : 'Regalos / Comida'}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min="0"
              value={spent}
              onChange={(e) => setSpent(e.target.value)}
              placeholder="Gasto acumulado"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <button
              type="submit"
              className="sm:col-span-2 lg:col-span-1 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingTripId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingTripId ? 'Guardar cambios' : 'Crear plan'}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={itinerary}
              onChange={(e) => setItinerary(e.target.value)}
              placeholder="Itinerario / Actividades principales"
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={checklist}
              onChange={(e) => setChecklist(e.target.value)}
              placeholder={kind === 'trip' ? 'Checklist equipaje y documentos' : 'Checklist compras y tareas'}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <AttachmentField
            attachmentId={attachmentId}
            onChange={setAttachmentId}
            label="Adjuntar reserva, pasajes, comprobantes o invitación (PDF / imagen / doc)"
            compact
          />
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {trips.map((t) => {
          const pct = t.budget > 0 ? Math.min(100, Math.round((t.spent / t.budget) * 100)) : 0;
          return (
            <div key={t.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plane className="w-4 h-4 text-slate-400" />
                    {t.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.kind === 'trip' ? 'Viaje' : 'Celebración'} · {t.destinationOrVenue || 'Sin lugar'} · <span className="font-mono">{t.startDate}</span>
                    {t.endDate ? ` al ${t.endDate}` : ''}
                  </p>
                </div>
                {editable && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTrip(t)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar plan"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFamilyDoc('trips', t.id)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar plan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                {t.lodgingOrTheme && <p><span className="text-slate-400">{t.kind === 'trip' ? 'Alojamiento:' : 'Temática:'}</span> {t.lodgingOrTheme}</p>}
                {t.transportOrGifts && <p><span className="text-slate-400">{t.kind === 'trip' ? 'Transporte:' : 'Regalos/Catering:'}</span> {t.transportOrGifts}</p>}
                {t.itinerary && <p><span className="text-slate-400">Itinerario:</span> {t.itinerary}</p>}
                {t.checklist && <p><span className="text-slate-400">Checklist:</span> {t.checklist}</p>}
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500">Presupuesto ejecutado</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatMoney(t.spent, currency)} / {formatMoney(t.budget, currency)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full accent-bg" style={{ width: `${pct}%` }} />
                </div>
              </div>

              {t.attachmentId && (
                <div>
                  <AttachmentPreviewButton
                    attachmentId={t.attachmentId}
                    label="Ver reserva / archivo"
                    title={t.title}
                    compact
                  />
                </div>
              )}

              {editable && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={expenseDrafts[t.id]?.amount ?? ''}
                      onChange={(e) =>
                        setExpenseDrafts((prev) => ({
                          ...prev,
                          [t.id]: {
                            desc: prev[t.id]?.desc ?? '',
                            syncFinance: prev[t.id]?.syncFinance ?? true,
                            amount: e.target.value,
                          },
                        }))
                      }
                      placeholder="Importe gasto"
                      className="w-full sm:w-28 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      value={expenseDrafts[t.id]?.desc ?? ''}
                      onChange={(e) =>
                        setExpenseDrafts((prev) => ({
                          ...prev,
                          [t.id]: {
                            amount: prev[t.id]?.amount ?? '',
                            syncFinance: prev[t.id]?.syncFinance ?? true,
                            desc: e.target.value,
                          },
                        }))
                      }
                      placeholder="Concepto (ej. Hotel)"
                      className="w-full sm:flex-1 sm:min-w-[130px] min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleLogTripExpense(t)}
                      className="col-span-2 sm:w-auto px-3 py-1.5 min-h-[38px] rounded-lg accent-bg text-white text-xs font-medium whitespace-nowrap"
                    >
                      + Registrar gasto
                    </button>
                  </div>
                  {canWrite('finances') && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      <input
                        type="checkbox"
                        checked={expenseDrafts[t.id]?.syncFinance ?? true}
                        onChange={(e) =>
                          setExpenseDrafts((prev) => ({
                            ...prev,
                            [t.id]: {
                              amount: prev[t.id]?.amount ?? '',
                              desc: prev[t.id]?.desc ?? '',
                              syncFinance: e.target.checked,
                            },
                          }))
                        }
                      />
                      Descontar automáticamente en Finanzas
                    </label>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {trips.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full py-8 text-center">No hay viajes ni celebraciones registradas.</p>
        )}
      </div>
    </div>
  );
};
