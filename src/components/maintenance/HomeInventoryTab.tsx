import React, { useEffect, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  CalendarClock,
  Copy,
  Check,
  History,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, todayISO, type HomeAsset } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import {
  ASSET_STATUS_META,
  HOME_INVENTORY_CATEGORIES,
  addDaysISO,
  addYearsISO,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  externalOpenCreate?: number;
  onNotify: (msg: string) => void;
  onOpenHistoryForAsset: (assetId: string) => void;
  onCreateRepairForAsset: (asset: HomeAsset) => void;
  onCreatePlanForAsset: (asset: HomeAsset) => void;
}

export const HomeInventoryTab: React.FC<Props> = ({
  editable,
  externalOpenCreate = 0,
  onNotify,
  onOpenHistoryForAsset,
  onCreateRepairForAsset,
  onCreatePlanForAsset,
}) => {
  const { activeFamily } = useApp();
  const { assets, repairs, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | HomeAsset['status']>('all');

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Electrodomésticos');
  const [location, setLocation] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [installDate, setInstallDate] = useState(today);
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState<HomeAsset['status']>('operational');
  const [description, setDescription] = useState('');
  const [providerName, setProviderName] = useState('');
  const [warrantyExpiry, setWarrantyExpiry] = useState('');
  const [returnDeadline, setReturnDeadline] = useState('');
  const [notes, setNotes] = useState('');
  const [photoAttachmentId, setPhotoAttachmentId] = useState<string | undefined>(undefined);
  const [manualAttachmentId, setManualAttachmentId] = useState<string | undefined>(undefined);
  const [certificateAttachmentId, setCertificateAttachmentId] = useState<string | undefined>(undefined);
  const [extraDocIds, setExtraDocIds] = useState<string[]>([]);
  const [pendingExtraDocId, setPendingExtraDocId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (externalOpenCreate > 0 && editable) {
      resetForm(false);
      setShowForm(true);
    }
  }, [externalOpenCreate, editable]);

  const resetForm = (close = false) => {
    setEditingId(null);
    setName('');
    setCategory('Electrodomésticos');
    setLocation('');
    setBrand('');
    setModel('');
    setSerialNumber('');
    setInstallDate(today);
    setPurchaseDate(today);
    setPrice('');
    setStatus('operational');
    setDescription('');
    setProviderName('');
    setWarrantyExpiry('');
    setReturnDeadline('');
    setNotes('');
    setPhotoAttachmentId(undefined);
    setManualAttachmentId(undefined);
    setCertificateAttachmentId(undefined);
    setExtraDocIds([]);
    setPendingExtraDocId(undefined);
    if (close) setShowForm(false);
  };

  const openEdit = (a: HomeAsset) => {
    setEditingId(a.id);
    setName(a.name);
    setCategory(a.category || 'Otros');
    setLocation(a.location || '');
    setBrand(a.brand || '');
    setModel(a.model || '');
    setSerialNumber(a.serialNumber || '');
    setInstallDate(a.installDate || a.purchaseDate || '');
    setPurchaseDate(a.purchaseDate || '');
    setPrice(a.price ? String(a.price) : '');
    setStatus(a.status);
    setDescription(a.description || '');
    setProviderName(a.providerName || '');
    setWarrantyExpiry(a.warrantyExpiry || '');
    setReturnDeadline(a.returnDeadline || '');
    setNotes(a.notes || '');
    setPhotoAttachmentId(a.photoAttachmentId);
    setManualAttachmentId(a.manualAttachmentId);
    setCertificateAttachmentId(a.certificateAttachmentId);
    setExtraDocIds(a.documentAttachmentIds || []);
    setPendingExtraDocId(undefined);
    setShowForm(true);
  };

  const allCategoryOptions = useMemo(() => {
    const set = new Set<string>(HOME_INVENTORY_CATEGORIES);
    assets.forEach((a) => {
      if (a.category) set.add(a.category);
    });
    return Array.from(set);
  }, [assets]);

  const repairStatsByAsset = useMemo(() => {
    const m = new Map<string, { count: number; total: number }>();
    for (const r of repairs) {
      if (!r.targetId) continue;
      const cur = m.get(r.targetId) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += r.cost || 0;
      m.set(r.targetId, cur);
    }
    return m;
  }, [repairs]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => (categoryFilter === 'all' ? true : a.category === categoryFilter))
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) =>
        q
          ? `${a.name} ${a.category} ${a.location || ''} ${a.brand} ${a.model} ${a.serialNumber || ''} ${a.description || ''} ${a.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assets, categoryFilter, statusFilter, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const docsList = extraDocIds.slice(0, 8);
    if (editingId) {
      await updateFamilyDoc('assets', editingId, {
        name: name.trim().slice(0, 120),
        category: category.slice(0, 60),
        location: location.trim() ? location.trim().slice(0, 100) : deleteField(),
        brand: (brand.trim() || 'Genérica').slice(0, 80),
        model: (model.trim() || 'Estándar').slice(0, 80),
        serialNumber: serialNumber.trim() ? serialNumber.trim().slice(0, 80) : deleteField(),
        installDate: installDate ? installDate : deleteField(),
        purchaseDate: purchaseDate ? purchaseDate : deleteField(),
        price: Math.max(0, Number(price) || 0),
        status,
        description: description.trim() ? description.trim().slice(0, 500) : deleteField(),
        providerName: providerName.trim() ? providerName.trim().slice(0, 100) : deleteField(),
        warrantyExpiry: warrantyExpiry ? warrantyExpiry : deleteField(),
        returnDeadline: returnDeadline ? returnDeadline : deleteField(),
        photoAttachmentId: photoAttachmentId || deleteField(),
        manualAttachmentId: manualAttachmentId || deleteField(),
        certificateAttachmentId: certificateAttachmentId || deleteField(),
        documentAttachmentIds: docsList.length > 0 ? docsList : deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 500) : deleteField(),
      });
      onNotify(`Elemento "${name.trim()}" actualizado en el inventario del hogar.`);
    } else {
      await createFamilyDoc(
        'assets',
        {
          name: name.trim().slice(0, 120),
          category: category.slice(0, 60),
          ...(location.trim() ? { location: location.trim().slice(0, 100) } : {}),
          brand: (brand.trim() || 'Genérica').slice(0, 80),
          model: (model.trim() || 'Estándar').slice(0, 80),
          ...(serialNumber.trim() ? { serialNumber: serialNumber.trim().slice(0, 80) } : {}),
          ...(installDate ? { installDate } : {}),
          ...(purchaseDate ? { purchaseDate } : {}),
          price: Math.max(0, Number(price) || 0),
          status,
          ...(description.trim() ? { description: description.trim().slice(0, 500) } : {}),
          ...(providerName.trim() ? { providerName: providerName.trim().slice(0, 100) } : {}),
          ...(warrantyExpiry ? { warrantyExpiry } : {}),
          ...(returnDeadline ? { returnDeadline } : {}),
          ...(photoAttachmentId ? { photoAttachmentId } : {}),
          ...(manualAttachmentId ? { manualAttachmentId } : {}),
          ...(certificateAttachmentId ? { certificateAttachmentId } : {}),
          ...(docsList.length > 0 ? { documentAttachmentIds: docsList } : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
        },
        'ast',
        { title: `Inventario hogar: ${name.trim()}`, module: 'Mantenimiento' }
      );
      onNotify(`Elemento "${name.trim()}" agregado al inventario del hogar.`);
    }
    resetForm(true);
  };

  const handleCopySerial = async (id: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify(`Serie / Referencia: ${val}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, ubicación, marca, serie..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="all">Todas las categorías ({assets.length})</option>
            {allCategoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | HomeAsset['status'])}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="all">Todos los estados</option>
            {Object.entries(ASSET_STATUS_META).map(([k, meta]) => (
              <option key={k} value={k}>
                {meta.label}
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
            {showForm && !editingId ? 'Cerrar formulario' : 'Nuevo elemento'}
          </button>
        )}
      </div>

      {/* Create / Edit Form */}
      {editable && showForm && (
        <form onSubmit={handleSave} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar elemento del inventario' : 'Registrar nuevo elemento de la vivienda'}
            </h3>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Aire Inverter Living, Tablero Seccional"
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
                {allCategoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ubicación en la vivienda</label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Cocina, Lavadero, Planta Alta..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HomeAsset['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(ASSET_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Marca</label>
              <input
                type="text"
                maxLength={80}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="LG, Samsung, Rheem..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Modelo</label>
              <input
                type="text"
                maxLength={80}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Código o línea"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">N° de serie / referencia</label>
              <input
                type="text"
                maxLength={80}
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Valor ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha instalación / compra</label>
              <input
                type="date"
                value={installDate}
                onChange={(e) => {
                  setInstallDate(e.target.value);
                  if (!purchaseDate) setPurchaseDate(e.target.value);
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha factura compra</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Vencimiento garantía</label>
                <div className="flex gap-1">
                  {[1, 2, 3].map((yrs) => (
                    <button
                      key={yrs}
                      type="button"
                      onClick={() => setWarrantyExpiry(addYearsISO(purchaseDate || today, yrs))}
                      className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                    >
                      +{yrs}a
                    </button>
                  ))}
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

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Descripción técnica / características</label>
              <input
                type="text"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Capacidad, potencia, medidas, tipo de llave o filtro..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Comercio / Instalador</label>
              <input
                type="text"
                maxLength={100}
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder="Tienda o técnico"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Observaciones</label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas útiles de mantenimiento"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          {/* Photography & Attached Documents */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <AttachmentField
              attachmentId={photoAttachmentId}
              onChange={setPhotoAttachmentId}
              label="Fotografía del elemento / factura"
              compact
            />
            <AttachmentField
              attachmentId={manualAttachmentId}
              onChange={setManualAttachmentId}
              label="Manual de usuario (PDF/Foto)"
              compact
            />
            <AttachmentField
              attachmentId={certificateAttachmentId}
              onChange={setCertificateAttachmentId}
              label="Certificado / Plano / Póliza"
              compact
            />
          </div>

          {/* Additional Documents Array (up to 8) */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">
              Documentos adicionales ({extraDocIds.length}/8):
            </span>
            {extraDocIds.map((docId, idx) => (
              <div key={docId} className="inline-flex items-center gap-1">
                <AttachmentPreviewButton
                  attachmentId={docId}
                  label={`Doc ${idx + 1}`}
                  compact
                />
                <button
                  type="button"
                  onClick={() => setExtraDocIds((prev) => prev.filter((d) => d !== docId))}
                  className="p-1 text-slate-400 hover:text-rose-500"
                  title="Quitar documento"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {extraDocIds.length < 8 && (
              <AttachmentField
                attachmentId={pendingExtraDocId}
                onChange={(newId) => {
                  if (newId && !extraDocIds.includes(newId)) {
                    setExtraDocIds((prev) => [...prev, newId].slice(0, 8));
                  }
                  setPendingExtraDocId(undefined);
                }}
                label="Agregar documento"
                compact
              />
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
              {editingId ? 'Guardar cambios' : 'Registrar en inventario'}
            </button>
          </div>
        </form>
      )}

      {/* Inventory Grid */}
      {filteredAssets.length === 0 ? (
        <div className="ui-surface-card rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No se encontraron elementos con estos filtros.
          </p>
          <p className="text-xs text-slate-500">
            Registra electrodomésticos, tableros eléctricos, aberturas, griferías, techos o equipos de climatización.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAssets.map((a) => {
            const st = ASSET_STATUS_META[a.status];
            const repStats = repairStatsByAsset.get(a.id);
            const docsCount =
              (a.photoAttachmentId ? 1 : 0) +
              (a.manualAttachmentId ? 1 : 0) +
              (a.certificateAttachmentId ? 1 : 0) +
              (a.documentAttachmentIds?.length || 0);

            return (
              <div key={a.id} className="ui-surface-card rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {a.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {a.category} · {a.brand} {a.model}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${st.toneClass}`}>
                      {st.label}
                    </span>
                  </div>

                  {a.location && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{a.location}</span>
                    </p>
                  )}

                  {a.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {a.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                    {(a.installDate || a.purchaseDate) && (
                      <span>Instalado/Compra: {a.installDate || a.purchaseDate}</span>
                    )}
                    {a.price > 0 && <span>Valor: {formatMoney(a.price, currency)}</span>}
                    {a.warrantyExpiry && <span>Garantía: {a.warrantyExpiry}</span>}
                    {repStats && (
                      <span>
                        {repStats.count} interv. ({formatMoney(repStats.total, currency)})
                      </span>
                    )}
                    {docsCount > 0 && <span>{docsCount} archivo(s)</span>}
                  </div>

                  {a.serialNumber && (
                    <button
                      type="button"
                      onClick={() => handleCopySerial(a.id, a.serialNumber!)}
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {copiedId === a.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Serie: {a.serialNumber}
                    </button>
                  )}

                  {a.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-2">
                      {a.notes}
                    </p>
                  )}
                </div>

                {/* Attachments + Actions */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {a.photoAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={a.photoAttachmentId}
                        label="Foto"
                        title={`Foto — ${a.name}`}
                        compact
                      />
                    )}
                    {a.manualAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={a.manualAttachmentId}
                        label="Manual"
                        title={`Manual — ${a.name}`}
                        compact
                      />
                    )}
                    {a.certificateAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={a.certificateAttachmentId}
                        label="Póliza / Cert."
                        title={`Documento — ${a.name}`}
                        compact
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenHistoryForAsset(a.id)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <History className="w-3.5 h-3.5 accent-text" /> Historial
                    </button>
                  </div>

                  {editable && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onCreatePlanForAsset(a)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30"
                        >
                          <CalendarClock className="w-3.5 h-3.5" /> Preventivo
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateRepairForAsset(a)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30"
                        >
                          <Wrench className="w-3.5 h-3.5" /> Avería
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === a.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteFamilyDoc('assets', a.id);
                                setConfirmDeleteId(null);
                                onNotify(`"${a.name}" eliminado del inventario.`);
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
                            onClick={() => setConfirmDeleteId(a.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
