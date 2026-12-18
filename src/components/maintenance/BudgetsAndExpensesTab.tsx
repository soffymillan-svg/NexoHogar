import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type HomeMaintenanceExpense,
} from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import {
  EXPENSE_STATUS_META,
  HOME_EXPENSE_CATEGORIES,
  MONTH_NAMES_ES,
  addDaysISO,
} from './maintenanceConstants';

interface Props {
  editable: boolean;
  canSyncFinances: boolean;
  onNotify: (msg: string) => void;
}

export const BudgetsAndExpensesTab: React.FC<Props> = ({
  editable,
  canSyncFinances,
  onNotify,
}) => {
  const { activeFamily, authUser, currentMember } = useApp();
  const {
    assets,
    repairs,
    contacts,
    homeMaintPlans,
    homeMaintExpenses,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();

  const [viewMode, setViewMode] = useState<'all' | 'quote' | 'expense'>('all');
  const [periodFilter, setPeriodFilter] = useState<'month' | 'quarter' | 'year' | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [kind, setKind] = useState<'quote' | 'expense'>('expense');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Reparaciones');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<HomeMaintenanceExpense['status']>('paid');
  const [providerId, setProviderId] = useState('');
  const [providerName, setProviderName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [repairId, setRepairId] = useState('');
  const [planId, setPlanId] = useState('');
  const [quoteGroup, setQuoteGroup] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [syncToFinances, setSyncToFinances] = useState(false);

  const periodCutoff = useMemo(() => {
    if (periodFilter === 'month') return `${today.slice(0, 7)}-01`;
    if (periodFilter === 'quarter') return addDaysISO(today, -90);
    if (periodFilter === 'year') return `${today.slice(0, 4)}-01-01`;
    return '';
  }, [periodFilter, today]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return homeMaintExpenses
      .filter((e) => (viewMode === 'all' ? true : e.kind === viewMode))
      .filter((e) => (categoryFilter === 'all' ? true : e.category === categoryFilter))
      .filter((e) => (!periodCutoff ? true : e.date >= periodCutoff))
      .filter((e) =>
        q
          ? `${e.title} ${e.category} ${e.providerName || ''} ${e.quoteGroup || ''} ${e.assetName || ''} ${e.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [homeMaintExpenses, viewMode, categoryFilter, periodCutoff, search]);

  // Avoid double counting repairs linked by repairId
  const spendAnalytics = useMemo(() => {
    const linkedRepairIds = new Set(
      homeMaintExpenses.filter((e) => e.kind === 'expense' && e.repairId).map((e) => e.repairId!)
    );

    const periodExpenses = homeMaintExpenses.filter(
      (e) =>
        e.kind === 'expense' &&
        e.status !== 'rejected' &&
        (!periodCutoff || e.date >= periodCutoff) &&
        (categoryFilter === 'all' || e.category === categoryFilter)
    );
    const unlinkedRepairs = repairs.filter(
      (r) =>
        r.cost > 0 &&
        !linkedRepairIds.has(r.id) &&
        (!periodCutoff || r.date >= periodCutoff) &&
        (categoryFilter === 'all' || categoryFilter === 'Reparaciones')
    );

    const quotes = homeMaintExpenses.filter(
      (e) => e.kind === 'quote' && (!periodCutoff || e.date >= periodCutoff)
    );

    const byCat = new Map<string, number>();
    const byMonth = new Map<string, number>();
    let totalSpent = 0;

    for (const e of periodExpenses) {
      totalSpent += e.amount;
      byCat.set(e.category, (byCat.get(e.category) || 0) + e.amount);
      const mk = e.date.slice(0, 7);
      byMonth.set(mk, (byMonth.get(mk) || 0) + e.amount);
    }

    for (const r of unlinkedRepairs) {
      totalSpent += r.cost;
      byCat.set('Reparaciones', (byCat.get('Reparaciones') || 0) + r.cost);
      const mk = r.date.slice(0, 7);
      byMonth.set(mk, (byMonth.get(mk) || 0) + r.cost);
    }

    const pendingQuotesTotal = quotes
      .filter((q) => q.status === 'pending')
      .reduce((s, q) => s + q.amount, 0);

    const categoryData = Array.from(byCat.entries())
      .map(([rubro, total]) => ({ rubro, total: Math.round(total) }))
      .sort((a, b) => b.total - a.total);

    const monthData = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i));
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return {
        mes: MONTH_NAMES_ES[d.getMonth()]?.slice(0, 3) || mk,
        total: Math.round(byMonth.get(mk) || 0),
      };
    });

    return {
      totalSpent,
      pendingQuotesCount: quotes.filter((q) => q.status === 'pending').length,
      pendingQuotesTotal,
      unlinkedRepairsCount: unlinkedRepairs.length,
      unlinkedRepairsTotal: unlinkedRepairs.reduce((s, r) => s + r.cost, 0),
      categoryData,
      monthData,
    };
  }, [homeMaintExpenses, repairs, periodCutoff, categoryFilter]);

  // Multi-quote comparison groups
  const quoteComparisonGroups = useMemo(() => {
    const groups = new Map<string, HomeMaintenanceExpense[]>();
    for (const q of homeMaintExpenses) {
      if (q.kind !== 'quote') continue;
      const gKey = q.quoteGroup?.trim();
      if (!gKey) continue;
      const arr = groups.get(gKey) || [];
      arr.push(q);
      groups.set(gKey, arr);
    }
    return Array.from(groups.entries())
      .filter(([, items]) => items.length >= 2)
      .map(([groupName, items]) => {
        const sorted = [...items].sort((a, b) => a.amount - b.amount);
        return {
          groupName,
          items: sorted,
          lowestAmount: sorted[0]?.amount ?? 0,
        };
      });
  }, [homeMaintExpenses]);

  const resetForm = (closePanel = false) => {
    setEditingId(null);
    setKind('expense');
    setTitle('');
    setCategory('Reparaciones');
    setAmount('');
    setDate(today);
    setStatus('paid');
    setProviderId('');
    setProviderName('');
    setAssetId('');
    setRepairId('');
    setPlanId('');
    setQuoteGroup('');
    setValidUntil('');
    setAttachmentId(undefined);
    setNotes('');
    setSyncToFinances(false);
    if (closePanel) setShowForm(false);
  };

  const startEdit = (item: HomeMaintenanceExpense) => {
    setEditingId(item.id);
    setKind(item.kind);
    setTitle(item.title);
    setCategory(item.category);
    setAmount(String(item.amount));
    setDate(item.date);
    setStatus(item.status);
    setProviderId(item.providerId || '');
    setProviderName(item.providerName || '');
    setAssetId(item.assetId || '');
    setRepairId(item.repairId || '');
    setPlanId(item.planId || '');
    setQuoteGroup(item.quoteGroup || '');
    setValidUntil(item.validUntil || '');
    setAttachmentId(item.attachmentId);
    setNotes(item.notes || '');
    setSyncToFinances(false);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const amountNum = Math.max(0, Number(amount) || 0);
    const chosenAsset = assets.find((a) => a.id === assetId);
    const chosenProvider = contacts.find((c) => c.id === providerId);
    const resolvedProviderName = (providerName.trim() || chosenProvider?.name || '').slice(0, 100);

    if (editingId) {
      await updateFamilyDoc('homeMaintExpenses', editingId, {
        kind,
        title: title.trim().slice(0, 140),
        category: category.slice(0, 80),
        amount: amountNum,
        date: date || today,
        status,
        providerName: resolvedProviderName ? resolvedProviderName : deleteField(),
        providerId: providerId ? providerId : deleteField(),
        assetId: assetId ? assetId : deleteField(),
        assetName: chosenAsset?.name ? chosenAsset.name.slice(0, 120) : deleteField(),
        repairId: repairId ? repairId : deleteField(),
        planId: planId ? planId : deleteField(),
        quoteGroup: quoteGroup.trim() ? quoteGroup.trim().slice(0, 120) : deleteField(),
        validUntil: validUntil ? validUntil : deleteField(),
        attachmentId: attachmentId ? attachmentId : deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 500) : deleteField(),
      });
      onNotify(`${kind === 'quote' ? 'Presupuesto' : 'Gasto'} "${title.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'homeMaintExpenses',
        {
          kind,
          title: title.trim().slice(0, 140),
          category: category.slice(0, 80),
          amount: amountNum,
          date: date || today,
          status,
          ...(resolvedProviderName ? { providerName: resolvedProviderName } : {}),
          ...(providerId ? { providerId } : {}),
          ...(assetId ? { assetId } : {}),
          ...(chosenAsset?.name ? { assetName: chosenAsset.name.slice(0, 120) } : {}),
          ...(repairId ? { repairId } : {}),
          ...(planId ? { planId } : {}),
          ...(quoteGroup.trim() ? { quoteGroup: quoteGroup.trim().slice(0, 120) } : {}),
          ...(validUntil ? { validUntil } : {}),
          ...(attachmentId ? { attachmentId } : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
        },
        'hme',
        {
          title: `${kind === 'quote' ? 'Presupuesto' : 'Gasto hogar'}: ${title.trim()}`,
          module: 'Mantenimiento',
          amount: kind === 'expense' ? amountNum : undefined,
        }
      );

      if (kind === 'expense' && syncToFinances && canSyncFinances && amountNum > 0) {
        await createFamilyDoc(
          'transactions',
          {
            type: 'extraordinary_expense',
            amount: amountNum,
            currency,
            category: category === 'Reparaciones' ? 'Reparaciones' : 'Remodelaciones',
            description: `Hogar · ${title.trim()}`.slice(0, 120),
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

      onNotify(
        `${kind === 'quote' ? 'Presupuesto' : 'Gasto'} "${title.trim()}" guardado.`
      );
    }
    resetForm(true);
  };

  const handleApproveQuoteToExpense = async (q: HomeMaintenanceExpense) => {
    await updateFamilyDoc('homeMaintExpenses', q.id, { status: 'approved' });
    await createFamilyDoc(
      'homeMaintExpenses',
      {
        kind: 'expense',
        title: q.title,
        category: q.category,
        amount: q.amount,
        date: today,
        status: 'paid',
        ...(q.providerName ? { providerName: q.providerName } : {}),
        ...(q.providerId ? { providerId: q.providerId } : {}),
        ...(q.assetId ? { assetId: q.assetId } : {}),
        ...(q.assetName ? { assetName: q.assetName } : {}),
        ...(q.repairId ? { repairId: q.repairId } : {}),
        ...(q.planId ? { planId: q.planId } : {}),
        ...(q.attachmentId ? { attachmentId: q.attachmentId } : {}),
        notes: `Aprobado desde presupuesto${q.quoteGroup ? ` (${q.quoteGroup})` : ''}.`,
      },
      'hme',
      {
        title: `Presupuesto aprobado: ${q.title}`,
        module: 'Mantenimiento',
        amount: q.amount,
      }
    );
    onNotify(`Presupuesto "${q.title}" aprobado y convertido en gasto pagado.`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Presupuestos y Gastos de Mantenimiento
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compara presupuestos por obra, aprueba el ganador y controla gastos reales por categoría y período.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm(false);
                setKind('quote');
                setStatus('pending');
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <Scale className="w-3.5 h-3.5 accent-text" /> Cargar presupuesto
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm(false);
                setKind('expense');
                setStatus('paid');
                setShowForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm"
            >
              <Plus className="w-4 h-4" /> Registrar gasto
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Gasto total en período
          </p>
          <p className="mt-1 text-2xl font-bold accent-text tabular-nums">
            {formatMoney(spendAnalytics.totalSpent, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Incluye {spendAnalytics.unlinkedRepairsCount} reparación(es) directa(s) (
            {formatMoney(spendAnalytics.unlinkedRepairsTotal, currency)})
          </p>
        </div>

        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Presupuestos en evaluación
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {spendAnalytics.pendingQuotesCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Total cotizado: {formatMoney(spendAnalytics.pendingQuotesTotal, currency)}
          </p>
        </div>

        <div className="ui-surface-card rounded-2xl p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Comparativas activas
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {quoteComparisonGroups.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Obras con 2 o más cotizaciones
          </p>
        </div>
      </div>

      {/* Create / Edit Form */}
      {editable && (showForm || Boolean(editingId)) && (
        <form onSubmit={handleSave} className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId
                ? 'Editar presupuesto o gasto'
                : kind === 'quote'
                  ? 'Nuevo presupuesto / cotización'
                  : 'Nuevo gasto de mantenimiento'}
            </h3>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tipo</label>
              <select
                value={kind}
                onChange={(e) => {
                  const nextKind = e.target.value as 'quote' | 'expense';
                  setKind(nextKind);
                  if (!editingId) setStatus(nextKind === 'quote' ? 'pending' : 'paid');
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="expense">Gasto real</option>
                <option value="quote">Presupuesto / Cotización</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Concepto / Trabajo *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Pintura exterior frente / Compra mezcladora cocina"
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
                {HOME_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Importe ({currency}) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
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

            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HomeMaintenanceExpense['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(EXPENSE_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Profesional registrado</label>
              <select
                value={providerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setProviderId(id);
                  const found = contacts.find((c) => c.id === id);
                  if (found) setProviderName(found.name);
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">Otro / Sin proveedor registrado</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.specialty})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Proveedor / Comercio</label>
              <input
                type="text"
                maxLength={100}
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                placeholder="Ferretería, pintor, corralón..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Bien del inventario (opc.)</label>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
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
              <label className="block text-xs text-slate-500 mb-1">Reparación vinculada (opc.)</label>
              <select
                value={repairId}
                onChange={(e) => setRepairId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">Sin vincular</option>
                {repairs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.date} · {r.targetName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Plan vinculado (opc.)</label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">Sin vincular</option>
                {homeMaintPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            {kind === 'quote' && (
              <>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-500 mb-1">
                    Grupo de comparativa (para comparar varios presupuestos de la misma obra)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={quoteGroup}
                    onChange={(e) => setQuoteGroup(e.target.value)}
                    placeholder="Ej. Impermeabilización terraza 2026"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Válido hasta</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Observaciones</label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Forma de pago, materiales incluidos, plazo de obra..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={attachmentId}
                onChange={setAttachmentId}
                label={kind === 'quote' ? 'Documento o foto del presupuesto' : 'Factura o comprobante'}
                compact
              />
            </div>
          </div>

          {!editingId && kind === 'expense' && canSyncFinances && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToFinances}
                onChange={(e) => setSyncToFinances(e.target.checked)}
                className="rounded border-slate-300"
              />
              Registrar también este gasto en el módulo de Finanzas Familiares
            </label>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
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
              {editingId ? 'Guardar cambios' : 'Guardar registro'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Quote Comparison Cards */}
      {quoteComparisonGroups.length > 0 && (
        <div className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 accent-text" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Comparativa de presupuestos por obra
            </h3>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {quoteComparisonGroups.map((g) => (
              <div
                key={g.groupName}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">{g.groupName}</p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {g.items.map((q) => {
                    const isLowest = q.amount === g.lowestAmount;
                    return (
                      <div key={q.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {q.providerName || q.title}
                            {isLowest && (
                              <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-bold">
                                · Mejor precio
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {q.title}
                            {q.validUntil ? ` · Válido hasta ${q.validUntil}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatMoney(q.amount, currency)}
                          </span>
                          {editable && q.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleApproveQuoteToExpense(q)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                            >
                              Aprobar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ui-surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Gastos por categoría
          </h3>
          {spendAnalytics.categoryData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              Aún no hay gastos en el período seleccionado.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendAnalytics.categoryData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="rubro"
                    width={130}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    formatter={(v: unknown) => [formatMoney(Number(v) || 0, currency), 'Total']}
                  />
                  <Bar dataKey="total" fill="#0d9488" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="ui-surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Gastos mensuales (últimos 6 meses)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendAnalytics.monthData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v: unknown) => [formatMoney(Number(v) || 0, currency), 'Gasto']}
                />
                <Bar dataKey="total" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar presupuesto, gasto, proveedor o grupo..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={viewMode}
          onChange={(e) => setViewMode(e.target.value as 'all' | 'quote' | 'expense')}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Presupuestos y gastos</option>
          <option value="quote">Solo presupuestos</option>
          <option value="expense">Solo gastos</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todas las categorías</option>
          {HOME_EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value as 'month' | 'quarter' | 'year' | 'all')}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todo el período</option>
          <option value="month">Este mes</option>
          <option value="quarter">Últimos 90 días</option>
          <option value="year">Este año</option>
        </select>
      </div>

      {/* Ledger List */}
      {filteredItems.length === 0 ? (
        <div className="ui-surface-card rounded-2xl p-8 text-center text-sm text-slate-500">
          No hay presupuestos ni gastos cargados para este filtro.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const st = EXPENSE_STATUS_META[item.status];
            return (
              <div
                key={item.id}
                className="ui-surface-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {item.kind === 'quote' ? (
                        <Scale className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <Receipt className="w-3.5 h-3.5 accent-text" />
                      )}
                      {item.title}
                    </span>
                    <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.date} · {item.category}
                    {item.providerName ? ` · ${item.providerName}` : ''}
                    {item.assetName ? ` · ${item.assetName}` : ''}
                    {item.quoteGroup ? ` · Comparativa: ${item.quoteGroup}` : ''}
                    {item.validUntil ? ` · Válido hasta ${item.validUntil}` : ''}
                  </p>
                  {item.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{item.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(item.amount, currency)}
                  </span>

                  {item.attachmentId && (
                    <AttachmentPreviewButton
                      attachmentId={item.attachmentId}
                      label="Comprobante"
                    />
                  )}

                  {editable && item.kind === 'quote' && item.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleApproveQuoteToExpense(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Aprobar y pagar
                    </button>
                  )}

                  {editable && (
                    <>
                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-rose-600 font-medium">¿Eliminar?</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('homeMaintExpenses', item.id);
                              setConfirmDeleteId(null);
                              onNotify(`Registro "${item.title}" eliminado.`);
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
                            onClick={() => startEdit(item)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            aria-label="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            aria-label="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </>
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
