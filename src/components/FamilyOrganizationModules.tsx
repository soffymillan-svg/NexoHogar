import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Backpack,
  CalendarClock,
  Car,
  Check,
  CheckSquare,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { formatFirestoreErrorForUI } from '../firebase';
import { type FamilyPacklist, type FamilyShift } from '../types';

const DAYS_OF_WEEK: FamilyShift['dayOfWeek'][] = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

const SHIFT_CATEGORY_LABELS: Record<FamilyShift['category'], string> = {
  school_run: 'Traslado escolar',
  activity: 'Actividad / Deporte',
  work_shift: 'Guardia / Turno laboral',
  medical: 'Turno médico',
  car_use: 'Uso del auto familiar',
  other: 'Otro traslado / turno',
};

const SHIFT_STATUS_LABELS: Record<FamilyShift['status'], string> = {
  scheduled: 'Programado',
  in_progress: 'En camino',
  done: 'Completado',
};

const SHIFT_PRESETS: Array<{
  label: string;
  title: string;
  category: FamilyShift['category'];
  timeSlot: string;
}> = [
  { label: 'Entrada colegio', title: 'Llevar al colegio', category: 'school_run', timeSlot: '07:45' },
  { label: 'Salida colegio', title: 'Retirar del colegio', category: 'school_run', timeSlot: '12:30' },
  { label: 'Entrenamiento', title: 'Llevar/buscar de deporte', category: 'activity', timeSlot: '18:00' },
  { label: 'Uso del auto', title: 'Reserva del auto familiar', category: 'car_use', timeSlot: '09:00' },
];

const PACKLIST_CATEGORY_LABELS: Record<FamilyPacklist['category'], string> = {
  school: 'Escuela / Jardín',
  sports: 'Deporte / Club',
  medical: 'Botiquín / Salud',
  baby: 'Pañalera / Bebé',
  weekend: 'Escapada fin de semana',
  trip: 'Viaje / Vacaciones',
  other: 'Otra salida',
};

const PACKLIST_PRESETS: Array<{
  label: string;
  title: string;
  category: FamilyPacklist['category'];
  items: string[];
}> = [
  {
    label: 'Mochila Escolar',
    title: 'Mochila Escolar Diaria',
    category: 'school',
    items: ['Cuaderno de comunicaciones', 'Cartuchera completa', 'Botella de agua', 'Merienda / Vianda', 'Campera o buzo', 'Credencial escolar'],
  },
  {
    label: 'Bolso Deportivo',
    title: 'Bolso Club / Entrenamiento',
    category: 'sports',
    items: ['Camiseta y short', 'Medias y calzado deportivo', 'Toalla chica', 'Botella hidratante', 'Ropa de recambio', 'Credencial del club'],
  },
  {
    label: 'Botiquín Salida',
    title: 'Botiquín Portátil Familiar',
    category: 'medical',
    items: ['Alcohol en gel', 'Gasas y curitas', 'Termómetro', 'Analgésico habitual', 'Antialérgico', 'Protector solar / Repelente'],
  },
  {
    label: 'Pañalera',
    title: 'Pañalera Lista para Salir',
    category: 'baby',
    items: ['4 pañales', 'Toallitas húmedas', 'Crema protectora', 'Muda completa de ropa', 'Mamadera / Agua', 'Manta liviana'],
  },
  {
    label: 'Escapada Finde',
    title: 'Escapada de Fin de Semana',
    category: 'weekend',
    items: ['Documentos y tarjetas', 'Cargadores y powerbank', '2 mudas de ropa', 'Neceser higiene', 'Lentes y gorra', 'Llaves de repuesto'],
  },
];

function todayDaySpanish(): FamilyShift['dayOfWeek'] {
  const jsDay = new Date().getDay(); // 0=Dom..6=Sab
  const map: Record<number, FamilyShift['dayOfWeek']> = {
    0: 'Domingo',
    1: 'Lunes',
    2: 'Martes',
    3: 'Miércoles',
    4: 'Jueves',
    5: 'Viernes',
    6: 'Sábado',
  };
  return map[jsDay] || 'Lunes';
}

export const FamilyShiftsModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const { familyShifts, vehicles, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_shifts');
  const [selectedDay, setSelectedDay] = useState<'all' | FamilyShift['dayOfWeek']>('all');
  const [responsibleFilter, setResponsibleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FamilyShift['category']>('school_run');
  const [dayOfWeek, setDayOfWeek] = useState<FamilyShift['dayOfWeek']>(todayDaySpanish());
  const [timeSlot, setTimeSlot] = useState('08:00');
  const [responsibleName, setResponsibleName] = useState(currentMember?.displayName || '');
  const [passengerOrTarget, setPassengerOrTarget] = useState('');
  const [vehicleOrMethod, setVehicleOrMethod] = useState('');
  const [status, setStatus] = useState<FamilyShift['status']>('scheduled');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyShifts
      .filter((s) => {
        if (selectedDay !== 'all' && s.dayOfWeek !== selectedDay) return false;
        if (responsibleFilter !== 'all' && s.responsibleName !== responsibleFilter) return false;
        if (
          q &&
          !`${s.title} ${s.responsibleName} ${s.passengerOrTarget || ''} ${s.vehicleOrMethod || ''} ${s.notes || ''}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dDiff = DAYS_OF_WEEK.indexOf(a.dayOfWeek) - DAYS_OF_WEEK.indexOf(b.dayOfWeek);
        if (dDiff !== 0) return dDiff;
        return a.timeSlot.localeCompare(b.timeSlot);
      });
  }, [familyShifts, selectedDay, responsibleFilter, search]);

  const todayName = todayDaySpanish();
  const todayShiftsCount = useMemo(
    () => familyShifts.filter((s) => s.dayOfWeek === todayName).length,
    [familyShifts, todayName]
  );
  const inProgressCount = useMemo(
    () => familyShifts.filter((s) => s.status === 'in_progress').length,
    [familyShifts]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('school_run');
    setDayOfWeek(selectedDay === 'all' ? todayDaySpanish() : selectedDay);
    setTimeSlot('08:00');
    setResponsibleName(currentMember?.displayName || members[0]?.displayName || 'Familia');
    setPassengerOrTarget('');
    setVehicleOrMethod('');
    setStatus('scheduled');
    setNotes('');
    setErrorMsg(null);
  };

  const openEdit = (s: FamilyShift) => {
    setEditingId(s.id);
    setTitle(s.title);
    setCategory(s.category);
    setDayOfWeek(s.dayOfWeek);
    setTimeSlot(s.timeSlot);
    setResponsibleName(s.responsibleName);
    setPassengerOrTarget(s.passengerOrTarget || '');
    setVehicleOrMethod(s.vehicleOrMethod || '');
    setStatus(s.status);
    setNotes(s.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const cleanTitle = title.trim().slice(0, 120);
    const cleanTime = timeSlot.trim().slice(0, 20) || '08:00';
    const cleanResp = responsibleName.trim().slice(0, 80);
    const cleanTarget = passengerOrTarget.trim().slice(0, 80);
    const cleanVehicle = vehicleOrMethod.trim().slice(0, 80);
    const cleanNotes = notes.trim().slice(0, 300);

    if (!cleanTitle || !cleanResp) {
      setErrorMsg('Completá el título del turno y quién es el responsable.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateFamilyDoc('familyShifts', editingId, {
          title: cleanTitle,
          category,
          dayOfWeek,
          timeSlot: cleanTime,
          responsibleName: cleanResp,
          passengerOrTarget: cleanTarget ? cleanTarget : deleteField(),
          vehicleOrMethod: cleanVehicle ? cleanVehicle : deleteField(),
          status,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyShifts',
          {
            title: cleanTitle,
            category,
            dayOfWeek,
            timeSlot: cleanTime,
            responsibleName: cleanResp,
            ...(cleanTarget ? { passengerOrTarget: cleanTarget } : {}),
            ...(cleanVehicle ? { vehicleOrMethod: cleanVehicle } : {}),
            status,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'shf'
        );
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCycleStatus = async (s: FamilyShift) => {
    if (!editable) return;
    const next: FamilyShift['status'] =
      s.status === 'scheduled' ? 'in_progress' : s.status === 'in_progress' ? 'done' : 'scheduled';
    try {
      await updateFamilyDoc('familyShifts', s.id, { status: next });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleResetDone = async () => {
    if (!editable) return;
    const doneOnes = familyShifts.filter((s) => s.status !== 'scheduled');
    for (const s of doneOnes) {
      try {
        await updateFamilyDoc('familyShifts', s.id, { status: 'scheduled' });
      } catch (err) {
        setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
        break;
      }
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familyShifts', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            Turnos, Traslados y Logística Semanal
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Coordiná quién lleva, quién retira, guardias laborales y reservas del vehículo familiar.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {editable && familyShifts.some((s) => s.status !== 'scheduled') && (
            <button
              type="button"
              onClick={handleResetDone}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar semana
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingId) {
                  setShowForm(false);
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Nuevo turno / traslado
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Turnos de hoy ({todayName})</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {todayShiftsCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">En camino ahora</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-1">
            {inProgressCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Agenda semanal total</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {familyShifts.length}
          </p>
        </div>
      </div>

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar turno o traslado' : 'Nuevo turno o traslado'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingId && (
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setCategory(p.category);
                    setTimeSlot(p.timeSlot);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="w-3 h-3 text-sky-500" />
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Actividad / Traslado</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Ej: Llevar a Sofía a natación"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FamilyShift['category'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {Object.entries(SHIFT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Día de la semana</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value as FamilyShift['dayOfWeek'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Horario</label>
              <input
                type="time"
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Responsable</label>
              <select
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              >
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}
                  </option>
                ))}
                {!members.some((m) => m.displayName === responsibleName) && responsibleName && (
                  <option value={responsibleName}>{responsibleName}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                A quién lleva / Destino (opcional)
              </label>
              <input
                type="text"
                value={passengerOrTarget}
                onChange={(e) => setPassengerOrTarget(e.target.value)}
                maxLength={80}
                placeholder="Ej: Mateo · Club Norte"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Vehículo o medio (opcional)
              </label>
              <input
                type="text"
                list="shift-vehicles-list"
                value={vehicleOrMethod}
                onChange={(e) => setVehicleOrMethod(e.target.value)}
                maxLength={80}
                placeholder="Auto familiar, colectivo, a pie..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <datalist id="shift-vehicles-list">
                {vehicles.map((v) => (
                  <option key={v.id} value={`${v.make} ${v.model} (${v.plate})`} />
                ))}
                <option value="Caminando" />
                <option value="Transporte público" />
              </datalist>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Notas (opcional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                placeholder="Punto de encuentro, puerta de salida o recordatorio"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar turno'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDay('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
              selectedDay === 'all'
                ? 'accent-bg text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Toda la semana
          </button>
          {DAYS_OF_WEEK.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDay(d)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                selectedDay === d
                  ? 'accent-bg text-white'
                  : d === todayName
                  ? 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {d === todayName ? `${d} (Hoy)` : d}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por actividad, pasajero, vehículo..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <select
            value={responsibleFilter}
            onChange={(e) => setResponsibleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos los responsables</option>
            {members.map((m) => (
              <option key={m.uid} value={m.displayName}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Car className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No hay turnos o traslados cargados para este filtro
          </p>
          <p className="text-xs text-slate-500">
            Organizá traslados escolares, actividades y el uso del auto para que nadie se superponga.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    {s.dayOfWeek} · <span className="font-mono">{s.timeSlot}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-[11px] font-semibold">
                    {SHIFT_CATEGORY_LABELS[s.category]}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{s.title}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                    Responsable: {s.responsibleName}
                  </span>
                  {s.passengerOrTarget && <span>Para: {s.passengerOrTarget}</span>}
                  {s.vehicleOrMethod && (
                    <span className="inline-flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-slate-400" />
                      {s.vehicleOrMethod}
                    </span>
                  )}
                </div>
                {s.notes && <p className="text-xs text-slate-500">{s.notes}</p>}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => handleCycleStatus(s)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    s.status === 'done'
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      : s.status === 'in_progress'
                      ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {SHIFT_STATUS_LABELS[s.status]}
                </button>

                {editable && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === s.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const FamilyPacklistsModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const { familyPacklists, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_packlists');
  const [catFilter, setCatFilter] = useState<'all' | FamilyPacklist['category']>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newItemDrafts, setNewItemDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FamilyPacklist['category']>('school');
  const [ownerName, setOwnerName] = useState(currentMember?.displayName || '');
  const [itemsText, setItemsText] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyPacklists.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (q && !`${p.title} ${p.ownerName} ${p.items.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [familyPacklists, catFilter, search]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('school');
    setOwnerName(currentMember?.displayName || members[0]?.displayName || 'Familia');
    setItemsText('');
    setNotes('');
    setErrorMsg(null);
  };

  const applyPreset = (p: (typeof PACKLIST_PRESETS)[number]) => {
    setTitle(p.title);
    setCategory(p.category);
    setItemsText(p.items.join('\n'));
  };

  const openEdit = (p: FamilyPacklist) => {
    setEditingId(p.id);
    setTitle(p.title);
    setCategory(p.category);
    setOwnerName(p.ownerName);
    setItemsText(p.items.join('\n'));
    setNotes(p.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const cleanTitle = title.trim().slice(0, 100);
    const cleanOwner = ownerName.trim().slice(0, 80) || 'Familia';
    const parsedItems = Array.from(
      new Set(
        itemsText
          .split(/\r?\n|,/)
          .map((s) => s.trim().slice(0, 80))
          .filter(Boolean)
      )
    ).slice(0, 50);
    const cleanNotes = notes.trim().slice(0, 300);

    if (!cleanTitle) {
      setErrorMsg('Indicá un título para la mochila o kit de salida.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const existing = familyPacklists.find((x) => x.id === editingId);
        const keptChecked = (existing?.checkedItems || []).filter((c) => parsedItems.includes(c)).slice(0, 50);
        await updateFamilyDoc('familyPacklists', editingId, {
          title: cleanTitle,
          category,
          ownerName: cleanOwner,
          items: parsedItems,
          checkedItems: keptChecked,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyPacklists',
          {
            title: cleanTitle,
            category,
            ownerName: cleanOwner,
            items: parsedItems,
            checkedItems: [],
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'pck'
        );
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItem = async (pack: FamilyPacklist, item: string) => {
    if (!editable) return;
    const exists = pack.checkedItems.includes(item);
    const nextChecked = exists
      ? pack.checkedItems.filter((x) => x !== item)
      : Array.from(new Set([...pack.checkedItems, item])).slice(0, 50);
    try {
      await updateFamilyDoc('familyPacklists', pack.id, { checkedItems: nextChecked });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleResetChecklist = async (pack: FamilyPacklist) => {
    if (!editable) return;
    try {
      await updateFamilyDoc('familyPacklists', pack.id, { checkedItems: [] });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleAddInlineItem = async (pack: FamilyPacklist) => {
    if (!editable) return;
    const raw = (newItemDrafts[pack.id] || '').trim().slice(0, 80);
    if (!raw) return;
    if (pack.items.length >= 50) {
      setErrorMsg('Máximo 50 elementos por checklist.');
      return;
    }
    const nextItems = Array.from(new Set([...pack.items, raw])).slice(0, 50);
    try {
      await updateFamilyDoc('familyPacklists', pack.id, { items: nextItems });
      setNewItemDrafts((prev) => ({ ...prev, [pack.id]: '' }));
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleRemoveInlineItem = async (pack: FamilyPacklist, item: string) => {
    if (!editable) return;
    try {
      await updateFamilyDoc('familyPacklists', pack.id, {
        items: pack.items.filter((x) => x !== item),
        checkedItems: pack.checkedItems.filter((x) => x !== item),
      });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familyPacklists', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Backpack className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            Mochilas, Kits y Checklists de Salida
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Listas reutilizables para que no falte nada antes de salir al colegio, al club o de viaje.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Nueva mochila / kit
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar checklist de salida' : 'Crear mochila o kit reutilizable'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingId && (
            <div className="flex flex-wrap gap-1.5">
              {PACKLIST_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Nombre</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Ej: Mochila de Sofía"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FamilyPacklist['category'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {Object.entries(PACKLIST_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Dueño / Responsable</label>
              <select
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="Familia">Toda la familia</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Elementos (uno por línea o separados por coma)
              </label>
              <textarea
                rows={4}
                value={itemsText}
                onChange={(e) => setItemsText(e.target.value)}
                placeholder={'Botella de agua\nCuaderno\nMuda de ropa'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Notas (opcional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                placeholder="Revisar la noche anterior"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar checklist'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar mochila, responsable o elemento..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | FamilyPacklist['category'])}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas las categorías</option>
          {Object.entries(PACKLIST_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Backpack className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Todavía no hay checklists de mochilas o salidas
          </p>
          <p className="text-xs text-slate-500">
            Usá una plantilla rápida para armar la mochila escolar, bolso deportivo o botiquín.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((pack) => {
            const total = pack.items.length;
            const done = pack.items.filter((i) => pack.checkedItems.includes(i)).length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;

            return (
              <div
                key={pack.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{pack.title}</h3>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                          {PACKLIST_CATEGORY_LABELS[pack.category]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {pack.ownerName} · {done}/{total} listos ({pct}%)
                      </p>
                    </div>

                    {editable && (
                      <div className="flex items-center gap-1">
                        {done > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResetChecklist(pack)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            title="Desmarcar todo para próxima salida"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(pack)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === pack.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(pack.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pack.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${pct === 100 && total > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {pack.notes && <p className="text-xs text-slate-500">{pack.notes}</p>}

                  <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                    {pack.items.map((item) => {
                      const checked = pack.checkedItems.includes(item);
                      return (
                        <div
                          key={item}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => handleToggleItem(pack, item)}
                            className="flex items-center gap-2 text-left flex-1 min-w-0"
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span
                              className={`text-xs truncate ${
                                checked ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {item}
                            </span>
                          </button>
                          {editable && (
                            <button
                              type="button"
                              onClick={() => handleRemoveInlineItem(pack, item)}
                              className="p-1 rounded text-slate-300 hover:text-rose-500"
                              title="Quitar elemento"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {editable && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <input
                      type="text"
                      value={newItemDrafts[pack.id] || ''}
                      onChange={(e) => setNewItemDrafts((prev) => ({ ...prev, [pack.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddInlineItem(pack);
                        }
                      }}
                      placeholder="Agregar elemento rápido..."
                      className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddInlineItem(pack)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Añadir
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
