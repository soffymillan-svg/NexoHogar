import React, { useCallback, useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertCircle,
  Download,
  Layers,
  MapPin,
  Pencil,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  INVENTORY_CATEGORIES,
  todayISO,
  type InventoryItem,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

export { ShoppingModule } from './ShoppingModule';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}


const INVENTORY_LOCATION_SUGGESTIONS = [
  'Despensa',
  'Heladera',
  'Freezer',
  'Lavadero',
  'Baño',
  'Botiquín',
  'Garage / Depósito',
  'Jardín / Galpón',
];

function diffDaysInvISO(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const tMs = Date.UTC(ty || 1970, (tm || 1) - 1, td || 1);
  const bMs = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((tMs - bMs) / 86400000);
}

function addDaysInvISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function invConditionLabel(cond: InventoryItem['condition']): string {
  if (cond === 'optimal') return 'Óptimo';
  if (cond === 'low') return 'Stock bajo';
  if (cond === 'missing') return 'Faltante';
  if (cond === 'expired') return 'Vencido';
  return 'Dañado';
}

export const InventoryModule: React.FC = () => {
  const { canWrite, currentMember } = useApp();
  const { inventory, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState('all');
  const [locFilter, setLocFilter] = useState('all');
  const [invView, setInvView] = useState<'list' | 'grouped'>('list');
  const [invSearch, setInvSearch] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState<'all' | 'alerts' | 'expiring_soon' | 'optimal'>('all');
  const [invMsg, setInvMsg] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(INVENTORY_CATEGORIES[0]);
  const [qty, setQty] = useState('1');
  const [minStock, setMinStock] = useState('1');
  const [unit, setUnit] = useState('u');
  const [location, setLocation] = useState('Despensa');
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [expiryDate, setExpiryDate] = useState('');
  const [condition, setCondition] = useState<InventoryItem['condition']>('optimal');
  const [invNotes, setInvNotes] = useState('');
  const [invAttachmentId, setInvAttachmentId] = useState<string | undefined>(undefined);

  const editable = canWrite('inventory');
  const canSyncShopping = canWrite('shopping');
  const today = todayISO();
  const soonWindow = addDaysInvISO(today, 15);

  const isExpiringOrExpired = useCallback(
    (i: InventoryItem) =>
      i.condition === 'expired' || Boolean(i.expiryDate && i.expiryDate <= soonWindow),
    [soonWindow]
  );

  const isAlertItem = useCallback(
    (i: InventoryItem) =>
      i.quantity <= i.minStock ||
      i.condition === 'missing' ||
      i.condition === 'expired' ||
      i.condition === 'damaged' ||
      Boolean(i.expiryDate && i.expiryDate <= today),
    [today]
  );

  const distinctLocations = useMemo(() => {
    const set = new Set<string>();
    for (const item of inventory) {
      const loc = (item.location || '').trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [inventory]);

  const invKpis = useMemo(() => {
    const totalItems = inventory.length;
    const totalUnits = round2(inventory.reduce((s, i) => s + (i.quantity || 0), 0));
    const lowOrMissing = inventory.filter((i) => i.quantity <= i.minStock || i.condition === 'missing').length;
    const expiringSoonCount = inventory.filter((i) => isExpiringOrExpired(i)).length;
    const expiredCount = inventory.filter(
      (i) => i.condition === 'expired' || (Boolean(i.expiryDate) && i.expiryDate! < today)
    ).length;
    const due7Count = inventory.filter((i) => {
      if (!i.expiryDate) return false;
      const d = diffDaysInvISO(i.expiryDate, today);
      return d >= 0 && d <= 7;
    }).length;
    const botiquinCount = inventory.filter((i) => i.category === 'Botiquín y Farmacia').length;
    return {
      totalItems,
      totalUnits,
      lowOrMissing,
      expiringSoonCount,
      expiredCount,
      due7Count,
      botiquinCount,
      locationsCount: distinctLocations.length,
    };
  }, [inventory, distinctLocations.length, isExpiringOrExpired, today]);

  const filtered = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventory
      .filter((i) => (catFilter === 'all' ? true : i.category === catFilter))
      .filter((i) => (locFilter === 'all' ? true : i.location === locFilter))
      .filter((i) => {
        if (invStatusFilter === 'alerts') return isAlertItem(i);
        if (invStatusFilter === 'expiring_soon') return isExpiringOrExpired(i);
        if (invStatusFilter === 'optimal') return !isAlertItem(i) && !isExpiringOrExpired(i);
        return true;
      })
      .filter((i) => (q ? `${i.name} ${i.location} ${i.category} ${i.notes || ''}`.toLowerCase().includes(q) : true));
  }, [inventory, catFilter, locFilter, invStatusFilter, invSearch, isAlertItem, isExpiringOrExpired]);

  const groupedByLocation = useMemo(() => {
    const map = new Map<string, InventoryItem[]>();
    for (const item of filtered) {
      const loc = (item.location || 'Sin ubicación').trim();
      const arr = map.get(loc) || [];
      arr.push(item);
      map.set(loc, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  const alerts = useMemo(() => inventory.filter((i) => isAlertItem(i)), [inventory, isAlertItem]);

  const handleSendOneToShopping = async (al: InventoryItem) => {
    if (!canSyncShopping) return;
    const needed = Math.max(1, Math.ceil(al.minStock - al.quantity + 1));
    await createFamilyDoc(
      'shoppingItems',
      {
        listId: 'general',
        name: al.name.slice(0, 100),
        quantity: `${needed} ${al.unit}`.slice(0, 40),
        qtyCount: needed,
        estimatedPrice: 0,
        category: al.category === 'Limpieza' ? 'Limpieza' : 'Supermercado',
        assigneeName: currentMember?.displayName || 'Familia',
        checked: false,
      },
      'si'
    );
    setInvMsg(`"${al.name}" (${needed} ${al.unit}) agregado a la Lista de Compras.`);
  };

  const exportInventoryCsv = () => {
    const header = ['Artículo', 'Categoría', 'Ubicación', 'Cantidad', 'Unidad', 'StockMín', 'Estado', 'Compra', 'Vencimiento', 'Notas'];
    const lines = filtered.map((i) =>
      [i.name, i.category, i.location, i.quantity, i.unit, i.minStock, invConditionLabel(i.condition), i.purchaseDate || '', i.expiryDate || '', i.notes || '']
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([`\ufeff${[header.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventario_${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetInvForm = () => {
    setEditingInvId(null);
    setName('');
    setCategory(INVENTORY_CATEGORIES[0]);
    setQty('1');
    setMinStock('1');
    setUnit('u');
    setLocation('Despensa');
    setPurchaseDate(today);
    setExpiryDate('');
    setCondition('optimal');
    setInvNotes('');
    setInvAttachmentId(undefined);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const qVal = Math.max(0, Number(qty) || 0);
    const mVal = Math.max(0, Number(minStock) || 0);
    const cond = editingInvId
      ? condition
      : qVal === 0
      ? 'missing'
      : qVal <= mVal
      ? 'low'
      : 'optimal';
    if (editingInvId) {
      await updateFamilyDoc('inventory', editingInvId, {
        name: name.trim().slice(0, 120),
        category,
        quantity: qVal,
        minStock: mVal,
        unit: (unit.trim() || 'u').slice(0, 30),
        location: (location.trim() || 'Hogar').slice(0, 80),
        purchaseDate: purchaseDate || '',
        expiryDate: expiryDate || '',
        condition: cond,
        notes: invNotes.trim().slice(0, 400),
        attachmentId: invAttachmentId ? invAttachmentId : deleteField(),
      });
      setInvMsg(`Artículo "${name.trim()}" actualizado.`);
    } else {
      await createFamilyDoc('inventory', {
        name: name.trim().slice(0, 120),
        category,
        quantity: qVal,
        minStock: mVal,
        unit: (unit.trim() || 'u').slice(0, 30),
        location: (location.trim() || 'Hogar').slice(0, 80),
        purchaseDate,
        ...(expiryDate ? { expiryDate } : {}),
        condition: cond,
        ...(invNotes.trim() ? { notes: invNotes.trim().slice(0, 400) } : {}),
        ...(invAttachmentId ? { attachmentId: invAttachmentId } : {}),
      }, 'inv');
      setInvMsg(`"${name.trim()}" registrado en ${location.trim() || 'Hogar'}.`);
    }
    resetInvForm();
  };

  const startEditInv = (item: InventoryItem) => {
    setEditingInvId(item.id);
    setName(item.name);
    setCategory(item.category);
    setQty(String(item.quantity));
    setMinStock(String(item.minStock));
    setUnit(item.unit);
    setLocation(item.location);
    setPurchaseDate(item.purchaseDate || today);
    setExpiryDate(item.expiryDate || '');
    setCondition(item.condition);
    setInvNotes(item.notes || '');
    setInvAttachmentId(item.attachmentId);
  };

  const renderExpiryTag = (item: InventoryItem) => {
    if (!item.expiryDate) return null;
    const days = diffDaysInvISO(item.expiryDate, today);
    return (
      <span
        className={`tabular-nums ${
          days < 0
            ? 'text-rose-600 dark:text-rose-400 font-semibold'
            : days <= 15
            ? 'text-amber-600 dark:text-amber-400 font-medium'
            : 'text-slate-500'
        }`}
      >
        Vence: {item.expiryDate}{' '}
        {days < 0 ? `(vencido hace ${Math.abs(days)}d)` : days === 0 ? '(hoy)' : days <= 15 ? `(en ${days}d)` : ''}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Inventario Familiar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Existencias por ubicación, control de stock mínimo, alertas de vencimiento y reposición directa a Lista de Compras.
          </p>
        </div>
        <button
          type="button"
          onClick={exportInventoryCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Artículos en stock</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{invKpis.totalItems}</p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{invKpis.totalUnits} unidades acumuladas</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Bajo stock / Faltantes</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${invKpis.lowOrMissing > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {invKpis.lowOrMissing}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {invKpis.lowOrMissing > 0 ? 'Listos para reponer' : 'Stock saludable'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Por vencer (≤15d)</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${invKpis.expiringSoonCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
            {invKpis.expiringSoonCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {invKpis.expiringSoonCount > 0 ? 'Priorizar consumo' : 'Sin vencimientos próximos'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Ubicaciones</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{invKpis.locationsCount}</p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {distinctLocations.slice(0, 3).join(', ') || 'Sin ubicaciones'}
          </p>
        </div>
      </div>

      {/* Semáforo de Vencimientos y Botiquín */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Semáforo de despensa y botiquín:</span>
          <button
            type="button"
            onClick={() => setInvStatusFilter(invStatusFilter === 'expiring_soon' ? 'all' : 'expiring_soon')}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold tabular-nums transition-colors ${
              invStatusFilter === 'expiring_soon'
                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Vencidos: {invKpis.expiredCount} · ≤7 días: {invKpis.due7Count}
          </button>
          <button
            type="button"
            onClick={() =>
              setCatFilter(catFilter === 'Botiquín y Farmacia' ? 'all' : 'Botiquín y Farmacia')
            }
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold tabular-nums transition-colors ${
              catFilter === 'Botiquín y Farmacia'
                ? 'accent-border accent-soft-bg accent-text'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Botiquín y Farmacia ({invKpis.botiquinCount})
          </button>
        </div>
        {editable && (invKpis.expiredCount > 0 || invKpis.due7Count > 0) && canWrite('notifications') && (
          <button
            type="button"
            onClick={async () => {
              await createFamilyDoc(
                'notifications',
                {
                  title: 'Control de vencimientos en Inventario',
                  message: `Hay ${invKpis.expiredCount} vencido(s) y ${invKpis.due7Count} por vencer en los próximos 7 días.`,
                  module: 'Inventario',
                  severity: invKpis.expiredCount > 0 ? 'urgent' : 'warning',
                  targetUid: 'all',
                  dueDate: today,
                  readBy: [],
                },
                'ntf'
              );
              setInvMsg('Se envió aviso de vencimientos a toda la familia.');
            }}
            className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
          >
            Alertar vencimientos
          </button>
        )}
      </div>

      {invMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl accent-soft-bg border accent-border px-4 py-2.5 text-xs accent-text">
          <span>{invMsg}</span>
          <button type="button" onClick={() => setInvMsg(null)} aria-label="Cerrar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">Alertas de inventario ({alerts.length})</span>
            </div>
            {editable && canSyncShopping && (
              <button
                type="button"
                onClick={async () => {
                  let count = 0;
                  for (const al of alerts) {
                    const needed = Math.max(1, Math.ceil(al.minStock - al.quantity + 1));
                    await createFamilyDoc('shoppingItems', {
                      listId: 'general',
                      name: al.name.slice(0, 100),
                      quantity: `${needed} ${al.unit}`.slice(0, 40),
                      qtyCount: needed,
                      estimatedPrice: 0,
                      category: al.category === 'Limpieza' ? 'Limpieza' : 'Supermercado',
                      assigneeName: currentMember?.displayName || 'Familia',
                      checked: false,
                    }, 'si');
                    count++;
                  }
                  setInvMsg(`Se agregaron ${count} producto(s) faltantes a Lista General de Compras.`);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 whitespace-nowrap"
              >
                Reponer todos a Compras
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.slice(0, 8).map((al) => (
              <div
                key={al.id}
                className="flex items-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-900 dark:text-white">{al.name}</span>
                <span className="text-slate-500 tabular-nums">({al.quantity} {al.unit})</span>
                {canSyncShopping && (
                  <button
                    type="button"
                    onClick={() => handleSendOneToShopping(al)}
                    className="accent-text font-medium hover:underline whitespace-nowrap"
                  >
                    + Comprar
                  </button>
                )}
              </div>
            ))}
            {alerts.length > 8 && (
              <button
                type="button"
                onClick={() => setInvStatusFilter('alerts')}
                className="text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline px-2"
              >
                +{alerts.length - 8} más...
              </button>
            )}
          </div>
        </div>
      )}

      {editable && (
        <form onSubmit={handleAdd} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Artículo o producto"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {INVENTORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="Cant."
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                placeholder="Mín."
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums"
              />
              <input
                type="text"
                maxLength={30}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="u / kg"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm"
              />
            </div>
            <div>
              <input
                type="text"
                list="inv-locations-list"
                maxLength={80}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ubicación (ej. Despensa / Freezer)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="inv-locations-list">
                {Array.from(new Set([...INVENTORY_LOCATION_SUGGESTIONS, ...distinctLocations])).map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Fecha de compra</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Vencimiento (opcional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            {editingInvId && (
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Estado</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as InventoryItem['condition'])}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                >
                  <option value="optimal">Óptimo</option>
                  <option value="low">Stock bajo</option>
                  <option value="missing">Faltante</option>
                  <option value="expired">Vencido</option>
                  <option value="damaged">Dañado</option>
                </select>
              </div>
            )}
            <input
              type="text"
              maxLength={400}
              value={invNotes}
              onChange={(e) => setInvNotes(e.target.value)}
              placeholder="Notas o marca (opcional)"
              className={`${editingInvId ? '' : 'lg:col-span-2'} min-h-[40px] self-end rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs`}
            />
            <div className="sm:col-span-2 lg:col-span-3 flex items-center">
              <AttachmentField
                attachmentId={invAttachmentId}
                onChange={setInvAttachmentId}
                label="Adjuntar factura / foto / manual (PDF, imagen, archivo)"
                compact
              />
            </div>
            <div className="flex items-end justify-end gap-2">
              {editingInvId && (
                <button
                  type="button"
                  onClick={resetInvForm}
                  className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="w-full sm:w-auto px-5 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium whitespace-nowrap"
              >
                {editingInvId ? 'Guardar cambios' : 'Registrar en inventario'}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-500">
            <span>Ubicaciones rápidas:</span>
            {INVENTORY_LOCATION_SUGGESTIONS.slice(0, 6).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocation(loc)}
                className={`px-2 py-0.5 rounded-lg border text-[11px] transition-colors ${
                  location === loc
                    ? 'accent-border accent-text accent-soft-bg font-medium'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
            Existencias ({filtered.length})
          </h2>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setInvView('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                invView === 'list' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Lista completa
            </button>
            <button
              type="button"
              onClick={() => setInvView('grouped')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                invView === 'grouped' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              Por ubicación
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
              placeholder="Buscar artículo, ubicación o nota..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todas las categorías</option>
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={locFilter}
            onChange={(e) => setLocFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todas las ubicaciones</option>
            {distinctLocations.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
          <select
            value={invStatusFilter}
            onChange={(e) => setInvStatusFilter(e.target.value as typeof invStatusFilter)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todos los estados</option>
            <option value="alerts">Alertas / bajo stock</option>
            <option value="expiring_soon">Por vencer (≤15d) / vencidos</option>
            <option value="optimal">Stock óptimo</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No hay artículos que coincidan con los filtros.</p>
        ) : invView === 'grouped' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupedByLocation.map(([locName, items]) => {
              const locAlerts = items.filter((i) => isAlertItem(i)).length;
              return (
                <div key={locName} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 accent-text shrink-0" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{locName}</h3>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {items.length} art.{locAlerts > 0 ? ` · ${locAlerts} alerta(s)` : ''}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.category}
                            {item.expiryDate ? ' · ' : ''}
                            {renderExpiryTag(item)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          {editable && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextQ = Math.max(0, item.quantity - 1);
                                updateFamilyDoc('inventory', item.id, {
                                  quantity: nextQ,
                                  condition: nextQ === 0 ? 'missing' : nextQ <= item.minStock ? 'low' : 'optimal',
                                });
                              }}
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                            >
                              -
                            </button>
                          )}
                          <span className={`min-w-[44px] text-center font-mono font-semibold ${item.condition === 'optimal' ? 'text-slate-900 dark:text-white' : 'text-amber-600 dark:text-amber-400'}`}>
                            {item.quantity} {item.unit}
                          </span>
                          {editable && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextQ = item.quantity + 1;
                                updateFamilyDoc('inventory', item.id, {
                                  quantity: nextQ,
                                  condition: nextQ <= item.minStock ? 'low' : 'optimal',
                                });
                              }}
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                            >
                              +
                            </button>
                          )}
                          {canSyncShopping && (
                            <button
                              type="button"
                              onClick={() => handleSendOneToShopping(item)}
                              className="p-1.5 rounded-lg accent-text hover:accent-soft-bg"
                              title="Agregar a Lista de Compras"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* Mobile card view */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item) => (
                <div key={item.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.name}{' '}
                        <span
                          className={`text-xs font-medium ${
                            item.condition === 'optimal'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.condition === 'expired' || item.condition === 'missing'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          · {invConditionLabel(item.condition)}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {item.location} · Mín: <span className="tabular-nums">{item.minStock}</span>
                      </p>
                      {item.expiryDate && <p className="text-[11px] mt-0.5">{renderExpiryTag(item)}</p>}
                      {item.notes && <p className="text-[11px] text-slate-400 mt-0.5">{item.notes}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono tabular-nums text-xs">
                      {editable ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const nextQ = Math.max(0, item.quantity - 1);
                              updateFamilyDoc('inventory', item.id, {
                                quantity: nextQ,
                                condition: nextQ === 0 ? 'missing' : nextQ <= item.minStock ? 'low' : 'optimal',
                              });
                            }}
                            className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold"
                          >
                            -
                          </button>
                          <span className="min-w-[54px] text-center font-semibold text-slate-900 dark:text-white">
                            {item.quantity} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextQ = item.quantity + 1;
                              updateFamilyDoc('inventory', item.id, {
                                quantity: nextQ,
                                condition: nextQ <= item.minStock ? 'low' : 'optimal',
                              });
                            }}
                            className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span>{item.quantity} {item.unit}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <AttachmentPreviewButton
                        attachmentId={item.attachmentId}
                        label="Ver"
                        title={`Inventario · ${item.name}`}
                        compact
                      />
                      {canSyncShopping && (
                        <button
                          type="button"
                          onClick={() => handleSendOneToShopping(item)}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium accent-text whitespace-nowrap"
                          title="Enviar a Lista de Compras"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          Comprar
                        </button>
                      )}
                      {editable && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditInv(item)}
                            className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:accent-text"
                            title="Editar artículo"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingInvId === item.id) resetInvForm();
                              deleteFamilyDoc('inventory', item.id);
                            }}
                            className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            title="Eliminar artículo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Artículo</th>
                    <th className="py-2 pr-3 font-medium">Categoría</th>
                    <th className="py-2 pr-3 font-medium">Ubicación</th>
                    <th className="py-2 pr-3 font-medium">Cantidad / Mín</th>
                    <th className="py-2 pr-3 font-medium">Estado</th>
                    <th className="py-2 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-900 dark:text-white">{item.name}</p>
                        {item.expiryDate && <p className="text-[11px]">{renderExpiryTag(item)}</p>}
                        {item.notes && <p className="text-[11px] text-slate-400">{item.notes}</p>}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">{item.category}</td>
                      <td className="py-3 pr-3 text-slate-500">{item.location}</td>
                      <td className="py-3 pr-3 font-mono tabular-nums">
                        {editable ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextQ = Math.max(0, item.quantity - 1);
                                updateFamilyDoc('inventory', item.id, {
                                  quantity: nextQ,
                                  condition: nextQ === 0 ? 'missing' : nextQ <= item.minStock ? 'low' : 'optimal',
                                });
                              }}
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              -
                            </button>
                            <span className="min-w-[54px] text-center">{item.quantity} {item.unit}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextQ = item.quantity + 1;
                                updateFamilyDoc('inventory', item.id, {
                                  quantity: nextQ,
                                  condition: nextQ <= item.minStock ? 'low' : 'optimal',
                                });
                              }}
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              +
                            </button>
                            <span className="text-[10px] text-slate-400 ml-1">/ {item.minStock}</span>
                          </div>
                        ) : (
                          `${item.quantity} ${item.unit} (mín ${item.minStock})`
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`font-medium ${
                            item.condition === 'optimal'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.condition === 'expired' || item.condition === 'missing'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {invConditionLabel(item.condition)}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <AttachmentPreviewButton
                            attachmentId={item.attachmentId}
                            label="Ver"
                            title={`Inventario · ${item.name}`}
                            compact
                          />
                          {canSyncShopping && (
                            <button
                              type="button"
                              onClick={() => handleSendOneToShopping(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 accent-text hover:accent-soft-bg font-medium"
                              title="Agregar a Lista de Compras"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              Comprar
                            </button>
                          )}
                          {editable && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditInv(item)}
                                className="p-2 rounded-lg text-slate-400 hover:accent-text"
                                title="Editar artículo"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingInvId === item.id) resetInvForm();
                                  deleteFamilyDoc('inventory', item.id);
                                }}
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                                title="Eliminar artículo"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
