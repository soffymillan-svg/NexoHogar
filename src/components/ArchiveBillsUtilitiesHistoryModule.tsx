import React, { useEffect, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Activity,
  Bell,
  BellRing,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  History,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import { compressFileForCloud } from '../firebase';
import {
  checkPushCapabilities,
  disableDevicePushToken,
  getMyPushDevices,
  registerDevicePushToken,
  removePushDeviceById,
  sendFamilyPushNotification,
  type PushCapabilities,
  type PushDeviceRecord,
} from '../utils/pushNotifications';
import {
  DOCUMENT_FOLDERS,
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type FamilyDocument,
  type FamilyNotification,
  type ProviderContact,
  type ServiceBill,
  type TimelineEntry,
  type UtilityReading,
} from '../types';
import {
  AttachmentField,
  AttachmentPreviewButton,
  AttachmentViewerModal,
  DEFAULT_ATTACHMENT_ACCEPT,
} from './AttachmentField';

export const DocumentsModule: React.FC = () => {
  const { authUser, currentMember, isAdmin, canWrite } = useApp();
  const { documents, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc, uploadCloudAttachment, getCloudAttachmentUrl } = useFamilyData();
  const editable = canWrite('documents');

  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [folder, setFolder] = useState<FamilyDocument['folder']>('facturas');
  const [filterFolder, setFilterFolder] = useState<string>('all');
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module === 'documents') {
      setFilterFolder(subNavRequest.subKey);
    }
  }, [subNavRequest]);
  const [docSearch, setDocSearch] = useState('');
  const [title, setTitle] = useState('');
  const [isRestrictedToAdmins, setIsRestrictedToAdmins] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; fileName?: string } | null>(null);

  const visibleDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents
      .filter((d) => filterFolder === 'all' || d.folder === filterFolder)
      .filter((d) => !q || `${d.title} ${d.fileName} ${d.notes || ''} ${d.uploadedByName}`.toLowerCase().includes(q));
  }, [documents, filterFolder, docSearch]);

  const totalSizeKb = useMemo(
    () => Math.round(documents.reduce((acc, d) => acc + (d.sizeBytes || 0), 0) / 1024),
    [documents]
  );

  const resetDocForm = () => {
    setEditingDocId(null);
    setTitle('');
    setNotes('');
    setIsRestrictedToAdmins(false);
    setSelectedFile(null);
  };

  const startEditDoc = (d: FamilyDocument) => {
    setEditingDocId(d.id);
    setTitle(d.title);
    setFolder(d.folder);
    setIsRestrictedToAdmins(d.isRestrictedToAdmins);
    setNotes(d.notes || '');
    setSelectedFile(null);
    setError(null);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingDocId) {
      setUploading(true);
      setError(null);
      try {
        await updateFamilyDoc('documents', editingDocId, {
          title: title.trim(),
          folder,
          isRestrictedToAdmins,
          notes: notes.trim(),
        });
        resetDocForm();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo actualizar el documento.');
      } finally {
        setUploading(false);
      }
      return;
    }
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    try {
      const compressed = await compressFileForCloud(selectedFile, 1280);
      const attachmentId = await uploadCloudAttachment(selectedFile.name, compressed.mimeType, compressed.dataUrl);
      await createFamilyDoc(
        'documents',
        {
          title: title.trim(),
          folder,
          fileName: selectedFile.name.slice(0, 160),
          mimeType: compressed.mimeType,
          sizeBytes: Math.max(0, Math.round(compressed.sizeBytes)),
          attachmentId,
          uploadedByName: currentMember?.displayName || 'Integrante',
          isRestrictedToAdmins,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
        'doc',
        { title: `Documento guardado: ${title.trim()}`, module: 'Documentos' }
      );
      resetDocForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el archivo.');
    } finally {
      setUploading(false);
    }
  };

  const handleViewOrDownload = async (docItem: FamilyDocument, download = false) => {
    if (!docItem.attachmentId) return;
    const url = await getCloudAttachmentUrl(docItem.attachmentId);
    if (!url) return;
    if (download) {
      const a = document.createElement('a');
      a.href = url;
      a.download = docItem.fileName;
      a.click();
    } else {
      setPreviewDoc({ title: docItem.title, url, fileName: docItem.fileName });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Documentos Familiares en la Nube</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Archivo digital organizado por carpetas · <span className="font-mono tabular-nums">{documents.length}</span> archivo(s) (<span className="font-mono tabular-nums">{totalSizeKb >= 1024 ? `${(totalSizeKb / 1024).toFixed(1)} MB` : `${totalSizeKb} KB`}</span>).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Buscar documento o nota..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={filterFolder}
            onChange={(e) => setFilterFolder(e.target.value)}
            className="w-full sm:w-auto min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="all">Todas las carpetas ({documents.length})</option>
            {DOCUMENT_FOLDERS.map((f) => {
              const count = documents.filter((d) => d.folder === f.id).length;
              return (
                <option key={f.id} value={f.id}>
                  {f.label} ({count})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {editable && (
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingDocId ? 'Editar datos del documento' : 'Subir nuevo documento o foto'}
            </h2>
            {editingDocId && (
              <button
                type="button"
                onClick={resetDocForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          {error && <p className="text-xs text-rose-600">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título (ej: Póliza Seguro Hogar)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value as FamilyDocument['folder'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {DOCUMENT_FOLDERS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
            {editingDocId ? (
              <div className="min-h-[42px] rounded-xl border border-dashed border-slate-200 dark:border-slate-700 px-3 flex items-center text-xs text-slate-500">
                Archivo adjunto conservado
              </div>
            ) : (
              <input
                type="file"
                required
                accept={DEFAULT_ATTACHMENT_ACCEPT}
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            )}
            <button
              type="submit"
              disabled={uploading}
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {editingDocId ? <CheckCircle2 className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'Guardando...' : editingDocId ? 'Guardar cambios' : 'Subir a la nube'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas o número de referencia"
              className="flex-1 min-w-[220px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
            {isAdmin && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isRestrictedToAdmins}
                  onChange={(e) => setIsRestrictedToAdmins(e.target.checked)}
                />
                Restringir visibilidad solo a administradores
              </label>
            )}
          </div>
        </form>
      )}

      {previewDoc && (
        <AttachmentViewerModal
          title={previewDoc.title}
          url={previewDoc.url}
          fileName={previewDoc.fileName}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {visibleDocs.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay documentos cargados en esta carpeta.</p>
        ) : (
          visibleDocs.map((d) => (
            <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                  {d.title}
                  {d.isRestrictedToAdmins && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {DOCUMENT_FOLDERS.find((f) => f.id === d.folder)?.label || d.folder} · {d.fileName} ·{' '}
                  <span className="font-mono">{Math.max(1, Math.round(d.sizeBytes / 1024))} KB</span>
                  {d.uploadedByName ? ` · Subido por ${d.uploadedByName}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                {d.attachmentId && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleViewOrDownload(d, false)}
                      className="flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Ver
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViewOrDownload(d, true)}
                      className="flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar
                    </button>
                  </>
                )}
                {editable && (
                  <button
                    type="button"
                    onClick={() => startEditDoc(d)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    title="Editar documento"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
                {editable && (isAdmin || d.createdByUid === authUser?.uid) && (
                  <button
                    type="button"
                    onClick={() => deleteFamilyDoc('documents', d.id)}
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                    title="Eliminar documento"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const BillsModule: React.FC = () => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { bills, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('bills');

  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [serviceName, setServiceName] = useState('');
  const [company, setCompany] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(todayISO());
  const [receiptAttachmentId, setReceiptAttachmentId] = useState<string | undefined>(undefined);
  const [billStatusFilter, setBillStatusFilter] = useState<'all' | 'pending' | 'overdue' | 'paid'>('all');
  const [billSearch, setBillSearch] = useState('');
  const [billBanner, setBillBanner] = useState<string | null>(null);

  const today = todayISO();
  const effectiveStatus = (b: ServiceBill): 'pending' | 'overdue' | 'paid' =>
    b.status === 'paid' ? 'paid' : b.dueDate < today ? 'overdue' : 'pending';

  const billStats = useMemo(() => {
    let pendingAmount = 0;
    let overdueAmount = 0;
    let paidAmount = 0;
    let overdueCount = 0;
    bills.forEach((b) => {
      const st = effectiveStatus(b);
      if (st === 'paid') paidAmount += b.amount;
      else if (st === 'overdue') {
        overdueAmount += b.amount;
        overdueCount += 1;
      } else {
        pendingAmount += b.amount;
      }
    });
    return { pendingAmount, overdueAmount, paidAmount, overdueCount };
  }, [bills, today]);

  const sorted = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    return [...bills]
      .filter((b) => billStatusFilter === 'all' || effectiveStatus(b) === billStatusFilter)
      .filter((b) => !q || `${b.serviceName} ${b.company} ${b.referenceNumber || ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [bills, billStatusFilter, billSearch, today]);

  const resetBillForm = () => {
    setEditingBillId(null);
    setServiceName('');
    setCompany('');
    setReferenceNumber('');
    setAmount('');
    setReceiptAttachmentId(undefined);
  };

  const startEditBill = (b: ServiceBill) => {
    setEditingBillId(b.id);
    setServiceName(b.serviceName);
    setCompany(b.company);
    setReferenceNumber(b.referenceNumber || '');
    setAmount(String(b.amount));
    setDueDate(b.dueDate);
    setReceiptAttachmentId(b.receiptAttachmentId);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim() || !company.trim()) return;
    if (editingBillId) {
      const existingBill = bills.find((b) => b.id === editingBillId);
      const nextStatus =
        existingBill?.status === 'paid'
          ? 'paid'
          : dueDate < todayISO()
          ? 'overdue'
          : 'pending';
      await updateFamilyDoc('bills', editingBillId, {
        serviceName: serviceName.trim(),
        company: company.trim(),
        referenceNumber: referenceNumber.trim(),
        amount: Math.max(0, Number(amount) || 0),
        dueDate,
        status: nextStatus,
        receiptAttachmentId: receiptAttachmentId ? receiptAttachmentId : deleteField(),
      });
      resetBillForm();
      return;
    }
    await createFamilyDoc(
      'bills',
      {
        serviceName: serviceName.trim(),
        company: company.trim(),
        ...(referenceNumber.trim() ? { referenceNumber: referenceNumber.trim() } : {}),
        amount: Number(amount) || 0,
        issueDate: todayISO(),
        dueDate,
        status: dueDate < todayISO() ? 'overdue' : 'pending',
        ...(receiptAttachmentId ? { receiptAttachmentId } : {}),
      },
      'bil',
      { title: `Factura registrada: ${serviceName.trim()}`, module: 'Facturas', amount: Number(amount) || 0 }
    );
    resetBillForm();
  };

  const handleMarkPaid = async (bill: ServiceBill) => {
    const paidDate = todayISO();
    await updateFamilyDoc('bills', bill.id, { status: 'paid', paidDate });
    if (canWrite('finances') && authUser && bill.amount > 0) {
      await createFamilyDoc(
        'finances',
        {
          type: 'fixed_expense',
          amount: bill.amount,
          date: paidDate,
          time: nowTimeHHMM(),
          description: `Pago servicio: ${bill.serviceName} (${bill.company})`,
          category: 'Servicios contratados',
          memberUid: authUser.uid,
          memberName: currentMember?.displayName || 'Integrante',
          paymentMethod: 'Transferencia',
          accountName: 'Cuenta familiar',
          isRecurring: true,
          ...(bill.receiptAttachmentId ? { receiptAttachmentId: bill.receiptAttachmentId } : {}),
        },
        'tx',
        { title: `Pago factura ${bill.serviceName}`, module: 'Finanzas', amount: bill.amount }
      );
    }
    setBillBanner(`Factura "${bill.serviceName}" marcada como pagada.`);
    setTimeout(() => setBillBanner(null), 3500);
  };

  const handleDuplicateNextMonth = async (bill: ServiceBill) => {
    const base = new Date(`${bill.dueDate}T12:00:00`);
    base.setMonth(base.getMonth() + 1);
    const nextDue = base.toISOString().slice(0, 10);
    await createFamilyDoc(
      'bills',
      {
        serviceName: bill.serviceName,
        company: bill.company,
        ...(bill.referenceNumber ? { referenceNumber: bill.referenceNumber } : {}),
        amount: bill.amount,
        issueDate: todayISO(),
        dueDate: nextDue,
        status: nextDue < todayISO() ? 'overdue' : 'pending',
      },
      'bil',
      { title: `Factura renovada: ${bill.serviceName}`, module: 'Facturas', amount: bill.amount }
    );
    setBillBanner(`Próximo vencimiento creado para ${bill.serviceName} (${nextDue}).`);
    setTimeout(() => setBillBanner(null), 3500);
  };

  const handleSendBillReminder = async (bill: ServiceBill) => {
    await createFamilyDoc(
      'notifications',
      {
        title: `Vencimiento factura: ${bill.serviceName}`,
        message: `${bill.company} · Importe ${formatMoney(bill.amount, currency)} · Vence ${bill.dueDate}${bill.referenceNumber ? ` · Ref: ${bill.referenceNumber}` : ''}`,
        module: 'Facturas',
        severity: effectiveStatus(bill) === 'overdue' ? 'urgent' : 'warning',
        targetUid: 'all',
        dueDate: bill.dueDate,
        readBy: [],
      },
      'ntf'
    );
    setBillBanner(`Aviso familiar y notificación push enviados para "${bill.serviceName}".`);
    setTimeout(() => setBillBanner(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Facturas, Impuestos y Vencimientos</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Registra facturas por vencer, renuévalas al mes siguiente y márcalas pagadas con registro en Finanzas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
              placeholder="Buscar servicio o empresa..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={billStatusFilter}
            onChange={(e) => setBillStatusFilter(e.target.value as typeof billStatusFilter)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="all">Todas ({bills.length})</option>
            <option value="pending">Pendientes</option>
            <option value="overdue">Vencidas ({billStats.overdueCount})</option>
            <option value="paid">Pagadas</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Por pagar (pendiente)</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            {formatMoney(billStats.pendingAmount, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Vencido ({billStats.overdueCount})</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {formatMoney(billStats.overdueAmount, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Total abonado</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {formatMoney(billStats.paidAmount, currency)}
          </p>
        </div>
      </div>

      {billBanner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {billBanner}
        </div>
      )}

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingBillId ? 'Editar factura de servicio' : 'Cargar factura de servicio'}
            </h2>
            {editingBillId && (
              <button
                type="button"
                onClick={resetBillForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="Servicio (Ej: Electricidad)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Empresa emisora"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min="0"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Importe"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingBillId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingBillId ? 'Guardar cambios' : 'Registrar factura'}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="N° de cliente o referencia de pago (opcional)"
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
            <AttachmentField
              attachmentId={receiptAttachmentId}
              onChange={setReceiptAttachmentId}
              label="Adjuntar boleta o comprobante de pago (PDF / imagen / doc)"
              compact
            />
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {sorted.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay facturas cargadas.</p>
        ) : (
          sorted.map((b) => (
            <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-400" />
                  {b.serviceName} — {b.company}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vence: <span className="font-mono">{b.dueDate}</span> ·{' '}
                  <span className={b.status === 'paid' ? 'text-emerald-600' : b.dueDate < todayISO() ? 'text-rose-600 font-medium' : 'text-amber-600'}>
                    {b.status === 'paid' ? `Pagada (${b.paidDate || ''})` : b.dueDate < todayISO() ? 'Vencida' : 'Pendiente'}
                  </span>
                  {b.referenceNumber ? ` · Ref: ${b.referenceNumber}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5 flex-wrap w-full sm:w-auto">
                <AttachmentPreviewButton
                  attachmentId={b.receiptAttachmentId}
                  label="Boleta"
                  title={`${b.serviceName} — ${b.company}`}
                  compact
                />
                <span className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMoney(b.amount, currency)}
                </span>
                {editable && b.status !== 'paid' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSendBillReminder(b)}
                      className="flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      title="Enviar aviso push a la familia"
                    >
                      <Bell className="w-3.5 h-3.5 text-amber-500" />
                      Avisar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkPaid(b)}
                      className="flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Marcar pagada
                    </button>
                  </>
                )}
                {editable && b.status === 'paid' && (
                  <button
                    type="button"
                    onClick={() => void handleDuplicateNextMonth(b)}
                    className="flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    title="Crear factura del próximo mes"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 accent-text" />
                    Próximo mes
                  </button>
                )}
                {editable && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditBill(b)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar factura"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFamilyDoc('bills', b.id)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar factura"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const UtilitiesModule: React.FC = () => {
  const { activeFamily, canWrite } = useApp();
  const { utilityReadings, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('utilities');

  const [editingReadingId, setEditingReadingId] = useState<string | null>(null);
  const [utilityType, setUtilityType] = useState<UtilityReading['utilityType']>('electricity');
  const [filterUtility, setFilterUtility] = useState<'all' | UtilityReading['utilityType']>('all');
  const [date, setDate] = useState(todayISO());
  const [readingValue, setReadingValue] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);

  const unitForType = (t: UtilityReading['utilityType']) => (t === 'electricity' ? 'kWh' : 'm³');
  const labelForType = (t: UtilityReading['utilityType']) =>
    t === 'electricity' ? 'Electricidad' : t === 'water' ? 'Agua' : 'Gas';

  const resetReadingForm = () => {
    setEditingReadingId(null);
    setReadingValue('');
    setCost('');
    setNotes('');
    setAttachmentId(undefined);
  };

  const startEditReading = (r: UtilityReading) => {
    setEditingReadingId(r.id);
    setUtilityType(r.utilityType);
    setDate(r.date);
    setReadingValue(String(r.readingValue));
    setCost(String(r.cost));
    setNotes(r.notes || '');
    setAttachmentId(r.attachmentId);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Number(readingValue) || 0);
    const prevReadings = utilityReadings
      .filter((r) => r.utilityType === utilityType && r.id !== editingReadingId && r.date <= date)
      .sort((a, b) => b.date.localeCompare(a.date));
    const prevVal = prevReadings[0]?.readingValue ?? val;
    const delta = Math.max(0, val - prevVal);

    if (editingReadingId) {
      await updateFamilyDoc('utilityReadings', editingReadingId, {
        utilityType,
        date,
        readingValue: val,
        consumptionDelta: delta,
        unit: unitForType(utilityType),
        cost: Math.max(0, Number(cost) || 0),
        notes: notes.trim(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
      });
      resetReadingForm();
      return;
    }

    await createFamilyDoc(
      'utilityReadings',
      {
        utilityType,
        date,
        readingValue: val,
        consumptionDelta: delta,
        unit: unitForType(utilityType),
        cost: Number(cost) || 0,
        ...(attachmentId ? { attachmentId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      'utl'
    );
    resetReadingForm();
  };

  const filteredReadings = useMemo(
    () =>
      utilityReadings
        .filter((r) => filterUtility === 'all' || r.utilityType === filterUtility)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [utilityReadings, filterUtility]
  );

  const utilitySummary = useMemo(() => {
    const totalCost = filteredReadings.reduce((s, r) => s + r.cost, 0);
    const totalUnits = filteredReadings.reduce((s, r) => s + (r.consumptionDelta || 0), 0);
    const unitCost = totalUnits > 0 ? totalCost / totalUnits : 0;
    return {
      totalCost,
      totalUnits,
      unitCost,
      count: filteredReadings.length,
    };
  }, [filteredReadings]);

  const chartData = useMemo(() => {
    const asc = [...filteredReadings].sort((a, b) => a.date.localeCompare(b.date));
    return asc.slice(-12).map((r) => ({
      fecha: r.date.slice(5),
      consumo: r.consumptionDelta || r.readingValue,
      costo: r.cost,
    }));
  }, [filteredReadings]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Control de Consumo de Servicios</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Lecturas de medidores, costo por unidad consumida y evolución comparativa mensual.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1">
          {(['all', 'electricity', 'water', 'gas'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterUtility(tab)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium ${
                filterUtility === tab
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {tab === 'all' ? 'Todos' : labelForType(tab)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Consumo acumulado ({utilitySummary.count} lecturas)</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {utilitySummary.totalUnits.toFixed(1)} {filterUtility === 'all' ? 'unid.' : unitForType(filterUtility)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Costo total facturado</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 accent-text">
            {formatMoney(utilitySummary.totalCost, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Costo promedio por unidad</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
            {utilitySummary.unitCost > 0 ? formatMoney(utilitySummary.unitCost, currency) : '—'}
          </p>
        </div>
      </div>

      {editable && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingReadingId ? 'Editar lectura de servicio' : 'Registrar lectura de servicio'}
            </h2>
            {editingReadingId && (
              <button
                type="button"
                onClick={resetReadingForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <select
              value={utilityType}
              onChange={(e) => setUtilityType(e.target.value as UtilityReading['utilityType'])}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="electricity">Electricidad (kWh)</option>
              <option value="water">Agua (m³)</option>
              <option value="gas">Gas (m³)</option>
            </select>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={readingValue}
              onChange={(e) => setReadingValue(e.target.value)}
              placeholder={`Lectura medidor (${unitForType(utilityType)})`}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              required
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="Costo facturado"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas (opcional)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              {editingReadingId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingReadingId ? 'Guardar cambios' : 'Registrar lectura'}
            </button>
          </div>
          <AttachmentField
            attachmentId={attachmentId}
            onChange={setAttachmentId}
            label="Adjuntar foto de medidor o boleta del servicio"
            compact
          />
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-400" />
          Evolución de consumo registrado
        </h2>
        {chartData.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Registra lecturas para comparar consumos mensuales.</p>
        ) : (
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="consumo" name="Consumo" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {filteredReadings.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay lecturas registradas en este servicio.</p>
        ) : (
          filteredReadings.map((r) => (
            <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {labelForType(r.utilityType)} · Medidor: <span className="font-mono">{r.readingValue} {r.unit}</span>
                </p>
                <p className="text-xs text-slate-500">
                  Fecha: <span className="font-mono">{r.date}</span> · Variación: <span className="font-mono">+{r.consumptionDelta} {r.unit}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto">
                <AttachmentPreviewButton
                  attachmentId={r.attachmentId}
                  label="Medidor/Boleta"
                  title={`${labelForType(r.utilityType)} · ${r.date}`}
                  compact
                />
                <span className="text-sm font-mono font-semibold tabular-nums">{formatMoney(r.cost, currency)}</span>
                {editable && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditReading(r)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar lectura"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFamilyDoc('utilityReadings', r.id)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar lectura"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const ContactsAndEmergencyModule: React.FC<{ mode: 'contacts' | 'emergency' }> = ({ mode }) => {
  const { activeFamily, isAdmin, updateFamilySettings, canWrite } = useApp();
  const { contacts, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const editable = canWrite(mode);

  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('Electricista');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isEmergency, setIsEmergency] = useState(mode === 'emergency');
  const [lastQuoteOrWork, setLastQuoteOrWork] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  const [emergencyInstructions, setEmergencyInstructions] = useState(activeFamily?.emergencyInstructions || '');
  const [insuranceSummary, setInsuranceSummary] = useState(activeFamily?.insuranceSummary || '');
  const [documentsLocationNote, setDocumentsLocationNote] = useState(activeFamily?.documentsLocationNote || '');
  const [savedBanner, setSavedBanner] = useState(false);

  const visibleContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts
      .filter((c) => (mode === 'emergency' ? c.isEmergency : true))
      .filter(
        (c) =>
          !q ||
          `${c.name} ${c.specialty} ${c.phone} ${c.address || ''} ${c.lastQuoteOrWork || ''}`
            .toLowerCase()
            .includes(q)
      );
  }, [contacts, mode, contactSearch]);

  const handleCopyPhone = (id: string, rawPhone: string) => {
    void navigator.clipboard?.writeText(rawPhone);
    setCopiedPhoneId(id);
    setTimeout(() => setCopiedPhoneId(null), 2000);
  };

  const formatWaNumber = (raw: string) => raw.replace(/[^\d]/g, '');

  const resetContactForm = () => {
    setEditingContactId(null);
    setName('');
    setPhone('');
    setAddress('');
    setIsEmergency(mode === 'emergency');
    setLastQuoteOrWork('');
  };

  const startEditContact = (c: ProviderContact) => {
    setEditingContactId(c.id);
    setName(c.name);
    setSpecialty(c.specialty);
    setPhone(c.phone);
    setAddress(c.address || '');
    setIsEmergency(c.isEmergency);
    setLastQuoteOrWork(c.lastQuoteOrWork || '');
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    if (editingContactId) {
      await updateFamilyDoc('contacts', editingContactId, {
        name: name.trim(),
        specialty: specialty.trim(),
        phone: phone.trim(),
        address: address.trim(),
        isEmergency,
        lastQuoteOrWork: lastQuoteOrWork.trim(),
      });
      resetContactForm();
      return;
    }
    await createFamilyDoc(
      'contacts',
      {
        name: name.trim(),
        specialty: specialty.trim(),
        phone: phone.trim(),
        ...(address.trim() ? { address: address.trim() } : {}),
        isEmergency,
        ...(lastQuoteOrWork.trim() ? { lastQuoteOrWork: lastQuoteOrWork.trim() } : {}),
      },
      'cnt'
    );
    resetContactForm();
  };

  const handleSaveSafetyInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateFamilySettings({
      emergencyInstructions,
      insuranceSummary,
      documentsLocationNote,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'emergency' ? 'Seguridad y Emergencias del Hogar' : 'Contactos Útiles y Proveedores'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {mode === 'emergency'
              ? 'Números de emergencia, instrucciones en caso de urgencia, pólizas de seguro y ubicación de documentos físicos.'
              : 'Agenda de electricistas, plomeros, gasistas, albañiles, mecánicos, veterinarios, médicos e historial.'}
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={contactSearch}
            onChange={(e) => setContactSearch(e.target.value)}
            placeholder="Buscar contacto, rubro o teléfono..."
            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {mode === 'emergency' && (
        <form
          onSubmit={handleSaveSafetyInfo}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Protocolo e información crítica familiar
            </h2>
            {savedBanner && <span className="text-xs text-emerald-600 font-medium">Guardado en la nube</span>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Instrucciones ante emergencias</label>
              <textarea
                rows={4}
                disabled={!isAdmin}
                value={emergencyInstructions}
                onChange={(e) => setEmergencyInstructions(e.target.value)}
                placeholder="Llave de corte de gas, tablero eléctrico, punto de encuentro..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Resumen de seguros (hogar / salud / auto)</label>
              <textarea
                rows={4}
                disabled={!isAdmin}
                value={insuranceSummary}
                onChange={(e) => setInsuranceSummary(e.target.value)}
                placeholder="Números de póliza, cobertura médica y teléfonos de asistencia..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ubicación de documentos físicos</label>
              <textarea
                rows={4}
                disabled={!isAdmin}
                value={documentsLocationNote}
                onChange={(e) => setDocumentsLocationNote(e.target.value)}
                placeholder="Ej: Carpeta azul en el estante superior del escritorio..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs"
              />
            </div>
          </div>
          {isAdmin && (
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
            >
              Actualizar información de emergencia
            </button>
          )}
        </form>
      )}

      {editable && (
        <form
          onSubmit={handleAddContact}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingContactId ? 'Editar contacto o proveedor' : 'Agregar contacto o proveedor'}
            </h2>
            {editingContactId && (
              <button
                type="button"
                onClick={resetContactForm}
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
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre / Empresa"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Rubro (Electricista, Médico, Policía...)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Teléfono"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono"
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Dirección (opcional)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={lastQuoteOrWork}
              onChange={(e) => setLastQuoteOrWork(e.target.value)}
              placeholder="Historial de trabajos o presupuesto"
              className="flex-1 min-w-[220px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => setIsEmergency(e.target.checked)}
              />
              Marcar como emergencia
            </label>
            <button
              type="submit"
              className="w-full sm:w-auto justify-center min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              {editingContactId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingContactId ? 'Guardar cambios' : 'Guardar contacto'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleContacts.map((c) => {
          const waNum = formatWaNumber(c.phone);
          return (
            <div key={c.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{c.name}</p>
                  <p className="text-xs text-slate-500">
                    {c.specialty} {c.isEmergency ? '· Emergencia' : ''}
                  </p>
                  <p className="text-sm font-mono font-semibold accent-text flex items-center gap-1.5 mt-2">
                    <Phone className="w-3.5 h-3.5" />
                    {c.phone}
                  </p>
                  {c.address && <p className="text-xs text-slate-500 mt-1">{c.address}</p>}
                  {c.lastQuoteOrWork && <p className="text-xs text-slate-400 mt-1">{c.lastQuoteOrWork}</p>}
                </div>
                {editable && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditContact(c)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Editar contacto"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFamilyDoc('contacts', c.id)}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar contacto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <a
                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                  className="flex-1 min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  Llamar
                </a>
                {waNum.length >= 6 && (
                  <a
                    href={`https://wa.me/${waNum}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    WhatsApp
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyPhone(c.id, c.phone)}
                  className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                  title="Copiar número"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedPhoneId === c.id ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>
          );
        })}
        {visibleContacts.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full py-8 text-center">No hay contactos registrados.</p>
        )}
      </div>
    </div>
  );
};

export const TimelineAndHistoryModule: React.FC<{ mode: 'timeline' | 'history' }> = ({ mode }) => {
  const { activeFamily, authUser, members, isAdmin } = useApp();
  const { timeline, transactions, tasks, repairs, bills, createTimelineEntry, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';

  const [editingTimelineId, setEditingTimelineId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [moduleName, setModuleName] = useState('Vivienda');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const [filterModule, setFilterModule] = useState('all');
  const [filterActor, setFilterActor] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [timelineSearch, setTimelineSearch] = useState('');

  const resetTimelineForm = () => {
    setEditingTimelineId(null);
    setTitle('');
    setModuleName('Vivienda');
    setAmount('');
    setDescription('');
  };

  const startEditTimeline = (entry: TimelineEntry) => {
    setEditingTimelineId(entry.id);
    setTitle(entry.title);
    setModuleName(entry.module);
    setDate(entry.date);
    setAmount(typeof entry.amount === 'number' ? String(entry.amount) : '');
    setDescription(entry.description || '');
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingTimelineId) {
      await updateFamilyDoc('timeline', editingTimelineId, {
        title: title.trim(),
        module: moduleName.trim() || 'General',
        date,
        amount: amount.trim() ? Math.max(0, Number(amount) || 0) : deleteField(),
        description: description.trim(),
      });
      resetTimelineForm();
      return;
    }
    await createTimelineEntry({
      title: title.trim(),
      module: moduleName,
      date,
      ...(amount ? { amount: Number(amount) || 0 } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      isMilestone: true,
    });
    resetTimelineForm();
  };

  const entries = useMemo(() => {
    const q = timelineSearch.trim().toLowerCase();
    return timeline
      .filter((t) => (mode === 'timeline' ? t.isMilestone : true))
      .filter((t) => filterModule === 'all' || t.module === filterModule)
      .filter((t) => filterActor === 'all' || t.actorName === filterActor)
      .filter((t) => (!fromDate || t.date >= fromDate) && (!toDate || t.date <= toDate))
      .filter((t) => !q || `${t.title} ${t.module} ${t.actorName} ${t.description || ''}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [timeline, mode, filterModule, filterActor, fromDate, toDate, timelineSearch]);

  const moduleList = useMemo(() => Array.from(new Set(timeline.map((t) => t.module))), [timeline]);

  const handleExportTimelineCsv = () => {
    const headers = ['Fecha', 'Modulo', 'Titulo', 'Integrante', 'Monto', 'Descripcion'];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = entries.map((e) =>
      [e.date, e.module, e.title, e.actorName, typeof e.amount === 'number' ? String(e.amount) : '', e.description || '']
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexohogar-${mode}-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'timeline' ? 'Línea de Tiempo de la Casa' : 'Estadísticas e Historial Familiar'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {mode === 'timeline'
              ? 'Registro cronológico de hitos importantes: compras de bienes, reformas, reparaciones mayores y cambios del hogar.'
              : 'Resumen de actividad familiar e historial cronológico filtrable y exportable a CSV.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportTimelineCsv}
          disabled={entries.length === 0}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar CSV ({entries.length})
        </button>
      </div>

      {mode === 'history' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Movimientos financieros</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{transactions.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Tareas cumplidas</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">
              {tasks.filter((t) => t.status === 'completed').length} / {tasks.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Reparaciones registradas</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{repairs.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500">Facturas abonadas</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">
              {bills.filter((b) => b.status === 'paid').length} / {bills.length}
            </p>
          </div>
        </div>
      )}

      {(mode === 'timeline' || editingTimelineId !== null) && (
        <form
          onSubmit={handleAddMilestone}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingTimelineId ? 'Editar registro en historial' : 'Registrar hito en la línea de tiempo'}
            </h2>
            {editingTimelineId && (
              <button
                type="button"
                onClick={resetTimelineForm}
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
              placeholder="Ej: Instalación de aire acondicionado"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              value={moduleName}
              onChange={(e) => setModuleName(e.target.value)}
              placeholder="Área (Vivienda, Vehículos...)"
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
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Monto (opcional)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción o detalles del acontecimiento"
              className="flex-1 min-w-[240px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <button
              type="submit"
              className="w-full sm:w-auto justify-center min-h-[44px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              {editingTimelineId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingTimelineId ? 'Guardar cambios' : 'Guardar hito'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={timelineSearch}
              onChange={(e) => setTimelineSearch(e.target.value)}
              placeholder="Buscar registro..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={filterModule}
            onChange={(e) => setFilterModule(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todos los módulos</option>
            {moduleList.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select
            value={filterActor}
            onChange={(e) => setFilterActor(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todos los integrantes</option>
            {members.map((m) => (
              <option key={m.uid} value={m.displayName}>{m.displayName}</option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          />
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {entries.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No hay registros que coincidan con el filtro.</p>
          ) : (
            entries.map((e) => (
              <div key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-slate-400 shrink-0" />
                    {e.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono">{e.date}</span> · {e.module} · {e.actorName}
                  </p>
                  {e.description && <p className="text-xs text-slate-400 mt-1">{e.description}</p>}
                </div>
                <div className="flex items-center justify-end gap-2.5 w-full sm:w-auto">
                  {typeof e.amount === 'number' && e.amount > 0 && (
                    <span className="text-sm font-mono font-semibold tabular-nums">{formatMoney(e.amount, currency)}</span>
                  )}
                  {(isAdmin || (e.isMilestone && e.createdByUid === authUser?.uid)) && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditTimeline(e)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar registro"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFamilyDoc('timeline', e.id)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar registro"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const NotificationsModule: React.FC = () => {
  const { authUser, activeFamilyId, members, isAdmin } = useApp();
  const { notifications, bills, tasks, vehicles, assets, pets, petLogs, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } =
    useFamilyData();

  const [editingNotifId, setEditingNotifId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<FamilyNotification['severity']>('info');
  const [targetUid, setTargetUid] = useState('all');
  const [dueDate, setDueDate] = useState(todayISO());
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [scanningAlerts, setScanningAlerts] = useState(false);

  const [pushCaps, setPushCaps] = useState<PushCapabilities>({
    supported: false,
    configured: false,
    permission: 'default',
    deviceId: '',
    isIOS: false,
    isAndroid: false,
    isStandalone: false,
  });
  const [pushDevices, setPushDevices] = useState<PushDeviceRecord[]>([]);
  const [pushChecking, setPushChecking] = useState(true);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushTesting, setPushTesting] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const uid = authUser?.uid || '';

  const refreshPushState = async () => {
    setPushChecking(true);
    try {
      const caps = await checkPushCapabilities();
      setPushCaps(caps);
      if (uid) {
        try {
          const list = await getMyPushDevices(uid);
          setPushDevices(list);
        } catch {
          setPushDevices([]);
        }
      }
    } finally {
      setPushChecking(false);
    }
  };

  useEffect(() => {
    void refreshPushState();
  }, [uid]);

  const currentDeviceEnabled = useMemo(
    () => pushDevices.some((d) => d.isCurrentDevice && d.enabled),
    [pushDevices]
  );

  const handleEnablePush = async () => {
    if (!uid) return;
    setPushLoading(true);
    setPushFeedback(null);
    try {
      const res = await registerDevicePushToken(uid);
      await refreshPushState();
      setPushFeedback({
        type: 'ok',
        text: `Alertas push activadas y sincronizadas en este dispositivo (${res.deviceLabel}).`,
      });
    } catch (err) {
      setPushFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudieron activar las notificaciones push.',
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
    if (!uid) return;
    setPushLoading(true);
    setPushFeedback(null);
    try {
      await disableDevicePushToken(uid);
      await refreshPushState();
      setPushFeedback({
        type: 'ok',
        text: 'Alertas push desactivadas en este dispositivo.',
      });
    } catch (err) {
      setPushFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudieron desactivar las notificaciones push.',
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleRemoveDevice = async (deviceDocId: string) => {
    if (!uid) return;
    setPushLoading(true);
    setPushFeedback(null);
    try {
      await removePushDeviceById(uid, deviceDocId);
      await refreshPushState();
    } catch (err) {
      setPushFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo quitar el dispositivo.',
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleSendTestPush = async () => {
    if (!activeFamilyId) return;
    setPushTesting(true);
    setPushFeedback(null);
    const result = await sendFamilyPushNotification({
      familyId: activeFamilyId,
      title: 'Prueba de NexoHogar',
      message: 'Las alertas push en segundo plano están funcionando correctamente en tu dispositivo.',
      targetUid: uid,
      moduleKey: 'notifications',
      url: '/?module=notifications',
      isTest: true,
    });
    setPushTesting(false);
    if (result.ok && result.sent > 0) {
      setPushFeedback({
        type: 'ok',
        text: `Notificación de prueba enviada a ${result.sent} dispositivo(s)${
          result.failed ? ` (${result.failed} token antiguo depurado)` : ''
        }.`,
      });
      await refreshPushState();
    } else if (result.ok && result.devices === 0) {
      setPushFeedback({
        type: 'err',
        text: 'No hay dispositivos registrados con push activo para tu cuenta. Toca "Re-sincronizar" o activa las alertas en el celular.',
      });
    } else {
      setPushFeedback({
        type: 'err',
        text: result.error || result.warning || 'No se pudo enviar la notificación de prueba.',
      });
    }
  };

  const unreadList = useMemo(
    () => notifications.filter((n) => !n.readBy.includes(uid)),
    [notifications, uid]
  );

  const handleMarkAllRead = async () => {
    if (!uid || unreadList.length === 0) return;
    await Promise.all(
      unreadList.map((n) =>
        updateFamilyDoc('notifications', n.id, {
          readBy: Array.from(new Set([...n.readBy, uid])),
        })
      )
    );
  };

  const handleClearRead = async () => {
    const deletableRead = notifications.filter(
      (n) => n.readBy.includes(uid) && (isAdmin || n.createdByUid === uid)
    );
    await Promise.all(deletableRead.map((n) => deleteFamilyDoc('notifications', n.id)));
  };

  const handleScanUpcomingAlerts = async () => {
    if (scanningAlerts) return;
    setScanningAlerts(true);
    const today = todayISO();
    const soonDate = new Date();
    soonDate.setDate(soonDate.getDate() + 14);
    const soonIso = soonDate.toISOString().slice(0, 10);
    const existingTitles = new Set(notifications.map((n) => n.title.toLowerCase()));
    let created = 0;

    try {
      for (const b of bills) {
        if (b.status !== 'paid' && b.dueDate <= soonIso) {
          const alertTitle = `Factura por vencer: ${b.serviceName}`;
          if (!existingTitles.has(alertTitle.toLowerCase())) {
            await createFamilyDoc(
              'notifications',
              {
                title: alertTitle,
                message: `${b.company} vence el ${b.dueDate}`,
                module: 'Facturas',
                severity: b.dueDate < today ? 'urgent' : 'warning',
                targetUid: 'all',
                dueDate: b.dueDate,
                readBy: [],
              },
              'ntf'
            );
            existingTitles.add(alertTitle.toLowerCase());
            created += 1;
          }
        }
      }
      for (const t of tasks) {
        if (t.status !== 'completed' && t.dueDate < today) {
          const alertTitle = `Tarea atrasada: ${t.title}`;
          if (!existingTitles.has(alertTitle.toLowerCase())) {
            await createFamilyDoc(
              'notifications',
              {
                title: alertTitle,
                message: `Asignada a ${t.assigneeName} (vencía ${t.dueDate})`,
                module: t.area === 'garden' ? 'Jardín' : 'Hogar',
                severity: t.priority === 'high' ? 'urgent' : 'warning',
                targetUid: 'all',
                dueDate: t.dueDate,
                readBy: [],
              },
              'ntf'
            );
            existingTitles.add(alertTitle.toLowerCase());
            created += 1;
          }
        }
      }
      for (const v of vehicles) {
        const checks = [
          { label: 'Seguro', date: v.insuranceExpiry },
          { label: 'VTV / Revisión', date: v.vtvExpiry },
          { label: 'Patente', date: v.taxExpiry },
        ];
        for (const c of checks) {
          if (c.date && c.date <= soonIso) {
            const alertTitle = `${c.label} ${v.make} ${v.model}`;
            if (!existingTitles.has(alertTitle.toLowerCase())) {
              await createFamilyDoc(
                'notifications',
                {
                  title: alertTitle,
                  message: `Patente ${v.plate} · Vence el ${c.date}`,
                  module: 'Vehículos',
                  severity: c.date < today ? 'urgent' : 'warning',
                  targetUid: 'all',
                  dueDate: c.date,
                  readBy: [],
                },
                'ntf'
              );
              existingTitles.add(alertTitle.toLowerCase());
              created += 1;
            }
          }
        }
      }
      for (const a of assets) {
        if (a.warrantyExpiry && a.warrantyExpiry >= today && a.warrantyExpiry <= soonIso) {
          const alertTitle = `Garantía próxima a vencer: ${a.name}`;
          if (!existingTitles.has(alertTitle.toLowerCase())) {
            await createFamilyDoc(
              'notifications',
              {
                title: alertTitle,
                message: `${a.brand ? `${a.brand} ${a.model}`.trim() : a.category} · Vence ${a.warrantyExpiry}`,
                module: 'Garantías',
                severity: 'info',
                targetUid: 'all',
                dueDate: a.warrantyExpiry,
                readBy: [],
              },
              'ntf'
            );
            existingTitles.add(alertTitle.toLowerCase());
            created += 1;
          }
        }
      }
      for (const log of petLogs) {
        if (log.nextDueDate && log.nextDueDate <= soonIso) {
          const pet = pets.find((p) => p.id === log.petId);
          const alertTitle = `Mascota (${pet?.name || 'Mascota'}): ${log.title}`;
          if (!existingTitles.has(alertTitle.toLowerCase())) {
            await createFamilyDoc(
              'notifications',
              {
                title: alertTitle,
                message: `Control o vacuna programado para ${log.nextDueDate}`,
                module: 'Mascotas',
                severity: log.nextDueDate < today ? 'urgent' : 'info',
                targetUid: 'all',
                dueDate: log.nextDueDate,
                readBy: [],
              },
              'ntf'
            );
            existingTitles.add(alertTitle.toLowerCase());
            created += 1;
          }
        }
      }

      setPushFeedback({
        type: 'ok',
        text:
          created > 0
            ? `Se generaron ${created} aviso(s) automático(s) de vencimientos próximos.`
            : 'Todo al día: no hay vencimientos nuevos sin avisar en los próximos 14 días.',
      });
    } finally {
      setScanningAlerts(false);
    }
  };

  const visible = notifications
    .filter((n) => (filterMode === 'unread' ? !n.readBy.includes(uid) : true))
    .sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));

  const resetNotifForm = () => {
    setEditingNotifId(null);
    setTitle('');
    setMessage('');
    setSeverity('info');
    setTargetUid('all');
  };

  const startEditNotif = (n: FamilyNotification) => {
    setEditingNotifId(n.id);
    setTitle(n.title);
    setMessage(n.message);
    setSeverity(n.severity);
    setTargetUid(n.targetUid);
    setDueDate(n.dueDate || '');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    if (editingNotifId) {
      await updateFamilyDoc('notifications', editingNotifId, {
        title: title.trim(),
        message: message.trim(),
        severity,
        targetUid,
        dueDate: dueDate || '',
      });
      resetNotifForm();
      return;
    }
    await createFamilyDoc(
      'notifications',
      {
        title: title.trim(),
        message: message.trim(),
        module: 'Recordatorio',
        severity,
        targetUid,
        ...(dueDate ? { dueDate } : {}),
        readBy: [],
      },
      'ntf'
    );
    resetNotifForm();
  };

  const markAsRead = async (n: FamilyNotification) => {
    if (!uid || n.readBy.includes(uid)) return;
    await updateFamilyDoc('notifications', n.id, {
      readBy: [...n.readBy, uid],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Centro de Notificaciones y Recordatorios</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Alertas familiares, avisos push en celular/PC y detección automática de vencimientos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={scanningAlerts}
            onClick={() => void handleScanUpcomingAlerts()}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 accent-text" />
            {scanningAlerts ? 'Revisando...' : 'Detectar vencimientos'}
          </button>
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 flex-1 sm:flex-none">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium ${filterMode === 'all' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Todas ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium ${filterMode === 'unread' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              No leídas ({unreadList.length})
            </button>
          </div>
        </div>
      </div>

      {/* Alertas Push en segundo plano (FCM Web Push) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <BellRing className="w-4 h-4 accent-text" />
              Alertas Push en segundo plano (Celular / PC)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recibe avisos familiares en la barra del sistema o pantalla bloqueada incluso con la aplicación cerrada.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {currentDeviceEnabled ? (
              <>
                <button
                  type="button"
                  disabled={pushLoading}
                  onClick={() => void handleEnablePush()}
                  className="flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  title="Renovar token push de este dispositivo"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pushLoading ? 'animate-spin' : ''}`} />
                  Re-sincronizar
                </button>
                <button
                  type="button"
                  disabled={pushTesting}
                  onClick={handleSendTestPush}
                  className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {pushTesting ? 'Enviando...' : 'Enviar prueba push'}
                </button>
                <button
                  type="button"
                  disabled={pushLoading}
                  onClick={handleDisablePush}
                  className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  Desactivar aquí
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={pushLoading || !pushCaps.supported || !pushCaps.configured}
                onClick={handleEnablePush}
                className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {pushLoading ? 'Activando...' : 'Activar alertas en este dispositivo'}
              </button>
            )}
          </div>
        </div>

        {!pushChecking && !pushCaps.configured && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Falta configurar la variable <code className="font-mono font-semibold">VITE_FIREBASE_VAPID_KEY</code> en este entorno (y redesplegar si estás en Vercel).
            </span>
            <button
              type="button"
              onClick={() => void refreshPushState()}
              className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
            >
              Volver a comprobar
            </button>
          </div>
        )}

        {pushCaps.configured && pushCaps.isIOS && !pushCaps.isStandalone && (
          <div className="rounded-xl border border-sky-200 dark:border-sky-900/50 bg-sky-50 dark:bg-sky-950/30 px-3.5 py-2.5 text-xs text-sky-900 dark:text-sky-200">
            En iPhone/iPad, Apple exige instalar la app primero: abre en Safari → botón <strong>Compartir</strong> → <strong>"Agregar a pantalla de inicio"</strong> y abre NexoHogar desde ese ícono para activar notificaciones push.
          </div>
        )}

        {pushCaps.configured && !pushCaps.supported && !(pushCaps.isIOS && !pushCaps.isStandalone) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            Este navegador no admite Web Push en segundo plano (usa Chrome/Edge actualizado en Android o Safari 16.4+ como app instalada en iOS).
          </div>
        )}

        {pushCaps.isAndroid && currentDeviceEnabled && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-[11px] text-slate-500 dark:text-slate-400">
            Consejo Android: si no llegan con la pantalla bloqueada, toca <strong>Re-sincronizar</strong> desde el celular y verifica en Ajustes del sistema → Aplicaciones → Chrome/NexoHogar que la batería esté en "Sin restricciones".
          </div>
        )}

        {pushCaps.permission === 'denied' && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            Bloqueaste las notificaciones para este sitio en el navegador. Habilítalas desde el candado de la barra de direcciones y vuelve a intentar.
          </div>
        )}

        {pushFeedback && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs border ${
              pushFeedback.type === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {pushFeedback.text}
          </div>
        )}

        {pushDevices.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Tus dispositivos vinculados ({pushDevices.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {pushDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                      {dev.deviceLabel}
                      {dev.isCurrentDevice ? ' · Este equipo' : ''}
                    </p>
                    <p className="text-[11px] text-slate-400">{dev.enabled ? 'Push activo' : 'Pausado'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDevice(dev.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                    title="Quitar dispositivo"
                    aria-label="Quitar dispositivo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {editingNotifId ? 'Editar recordatorio o aviso' : 'Programar recordatorio o aviso'}
          </h2>
          {editingNotifId && (
            <button
              type="button"
              onClick={resetNotifForm}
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
            placeholder="Título del aviso"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
          <select
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="all">Para toda la familia</option>
            {members.map((m) => (
              <option key={m.uid} value={m.uid}>Para {m.displayName}</option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as FamilyNotification['severity'])}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="info">Informativo</option>
            <option value="warning">Importante</option>
            <option value="urgent">Urgente</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Mensaje del recordatorio..."
            className="flex-1 min-w-[240px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
          <button
            type="submit"
            className="w-full sm:w-auto justify-center min-h-[44px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            {editingNotifId ? <CheckCircle2 className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            {editingNotifId ? 'Guardar cambios' : 'Crear aviso'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        {notifications.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-500">
              Mostrando <span className="font-mono tabular-nums">{visible.length}</span> aviso(s)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {unreadList.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Marcar todas leídas
                </button>
              )}
              {notifications.some((n) => n.readBy.includes(uid) && (isAdmin || n.createdByUid === uid)) && (
                <button
                  type="button"
                  onClick={() => void handleClearRead()}
                  className="min-h-[34px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpiar leídas
                </button>
              )}
            </div>
          </div>
        )}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {visible.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No hay notificaciones pendientes.</p>
        ) : (
          visible.map((n) => {
            const isRead = n.readBy.includes(uid);
            return (
              <div key={n.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-sm font-medium ${isRead ? 'text-slate-500' : 'text-slate-900 dark:text-white'}`}>
                    {n.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {n.severity === 'urgent' ? 'Urgente' : n.severity === 'warning' ? 'Importante' : 'Info'}
                    {n.dueDate ? ` · ${n.dueDate}` : ''}
                    {' · '}
                    {isRead ? 'Leída' : 'Sin leer'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => markAsRead(n)}
                      className="px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Marcar leída
                    </button>
                  )}
                  {(isAdmin || n.createdByUid === uid) && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditNotif(n)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar aviso"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFamilyDoc('notifications', n.id)}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar aviso"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        </div>
      </div>
    </div>
  );
};
