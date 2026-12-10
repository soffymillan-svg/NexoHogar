import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  HeartPulse,
  Lock,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  PET_DEFAULT_AVATAR,
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type CycleLog,
  type HealthRecord,
  type PetLog,
  type PetProfile,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

const HEALTH_TYPE_LABELS: Record<HealthRecord['recordType'], string> = {
  appointment: 'Turno médico',
  vaccine: 'Vacuna',
  study: 'Estudio clínico',
  medication: 'Medicamento',
  consultation: 'Consulta',
};

const PET_LOG_LABELS: Record<PetLog['logType'], string> = {
  vaccine: 'Vacuna',
  deworming: 'Desparasitación',
  medication: 'Medicación',
  vet: 'Veterinaria',
  bath: 'Baño / Peluquería',
  expense: 'Gasto / Alimento',
};

function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function diffDaysISO(laterIso: string, earlierIso: string): number {
  const a = new Date(laterIso + 'T00:00:00').getTime();
  const b = new Date(earlierIso + 'T00:00:00').getTime();
  return Math.round((a - b) / 86400_000);
}

function computePetAge(birthDate?: string): string | null {
  if (!birthDate) return null;
  const days = diffDaysISO(todayISO(), birthDate);
  if (!Number.isFinite(days) || days < 0) return null;
  if (days < 30) return `${days} días`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years}a ${remMonths}m` : `${years} ${years === 1 ? 'año' : 'años'}`;
}

export const HealthModule: React.FC = () => {
  const { authUser, members, currentMember, isAdmin, canWrite } = useApp();
  const { healthRecords, contacts, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const editable = canWrite('health');

  const [editingHealthId, setEditingHealthId] = useState<string | null>(null);
  const [memberName, setMemberName] = useState(currentMember?.displayName || 'Integrante');
  const [recordType, setRecordType] = useState<HealthRecord['recordType']>('appointment');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO());
  const [doctor, setDoctor] = useState('');
  const [clinic, setClinic] = useState('');
  const [dosageOrDetail, setDosageOrDetail] = useState('');
  const [privacyLevel, setPrivacyLevel] = useState<'family' | 'private_owner'>('family');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [filterMember, setFilterMember] = useState('all');
  const [filterType, setFilterType] = useState<'all' | HealthRecord['recordType']>('all');
  const [searchHealth, setSearchHealth] = useState('');
  const [healthFeedback, setHealthFeedback] = useState<string | null>(null);

  const emergencyContacts = contacts.filter((c) => c.isEmergency);
  const filtered = useMemo(() => {
    const q = searchHealth.trim().toLowerCase();
    return healthRecords
      .filter((r) => filterMember === 'all' || r.memberName === filterMember)
      .filter((r) => filterType === 'all' || r.recordType === filterType)
      .filter(
        (r) =>
          !q ||
          `${r.title} ${r.memberName} ${r.doctor || ''} ${r.clinic || ''} ${r.dosageOrDetail || ''} ${r.notes || ''}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [healthRecords, filterMember, filterType, searchHealth]);

  const resetHealthForm = () => {
    setEditingHealthId(null);
    setTitle('');
    setDoctor('');
    setClinic('');
    setDosageOrDetail('');
    setNotes('');
    setPrivacyLevel('family');
    setAttachmentId(undefined);
  };

  const startEditHealth = (rec: HealthRecord) => {
    setEditingHealthId(rec.id);
    setMemberName(rec.memberName);
    setRecordType(rec.recordType);
    setTitle(rec.title);
    setDate(rec.date);
    setDoctor(rec.doctor || '');
    setClinic(rec.clinic || '');
    setDosageOrDetail(rec.dosageOrDetail || '');
    setPrivacyLevel(rec.privacyLevel);
    setNotes(rec.notes || '');
    setAttachmentId(rec.attachmentId);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !authUser) return;
    if (editingHealthId) {
      await updateFamilyDoc('healthRecords', editingHealthId, {
        memberName: memberName.trim(),
        recordType,
        title: title.trim(),
        date,
        doctor: doctor.trim(),
        clinic: clinic.trim(),
        dosageOrDetail: dosageOrDetail.trim(),
        privacyLevel,
        notes: notes.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      resetHealthForm();
      return;
    }
    await createFamilyDoc(
      'healthRecords',
      {
        memberName: memberName.trim(),
        recordType,
        title: title.trim(),
        date,
        ...(doctor.trim() ? { doctor: doctor.trim() } : {}),
        ...(clinic.trim() ? { clinic: clinic.trim() } : {}),
        ...(dosageOrDetail.trim() ? { dosageOrDetail: dosageOrDetail.trim() } : {}),
        privacyLevel,
        ownerUid: authUser.uid,
        ...(attachmentId ? { attachmentId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      'hlt',
      privacyLevel === 'family' ? { title: `Salud (${memberName}): ${title.trim()}`, module: 'Salud' } : undefined
    );
    resetHealthForm();
  };

  const scheduleHealthInCalendar = async (rec: HealthRecord) => {
    await createFamilyDoc(
      'events',
      {
        title: `Salud: ${rec.title} (${rec.memberName})`.slice(0, 100),
        category: 'medical',
        date: rec.date >= todayISO() ? rec.date : todayISO(),
        time: '09:00',
        ...(rec.clinic ? { location: rec.clinic } : {}),
        assigneeName: rec.memberName,
        reminderLabel: '1 día antes',
        ...(rec.doctor ? { notes: `Dr/a. ${rec.doctor}${rec.dosageOrDetail ? ` · ${rec.dosageOrDetail}` : ''}` } : {}),
      },
      'evt'
    );
    setHealthFeedback(`"${rec.title}" agregado al Calendario familiar.`);
  };

  const exportHealthCsv = () => {
    if (filtered.length === 0) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ['Fecha', 'Integrante', 'Tipo', 'Título', 'Profesional', 'Clínica', 'Detalle/Dosis', 'Privacidad', 'Notas'].join(','),
      ...filtered.map((r) =>
        [
          r.date,
          esc(r.memberName),
          esc(HEALTH_TYPE_LABELS[r.recordType]),
          esc(r.title),
          esc(r.doctor || ''),
          esc(r.clinic || ''),
          esc(r.dosageOrDetail || ''),
          r.privacyLevel === 'private_owner' ? 'Privado' : 'Familia',
          esc(r.notes || ''),
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexohogar-salud-${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Salud Familiar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Turnos médicos, carnet de vacunas, estudios adjuntos (PDF/imágenes), medicación y registros privados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchHealth}
              onChange={(e) => setSearchHealth(e.target.value)}
              placeholder="Buscar médico, estudio..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={filterMember}
            onChange={(e) => setFilterMember(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="all">Todos los integrantes</option>
            {members.map((m) => (
              <option key={m.uid} value={m.displayName}>{m.displayName}</option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | HealthRecord['recordType'])}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="all">Todos los tipos</option>
            {Object.entries(HEALTH_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={exportHealthCsv}
            disabled={filtered.length === 0}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {healthFeedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <span>{healthFeedback}</span>
          <button type="button" onClick={() => setHealthFeedback(null)} className="p-0.5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {emergencyContacts.length > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 text-sm font-medium">
            <HeartPulse className="w-4 h-4" />
            Contactos médicos y de emergencia rápida:
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {emergencyContacts.slice(0, 4).map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                <Phone className="w-3 h-3 text-rose-600" /> {c.name}: <span className="font-mono">{c.phone}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingHealthId ? 'Editar ficha médica' : 'Registrar ficha médica'}
            </h2>
            {editingHealthId && (
              <button
                type="button"
                onClick={resetHealthForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {members.map((m) => (
                <option key={m.uid} value={m.displayName}>{m.displayName}</option>
              ))}
            </select>
            <select
              value={recordType}
              onChange={(e) => setRecordType(e.target.value as HealthRecord['recordType'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {Object.entries(HEALTH_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título (ej: Control pediátrico)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={doctor}
              onChange={(e) => setDoctor(e.target.value)}
              placeholder="Profesional / Médico"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={clinic}
              onChange={(e) => setClinic(e.target.value)}
              placeholder="Clínica / Hospital"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={dosageOrDetail}
              onChange={(e) => setDosageOrDetail(e.target.value)}
              placeholder="Dosis / Resultado / Detalle"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={privacyLevel}
              onChange={(e) => setPrivacyLevel(e.target.value as 'family' | 'private_owner')}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="family">Visible para familia</option>
              <option value="private_owner">Privado (solo mi cuenta)</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones"
              className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <AttachmentField
              attachmentId={attachmentId}
              onChange={setAttachmentId}
              label="Adjuntar orden / estudio / receta"
              compact
            />
            <button
              type="submit"
              className="w-full sm:w-auto justify-center min-h-[44px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center gap-1.5"
            >
              {editingHealthId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingHealthId ? 'Guardar cambios' : 'Guardar ficha'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay fichas médicas registradas.</p>
        ) : (
          filtered.map((rec) => (
            <div key={rec.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  {rec.privacyLevel === 'private_owner' && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                  {rec.title}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {rec.memberName} · {HEALTH_TYPE_LABELS[rec.recordType]} · <span className="font-mono">{rec.date}</span>
                  {rec.doctor ? ` · Dr/a. ${rec.doctor}` : ''}
                  {rec.clinic ? ` · ${rec.clinic}` : ''}
                </p>
                {rec.dosageOrDetail && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{rec.dosageOrDetail}</p>}
                {rec.notes && <p className="text-xs text-slate-400 mt-0.5">{rec.notes}</p>}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                <AttachmentPreviewButton
                  attachmentId={rec.attachmentId}
                  label="Estudio / Receta"
                  title={`Salud · ${rec.title}`}
                  compact
                />
                {canWrite('calendar') && (
                  <button
                    type="button"
                    onClick={() => scheduleHealthInCalendar(rec)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                    title="Agendar control en Calendario"
                  >
                    <CalendarPlus className="w-4 h-4" />
                  </button>
                )}
                {editable && (
                  <>
                    <button
                      type="button"
                      onClick={() => startEditHealth(rec)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar ficha médica"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {(rec.privacyLevel === 'private_owner'
                      ? rec.ownerUid === authUser?.uid
                      : isAdmin || rec.createdByUid === authUser?.uid) && (
                      <button
                        type="button"
                        onClick={() => deleteFamilyDoc('healthRecords', rec.id)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar ficha médica"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const CycleModule: React.FC = () => {
  const { cycleLogs, cycleSettings, createCycleLog, updateCycleLog, deleteCycleLog, saveCycleSettings } = useFamilyData();

  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState('');
  const [flowLevel, setFlowLevel] = useState<CycleLog['flowLevel']>('medium');
  const [crampsLevel, setCrampsLevel] = useState<CycleLog['crampsLevel']>('mild');
  const [mood, setMood] = useState('');
  const [sleepHours, setSleepHours] = useState('7.5');
  const [energyLevel, setEnergyLevel] = useState<CycleLog['energyLevel']>('medium');
  const [ovulationTest, setOvulationTest] = useState<CycleLog['ovulationTest']>('not_taken');
  const [symptoms, setSymptoms] = useState('');
  const [notes, setNotes] = useState('');

  const avgCycle = cycleSettings?.averageCycleDays ?? 28;
  const avgPeriod = cycleSettings?.averagePeriodDays ?? 5;
  const [cfgCycle, setCfgCycle] = useState(String(avgCycle));
  const [cfgPeriod, setCfgPeriod] = useState(String(avgPeriod));
  const nowDt = new Date();
  const [calYear, setCalYear] = useState(nowDt.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDt.getMonth());

  const sortedLogs = useMemo(
    () => [...cycleLogs].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [cycleLogs]
  );

  const cycleLengths = useMemo(() => {
    const asc = [...sortedLogs].reverse();
    const res: { fecha: string; dias: number }[] = [];
    for (let i = 1; i < asc.length; i++) {
      const diff = diffDaysISO(asc[i].startDate, asc[i - 1].startDate);
      if (diff >= 15 && diff <= 60) {
        res.push({ fecha: asc[i].startDate.slice(5), dias: diff });
      }
    }
    return res;
  }, [sortedLogs]);

  const effectiveAvgCycle = useMemo(() => {
    if (cycleLengths.length === 0) return avgCycle;
    const sum = cycleLengths.reduce((acc, r) => acc + r.dias, 0);
    return Math.round(sum / cycleLengths.length);
  }, [cycleLengths, avgCycle]);

  const predictions = useMemo(() => {
    if (sortedLogs.length === 0) return null;
    const lastStart = sortedLogs[0].startDate;
    const nextPeriod = addDaysISO(lastStart, effectiveAvgCycle);
    const ovulationDay = addDaysISO(nextPeriod, -14);
    const fertileStart = addDaysISO(ovulationDay, -4);
    const fertileEnd = addDaysISO(ovulationDay, 1);
    const currentDayOfCycle = Math.max(1, diffDaysISO(todayISO(), lastStart) + 1);
    return { lastStart, nextPeriod, ovulationDay, fertileStart, fertileEnd, currentDayOfCycle };
  }, [sortedLogs, effectiveAvgCycle]);

  const topSymptoms = useMemo(() => {
    const counts = new Map<string, number>();
    cycleLogs.forEach((log) => {
      if (!log.symptoms) return;
      log.symptoms
        .split(/[,;]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .forEach((sym) => counts.set(sym, (counts.get(sym) || 0) + 1));
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [cycleLogs]);

  const exportCycleCsv = () => {
    if (sortedLogs.length === 0) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ['Inicio', 'Fin', 'Flujo', 'Dolor', 'Energía', 'Sueño (h)', 'Ovulación', 'Ánimo', 'Síntomas', 'Notas'].join(','),
      ...sortedLogs.map((l) =>
        [
          l.startDate,
          l.endDate || '',
          l.flowLevel,
          l.crampsLevel,
          l.energyLevel,
          l.sleepHours ?? '',
          l.ovulationTest,
          esc(l.mood || ''),
          esc(l.symptoms || ''),
          esc(l.notes || ''),
        ].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexohogar-ciclo-privado-${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const resetCycleForm = () => {
    setEditingCycleId(null);
    setEndDate('');
    setMood('');
    setSleepHours('7.5');
    setSymptoms('');
    setNotes('');
  };

  const startEditCycle = (log: CycleLog) => {
    setEditingCycleId(log.id);
    setStartDate(log.startDate);
    setEndDate(log.endDate || '');
    setFlowLevel(log.flowLevel);
    setCrampsLevel(log.crampsLevel);
    setMood(log.mood || '');
    setSleepHours(log.sleepHours !== undefined ? String(log.sleepHours) : '');
    setEnergyLevel(log.energyLevel);
    setOvulationTest(log.ovulationTest);
    setSymptoms(log.symptoms || '');
    setNotes(log.notes || '');
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasSleep = sleepHours.trim() !== '';
    const parsedSleep = Number(sleepHours);
    const validSleep = hasSleep && Number.isFinite(parsedSleep) && parsedSleep >= 0 && parsedSleep <= 24;

    if (editingCycleId) {
      await updateCycleLog(editingCycleId, {
        startDate,
        endDate: endDate || '',
        flowLevel,
        crampsLevel,
        mood: mood.trim(),
        sleepHours: validSleep ? parsedSleep : deleteField(),
        energyLevel,
        ovulationTest,
        symptoms: symptoms.trim(),
        notes: notes.trim(),
      });
      resetCycleForm();
      return;
    }

    await createCycleLog({
      startDate,
      ...(endDate ? { endDate } : {}),
      flowLevel,
      crampsLevel,
      ...(mood.trim() ? { mood: mood.trim() } : {}),
      ...(validSleep ? { sleepHours: parsedSleep } : {}),
      energyLevel,
      ovulationTest,
      ...(symptoms.trim() ? { symptoms: symptoms.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    resetCycleForm();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1">
            <Lock className="w-3.5 h-3.5" />
            ESPACIO ESTRICTAMENTE PRIVADO — SOLO VISIBLE PARA TU CUENTA
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Seguimiento del Ciclo Menstrual</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tus registros se guardan aislados bajo tu usuario personal; ningún administrador ni integrante familiar puede verlos.
          </p>
        </div>
        <div className="w-full lg:w-auto flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2">
            <label className="text-slate-500">Ciclo (días)</label>
            <input
              type="number"
              min="18"
              max="45"
              value={cfgCycle}
              onChange={(e) => setCfgCycle(e.target.value)}
              className="w-16 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-center tabular-nums"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-500">Período</label>
            <input
              type="number"
              min="1"
              max="14"
              value={cfgPeriod}
              onChange={(e) => setCfgPeriod(e.target.value)}
              className="w-14 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-center tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              saveCycleSettings(
                Math.min(45, Math.max(18, Math.round(Number(cfgCycle) || 28))),
                Math.min(14, Math.max(1, Math.round(Number(cfgPeriod) || 5)))
              )
            }
            className="w-full sm:w-auto min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Guardar config
          </button>
          <button
            type="button"
            onClick={exportCycleCsv}
            disabled={sortedLogs.length === 0}
            className="w-full sm:w-auto min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>Aviso informativo:</strong> Las fechas estimadas de próximo período, ventana fértil y ovulación se calculan de forma orientativa según tu promedio histórico y no reemplazan diagnóstico médico profesional ni constituyen un método anticonceptivo.
        </p>
      </div>

      {predictions && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Día actual del ciclo</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              Día {predictions.currentDayOfCycle}
            </p>
            <p className="text-xs text-slate-400 mt-1">Promedio real: {effectiveAvgCycle} días</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Próximo período estimado</p>
            <p className="text-xl font-bold font-mono tabular-nums text-rose-600 mt-1">{predictions.nextPeriod}</p>
            <p className="text-xs text-slate-400 mt-1">Duración est.: {avgPeriod} días</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Ovulación estimada</p>
            <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">{predictions.ovulationDay}</p>
            <p className="text-xs text-slate-400 mt-1">Calculada a -14 días</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Ventana fértil estimada</p>
            <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {predictions.fertileStart} al {predictions.fertileEnd}
            </p>
            <p className="text-xs text-slate-400 mt-1">Estimación orientativa</p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSaveLog}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {editingCycleId ? 'Editar registro privado' : 'Registrar período, síntomas o bienestar'}
          </h2>
          {editingCycleId && (
            <button
              type="button"
              onClick={resetCycleForm}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancelar edición
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Inicio</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Fin (opcional)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Flujo</label>
            <select
              value={flowLevel}
              onChange={(e) => setFlowLevel(e.target.value as CycleLog['flowLevel'])}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="spotting">Manchado</option>
              <option value="light">Ligero</option>
              <option value="medium">Moderado</option>
              <option value="heavy">Abundante</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Cólicos / Dolor</label>
            <select
              value={crampsLevel}
              onChange={(e) => setCrampsLevel(e.target.value as CycleLog['crampsLevel'])}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="none">Ninguno</option>
              <option value="mild">Leve</option>
              <option value="moderate">Moderado</option>
              <option value="severe">Intenso</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Energía</label>
            <select
              value={energyLevel}
              onChange={(e) => setEnergyLevel(e.target.value as CycleLog['energyLevel'])}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="low">Baja</option>
              <option value="medium">Media</option>
              <option value="high">Alta</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Test ovulación</label>
            <select
              value={ovulationTest}
              onChange={(e) => setOvulationTest(e.target.value as CycleLog['ovulationTest'])}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="not_taken">No realizado</option>
              <option value="negative">Negativo</option>
              <option value="positive">Positivo</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Horas de sueño</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="24"
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Estado de ánimo</label>
            <input
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder="Ej: Tranquila, sensible..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder="Síntomas (dolor de cabeza, hinchazón...)"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas privadas"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
          >
            {editingCycleId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editingCycleId ? 'Guardar cambios' : 'Guardar registro privado'}
          </button>
        </div>
      </form>

      {/* Calendario visual de fases del ciclo */}
      {(() => {
        const calMonthStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
        const calDaysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
        const calOffset = (new Date(calYear, calMonth, 1).getDay() + 6) % 7;
        const calLabel = new Date(calYear, calMonth, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
        const predictedEnd = predictions ? addDaysISO(predictions.nextPeriod, avgPeriod - 1) : null;
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 capitalize">
                <CalendarIcon className="w-4 h-4 text-rose-500" />
                Calendario privado · {calLabel}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonth(11);
                    } else setCalMonth((m) => m - 1);
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonth(0);
                    } else setCalMonth((m) => m + 1);
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: calOffset }).map((_, i) => (
                <div key={`ce-${i}`} className="min-h-[38px] rounded-lg bg-slate-50/40 dark:bg-slate-950/30" />
              ))}
              {Array.from({ length: calDaysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const iso = `${calMonthStr}-${String(dayNum).padStart(2, '0')}`;
                const isLoggedPeriod = cycleLogs.some((l) => {
                  const end = l.endDate || addDaysISO(l.startDate, avgPeriod - 1);
                  return iso >= l.startDate && iso <= end;
                });
                const isPredPeriod = Boolean(predictions && predictedEnd && iso >= predictions.nextPeriod && iso <= predictedEnd);
                const isFertile = Boolean(predictions && iso >= predictions.fertileStart && iso <= predictions.fertileEnd);
                const isOvulation = Boolean(predictions && iso === predictions.ovulationDay);
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setStartDate(iso)}
                    className={`min-h-[38px] rounded-lg border text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors ${
                      isLoggedPeriod
                        ? 'bg-rose-500/20 border-rose-400 text-rose-700 dark:text-rose-300 font-bold'
                        : isPredPeriod
                        ? 'border-dashed border-rose-400 bg-rose-50/50 dark:bg-rose-950/20 text-rose-600'
                        : isOvulation
                        ? 'bg-emerald-500/25 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-bold'
                        : isFertile
                        ? 'bg-emerald-500/10 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Clic para usar esta fecha en el formulario"
                  >
                    {dayNum}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-500/30 border border-rose-400" /> Período registrado</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded border border-dashed border-rose-400" /> Próximo estimado</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-400" /> Ventana fértil / Ovulación</span>
            </div>
          </div>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-slate-400" />
            Duración histórica de ciclos (días)
          </h3>
          {cycleLengths.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Registra al menos 2 fechas de inicio para visualizar la duración entre ciclos.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cycleLengths}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                  <YAxis domain={[15, 45]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="dias" name="Días del ciclo" fill="#e11d48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {topSymptoms.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Síntomas más frecuentes:</p>
              <p className="text-xs text-slate-500">
                {topSymptoms.map(([sym, cnt]) => `${sym} (${cnt}×)`).join(' · ')}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-slate-400" />
            Historial personal ({sortedLogs.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
            {sortedLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold font-mono text-slate-900 dark:text-white">
                    {log.startDate} {log.endDate ? `→ ${log.endDate}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Flujo: {log.flowLevel} · Dolor: {log.crampsLevel} · Energía: {log.energyLevel}
                    {log.sleepHours !== undefined ? ` · Sueño: ${log.sleepHours}h` : ''}
                  </p>
                  {(log.mood || log.symptoms || log.notes) && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {[log.mood, log.symptoms, log.notes].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditCycle(log)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    title="Editar registro"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCycleLog(log.id)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                    title="Eliminar registro"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {sortedLogs.length === 0 && (
              <p className="text-xs text-slate-500 py-8 text-center">Sin registros todavía.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PetsModule: React.FC = () => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { pets, petLogs, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('pets');
  const canSyncFinances = canWrite('finances');
  const today = todayISO();

  const [editingPetId, setEditingPetId] = useState<string | null>(null);
  const [petName, setPetName] = useState('');
  const [species, setSpecies] = useState('Perro');
  const [breed, setBreed] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [vetName, setVetName] = useState('');
  const [feedingPlan, setFeedingPlan] = useState('');
  const [petNotes, setPetNotes] = useState('');
  const [petAttachmentId, setPetAttachmentId] = useState<string | undefined>(undefined);

  const [editingPetLogId, setEditingPetLogId] = useState<string | null>(null);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [logType, setLogType] = useState<PetLog['logType']>('vaccine');
  const [logTitle, setLogTitle] = useState('');
  const [logDate, setLogDate] = useState(today);
  const [nextDueDate, setNextDueDate] = useState('');
  const [cost, setCost] = useState('0');
  const [logNotes, setLogNotes] = useState('');
  const [logAttachmentId, setLogAttachmentId] = useState<string | undefined>(undefined);
  const [syncPetCostFinances, setSyncPetCostFinances] = useState(true);
  const [petMsg, setPetMsg] = useState<string | null>(null);
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});

  const upcomingPetAlerts = useMemo(() => {
    const horizon = addDaysISO(today, 21);
    return petLogs
      .filter((l) => Boolean(l.nextDueDate && l.nextDueDate <= horizon))
      .map((l) => ({
        log: l,
        pet: pets.find((p) => p.id === l.petId),
        overdue: Boolean(l.nextDueDate && l.nextDueDate < today),
      }))
      .sort((a, b) => (a.log.nextDueDate || '').localeCompare(b.log.nextDueDate || ''));
  }, [petLogs, pets, today]);

  const resetPetForm = () => {
    setEditingPetId(null);
    setPetName('');
    setSpecies('Perro');
    setBreed('');
    setBirthDate('');
    setWeightKg('');
    setVetName('');
    setFeedingPlan('');
    setPetNotes('');
    setPetAttachmentId(undefined);
  };

  const startEditPet = (p: PetProfile) => {
    setEditingPetId(p.id);
    setPetName(p.name);
    setSpecies(p.species);
    setBreed(p.breed || '');
    setBirthDate(p.birthDate || '');
    setWeightKg(typeof p.weightKg === 'number' ? String(p.weightKg) : '');
    setVetName(p.vetName || '');
    setFeedingPlan(p.feedingPlan);
    setPetNotes(p.notes || '');
    setPetAttachmentId(p.attachmentId);
  };

  const resetPetLogForm = () => {
    setEditingPetLogId(null);
    setLogTitle('');
    setNextDueDate('');
    setCost('0');
    setLogNotes('');
    setLogAttachmentId(undefined);
  };

  const startEditPetLog = (l: PetLog) => {
    setEditingPetLogId(l.id);
    setSelectedPetId(l.petId);
    setLogType(l.logType);
    setLogTitle(l.title);
    setLogDate(l.date);
    setNextDueDate(l.nextDueDate || '');
    setCost(String(l.cost));
    setLogNotes(l.notes || '');
    setLogAttachmentId(l.attachmentId);
  };

  const handleAddPet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!petName.trim() || !feedingPlan.trim()) return;
    const wNum = weightKg.trim() ? Number(weightKg) : null;
    const validWeight = wNum !== null && Number.isFinite(wNum) && wNum > 0;

    if (editingPetId) {
      await updateFamilyDoc('pets', editingPetId, {
        name: petName.trim(),
        species: species.trim(),
        breed: breed.trim(),
        birthDate: birthDate || '',
        weightKg: validWeight ? wNum : deleteField(),
        vetName: vetName.trim(),
        feedingPlan: feedingPlan.trim(),
        notes: petNotes.trim(),
        attachmentId: petAttachmentId ? petAttachmentId : deleteField(),
      });
      resetPetForm();
      return;
    }
    await createFamilyDoc(
      'pets',
      {
        name: petName.trim(),
        species: species.trim(),
        ...(breed.trim() ? { breed: breed.trim() } : {}),
        ...(birthDate ? { birthDate } : {}),
        ...(validWeight ? { weightKg: wNum } : {}),
        ...(vetName.trim() ? { vetName: vetName.trim() } : {}),
        feedingPlan: feedingPlan.trim(),
        photoUrl: PET_DEFAULT_AVATAR,
        ...(petNotes.trim() ? { notes: petNotes.trim() } : {}),
        ...(petAttachmentId ? { attachmentId: petAttachmentId } : {}),
      },
      'pet',
      { title: `Mascota registrada: ${petName.trim()}`, module: 'Mascotas' }
    );
    resetPetForm();
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPetId = selectedPetId || pets[0]?.id;
    if (!targetPetId || !logTitle.trim()) return;
    const targetPet = pets.find((p) => p.id === targetPetId);
    const costNum = Math.max(0, Number(cost) || 0);

    if (editingPetLogId) {
      await updateFamilyDoc('petLogs', editingPetLogId, {
        logType,
        title: logTitle.trim(),
        date: logDate,
        nextDueDate: nextDueDate || '',
        cost: costNum,
        notes: logNotes.trim(),
        attachmentId: logAttachmentId ? logAttachmentId : deleteField(),
      });
      resetPetLogForm();
      return;
    }
    await createFamilyDoc(
      'petLogs',
      {
        petId: targetPetId,
        logType,
        title: logTitle.trim(),
        date: logDate,
        ...(nextDueDate ? { nextDueDate } : {}),
        cost: costNum,
        ...(logAttachmentId ? { attachmentId: logAttachmentId } : {}),
        ...(logNotes.trim() ? { notes: logNotes.trim() } : {}),
      },
      'plg',
      { title: `Mascota (${targetPet?.name || 'Mascota'}): ${logTitle.trim()}`, module: 'Mascotas', amount: costNum }
    );

    if (syncPetCostFinances && canSyncFinances && costNum > 0) {
      await createFamilyDoc('finances', {
        type: 'variable_expense',
        amount: costNum,
        date: logDate || today,
        time: nowTimeHHMM(),
        description: `Mascota (${targetPet?.name || ''}): ${PET_LOG_LABELS[logType]} — ${logTitle.trim()}`.slice(0, 180),
        category: 'Compras personales',
        subcategory: 'Mascotas',
        memberUid: currentMember?.uid || authUser?.uid || 'family',
        memberName: currentMember?.displayName || 'Integrante',
        paymentMethod: 'Débito',
        accountName: 'Cuenta familiar',
        isRecurring: false,
        ...(logAttachmentId ? { receiptAttachmentId: logAttachmentId } : {}),
      }, 'tx');
      setPetMsg(`Registrado "${logTitle.trim()}" y sumado ${formatMoney(costNum, currency)} a Finanzas.`);
    }

    if (nextDueDate) {
      await createFamilyDoc('notifications', {
        title: `Próximo turno mascota (${targetPet?.name || 'Mascota'})`,
        message: `${PET_LOG_LABELS[logType]}: ${logTitle.trim()} previsto para ${nextDueDate}.`,
        module: 'Mascotas',
        severity: 'info',
        targetUid: 'all',
        dueDate: nextDueDate,
        readBy: [],
      }, 'ntf');
    }

    resetPetLogForm();
  };

  const quickPrefillLog = (petId: string, type: PetLog['logType'], suggestedTitle: string) => {
    setEditingPetLogId(null);
    setSelectedPetId(petId);
    setLogType(type);
    setLogTitle(suggestedTitle);
    setLogDate(today);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Mascotas de la Familia</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Perfiles completos (peso, edad, veterinario, alimentación), carnet sanitario adjunto, alertas de vacunas y gastos en Finanzas.
        </p>
      </div>

      {petMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{petMsg}</span>
          <button type="button" onClick={() => setPetMsg(null)} className="p-0.5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {upcomingPetAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            Próximas vacunas, desparasitaciones o controles veterinarios ({upcomingPetAlerts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {upcomingPetAlerts.map(({ log, pet, overdue }) => (
              <div
                key={log.id}
                className={`rounded-xl border px-3 py-1.5 text-xs flex items-center gap-2 bg-white dark:bg-slate-900 ${
                  overdue ? 'border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300' : 'border-amber-200 dark:border-amber-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="font-semibold">{pet?.name || 'Mascota'}:</span>
                <span>{log.title}</span>
                <span className="font-mono text-[11px]">{overdue ? `Venció ${log.nextDueDate}` : log.nextDueDate}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {editable && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleAddPet}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingPetId ? 'Editar mascota' : 'Agregar mascota'}
              </h2>
              {editingPetId && (
                <button
                  type="button"
                  onClick={resetPetForm}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="Nombre"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                required
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                placeholder="Especie (Perro, Gato...)"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder="Raza (opcional)"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div>
                <label className="block text-[10px] text-slate-500">Nacimiento (opc.)</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <input
                type="number"
                min="0"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="Peso en kg (opc.)"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              <input
                type="text"
                value={vetName}
                onChange={(e) => setVetName(e.target.value)}
                placeholder="Veterinaria / Dr. de cabecera"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                required
                value={feedingPlan}
                onChange={(e) => setFeedingPlan(e.target.value)}
                placeholder="Alimentación (ej: 200g balanceado x 2)"
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                value={petNotes}
                onChange={(e) => setPetNotes(e.target.value)}
                placeholder="Alergias / microchip / notas"
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <AttachmentField
              attachmentId={petAttachmentId}
              onChange={setPetAttachmentId}
              label="Adjuntar carnet sanitario / foto / PDF"
              compact
            />
            <button
              type="submit"
              className="w-full sm:w-auto justify-center min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              {editingPetId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingPetId ? 'Guardar cambios' : 'Guardar mascota'}
            </button>
          </form>

          <form
            onSubmit={handleAddLog}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingPetLogId ? 'Editar registro veterinario' : 'Registrar vacuna, visita o gasto'}
              </h2>
              {editingPetLogId && (
                <button
                  type="button"
                  onClick={resetPetLogForm}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedPetId || pets[0]?.id || ''}
                onChange={(e) => setSelectedPetId(e.target.value)}
                disabled={Boolean(editingPetLogId)}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-60"
              >
                {pets.length === 0 ? <option value="">Primero crea una mascota</option> : pets.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={logType}
                onChange={(e) => setLogType(e.target.value as PetLog['logType'])}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(PET_LOG_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <input
                type="text"
                required
                value={logTitle}
                onChange={(e) => setLogTitle(e.target.value)}
                placeholder="Detalle (ej: Antirrábica anual)"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="number"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="Costo"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              <div>
                <label className="block text-[10px] text-slate-500">Fecha aplicada</label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Próximo vencimiento (alerta)</label>
                <input
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <input
                type="text"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="Notas (opcional)"
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <AttachmentField
              attachmentId={logAttachmentId}
              onChange={setLogAttachmentId}
              label="Adjuntar factura / receta veterinaria"
              compact
            />
            {!editingPetLogId && canSyncFinances && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={syncPetCostFinances}
                  onChange={(e) => setSyncPetCostFinances(e.target.checked)}
                />
                Registrar gasto automáticamente en Finanzas
              </label>
            )}
            <button
              type="submit"
              disabled={pets.length === 0}
              className="w-full sm:w-auto justify-center min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {editingPetLogId ? 'Guardar cambios' : 'Guardar registro veterinario'}
            </button>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {pets.map((p) => {
          const logs = petLogs.filter((l) => l.petId === p.id).sort((a, b) => b.date.localeCompare(a.date));
          const totalSpent = logs.reduce((acc, l) => acc + l.cost, 0);
          const ageLabel = computePetAge(p.birthDate);
          return (
            <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={p.photoUrl || PET_DEFAULT_AVATAR}
                    alt={p.name}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PawPrint className="w-4 h-4 text-slate-400" />
                      {p.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {p.species} {p.breed ? `· ${p.breed}` : ''} {ageLabel ? `· ${ageLabel}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <AttachmentPreviewButton
                    attachmentId={p.attachmentId}
                    label="Carnet"
                    title={`Mascota · ${p.name}`}
                    compact
                  />
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEditPet(p)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar mascota"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFamilyDoc('pets', p.id)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar mascota"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p><span className="font-medium">Alimentación:</span> {p.feedingPlan}</p>
                {(p.weightKg || p.vetName) && (
                  <p className="text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                    {p.weightKg ? <span className="inline-flex items-center gap-1"><Scale className="w-3 h-3" /> {p.weightKg} kg</span> : null}
                    {p.vetName ? <span className="inline-flex items-center gap-1"><Stethoscope className="w-3 h-3" /> {p.vetName}</span> : null}
                  </p>
                )}
                {p.notes && <p className="text-[11px] text-slate-400">{p.notes}</p>}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Gasto acumulado: <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">{formatMoney(totalSpent, currency)}</span>
                </span>
              </div>

              {editable && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => quickPrefillLog(p.id, 'vaccine', 'Vacuna anual')}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Vacuna
                    </button>
                    <button
                      type="button"
                      onClick={() => quickPrefillLog(p.id, 'deworming', 'Desparasitación')}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Desparasit.
                    </button>
                    <button
                      type="button"
                      onClick={() => quickPrefillLog(p.id, 'vet', 'Control veterinario')}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Vet
                    </button>
                    <button
                      type="button"
                      onClick={() => quickPrefillLog(p.id, 'bath', 'Baño y corte')}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Baño
                    </button>
                    <button
                      type="button"
                      onClick={() => quickPrefillLog(p.id, 'expense', 'Bolsa de alimento')}
                      className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Alimento
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={weightDrafts[p.id] ?? (typeof p.weightKg === 'number' ? String(p.weightKg) : '')}
                      onChange={(e) => setWeightDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder="Peso kg"
                      className="w-24 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const val = Number(weightDrafts[p.id]);
                        if (!Number.isFinite(val) || val <= 0) return;
                        await updateFamilyDoc('pets', p.id, { weightKg: val });
                        setPetMsg(`Peso de ${p.name} actualizado a ${val} kg.`);
                      }}
                      className="px-2.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Actualizar peso
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 max-h-44 overflow-y-auto">
                {logs.map((l) => (
                  <div key={l.id} className="text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="truncate block text-slate-700 dark:text-slate-300">
                        {PET_LOG_LABELS[l.logType]}: {l.title}
                      </span>
                      {l.nextDueDate && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400">Próx: {l.nextDueDate}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <AttachmentPreviewButton
                        attachmentId={l.attachmentId}
                        label="Ver"
                        title={`${p.name} · ${l.title}`}
                        compact
                      />
                      <span className="font-mono text-slate-400">{l.date}</span>
                      {editable && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditPetLog(l)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            title="Editar registro"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteFamilyDoc('petLogs', l.id)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            title="Eliminar registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {logs.length === 0 && <p className="text-xs text-slate-400">Sin registros aún.</p>}
              </div>
            </div>
          );
        })}
        {pets.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full py-8 text-center">No hay mascotas registradas aún.</p>
        )}
      </div>
    </div>
  );
};
