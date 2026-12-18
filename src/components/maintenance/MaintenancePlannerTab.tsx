import React, { useEffect, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  CalendarPlus,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, todayISO, type HomeAsset, type HomeMaintenancePlan } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import {
  FREQUENCY_LABELS,
  HOME_FREQUENCIES,
  HOME_INVENTORY_CATEGORIES,
  HOME_PREVENTIVE_PRESETS,
  PLAN_STATUS_META,
  PRIORITY_META,
  computeNextPlanDate,
  diffDaysISO,
  type MaintenancePreset,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  canSyncCalendar: boolean;
  prefillAsset?: HomeAsset | null;
  externalOpenCreate?: number;
  onClearPrefill: () => void;
  onNotify: (msg: string) => void;
}

export const MaintenancePlannerTab: React.FC<Props> = ({
  editable,
  canSyncCalendar,
  prefillAsset,
  externalOpenCreate = 0,
  onClearPrefill,
  onNotify,
}) => {
  const { activeFamily, currentMember, members } = useApp();
  const {
    assets,
    repairs,
    contacts,
    homeMaintPlans,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [freqFilter, setFreqFilter] = useState<'all' | HomeMaintenancePlan['frequency']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | HomeMaintenancePlan['status']>('all');

  // Form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Climatización');
  const [frequency, setFrequency] = useState<HomeMaintenancePlan['frequency']>('quarterly');
  const [customIntervalDays, setCustomIntervalDays] = useState('45');
  const [nextDate, setNextDate] = useState(computeNextPlanDate(today, 'quarterly'));
  const [priority, setPriority] = useState<HomeMaintenancePlan['priority']>('medium');
  const [status, setStatus] = useState<HomeMaintenancePlan['status']>('pending');
  const [assigneeName, setAssigneeName] = useState(currentMember?.displayName || 'Familia');
  const [assetId, setAssetId] = useState('');
  const [location, setLocation] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [providerName, setProviderName] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [syncCalendar, setSyncCalendar] = useState(true);

  const memberNames = useMemo(() => {
    const names = members.filter((m) => m.status === 'active').map((m) => m.displayName);
    if (!names.includes('Familia')) names.unshift('Familia');
    return names;
  }, [members]);

  useEffect(() => {
    if (prefillAsset) {
      setEditingId(null);
      setAssetId(prefillAsset.id);
      setCategory(prefillAsset.category || 'Otros');
      setLocation(prefillAsset.location || '');
      setTitle(`Revisión y mantenimiento: ${prefillAsset.name}`);
      setFrequency('quarterly');
      setNextDate(computeNextPlanDate(today, 'quarterly'));
      setShowForm(true);
      onClearPrefill();
    }
  }, [prefillAsset, today, onClearPrefill]);

  useEffect(() => {
    if (externalOpenCreate > 0 && editable) {
      resetForm(false);
      setShowForm(true);
    }
  }, [externalOpenCreate, editable]);

  const resetForm = (close = false) => {
    setEditingId(null);
    setTitle('');
    setCategory('Climatización');
    setFrequency('quarterly');
    setCustomIntervalDays('45');
    setNextDate(computeNextPlanDate(today, 'quarterly'));
    setPriority('medium');
    setStatus('pending');
    setAssigneeName(currentMember?.displayName || 'Familia');
    setAssetId('');
    setLocation('');
    setEstimatedCost('');
    setProviderName('');
    setNotes('');
    setAttachmentId(undefined);
    if (close) setShowForm(false);
  };

  const openEdit = (p: HomeMaintenancePlan) => {
    setEditingId(p.id);
    setTitle(p.title);
    setCategory(p.category);
    setFrequency(p.frequency);
    setCustomIntervalDays(String(p.customIntervalDays || 45));
    setNextDate(p.nextDate);
    setPriority(p.priority);
    setStatus(p.status);
    setAssigneeName(p.assigneeName);
    setAssetId(p.assetId || '');
    setLocation(p.location || '');
    setEstimatedCost(p.estimatedCost ? String(p.estimatedCost) : '');
    setProviderName(p.providerName || '');
    setNotes(p.notes || '');
    setAttachmentId(p.attachmentId);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const chosenAsset = assets.find((a) => a.id === assetId);
    const customDaysNum = Math.max(1, Number(customIntervalDays) || 30);
    const estCostNum = Math.max(0, Number(estimatedCost) || 0);

    if (editingId) {
      await updateFamilyDoc('homeMaintPlans', editingId, {
        title: title.trim().slice(0, 140),
        category: category.slice(0, 60),
        frequency,
        customIntervalDays: frequency === 'custom' ? customDaysNum : deleteField(),
        nextDate: nextDate || today,
        priority,
        status,
        assigneeName: (assigneeName.trim() || 'Familia').slice(0, 80),
        assetId: assetId || deleteField(),
        assetName: chosenAsset ? chosenAsset.name.slice(0, 120) : deleteField(),
        location: location.trim() ? location.trim().slice(0, 100) : deleteField(),
        estimatedCost: estCostNum,
        providerName: providerName.trim() ? providerName.trim().slice(0, 100) : deleteField(),
        attachmentId: attachmentId || deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 500) : deleteField(),
      });
      onNotify(`Plan "${title.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'homeMaintPlans',
        {
          title: title.trim().slice(0, 140),
          category: category.slice(0, 60),
          frequency,
          ...(frequency === 'custom' ? { customIntervalDays: customDaysNum } : {}),
          nextDate: nextDate || today,
          priority,
          status,
          assigneeName: (assigneeName.trim() || 'Familia').slice(0, 80),
          ...(assetId ? { assetId } : {}),
          ...(chosenAsset ? { assetName: chosenAsset.name.slice(0, 120) } : {}),
          ...(location.trim() ? { location: location.trim().slice(0, 100) } : {}),
          estimatedCost: estCostNum,
          ...(providerName.trim() ? { providerName: providerName.trim().slice(0, 100) } : {}),
          ...(attachmentId ? { attachmentId } : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
        },
        'hmp',
        { title: `Mantenimiento programado: ${title.trim()}`, module: 'Mantenimiento' }
      );

      if (syncCalendar && canSyncCalendar) {
        await createFamilyDoc(
          'events',
          {
            title: `Mant. Hogar: ${title.trim()}`.slice(0, 140),
            category: 'errand',
            date: nextDate || today,
            time: '10:00',
            location: (location.trim() || chosenAsset?.location || 'Vivienda').slice(0, 140),
            assigneeName: (assigneeName.trim() || 'Familia').slice(0, 80),
            reminderLabel: '3 días antes',
            ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
          },
          'evt'
        );
      }
      onNotify(`Mantenimiento "${title.trim()}" programado para el ${nextDate || today}.`);
    }
    resetForm(true);
  };

  const handleApplyPreset = async (preset: MaintenancePreset) => {
    const scheduled = computeNextPlanDate(today, preset.frequency);
    await createFamilyDoc(
      'homeMaintPlans',
      {
        title: preset.title.slice(0, 140),
        category: preset.category.slice(0, 60),
        frequency: preset.frequency,
        nextDate: scheduled,
        priority: preset.priority,
        status: 'pending',
        assigneeName: currentMember?.displayName || 'Familia',
        location: preset.location.slice(0, 100),
        notes: preset.notes.slice(0, 500),
      },
      'hmp',
      { title: `Plan preventivo: ${preset.title}`, module: 'Mantenimiento' }
    );
    onNotify(`Rutina "${preset.title}" agregada (${FREQUENCY_LABELS[preset.frequency]}, ${scheduled}).`);
  };

  const handleCompleteAndAdvance = async (p: HomeMaintenancePlan) => {
    const nextScheduled = computeNextPlanDate(today, p.frequency, p.customIntervalDays);
    await updateFamilyDoc('homeMaintPlans', p.id, {
      lastDoneDate: today,
      nextDate: nextScheduled,
      status: 'pending',
    });
    await createFamilyDoc(
      'homeHistoryLogs',
      {
        eventType: 'maintenance',
        title: p.title.slice(0, 140),
        description: `Ciclo ${FREQUENCY_LABELS[p.frequency].toLowerCase()} completado. Próximo control: ${nextScheduled}.`.slice(0, 600),
        date: today,
        performedBy: (p.providerName || p.assigneeName || 'Familia').slice(0, 100),
        cost: p.estimatedCost || 0,
        ...(p.assetId ? { assetId: p.assetId } : {}),
        ...(p.assetName ? { assetName: p.assetName } : {}),
        ...(p.location ? { location: p.location } : {}),
        ...(p.notes ? { notes: p.notes.slice(0, 500) } : {}),
      },
      'hhl'
    );
    onNotify(`"${p.title}" marcado como hecho y reprogramado para ${nextScheduled}.`);
  };

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return homeMaintPlans
      .filter((p) => (freqFilter === 'all' ? true : p.frequency === freqFilter))
      .filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter))
      .filter((p) =>
        q
          ? `${p.title} ${p.category} ${p.assetName || ''} ${p.location || ''} ${p.assigneeName} ${p.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  }, [homeMaintPlans, freqFilter, statusFilter, search]);

  // Preserve legacy preventive checks stored on repair records
  const legacyPreventiveRepairs = useMemo(
    () =>
      repairs
        .filter((r) => Boolean(r.nextMaintenanceDate))
        .sort((a, b) => (a.nextMaintenanceDate || '').localeCompare(b.nextMaintenanceDate || '')),
    [repairs]
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar mantenimiento, responsable o sector..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <select
            value={freqFilter}
            onChange={(e) => setFreqFilter(e.target.value as 'all' | HomeMaintenancePlan['frequency'])}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="all">Todas las frecuencias</option>
            {HOME_FREQUENCIES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | HomeMaintenancePlan['status'])}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="all">Todos los estados</option>
            {Object.entries(PLAN_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                resetForm(true);
              } else {
                resetForm(false);
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold whitespace-nowrap self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showForm && !editingId ? 'Cerrar formulario' : 'Nuevo mantenimiento'}
          </button>
        )}
      </div>

      {/* Form */}
      {editable && showForm && (
        <form onSubmit={handleSave} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar tarea de mantenimiento' : 'Programar mantenimiento preventivo'}
            </h3>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Título del mantenimiento *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Limpiar filtros de aire acondicionado"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {HOME_INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => {
                  const f = e.target.value as HomeMaintenancePlan['frequency'];
                  setFrequency(f);
                  if (!editingId) {
                    setNextDate(computeNextPlanDate(today, f, Number(customIntervalDays) || 45));
                  }
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {HOME_FREQUENCIES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {frequency === 'custom' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Cada cuántos días</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={customIntervalDays}
                  onChange={(e) => setCustomIntervalDays(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha programada</label>
              <input
                type="date"
                required
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable</label>
              <input
                type="text"
                list="maint-members-list"
                required
                maxLength={80}
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="maint-members-list">
                {memberNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Prioridad</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as HomeMaintenancePlan['priority'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(PRIORITY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HomeMaintenancePlan['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(PLAN_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Vincular equipo / bien</label>
              <select
                value={assetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAssetId(id);
                  const found = assets.find((a) => a.id === id);
                  if (found) {
                    if (!location) setLocation(found.location || '');
                    setCategory(found.category || category);
                  }
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">General vivienda</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Ubicación</label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Techo, Lavadero, Baño..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Profesional sugerido</label>
              <input
                type="text"
                list="planner-contacts-list"
                maxLength={100}
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="planner-contacts-list">
                {contacts.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Costo estimado ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Observaciones e instrucciones</label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Checklist o recomendación técnica"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={attachmentId}
                onChange={setAttachmentId}
                label="Guía / Instructivo / Comprobante"
                compact
              />
            </div>
          </div>

          {!editingId && canSyncCalendar && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={syncCalendar}
                onChange={(e) => setSyncCalendar(e.target.checked)}
                className="rounded border-slate-300"
              />
              Agendar también recordatorio en Calendario Familiar
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
            >
              {editingId ? 'Guardar cambios' : 'Guardar plan'}
            </button>
          </div>
        </form>
      )}

      {/* Quick Presets Section */}
      {editable && (
        <div className="ui-surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 accent-text" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Plantillas rápidas recomendadas para la vivienda
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {HOME_PREVENTIVE_PRESETS.map((preset) => (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {preset.title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {preset.category} · {FREQUENCY_LABELS[preset.frequency]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  + Activar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Plans List */}
      <div className="space-y-3">
        {filteredPlans.length === 0 ? (
          <div className="ui-surface-card rounded-2xl p-8 text-center text-xs text-slate-500">
            No hay tareas de mantenimiento programadas con los filtros seleccionados. Usa una plantilla o crea un plan personalizado.
          </div>
        ) : (
          filteredPlans.map((p) => {
            const daysLeft = diffDaysISO(p.nextDate, today);
            const isOverdue = p.status !== 'completed' && p.status !== 'paused' && daysLeft < 0;
            return (
              <div
                key={p.id}
                className="ui-surface-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{p.title}</h4>
                    <span className={`text-xs font-semibold ${PRIORITY_META[p.priority].toneClass}`}>
                      {PRIORITY_META[p.priority].label}
                    </span>
                    <span className={`text-xs font-semibold ${PLAN_STATUS_META[p.status].toneClass}`}>
                      · {PLAN_STATUS_META[p.status].label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {p.category} · {FREQUENCY_LABELS[p.frequency]}
                    {p.frequency === 'custom' && p.customIntervalDays
                      ? ` (c/${p.customIntervalDays}d)`
                      : ''}{' '}
                    · Responsable: {p.assigneeName}
                    {p.assetName ? ` · Bien: ${p.assetName}` : ''}
                    {p.location ? ` · ${p.location}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                    <span
                      className={
                        isOverdue
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : daysLeft <= 7
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      Próxima fecha: {p.nextDate}{' '}
                      {isOverdue
                        ? `(Atrasado ${Math.abs(daysLeft)}d)`
                        : daysLeft === 0
                          ? '(Hoy)'
                          : `(en ${daysLeft}d)`}
                    </span>
                    {p.lastDoneDate && (
                      <span className="text-slate-500">Última vez: {p.lastDoneDate}</span>
                    )}
                    {(p.estimatedCost || 0) > 0 && (
                      <span className="text-slate-600 dark:text-slate-300">
                        Est.: {formatMoney(p.estimatedCost || 0, currency)}
                      </span>
                    )}
                  </div>
                  {p.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{p.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {p.attachmentId && (
                    <AttachmentPreviewButton attachmentId={p.attachmentId} label="Adjunto" compact />
                  )}
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCompleteAndAdvance(p)}
                        className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Completar y reprogramar
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === p.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('homeMaintPlans', p.id);
                              setConfirmDeleteId(null);
                              onNotify(`Mantenimiento "${p.title}" eliminado.`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                          >
                            Confirmar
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
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Legacy preventive reminders stored on repairs (preserving existing data cleanly) */}
      {legacyPreventiveRepairs.length > 0 && (
        <div className="ui-surface-card rounded-2xl p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Controles preventivos vinculados a reparaciones anteriores ({legacyPreventiveRepairs.length})
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {legacyPreventiveRepairs.map((r) => {
              const days = diffDaysISO(r.nextMaintenanceDate!, today);
              return (
                <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {r.targetName} — {r.issue}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Próxima revisión: {r.nextMaintenanceDate} ({days < 0 ? `Vencido ${Math.abs(days)}d` : `en ${days}d`})
                    </p>
                  </div>
                  {editable && (
                    <div className="flex items-center gap-1.5">
                      {canSyncCalendar && (
                        <button
                          type="button"
                          onClick={async () => {
                            await createFamilyDoc(
                              'events',
                              {
                                title: `Revisión: ${r.targetName}`.slice(0, 140),
                                category: 'errand',
                                date: r.nextMaintenanceDate!,
                                time: '10:00',
                                assigneeName: currentMember?.displayName || 'Familia',
                                reminderLabel: '3 días antes',
                                notes: r.issue.slice(0, 400),
                              },
                              'evt'
                            );
                            onNotify(`Revisión de "${r.targetName}" agendada en Calendario.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          <CalendarPlus className="w-3 h-3" /> Agendar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const nxt = computeNextPlanDate(today, 'semiannual');
                          await updateFamilyDoc('repairs', r.id, { nextMaintenanceDate: nxt });
                          onNotify(`Revisión de "${r.targetName}" reprogramada para ${nxt}.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                      >
                        <RotateCcw className="w-3 h-3" /> +6 meses
                      </button>
                    </div>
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
