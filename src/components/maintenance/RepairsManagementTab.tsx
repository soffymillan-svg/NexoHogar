import React, { useEffect, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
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
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type HomeAsset,
  type RepairRecord,
} from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import {
  PRIORITY_META,
  REPAIR_STATUS_META,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  canSyncFinances: boolean;
  prefillAsset?: HomeAsset | null;
  externalOpenCreate?: number;
  onClearPrefill: () => void;
  onNotify: (msg: string) => void;
}

export const RepairsManagementTab: React.FC<Props> = ({
  editable,
  canSyncFinances,
  prefillAsset,
  externalOpenCreate = 0,
  onClearPrefill,
  onNotify,
}) => {
  const { activeFamily, authUser, currentMember, members } = useApp();
  const {
    assets,
    repairs,
    contacts,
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
  const [statusFilter, setStatusFilter] = useState<'all' | RepairRecord['status']>('all');

  // Form states
  const [targetId, setTargetId] = useState('');
  const [targetName, setTargetName] = useState('');
  const [location, setLocation] = useState('');
  const [issue, setIssue] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [assigneeName, setAssigneeName] = useState(currentMember?.displayName || 'Familia');
  const [providerId, setProviderId] = useState('');
  const [technician, setTechnician] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [cost, setCost] = useState('');
  const [date, setDate] = useState(today);
  const [nextMaintenanceDate, setNextMaintenanceDate] = useState('');
  const [status, setStatus] = useState<RepairRecord['status']>('pending');
  const [workDone, setWorkDone] = useState('');
  const [resultNotes, setResultNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [problemPhotoId, setProblemPhotoId] = useState<string | undefined>(undefined);
  const [receiptAttachmentId, setReceiptAttachmentId] = useState<string | undefined>(undefined);
  const [syncFinances, setSyncFinances] = useState(true);
  const [logToHistory, setLogToHistory] = useState(true);

  const memberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  useEffect(() => {
    if (prefillAsset) {
      setEditingId(null);
      setTargetId(prefillAsset.id);
      setTargetName(prefillAsset.name);
      setLocation(prefillAsset.location || '');
      setShowForm(true);
      onClearPrefill();
    }
  }, [prefillAsset, onClearPrefill]);

  useEffect(() => {
    if (externalOpenCreate > 0 && editable) {
      resetForm(false);
      setShowForm(true);
    }
  }, [externalOpenCreate, editable]);

  const resetForm = (close = false) => {
    setEditingId(null);
    setTargetId('');
    setTargetName('');
    setLocation('');
    setIssue('');
    setPriority('medium');
    setAssigneeName(currentMember?.displayName || 'Familia');
    setProviderId('');
    setTechnician('');
    setBudgetAmount('');
    setCost('');
    setDate(today);
    setNextMaintenanceDate('');
    setStatus('pending');
    setWorkDone('');
    setResultNotes('');
    setNotes('');
    setProblemPhotoId(undefined);
    setReceiptAttachmentId(undefined);
    if (close) setShowForm(false);
  };

  const openEdit = (r: RepairRecord) => {
    setEditingId(r.id);
    setTargetId(r.targetId || '');
    setTargetName(r.targetName);
    setLocation(r.location || '');
    setIssue(r.issue);
    setPriority(r.priority || 'medium');
    setAssigneeName(r.assigneeName || '');
    setProviderId(r.providerId || '');
    setTechnician(r.technician || '');
    setBudgetAmount(r.budgetAmount !== undefined ? String(r.budgetAmount) : '');
    setCost(r.cost ? String(r.cost) : '');
    setDate(r.date || today);
    setNextMaintenanceDate(r.nextMaintenanceDate || '');
    setStatus(r.status);
    setWorkDone(r.workDone || '');
    setResultNotes(r.resultNotes || '');
    setNotes(r.notes || '');
    setProblemPhotoId(r.problemPhotoId);
    setReceiptAttachmentId(r.receiptAttachmentId);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTarget =
      targetName.trim() || assets.find((a) => a.id === targetId)?.name || 'Hogar';
    if (!issue.trim()) return;

    const costNum = Math.max(0, Number(cost) || 0);
    const budgetNum = budgetAmount !== '' ? Math.max(0, Number(budgetAmount) || 0) : undefined;

    if (editingId) {
      const previous = repairs.find((r) => r.id === editingId);
      await updateFamilyDoc('repairs', editingId, {
        targetId: targetId || deleteField(),
        targetName: resolvedTarget.slice(0, 120),
        date: date || today,
        issue: issue.trim().slice(0, 300),
        location: location.trim() ? location.trim().slice(0, 100) : deleteField(),
        priority,
        assigneeName: assigneeName.trim() ? assigneeName.trim().slice(0, 80) : deleteField(),
        budgetAmount: budgetNum !== undefined ? budgetNum : deleteField(),
        workDone: workDone.trim() ? workDone.trim().slice(0, 400) : deleteField(),
        resultNotes: resultNotes.trim() ? resultNotes.trim().slice(0, 600) : deleteField(),
        technician: technician.trim() ? technician.trim().slice(0, 100) : deleteField(),
        providerId: providerId || deleteField(),
        cost: costNum,
        nextMaintenanceDate: nextMaintenanceDate || deleteField(),
        status,
        problemPhotoId: problemPhotoId || deleteField(),
        receiptAttachmentId: receiptAttachmentId || deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 400) : deleteField(),
      });

      if (targetId) {
        if (status === 'completed') {
          await updateFamilyDoc('assets', targetId, { status: 'operational' });
        } else if (status === 'in_progress') {
          await updateFamilyDoc('assets', targetId, { status: 'in_repair' });
        }
      }

      if (status === 'completed' && previous?.status !== 'completed' && logToHistory) {
        await createFamilyDoc(
          'homeHistoryLogs',
          {
            eventType: 'repair',
            title: `Reparación finalizada: ${resolvedTarget}`.slice(0, 140),
            description: `${issue.trim()}${resultNotes.trim() ? ` · Resultado: ${resultNotes.trim()}` : ''}`.slice(0, 600),
            date: date || today,
            performedBy: (technician.trim() || assigneeName.trim() || 'Familia').slice(0, 100),
            cost: costNum,
            ...(budgetNum !== undefined ? { budgetAmount: budgetNum } : {}),
            ...(targetId ? { assetId: targetId } : {}),
            assetName: resolvedTarget.slice(0, 120),
            ...(location.trim() ? { location: location.trim().slice(0, 100) } : {}),
            ...(problemPhotoId ? { photoAttachmentId: problemPhotoId } : {}),
            ...(receiptAttachmentId ? { invoiceAttachmentId: receiptAttachmentId } : {}),
          },
          'hhl'
        );
      }

      onNotify(`Reparación de "${resolvedTarget}" actualizada.`);
    } else {
      const repairId = await createFamilyDoc(
        'repairs',
        {
          ...(targetId ? { targetId } : {}),
          targetName: resolvedTarget.slice(0, 120),
          date: date || today,
          issue: issue.trim().slice(0, 300),
          ...(location.trim() ? { location: location.trim().slice(0, 100) } : {}),
          priority,
          ...(assigneeName.trim() ? { assigneeName: assigneeName.trim().slice(0, 80) } : {}),
          ...(budgetNum !== undefined ? { budgetAmount: budgetNum } : {}),
          ...(workDone.trim() ? { workDone: workDone.trim().slice(0, 400) } : {}),
          ...(resultNotes.trim() ? { resultNotes: resultNotes.trim().slice(0, 600) } : {}),
          ...(technician.trim() ? { technician: technician.trim().slice(0, 100) } : {}),
          ...(providerId ? { providerId } : {}),
          cost: costNum,
          ...(nextMaintenanceDate ? { nextMaintenanceDate } : {}),
          status,
          ...(problemPhotoId ? { problemPhotoId } : {}),
          ...(receiptAttachmentId ? { receiptAttachmentId } : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
        },
        'rep',
        { title: `Avería: ${resolvedTarget}`, module: 'Mantenimiento', amount: costNum }
      );

      if (targetId && status !== 'completed' && status !== 'cancelled') {
        await updateFamilyDoc('assets', targetId, {
          status: status === 'in_progress' ? 'in_repair' : 'needs_maintenance',
        });
      }

      if (syncFinances && canSyncFinances && costNum > 0) {
        await createFamilyDoc(
          'transactions',
          {
            type: 'extraordinary_expense',
            amount: costNum,
            currency,
            category: 'Reparaciones',
            description: `${resolvedTarget}: ${issue.trim()}`.slice(0, 120),
            date: date || today,
            time: nowTimeHHMM(),
            paymentMethod: 'Efectivo / Débito',
            memberUid: authUser?.uid || 'member',
            memberName: currentMember?.displayName || 'Integrante',
            status: 'paid',
          },
          'tx'
        );
      }

      if (costNum > 0) {
        await createFamilyDoc(
          'homeMaintExpenses',
          {
            kind: 'expense',
            title: `Reparación: ${resolvedTarget}`.slice(0, 140),
            category: 'Reparaciones',
            amount: costNum,
            date: date || today,
            status: 'paid',
            ...(technician.trim() ? { providerName: technician.trim().slice(0, 100) } : {}),
            ...(providerId ? { providerId } : {}),
            ...(targetId ? { assetId: targetId } : {}),
            assetName: resolvedTarget.slice(0, 120),
            repairId,
            ...(receiptAttachmentId ? { attachmentId: receiptAttachmentId } : {}),
          },
          'hme'
        );
      }

      onNotify(`Reparación de "${resolvedTarget}" registrada.`);
    }
    resetForm(true);
  };

  const filteredRepairs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter((r) =>
        q
          ? `${r.targetName} ${r.issue} ${r.location || ''} ${r.workDone || ''} ${r.resultNotes || ''} ${r.technician || ''} ${r.assigneeName || ''} ${r.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [repairs, statusFilter, search]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar falla, ubicación, técnico o resultado..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RepairRecord['status'])}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="all">Todos los estados ({repairs.length})</option>
            {Object.entries(REPAIR_STATUS_META).map(([k, v]) => (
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
            {showForm && !editingId ? 'Cerrar formulario' : 'Registrar reparación'}
          </button>
        )}
      </div>

      {/* Repair Form */}
      {editable && showForm && (
        <form onSubmit={handleSave} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar reparación o avería' : 'Registrar problema, avería o reparación'}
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
            <div>
              <label className="block text-xs text-slate-500 mb-1">Elemento del inventario</label>
              <select
                value={targetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetId(id);
                  const found = assets.find((a) => a.id === id);
                  if (found) {
                    setTargetName(found.name);
                    if (!location && found.location) setLocation(found.location);
                  }
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">Sector general / Sin bien vinculado</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.brand})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Equipo o sector *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="Ej. Baño Principal, Heladera"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ubicación</label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Cocina, Terraza, Techo..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Descripción de lo ocurrido / falla *</label>
              <input
                type="text"
                required
                maxLength={300}
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                placeholder="Qué ocurrió, síntomas, pérdida o desperfecto..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Prioridad</label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')
                }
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
                onChange={(e) => setStatus(e.target.value as RepairRecord['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(REPAIR_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable familiar</label>
              <input
                type="text"
                list="repair-assignees"
                maxLength={80}
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="repair-assignees">
                {memberNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Profesional registrado</label>
              <select
                value={providerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setProviderId(id);
                  const c = contacts.find((p) => p.id === id);
                  if (c) setTechnician(`${c.name} (${c.specialty})`);
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">Seleccionar de la agenda o escribir libre</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.specialty}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Quién realizó / realiza el trabajo</label>
              <input
                type="text"
                maxLength={100}
                value={technician}
                onChange={(e) => setTechnician(e.target.value)}
                placeholder="Nombre del técnico o integrante"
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
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Gasto real</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Trabajo realizado y repuestos</label>
              <input
                type="text"
                maxLength={400}
                value={workDone}
                onChange={(e) => setWorkDone(e.target.value)}
                placeholder="Detalle técnico de las tareas efectuadas"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Resultado final y garantía del arreglo</label>
              <input
                type="text"
                maxLength={600}
                value={resultNotes}
                onChange={(e) => setResultNotes(e.target.value)}
                placeholder="Ej. Funcionando sin pérdidas, garantía escrita 90 días..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Próximo control preventivo</label>
              <input
                type="date"
                value={nextMaintenanceDate}
                onChange={(e) => setNextMaintenanceDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-slate-500 mb-1">Observaciones adicionales</label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas complementarias"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <AttachmentField
              attachmentId={problemPhotoId}
              onChange={setProblemPhotoId}
              label="Fotografía del problema / daño"
              compact
            />
            <AttachmentField
              attachmentId={receiptAttachmentId}
              onChange={setReceiptAttachmentId}
              label="Factura / Presupuesto / Comprobante"
              compact
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            {!editingId && canSyncFinances && (
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={syncFinances}
                  onChange={(e) => setSyncFinances(e.target.checked)}
                />
                Registrar gasto real también en Finanzas Familiares
              </label>
            )}
            {editingId && (
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={logToHistory}
                  onChange={(e) => setLogToHistory(e.target.checked)}
                />
                Registrar automáticamente en Historial al marcar como Finalizado
              </label>
            )}
          </div>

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
              {editingId ? 'Guardar cambios' : 'Registrar reparación'}
            </button>
          </div>
        </form>
      )}

      {/* Repairs List */}
      <div className="space-y-3">
        {filteredRepairs.length === 0 ? (
          <div className="ui-surface-card rounded-2xl p-10 text-center text-xs text-slate-500">
            No hay reparaciones registradas con estos filtros.
          </div>
        ) : (
          filteredRepairs.map((r) => {
            const stMeta = REPAIR_STATUS_META[r.status] || REPAIR_STATUS_META.pending;
            const priMeta = PRIORITY_META[r.priority || 'medium'];
            return (
              <div key={r.id} className="ui-surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {r.targetName}
                      </h4>
                      <span className={`text-xs font-semibold ${stMeta.toneClass}`}>
                        · {stMeta.label}
                      </span>
                      <span className={`text-xs font-medium ${priMeta.toneClass}`}>
                        · Prioridad {priMeta.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">{r.issue}</p>
                  </div>

                  <div className="text-left sm:text-right shrink-0 tabular-nums">
                    {r.budgetAmount !== undefined && r.budgetAmount > 0 && (
                      <p className="text-[11px] text-slate-500">
                        Presupuesto: {formatMoney(r.budgetAmount, currency)}
                      </p>
                    )}
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {r.cost > 0 ? formatMoney(r.cost, currency) : 'Sin gasto aún'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                  <span>Fecha: {r.date}</span>
                  {r.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {r.location}
                    </span>
                  )}
                  {r.assigneeName && (
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> Resp: {r.assigneeName}
                    </span>
                  )}
                  {r.technician && <span>Técnico: {r.technician}</span>}
                  {r.nextMaintenanceDate && <span>Próx. control: {r.nextMaintenanceDate}</span>}
                </div>

                {(r.workDone || r.resultNotes) && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                    {r.workDone && (
                      <p>
                        <strong className="font-semibold">Trabajo:</strong> {r.workDone}
                      </p>
                    )}
                    {r.resultNotes && (
                      <p>
                        <strong className="font-semibold">Resultado:</strong> {r.resultNotes}
                      </p>
                    )}
                  </div>
                )}

                <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.problemPhotoId && (
                      <AttachmentPreviewButton
                        attachmentId={r.problemPhotoId}
                        label="Foto falla"
                        compact
                      />
                    )}
                    {r.receiptAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={r.receiptAttachmentId}
                        label="Factura / Presup."
                        compact
                      />
                    )}
                  </div>

                  {editable && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={r.status}
                        onChange={async (e) => {
                          const nextSt = e.target.value as RepairRecord['status'];
                          await updateFamilyDoc('repairs', r.id, { status: nextSt });
                          if (r.targetId && nextSt === 'completed') {
                            await updateFamilyDoc('assets', r.targetId, { status: 'operational' });
                          }
                          onNotify(`Estado actualizado a ${REPAIR_STATUS_META[nextSt].label}.`);
                        }}
                        className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                        aria-label="Cambiar estado"
                      >
                        {Object.entries(REPAIR_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === r.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('repairs', r.id);
                              setConfirmDeleteId(null);
                              onNotify(`Reparación "${r.targetName}" eliminada.`);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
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
                          onClick={() => setConfirmDeleteId(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
          })
        )}
      </div>
    </div>
  );
};
