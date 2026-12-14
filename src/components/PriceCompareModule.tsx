import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Minus,
  Pencil,
  Percent,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Tag,
  Ticket,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  SHOPPING_CATEGORIES,
  formatMoney,
  todayISO,
  type DealCoupon,
  type PriceRecord,
} from '../types';

type TabKey = 'comparator' | 'deals' | 'cards';

const PRICE_CATEGORIES = [
  'Supermercado',
  'Alimentos',
  'Bebidas',
  'Carnicería',
  'Verdulería',
  'Lácteos y Frescos',
  'Limpieza',
  'Higiene personal',
  'Farmacia',
  'Mascotas',
  'Otros',
];

const WEEKDAYS: { id: string; label: string; short: string }[] = [
  { id: 'lun', label: 'Lunes', short: 'Lun' },
  { id: 'mar', label: 'Martes', short: 'Mar' },
  { id: 'mie', label: 'Miércoles', short: 'Mié' },
  { id: 'jue', label: 'Jueves', short: 'Jue' },
  { id: 'vie', label: 'Viernes', short: 'Vie' },
  { id: 'sab', label: 'Sábado', short: 'Sáb' },
  { id: 'dom', label: 'Domingo', short: 'Dom' },
];

const JS_DAY_TO_ID = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

function computeNormalizedPrice(
  price: number,
  amount: number,
  unit: PriceRecord['quantityUnit']
): { normalized: number; unitLabel: string } {
  const safePrice = Math.max(0, Number(price) || 0);
  const safeAmount = Math.max(0.001, Number(amount) || 1);
  if (unit === 'g') {
    return { normalized: (safePrice / safeAmount) * 1000, unitLabel: 'kg' };
  }
  if (unit === 'kg') {
    return { normalized: safePrice / safeAmount, unitLabel: 'kg' };
  }
  if (unit === 'ml') {
    return { normalized: (safePrice / safeAmount) * 1000, unitLabel: 'L' };
  }
  if (unit === 'l') {
    return { normalized: safePrice / safeAmount, unitLabel: 'L' };
  }
  return { normalized: safePrice / safeAmount, unitLabel: 'un' };
}

function unitSuffixLabel(unit: PriceRecord['quantityUnit']): string {
  if (unit === 'g' || unit === 'kg') return 'kg';
  if (unit === 'ml' || unit === 'l') return 'L';
  return 'un';
}

function buildBarcodeBars(code: string): number[] {
  const clean = (code || '00000000').trim();
  const bars: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    bars.push((ch % 3) + 1);
    bars.push(((ch >> 2) % 2) + 1);
    bars.push(((ch >> 4) % 3) + 1);
  }
  while (bars.length < 32) {
    bars.push((bars.length % 3) + 1);
  }
  return bars.slice(0, 48);
}

const BarcodeGraphic: React.FC<{ code: string }> = ({ code }) => {
  const bars = useMemo(() => buildBarcodeBars(code), [code]);
  let x = 2;
  const rects: { x: number; w: number }[] = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push({ x, w });
    }
    x += w + 1.2;
  });
  return (
    <div className="rounded-xl bg-white p-2.5 border border-slate-200 flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${Math.max(80, x + 2)} 34`}
        className="w-full h-9 max-w-[230px]"
        aria-label={`Código visual ${code}`}
      >
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={2} width={r.w} height={30} fill="#0f172a" />
        ))}
      </svg>
      <span className="mt-1 font-mono text-[11px] tracking-widest text-slate-800 tabular-nums select-all">
        {code}
      </span>
    </div>
  );
};

export const PriceCompareModule: React.FC = () => {
  const { activeFamily, currentMember, canWrite, canRead } = useApp();
  const {
    priceRecords,
    dealCoupons,
    shoppingLists,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();

  const editable = canWrite('price_compare');
  const canAddShopping = canRead('shopping') && canWrite('shopping');
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();
  const todayWeekdayId = JS_DAY_TO_ID[new Date().getDay()];
  const todayWeekdayLabel = WEEKDAYS.find((w) => w.id === todayWeekdayId)?.label || 'Hoy';

  const [tab, setTab] = useState<TabKey>('comparator');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [storeFilter, setStoreFilter] = useState('all');
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [onlyValidToday, setOnlyValidToday] = useState(false);
  const [dealKindFilter, setDealKindFilter] = useState<'all' | 'bank_promo' | 'coupon'>('all');
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addedToShopId, setAddedToShopId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Price Record Modal
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCategory, setPCategory] = useState('Supermercado');
  const [pStore, setPStore] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pAmount, setPAmount] = useState('1');
  const [pUnit, setPUnit] = useState<PriceRecord['quantityUnit']>('un');
  const [pDate, setPDate] = useState(today);
  const [pIsOffer, setPIsOffer] = useState(false);
  const [pNotes, setPNotes] = useState('');
  const [priceSaving, setPriceSaving] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);

  // Deal / Card Modal
  const [showDealModal, setShowDealModal] = useState(false);
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [dKind, setDKind] = useState<DealCoupon['kind']>('bank_promo');
  const [dTitle, setDTitle] = useState('');
  const [dStoreOrBank, setDStoreOrBank] = useState('');
  const [dDiscountLabel, setDDiscountLabel] = useState('');
  const [dCode, setDCode] = useState('');
  const [dValidDays, setDValidDays] = useState<string[]>(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']);
  const [dExpiry, setDExpiry] = useState('');
  const [dMaxCap, setDMaxCap] = useState('');
  const [dHolder, setDHolder] = useState(currentMember?.displayName || '');
  const [dPoints, setDPoints] = useState('');
  const [dNotes, setDNotes] = useState('');
  const [dealSaving, setDealSaving] = useState(false);
  const [dealError, setDealError] = useState<string | null>(null);

  const uniqueStores = useMemo(() => {
    const s = new Set<string>();
    priceRecords.forEach((r) => {
      if (r.storeName.trim()) s.add(r.storeName.trim());
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [priceRecords]);

  // Group price records by normalized product name
  const groupedProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = priceRecords.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (storeFilter !== 'all' && r.storeName.trim().toLowerCase() !== storeFilter.toLowerCase()) return false;
      if (onlyOffers && !r.isOffer) return false;
      if (q && !`${r.productName} ${r.brand || ''} ${r.storeName} ${r.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const groups = new Map<
      string,
      {
        key: string;
        displayName: string;
        category: string;
        entries: PriceRecord[];
        best: PriceRecord;
        worst: PriceRecord;
        savingsPct: number;
      }
    >();

    for (const r of filtered) {
      const key = `${r.productName.trim().toLowerCase()}__${unitSuffixLabel(r.quantityUnit)}`;
      const cur = groups.get(key);
      if (!cur) {
        groups.set(key, {
          key,
          displayName: r.productName.trim(),
          category: r.category,
          entries: [r],
          best: r,
          worst: r,
          savingsPct: 0,
        });
      } else {
        cur.entries.push(r);
      }
    }

    const result = Array.from(groups.values()).map((g) => {
      const sorted = [...g.entries].sort((a, b) => a.unitNormalizedPrice - b.unitNormalizedPrice);
      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      const savingsPct =
        sorted.length >= 2 && worst.unitNormalizedPrice > 0
          ? Math.round(((worst.unitNormalizedPrice - best.unitNormalizedPrice) / worst.unitNormalizedPrice) * 100)
          : 0;
      return {
        ...g,
        entries: sorted,
        best,
        worst,
        savingsPct,
      };
    });

    result.sort((a, b) => b.savingsPct - a.savingsPct || a.displayName.localeCompare(b.displayName));
    return result;
  }, [priceRecords, search, categoryFilter, storeFilter, onlyOffers]);

  const dealsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dealCoupons
      .filter((d) => d.kind === 'coupon' || d.kind === 'bank_promo')
      .filter((d) => {
        if (dealKindFilter !== 'all' && d.kind !== dealKindFilter) return false;
        if (onlyValidToday) {
          const validDay = d.validDays.length === 0 || d.validDays.includes(todayWeekdayId);
          const notExpired = !d.expiryDate || d.expiryDate >= today;
          if (!validDay || !notExpired || d.used) return false;
        }
        if (
          q &&
          !`${d.title} ${d.storeOrBank} ${d.discountLabel || ''} ${d.codeOrCardNumber || ''}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.used !== b.used) return a.used ? 1 : -1;
        return (a.expiryDate || '9999-99-99').localeCompare(b.expiryDate || '9999-99-99');
      });
  }, [dealCoupons, dealKindFilter, onlyValidToday, todayWeekdayId, today, search]);

  const cardsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dealCoupons
      .filter((d) => d.kind === 'loyalty_card')
      .filter((d) => {
        if (
          q &&
          !`${d.title} ${d.storeOrBank} ${d.holderName || ''} ${d.codeOrCardNumber || ''}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.storeOrBank.localeCompare(b.storeOrBank));
  }, [dealCoupons, search]);

  const summaryMetrics = useMemo(() => {
    const totalProducts = new Set(
      priceRecords.map((r) => `${r.productName.trim().toLowerCase()}__${unitSuffixLabel(r.quantityUnit)}`)
    ).size;
    const activePromosToday = dealCoupons.filter(
      (d) =>
        (d.kind === 'coupon' || d.kind === 'bank_promo') &&
        !d.used &&
        (!d.expiryDate || d.expiryDate >= today) &&
        (d.validDays.length === 0 || d.validDays.includes(todayWeekdayId))
    ).length;
    const totalCards = dealCoupons.filter((d) => d.kind === 'loyalty_card').length;
    const bestSaving = groupedProducts.reduce((max, g) => Math.max(max, g.savingsPct), 0);
    return { totalProducts, activePromosToday, totalCards, bestSaving };
  }, [priceRecords, dealCoupons, today, todayWeekdayId, groupedProducts]);

  const previewNormalized = useMemo(() => {
    const p = Number(pPrice);
    const a = Number(pAmount);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(a) || a <= 0) return null;
    return computeNormalizedPrice(p, a, pUnit);
  }, [pPrice, pAmount, pUnit]);

  const openNewPriceModal = (prefill?: { productName?: string; category?: string; unit?: PriceRecord['quantityUnit'] }) => {
    setEditingPriceId(null);
    setPName(prefill?.productName || '');
    setPBrand('');
    setPCategory(prefill?.category || 'Supermercado');
    setPStore('');
    setPPrice('');
    setPAmount('1');
    setPUnit(prefill?.unit || 'un');
    setPDate(today);
    setPIsOffer(false);
    setPNotes('');
    setPriceError(null);
    setShowPriceModal(true);
  };

  const openEditPriceModal = (rec: PriceRecord) => {
    setEditingPriceId(rec.id);
    setPName(rec.productName);
    setPBrand(rec.brand || '');
    setPCategory(rec.category);
    setPStore(rec.storeName);
    setPPrice(String(rec.price));
    setPAmount(String(rec.quantityAmount));
    setPUnit(rec.quantityUnit);
    setPDate(rec.observedDate);
    setPIsOffer(rec.isOffer);
    setPNotes(rec.notes || '');
    setPriceError(null);
    setShowPriceModal(true);
  };

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = pName.trim();
    const cleanStore = pStore.trim();
    const numPrice = Number(pPrice);
    const numAmt = Number(pAmount);
    if (!cleanName || !cleanStore) {
      setPriceError('Completa producto y comercio.');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 0 || !Number.isFinite(numAmt) || numAmt <= 0 || numAmt > 100000) {
      setPriceError('Ingresá un precio y una cantidad válidos (> 0).');
      return;
    }

    const { normalized } = computeNormalizedPrice(numPrice, numAmt, pUnit);
    const roundedNorm = Math.round(normalized * 100) / 100;

    setPriceSaving(true);
    setPriceError(null);
    try {
      const payload = {
        productName: cleanName.slice(0, 120),
        brand: pBrand.trim() ? pBrand.trim().slice(0, 80) : editingPriceId ? deleteField() : undefined,
        category: pCategory.slice(0, 60),
        storeName: cleanStore.slice(0, 80),
        price: numPrice,
        quantityAmount: numAmt,
        quantityUnit: pUnit,
        unitNormalizedPrice: roundedNorm,
        observedDate: pDate || today,
        isOffer: pIsOffer,
        notes: pNotes.trim() ? pNotes.trim().slice(0, 300) : editingPriceId ? deleteField() : undefined,
      };
      if (editingPriceId) {
        await updateFamilyDoc('priceRecords', editingPriceId, payload);
      } else {
        await createFamilyDoc('priceRecords', payload, 'prc');
      }
      setShowPriceModal(false);
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setPriceSaving(false);
    }
  };

  const openNewDealModal = (defaultKind: DealCoupon['kind']) => {
    setEditingDealId(null);
    setDKind(defaultKind);
    setDTitle('');
    setDStoreOrBank('');
    setDDiscountLabel(defaultKind === 'loyalty_card' ? 'Acumula puntos' : '20% OFF');
    setDCode('');
    setDValidDays(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']);
    setDExpiry('');
    setDMaxCap('');
    setDHolder(currentMember?.displayName || '');
    setDPoints('');
    setDNotes('');
    setDealError(null);
    setShowDealModal(true);
  };

  const openEditDealModal = (item: DealCoupon) => {
    setEditingDealId(item.id);
    setDKind(item.kind);
    setDTitle(item.title);
    setDStoreOrBank(item.storeOrBank);
    setDDiscountLabel(item.discountLabel || '');
    setDCode(item.codeOrCardNumber || '');
    setDValidDays(item.validDays || []);
    setDExpiry(item.expiryDate || '');
    setDMaxCap(typeof item.maxCapAmount === 'number' ? String(item.maxCapAmount) : '');
    setDHolder(item.holderName || '');
    setDPoints(typeof item.pointsBalance === 'number' ? String(item.pointsBalance) : '');
    setDNotes(item.notes || '');
    setDealError(null);
    setShowDealModal(true);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = dTitle.trim();
    const cleanStore = dStoreOrBank.trim();
    if (!cleanTitle || !cleanStore) {
      setDealError('Completa el título y el comercio o banco.');
      return;
    }

    const capNum = dMaxCap.trim() ? Number(dMaxCap) : undefined;
    const ptsNum = dPoints.trim() ? Number(dPoints) : undefined;
    if (capNum !== undefined && (!Number.isFinite(capNum) || capNum < 0)) {
      setDealError('El tope de reintegro debe ser un número válido.');
      return;
    }
    if (ptsNum !== undefined && (!Number.isFinite(ptsNum) || ptsNum < 0)) {
      setDealError('El saldo de puntos debe ser un número válido.');
      return;
    }

    setDealSaving(true);
    setDealError(null);
    try {
      const payload = {
        kind: dKind,
        title: cleanTitle.slice(0, 120),
        storeOrBank: cleanStore.slice(0, 80),
        discountLabel: dDiscountLabel.trim()
          ? dDiscountLabel.trim().slice(0, 60)
          : editingDealId
          ? deleteField()
          : undefined,
        codeOrCardNumber: dCode.trim()
          ? dCode.trim().slice(0, 80)
          : editingDealId
          ? deleteField()
          : undefined,
        validDays: dKind === 'loyalty_card' ? [] : dValidDays.slice(0, 7),
        expiryDate: dExpiry.trim()
          ? dExpiry.trim().slice(0, 20)
          : editingDealId
          ? deleteField()
          : undefined,
        maxCapAmount:
          capNum !== undefined ? capNum : editingDealId ? deleteField() : undefined,
        holderName: dHolder.trim()
          ? dHolder.trim().slice(0, 80)
          : editingDealId
          ? deleteField()
          : undefined,
        pointsBalance:
          ptsNum !== undefined ? Math.round(ptsNum) : editingDealId ? deleteField() : undefined,
        used: editingDealId ? undefined : false,
        notes: dNotes.trim()
          ? dNotes.trim().slice(0, 300)
          : editingDealId
          ? deleteField()
          : undefined,
      };
      if (editingDealId) {
        const updatePayload = { ...payload };
        delete updatePayload.used;
        await updateFamilyDoc('dealCoupons', editingDealId, updatePayload);
      } else {
        await createFamilyDoc('dealCoupons', { ...payload, used: false }, 'dl');
      }
      setShowDealModal(false);
    } catch (err) {
      setDealError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setDealSaving(false);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSendToShopping = async (rec: PriceRecord) => {
    if (!canAddShopping) return;
    try {
      let targetListId = shoppingLists.find((l) => l.scope === 'shared')?.id || shoppingLists[0]?.id;
      if (!targetListId) {
        targetListId = await createFamilyDoc(
          'shoppingLists',
          { name: 'Lista Supermercado', scope: 'shared', isFrequent: true },
          'sl'
        );
      }
      const mappedCat = SHOPPING_CATEGORIES.includes(rec.category) ? rec.category : 'Supermercado';
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: targetListId,
          name: rec.productName.slice(0, 120),
          quantity: `${rec.quantityAmount} ${rec.quantityUnit}`.slice(0, 40),
          estimatedPrice: rec.price,
          category: mappedCat,
          assigneeName: currentMember?.displayName || 'Cualquiera',
          checked: false,
          ...(rec.brand ? { brand: rec.brand.slice(0, 80) } : {}),
          presentation: `${rec.quantityAmount} ${rec.quantityUnit}`.slice(0, 80),
          description: `Ref: ${rec.storeName} (${rec.observedDate})`.slice(0, 240),
        },
        'si'
      );
      setAddedToShopId(rec.id);
      setStatusFeedback(`"${rec.productName}" agregado a Listas de Compras (${rec.storeName}).`);
      setTimeout(() => {
        setAddedToShopId((prev) => (prev === rec.id ? null : prev));
        setStatusFeedback(null);
      }, 3000);
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'No se pudo agregar a Compras.');
    }
  };

  const adjustCardPoints = async (card: DealCoupon, delta: number) => {
    if (!editable) return;
    const next = Math.max(0, (card.pointsBalance || 0) + delta);
    await updateFamilyDoc('dealCoupons', card.id, { pointsBalance: next });
  };

  const toggleDayInForm = (dayId: string) => {
    setDValidDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Precios, Ofertas y Tarjetas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Compará precio real por kg/litro entre comercios, promociones bancarias por día y tarjetas de puntos.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tab === 'comparator' ? (
              <button
                type="button"
                onClick={() => openNewPriceModal()}
                className="min-h-[42px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Registrar precio
              </button>
            ) : tab === 'deals' ? (
              <button
                type="button"
                onClick={() => openNewDealModal('bank_promo')}
                className="min-h-[42px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Nueva promo o cupón
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openNewDealModal('loyalty_card')}
                className="min-h-[42px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Agregar tarjeta
              </button>
            )}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ui-surface-card p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Productos seguidos</span>
            <Tag className="w-4 h-4 accent-text" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summaryMetrics.totalProducts}
          </p>
        </div>

        <div className="ui-surface-card p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Mayor ahorro hallado</span>
            <TrendingDown className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summaryMetrics.bestSaving}%
          </p>
        </div>

        <div className="ui-surface-card p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Promos activas ({todayWeekdayLabel})</span>
            <Percent className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summaryMetrics.activePromosToday}
          </p>
        </div>

        <div className="ui-surface-card p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tarjetas de puntos</span>
            <CreditCard className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summaryMetrics.totalCards}
          </p>
        </div>
      </div>

      {statusFeedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{statusFeedback}</span>
          <button type="button" onClick={() => setStatusFeedback(null)} className="text-emerald-600 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs + Filters */}
      <div className="ui-surface-card p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('comparator')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'comparator'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Comparador ({groupedProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('deals')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'deals'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              Ofertas y Bancos ({dealsList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('cards')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'cards'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Tarjetas ({cardsList.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'comparator'
                  ? 'Buscar producto, marca o comercio...'
                  : tab === 'deals'
                  ? 'Buscar banco, comercio o código...'
                  : 'Buscar tarjeta o número...'
              }
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 text-xs outline-none focus:border-[var(--accent-600)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {tab === 'comparator' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todas las categorías</option>
              {PRICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los comercios</option>
              {uniqueStores.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyOffers((v) => !v)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                onlyOffers
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Solo precios en oferta
            </button>
          </div>
        )}

        {tab === 'deals' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <select
              value={dealKindFilter}
              onChange={(e) => setDealKindFilter(e.target.value as 'all' | 'bank_promo' | 'coupon')}
              className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todas las promociones</option>
              <option value="bank_promo">Bancos y Billeteras</option>
              <option value="coupon">Cupones de descuento</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyValidToday((v) => !v)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                onlyValidToday
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Disponibles HOY ({todayWeekdayLabel})
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: COMPARATOR */}
      {tab === 'comparator' && (
        <>
          {groupedProducts.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <Store className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Todavía no hay precios registrados con estos filtros
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Carga los precios que ves en distintos supermercados, verdulerías o farmacias. Calculamos automáticamente el valor real por kg, litro o unidad para mostrarte dónde conviene comprar.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => openNewPriceModal()}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Cargar primer precio
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {groupedProducts.map((group) => {
                const isExpanded = expandedGroupKey === group.key || group.entries.length === 1;
                const unitLabel = unitSuffixLabel(group.best.quantityUnit);
                return (
                  <section key={group.key} className="ui-surface-card p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                            {group.displayName}
                          </h2>
                          {group.savingsPct > 0 && (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-lg tabular-nums">
                              Ahorrás {group.savingsPct}%
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.category} · {group.entries.length}{' '}
                          {group.entries.length === 1 ? 'registro' : 'comercios comparados'} · Mejor opción:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">{group.best.storeName}</strong>{' '}
                          ({formatMoney(group.best.unitNormalizedPrice, currency)}/{unitLabel})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {editable && (
                          <button
                            type="button"
                            onClick={() =>
                              openNewPriceModal({
                                productName: group.displayName,
                                category: group.category,
                                unit: group.best.quantityUnit,
                              })
                            }
                            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5 accent-text" />
                            Comparar comercio
                          </button>
                        )}
                        {group.entries.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroupKey((prev) => (prev === group.key ? null : group.key))
                            }
                            className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                Ocultar detalle
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                Ver {group.entries.length} precios
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                        {group.entries.map((rec, idx) => {
                          const isBest = idx === 0 && group.entries.length > 1;
                          const isConfirmDel = confirmDeleteId === rec.id;
                          return (
                            <div
                              key={rec.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-xs sm:text-sm font-semibold ${
                                      isBest
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {rec.storeName}
                                  </span>
                                  {isBest && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                      · Más conveniente
                                    </span>
                                  )}
                                  {rec.isOffer && (
                                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                      · Oferta
                                    </span>
                                  )}
                                  {rec.brand && (
                                    <span className="text-xs text-slate-500">· {rec.brand}</span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  Envase {rec.quantityAmount} {rec.quantityUnit} · Pagado:{' '}
                                  <strong className="text-slate-800 dark:text-slate-200">
                                    {formatMoney(rec.price, currency)}
                                  </strong>{' '}
                                  · Unitario:{' '}
                                  <strong className="text-slate-800 dark:text-slate-200">
                                    {formatMoney(rec.unitNormalizedPrice, currency)}/{unitLabel}
                                  </strong>{' '}
                                  · {rec.observedDate}
                                </p>
                                {rec.notes && (
                                  <p className="text-[11px] text-slate-500 italic">{rec.notes}</p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {canAddShopping && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSendToShopping(rec)}
                                    className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                                      addedToShopId === rec.id
                                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                    title="Agregar a Lista de Compras"
                                  >
                                    {addedToShopId === rec.id ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        Agregado
                                      </>
                                    ) : (
                                      <>
                                        <ShoppingCart className="w-3.5 h-3.5 accent-text" />
                                        A Compras
                                      </>
                                    )}
                                  </button>
                                )}

                                {editable && !isConfirmDel && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditPriceModal(rec)}
                                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                                      title="Editar precio"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(rec.id)}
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
                                        await deleteFamilyDoc('priceRecords', rec.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: DEALS & BANK PROMOS */}
      {tab === 'deals' && (
        <>
          {dealsList.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <Ticket className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Sin promociones o cupones para esta vista
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Guarda descuentos bancarios por día de la semana, topes de reintegro y cupones de apps para saber exactamente qué usar hoy antes de pagar.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => openNewDealModal('bank_promo')}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Agregar promoción
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {dealsList.map((deal) => {
                const isExpired = Boolean(deal.expiryDate && deal.expiryDate < today);
                const validToday =
                  !deal.used &&
                  !isExpired &&
                  (deal.validDays.length === 0 || deal.validDays.includes(todayWeekdayId));
                const daysDisplay =
                  deal.validDays.length === 0 || deal.validDays.length === 7
                    ? 'Todos los días'
                    : deal.validDays
                        .map((id) => WEEKDAYS.find((w) => w.id === id)?.short || id)
                        .join(' · ');
                const isConfirmDel = confirmDeleteId === deal.id;

                return (
                  <article
                    key={deal.id}
                    className={`ui-surface-card p-4 flex flex-col justify-between gap-3 ${
                      deal.used || isExpired ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {deal.storeOrBank} · {deal.kind === 'bank_promo' ? 'Banco / Billetera' : 'Cupón'}
                          </p>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5">
                            {deal.title}
                          </h3>
                        </div>
                        {deal.discountLabel && (
                          <span className="shrink-0 text-sm font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-xl tabular-nums">
                            {deal.discountLabel}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        Días: <strong className="text-slate-900 dark:text-white">{daysDisplay}</strong>
                        {validToday && (
                          <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                            · Disponible hoy
                          </span>
                        )}
                      </p>

                      {(typeof deal.maxCapAmount === 'number' || deal.expiryDate) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {typeof deal.maxCapAmount === 'number'
                            ? `Tope reintegro: ${formatMoney(deal.maxCapAmount, currency)}`
                            : ''}
                          {typeof deal.maxCapAmount === 'number' && deal.expiryDate ? ' · ' : ''}
                          {deal.expiryDate ? (
                            <span className={isExpired ? 'text-rose-600 font-semibold' : ''}>
                              {isExpired ? `Vencido (${deal.expiryDate})` : `Vence ${deal.expiryDate}`}
                            </span>
                          ) : null}
                        </p>
                      )}

                      {deal.codeOrCardNumber && (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                          <code className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {deal.codeOrCardNumber}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(deal.id, deal.codeOrCardNumber || '')}
                            className="inline-flex items-center gap-1 text-xs font-medium accent-text shrink-0"
                          >
                            {copiedId === deal.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copiar
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {deal.notes && <p className="text-xs text-slate-500">{deal.notes}</p>}
                    </div>

                    {editable && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => updateFamilyDoc('dealCoupons', deal.id, { used: !deal.used })}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border ${
                            deal.used
                              ? 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {deal.used ? 'Marcar disponible' : 'Marcar usado'}
                        </button>

                        {!isConfirmDel ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditDealModal(deal)}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                              title="Editar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(deal.id)}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteFamilyDoc('dealCoupons', deal.id);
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
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 3: LOYALTY CARDS */}
      {tab === 'cards' && (
        <>
          {cardsList.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <Award className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Tu billetera de tarjetas de puntos está vacía
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Carga tarjetas de supermercados, farmacias, estaciones de servicio o clubes para mostrar su código de barras y seguir el saldo familiar en la caja.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => openNewDealModal('loyalty_card')}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Agregar primera tarjeta
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {cardsList.map((card) => {
                const isConfirmDel = confirmDeleteId === card.id;
                return (
                  <article key={card.id} className="ui-surface-card p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {card.storeOrBank}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                            {card.title}
                          </h3>
                          {card.holderName && (
                            <p className="text-xs text-slate-500 mt-0.5">Titular: {card.holderName}</p>
                          )}
                        </div>
                        <CreditCard className="w-5 h-5 accent-text shrink-0" />
                      </div>

                      {card.codeOrCardNumber && <BarcodeGraphic code={card.codeOrCardNumber} />}

                      <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div>
                          <span className="text-[11px] text-slate-500 block">Saldo de puntos</span>
                          <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                            {(card.pointsBalance || 0).toLocaleString('es-AR')} pts
                          </span>
                        </div>
                        {editable && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void adjustCardPoints(card, -100)}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs"
                              title="Restar 100 pts"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void adjustCardPoints(card, 100)}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs"
                              title="Sumar 100 pts"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {card.notes && <p className="text-xs text-slate-500">{card.notes}</p>}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {card.codeOrCardNumber ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyText(card.id, card.codeOrCardNumber || '')}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
                        >
                          {copiedId === card.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copiar nro
                            </>
                          )}
                        </button>
                      ) : (
                        <span />
                      )}

                      {editable && !isConfirmDel && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDealModal(card)}
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                            title="Editar tarjeta"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(card.id)}
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                            title="Eliminar tarjeta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {editable && isConfirmDel && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('dealCoupons', card.id);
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
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* MODAL: ADD / EDIT PRICE RECORD */}
      {showPriceModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
          onClick={() => setShowPriceModal(false)}
        >
          <form
            onSubmit={handleSavePrice}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingPriceId ? 'Editar registro de precio' : 'Registrar precio observado'}
              </h2>
              <button
                type="button"
                onClick={() => setShowPriceModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {priceError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{priceError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Producto *
                </label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Ej. Aceite de girasol, Papel higiénico, Leche entera"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Marca (opcional)
                </label>
                <input
                  type="text"
                  value={pBrand}
                  onChange={(e) => setPBrand(e.target.value)}
                  placeholder="Ej. Natura, La Serenísima"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Categoría *
                </label>
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  {PRICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Comercio / Sucursal *
                </label>
                <input
                  type="text"
                  required
                  list="nh-stores-list"
                  value={pStore}
                  onChange={(e) => setPStore(e.target.value)}
                  placeholder="Ej. Carrefour, Día, Mayorista"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
                <datalist id="nh-stores-list">
                  {uniqueStores.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Precio ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cantidad del envase *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Unidad *
                </label>
                <select
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value as PriceRecord['quantityUnit'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="un">Unidades (un)</option>
                  <option value="g">Gramos (g)</option>
                  <option value="kg">Kilogramos (kg)</option>
                  <option value="ml">Mililitros (ml)</option>
                  <option value="l">Litros (L)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Fecha observada
                </label>
                <input
                  type="date"
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsOffer}
                    onChange={(e) => setPIsOffer(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Precio en oferta / liquidación
                </label>
              </div>

              {previewNormalized && (
                <div className="sm:col-span-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 tabular-nums">
                  Precio comparable normalizado:{' '}
                  <strong>
                    {formatMoney(previewNormalized.normalized, currency)} / {previewNormalized.unitLabel}
                  </strong>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder="Ej. Llevando 2da unidad al 70%, o sucursal centro"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPriceModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={priceSaving}
                className="min-h-[42px] px-5 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
              >
                {priceSaving ? 'Guardando...' : editingPriceId ? 'Guardar cambios' : 'Guardar precio'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD / EDIT DEAL, PROMO OR LOYALTY CARD */}
      {showDealModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
          onClick={() => setShowDealModal(false)}
        >
          <form
            onSubmit={handleSaveDeal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingDealId
                  ? 'Editar elemento'
                  : dKind === 'loyalty_card'
                  ? 'Nueva tarjeta de puntos'
                  : 'Nueva promoción o cupón'}
              </h2>
              <button
                type="button"
                onClick={() => setShowDealModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dealError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {dealError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tipo
                </label>
                <select
                  value={dKind}
                  onChange={(e) => setDKind(e.target.value as DealCoupon['kind'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="bank_promo">Promoción bancaria / billetera</option>
                  <option value="coupon">Cupón o código promocional</option>
                  <option value="loyalty_card">Tarjeta de puntos / club</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {dKind === 'loyalty_card' ? 'Nombre de la tarjeta *' : 'Descripción breve *'}
                </label>
                <input
                  type="text"
                  required
                  value={dTitle}
                  onChange={(e) => setDTitle(e.target.value)}
                  placeholder={
                    dKind === 'loyalty_card'
                      ? 'Ej. Comunidad Coto, Club Día, YPF ServiClub'
                      : 'Ej. 30% reintegro en supermercados con MODO'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {dKind === 'loyalty_card' ? 'Comercio / Cadena *' : 'Banco / Comercio *'}
                </label>
                <input
                  type="text"
                  required
                  value={dStoreOrBank}
                  onChange={(e) => setDStoreOrBank(e.target.value)}
                  placeholder="Ej. Banco Galicia, Mercado Pago, Coto"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              {dKind !== 'loyalty_card' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Etiqueta descuento
                  </label>
                  <input
                    type="text"
                    value={dDiscountLabel}
                    onChange={(e) => setDDiscountLabel(e.target.value)}
                    placeholder="Ej. 30% OFF, 2x1, 15%"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titular
                  </label>
                  <input
                    type="text"
                    value={dHolder}
                    onChange={(e) => setDHolder(e.target.value)}
                    placeholder="Nombre del titular"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              )}

              <div className={dKind === 'loyalty_card' ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {dKind === 'loyalty_card' ? 'Número de socio / código' : 'Código de cupón (opcional)'}
                </label>
                <input
                  type="text"
                  value={dCode}
                  onChange={(e) => setDCode(e.target.value)}
                  placeholder={dKind === 'loyalty_card' ? 'Ej. 6034100049281' : 'Ej. HOGAR20'}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-mono"
                />
              </div>

              {dKind === 'loyalty_card' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Puntos actuales
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={dPoints}
                    onChange={(e) => setDPoints(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                  />
                </div>
              )}

              {dKind !== 'loyalty_card' && (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Días válidos
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((w) => {
                        const active = dValidDays.includes(w.id);
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => toggleDayInForm(w.id)}
                            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                              active
                                ? 'accent-bg text-white border-transparent'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {w.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Tope de reintegro ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={dMaxCap}
                      onChange={(e) => setDMaxCap(e.target.value)}
                      placeholder="Sin tope"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Fecha de vencimiento
                    </label>
                    <input
                      type="date"
                      value={dExpiry}
                      onChange={(e) => setDExpiry(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Condiciones o notas
                </label>
                <input
                  type="text"
                  value={dNotes}
                  onChange={(e) => setDNotes(e.target.value)}
                  placeholder="Ej. Válido pagando con QR desde la app del banco"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDealModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={dealSaving}
                className="min-h-[42px] px-5 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
              >
                {dealSaving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
