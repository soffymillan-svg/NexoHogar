import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { todayISO } from '../../types';
import type { MaintTabId } from './MaintenanceDashboardTab';
import {
  FREQUENCY_LABELS,
  MONTH_NAMES_ES,
  REPAIR_STATUS_META,
  addDaysISO,
  diffDaysISO,
  getMonthDaysMatrix,
  getWeekDatesISO,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  canSyncCalendar: boolean;
  onNotify: (msg: string) => void;
  onNavigateTab: (tab: MaintTabId) => void;
}

interface MaintCalendarEvent {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  sourceTab: MaintTabId;
  kindLabel: string;
  toneClass: string;
  dotColor: string;
}

const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const MaintenanceCalendarTab: React.FC<Props> = ({
  editable,
  canSyncCalendar,
  onNotify,
  onNavigateTab,
}) => {
  const { currentMember } = useApp();
  const {
    homeMaintPlans,
    repairs,
    assets,
    homeMaintExpenses,
    createFamilyDoc,
  } = useFamilyData();
  const today = todayISO();

  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [selectedDate, setSelectedDate] = useState(today);

  const [selY, selM] = selectedDate.split('-').map(Number);
  const currentYear = selY || new Date().getFullYear();
  const currentMonthIdx = (selM || 1) - 1;

  const calendarEvents = useMemo<MaintCalendarEvent[]>(() => {
    const items: MaintCalendarEvent[] = [];

    for (const p of homeMaintPlans) {
      if (p.status === 'paused') continue;
      items.push({
        id: `plan_${p.id}`,
        date: p.nextDate,
        title: p.title,
        subtitle: `${FREQUENCY_LABELS[p.frequency]} · ${p.assigneeName}`,
        sourceTab: 'planner',
        kindLabel: 'Preventivo',
        toneClass: 'text-sky-700 dark:text-sky-400',
        dotColor: 'bg-sky-500',
      });
    }

    for (const r of repairs) {
      const meta = REPAIR_STATUS_META[r.status];
      if (meta?.isOpen !== false) {
        items.push({
          id: `rep_${r.id}`,
          date: r.date,
          title: `Avería: ${r.targetName}`,
          subtitle: `${r.issue} · ${meta?.label || r.status}`,
          sourceTab: 'repairs',
          kindLabel: 'Reparación',
          toneClass: 'text-orange-700 dark:text-orange-400',
          dotColor: 'bg-orange-500',
        });
      }
      if (r.nextMaintenanceDate) {
        items.push({
          id: `rep_next_${r.id}`,
          date: r.nextMaintenanceDate,
          title: `Control: ${r.targetName}`,
          subtitle: r.issue,
          sourceTab: 'planner',
          kindLabel: 'Revisión',
          toneClass: 'text-teal-700 dark:text-teal-400',
          dotColor: 'bg-teal-500',
        });
      }
    }

    for (const a of assets) {
      if (a.warrantyExpiry) {
        items.push({
          id: `war_${a.id}`,
          date: a.warrantyExpiry,
          title: `Vence garantía: ${a.name}`,
          subtitle: `${a.brand} ${a.model}`,
          sourceTab: 'warranties',
          kindLabel: 'Garantía',
          toneClass: 'text-amber-700 dark:text-amber-400',
          dotColor: 'bg-amber-500',
        });
      }
      if (a.returnDeadline) {
        items.push({
          id: `ret_${a.id}`,
          date: a.returnDeadline,
          title: `Límite cambio: ${a.name}`,
          subtitle: `${a.brand} ${a.model}`,
          sourceTab: 'warranties',
          kindLabel: 'Cambio',
          toneClass: 'text-indigo-700 dark:text-indigo-400',
          dotColor: 'bg-indigo-500',
        });
      }
    }

    for (const q of homeMaintExpenses) {
      if (q.kind === 'quote' && q.validUntil && q.status !== 'rejected') {
        items.push({
          id: `q_${q.id}`,
          date: q.validUntil,
          title: `Vence presupuesto: ${q.title}`,
          subtitle: q.providerName || q.category,
          sourceTab: 'budgets',
          kindLabel: 'Presupuesto',
          toneClass: 'text-violet-700 dark:text-violet-400',
          dotColor: 'bg-violet-500',
        });
      }
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [homeMaintPlans, repairs, assets, homeMaintExpenses]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, MaintCalendarEvent[]>();
    for (const ev of calendarEvents) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [calendarEvents]);

  const monthMatrix = useMemo(
    () => getMonthDaysMatrix(currentYear, currentMonthIdx),
    [currentYear, currentMonthIdx]
  );

  const weekDates = useMemo(() => getWeekDatesISO(selectedDate), [selectedDate]);

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  const reminderQueue = useMemo(() => {
    return calendarEvents
      .map((ev) => ({
        ...ev,
        daysUntil: diffDaysISO(ev.date, today),
      }))
      .filter((ev) => ev.daysUntil <= 14)
      .slice(0, 12);
  }, [calendarEvents, today]);

  const stepNavigation = (direction: -1 | 1) => {
    if (viewMode === 'day') {
      setSelectedDate(addDaysISO(selectedDate, direction));
    } else if (viewMode === 'week') {
      setSelectedDate(addDaysISO(selectedDate, direction * 7));
    } else {
      const dt = new Date(currentYear, currentMonthIdx + direction, 1);
      setSelectedDate(
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`
      );
    }
  };

  const handleSendFamilyReminder = async (ev: MaintCalendarEvent) => {
    await createFamilyDoc(
      'notifications',
      {
        title: `Recordatorio hogar: ${ev.title}`.slice(0, 140),
        message: `${ev.kindLabel} programado para ${ev.date} · ${ev.subtitle}`.slice(0, 380),
        module: 'Mantenimiento',
        severity: ev.date < today ? 'urgent' : 'warning',
        targetUid: 'all',
        dueDate: ev.date,
        readBy: [],
      },
      'ntf'
    );
    onNotify(`Recordatorio enviado a toda la familia por "${ev.title}".`);
  };

  const handleAddToGlobalCalendar = async (ev: MaintCalendarEvent) => {
    if (!canSyncCalendar) return;
    await createFamilyDoc(
      'events',
      {
        title: `${ev.kindLabel}: ${ev.title}`.slice(0, 140),
        category: 'errand',
        date: ev.date,
        time: '10:00',
        assigneeName: currentMember?.displayName || 'Familia',
        reminderLabel: '3 días antes',
        notes: ev.subtitle.slice(0, 400),
      },
      'evt'
    );
    onNotify(`"${ev.title}" agendado en el Calendario Familiar (${ev.date}).`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Calendario Técnico y Recordatorios
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Agenda unificada de mantenimientos preventivos, reparaciones, vencimientos de garantías y presupuestos.
          </p>
        </div>

        {/* View Mode & Nav */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                ['day', 'Día'],
                ['week', 'Semana'],
                ['month', 'Mes'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  viewMode === id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepNavigation(-1)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => stepNavigation(1)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Main Calendar Area */}
        <div className="xl:col-span-8 ui-surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 tabular-nums">
              <CalendarDays className="w-4 h-4 accent-text" />
              {viewMode === 'month'
                ? `${MONTH_NAMES_ES[currentMonthIdx]} ${currentYear}`
                : viewMode === 'week'
                  ? `Semana del ${weekDates[0]} al ${weekDates[6]}`
                  : `Agenda del día ${selectedDate}`}
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              Seleccionado: {selectedDate}
            </span>
          </div>

          {viewMode === 'month' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 py-1">
                {WEEKDAYS_SHORT.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="space-y-1">
                {monthMatrix.map((week, wi) => (
                  <div key={wi} className="grid grid-cols-7 gap-1">
                    {week.map((dayIso, di) => {
                      if (!dayIso) {
                        return (
                          <div
                            key={`empty_${wi}_${di}`}
                            className="h-20 rounded-xl bg-slate-50/50 dark:bg-slate-950/30"
                          />
                        );
                      }
                      const dayNum = Number(dayIso.slice(8, 10));
                      const dayEvents = eventsByDate.get(dayIso) || [];
                      const isToday = dayIso === today;
                      const isSelected = dayIso === selectedDate;
                      return (
                        <button
                          key={dayIso}
                          type="button"
                          onClick={() => setSelectedDate(dayIso)}
                          className={`h-20 rounded-xl border p-1.5 text-left flex flex-col justify-between transition-colors overflow-hidden ${
                            isSelected
                              ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30'
                              : isToday
                                ? 'border-sky-400 bg-sky-50/40 dark:bg-sky-950/20'
                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              isToday ? 'accent-text' : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {dayNum}
                          </span>
                          <div className="space-y-0.5 w-full">
                            {dayEvents.slice(0, 2).map((ev) => (
                              <div
                                key={ev.id}
                                className="flex items-center gap-1 text-[10px] text-slate-700 dark:text-slate-300 truncate"
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ev.dotColor}`} />
                                <span className="truncate">{ev.title}</span>
                              </div>
                            ))}
                            {dayEvents.length > 2 && (
                              <span className="block text-[10px] font-semibold accent-text tabular-nums">
                                +{dayEvents.length - 2} más
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDates.map((dayIso, idx) => {
                const dayEvents = eventsByDate.get(dayIso) || [];
                const isSelected = dayIso === selectedDate;
                return (
                  <button
                    key={dayIso}
                    type="button"
                    onClick={() => setSelectedDate(dayIso)}
                    className={`min-h-[140px] rounded-xl border p-2.5 text-left flex flex-col gap-2 ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/25'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500">{WEEKDAYS_SHORT[idx]}</span>
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                        {dayIso.slice(8, 10)}/{dayIso.slice(5, 7)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {dayEvents.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Sin eventos</span>
                      ) : (
                        dayEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="text-[11px] leading-tight border-l-2 border-teal-500 pl-1.5"
                          >
                            <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {ev.title}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{ev.kindLabel}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-2.5">
              {selectedDayEvents.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No hay mantenimientos ni vencimientos programados para el {selectedDate}.
                </div>
              ) : (
                selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className={`text-[11px] font-bold uppercase ${ev.toneClass}`}>
                        {ev.kindLabel}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ev.title}
                      </p>
                      <p className="text-xs text-slate-500">{ev.subtitle}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {editable && (
                        <button
                          type="button"
                          onClick={() => handleSendFamilyReminder(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          <Bell className="w-3.5 h-3.5 text-amber-500" /> Recordar
                        </button>
                      )}
                      {canSyncCalendar && (
                        <button
                          type="button"
                          onClick={() => handleAddToGlobalCalendar(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 accent-text" /> Agendar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Selected Day + Upcoming Reminders */}
        <div className="xl:col-span-4 space-y-4">
          {viewMode !== 'day' && (
            <div className="ui-surface-card rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                Eventos del {selectedDate} ({selectedDayEvents.length})
              </h3>
              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-slate-500">Sin eventos para esta fecha.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedDayEvents.map((ev) => (
                    <div key={ev.id} className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-bold ${ev.toneClass}`}>
                          {ev.kindLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigateTab(ev.sourceTab)}
                          className="text-[11px] font-semibold accent-text hover:underline"
                        >
                          Ir al apartado
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-slate-500">{ev.subtitle}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {editable && (
                          <button
                            type="button"
                            onClick={() => handleSendFamilyReminder(ev)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            <Bell className="w-3 h-3 text-amber-500" /> Recordatorio
                          </button>
                        )}
                        {canSyncCalendar && (
                          <button
                            type="button"
                            onClick={() => handleAddToGlobalCalendar(ev)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            <CalendarPlus className="w-3 h-3 accent-text" /> Calendario Global
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="ui-surface-card rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Cola de recordatorios (≤14 días y vencidos)
            </h3>
            {reminderQueue.length === 0 ? (
              <p className="text-xs text-slate-500">
                No hay recordatorios próximos ni vencidos en los siguientes 14 días.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {reminderQueue.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {ev.title}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {ev.date} ·{' '}
                        <span
                          className={
                            ev.daysUntil < 0
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          {ev.daysUntil < 0
                            ? `Atrasado ${Math.abs(ev.daysUntil)}d`
                            : ev.daysUntil === 0
                              ? 'Hoy'
                              : `En ${ev.daysUntil}d`}
                        </span>
                      </p>
                    </div>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => handleSendFamilyReminder(ev)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                        title="Enviar recordatorio a la familia"
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
