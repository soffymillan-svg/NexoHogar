import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Bell,
  CalendarPlus,
  Copy,
  Check,
  Pencil,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { todayISO, type HomeAsset } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import { addDaysISO, addYearsISO, diffDaysISO } from './maintenanceConstants';

interface Props {
  editable: boolean;
  canSyncCalendar: boolean;
  onNotify: (msg: string) => void;
}

export const WarrantiesAndDocsTab: React.FC<Props> = ({
  editable,
  canSyncCalendar,
  onNotify,
}) => {
  const { currentMember } = useApp();
  const { assets, createFamilyDoc, updateFamilyDoc } = useFamilyData();
  const today = todayISO();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expiring' | 'expired'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline warranty edit state
  const [editingAsset, setEditingAsset] = useState<HomeAsset | null>(null);
  const [purchaseDate, setPurchaseDate] = useState('');
  const [warrantyExpiry, setWarrantyExpiry] = useState('');
  const [returnDeadline, setReturnDeadline] = useState('');
  const [warrantyAlertDays, setWarrantyAlertDays] = useState('30');
  const [providerName, setProviderName] = useState('');
  const [warrantyConditions, setWarrantyConditions] = useState('');
  const [photoAttachmentId, setPhotoAttachmentId] = useState<string | undefined>(undefined);
  const [manualAttachmentId, setManualAttachmentId] = useState<string | undefined>(undefined);
  const [certificateAttachmentId, setCertificateAttachmentId] = useState<string | undefined>(
    undefined
  );

  const openEditWarranty = (a: HomeAsset) => {
    setEditingAsset(a);
    setPurchaseDate(a.purchaseDate || '');
    setWarrantyExpiry(a.warrantyExpiry || '');
    setReturnDeadline(a.returnDeadline || '');
    setWarrantyAlertDays(String(a.warrantyAlertDays ?? 30));
    setProviderName(a.providerName || '');
    setWarrantyConditions(a.warrantyConditions || '');
    setPhotoAttachmentId(a.photoAttachmentId);
    setManualAttachmentId(a.manualAttachmentId);
    setCertificateAttachmentId(a.certificateAttachmentId);
  };

  const handleSaveWarranty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    const alertDays = Math.min(365, Math.max(1, Math.round(Number(warrantyAlertDays) || 30)));
    await updateFamilyDoc('assets', editingAsset.id, {
      purchaseDate: purchaseDate ? purchaseDate : deleteField(),
      warrantyExpiry: warrantyExpiry ? warrantyExpiry : deleteField(),
      returnDeadline: returnDeadline ? returnDeadline : deleteField(),
      warrantyAlertDays: alertDays,
      providerName: providerName.trim() ? providerName.trim().slice(0, 100) : deleteField(),
      warrantyConditions: warrantyConditions.trim()
        ? warrantyConditions.trim().slice(0, 600)
        : deleteField(),
      photoAttachmentId: photoAttachmentId ? photoAttachmentId : deleteField(),
      manualAttachmentId: manualAttachmentId ? manualAttachmentId : deleteField(),
      certificateAttachmentId: certificateAttachmentId ? certificateAttachmentId : deleteField(),
    });
    onNotify(`Garantía y documentación de "${editingAsset.name}" actualizada.`);
    setEditingAsset(null);
  };

  const handleNotifyExpiry = async (a: HomeAsset) => {
    const targetDate = a.warrantyExpiry || a.returnDeadline || today;
    await createFamilyDoc(
      'notifications',
      {
        title: `Garantía / Cobertura: ${a.name}`.slice(0, 140),
        message: `${a.brand} ${a.model} · Vence el ${targetDate}${a.serialNumber ? ` (Serie ${a.serialNumber})` : ''}.`.slice(
          0,
          380
        ),
        module: 'Garantías',
        severity: 'warning',
        targetUid: 'all',
        dueDate: targetDate,
        readBy: [],
      },
      'ntf'
    );
    onNotify(`Aviso familiar enviado por "${a.name}".`);
  };

  const handleScheduleCalendar = async (a: HomeAsset) => {
    const eventDate = a.warrantyExpiry || a.returnDeadline;
    if (!eventDate || !canSyncCalendar) return;
    await createFamilyDoc(
      'events',
      {
        title: `Vence garantía/cambio: ${a.name}`.slice(0, 140),
        category: 'errand',
        date: eventDate,
        time: '10:00',
        assigneeName: currentMember?.displayName || 'Familia',
        reminderLabel: '7 días antes',
        notes: `${a.brand} ${a.model}${a.providerName ? ` · ${a.providerName}` : ''}`.slice(0, 400),
      },
      'evt'
    );
    onNotify(`Vencimiento de "${a.name}" agendado en Calendario (${eventDate}).`);
  };

  const handleCopySerial = async (id: string, serial: string) => {
    try {
      await navigator.clipboard.writeText(serial);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify(`N° de serie: ${serial}`);
    }
  };

  const warrantyAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) =>
        a.warrantyExpiry ||
        a.returnDeadline ||
        a.manualAttachmentId ||
        a.certificateAttachmentId ||
        a.photoAttachmentId ||
        (a.documentAttachmentIds && a.documentAttachmentIds.length > 0)
      )
      .filter((a) =>
        q
          ? `${a.name} ${a.brand} ${a.model} ${a.serialNumber || ''} ${a.providerName || ''} ${a.warrantyConditions || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .filter((a) => {
        const alertLimit = a.warrantyAlertDays ?? 30;
        const days = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
        if (statusFilter === 'active') return days !== null && days >= 0;
        if (statusFilter === 'expiring') return days !== null && days >= 0 && days <= alertLimit;
        if (statusFilter === 'expired') return days !== null && days < 0;
        return true;
      })
      .sort((a, b) =>
        (a.warrantyExpiry || '9999-12-31').localeCompare(b.warrantyExpiry || '9999-12-31')
      );
  }, [assets, search, statusFilter, today]);

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const a of assets) {
      if (!a.warrantyExpiry) continue;
      const days = diffDaysISO(a.warrantyExpiry, today);
      const limit = a.warrantyAlertDays ?? 30;
      if (days < 0) expired += 1;
      else {
        active += 1;
        if (days <= limit) expiring += 1;
      }
    }
    return { active, expiring, expired };
  }, [assets, today]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Garantías, Pólizas y Documentación
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Control de vigencia, días restantes de cobertura, manuales, facturas y alertas familiares.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Garantías activas
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {counts.active}
          </p>
        </div>
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Próximas a vencer
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {counts.expiring}
          </p>
        </div>
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Vencidas
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            {counts.expired}
          </p>
        </div>
      </div>

      {/* Inline Warranty Editor */}
      {editable && editingAsset && (
        <form onSubmit={handleSaveWarranty} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Editar cobertura y documentación — {editingAsset.name}
            </h3>
            <button
              type="button"
              onClick={() => setEditingAsset(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha de compra</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Vence garantía</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setWarrantyExpiry(addYearsISO(purchaseDate || today, 1))}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                  >
                    +1a
                  </button>
                  <button
                    type="button"
                    onClick={() => setWarrantyExpiry(addYearsISO(purchaseDate || today, 2))}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                  >
                    +2a
                  </button>
                </div>
              </div>
              <input
                type="date"
                value={warrantyExpiry}
                onChange={(e) => setWarrantyExpiry(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Límite cambio / dev.</label>
                <button
                  type="button"
                  onClick={() => setReturnDeadline(addDaysISO(purchaseDate || today, 30))}
                  className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                >
                  +30d
                </button>
              </div>
              <input
                type="date"
                value={returnDeadline}
                onChange={(e) => setReturnDeadline(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Alertar días antes</label>
              <input
                type="number"
                min="1"
                max="365"
                value={warrantyAlertDays}
                onChange={(e) => setWarrantyAlertDays(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Tienda / Aseguradora</label>
              <input
                type="text"
                maxLength={100}
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder="Comercio o service oficial"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs text-slate-500 mb-1">
                Condiciones de cobertura
              </label>
              <input
                type="text"
                maxLength={600}
                value={warrantyConditions}
                onChange={(e) => setWarrantyConditions(e.target.value)}
                placeholder="Ej. Cubre compresor 10 años, requiere service anual certificado..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <AttachmentField
                attachmentId={photoAttachmentId}
                onChange={setPhotoAttachmentId}
                label="Foto / Equipo"
                compact
              />
            </div>
            <div>
              <AttachmentField
                attachmentId={manualAttachmentId}
                onChange={setManualAttachmentId}
                label="Manual PDF / Guía"
                compact
              />
            </div>
            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={certificateAttachmentId}
                onChange={setCertificateAttachmentId}
                label="Factura / Certificado de garantía"
                compact
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingAsset(null)}
              className="px-4 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[38px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
            >
              Guardar garantía
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar equipo, serie, comercio o condiciones..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'active' | 'expiring' | 'expired')
          }
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todas las pólizas y docs</option>
          <option value="active">Garantías vigentes</option>
          <option value="expiring">Por vencer pronto</option>
          <option value="expired">Vencidas</option>
        </select>
      </div>

      {/* Warranty Cards */}
      {warrantyAssets.length === 0 ? (
        <div className="ui-surface-card rounded-2xl p-8 text-center text-sm text-slate-500">
          No hay bienes con garantías ni documentación adjunta para este filtro. Edita un bien en Inventario para agregar fechas o pólizas.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {warrantyAssets.map((a) => {
            const wDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
            const alertLimit = a.warrantyAlertDays ?? 30;

            let progressPct: number | null = null;
            if (a.purchaseDate && a.warrantyExpiry) {
              const totalSpan = Math.max(1, diffDaysISO(a.warrantyExpiry, a.purchaseDate));
              const elapsed = Math.max(0, Math.min(totalSpan, diffDaysISO(today, a.purchaseDate)));
              progressPct = Math.round((elapsed / totalSpan) * 100);
            }

            const statusColor =
              wDays === null
                ? 'text-slate-500'
                : wDays < 0
                  ? 'text-slate-500'
                  : wDays <= alertLimit
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400';

            return (
              <div key={a.id} className="ui-surface-card rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                      <ShieldCheck className="w-4 h-4 accent-text shrink-0" />
                      {a.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {a.brand} {a.model}
                      {a.providerName ? ` · ${a.providerName}` : ''}
                    </p>
                  </div>

                  {wDays !== null && (
                    <span className={`text-xs font-bold tabular-nums shrink-0 ${statusColor}`}>
                      {wDays < 0
                        ? `Venció hace ${Math.abs(wDays)}d`
                        : wDays === 0
                          ? 'Vence hoy'
                          : `${wDays}d restantes`}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-500">Compra</p>
                    <p className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {a.purchaseDate || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Vence garantía</p>
                    <p className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {a.warrantyExpiry || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Cambio / Dev.</p>
                    <p className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {a.returnDeadline || '-'}
                    </p>
                  </div>
                </div>

                {progressPct !== null && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>Tiempo de cobertura transcurrido</span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          wDays !== null && wDays < 0
                            ? 'bg-slate-400'
                            : wDays !== null && wDays <= alertLimit
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {a.serialNumber && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">N° serie:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {a.serialNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySerial(a.id, a.serialNumber!)}
                      className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline"
                    >
                      {copiedId === a.id ? (
                        <>
                          <Check className="w-3 h-3" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar
                        </>
                      )}
                    </button>
                  </div>
                )}

                {a.warrantyConditions && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {a.warrantyConditions}
                  </p>
                )}

                {/* Document Attachments */}
                <div className="flex flex-wrap gap-2">
                  {a.photoAttachmentId && (
                    <AttachmentPreviewButton attachmentId={a.photoAttachmentId} label="Foto" />
                  )}
                  {a.certificateAttachmentId && (
                    <AttachmentPreviewButton
                      attachmentId={a.certificateAttachmentId}
                      label="Factura / Póliza"
                    />
                  )}
                  {a.manualAttachmentId && (
                    <AttachmentPreviewButton attachmentId={a.manualAttachmentId} label="Manual" />
                  )}
                  {a.documentAttachmentIds?.map((docId, idx) => (
                    <AttachmentPreviewButton
                      key={docId}
                      attachmentId={docId}
                      label={`Doc ${idx + 1}`}
                    />
                  ))}
                </div>

                {/* Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {editable && (
                      <button
                        type="button"
                        onClick={() => handleNotifyExpiry(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500" /> Avisar a familia
                      </button>
                    )}
                    {canSyncCalendar && (a.warrantyExpiry || a.returnDeadline) && (
                      <button
                        type="button"
                        onClick={() => handleScheduleCalendar(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 accent-text" /> Agendar
                      </button>
                    )}
                  </div>

                  {editable && (
                    <button
                      type="button"
                      onClick={() => openEditWarranty(a)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Editar cobertura
                    </button>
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
