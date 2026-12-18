import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  History,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, todayISO, type HomeHistoryLog } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import {
  HISTORY_EVENT_META,
  buildUnifiedHousingHistory,
  type UnifiedHistoryRow,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  selectedAssetId: string;
  onChangeAssetFilter: (assetId: string) => void;
  onNotify: (msg: string) => void;
}

export const HomeHistoryTab: React.FC<Props> = ({
  editable,
  selectedAssetId,
  onChangeAssetFilter,
  onNotify,
}) => {
  const { activeFamily, currentMember } = useApp();
  const {
    assets,
    repairs,
    homeMaintPlans,
    homeHistoryLogs,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();

  const [eventTypeFilter, setEventTypeFilter] = useState<'all' | HomeHistoryLog['eventType']>(
    'all'
  );
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [eventType, setEventType] = useState<HomeHistoryLog['eventType']>('maintenance');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today);
  const [performedBy, setPerformedBy] = useState(currentMember?.displayName || 'Familia');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [cost, setCost] = useState('');
  const [assetId, setAssetId] = useState(selectedAssetId || '');
  const [location, setLocation] = useState('');
  const [photoAttachmentId, setPhotoAttachmentId] = useState<string | undefined>(undefined);
  const [invoiceAttachmentId, setInvoiceAttachmentId] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');

  const unifiedTimeline = useMemo(
    () =>
      buildUnifiedHousingHistory({
        homeHistoryLogs,
        repairs,
        homeMaintPlans,
        assets,
      }),
    [homeHistoryLogs, repairs, homeMaintPlans, assets]
  );

  const filteredTimeline = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedTimeline
      .filter((row) => (!selectedAssetId ? true : row.assetId === selectedAssetId))
      .filter((row) => (eventTypeFilter === 'all' ? true : row.eventType === eventTypeFilter))
      .filter((row) =>
        q
          ? `${row.title} ${row.description} ${row.performedBy} ${row.assetName || ''} ${row.location || ''} ${row.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      );
  }, [unifiedTimeline, selectedAssetId, eventTypeFilter, search]);

  const totals = useMemo(() => {
    const totalCost = filteredTimeline.reduce((s, r) => s + (r.cost || 0), 0);
    const totalBudget = filteredTimeline.reduce((s, r) => s + (r.budgetAmount || 0), 0);
    return { count: filteredTimeline.length, totalCost, totalBudget };
  }, [filteredTimeline]);

  const resetForm = (closePanel = false) => {
    setEditingId(null);
    setEventType('maintenance');
    setTitle('');
    setDescription('');
    setDate(today);
    setPerformedBy(currentMember?.displayName || 'Familia');
    setBudgetAmount('');
    setCost('');
    setAssetId(selectedAssetId || '');
    setLocation('');
    setPhotoAttachmentId(undefined);
    setInvoiceAttachmentId(undefined);
    setNotes('');
    if (closePanel) setShowForm(false);
  };

  const startEditManual = (row: UnifiedHistoryRow) => {
    if (row.source !== 'manual') return;
    setEditingId(row.rawId);
    setEventType(row.eventType);
    setTitle(row.title);
    setDescription(row.description);
    setDate(row.date);
    setPerformedBy(row.performedBy);
    setBudgetAmount(row.budgetAmount !== undefined ? String(row.budgetAmount) : '');
    setCost(String(row.cost || 0));
    setAssetId(row.assetId || '');
    setLocation(row.location || '');
    setPhotoAttachmentId(row.photoAttachmentId);
    setInvoiceAttachmentId(row.invoiceAttachmentId);
    setNotes(row.notes || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    const costNum = Math.max(0, Number(cost) || 0);
    const budgetNum = budgetAmount.trim() ? Math.max(0, Number(budgetAmount) || 0) : undefined;
    const chosenAsset = assets.find((a) => a.id === assetId);

    if (editingId) {
      await updateFamilyDoc('homeHistoryLogs', editingId, {
        eventType,
        title: title.trim().slice(0, 140),
        description: description.trim().slice(0, 600),
        date: date || today,
        performedBy: (performedBy.trim() || 'Familia').slice(0, 100),
        cost: costNum,
        budgetAmount: budgetNum !== undefined ? budgetNum : deleteField(),
        assetId: assetId ? assetId : deleteField(),
        assetName: chosenAsset?.name ? chosenAsset.name.slice(0, 120) : deleteField(),
        location: location.trim() ? location.trim().slice(0, 100) : deleteField(),
        photoAttachmentId: photoAttachmentId ? photoAttachmentId : deleteField(),
        invoiceAttachmentId: invoiceAttachmentId ? invoiceAttachmentId : deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 500) : deleteField(),
      });
      onNotify(`Registro de historial "${title.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'homeHistoryLogs',
        {
          eventType,
          title: title.trim().slice(0, 140),
          description: description.trim().slice(0, 600),
          date: date || today,
          performedBy: (performedBy.trim() || 'Familia').slice(0, 100),
          cost: costNum,
          ...(budgetNum !== undefined ? { budgetAmount: budgetNum } : {}),
          ...(assetId ? { assetId } : {}),
          ...(chosenAsset?.name ? { assetName: chosenAsset.name.slice(0, 120) } : {}),
          ...(location.trim() ? { location: location.trim().slice(0, 100) } : {}),
          ...(photoAttachmentId ? { photoAttachmentId } : {}),
          ...(invoiceAttachmentId ? { invoiceAttachmentId } : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
        },
        'hhl',
        { title: `Historial hogar: ${title.trim()}`, module: 'Mantenimiento', amount: costNum }
      );
      onNotify(`Evento "${title.trim()}" agregado al historial de la vivienda.`);
    }
    resetForm(true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Historial Técnico de la Vivienda
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Línea de tiempo completa con intervenciones, mejoras, instalaciones, facturas, fotos y costos de la casa o de cada equipo.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) resetForm(true);
              else {
                resetForm(false);
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showForm && !editingId ? 'Cerrar formulario' : 'Registrar evento manual'}
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Registros visibles
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totals.count}
          </p>
        </div>
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Inversión acumulada
          </p>
          <p className="mt-1 text-2xl font-bold accent-text tabular-nums">
            {formatMoney(totals.totalCost, currency)}
          </p>
        </div>
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Presupuestos ref.
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(totals.totalBudget, currency)}
          </p>
        </div>
      </div>

      {/* Create / Edit Manual History Form */}
      {editable && (showForm || Boolean(editingId)) && (
        <form onSubmit={handleSave} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId
                ? 'Editar registro del historial'
                : 'Agregar evento al historial de la vivienda'}
            </h3>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tipo de intervención</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as HomeHistoryLog['eventType'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(HISTORY_EVENT_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Título *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Impermeabilización completa de losa"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs text-slate-500 mb-1">
                Detalle del trabajo o inspección *
              </label>
              <input
                type="text"
                required
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Qué se realizó, materiales utilizados y resultado obtenido..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Realizado por</label>
              <input
                type="text"
                required
                maxLength={100}
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                placeholder="Técnico, empresa o familiar"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Bien asociado (opc.)</label>
              <select
                value={assetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAssetId(id);
                  const found = assets.find((a) => a.id === id);
                  if (found?.location && !location) setLocation(found.location);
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
              <label className="block text-xs text-slate-500 mb-1">Sector / Ubicación</label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Techo, cocina, tablero..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Presupuesto</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Costo final</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={photoAttachmentId}
                onChange={setPhotoAttachmentId}
                label="Foto del trabajo / resultado"
                compact
              />
            </div>
            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={invoiceAttachmentId}
                onChange={setInvoiceAttachmentId}
                label="Factura / Garantía del trabajo"
                compact
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs text-slate-500 mb-1">Notas adicionales</label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Garantía de obra, código de pintura utilizada..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="px-4 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[38px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
            >
              {editingId ? 'Guardar cambios' : 'Guardar en historial'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en el historial por equipo, tarea, técnico o detalle..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={selectedAssetId}
          onChange={(e) => onChangeAssetFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="">Toda la vivienda ({unifiedTimeline.length})</option>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={eventTypeFilter}
          onChange={(e) =>
            setEventTypeFilter(e.target.value as 'all' | HomeHistoryLog['eventType'])
          }
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todos los tipos</option>
          {Object.entries(HISTORY_EVENT_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      {/* Chronological Timeline */}
      {filteredTimeline.length === 0 ? (
        <div className="ui-surface-card rounded-2xl p-8 text-center text-sm text-slate-500">
          No hay registros históricos para el filtro seleccionado.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTimeline.map((row) => {
            const meta = HISTORY_EVENT_META[row.eventType];
            const sourceLabel =
              row.source === 'manual'
                ? 'Registro directo'
                : row.source === 'repair'
                  ? 'Sincronizado desde Reparaciones'
                  : row.source === 'plan'
                    ? 'Sincronizado desde Planificador'
                    : 'Alta en Inventario';

            return (
              <div key={row.id} className="ui-surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-slate-500 tabular-nums">{row.date}</span>
                      <span className={`font-bold ${meta.toneClass}`}>{meta.label}</span>
                      <span className="text-[11px] text-slate-400">· {sourceLabel}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 accent-text shrink-0" />
                      {row.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {row.description}
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end shrink-0">
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      {row.cost > 0 ? formatMoney(row.cost, currency) : 'Sin costo'}
                    </span>
                    {row.budgetAmount !== undefined && row.budgetAmount > 0 && (
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Presup.: {formatMoney(row.budgetAmount, currency)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" /> {row.performedBy}
                    </span>
                    {row.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {row.location}
                      </span>
                    )}
                    {row.photoAttachmentId && (
                      <AttachmentPreviewButton attachmentId={row.photoAttachmentId} label="Foto" />
                    )}
                    {row.invoiceAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={row.invoiceAttachmentId}
                        label="Factura / Doc"
                      />
                    )}
                  </div>

                  {editable && row.source === 'manual' && (
                    <div className="flex items-center gap-1.5">
                      {confirmDeleteId === row.rawId ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-rose-600 font-medium">¿Eliminar?</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('homeHistoryLogs', row.rawId);
                              setConfirmDeleteId(null);
                              onNotify(`Registro "${row.title}" eliminado del historial.`);
                            }}
                            className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditManual(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(row.rawId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Eliminar
                          </button>
                        </>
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
