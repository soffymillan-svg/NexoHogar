import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  FileCheck2,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';
import { formatMoney, todayISO, type FamilyProcedure } from '../types';

const STATUS_LABELS: Record<FamilyProcedure['status'], string> = {
  pending: 'Pendiente',
  in_progress: 'En gestión',
  waiting_response: 'Esperando respuesta',
  resolved: 'Resuelto',
};

const PRIORITY_LABELS: Record<FamilyProcedure['priority'], string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
};

const QUICK_TEMPLATES: {
  label: string;
  kind: FamilyProcedure['kind'];
  title: string;
  entityOrCompany: string;
  steps: string[];
}[] = [
  {
    label: 'Reclamo servicio / Internet',
    kind: 'claim',
    title: 'Reclamo por corte o facturación de servicio',
    entityOrCompany: 'Proveedor de Internet / Luz',
    steps: [
      'Solicitar número de reclamo al operador',
      'Adjuntar captura o factura observada',
      'Verificar restablecimiento del servicio',
      'Confirmar nota de crédito en la próxima factura',
    ],
  },
  {
    label: 'Reintegro Obra Social',
    kind: 'claim',
    title: 'Solicitud de reintegro médico',
    entityOrCompany: 'Obra Social / Prepaga',
    steps: [
      'Reunir orden médica y factura fiscal',
      'Cargar solicitud en portal o sucursal',
      'Confirmar aprobación del trámite',
      'Controlar acreditación en cuenta bancaria',
    ],
  },
  {
    label: 'Renovación DNI / Pasaporte',
    kind: 'procedure',
    title: 'Renovación de DNI / Pasaporte',
    entityOrCompany: 'Registro Civil / RENAPER',
    steps: [
      'Reservar turno online',
      'Abonar boleta de tasa',
      'Asistir con documentación requerida',
      'Recibir o retirar nuevo ejemplar',
    ],
  },
  {
    label: 'Licencia de conducir',
    kind: 'procedure',
    title: 'Renovación de licencia de conducir',
    entityOrCompany: 'Municipio / Tránsito',
    steps: [
      'Generar y pagar boleta de antecedentes',
      'Imprimir libre deuda de infracciones',
      'Asistir a turno médico y psicofísico',
      'Retirar licencia renovada',
    ],
  },
];

export const ProceduresModule: React.FC = () => {
  const { activeFamily, currentMember, members, canWrite } = useApp();
  const { familyProcedures, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('procedures');
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();

  const [kindFilter, setKindFilter] = useState<'all' | 'procedure' | 'claim'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | FamilyProcedure['status']>('active');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inlineStepDrafts, setInlineStepDrafts] = useState<Record<string, string>>({});
  const [inlineNoteDrafts, setInlineNoteDrafts] = useState<Record<string, string>>({});

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<FamilyProcedure['kind']>('procedure');
  const [title, setTitle] = useState('');
  const [entityOrCompany, setEntityOrCompany] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [personName, setPersonName] = useState(currentMember?.displayName || 'Familia');
  const [status, setStatus] = useState<FamilyProcedure['status']>('pending');
  const [priority, setPriority] = useState<FamilyProcedure['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [amountInDispute, setAmountInDispute] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeMemberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  const metrics = useMemo(() => {
    const open = familyProcedures.filter((p) => p.status !== 'resolved');
    const waiting = familyProcedures.filter((p) => p.status === 'waiting_response');
    const high = open.filter((p) => p.priority === 'high');
    const disputeSum = open.reduce((sum, p) => sum + (p.amountInDispute || 0), 0);
    return { openCount: open.length, waitingCount: waiting.length, highCount: high.length, disputeSum };
  }, [familyProcedures]);

  const filteredProcedures = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prioWeight: Record<FamilyProcedure['priority'], number> = { high: 0, medium: 1, low: 2 };
    return familyProcedures
      .filter((p) => {
        if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
        if (statusFilter === 'active' && p.status === 'resolved') return false;
        if (statusFilter !== 'all' && statusFilter !== 'active' && p.status !== statusFilter) return false;
        if (
          q &&
          !`${p.title} ${p.entityOrCompany} ${p.referenceCode || ''} ${p.personName} ${p.notes || ''}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if ((a.status === 'resolved') !== (b.status === 'resolved')) {
          return a.status === 'resolved' ? 1 : -1;
        }
        const pw = prioWeight[a.priority] - prioWeight[b.priority];
        if (pw !== 0) return pw;
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });
  }, [familyProcedures, kindFilter, statusFilter, search]);

  const openNewModal = (tpl?: (typeof QUICK_TEMPLATES)[number]) => {
    setEditingId(null);
    setKind(tpl?.kind || 'procedure');
    setTitle(tpl?.title || '');
    setEntityOrCompany(tpl?.entityOrCompany || '');
    setReferenceCode('');
    setPersonName(currentMember?.displayName || activeMemberNames[0] || 'Familia');
    setStatus('pending');
    setPriority('medium');
    setDueDate('');
    setAmountInDispute('');
    setStepsText(tpl ? tpl.steps.join('\n') : '');
    setAttachmentId(undefined);
    setNotes('');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (proc: FamilyProcedure) => {
    setEditingId(proc.id);
    setKind(proc.kind);
    setTitle(proc.title);
    setEntityOrCompany(proc.entityOrCompany);
    setReferenceCode(proc.referenceCode || '');
    setPersonName(proc.personName);
    setStatus(proc.status);
    setPriority(proc.priority);
    setDueDate(proc.dueDate || '');
    setAmountInDispute(typeof proc.amountInDispute === 'number' ? String(proc.amountInDispute) : '');
    setStepsText(proc.steps.join('\n'));
    setAttachmentId(proc.attachmentId);
    setNotes(proc.notes || '');
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanEntity = entityOrCompany.trim();
    const cleanPerson = personName.trim() || 'Familia';
    if (!cleanTitle || !cleanEntity) {
      setFormError('Completa el título y la entidad o empresa.');
      return;
    }

    const parsedDispute = amountInDispute.trim() ? Number(amountInDispute) : undefined;
    if (parsedDispute !== undefined && (!Number.isFinite(parsedDispute) || parsedDispute < 0)) {
      setFormError('El monto en reclamo debe ser un número válido (>= 0).');
      return;
    }

    const cleanSteps = Array.from(
      new Set(
        stepsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ).slice(0, 25);

    const existingProc = editingId ? familyProcedures.find((p) => p.id === editingId) : undefined;
    const validCompleted = existingProc
      ? existingProc.completedSteps.filter((s) => cleanSteps.includes(s)).slice(0, 25)
      : [];

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        kind,
        title: cleanTitle.slice(0, 140),
        entityOrCompany: cleanEntity.slice(0, 100),
        referenceCode: referenceCode.trim()
          ? referenceCode.trim().slice(0, 80)
          : editingId
          ? deleteField()
          : undefined,
        personName: cleanPerson.slice(0, 80),
        status,
        priority,
        dueDate: dueDate.trim() ? dueDate.trim().slice(0, 20) : editingId ? deleteField() : undefined,
        amountInDispute:
          parsedDispute !== undefined ? parsedDispute : editingId ? deleteField() : undefined,
        steps: cleanSteps,
        completedSteps: validCompleted,
        followUpNotes: existingProc ? existingProc.followUpNotes.slice(0, 25) : [],
        attachmentId: attachmentId ? attachmentId : editingId ? deleteField() : undefined,
        notes: notes.trim() ? notes.trim().slice(0, 600) : editingId ? deleteField() : undefined,
      };
      if (editingId) {
        await updateFamilyDoc('familyProcedures', editingId, payload);
      } else {
        await createFamilyDoc('familyProcedures', payload, 'proc', {
          title: `${kind === 'claim' ? 'Reclamo' : 'Trámite'}: ${cleanTitle}`,
          module: 'Trámites y Reclamos',
          ...(parsedDispute ? { amount: parsedDispute } : {}),
        });
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el trámite.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStep = async (proc: FamilyProcedure, stepText: string) => {
    if (!editable) return;
    const isDone = proc.completedSteps.includes(stepText);
    const nextCompleted = isDone
      ? proc.completedSteps.filter((s) => s !== stepText)
      : [...proc.completedSteps, stepText].slice(0, 25);
    const nextStatus =
      proc.steps.length > 0 && nextCompleted.length === proc.steps.length
        ? 'resolved'
        : proc.status === 'pending' && nextCompleted.length > 0
        ? 'in_progress'
        : proc.status;

    await updateFamilyDoc('familyProcedures', proc.id, {
      completedSteps: nextCompleted,
      status: nextStatus,
    });
  };

  const addInlineStep = async (proc: FamilyProcedure) => {
    const draft = (inlineStepDrafts[proc.id] || '').trim();
    if (!draft || !editable) return;
    if (proc.steps.includes(draft) || proc.steps.length >= 25) return;
    await updateFamilyDoc('familyProcedures', proc.id, {
      steps: [...proc.steps, draft].slice(0, 25),
    });
    setInlineStepDrafts((prev) => ({ ...prev, [proc.id]: '' }));
  };

  const addFollowUpNote = async (proc: FamilyProcedure) => {
    const draft = (inlineNoteDrafts[proc.id] || '').trim();
    if (!draft || !editable) return;
    const stamped = `${today} · ${draft}`.slice(0, 240);
    const nextNotes = [stamped, ...proc.followUpNotes].slice(0, 25);
    await updateFamilyDoc('familyProcedures', proc.id, {
      followUpNotes: nextNotes,
    });
    setInlineNoteDrafts((prev) => ({ ...prev, [proc.id]: '' }));
  };

  const copyReference = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Trámites y Reclamos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Centralizá números de gestión, checklist paso a paso, comprobantes y seguimiento con empresas u organismos.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => openNewModal()}
            className="min-h-[42px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Nuevo trámite / reclamo
          </button>
        )}
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Gestiones abiertas</span>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {metrics.openCount}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Esperando respuesta</span>
          <p className="mt-1.5 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {metrics.waitingCount}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Prioridad alta</span>
          <p className="mt-1.5 text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {metrics.highCount}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Monto en reclamo</span>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums privacy-amount truncate">
            {formatMoney(metrics.disputeSum, currency)}
          </p>
        </div>
      </div>

      {/* Filters & Quick Templates */}
      <div className="ui-surface-card p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'procedure', label: 'Trámites' },
                { id: 'claim', label: 'Reclamos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKindFilter(opt.id)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                  kindFilter === opt.id
                    ? 'accent-bg text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="active">Activos (sin resolver)</option>
              <option value="all">Todos los estados</option>
              <option value="pending">Pendientes</option>
              <option value="in_progress">En gestión</option>
              <option value="waiting_response">Esperando respuesta</option>
              <option value="resolved">Resueltos</option>
            </select>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por trámite, empresa o código..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 text-xs outline-none focus:border-[var(--accent-600)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Plantillas rápidas:</span>
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => openNewModal(tpl)}
                className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Procedures List */}
      {filteredProcedures.length === 0 ? (
        <div className="ui-surface-card p-8 text-center space-y-2">
          <FileCheck2 className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No hay trámites ni reclamos en esta vista
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Registra reclamos a servicios, gestiones bancarias, renovaciones de documentos o reintegros médicos con su número de ticket y pasos pendientes.
          </p>
          {editable && (
            <button
              type="button"
              onClick={() => openNewModal()}
              className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Crear primer trámite
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredProcedures.map((proc) => {
            const totalSteps = proc.steps.length;
            const doneSteps = proc.completedSteps.filter((s) => proc.steps.includes(s)).length;
            const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : proc.status === 'resolved' ? 100 : 0;
            const isOverdue = Boolean(proc.dueDate && proc.dueDate < today && proc.status !== 'resolved');
            const isConfirmDel = confirmDeleteId === proc.id;

            return (
              <article key={proc.id} className="ui-surface-card p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {proc.kind === 'claim' ? 'Reclamo' : 'Trámite'}
                      </span>
                      {' · '}
                      {proc.entityOrCompany}
                      {' · '}
                      Responsable: {proc.personName}
                      {' · '}
                      Prioridad{' '}
                      <span
                        className={
                          proc.priority === 'high'
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : proc.priority === 'medium'
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : ''
                        }
                      >
                        {PRIORITY_LABELS[proc.priority]}
                      </span>
                    </p>

                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      {proc.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {proc.referenceCode && (
                        <button
                          type="button"
                          onClick={() => void copyReference(proc.id, proc.referenceCode || '')}
                          className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-200 hover:underline"
                          title="Copiar código de ticket o trámite"
                        >
                          <span>Ticket: {proc.referenceCode}</span>
                          {copiedId === proc.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      )}

                      {proc.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {isOverdue ? `Vencido (${proc.dueDate})` : `Fecha límite: ${proc.dueDate}`}
                        </span>
                      )}

                      {typeof proc.amountInDispute === 'number' && proc.amountInDispute > 0 && (
                        <span className="font-semibold text-slate-800 dark:text-slate-200 privacy-amount">
                          Monto: {formatMoney(proc.amountInDispute, currency)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <AttachmentPreviewButton
                      attachmentId={proc.attachmentId}
                      label="Comprobante"
                      title={`Adjunto · ${proc.title}`}
                      compact
                    />

                    {editable ? (
                      <select
                        value={proc.status}
                        onChange={(e) =>
                          updateFamilyDoc('familyProcedures', proc.id, {
                            status: e.target.value as FamilyProcedure['status'],
                          })
                        }
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold ${
                          proc.status === 'resolved'
                            ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : proc.status === 'waiting_response'
                            ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>{lbl}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {STATUS_LABELS[proc.status]}
                      </span>
                    )}

                    {editable && !isConfirmDel && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(proc)}
                          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proc.id)}
                          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {editable && isConfirmDel && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteFamilyDoc('familyProcedures', proc.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          No
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {proc.notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-xl px-3 py-2 border border-slate-100 dark:border-slate-800">
                    {proc.notes}
                  </p>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Checklist */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Pasos del trámite ({doneSteps}/{totalSteps})
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">{pct}%</span>
                    </div>
                    {totalSteps > 0 && (
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full accent-bg transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    )}

                    {totalSteps === 0 ? (
                      <p className="text-xs text-slate-400">Sin pasos cargados.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {proc.steps.map((step, i) => {
                          const done = proc.completedSteps.includes(step);
                          return (
                            <button
                              key={`${proc.id}_st_${i}`}
                              type="button"
                              disabled={!editable}
                              onClick={() => void toggleStep(proc, step)}
                              className="w-full text-left flex items-start gap-2 text-xs py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1.5 transition-colors disabled:cursor-default"
                            >
                              {done ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <span
                                className={
                                  done
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-700 dark:text-slate-200'
                                }
                              >
                                {step}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {editable && proc.steps.length < 25 && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={inlineStepDrafts[proc.id] || ''}
                          onChange={(e) =>
                            setInlineStepDrafts((prev) => ({ ...prev, [proc.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void addInlineStep(proc);
                            }
                          }}
                          placeholder="Agregar paso..."
                          className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void addInlineStep(proc)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Follow-up notes */}
                  <div className="space-y-2.5">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      Bitácora de seguimiento ({proc.followUpNotes.length})
                    </span>

                    {editable && proc.followUpNotes.length < 25 && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={inlineNoteDrafts[proc.id] || ''}
                          onChange={(e) =>
                            setInlineNoteDrafts((prev) => ({ ...prev, [proc.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void addFollowUpNote(proc);
                            }
                          }}
                          placeholder="Ej. Llamé y atendió Sofía, responden en 48h..."
                          className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void addFollowUpNote(proc)}
                          className="min-h-[34px] px-3 rounded-lg accent-bg text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          Anotar
                        </button>
                      </div>
                    )}

                    {proc.followUpNotes.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        Sin llamadas o respuestas registradas todavía.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {proc.followUpNotes.map((entry, idx) => (
                          <li
                            key={`${proc.id}_fn_${idx}`}
                            className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5 border border-slate-100 dark:border-slate-800 tabular-nums"
                          >
                            {entry}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar trámite o reclamo' : 'Nuevo trámite o reclamo'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tipo
                </label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as FamilyProcedure['kind'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="procedure">Trámite / Gestión</option>
                  <option value="claim">Reclamo / Disputa</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Prioridad
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as FamilyProcedure['priority'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="low">Baja</option>
                  <option value="medium">Media</option>
                  <option value="high">Alta</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Reclamo por corte de Internet o Renovación de DNI"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Entidad / Empresa *
                </label>
                <input
                  type="text"
                  required
                  value={entityOrCompany}
                  onChange={(e) => setEntityOrCompany(e.target.value)}
                  placeholder="Ej. Telecom, ANSES, OSDE, Municipio"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nro. de ticket / expediente
                </label>
                <input
                  type="text"
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  placeholder="Ej. #INC-948271"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Integrante responsable
                </label>
                <input
                  type="text"
                  list="nh-proc-members"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
                <datalist id="nh-proc-members">
                  {activeMemberNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estado actual
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as FamilyProcedure['status'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Fecha límite / Turno
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Monto en reclamo / tasa ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountInDispute}
                  onChange={(e) => setAmountInDispute(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Checklist de pasos (uno por línea)
                </label>
                <textarea
                  rows={4}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  placeholder={'Sacar turno online\nReunir documentación\nConfirmar resolución'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notas generales
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Sucursal centro, horario de atención 8 a 14 hs"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <AttachmentField
                  attachmentId={attachmentId}
                  onChange={setAttachmentId}
                  label="Adjuntar constancia / captura / PDF"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar trámite'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
