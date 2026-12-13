import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Check,
  ClipboardList,
  Package,
  Percent,
  Plus,
  RefreshCw,
  Scale,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  formatMoney,
  SHOPPING_CATEGORIES,
  type CurrencyCode,
  type ShoppingItem,
} from '../types';
import { AttachmentField } from './AttachmentField';
import {
  computeProductPriceTrends,
  getCategoryAccentDot,
  getItemQtyCount,
  getItemUnitPrice,
  HOUSEHOLD_ESSENTIALS_GROUPS,
  parseBulkShoppingLines,
  round2,
  type ParsedBulkItem,
} from '../utils/shoppingSmartHelpers';

/* ─────────────────────────────────────────────────────────────────────────── */
/* 1. Bulk Paste / Multi-Item Quick Loader Modal                              */
/* ─────────────────────────────────────────────────────────────────────────── */
export const BulkPasteModal: React.FC<{
  isOpen: boolean;
  targetListLabel: string;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirmImport: (items: ParsedBulkItem[]) => Promise<void>;
}> = ({ isOpen, targetListLabel, currency, onClose, onConfirmImport }) => {
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedBulkItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setRawText('');
      setParsed([]);
    }
  }, [isOpen]);

  const handleParse = (text: string) => {
    setRawText(text);
    setParsed(parseBulkShoppingLines(text));
  };

  if (!isOpen) return null;

  const selectedItems = parsed.filter((i) => i.selected && i.name.trim());
  const totalEst = round2(selectedItems.reduce((s, i) => s + i.estimatedPrice, 0));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[90dvh] flex flex-col">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 accent-text" />
              Cargar varios productos a la vez
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pegá una lista de WhatsApp o escribí un producto por línea en{' '}
              <strong className="text-slate-700 dark:text-slate-200">{targetListLabel}</strong>. Detecta cantidad, precio ($) y pasillo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Escribí o pegá los productos:
            </span>
            <button
              type="button"
              onClick={() =>
                handleParse(
                  '2 Leche entera $1400\n1 kg Tomates $2200\n1.5 kg Pechuga de pollo\nPan lactal\n2 Lavandina'
                )
              }
              className="text-xs accent-text hover:underline font-medium"
            >
              Probar ejemplo
            </button>
          </div>
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => handleParse(e.target.value)}
            placeholder={'Ej.\n2 Leche entera $1500\n1.5 kg Papas\nPechuga de pollo\nDetergente x2 $2800'}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs leading-relaxed"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 min-h-[120px] pr-1">
          {parsed.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500">
              Escribí al menos una línea arriba para previsualizar categorías, cantidades y subtotales.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {parsed.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs ${
                    item.selected ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-950/60 opacity-60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) => {
                      const next = [...parsed];
                      next[idx] = { ...item, selected: e.target.checked };
                      setParsed(next);
                    }}
                    className="w-4 h-4 shrink-0"
                    aria-label={`Incluir ${item.name}`}
                  />
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => {
                      const next = [...parsed];
                      next[idx] = { ...item, name: e.target.value };
                      setParsed(next);
                    }}
                    className="flex-1 min-w-[140px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-medium"
                  />
                  <input
                    type="text"
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...parsed];
                      const val = e.target.value;
                      const match = val.match(/^(\d+(?:[.,]\d+)?)/);
                      const q = match ? Math.max(0.01, round2(Number(match[1].replace(',', '.')) || 1)) : item.qtyCount;
                      next[idx] = {
                        ...item,
                        quantity: val,
                        qtyCount: q,
                        estimatedPrice: round2(item.unitPrice * q),
                      };
                      setParsed(next);
                    }}
                    className="w-20 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={item.unitPrice || ''}
                    onChange={(e) => {
                      const next = [...parsed];
                      const u = Math.max(0, round2(Number(e.target.value) || 0));
                      next[idx] = {
                        ...item,
                        unitPrice: u,
                        estimatedPrice: round2(u * item.qtyCount),
                      };
                      setParsed(next);
                    }}
                    placeholder="$ Unit."
                    className="w-24 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                  />
                  <select
                    value={item.category}
                    onChange={(e) => {
                      const next = [...parsed];
                      next[idx] = { ...item, category: e.target.value };
                      setParsed(next);
                    }}
                    className="w-32 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                  >
                    {SHOPPING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 tabular-nums">
            {selectedItems.length} seleccionado(s)
            {totalEst > 0 ? ` · Estimado: ${formatMoney(totalEst, currency)}` : ''}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving || selectedItems.length === 0}
              onClick={async () => {
                setSaving(true);
                try {
                  await onConfirmImport(selectedItems);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Agregando...' : `Agregar ${selectedItems.length} producto(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* 2. Essentials & Family Favorites Modal ("Básicos y Frecuentes")            */
/* ─────────────────────────────────────────────────────────────────────────── */
export const EssentialsCatalogModal: React.FC<{
  isOpen: boolean;
  targetListLabel: string;
  currency: CurrencyCode;
  shoppingItems: ShoppingItem[];
  pendingNamesInTargetList: Set<string>;
  onClose: () => void;
  onAddItems: (items: { name: string; quantity: string; category: string; unitPrice: number }[]) => Promise<void>;
}> = ({
  isOpen,
  targetListLabel,
  currency,
  shoppingItems,
  pendingNamesInTargetList,
  onClose,
  onAddItems,
}) => {
  const [tab, setTab] = useState<'favorites' | 'essentials'>('favorites');
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  const trends = useMemo(() => computeProductPriceTrends(shoppingItems), [shoppingItems]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedKeys({});
    } else if (trends.length === 0) {
      setTab('essentials');
    } else {
      setTab('favorites');
    }
  }, [isOpen, trends.length]);

  if (!isOpen) return null;

  const selectedListPayload: { name: string; quantity: string; category: string; unitPrice: number }[] = [];
  if (tab === 'favorites') {
    trends.forEach((t) => {
      if (selectedKeys[`fav_${t.name}`]) {
        selectedListPayload.push({
          name: t.name,
          quantity: t.lastQuantityLabel || '1 u',
          category: t.category,
          unitPrice: t.latestPrice,
        });
      }
    });
  } else {
    HOUSEHOLD_ESSENTIALS_GROUPS.forEach((grp) => {
      grp.items.forEach((it) => {
        const k = `ess_${grp.category}_${it.name}`;
        if (selectedKeys[k]) {
          selectedListPayload.push({
            name: it.name,
            quantity: it.defaultQty,
            category: grp.category,
            unitPrice: 0,
          });
        }
      });
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[90dvh] flex flex-col">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 accent-text" />
              Básicos y compras frecuentes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reponé con un toque productos habituales o elegí varios para sumar a{' '}
              <strong className="text-slate-700 dark:text-slate-200">{targetListLabel}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('favorites');
              setSelectedKeys({});
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'favorites'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Tus frecuentes ({trends.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('essentials');
              setSelectedKeys({});
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'essentials'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Canasta básica sugerida
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {tab === 'favorites' ? (
            trends.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Todavía no hay historial de compras repetidas
                </p>
                <p className="text-xs text-slate-500">
                  A medida que marques compras con precio, aquí aparecerán tus productos más frecuentes con su último valor pagado.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {trends.slice(0, 40).map((t) => {
                  const inList = pendingNamesInTargetList.has(t.name.trim().toLowerCase());
                  const key = `fav_${t.name}`;
                  return (
                    <div key={key} className="p-3 flex items-center justify-between gap-2.5 bg-white dark:bg-slate-900">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedKeys[key])}
                          onChange={(e) =>
                            setSelectedKeys((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="w-4 h-4 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {t.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                            {t.category} · {t.purchaseCount} {t.purchaseCount === 1 ? 'compra' : 'compras'} · Último:{' '}
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                              {formatMoney(t.latestPrice, currency)}
                            </span>
                            {typeof t.deltaPercent === 'number' && t.deltaPercent !== 0 && (
                              <span
                                className={`ml-1.5 font-mono font-medium ${
                                  t.deltaPercent > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                ({t.deltaPercent > 0 ? `+${t.deltaPercent}%` : `${t.deltaPercent}%`})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={addingKey === key}
                        onClick={async () => {
                          setAddingKey(key);
                          try {
                            await onAddItems([
                              {
                                name: t.name,
                                quantity: t.lastQuantityLabel || '1 u',
                                category: t.category,
                                unitPrice: t.latestPrice,
                              },
                            ]);
                          } finally {
                            setAddingKey(null);
                          }
                        }}
                        className={`px-3 min-h-[34px] rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                          inList
                            ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            : 'accent-bg text-white'
                        }`}
                      >
                        {addingKey === key ? '...' : inList ? '+ Otro' : '+ Agregar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {HOUSEHOLD_ESSENTIALS_GROUPS.map((grp) => (
                <div key={grp.category} className="space-y-2">
                  <div className="flex items-center gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                    <span className={`w-2 h-2 rounded-full ${getCategoryAccentDot(grp.category)}`} />
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {grp.category}
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {grp.items.map((it) => {
                      const key = `ess_${grp.category}_${it.name}`;
                      const inList = pendingNamesInTargetList.has(it.name.trim().toLowerCase());
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2 bg-white dark:bg-slate-900"
                        >
                          <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedKeys[key])}
                              onChange={(e) =>
                                setSelectedKeys((prev) => ({ ...prev, [key]: e.target.checked }))
                              }
                              className="w-4 h-4 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                {it.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {it.defaultQty}
                                {inList ? ' · Ya en lista' : ''}
                              </p>
                            </div>
                          </label>
                          <button
                            type="button"
                            disabled={addingKey === key}
                            onClick={async () => {
                              setAddingKey(key);
                              try {
                                await onAddItems([
                                  {
                                    name: it.name,
                                    quantity: it.defaultQty,
                                    category: grp.category,
                                    unitPrice: 0,
                                  },
                                ]);
                              } finally {
                                setAddingKey(null);
                              }
                            }}
                            className="p-1.5 rounded-lg accent-soft-bg accent-text hover:opacity-90 shrink-0"
                            title="Agregar ahora"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-500 tabular-nums">
            {selectedListPayload.length > 0
              ? `${selectedListPayload.length} marcado(s) para sumar`
              : 'Tocá + o marcá varios a la vez'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cerrar
            </button>
            {selectedListPayload.length > 0 && (
              <button
                type="button"
                disabled={savingBatch}
                onClick={async () => {
                  setSavingBatch(true);
                  try {
                    await onAddItems(selectedListPayload);
                    setSelectedKeys({});
                    onClose();
                  } finally {
                    setSavingBatch(false);
                  }
                }}
                className="px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingBatch ? 'Agregando...' : `Sumar ${selectedListPayload.length}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* 3. Price-per-Unit & Promo Comparator ("¿Qué conviene más?")                */
/* ─────────────────────────────────────────────────────────────────────────── */
type CompareUnit = 'g' | 'kg' | 'ml' | 'l' | 'u';

function normalizeToBaseUnit(amount: number, unit: CompareUnit): { baseQty: number; baseLabel: string } {
  if (unit === 'kg') return { baseQty: amount * 1000, baseLabel: 'kg' };
  if (unit === 'g') return { baseQty: amount, baseLabel: 'kg' };
  if (unit === 'l') return { baseQty: amount * 1000, baseLabel: 'L' };
  if (unit === 'ml') return { baseQty: amount, baseLabel: 'L' };
  return { baseQty: amount, baseLabel: 'unidad' };
}

export const PriceComparatorModal: React.FC<{
  isOpen: boolean;
  currency: CurrencyCode;
  onClose: () => void;
}> = ({ isOpen, currency, onClose }) => {
  const [mode, setMode] = useState<'units' | 'promos'>('units');
  const [options, setOptions] = useState([
    { label: 'Opción A', price: '', amount: '', unit: 'g' as CompareUnit },
    { label: 'Opción B', price: '', amount: '', unit: 'kg' as CompareUnit },
    { label: 'Opción C (opcional)', price: '', amount: '', unit: 'g' as CompareUnit },
  ]);

  // Promo calculator state
  const [promoPrice, setPromoPrice] = useState('');
  const [promoType, setPromoType] = useState<'2x1' | '3x2' | '2nd50' | '2nd70' | 'pct'>('2nd70');
  const [customPct, setCustomPct] = useState('20');

  if (!isOpen) return null;

  const computedOptions = options
    .map((opt, idx) => {
      const p = Number(opt.price) || 0;
      const a = Number(opt.amount) || 0;
      if (p <= 0 || a <= 0) return null;
      const { baseQty, baseLabel } = normalizeToBaseUnit(a, opt.unit);
      const scaleFactor = baseLabel === 'kg' || baseLabel === 'L' ? 1000 : 1;
      const perStandardUnit = round2((p / baseQty) * scaleFactor);
      return {
        idx,
        label: opt.label,
        price: p,
        amount: a,
        unit: opt.unit,
        baseLabel,
        perStandardUnit,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const sortedByBest = [...computedOptions].sort((a, b) => a.perStandardUnit - b.perStandardUnit);
  const bestOption = sortedByBest[0];
  const worstOption = sortedByBest.length > 1 ? sortedByBest[sortedByBest.length - 1] : undefined;
  const savingsPct =
    bestOption && worstOption && worstOption.perStandardUnit > 0
      ? Math.round(((worstOption.perStandardUnit - bestOption.perStandardUnit) / worstOption.perStandardUnit) * 100)
      : 0;

  // Promo calculation
  const baseUnitPromoPrice = Math.max(0, Number(promoPrice) || 0);
  const promoSummary = (() => {
    if (baseUnitPromoPrice <= 0) return null;
    if (promoType === '2x1') {
      return { units: 2, total: baseUnitPromoPrice, perUnit: round2(baseUnitPromoPrice / 2), discountPct: 50, saved: baseUnitPromoPrice };
    }
    if (promoType === '3x2') {
      const total = round2(baseUnitPromoPrice * 2);
      return { units: 3, total, perUnit: round2(total / 3), discountPct: 33, saved: baseUnitPromoPrice };
    }
    if (promoType === '2nd50') {
      const total = round2(baseUnitPromoPrice * 1.5);
      return { units: 2, total, perUnit: round2(total / 2), discountPct: 25, saved: round2(baseUnitPromoPrice * 0.5) };
    }
    if (promoType === '2nd70') {
      const total = round2(baseUnitPromoPrice * 1.3);
      return { units: 2, total, perUnit: round2(total / 2), discountPct: 35, saved: round2(baseUnitPromoPrice * 0.7) };
    }
    const pct = Math.min(99, Math.max(0, Number(customPct) || 0));
    const perUnit = round2(baseUnitPromoPrice * (1 - pct / 100));
    return { units: 1, total: perUnit, perUnit, discountPct: pct, saved: round2(baseUnitPromoPrice - perUnit) };
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="w-4 h-4 accent-text" />
              Comparador de precios y ofertas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculá qué envase conviene más por kilo, litro o unidad, o cuánto ahorrás con una promo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('units')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'units'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Comparar envases
          </button>
          <button
            type="button"
            onClick={() => setMode('promos')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'promos'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Calculadora de ofertas
          </button>
        </div>

        {mode === 'units' ? (
          <div className="space-y-3">
            {options.map((opt, idx) => {
              const comp = computedOptions.find((c) => c.idx === idx);
              const isWinner = bestOption && comp && bestOption.idx === idx && computedOptions.length >= 2;
              return (
                <div
                  key={opt.label}
                  className={`rounded-xl border p-3 space-y-2 ${
                    isWinner
                      ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {opt.label}
                    </span>
                    {comp && (
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          isWinner ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {formatMoney(comp.perStandardUnit, currency)} / {comp.baseLabel}
                        {isWinner ? ' · Mejor precio' : ''}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={opt.price}
                      onChange={(e) => {
                        const next = [...options];
                        next[idx] = { ...opt, price: e.target.value };
                        setOptions(next);
                      }}
                      placeholder={`Precio (${currency})`}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono tabular-nums"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={opt.amount}
                      onChange={(e) => {
                        const next = [...options];
                        next[idx] = { ...opt, amount: e.target.value };
                        setOptions(next);
                      }}
                      placeholder="Contenido"
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono tabular-nums"
                    />
                    <select
                      value={opt.unit}
                      onChange={(e) => {
                        const next = [...options];
                        next[idx] = { ...opt, unit: e.target.value as CompareUnit };
                        setOptions(next);
                      }}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="g">gramos (g)</option>
                      <option value="kg">kilos (kg)</option>
                      <option value="ml">mililitros (ml)</option>
                      <option value="l">litros (L)</option>
                      <option value="u">unidades (u)</option>
                    </select>
                  </div>
                </div>
              );
            })}

            {bestOption && computedOptions.length >= 2 && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Conviene {bestOption.label}: {formatMoney(bestOption.perStandardUnit, currency)} por {bestOption.baseLabel}
                </p>
                {savingsPct > 0 && (
                  <p className="text-emerald-700/90 dark:text-emerald-300/80 tabular-nums">
                    Ahorrás un {savingsPct}% frente a la opción más cara ({worstOption?.label}).
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Precio regular por unidad
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={promoPrice}
                  onChange={(e) => setPromoPrice(e.target.value)}
                  placeholder="Ej. 3200"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Tipo de promoción
                </label>
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as typeof promoType)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="2x1">2x1 (llevás 2, pagás 1)</option>
                  <option value="3x2">3x2 (llevás 3, pagás 2)</option>
                  <option value="2nd50">2da unidad al 50%</option>
                  <option value="2nd70">2da unidad al 70%</option>
                  <option value="pct">Descuento directo (%)</option>
                </select>
              </div>
            </div>

            {promoType === 'pct' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Porcentaje de descuento (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="99"
                  value={customPct}
                  onChange={(e) => setCustomPct(e.target.value)}
                  className="w-32 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                />
              </div>
            )}

            {promoSummary && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Pagás llevando {promoSummary.units} u.:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(promoSummary.total, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Precio real por cada unidad:</span>
                  <span className="font-mono font-bold accent-text text-base tabular-nums">
                    {formatMoney(promoSummary.perUnit, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/80 dark:border-slate-800">
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Descuento efectivo real: {promoSummary.discountPct}%
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Ahorrás {formatMoney(promoSummary.saved, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* 4. Batch Checkout Modal ("Cierre de Changuito / Ticket Único")             */
/* ─────────────────────────────────────────────────────────────────────────── */
export interface BatchCheckoutLine {
  item: ShoppingItem;
  qty: number;
  unitPrice: number;
}

export const BatchCheckoutModal: React.FC<{
  isOpen: boolean;
  items: ShoppingItem[];
  listName: string;
  currency: CurrencyCode;
  canSyncFinances: boolean;
  canSyncInventory: boolean;
  accountOptions: string[];
  onClose: () => void;
  onConfirmBatch: (params: {
    lines: BatchCheckoutLine[];
    discountAmount: number;
    discountLabel: string;
    paymentMethod: string;
    accountName: string;
    attachmentId?: string;
    syncFinances: boolean;
    syncInventory: boolean;
  }) => Promise<void>;
}> = ({
  isOpen,
  items,
  listName,
  currency,
  canSyncFinances,
  canSyncInventory,
  accountOptions,
  onClose,
  onConfirmBatch,
}) => {
  const [lines, setLines] = useState<BatchCheckoutLine[]>([]);
  const [discountMode, setDiscountMode] = useState<'none' | 'percent' | 'fixed'>('none');
  const [discountInput, setDiscountInput] = useState('');
  const [paidWithCash, setPaidWithCash] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Débito');
  const [accountName, setAccountName] = useState(accountOptions[0] || 'Cuenta familiar');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [syncFinances, setSyncFinances] = useState(canSyncFinances);
  const [syncInventory, setSyncInventory] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLines(
        items.map((item) => ({
          item,
          qty: getItemQtyCount(item),
          unitPrice: getItemUnitPrice(item),
        }))
      );
      setDiscountMode('none');
      setDiscountInput('');
      setPaidWithCash('');
      setPaymentMethod('Débito');
      setAccountName(accountOptions[0] || 'Cuenta familiar');
      setAttachmentId(undefined);
      setSyncFinances(canSyncFinances);
      setSyncInventory(false);
    }
  }, [isOpen, items, accountOptions, canSyncFinances]);

  if (!isOpen) return null;

  const grossTotal = round2(lines.reduce((s, l) => s + l.qty * l.unitPrice, 0));
  const rawDiscVal = Math.max(0, Number(discountInput) || 0);
  const discountAmount =
    discountMode === 'percent'
      ? round2(grossTotal * (Math.min(100, rawDiscVal) / 100))
      : discountMode === 'fixed'
      ? Math.min(grossTotal, round2(rawDiscVal))
      : 0;
  const netTotal = Math.max(0, round2(grossTotal - discountAmount));
  const cashNum = Math.max(0, Number(paidWithCash) || 0);
  const changeAmount = cashNum > 0 ? round2(cashNum - netTotal) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const discountLabel =
              discountAmount > 0
                ? discountMode === 'percent'
                  ? `Desc. ${rawDiscVal}%`
                  : `Desc. ${formatMoney(discountAmount, currency)}`
                : '';
            await onConfirmBatch({
              lines,
              discountAmount,
              discountLabel,
              paymentMethod,
              accountName,
              attachmentId,
              syncFinances,
              syncInventory,
            });
            onClose();
          } finally {
            setSaving(false);
          }
        }}
        className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] flex flex-col"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 accent-text" />
              Cierre de changuito ({lines.length} productos)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Confirmá precios reales de caja en {listName}, aplicá descuentos o promos y generá un ticket único.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[140px]">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {lines.map((line, idx) => {
              const sub = round2(line.qty * line.unitPrice);
              return (
                <div key={line.item.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-white dark:bg-slate-900 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{line.item.name}</p>
                    <p className="text-[11px] text-slate-500">{line.item.category}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={line.qty}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, qty: Math.max(0.01, Number(e.target.value) || 1) };
                        setLines(next);
                      }}
                      aria-label={`Cantidad ${line.item.name}`}
                      className="w-16 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                    />
                    <span className="text-slate-400">×</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={line.unitPrice || ''}
                      placeholder="Unit."
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, unitPrice: Math.max(0, Number(e.target.value) || 0) };
                        setLines(next);
                      }}
                      aria-label={`Precio unitario ${line.item.name}`}
                      className="w-24 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                    />
                    <span className="w-24 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatMoney(sub, currency)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Discount + Change Calculator */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 accent-text" />
                Descuento / Promo bancaria
              </span>
              <select
                value={discountMode}
                onChange={(e) => setDiscountMode(e.target.value as typeof discountMode)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
              >
                <option value="none">Sin descuento</option>
                <option value="percent">% Porcentaje</option>
                <option value="fixed">Monto fijo ({currency})</option>
              </select>
            </div>
            {discountMode !== 'none' && (
              <input
                type="number"
                min="0"
                step="any"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountMode === 'percent' ? 'Ej. 15 (%)' : 'Ej. 5000'}
                className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono tabular-nums"
              />
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 accent-text" />
              Calculadora de vuelto (opcional)
            </span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={paidWithCash}
                onChange={(e) => setPaidWithCash(e.target.value)}
                placeholder="Pagás con..."
                className="flex-1 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono tabular-nums"
              />
              {cashNum > 0 && (
                <span
                  className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                    changeAmount >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {changeAmount >= 0 ? `Vuelto: ${formatMoney(changeAmount, currency)}` : `Falta: ${formatMoney(Math.abs(changeAmount), currency)}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Summary & Sync Options */}
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-emerald-800 dark:text-emerald-300 tabular-nums">
            <span>Subtotal: {formatMoney(grossTotal, currency)}</span>
            {discountAmount > 0 && (
              <span className="ml-2">· Ahorro: -{formatMoney(discountAmount, currency)}</span>
            )}
          </div>
          <span className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
            Total final: {formatMoney(netTotal, currency)}
          </span>
        </div>

        <div className="space-y-2.5 shrink-0">
          <AttachmentField
            attachmentId={attachmentId}
            onChange={setAttachmentId}
            label="Adjuntar ticket único de la compra"
            compact
          />

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {canSyncFinances && (
              <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncFinances}
                  onChange={(e) => setSyncFinances(e.target.checked)}
                />
                Registrar 1 gasto consolidado en Finanzas
              </label>
            )}
            {canSyncInventory && (
              <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncInventory}
                  onChange={(e) => setSyncInventory(e.target.checked)}
                />
                Sumar también al Inventario del hogar
              </label>
            )}
          </div>

          {syncFinances && canSyncFinances && (
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="Débito">Débito</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Crédito">Crédito</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Billetera virtual">Billetera virtual</option>
              </select>
              <select
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {accountOptions.map((acc) => (
                  <option key={acc} value={acc}>{acc}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-1 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || lines.length === 0}
            className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'Confirmando...' : `Confirmar ${lines.length} compra(s)`}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* 5. Selective Import Preview Modal (From Inventory or Weekly Meals)         */
/* ─────────────────────────────────────────────────────────────────────────── */
export interface ImportCandidate {
  id: string;
  selected: boolean;
  name: string;
  quantity: string;
  qtyCount: number;
  category: string;
  reason: string;
}

export const ImportPreviewModal: React.FC<{
  isOpen: boolean;
  source: 'inventory' | 'meals';
  targetListLabel: string;
  candidates: ImportCandidate[];
  onClose: () => void;
  onConfirmImport: (selected: ImportCandidate[]) => Promise<void>;
}> = ({ isOpen, source, targetListLabel, candidates, onClose, onConfirmImport }) => {
  const [rows, setRows] = useState<ImportCandidate[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setRows(candidates);
  }, [isOpen, candidates]);

  if (!isOpen) return null;

  const selected = rows.filter((r) => r.selected);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] flex flex-col">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {source === 'inventory' ? (
                <RefreshCw className="w-4 h-4 accent-text" />
              ) : (
                <Utensils className="w-4 h-4 accent-text" />
              )}
              {source === 'inventory' ? 'Importar faltantes de Inventario' : 'Importar ingredientes del Menú'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Elegí qué ítems sumar a <strong className="text-slate-700 dark:text-slate-200">{targetListLabel}</strong> y ajustá sus cantidades.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-500 tabular-nums">
            {rows.length} sugerido(s) · {selected.length} seleccionado(s)
          </span>
          {rows.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: true })))}
                className="accent-text font-medium hover:underline"
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
                className="text-slate-500 hover:underline"
              >
                Ninguno
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[120px]">
          {rows.length === 0 ? (
            <div className="py-10 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {source === 'inventory'
                  ? 'No tenés productos faltantes o con bajo stock sin agregar'
                  : 'No hay ingredientes nuevos pendientes del menú semanal'}
              </p>
              <p className="text-xs text-slate-500">
                {source === 'inventory'
                  ? 'Todo el inventario está cubierto o ya figura en tu lista de compras.'
                  : 'Todos los ingredientes planificados ya están en la despensa o en la lista.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {rows.map((row, idx) => (
                <div key={row.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs bg-white dark:bg-slate-900">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, selected: e.target.checked };
                      setRows(next);
                    }}
                    className="w-4 h-4 shrink-0"
                  />
                  <div className="flex-1 min-w-[140px]">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{row.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{row.reason}</p>
                  </div>
                  <input
                    type="text"
                    value={row.quantity}
                    onChange={(e) => {
                      const next = [...rows];
                      const val = e.target.value;
                      const m = val.match(/^(\d+(?:[.,]\d+)?)/);
                      const q = m ? Math.max(0.01, round2(Number(m[1].replace(',', '.')) || 1)) : row.qtyCount;
                      next[idx] = { ...row, quantity: val, qtyCount: q };
                      setRows(next);
                    }}
                    className="w-20 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                  />
                  <select
                    value={row.category}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, category: e.target.value };
                      setRows(next);
                    }}
                    className="w-32 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                  >
                    {SHOPPING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Cerrar
          </button>
          {rows.length > 0 && (
            <button
              type="button"
              disabled={saving || selected.length === 0}
              onClick={async () => {
                setSaving(true);
                try {
                  await onConfirmImport(selected);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Importando...' : `Importar ${selected.length}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* 6. Analytics & Price History Modal ("Análisis y Variación de Precios")     */
/* ─────────────────────────────────────────────────────────────────────────── */
export const ShoppingAnalyticsModal: React.FC<{
  isOpen: boolean;
  currency: CurrencyCode;
  listScopedItems: ShoppingItem[];
  allShoppingItems: ShoppingItem[];
  activeListName: string;
  onClose: () => void;
}> = ({ isOpen, currency, listScopedItems, allShoppingItems, activeListName, onClose }) => {
  const [tab, setTab] = useState<'overview' | 'prices' | 'members'>('overview');

  const analytics = useMemo(() => {
    const purchased = listScopedItems.filter((i) => i.checked);
    const pending = listScopedItems.filter((i) => !i.checked);
    const totalSpent = round2(purchased.reduce((s, i) => s + (i.actualPrice ?? i.estimatedPrice ?? 0), 0));
    const totalEst = round2(pending.reduce((s, i) => s + (i.estimatedPrice || 0), 0));

    // Category breakdown
    const catMap = new Map<string, { spent: number; pendingEst: number; count: number }>();
    listScopedItems.forEach((i) => {
      const cur = catMap.get(i.category) || { spent: 0, pendingEst: 0, count: 0 };
      cur.count += 1;
      if (i.checked) cur.spent = round2(cur.spent + (i.actualPrice ?? i.estimatedPrice ?? 0));
      else cur.pendingEst = round2(cur.pendingEst + (i.estimatedPrice || 0));
      catMap.set(i.category, cur);
    });
    const byCategory = Array.from(catMap.entries())
      .map(([cat, data]) => ({ cat, ...data, total: round2(data.spent + data.pendingEst) }))
      .sort((a, b) => b.total - a.total || b.count - a.count);

    // Member breakdown
    const memMap = new Map<string, { spent: number; pendingCount: number; purchasedCount: number }>();
    listScopedItems.forEach((i) => {
      const name = (i.assigneeName || 'Sin asignar').trim();
      const cur = memMap.get(name) || { spent: 0, pendingCount: 0, purchasedCount: 0 };
      if (i.checked) {
        cur.purchasedCount += 1;
        cur.spent = round2(cur.spent + (i.actualPrice ?? i.estimatedPrice ?? 0));
      } else {
        cur.pendingCount += 1;
      }
      memMap.set(name, cur);
    });
    const byMember = Array.from(memMap.entries())
      .map(([member, data]) => ({ member, ...data }))
      .sort((a, b) => b.spent - a.spent || b.pendingCount - a.pendingCount);

    // Estimate deviations
    const deviations = purchased
      .filter((i) => typeof i.actualPrice === 'number' && i.estimatedPrice > 0 && i.actualPrice !== i.estimatedPrice)
      .map((i) => ({
        id: i.id,
        name: i.name,
        estimated: i.estimatedPrice,
        actual: i.actualPrice!,
        diff: round2(i.actualPrice! - i.estimatedPrice),
      }))
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
      .slice(0, 8);

    // Real price evolution across all family items
    const trends = computeProductPriceTrends(allShoppingItems).filter(
      (t) => typeof t.previousPrice === 'number'
    );

    return { totalSpent, totalEst, purchasedCount: purchased.length, pendingCount: pending.length, byCategory, byMember, deviations, trends };
  }, [listScopedItems, allShoppingItems]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[90dvh] flex flex-col">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 accent-text" />
              Análisis de compras · {activeListName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Resumen real por rubros, variaciones de precios registrados y reparto entre integrantes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start shrink-0">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'overview'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Por categoría
          </button>
          <button
            type="button"
            onClick={() => setTab('prices')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'prices'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Variación de precios ({analytics.trends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'members'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Por integrante
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-xs text-slate-500">Gastado real</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatMoney(analytics.totalSpent, currency)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">{analytics.purchasedCount} comprados</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-xs text-slate-500">Pendiente estimado</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {formatMoney(analytics.totalEst, currency)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">{analytics.pendingCount} pendientes</p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">Gasto y proyección por pasillo</h3>
                {analytics.byCategory.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">Sin productos cargados en esta vista.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {analytics.byCategory.map((row) => (
                      <div key={row.cat} className="p-3 flex items-center justify-between gap-3 text-xs bg-white dark:bg-slate-900">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${getCategoryAccentDot(row.cat)}`} />
                          <span className="font-semibold text-slate-900 dark:text-white truncate">{row.cat}</span>
                          <span className="text-slate-400 tabular-nums">· {row.count}</span>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatMoney(row.spent, currency)}
                          </span>
                          {row.pendingEst > 0 && (
                            <span className="text-slate-400 ml-1.5 text-[11px]">
                              (+{formatMoney(row.pendingEst, currency)} est.)
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {analytics.deviations.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Diferencias entre estimado y precio real
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {analytics.deviations.map((d) => (
                      <div key={d.id} className="p-2.5 flex items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{d.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            Est: {formatMoney(d.estimated, currency)} · Real: {formatMoney(d.actual, currency)}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums shrink-0 ${
                            d.diff > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {d.diff > 0 ? `+${formatMoney(d.diff, currency)}` : formatMoney(d.diff, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'prices' && (
            analytics.trends.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Aún no hay comparativas de precios entre compras
                </p>
                <p className="text-xs text-slate-500">
                  Cuando registres la compra de un mismo producto dos o más veces con su precio, verás aquí cuánto subió o bajó.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {analytics.trends.map((t) => (
                  <div key={t.name} className="p-3 flex items-center justify-between gap-3 text-xs bg-white dark:bg-slate-900">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{t.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Anterior: {formatMoney(t.previousPrice || 0, currency)} → Último:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {formatMoney(t.latestPrice, currency)}
                        </strong>{' '}
                        · Prom: {formatMoney(t.avgPrice, currency)}
                      </p>
                    </div>
                    {typeof t.deltaPercent === 'number' && (
                      <div
                        className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums shrink-0 ${
                          t.deltaPercent > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : t.deltaPercent < 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {t.deltaPercent > 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : t.deltaPercent < 0 ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : null}
                        <span>{t.deltaPercent > 0 ? `+${t.deltaPercent}%` : `${t.deltaPercent}%`}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'members' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {analytics.byMember.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">Sin datos por integrante todavía.</p>
              ) : (
                analytics.byMember.map((m) => (
                  <div key={m.member} className="p-3 flex items-center justify-between gap-3 text-xs bg-white dark:bg-slate-900">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full accent-soft-bg accent-text flex items-center justify-center shrink-0">
                        <Users className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{m.member}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {m.purchasedCount} comprado(s) · {m.pendingCount} pendiente(s)
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                      {formatMoney(m.spent, currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
