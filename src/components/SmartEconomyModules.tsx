import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  Layers,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { formatFirestoreErrorForUI } from '../firebase';
import {
  FINANCE_CATEGORIES,
  formatMoney,
  todayISO,
  type FamilyBudget,
  type FamilySubscription,
} from '../types';

const BUDGET_PRESET_CATEGORIES = Array.from(
  new Set([
    ...FINANCE_CATEGORIES.variable_expense,
    ...FINANCE_CATEGORIES.fixed_expense,
  ])
);

const SUBSCRIPTION_PRESETS: Array<{
  label: string;
  name: string;
  kind: FamilySubscription['kind'];
  category: string;
  billingCycle: FamilySubscription['billingCycle'];
}> = [
  { label: 'Streaming / TV', name: 'Netflix / Streaming Familiar', kind: 'subscription', category: 'Suscripciones', billingCycle: 'monthly' },
  { label: 'Música Familiar', name: 'Spotify / YouTube Plan Familiar', kind: 'subscription', category: 'Suscripciones', billingCycle: 'monthly' },
  { label: 'Internet / Fibra', name: 'Internet Fibra Hogar', kind: 'subscription', category: 'Internet', billingCycle: 'monthly' },
  { label: 'Nube / Almacenamiento', name: 'Google One / iCloud+', kind: 'subscription', category: 'Suscripciones', billingCycle: 'monthly' },
  { label: 'Cuota Compra', name: 'Compra en cuotas tarjeta', kind: 'installment', category: 'Cuotas', billingCycle: 'monthly' },
];

function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

function prevMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  if (m <= 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export const FamilyBudgetsModule: React.FC = () => {
  const { activeFamily, canWrite } = useApp();
  const { familyBudgets, transactions, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_budgets');
  const currency = activeFamily?.currency ?? 'ARS';

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'warning' | 'exceeded'>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copyingPrev, setCopyingPrev] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [category, setCategory] = useState('Supermercado');
  const [customCategory, setCustomCategory] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [notes, setNotes] = useState('');

  const spendingByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'income') continue;
      if (!tx.date.startsWith(selectedMonth)) continue;
      const key = (tx.category || '').trim().toLowerCase();
      map.set(key, (map.get(key) || 0) + (Number(tx.amount) || 0));
    }
    return map;
  }, [transactions, selectedMonth]);

  const monthEnvelopes = useMemo(() => {
    return familyBudgets
      .filter((b) => b.monthKey === selectedMonth)
      .map((b) => {
        const spent = spendingByCategory.get(b.category.trim().toLowerCase()) || 0;
        const limitVal = Math.max(0, Number(b.budgetLimit) || 0);
        const pct = limitVal > 0 ? Math.round((spent / limitVal) * 100) : spent > 0 ? 100 : 0;
        const status: 'ok' | 'warning' | 'exceeded' =
          spent > limitVal && limitVal >= 0 ? 'exceeded' : pct >= 85 ? 'warning' : 'ok';
        return { ...b, spent, pct, status, remaining: limitVal - spent };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [familyBudgets, selectedMonth, spendingByCategory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthEnvelopes.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q && !`${item.category} ${item.notes || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [monthEnvelopes, search, statusFilter]);

  const kpis = useMemo(() => {
    const totalBudget = monthEnvelopes.reduce((acc, b) => acc + b.budgetLimit, 0);
    const totalSpent = monthEnvelopes.reduce((acc, b) => acc + b.spent, 0);
    const unbudgetedSpent = Array.from(spendingByCategory.entries()).reduce((acc, [cat, amt]) => {
      const hasEnvelope = monthEnvelopes.some((b) => b.category.trim().toLowerCase() === cat);
      return hasEnvelope ? acc : acc + amt;
    }, 0);
    const alertsCount = monthEnvelopes.filter((b) => b.status !== 'ok').length;
    return {
      totalBudget,
      totalSpent,
      remaining: totalBudget - totalSpent,
      unbudgetedSpent,
      alertsCount,
    };
  }, [monthEnvelopes, spendingByCategory]);

  const previousMonthKey = useMemo(() => prevMonthKey(selectedMonth), [selectedMonth]);
  const prevMonthCount = useMemo(
    () => familyBudgets.filter((b) => b.monthKey === previousMonthKey).length,
    [familyBudgets, previousMonthKey]
  );

  const resetForm = () => {
    setEditingId(null);
    setCategory('Supermercado');
    setCustomCategory('');
    setBudgetLimit('');
    setNotes('');
    setErrorMsg(null);
  };

  const openEdit = (b: FamilyBudget) => {
    setEditingId(b.id);
    if (BUDGET_PRESET_CATEGORIES.includes(b.category)) {
      setCategory(b.category);
      setCustomCategory('');
    } else {
      setCategory('__custom__');
      setCustomCategory(b.category);
    }
    setBudgetLimit(String(b.budgetLimit));
    setNotes(b.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const finalCat = (category === '__custom__' ? customCategory : category).trim().slice(0, 60);
    const limitNum = Math.max(0, Math.min(1000000000, Number(budgetLimit)));
    if (!finalCat) {
      setErrorMsg('Indicá una categoría para el sobre.');
      return;
    }
    if (Number.isNaN(limitNum) || limitNum <= 0) {
      setErrorMsg('El límite mensual debe ser mayor a 0.');
      return;
    }

    const duplicate = familyBudgets.find(
      (b) =>
        b.monthKey === selectedMonth &&
        b.category.trim().toLowerCase() === finalCat.toLowerCase() &&
        b.id !== editingId
    );
    if (duplicate) {
      setErrorMsg(`Ya existe un sobre para "${finalCat}" en ${selectedMonth}. Podés editarlo directamente.`);
      return;
    }

    setSaving(true);
    try {
      const cleanNotes = notes.trim().slice(0, 300);
      if (editingId) {
        await updateFamilyDoc('familyBudgets', editingId, {
          monthKey: selectedMonth,
          category: finalCat,
          budgetLimit: limitNum,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
        setFeedbackMsg(`Sobre "${finalCat}" actualizado.`);
      } else {
        await createFamilyDoc(
          'familyBudgets',
          {
            monthKey: selectedMonth,
            category: finalCat,
            budgetLimit: limitNum,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'bdg'
        );
        setFeedbackMsg(`Sobre "${finalCat}" creado para ${selectedMonth}.`);
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPreviousMonth = async () => {
    if (!editable || copyingPrev) return;
    const prevItems = familyBudgets.filter((b) => b.monthKey === previousMonthKey);
    if (prevItems.length === 0) return;

    const existingCats = new Set(monthEnvelopes.map((b) => b.category.trim().toLowerCase()));
    const toCreate = prevItems.filter((b) => !existingCats.has(b.category.trim().toLowerCase()));
    if (toCreate.length === 0) {
      setFeedbackMsg(`Todas las categorías de ${previousMonthKey} ya existen en ${selectedMonth}.`);
      return;
    }

    setCopyingPrev(true);
    setErrorMsg(null);
    try {
      for (const src of toCreate) {
        await createFamilyDoc(
          'familyBudgets',
          {
            monthKey: selectedMonth,
            category: src.category.slice(0, 60),
            budgetLimit: Math.max(0, Number(src.budgetLimit) || 0),
            ...(src.notes ? { notes: src.notes.slice(0, 300) } : {}),
          },
          'bdg'
        );
      }
      setFeedbackMsg(`Se copiaron ${toCreate.length} sobres desde ${previousMonthKey}.`);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setCopyingPrev(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familyBudgets', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Presupuestos y Sobres Mensuales
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Asigná límites por categoría y comparalos automáticamente con tus gastos reales de Finanzas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || currentMonthKey())}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200"
          />
          {editable && prevMonthCount > 0 && (
            <button
              type="button"
              onClick={handleCopyPreviousMonth}
              disabled={copyingPrev}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              {copyingPrev ? 'Copiando...' : `Copiar de ${previousMonthKey}`}
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingId) {
                  setShowForm(false);
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Nuevo sobre
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          <button type="button" onClick={() => setFeedbackMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Presupuestado ({selectedMonth})</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatMoney(kpis.totalBudget, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">{monthEnvelopes.length} sobres activos</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Consumido en sobres</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatMoney(kpis.totalSpent, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {kpis.totalBudget > 0 ? `${Math.round((kpis.totalSpent / kpis.totalBudget) * 100)}% del total` : 'Sin límite cargado'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Disponible restante</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              kpis.remaining < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatMoney(kpis.remaining, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {kpis.unbudgetedSpent > 0
              ? `Gastos sin sobre: ${formatMoney(kpis.unbudgetedSpent, currency)}`
              : 'Todas las categorías cubiertas'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Sobres en alerta</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              kpis.alertsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {kpis.alertsCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">Superan 85% o el tope mensual</p>
        </div>
      </div>

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar sobre mensual' : `Crear sobre para ${selectedMonth}`}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Categoría de gasto
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {BUDGET_PRESET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">Otra categoría personalizada...</option>
              </select>
            </div>

            {category === '__custom__' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre de categoría
                </label>
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  maxLength={60}
                  placeholder="Ej: Mascotas, Niñera, Delivery"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tope mensual ({currency})
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                placeholder="Ej: 150000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                required
              />
            </div>

            <div className={category === '__custom__' ? 'md:col-span-3' : ''}>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Notas del sobre (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                placeholder="Criterio o detalle acordado"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar sobre' : 'Guardar sobre'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar sobre por categoría o nota..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'ok', label: 'En orden' },
              { id: 'warning', label: 'Cerca del límite' },
              { id: 'exceeded', label: 'Excedidos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? 'accent-bg text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No hay sobres presupuestarios para mostrar en {selectedMonth}
          </p>
          <p className="text-xs text-slate-500">
            Creá sobres para categorías clave como Supermercado, Combustible o Servicios y controlá el consumo real.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const barWidth = Math.min(100, Math.max(0, item.pct));
            const barClass =
              item.status === 'exceeded'
                ? 'bg-rose-500'
                : item.status === 'warning'
                ? 'bg-amber-500'
                : 'bg-emerald-500';
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.category}</h3>
                      {item.status === 'exceeded' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                          <AlertTriangle className="w-3 h-3" /> Excedido
                        </span>
                      )}
                      {item.status === 'warning' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                          Alerta {item.pct}%
                        </span>
                      )}
                    </div>
                    {item.notes && <p className="text-xs text-slate-500 mt-0.5">{item.notes}</p>}
                  </div>

                  {editable && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      Gastado: {formatMoney(item.spent, currency)}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      Límite: {formatMoney(item.budgetLimit, currency)} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${barClass}`} style={{ width: `${barWidth}%` }} />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>
                      {item.remaining >= 0
                        ? `Disponible: ${formatMoney(item.remaining, currency)}`
                        : `Exceso: ${formatMoney(Math.abs(item.remaining), currency)}`}
                    </span>
                    <span className="font-mono">{selectedMonth}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const FamilySubscriptionsModule: React.FC = () => {
  const { authUser, activeFamily, currentMember, members, canWrite } = useApp();
  const { familySubscriptions, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_subscriptions');
  const canSyncFinances = canWrite('finances');
  const currency = activeFamily?.currency ?? 'ARS';

  const [kindFilter, setKindFilter] = useState<'all' | 'subscription' | 'installment'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<FamilySubscription['kind']>('subscription');
  const [category, setCategory] = useState('Suscripciones');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<FamilySubscription['billingCycle']>('monthly');
  const [billingDay, setBillingDay] = useState('10');
  const [paymentMethod, setPaymentMethod] = useState('Tarjeta de crédito');
  const [ownerName, setOwnerName] = useState('');
  const [installmentsPaid, setInstallmentsPaid] = useState('0');
  const [installmentsTotal, setInstallmentsTotal] = useState('6');
  const [status, setStatus] = useState<FamilySubscription['status']>('active');
  const [notes, setNotes] = useState('');

  const metrics = useMemo(() => {
    let monthlyActive = 0;
    let monthlySaved = 0;
    let activeInstallmentsRemaining = 0;
    for (const item of familySubscriptions) {
      const monthlyEq = item.billingCycle === 'yearly' ? item.amount / 12 : item.amount;
      if (item.status === 'active') {
        monthlyActive += monthlyEq;
        if (item.kind === 'installment' && typeof item.installmentsTotal === 'number') {
          const paid = item.installmentsPaid || 0;
          const remCount = Math.max(0, item.installmentsTotal - paid);
          activeInstallmentsRemaining += remCount * item.amount;
        }
      } else {
        monthlySaved += monthlyEq;
      }
    }
    return {
      monthlyActive,
      yearlyProjected: monthlyActive * 12,
      monthlySaved,
      activeInstallmentsRemaining,
    };
  }, [familySubscriptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familySubscriptions
      .filter((item) => {
        if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q && !`${item.name} ${item.category} ${item.paymentMethod || ''} ${item.ownerName || ''}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.billingDay - b.billingDay);
  }, [familySubscriptions, kindFilter, statusFilter, search]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setKind('subscription');
    setCategory('Suscripciones');
    setAmount('');
    setBillingCycle('monthly');
    setBillingDay('10');
    setPaymentMethod('Tarjeta de crédito');
    setOwnerName(currentMember?.displayName || '');
    setInstallmentsPaid('0');
    setInstallmentsTotal('6');
    setStatus('active');
    setNotes('');
    setErrorMsg(null);
  };

  const applyPreset = (p: (typeof SUBSCRIPTION_PRESETS)[number]) => {
    setName(p.name);
    setKind(p.kind);
    setCategory(p.category);
    setBillingCycle(p.billingCycle);
    if (p.kind === 'installment') {
      setInstallmentsPaid('1');
      setInstallmentsTotal('6');
    }
  };

  const openEdit = (item: FamilySubscription) => {
    setEditingId(item.id);
    setName(item.name);
    setKind(item.kind);
    setCategory(item.category);
    setAmount(String(item.amount));
    setBillingCycle(item.billingCycle);
    setBillingDay(String(item.billingDay));
    setPaymentMethod(item.paymentMethod || '');
    setOwnerName(item.ownerName || '');
    setInstallmentsPaid(String(item.installmentsPaid ?? 0));
    setInstallmentsTotal(String(item.installmentsTotal ?? 6));
    setStatus(item.status);
    setNotes(item.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const cleanName = name.trim().slice(0, 100);
    const cleanCat = category.trim().slice(0, 60) || 'Suscripciones';
    const amountNum = Math.max(0, Math.min(1000000000, Number(amount)));
    const dayInt = Math.max(1, Math.min(31, Math.round(Number(billingDay) || 1)));
    const paidInt = Math.max(0, Math.min(360, Math.round(Number(installmentsPaid) || 0)));
    const totalInt = Math.max(1, Math.min(360, Math.round(Number(installmentsTotal) || 1)));
    const cleanMethod = paymentMethod.trim().slice(0, 80);
    const cleanOwner = ownerName.trim().slice(0, 80);
    const cleanNotes = notes.trim().slice(0, 300);

    if (!cleanName) {
      setErrorMsg('Indicá el nombre de la suscripción o plan de cuotas.');
      return;
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      setErrorMsg('Ingresá un monto válido mayor a 0.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateFamilyDoc('familySubscriptions', editingId, {
          name: cleanName,
          kind,
          category: cleanCat,
          amount: amountNum,
          billingCycle,
          billingDay: dayInt,
          paymentMethod: cleanMethod ? cleanMethod : deleteField(),
          ownerName: cleanOwner ? cleanOwner : deleteField(),
          installmentsPaid: kind === 'installment' ? paidInt : deleteField(),
          installmentsTotal: kind === 'installment' ? Math.max(paidInt, totalInt) : deleteField(),
          status,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
        setFeedbackMsg(`"${cleanName}" actualizado.`);
      } else {
        await createFamilyDoc(
          'familySubscriptions',
          {
            name: cleanName,
            kind,
            category: cleanCat,
            amount: amountNum,
            billingCycle,
            billingDay: dayInt,
            ...(cleanMethod ? { paymentMethod: cleanMethod } : {}),
            ...(cleanOwner ? { ownerName: cleanOwner } : {}),
            ...(kind === 'installment'
              ? { installmentsPaid: paidInt, installmentsTotal: Math.max(paidInt, totalInt) }
              : {}),
            status,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'sub'
        );
        setFeedbackMsg(`"${cleanName}" agregado al control recurrente.`);
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: FamilySubscription, nextStatus: FamilySubscription['status']) => {
    if (!editable) return;
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      await updateFamilyDoc('familySubscriptions', item.id, { status: nextStatus });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRegisterPayment = async (item: FamilySubscription) => {
    if (!editable || !authUser) return;
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const nextPaid =
        item.kind === 'installment' && typeof item.installmentsTotal === 'number'
          ? Math.min(item.installmentsTotal, (item.installmentsPaid || 0) + 1)
          : undefined;

      if (canSyncFinances) {
        const now = new Date();
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const installmentTag =
          item.kind === 'installment' && typeof item.installmentsTotal === 'number'
            ? `Cuota ${nextPaid}/${item.installmentsTotal}`
            : undefined;
        await createFamilyDoc(
          'finances',
          {
            type: 'fixed_expense',
            amount: item.amount,
            date: todayISO(),
            time: hhmm,
            description: `${item.name}${installmentTag ? ` (${installmentTag})` : ''}`.slice(0, 180),
            category: item.category.slice(0, 60),
            memberUid: authUser.uid,
            memberName: (item.ownerName || currentMember?.displayName || 'Familia').slice(0, 80),
            paymentMethod: (item.paymentMethod || 'Tarjeta / Débito').slice(0, 60),
            accountName: 'Cuenta familiar',
            isRecurring: item.kind === 'subscription',
            ...(installmentTag ? { installmentInfo: installmentTag.slice(0, 40) } : {}),
            notes: 'Registrado desde Suscripciones y Cuotas',
          },
          'tx',
          {
            title: `Pago registrado: ${item.name}`,
            module: 'Finanzas',
            amount: item.amount,
          }
        );
      }

      if (item.kind === 'installment' && typeof nextPaid === 'number') {
        const finished = typeof item.installmentsTotal === 'number' && nextPaid >= item.installmentsTotal;
        await updateFamilyDoc('familySubscriptions', item.id, {
          installmentsPaid: nextPaid,
          ...(finished ? { status: 'cancelled' } : {}),
        });
      }

      setFeedbackMsg(
        canSyncFinances
          ? `Se registró el pago de "${item.name}" en Finanzas.`
          : `Cuota actualizada para "${item.name}".`
      );
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familySubscriptions', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Repeat className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Suscripciones y Cuotas Activas
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Controlá débitos recurrentes, cuotas con vencimiento y cuánto ahorrás al pausar servicios.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Agregar cargo recurrente
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          <button type="button" onClick={() => setFeedbackMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Costo mensual activo</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatMoney(metrics.monthlyActive, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Equivalente mensual prorrateado</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Proyección anual</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
            {formatMoney(metrics.yearlyProjected, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Impacto en 12 meses</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Saldo en cuotas pendientes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatMoney(metrics.activeInstallmentsRemaining, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Cuotas restantes por abonar</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
            Ahorro por pausas/bajas
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatMoney(metrics.monthlySaved, currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Por mes liberado</p>
        </div>
      </div>

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar suscripción o cuota' : 'Nueva suscripción o plan en cuotas'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingId && (
            <div className="flex flex-wrap gap-1.5">
              {SUBSCRIPTION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nombre del servicio o compra
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Ej: Netflix Familiar, Heladera 12 cuotas"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tipo</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as FamilySubscription['kind'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="subscription">Suscripción / Débito fijo</option>
                <option value="installment">Compra en cuotas</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {BUDGET_PRESET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Monto por ciclo ({currency})
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Ej: 12500"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Frecuencia</label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as FamilySubscription['billingCycle'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="monthly">Mensual</option>
                <option value="yearly">Anual</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Día de cobro (1-31)</label>
              <input
                type="number"
                min={1}
                max={31}
                value={billingDay}
                onChange={(e) => setBillingDay(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FamilySubscription['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="active">Activa</option>
                <option value="paused">Pausada (simular ahorro)</option>
                <option value="cancelled">Dada de baja / Finalizada</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Medio de pago</label>
              <input
                type="text"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                maxLength={80}
                placeholder="Visa, Mercado Pago, Débito..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Titular / Responsable</label>
              <select
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">Hogar / Compartido</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            {kind === 'installment' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Cuotas pagas</label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={installmentsPaid}
                    onChange={(e) => setInstallmentsPaid(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Total de cuotas</label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={installmentsTotal}
                    onChange={(e) => setInstallmentsTotal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Notas (opcional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                placeholder="Plan contratado, usuario o condiciones de renovación"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar suscripción, cuota, tarjeta o titular..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'subscription', 'installment'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                kindFilter === k
                  ? 'accent-bg text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {k === 'all' ? 'Todos' : k === 'subscription' ? 'Suscripciones' : 'Cuotas'}
            </button>
          ))}
          {(['all', 'active', 'paused', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? 'Cualquier estado' : st === 'active' ? 'Activas' : st === 'paused' ? 'Pausadas' : 'Bajas'}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <CreditCard className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Sin suscripciones o cuotas registradas
          </p>
          <p className="text-xs text-slate-500">
            Cargá plataformas digitales, internet o compras en cuotas para evitar cargos sorpresa.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const paid = item.installmentsPaid ?? 0;
            const total = item.installmentsTotal ?? 0;
            const instPct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 space-y-3 ${
                  item.status === 'active'
                    ? 'border-slate-200 dark:border-slate-800'
                    : 'border-slate-200/70 dark:border-slate-800/60 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.name}</h3>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {item.kind === 'installment' ? 'Cuotas' : 'Suscripción'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          item.status === 'active'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : item.status === 'paused'
                            ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {item.status === 'active' ? 'Activa' : item.status === 'paused' ? 'Pausada' : 'Baja'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {item.category} · Día {item.billingDay} ({item.billingCycle === 'monthly' ? 'Mensual' : 'Anual'})
                      {item.paymentMethod ? ` · ${item.paymentMethod}` : ''}
                      {item.ownerName ? ` · ${item.ownerName}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMoney(item.amount, currency)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {item.billingCycle === 'yearly'
                        ? `${formatMoney(item.amount / 12, currency)}/mes`
                        : `${formatMoney(item.amount * 12, currency)}/año`}
                    </p>
                  </div>
                </div>

                {item.kind === 'installment' && total > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Progreso de cuotas</span>
                      <span className="font-mono font-semibold">
                        {paid} / {total} ({instPct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${instPct}%` }} />
                    </div>
                  </div>
                )}

                {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}

                {editable && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.status === 'active' && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleRegisterPayment(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          {canSyncFinances ? 'Registrar pago en Finanzas' : '+1 cuota paga'}
                        </button>
                      )}
                      {item.status === 'active' ? (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleStatus(item, 'paused')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          Pausar
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleStatus(item, 'active')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          Reactivar
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-indigo-500 shrink-0" />
          Pausar una suscripción no cancela el servicio externo: te muestra cuánto dinero mensual liberaría la familia.
        </span>
        <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
      </div>
    </div>
  );
};
