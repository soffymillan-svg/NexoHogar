import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRightLeft,
  Barcode,
  Calculator,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Copy,
  DollarSign,
  Download,
  History,
  LayoutGrid,
  List,
  ListChecks,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  ScanBarcode,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Utensils,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  formatMoney,
  nowTimeHHMM,
  SHOPPING_CATEGORIES,
  todayISO,
  type ShoppingItem,
  type ShoppingList,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';
import {
  BarcodeScannerModal,
  type ScanAddOutcome,
  type ScanPurchaseOptions,
} from './BarcodeScannerModal';
import {
  clearScanHistory,
  fetchOpenFoodFactsProduct,
  loadOfflineQueue,
  loadScanHistory,
  mergeCloudAndLocalCatalog,
  normalizeImageUrl,
  removeBarcodeCacheEntry,
  removeOfflineBarcode,
  sanitizeBarcodeDocId,
  saveBarcodeCacheEntry,
  type OfflinePendingScan,
  type ScanHistoryEntry,
  type ScannedProductInfo,
} from '../services/barcodeProductService';
import {
  computeProductPriceTrends,
  formatQtyLabel,
  getCategoryAccentDot,
  getItemQtyCount,
  getItemUnitPrice,
  inferShoppingCategory,
  parseInitialPurchaseSetup,
  round2,
  type ParsedBulkItem,
} from '../utils/shoppingSmartHelpers';
import {
  BatchCheckoutModal,
  BulkPasteModal,
  EssentialsCatalogModal,
  ImportPreviewModal,
  PriceComparatorModal,
  ShoppingAnalyticsModal,
  type BatchCheckoutLine,
  type ImportCandidate,
} from './ShoppingModals';

type ViewMode = 'cards' | 'aisles' | 'compact';
type SortMode = 'natural' | 'category' | 'price_desc' | 'price_asc' | 'name';

interface ListTemplate {
  id: string;
  label: string;
  listName: string;
  scope: 'shared' | 'personal';
  isFrequent: boolean;
  starterItems: { name: string; quantity: string; category: string }[];
}

const LIST_TEMPLATES: ListTemplate[] = [
  {
    id: 'weekly_super',
    label: 'Súper semanal',
    listName: 'Supermercado Semanal',
    scope: 'shared',
    isFrequent: true,
    starterItems: [
      { name: 'Leche entera / descremada', quantity: '2 u', category: 'Supermercado' },
      { name: 'Huevos', quantity: '1 docena', category: 'Supermercado' },
      { name: 'Pan lactal', quantity: '1 u', category: 'Panadería' },
      { name: 'Arroz / Fideos', quantity: '2 u', category: 'Supermercado' },
    ],
  },
  {
    id: 'fresh_market',
    label: 'Feria y carnicería',
    listName: 'Verdulería y Carnicería',
    scope: 'shared',
    isFrequent: true,
    starterItems: [
      { name: 'Pechuga de pollo', quantity: '1 kg', category: 'Carnicería' },
      { name: 'Carne picada / cortes', quantity: '1 kg', category: 'Carnicería' },
      { name: 'Tomates y lechuga', quantity: '1 kg', category: 'Verdulería' },
      { name: 'Papas y cebollas', quantity: '2 kg', category: 'Verdulería' },
    ],
  },
  {
    id: 'cleaning',
    label: 'Limpieza hogar',
    listName: 'Limpieza y Lavadero',
    scope: 'shared',
    isFrequent: true,
    starterItems: [
      { name: 'Jabón líquido para ropa', quantity: '1 u', category: 'Limpieza' },
      { name: 'Detergente cocina', quantity: '1 u', category: 'Limpieza' },
      { name: 'Lavandina / desinfectante', quantity: '1 u', category: 'Limpieza' },
      { name: 'Papel higiénico y rollo', quantity: '1 pack', category: 'Limpieza' },
    ],
  },
  {
    id: 'pharmacy',
    label: 'Farmacia',
    listName: 'Farmacia y Cuidado',
    scope: 'shared',
    isFrequent: false,
    starterItems: [
      { name: 'Ibuprofeno / Analgésico', quantity: '1 caja', category: 'Farmacia' },
      { name: 'Alcohol y gasas', quantity: '1 u', category: 'Farmacia' },
    ],
  },
];



const ProductThumb: React.FC<{ item: ShoppingItem; size?: 'sm' | 'md' }> = ({ item, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const boxCls = size === 'sm' ? 'w-10 h-10 rounded-xl' : 'w-12 h-12 rounded-xl';

  if (item.imageUrl && !imgFailed) {
    return (
      <img
        src={item.imageUrl}
        alt={item.name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${boxCls} object-cover bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${boxCls} bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0 text-slate-400 dark:text-slate-500`}
      aria-hidden="true"
    >
      {item.barcode ? <Barcode className="w-5 h-5" /> : <ShoppingBag className="w-4 h-4" />}
    </div>
  );
};

interface QuickSuggestion {
  key: string;
  name: string;
  category: string;
  unitPrice: number;
  brand?: string;
  presentation?: string;
  barcode?: string;
  imageUrl?: string;
  sourceLabel: string;
}

export const ShoppingModule: React.FC = () => {
  const { activeFamily, activeFamilyId, authUser, members, currentMember, isAdmin, canWrite } = useApp();
  const {
    shoppingLists,
    shoppingItems,
    barcodeProducts,
    inventory,
    meals,
    transactions,
    financeAccounts,
    createFamilyDoc,
    updateFamilyDoc,
    upsertFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();

  const familyId = activeFamilyId || activeFamily?.id || '';
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('shopping');
  const canSyncFinances = canWrite('finances');
  const canSyncInventory = canWrite('inventory');

  // Navigation & view state
  const [selectedListId, setSelectedListId] = useState<string>('general');
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [editingCatalogBarcode, setEditingCatalogBarcode] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatBrand, setEditCatBrand] = useState('');
  const [editCatPresentation, setEditCatPresentation] = useState('');
  const [editCatPrice, setEditCatPrice] = useState('');
  const [editCatCategory, setEditCatCategory] = useState<string>(SHOPPING_CATEGORIES[0]);
  const [savingCatEdit, setSavingCatEdit] = useState(false);
  const [confirmDeleteCatalogBarcode, setConfirmDeleteCatalogBarcode] = useState<string | null>(null);
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem('nexohogar_shopping_view');
      if (saved === 'cards' || saved === 'aisles' || saved === 'compact') return saved;
    } catch {
      // ignore
    }
    return 'cards';
  });
  const [sortMode, setSortMode] = useState<SortMode>('natural');
  const [storeMode, setStoreMode] = useState(false);
  const [showListManagerDrawer, setShowListManagerDrawer] = useState(false);

  // List CRUD form
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListScope, setNewListScope] = useState<'shared' | 'personal'>('shared');
  const [newListFreq, setNewListFreq] = useState(false);
  const [newListBudget, setNewListBudget] = useState('');
  const [newListAvailableMoney, setNewListAvailableMoney] = useState('');

  // Budget & wallet inline edits
  const [editingBudgetCard, setEditingBudgetCard] = useState(false);
  const [budgetCardDraft, setBudgetCardDraft] = useState('');
  const [savingBudgetCard, setSavingBudgetCard] = useState(false);

  const [editingMoneyCard, setEditingMoneyCard] = useState(false);
  const [moneyCardDraft, setMoneyCardDraft] = useState('');
  const [savingMoneyCard, setSavingMoneyCard] = useState(false);

  // Item CRUD form
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [showItemAdvanced, setShowItemAdvanced] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1 u');
  const [itemPrice, setItemPrice] = useState('');
  const [itemPriceIsUnit, setItemPriceIsUnit] = useState(true);
  const [itemCat, setItemCat] = useState(SHOPPING_CATEGORIES[0]);
  const [itemCatManuallyPicked, setItemCatManuallyPicked] = useState(false);
  const [itemAssignee, setItemAssignee] = useState(currentMember?.displayName || 'Cualquiera');
  const [itemAttachmentId, setItemAttachmentId] = useState<string | undefined>(undefined);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Filters
  const [showHistory, setShowHistory] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [itemCatFilter, setItemCatFilter] = useState('all');
  const [itemAssigneeFilter, setItemAssigneeFilter] = useState('all');

  // Multi-select & batch operations
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  // Power-user modals
  const [showBulkPasteModal, setShowBulkPasteModal] = useState(false);
  const [showEssentialsModal, setShowEssentialsModal] = useState(false);
  const [showComparatorModal, setShowComparatorModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showBatchCheckoutModal, setShowBatchCheckoutModal] = useState(false);
  const [importModalSource, setImportModalSource] = useState<'inventory' | 'meals' | null>(null);

  // Action states & feedback
  const [syncingInv, setSyncingInv] = useState(false);
  const [clearingHistoryConfirm, setClearingHistoryConfirm] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);

  // Scanner & catalog state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showScanHistoryModal, setShowScanHistoryModal] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflinePendingScan[]>([]);
  const syncingOfflineRef = useRef(false);

  // Inline unit price edit
  const [inlinePriceItemId, setInlinePriceItemId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState('');

  // Purchase confirmation modal
  const [checkoutItem, setCheckoutItem] = useState<ShoppingItem | null>(null);
  const [purchaseMode, setPurchaseMode] = useState<'unit' | 'pack'>('unit');
  const [packCalcMode, setPackCalcMode] = useState<'unit_in_pack' | 'pack_price'>('unit_in_pack');
  const [purchaseQty, setPurchaseQty] = useState('1');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchasePackUnits, setPurchasePackUnits] = useState('1');
  const [purchasePayment, setPurchasePayment] = useState('Débito');
  const [purchaseAccount, setPurchaseAccount] = useState('Cuenta familiar');
  const [purchaseAttachmentId, setPurchaseAttachmentId] = useState<string | undefined>(undefined);
  const [syncToFinances, setSyncToFinances] = useState(true);
  const [singleSyncInventory, setSingleSyncInventory] = useState(false);
  const [singlePaidCash, setSinglePaidCash] = useState('');
  const [savingPurchase, setSavingPurchase] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('nexohogar_shopping_view', viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const catalogMap = useMemo(
    () => mergeCloudAndLocalCatalog(familyId, barcodeProducts),
    [familyId, barcodeProducts, catalogRefreshNonce]
  );

  const refreshLocalScannerMeta = useCallback(() => {
    if (!familyId) return;
    setScanHistory(loadScanHistory(familyId));
    setOfflineQueue(loadOfflineQueue(familyId));
  }, [familyId]);

  useEffect(() => {
    refreshLocalScannerMeta();
  }, [refreshLocalScannerMeta]);

  const accountOptions = useMemo(() => {
    const active = financeAccounts
      .filter((a) => a.kind === 'account' && a.status === 'active')
      .map((a) => a.name);
    return Array.from(new Set([...active, 'Cuenta familiar', 'Efectivo', 'Banco principal']));
  }, [financeAccounts]);

  const customLists = useMemo(
    () => shoppingLists.filter((l) => l.id !== 'general'),
    [shoppingLists]
  );

  const generalListMeta = useMemo(
    () => shoppingLists.find((l) => l.id === 'general'),
    [shoppingLists]
  );

  const activeListName = useMemo(() => {
    if (selectedListId === 'all') return 'Todas las listas';
    if (selectedListId === 'general') return 'Lista General del Hogar';
    return customLists.find((l) => l.id === selectedListId)?.name || 'Lista';
  }, [selectedListId, customLists]);

  const listSummaries = useMemo(() => {
    const buildSummary = (id: string, name: string, isFrequent: boolean, scope: 'shared' | 'personal', estimatedBudget?: number, availableMoney?: number, virtual = false) => {
      const items = id === 'all' ? shoppingItems : shoppingItems.filter((i) => i.listId === id);
      const pending = items.filter((i) => !i.checked);
      const purchased = items.filter((i) => i.checked);
      const pendingEst = pending.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
      const spent = purchased.reduce((s, i) => s + (i.actualPrice ?? i.estimatedPrice ?? 0), 0);
      const totalCount = items.length;
      const pct = totalCount > 0 ? Math.round((purchased.length / totalCount) * 100) : 0;
      return {
        id,
        name,
        isFrequent,
        scope,
        estimatedBudget,
        availableMoney,
        virtual,
        pendingCount: pending.length,
        purchasedCount: purchased.length,
        totalCount,
        pendingEst,
        spent,
        pct,
      };
    };

    return [
      buildSummary(
        'general',
        'Lista General del Hogar',
        true,
        'shared',
        generalListMeta?.estimatedBudget,
        generalListMeta?.availableMoney,
        true
      ),
      ...customLists.map((l) =>
        buildSummary(l.id, l.name, l.isFrequent, l.scope, l.estimatedBudget, l.availableMoney, false)
      ),
      buildSummary('all', 'Todas las listas', false, 'shared', undefined, undefined, true),
    ];
  }, [shoppingItems, customLists, generalListMeta]);

  const listScopedItems = useMemo(
    () => shoppingItems.filter((i) => (selectedListId === 'all' ? true : i.listId === selectedListId)),
    [shoppingItems, selectedListId]
  );

  const distinctAssignees = useMemo(() => {
    const s = new Set<string>();
    listScopedItems.forEach((i) => {
      if (i.assigneeName?.trim()) s.add(i.assigneeName.trim());
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [listScopedItems]);

  const visibleItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    const base = listScopedItems
      .filter((i) => (showHistory ? i.checked : !i.checked))
      .filter((i) => (itemCatFilter === 'all' ? true : i.category === itemCatFilter))
      .filter((i) => (itemAssigneeFilter === 'all' ? true : (i.assigneeName || 'Sin asignar') === itemAssigneeFilter))
      .filter((i) =>
        q ? `${i.name} ${i.brand || ''} ${i.category} ${i.barcode || ''} ${i.presentation || ''}`.toLowerCase().includes(q) : true
      );

    if (sortMode === 'category') {
      return [...base].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    }
    if (sortMode === 'price_desc') {
      return [...base].sort((a, b) => (b.actualPrice ?? b.estimatedPrice ?? 0) - (a.actualPrice ?? a.estimatedPrice ?? 0));
    }
    if (sortMode === 'price_asc') {
      return [...base].sort((a, b) => (a.actualPrice ?? a.estimatedPrice ?? 0) - (b.actualPrice ?? b.estimatedPrice ?? 0));
    }
    if (sortMode === 'name') {
      return [...base].sort((a, b) => a.name.localeCompare(b.name));
    }
    return base;
  }, [listScopedItems, showHistory, itemCatFilter, itemAssigneeFilter, itemSearch, sortMode]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, ShoppingItem[]>();
    visibleItems.forEach((item) => {
      const cat = item.category || 'Compras generales';
      const arr = map.get(cat) || [];
      arr.push(item);
      map.set(cat, arr);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [visibleItems]);

  const summaryTotals = useMemo(() => {
    const today = todayISO();
    const pendingItems = listScopedItems.filter((i) => !i.checked);
    const purchasedItems = listScopedItems.filter((i) => i.checked);
    const pendingEstimated = pendingItems.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const totalListEstimated = listScopedItems.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const totalSpent = purchasedItems.reduce((s, i) => s + (i.actualPrice ?? i.estimatedPrice ?? 0), 0);
    const todaySpent = purchasedItems
      .filter((i) => i.purchasedAt === today)
      .reduce((s, i) => s + (i.actualPrice ?? i.estimatedPrice ?? 0), 0);
    const projectedTotal = totalSpent + pendingEstimated;

    const listBudgetMap = new Map<string, number>();
    const listMoneyMap = new Map<string, number>();
    shoppingLists.forEach((l) => {
      if (typeof l.estimatedBudget === 'number' && l.estimatedBudget > 0) {
        listBudgetMap.set(l.id, l.estimatedBudget);
      }
      if (typeof l.availableMoney === 'number' && l.availableMoney > 0) {
        listMoneyMap.set(l.id, l.availableMoney);
      }
    });

    let manualBudget = 0;
    let hasManualBudget = false;
    let effectiveEstimated = totalListEstimated;
    let availableMoney = 0;

    if (selectedListId === 'all') {
      const allIds = new Set<string>(['general', ...customLists.map((l) => l.id)]);
      shoppingItems.forEach((i) => allIds.add(i.listId));
      let combinedTotal = 0;
      let combinedManual = 0;
      let combinedMoney = 0;
      allIds.forEach((id) => {
        const listManual = listBudgetMap.get(id) ?? 0;
        const listItemsEst = shoppingItems
          .filter((i) => i.listId === id)
          .reduce((s, i) => s + (i.estimatedPrice || 0), 0);
        if (listManual > 0) {
          hasManualBudget = true;
          combinedManual += listManual;
          combinedTotal += listManual;
        } else {
          combinedTotal += listItemsEst;
        }
        combinedMoney += listMoneyMap.get(id) ?? 0;
      });
      manualBudget = combinedManual;
      effectiveEstimated = combinedTotal;
      availableMoney = combinedMoney;
    } else {
      manualBudget = listBudgetMap.get(selectedListId) ?? 0;
      hasManualBudget = manualBudget > 0;
      effectiveEstimated = hasManualBudget ? manualBudget : totalListEstimated;
      availableMoney = listMoneyMap.get(selectedListId) ?? 0;
    }

    const hasAvailableMoney = availableMoney > 0;
    const remainingMoney = availableMoney - totalSpent;
    const remainingAfterPending = availableMoney - projectedTotal;
    const moneyUsedPercent =
      availableMoney > 0 ? Math.round((totalSpent / availableMoney) * 100) : 0;

    const remainingBudget = effectiveEstimated - totalSpent;
    const usedPercent =
      effectiveEstimated > 0 ? Math.round((totalSpent / effectiveEstimated) * 100) : 0;
    const projectedMargin = effectiveEstimated - projectedTotal;

    const totalPendingUnits = round2(
      pendingItems.reduce((sum, item) => sum + getItemQtyCount(item), 0)
    );
    const pendingPriceCount = pendingItems.filter((item) => getItemUnitPrice(item) <= 0).length;
    const totalCount = listScopedItems.length;
    const completionPct = totalCount > 0 ? Math.round((purchasedItems.length / totalCount) * 100) : 0;

    return {
      pendingCount: pendingItems.length,
      totalPendingUnits,
      pendingPriceCount,
      purchasedCount: purchasedItems.length,
      totalCount,
      completionPct,
      pendingEstimated,
      totalListEstimated,
      totalSpent,
      todaySpent,
      projectedTotal,
      manualBudget,
      hasManualBudget,
      effectiveEstimated,
      remainingBudget,
      usedPercent,
      projectedMargin,
      availableMoney,
      hasAvailableMoney,
      remainingMoney,
      remainingAfterPending,
      moneyUsedPercent,
    };
  }, [listScopedItems, shoppingLists, customLists, shoppingItems, selectedListId]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    let total = 0;
    listScopedItems.forEach((item) => {
      const val = item.checked ? item.actualPrice ?? item.estimatedPrice ?? 0 : item.estimatedPrice || 0;
      const cur = map.get(item.category) || { amount: 0, count: 0 };
      cur.amount += val;
      cur.count += 1;
      total += val;
      map.set(item.category, cur);
    });
    return Array.from(map.entries())
      .map(([category, data]) => ({
        category,
        amount: round2(data.amount),
        count: data.count,
        pct: total > 0 ? Math.round((data.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount || b.count - a.count)
      .slice(0, 5);
  }, [listScopedItems]);

  const activeListMeta = useMemo(
    () => listSummaries.find((l) => l.id === selectedListId),
    [listSummaries, selectedListId]
  );

  const pendingNamesInTargetList = useMemo(() => {
    const targetId = selectedListId === 'all' ? 'general' : selectedListId;
    return new Set(
      shoppingItems
        .filter((i) => !i.checked && i.listId === targetId)
        .map((i) => i.name.trim().toLowerCase())
    );
  }, [shoppingItems, selectedListId]);

  const priceTrendByName = useMemo(() => {
    const trends = computeProductPriceTrends(shoppingItems);
    const map = new Map<string, (typeof trends)[number]>();
    trends.forEach((t) => {
      map.set(t.name.trim().toLowerCase(), t);
    });
    return map;
  }, [shoppingItems]);

  const importCandidates = useMemo((): ImportCandidate[] => {
    if (!importModalSource) return [];
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    const existingPending = new Set(
      shoppingItems
        .filter((s) => !s.checked && s.listId === targetListId)
        .map((s) => s.name.trim().toLowerCase())
    );

    if (importModalSource === 'inventory') {
      return inventory
        .filter(
          (inv) =>
            (inv.quantity <= inv.minStock || inv.condition === 'low' || inv.condition === 'missing' || inv.condition === 'expired') &&
            !existingPending.has(inv.name.trim().toLowerCase())
        )
        .map((inv) => {
          const qtyNeeded = Math.max(1, Math.ceil(inv.minStock - inv.quantity + 1));
          const cat =
            inv.category === 'Limpieza'
              ? 'Limpieza'
              : inv.category === 'Botiquín y Farmacia'
              ? 'Farmacia'
              : inferShoppingCategory(inv.name, 'Supermercado');
          return {
            id: `imp_inv_${inv.id}`,
            selected: true,
            name: inv.name,
            quantity: `${qtyNeeded} ${inv.unit || 'u'}`.slice(0, 40),
            qtyCount: qtyNeeded,
            category: cat,
            reason: `Stock actual: ${inv.quantity} ${inv.unit || 'u'} (mín. ${inv.minStock}) · ${inv.location}`,
          };
        });
    }

    // Meals ingredients
    const planned = meals.filter((m) => m.entryType === 'plan' && m.ingredients.length > 0);
    const invNames = new Set(
      inventory.filter((i) => i.quantity > 0 && i.condition !== 'missing').map((i) => i.name.trim().toLowerCase())
    );
    const seen = new Set<string>();
    const out: ImportCandidate[] = [];

    planned.forEach((meal) => {
      meal.ingredients.forEach((ing, idx) => {
        const clean = ing.trim();
        const key = clean.toLowerCase();
        if (clean && !existingPending.has(key) && !invNames.has(key) && !seen.has(key)) {
          seen.add(key);
          out.push({
            id: `imp_meal_${meal.id}_${idx}`,
            selected: true,
            name: clean.slice(0, 120),
            quantity: '1 u',
            qtyCount: 1,
            category: inferShoppingCategory(clean, 'Supermercado'),
            reason: `Para: ${meal.title}`,
          });
        }
      });
    });

    return out;
  }, [importModalSource, selectedListId, shoppingItems, inventory, meals]);

  const selectedItemsList = useMemo(
    () => listScopedItems.filter((i) => selectedItemIds.includes(i.id)),
    [listScopedItems, selectedItemIds]
  );

  // Clear stale selection if items disappear or list changes
  useEffect(() => {
    setSelectedItemIds((prev) =>
      prev.filter((id) => listScopedItems.some((item) => item.id === id))
    );
  }, [listScopedItems]);

  // Smart quick suggestions from barcode catalog + past purchased history
  const quickSuggestions = useMemo((): QuickSuggestion[] => {
    const q = itemName.trim().toLowerCase();
    if (q.length < 2 || editingItemId) return [];
    const seen = new Set<string>();
    const results: QuickSuggestion[] = [];

    Object.values(catalogMap).forEach((prod) => {
      if (results.length >= 6) return;
      const hay = `${prod.name} ${prod.brand || ''} ${prod.barcode}`.toLowerCase();
      if (hay.includes(q) && !seen.has(prod.name.toLowerCase())) {
        seen.add(prod.name.toLowerCase());
        results.push({
          key: `cat_${prod.barcode}`,
          name: prod.name,
          category: prod.category || SHOPPING_CATEGORIES[0],
          unitPrice: prod.lastPrice || 0,
          brand: prod.brand,
          presentation: prod.presentation,
          barcode: prod.barcode,
          imageUrl: prod.imageUrl,
          sourceLabel: 'Catálogo',
        });
      }
    });

    shoppingItems.forEach((item) => {
      if (results.length >= 6) return;
      const keyName = item.name.trim().toLowerCase();
      if (keyName.includes(q) && !seen.has(keyName)) {
        seen.add(keyName);
        const unit = item.unitPrice ?? getItemUnitPrice(item);
        results.push({
          key: `hist_${item.id}`,
          name: item.name,
          category: item.category,
          unitPrice: unit,
          brand: item.brand,
          presentation: item.presentation,
          barcode: item.barcode,
          imageUrl: item.imageUrl,
          sourceLabel: 'Historial',
        });
      }
    });

    return results;
  }, [itemName, editingItemId, catalogMap, shoppingItems]);

  const computedPurchaseTotal = useMemo(() => {
    const q = Math.max(0, Number(purchaseQty) || 0);
    const p = Math.max(0, Number(purchasePrice) || 0);
    if (purchaseMode === 'pack' && packCalcMode === 'unit_in_pack') {
      const units = Math.max(1, Number(purchasePackUnits) || 1);
      return Math.round(q * units * p * 100) / 100;
    }
    return Math.round(q * p * 100) / 100;
  }, [purchaseQty, purchasePrice, purchaseMode, packCalcMode, purchasePackUnits]);

  const resetListForm = () => {
    setEditingListId(null);
    setNewListName('');
    setNewListScope('shared');
    setNewListFreq(false);
    setNewListBudget('');
    setNewListAvailableMoney('');
    setShowNewListForm(false);
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const parsedBudget = Math.max(0, Math.round((Number(newListBudget) || 0) * 100) / 100);
    const parsedMoney = Math.max(0, Math.round((Number(newListAvailableMoney) || 0) * 100) / 100);
    if (editingListId) {
      await updateFamilyDoc('shoppingLists', editingListId, {
        name: newListName.trim(),
        scope: newListScope,
        isFrequent: newListFreq,
        estimatedBudget: parsedBudget > 0 ? parsedBudget : deleteField(),
        availableMoney: parsedMoney > 0 ? parsedMoney : deleteField(),
      });
      setAutoMsg(`Lista "${newListName.trim()}" actualizada.`);
    } else {
      const id = await createFamilyDoc(
        'shoppingLists',
        {
          name: newListName.trim(),
          scope: newListScope,
          isFrequent: newListFreq,
          ...(parsedBudget > 0 ? { estimatedBudget: parsedBudget } : {}),
          ...(parsedMoney > 0 ? { availableMoney: parsedMoney } : {}),
        },
        'lst'
      );
      setSelectedListId(id);
      setAutoMsg(`Lista "${newListName.trim()}" creada.`);
    }
    resetListForm();
  };

  const handleCreateFromTemplate = async (tpl: ListTemplate) => {
    const id = await createFamilyDoc(
      'shoppingLists',
      {
        name: tpl.listName,
        scope: tpl.scope,
        isFrequent: tpl.isFrequent,
      },
      'lst'
    );
    for (const starter of tpl.starterItems) {
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: id,
          name: starter.name,
          quantity: starter.quantity,
          qtyCount: 1,
          unitEstimatedPrice: 0,
          estimatedPrice: 0,
          category: starter.category,
          assigneeName: currentMember?.displayName || 'Cualquiera',
          checked: false,
        },
        'si'
      );
    }
    setSelectedListId(id);
    setShowNewListForm(false);
    setShowListManagerDrawer(false);
    setAutoMsg(`Lista "${tpl.listName}" creada con ${tpl.starterItems.length} productos base.`);
  };

  const handleDuplicateList = async (sourceList: ShoppingList | { id: string; name: string; scope: 'shared' | 'personal'; isFrequent: boolean; estimatedBudget?: number; availableMoney?: number }) => {
    const copyName = `${sourceList.name} (copia)`.slice(0, 100);
    const newId = await createFamilyDoc(
      'shoppingLists',
      {
        name: copyName,
        scope: sourceList.scope,
        isFrequent: sourceList.isFrequent,
        ...(typeof sourceList.estimatedBudget === 'number' && sourceList.estimatedBudget > 0
          ? { estimatedBudget: sourceList.estimatedBudget }
          : {}),
        ...(typeof sourceList.availableMoney === 'number' && sourceList.availableMoney > 0
          ? { availableMoney: sourceList.availableMoney }
          : {}),
      },
      'lst'
    );
    const sourceItems = shoppingItems.filter((i) => i.listId === sourceList.id);
    for (const item of sourceItems) {
      const qtyCount = getItemQtyCount(item);
      const unitEst = getItemUnitPrice(item);
      const cleanImg = normalizeImageUrl(item.imageUrl);
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: newId,
          name: item.name.slice(0, 120),
          quantity: item.quantity.slice(0, 40),
          qtyCount,
          unitEstimatedPrice: unitEst,
          estimatedPrice: round2(unitEst * qtyCount),
          category: item.category,
          assigneeName: item.assigneeName || 'Cualquiera',
          checked: false,
          ...(item.barcode ? { barcode: item.barcode } : {}),
          ...(item.brand ? { brand: item.brand } : {}),
          ...(item.presentation ? { presentation: item.presentation } : {}),
          ...(item.description ? { description: item.description } : {}),
          ...(cleanImg ? { imageUrl: cleanImg } : {}),
        },
        'si'
      );
    }
    setSelectedListId(newId);
    setAutoMsg(`Lista duplicada como "${copyName}" (${sourceItems.length} productos pendientes).`);
  };

  const saveListEstimatedBudget = async (rawAmount: number | null) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    const cleanBudget =
      rawAmount !== null && Number.isFinite(rawAmount) && rawAmount > 0
        ? Math.round(rawAmount * 100) / 100
        : null;

    setSavingBudgetCard(true);
    try {
      const payload = {
        estimatedBudget: cleanBudget !== null ? cleanBudget : deleteField(),
      };
      if (targetListId === 'general') {
        await upsertFamilyDoc(
          'shoppingLists',
          'general',
          {
            name: 'Lista General del Hogar',
            scope: 'shared',
            isFrequent: true,
          },
          payload
        );
      } else {
        await updateFamilyDoc('shoppingLists', targetListId, payload);
      }
      setEditingBudgetCard(false);
      setBudgetCardDraft('');
      setAutoMsg(
        cleanBudget !== null
          ? `Presupuesto estimado definido en ${formatMoney(cleanBudget, currency)}.`
          : 'Presupuesto en modo automático (calculado según los productos de la lista).'
      );
    } finally {
      setSavingBudgetCard(false);
    }
  };

  const handleBudgetCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(budgetCardDraft);
    await saveListEstimatedBudget(Number.isFinite(val) && val > 0 ? val : null);
  };

  const saveListAvailableMoney = async (rawAmount: number | null) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    const cleanMoney =
      rawAmount !== null && Number.isFinite(rawAmount) && rawAmount > 0
        ? Math.round(rawAmount * 100) / 100
        : null;

    setSavingMoneyCard(true);
    try {
      const payload = {
        availableMoney: cleanMoney !== null ? cleanMoney : deleteField(),
      };
      if (targetListId === 'general') {
        await upsertFamilyDoc(
          'shoppingLists',
          'general',
          {
            name: 'Lista General del Hogar',
            scope: 'shared',
            isFrequent: true,
          },
          payload
        );
      } else {
        await updateFamilyDoc('shoppingLists', targetListId, payload);
      }
      setEditingMoneyCard(false);
      setMoneyCardDraft('');
      setAutoMsg(
        cleanMoney !== null
          ? `Dinero disponible guardado en ${formatMoney(cleanMoney, currency)}.`
          : 'Dinero disponible limpiado.'
      );
    } finally {
      setSavingMoneyCard(false);
    }
  };

  const handleMoneyCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(moneyCardDraft);
    await saveListAvailableMoney(Number.isFinite(val) && val > 0 ? val : null);
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemName('');
    setItemQty('1 u');
    setItemPrice('');
    setItemPriceIsUnit(true);
    setItemCat(SHOPPING_CATEGORIES[0]);
    setItemCatManuallyPicked(false);
    setItemAssignee(currentMember?.displayName || 'Cualquiera');
    setItemAttachmentId(undefined);
    setShowSuggestions(false);
  };

  const handleSelectSuggestion = async (s: QuickSuggestion) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    const cleanImg = normalizeImageUrl(s.imageUrl);
    await createFamilyDoc(
      'shoppingItems',
      {
        listId: targetListId,
        name: s.name.slice(0, 120),
        quantity: formatQtyLabel(1, s.presentation),
        qtyCount: 1,
        unitEstimatedPrice: round2(s.unitPrice),
        estimatedPrice: round2(s.unitPrice),
        category: s.category,
        assigneeName: itemAssignee || currentMember?.displayName || 'Cualquiera',
        checked: false,
        ...(s.barcode ? { barcode: s.barcode } : {}),
        ...(s.brand ? { brand: s.brand } : {}),
        ...(s.presentation ? { presentation: s.presentation } : {}),
        ...(cleanImg ? { imageUrl: cleanImg } : {}),
      },
      'si'
    );
    resetItemForm();
    setAutoMsg(`"${s.name}" agregado desde ${s.sourceLabel.toLowerCase()}.`);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const qtyLabel = (itemQty.trim() || '1 u').slice(0, 40);
    const match = qtyLabel.match(/^(\d+(?:[.,]\d+)?)/);
    const existing = editingItemId ? shoppingItems.find((x) => x.id === editingItemId) : undefined;
    const parsedQty = match
      ? Math.max(0.01, round2(Number(match[1].replace(',', '.')) || 1))
      : existing
      ? getItemQtyCount(existing)
      : 1;
    const rawNum = Math.max(0, round2(Number(itemPrice) || 0));
    const unitEst = itemPriceIsUnit ? rawNum : round2(rawNum / Math.max(parsedQty, 1));
    const subtotal = itemPriceIsUnit ? round2(rawNum * parsedQty) : rawNum;

    if (editingItemId) {
      await updateFamilyDoc('shoppingItems', editingItemId, {
        name: itemName.trim().slice(0, 120),
        quantity: qtyLabel,
        qtyCount: parsedQty,
        estimatedPrice: subtotal,
        unitEstimatedPrice: unitEst,
        category: itemCat,
        assigneeName: itemAssignee || currentMember?.displayName || 'Cualquiera',
        receiptAttachmentId: itemAttachmentId ? itemAttachmentId : deleteField(),
      });
      setAutoMsg(`"${itemName.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: selectedListId === 'all' ? 'general' : selectedListId,
          name: itemName.trim().slice(0, 120),
          quantity: qtyLabel,
          qtyCount: parsedQty,
          unitEstimatedPrice: unitEst,
          estimatedPrice: subtotal,
          category: itemCat,
          assigneeName: itemAssignee || currentMember?.displayName || 'Cualquiera',
          checked: false,
          ...(itemAttachmentId ? { receiptAttachmentId: itemAttachmentId } : {}),
        },
        'si'
      );
    }
    resetItemForm();
  };

  const upsertBarcodeCatalogProduct = useCallback(
    async (info: ScannedProductInfo, overridePrice?: number) => {
      if (!familyId || !info.barcode) return;
      const existingCloud = barcodeProducts.find((b) => b.barcode === info.barcode);
      const docId = sanitizeBarcodeDocId(info.barcode);
      const cleanImage = normalizeImageUrl(info.imageUrl);
      const nextScanCount = Math.max(1, Math.round((existingCloud?.scanCount ?? 0) + 1));
      const cleanPrice =
        typeof overridePrice === 'number' && overridePrice >= 0
          ? round2(overridePrice)
          : typeof info.lastPrice === 'number' && info.lastPrice >= 0
          ? round2(info.lastPrice)
          : existingCloud?.lastPrice;

      const updates: Record<string, unknown> = {
        name: info.name.slice(0, 120),
        category: (info.category || SHOPPING_CATEGORIES[0]).slice(0, 60),
        source: info.source,
        scanCount: nextScanCount,
        ...(info.brand ? { brand: info.brand.slice(0, 80) } : {}),
        ...(info.description ? { description: info.description.slice(0, 240) } : {}),
        ...(info.presentation ? { presentation: info.presentation.slice(0, 80) } : {}),
        ...(cleanImage ? { imageUrl: cleanImage } : {}),
        ...(typeof cleanPrice === 'number' && cleanPrice >= 0 ? { lastPrice: cleanPrice } : {}),
      };

      await upsertFamilyDoc(
        'barcodeProducts',
        docId,
        { barcode: info.barcode.slice(0, 64) },
        updates
      );
    },
    [familyId, barcodeProducts, upsertFamilyDoc]
  );

  // Sync queued offline barcode scans automatically when connection returns
  useEffect(() => {
    if (!familyId || !editable || offlineQueue.length === 0) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const runSync = async () => {
      if (syncingOfflineRef.current) return;
      syncingOfflineRef.current = true;
      let resolvedCount = 0;
      try {
        const snapshot = [...offlineQueue];
        for (const pending of snapshot) {
          const res = await fetchOpenFoodFactsProduct(pending.barcode);
          if (res.status === 'found') {
            const p = res.product;
            saveBarcodeCacheEntry(familyId, p);
            await upsertBarcodeCatalogProduct(p);
            const matchingItems = shoppingItems.filter(
              (item) => item.barcode === pending.barcode && item.name.startsWith('Producto código ')
            );
            for (const item of matchingItems) {
              const qty = getItemQtyCount(item);
              const cleanImage = normalizeImageUrl(p.imageUrl);
              await updateFamilyDoc('shoppingItems', item.id, {
                name: p.name.slice(0, 120),
                quantity: formatQtyLabel(qty, p.presentation),
                category: p.category || item.category,
                ...(p.brand ? { brand: p.brand.slice(0, 80) } : {}),
                ...(p.presentation ? { presentation: p.presentation.slice(0, 80) } : {}),
                ...(p.description ? { description: p.description.slice(0, 240) } : {}),
                ...(cleanImage ? { imageUrl: cleanImage } : {}),
              });
            }
            removeOfflineBarcode(familyId, pending.barcode);
            resolvedCount += 1;
          } else if (res.status === 'not_found') {
            removeOfflineBarcode(familyId, pending.barcode);
          }
        }
        refreshLocalScannerMeta();
        if (resolvedCount > 0) {
          setAutoMsg(
            `Se identificaron automáticamente ${resolvedCount} ${
              resolvedCount === 1 ? 'producto pendiente' : 'productos pendientes'
            } al recuperar la conexión.`
          );
        }
      } finally {
        syncingOfflineRef.current = false;
      }
    };

    void runSync();
    const onOnline = () => {
      void runSync();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [familyId, editable, offlineQueue, shoppingItems, upsertBarcodeCatalogProduct, updateFamilyDoc, refreshLocalScannerMeta]);

  const handleAddOrIncrementScannedProduct = useCallback(
    async (product: ScannedProductInfo, options: ScanPurchaseOptions): Promise<ScanAddOutcome> => {
      const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
      const existing = shoppingItems.find(
        (item) => !item.checked && item.listId === targetListId && item.barcode === product.barcode
      );

      if (options.isAutoIncrement) {
        if (existing) {
          const nextQty = round2(getItemQtyCount(existing) + 1);
          const unitPrice = options.unitPrice > 0 ? round2(options.unitPrice) : getItemUnitPrice(existing);
          const nextSubtotal = round2(unitPrice * nextQty);
          const nextQtyLabel = formatQtyLabel(nextQty, existing.presentation || product.presentation);

          await updateFamilyDoc('shoppingItems', existing.id, {
            qtyCount: nextQty,
            quantity: nextQtyLabel,
            unitEstimatedPrice: unitPrice,
            estimatedPrice: nextSubtotal,
          });

          void upsertBarcodeCatalogProduct(product, unitPrice > 0 ? unitPrice : undefined).catch(() => {});

          return {
            action: 'incremented',
            qtyCount: nextQty,
            itemName: existing.name,
          };
        }

        const initialPrice =
          options.unitPrice > 0
            ? round2(options.unitPrice)
            : typeof product.lastPrice === 'number' && product.lastPrice > 0
            ? round2(product.lastPrice)
            : 0;
        const cleanImage = normalizeImageUrl(product.imageUrl);

        await createFamilyDoc(
          'shoppingItems',
          {
            listId: targetListId,
            name: product.name.slice(0, 120),
            quantity: formatQtyLabel(1, product.presentation),
            qtyCount: 1,
            unitEstimatedPrice: initialPrice,
            estimatedPrice: initialPrice,
            category: product.category || SHOPPING_CATEGORIES[0],
            assigneeName: currentMember?.displayName || 'Cualquiera',
            checked: false,
            barcode: product.barcode.slice(0, 64),
            ...(product.brand ? { brand: product.brand.slice(0, 80) } : {}),
            ...(product.presentation ? { presentation: product.presentation.slice(0, 80) } : {}),
            ...(product.description ? { description: product.description.slice(0, 240) } : {}),
            ...(cleanImage ? { imageUrl: cleanImage } : {}),
          },
          'si'
        );

        if (!product.name.startsWith('Producto código ')) {
          void upsertBarcodeCatalogProduct(product, initialPrice > 0 ? initialPrice : undefined).catch(() => {});
        }

        return {
          action: 'added',
          qtyCount: 1,
          itemName: product.name,
        };
      }

      const qty = Math.max(0.01, round2(options.qty || 1));
      const unitPrice = Math.max(0, round2(options.unitPrice || 0));
      const packUnitsNum = options.purchaseMode === 'pack' ? Math.max(1, Math.round(options.packUnits || 1)) : 0;
      const totalAmount =
        options.purchaseMode === 'pack' && options.packCalcMode === 'unit_in_pack'
          ? round2(qty * packUnitsNum * unitPrice)
          : round2(qty * unitPrice);

      const perUnitCatalogPrice =
        options.purchaseMode === 'pack' && options.packCalcMode === 'pack_price' && packUnitsNum > 0
          ? round2(unitPrice / packUnitsNum)
          : unitPrice;
      const unitEstimated = round2(totalAmount / Math.max(qty, 0.01));
      const finalCategory = (options.categoryOverride || product.category || SHOPPING_CATEGORIES[0]).slice(0, 60);
      const qtyLabel =
        options.purchaseMode === 'pack'
          ? formatQtyLabel(qty, `${packUnitsNum} u./pack`, product.presentation)
          : formatQtyLabel(qty, product.presentation);
      const cleanImage = normalizeImageUrl(product.imageUrl);

      let financeTxId: string | undefined;
      let syncedToFinances = false;

      if (options.confirmPurchase && options.syncToFinances && canSyncFinances && totalAmount > 0) {
        const detailText =
          options.purchaseMode === 'pack'
            ? options.packCalcMode === 'unit_in_pack'
              ? `${qty} ${qty === 1 ? 'pack' : 'packs'} × ${packUnitsNum} u./pack × ${formatMoney(unitPrice, currency)}/u.`
              : `${qty} ${qty === 1 ? 'pack' : 'packs'}${packUnitsNum > 1 ? ` (${packUnitsNum} u./pack)` : ''} × ${formatMoney(unitPrice, currency)}/pack`
            : `${qty} unid. × ${formatMoney(unitPrice, currency)}`;
        const txDescription = `Compra: ${product.name} (${detailText})`.slice(0, 180);

        financeTxId = await createFamilyDoc(
          'finances',
          {
            type: 'variable_expense',
            amount: totalAmount,
            date: todayISO(),
            time: nowTimeHHMM(),
            description: txDescription,
            category: finalCategory || 'Supermercado',
            subcategory: 'Lista de compras',
            memberUid: currentMember?.uid || authUser?.uid || 'family',
            memberName: currentMember?.displayName || 'Integrante',
            paymentMethod: options.paymentMethod || 'Débito',
            accountName: options.accountName || accountOptions[0] || 'Cuenta familiar',
            isRecurring: false,
            notes: `Escáner de compras · ${detailText}`,
          },
          'tx',
          {
            title: `Compra: ${product.name}`,
            module: 'Finanzas',
            amount: totalAmount,
          }
        );
        syncedToFinances = true;
      }

      if (existing) {
        if (options.confirmPurchase) {
          await updateFamilyDoc('shoppingItems', existing.id, {
            category: finalCategory,
            qtyCount: qty,
            quantity: qtyLabel,
            unitEstimatedPrice: unitEstimated,
            estimatedPrice: totalAmount > 0 ? totalAmount : existing.estimatedPrice,
            checked: true,
            purchasedAt: todayISO(),
            purchaseMode: options.purchaseMode,
            packCalcMode: options.purchaseMode === 'pack' ? options.packCalcMode : deleteField(),
            unitPrice,
            purchasedQty: qty,
            packUnits: options.purchaseMode === 'pack' ? packUnitsNum : deleteField(),
            actualPrice: totalAmount,
            ...(financeTxId ? { financeTxId } : {}),
          });
        } else {
          await updateFamilyDoc('shoppingItems', existing.id, {
            category: finalCategory,
            qtyCount: qty,
            quantity: qtyLabel,
            unitEstimatedPrice: unitEstimated,
            estimatedPrice: totalAmount,
          });
        }

        if (!product.name.startsWith('Producto código ')) {
          void upsertBarcodeCatalogProduct(
            { ...product, category: finalCategory },
            perUnitCatalogPrice > 0 ? perUnitCatalogPrice : undefined
          ).catch(() => {});
        }

        return {
          action: options.confirmPurchase ? 'purchased' : 'added',
          qtyCount: qty,
          itemName: existing.name,
          totalAmount,
          syncedToFinances,
        };
      }

      await createFamilyDoc(
        'shoppingItems',
        {
          listId: targetListId,
          name: product.name.slice(0, 120),
          quantity: qtyLabel,
          qtyCount: qty,
          unitEstimatedPrice: unitEstimated,
          estimatedPrice: totalAmount,
          category: finalCategory,
          assigneeName: currentMember?.displayName || 'Cualquiera',
          checked: options.confirmPurchase,
          barcode: product.barcode.slice(0, 64),
          ...(product.brand ? { brand: product.brand.slice(0, 80) } : {}),
          ...(product.presentation ? { presentation: product.presentation.slice(0, 80) } : {}),
          ...(product.description ? { description: product.description.slice(0, 240) } : {}),
          ...(cleanImage ? { imageUrl: cleanImage } : {}),
          ...(options.confirmPurchase
            ? {
                purchasedAt: todayISO(),
                purchaseMode: options.purchaseMode,
                ...(options.purchaseMode === 'pack' ? { packCalcMode: options.packCalcMode } : {}),
                unitPrice,
                purchasedQty: qty,
                ...(options.purchaseMode === 'pack' ? { packUnits: packUnitsNum } : {}),
                actualPrice: totalAmount,
                ...(financeTxId ? { financeTxId } : {}),
              }
            : {}),
        },
        'si'
      );

      if (!product.name.startsWith('Producto código ')) {
        void upsertBarcodeCatalogProduct(
          { ...product, category: finalCategory },
          perUnitCatalogPrice > 0 ? perUnitCatalogPrice : undefined
        ).catch(() => {});
      }

      return {
        action: options.confirmPurchase ? 'purchased' : 'added',
        qtyCount: qty,
        itemName: product.name,
        totalAmount,
        syncedToFinances,
      };
    },
    [
      selectedListId,
      shoppingItems,
      updateFamilyDoc,
      createFamilyDoc,
      currentMember,
      authUser,
      canSyncFinances,
      currency,
      accountOptions,
      upsertBarcodeCatalogProduct,
    ]
  );

  const handleSaveCustomBarcodeProduct = useCallback(
    async (product: ScannedProductInfo, options: ScanPurchaseOptions): Promise<ScanAddOutcome> => {
      const perUnitCatalogPrice =
        options.purchaseMode === 'pack' && options.packCalcMode === 'pack_price' && options.packUnits > 0
          ? round2(options.unitPrice / options.packUnits)
          : options.unitPrice;
      await upsertBarcodeCatalogProduct(
        product,
        perUnitCatalogPrice > 0 ? perUnitCatalogPrice : undefined
      );
      return handleAddOrIncrementScannedProduct(product, options);
    },
    [upsertBarcodeCatalogProduct, handleAddOrIncrementScannedProduct]
  );

  const handleAdjustItemQty = async (item: ShoppingItem, delta: number) => {
    const currentQty = getItemQtyCount(item);
    const nextQty = Math.max(1, round2(currentQty + delta));
    if (nextQty === currentQty) return;
    const unitPrice = getItemUnitPrice(item);
    const nextSubtotal = round2(unitPrice * nextQty);
    await updateFamilyDoc('shoppingItems', item.id, {
      qtyCount: nextQty,
      quantity: formatQtyLabel(nextQty, item.presentation, item.quantity),
      unitEstimatedPrice: unitPrice,
      estimatedPrice: nextSubtotal,
    });
  };

  const handleSaveInlineUnitPrice = async (item: ShoppingItem, nextUnitValue: number) => {
    const cleanUnit = Math.max(0, round2(nextUnitValue));
    const qty = getItemQtyCount(item);
    const nextSubtotal = round2(cleanUnit * qty);
    await updateFamilyDoc('shoppingItems', item.id, {
      qtyCount: qty,
      unitEstimatedPrice: cleanUnit,
      estimatedPrice: nextSubtotal,
    });
    if (item.barcode && familyId) {
      const existingInfo: ScannedProductInfo = catalogMap[item.barcode] ?? {
        barcode: item.barcode,
        name: item.name,
        brand: item.brand,
        presentation: item.presentation,
        description: item.description,
        category: item.category,
        imageUrl: item.imageUrl,
        source: 'custom',
      };
      const updatedInfo: ScannedProductInfo = {
        ...existingInfo,
        lastPrice: cleanUnit,
      };
      saveBarcodeCacheEntry(familyId, updatedInfo);
      void upsertBarcodeCatalogProduct(updatedInfo, cleanUnit).catch(() => {});
    }
    setInlinePriceItemId(null);
    setInlinePriceDraft('');
  };

  const syncSingleItemToInventory = useCallback(
    async (name: string, category: string, addedQty: number) => {
      if (!canSyncInventory) return;
      const existingInv = inventory.find(
        (inv) => inv.name.trim().toLowerCase() === name.trim().toLowerCase()
      );
      if (existingInv) {
        const nextQty = round2(existingInv.quantity + addedQty);
        await updateFamilyDoc('inventory', existingInv.id, {
          quantity: nextQty,
          purchaseDate: todayISO(),
          condition: nextQty <= existingInv.minStock ? 'low' : 'optimal',
        });
      } else {
        const mappedCategory =
          category === 'Limpieza'
            ? 'Limpieza'
            : category === 'Farmacia'
            ? 'Botiquín y Farmacia'
            : 'Alimentos';
        await createFamilyDoc(
          'inventory',
          {
            name: name.slice(0, 120),
            category: mappedCategory,
            quantity: Math.max(1, round2(addedQty)),
            minStock: 1,
            unit: 'u',
            location:
              category === 'Limpieza'
                ? 'Lavadero'
                : category === 'Farmacia'
                ? 'Botiquín'
                : 'Despensa',
            purchaseDate: todayISO(),
            condition: 'optimal',
          },
          'inv'
        );
      }
    },
    [canSyncInventory, inventory, updateFamilyDoc, createFamilyDoc]
  );

  const openCheckoutModal = (item: ShoppingItem) => {
    const { mode, qty } = parseInitialPurchaseSetup(item);
    const linkedTx = item.financeTxId ? transactions.find((t) => t.id === item.financeTxId) : undefined;
    const initialPackMode: 'unit_in_pack' | 'pack_price' = item.packCalcMode ?? 'unit_in_pack';
    const initialUnitsPerPack = item.packUnits && item.packUnits >= 1 ? item.packUnits : 1;

    setCheckoutItem(item);
    setPurchaseMode(mode);
    setPackCalcMode(initialPackMode);
    setPurchaseQty(String(qty));
    setPurchasePackUnits(String(initialUnitsPerPack));

    const itemUnitEst = getItemUnitPrice(item);
    if (typeof item.unitPrice === 'number' && item.unitPrice >= 0) {
      setPurchasePrice(String(item.unitPrice));
    } else if (itemUnitEst > 0) {
      setPurchasePrice(String(itemUnitEst));
    } else if (item.estimatedPrice > 0) {
      const denom = mode === 'pack' && initialPackMode === 'unit_in_pack' ? qty * initialUnitsPerPack : qty;
      const perUnit = Math.round((item.estimatedPrice / Math.max(denom, 1)) * 100) / 100;
      setPurchasePrice(String(perUnit));
    } else {
      const hist = priceTrendByName.get(item.name.trim().toLowerCase());
      setPurchasePrice(hist && hist.latestPrice > 0 ? String(hist.latestPrice) : '');
    }
    setPurchasePayment(linkedTx?.paymentMethod || 'Débito');
    setPurchaseAccount(linkedTx?.accountName || accountOptions[0] || 'Cuenta familiar');
    setPurchaseAttachmentId(item.receiptAttachmentId || linkedTx?.receiptAttachmentId);
    setSyncToFinances(canSyncFinances && (item.checked ? Boolean(item.financeTxId) : true));
    setSingleSyncInventory(false);
    setSinglePaidCash('');
  };

  const handleQuickBuyInStore = async (item: ShoppingItem) => {
    const qty = getItemQtyCount(item);
    const unitPrice = getItemUnitPrice(item);
    if (unitPrice <= 0) {
      openCheckoutModal(item);
      return;
    }
    const totalSpent = round2(qty * unitPrice);
    await updateFamilyDoc('shoppingItems', item.id, {
      checked: true,
      purchasedAt: todayISO(),
      purchaseMode: 'unit',
      unitPrice,
      purchasedQty: qty,
      actualPrice: totalSpent,
    });
    setAutoMsg(`Comprado rápido "${item.name}" (${formatMoney(totalSpent, currency)}).`);
  };

  const handleUncheckItem = async (item: ShoppingItem) => {
    const linkedTx = item.financeTxId ? transactions.find((t) => t.id === item.financeTxId) : undefined;
    const canDeleteLinkedTx = Boolean(
      linkedTx && canSyncFinances && (isAdmin || linkedTx.createdByUid === authUser?.uid)
    );

    if (linkedTx && canDeleteLinkedTx) {
      await deleteFamilyDoc('finances', linkedTx.id);
    }

    await updateFamilyDoc('shoppingItems', item.id, {
      checked: false,
      purchasedAt: '',
      purchaseMode: deleteField(),
      packCalcMode: deleteField(),
      unitPrice: deleteField(),
      purchasedQty: deleteField(),
      packUnits: deleteField(),
      actualPrice: deleteField(),
      financeTxId: deleteField(),
    });

    if (linkedTx && canDeleteLinkedTx) {
      setAutoMsg(`"${item.name}" volvió a pendientes y se descontó su gasto de Finanzas.`);
    } else if (linkedTx) {
      setAutoMsg(`"${item.name}" volvió a pendientes. El movimiento previo permanece en Finanzas.`);
    }
  };

  const handleMoveItemToList = async (item: ShoppingItem, targetListId: string) => {
    if (!targetListId || item.listId === targetListId) {
      setMovingItemId(null);
      return;
    }
    const cleanImg = normalizeImageUrl(item.imageUrl);
    await createFamilyDoc(
      'shoppingItems',
      {
        listId: targetListId,
        name: item.name.slice(0, 120),
        quantity: item.quantity.slice(0, 40),
        qtyCount: getItemQtyCount(item),
        unitEstimatedPrice: getItemUnitPrice(item),
        estimatedPrice: item.estimatedPrice || 0,
        category: item.category,
        assigneeName: item.assigneeName || 'Cualquiera',
        checked: item.checked,
        ...(item.purchasedAt ? { purchasedAt: item.purchasedAt } : {}),
        ...(item.purchaseMode ? { purchaseMode: item.purchaseMode } : {}),
        ...(item.packCalcMode ? { packCalcMode: item.packCalcMode } : {}),
        ...(typeof item.unitPrice === 'number' ? { unitPrice: item.unitPrice } : {}),
        ...(typeof item.purchasedQty === 'number' ? { purchasedQty: item.purchasedQty } : {}),
        ...(typeof item.packUnits === 'number' ? { packUnits: item.packUnits } : {}),
        ...(typeof item.actualPrice === 'number' ? { actualPrice: item.actualPrice } : {}),
        ...(item.financeTxId ? { financeTxId: item.financeTxId } : {}),
        ...(item.receiptAttachmentId ? { receiptAttachmentId: item.receiptAttachmentId } : {}),
        ...(item.barcode ? { barcode: item.barcode } : {}),
        ...(item.brand ? { brand: item.brand } : {}),
        ...(item.presentation ? { presentation: item.presentation } : {}),
        ...(item.description ? { description: item.description } : {}),
        ...(cleanImg ? { imageUrl: cleanImg } : {}),
      },
      'si'
    );
    await deleteFamilyDoc('shoppingItems', item.id);
    setMovingItemId(null);
    const destName =
      targetListId === 'general'
        ? 'Lista General'
        : customLists.find((l) => l.id === targetListId)?.name || 'otra lista';
    setAutoMsg(`"${item.name}" movido a "${destName}".`);
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem) return;

    const qty = Math.max(0.01, Number(purchaseQty) || 1);
    const unitPrice = Math.max(0, Number(purchasePrice) || 0);
    const packUnitsNum = purchaseMode === 'pack' ? Math.max(1, Math.round(Number(purchasePackUnits) || 1)) : 0;
    const totalSpent =
      purchaseMode === 'pack' && packCalcMode === 'unit_in_pack'
        ? Math.round(qty * packUnitsNum * unitPrice * 100) / 100
        : Math.round(qty * unitPrice * 100) / 100;

    setSavingPurchase(true);
    try {
      const detailText =
        purchaseMode === 'pack'
          ? packCalcMode === 'unit_in_pack'
            ? `${qty} ${qty === 1 ? 'pack' : 'packs'} × ${packUnitsNum} u./pack × ${formatMoney(unitPrice, currency)}/u.`
            : `${qty} ${qty === 1 ? 'pack' : 'packs'}${packUnitsNum > 1 ? ` (${packUnitsNum} u./pack)` : ''} × ${formatMoney(unitPrice, currency)}/pack`
          : `${qty} unid. × ${formatMoney(unitPrice, currency)}`;
      const txDescription = `Compra: ${checkoutItem.name} (${detailText})`.slice(0, 180);
      const existingTx = checkoutItem.financeTxId
        ? transactions.find((t) => t.id === checkoutItem.financeTxId)
        : undefined;

      let finalTxId: string | undefined = existingTx?.id;

      if (syncToFinances && canSyncFinances && totalSpent > 0) {
        if (existingTx) {
          await updateFamilyDoc('finances', existingTx.id, {
            amount: totalSpent,
            description: txDescription,
            category: checkoutItem.category || 'Supermercado',
            subcategory: 'Lista de compras',
            paymentMethod: purchasePayment,
            accountName: purchaseAccount,
            receiptAttachmentId: purchaseAttachmentId ? purchaseAttachmentId : deleteField(),
            notes: `Lista de compras · ${detailText}`,
          });
          finalTxId = existingTx.id;
        } else {
          finalTxId = await createFamilyDoc(
            'finances',
            {
              type: 'variable_expense',
              amount: totalSpent,
              date: checkoutItem.purchasedAt || todayISO(),
              time: nowTimeHHMM(),
              description: txDescription,
              category: checkoutItem.category || 'Supermercado',
              subcategory: 'Lista de compras',
              memberUid: currentMember?.uid || authUser?.uid || 'family',
              memberName: currentMember?.displayName || 'Integrante',
              paymentMethod: purchasePayment,
              accountName: purchaseAccount,
              isRecurring: false,
              ...(purchaseAttachmentId ? { receiptAttachmentId: purchaseAttachmentId } : {}),
              notes: `Generado desde Compras · ${detailText}`,
            },
            'tx',
            {
              title: `Compra: ${checkoutItem.name}`,
              module: 'Finanzas',
              amount: totalSpent,
            }
          );
        }
      } else if (existingTx && canSyncFinances && (isAdmin || existingTx.createdByUid === authUser?.uid)) {
        await deleteFamilyDoc('finances', existingTx.id);
        finalTxId = undefined;
      }

      await updateFamilyDoc('shoppingItems', checkoutItem.id, {
        checked: true,
        purchasedAt: checkoutItem.purchasedAt || todayISO(),
        purchaseMode,
        packCalcMode: purchaseMode === 'pack' ? packCalcMode : deleteField(),
        unitPrice,
        purchasedQty: qty,
        packUnits: purchaseMode === 'pack' ? packUnitsNum : deleteField(),
        actualPrice: totalSpent,
        financeTxId: finalTxId ? finalTxId : deleteField(),
        receiptAttachmentId: purchaseAttachmentId ? purchaseAttachmentId : deleteField(),
      });

      if (singleSyncInventory && canSyncInventory && !checkoutItem.checked) {
        const addedUnits = purchaseMode === 'pack' ? Math.max(1, qty * Math.max(1, packUnitsNum)) : qty;
        await syncSingleItemToInventory(checkoutItem.name, checkoutItem.category, addedUnits);
      }

      if (syncToFinances && canSyncFinances && totalSpent > 0) {
        setAutoMsg(
          `Comprado "${checkoutItem.name}" por ${formatMoney(totalSpent, currency)} (${detailText}) y sumado a Finanzas${singleSyncInventory ? ' e Inventario' : ''}.`
        );
      } else if (!canSyncFinances && totalSpent > 0) {
        setAutoMsg(
          `Comprado "${checkoutItem.name}" por ${formatMoney(totalSpent, currency)}. Tu rol no tiene permisos de escritura en Finanzas.`
        );
      } else {
        setAutoMsg(`Comprado "${checkoutItem.name}" (${detailText}).`);
      }

      setCheckoutItem(null);
    } finally {
      setSavingPurchase(false);
    }
  };

  const handleBulkPasteConfirm = async (itemsToCreate: ParsedBulkItem[]) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    for (const it of itemsToCreate) {
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: targetListId,
          name: it.name.slice(0, 120),
          quantity: (it.quantity || '1 u').slice(0, 40),
          qtyCount: Math.max(0.01, it.qtyCount || 1),
          unitEstimatedPrice: round2(it.unitPrice || 0),
          estimatedPrice: round2(it.estimatedPrice || 0),
          category: it.category || SHOPPING_CATEGORIES[0],
          assigneeName: currentMember?.displayName || 'Cualquiera',
          checked: false,
        },
        'si'
      );
    }
    setAutoMsg(`Se agregaron ${itemsToCreate.length} producto(s) a ${activeListName}.`);
  };

  const handleEssentialsAdd = async (
    itemsToAdd: { name: string; quantity: string; category: string; unitPrice: number }[]
  ) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    for (const it of itemsToAdd) {
      const m = it.quantity.match(/^(\d+(?:[.,]\d+)?)/);
      const q = m ? Math.max(0.01, round2(Number(m[1].replace(',', '.')) || 1)) : 1;
      const unitP = round2(it.unitPrice || 0);
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: targetListId,
          name: it.name.slice(0, 120),
          quantity: it.quantity.slice(0, 40),
          qtyCount: q,
          unitEstimatedPrice: unitP,
          estimatedPrice: round2(unitP * q),
          category: it.category || SHOPPING_CATEGORIES[0],
          assigneeName: currentMember?.displayName || 'Cualquiera',
          checked: false,
        },
        'si'
      );
    }
    setAutoMsg(
      itemsToAdd.length === 1
        ? `"${itemsToAdd[0].name}" agregado a ${activeListName}.`
        : `Se agregaron ${itemsToAdd.length} productos a ${activeListName}.`
    );
  };

  const handleImportCandidatesConfirm = async (selected: ImportCandidate[]) => {
    const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
    for (const cand of selected) {
      const hist = priceTrendByName.get(cand.name.trim().toLowerCase());
      const unitP = hist?.latestPrice || 0;
      const qtyC = Math.max(0.01, round2(cand.qtyCount || 1));
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: targetListId,
          name: cand.name.slice(0, 120),
          quantity: cand.quantity.slice(0, 40),
          qtyCount: qtyC,
          unitEstimatedPrice: unitP,
          estimatedPrice: round2(unitP * qtyC),
          category: cand.category || SHOPPING_CATEGORIES[0],
          assigneeName: currentMember?.displayName || 'Familia',
          checked: false,
        },
        'si'
      );
    }
    setAutoMsg(`Se importaron ${selected.length} producto(s) a ${activeListName}.`);
  };

  const handleBatchCheckoutConfirm = async (params: {
    lines: BatchCheckoutLine[];
    discountAmount: number;
    discountLabel: string;
    paymentMethod: string;
    accountName: string;
    attachmentId?: string;
    syncFinances: boolean;
    syncInventory: boolean;
  }) => {
    const grossTotal = round2(params.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0));
    const netTotal = Math.max(0, round2(grossTotal - params.discountAmount));
    const discountRatio = grossTotal > 0 ? netTotal / grossTotal : 1;

    let financeTxId: string | undefined;
    if (params.syncFinances && canSyncFinances && netTotal > 0) {
      const desc = `Compra ${activeListName} (${params.lines.length} prod.${
        params.discountLabel ? ` · ${params.discountLabel}` : ''
      })`.slice(0, 180);
      financeTxId = await createFamilyDoc(
        'finances',
        {
          type: 'variable_expense',
          amount: netTotal,
          date: todayISO(),
          time: nowTimeHHMM(),
          description: desc,
          category: 'Supermercado',
          subcategory: 'Cierre de changuito',
          memberUid: currentMember?.uid || authUser?.uid || 'family',
          memberName: currentMember?.displayName || 'Integrante',
          paymentMethod: params.paymentMethod,
          accountName: params.accountName,
          isRecurring: false,
          ...(params.attachmentId ? { receiptAttachmentId: params.attachmentId } : {}),
          notes: params.lines
            .slice(0, 8)
            .map((l) => `${l.item.name} (${l.qty})`)
            .join(', ')
            .slice(0, 480),
        },
        'tx',
        {
          title: `Compra múltiple (${params.lines.length} prod.)`,
          module: 'Finanzas',
          amount: netTotal,
        }
      );
    }

    for (const line of params.lines) {
      const rawLineTotal = round2(line.qty * line.unitPrice);
      const discountedLineTotal = round2(rawLineTotal * discountRatio);
      await updateFamilyDoc('shoppingItems', line.item.id, {
        checked: true,
        purchasedAt: todayISO(),
        purchaseMode: 'unit',
        unitPrice: round2(line.unitPrice),
        purchasedQty: round2(line.qty),
        actualPrice: discountedLineTotal,
        ...(financeTxId ? { financeTxId } : {}),
        ...(params.attachmentId ? { receiptAttachmentId: params.attachmentId } : {}),
      });
      if (params.syncInventory && canSyncInventory) {
        await syncSingleItemToInventory(line.item.name, line.item.category, line.qty);
      }
    }

    setSelectedItemIds([]);
    setSelectionMode(false);
    setAutoMsg(
      `Changuito cerrado: ${params.lines.length} producto(s) por ${formatMoney(netTotal, currency)}${
        financeTxId ? ' · Sumado a Finanzas' : ''
      }${params.syncInventory && canSyncInventory ? ' · Sumado a Inventario' : ''}.`
    );
  };

  const handleBatchUpdateCategory = async (category: string) => {
    if (!category || selectedItemsList.length === 0) return;
    for (const item of selectedItemsList) {
      await updateFamilyDoc('shoppingItems', item.id, { category });
    }
    setAutoMsg(`${selectedItemsList.length} producto(s) movidos a ${category}.`);
  };

  const handleBatchUpdateAssignee = async (assigneeName: string) => {
    if (!assigneeName || selectedItemsList.length === 0) return;
    for (const item of selectedItemsList) {
      await updateFamilyDoc('shoppingItems', item.id, { assigneeName });
    }
    setAutoMsg(`${selectedItemsList.length} producto(s) asignados a ${assigneeName}.`);
  };

  const handleBatchMove = async (targetListId: string) => {
    if (!targetListId || selectedItemsList.length === 0) return;
    let moved = 0;
    for (const item of selectedItemsList) {
      if (item.listId !== targetListId) {
        await handleMoveItemToList(item, targetListId);
        moved++;
      }
    }
    setSelectedItemIds([]);
    setSelectionMode(false);
    if (moved > 0) {
      const destName =
        targetListId === 'general'
          ? 'Lista General'
          : customLists.find((l) => l.id === targetListId)?.name || 'otra lista';
      setAutoMsg(`${moved} producto(s) movidos a "${destName}".`);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedItemsList.length === 0) return;
    const count = selectedItemsList.length;
    for (const item of selectedItemsList) {
      await deleteFamilyDoc('shoppingItems', item.id);
    }
    setSelectedItemIds([]);
    setSelectionMode(false);
    setBulkDeleteConfirm(false);
    setAutoMsg(`Se eliminaron ${count} producto(s) seleccionados.`);
  };

  const handleSyncPurchasedToInventory = async () => {
    const purchased = listScopedItems.filter((i) => i.checked);
    if (purchased.length === 0) return;
    setSyncingInv(true);
    try {
      let updatedCount = 0;
      let createdCount = 0;
      for (const item of purchased) {
        const addedQty = Math.max(1, getItemQtyCount(item));
        const existingInv = inventory.find(
          (inv) => inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        if (existingInv) {
          const nextQty = round2(existingInv.quantity + addedQty);
          await updateFamilyDoc('inventory', existingInv.id, {
            quantity: nextQty,
            purchaseDate: todayISO(),
            condition: nextQty <= existingInv.minStock ? 'low' : 'optimal',
          });
          updatedCount++;
        } else {
          const mappedCategory =
            item.category === 'Limpieza'
              ? 'Limpieza'
              : item.category === 'Farmacia'
              ? 'Botiquín y Farmacia'
              : 'Alimentos';
          await createFamilyDoc(
            'inventory',
            {
              name: item.name.slice(0, 120),
              category: mappedCategory,
              quantity: addedQty,
              minStock: 1,
              unit: 'u',
              location:
                item.category === 'Limpieza'
                  ? 'Lavadero'
                  : item.category === 'Farmacia'
                  ? 'Botiquín'
                  : 'Despensa',
              purchaseDate: todayISO(),
              condition: 'optimal',
            },
            'inv'
          );
          createdCount++;
        }
      }
      setAutoMsg(
        `Inventario actualizado: ${updatedCount} producto(s) sumado(s) y ${createdCount} nuevo(s) creado(s).`
      );
    } finally {
      setSyncingInv(false);
    }
  };

  const handleReopenPurchasedList = async () => {
    const purchased = listScopedItems.filter((i) => i.checked);
    if (purchased.length === 0) return;
    for (const item of purchased) {
      await updateFamilyDoc('shoppingItems', item.id, {
        checked: false,
        purchasedAt: '',
        purchaseMode: deleteField(),
        packCalcMode: deleteField(),
        unitPrice: deleteField(),
        purchasedQty: deleteField(),
        packUnits: deleteField(),
        actualPrice: deleteField(),
        financeTxId: deleteField(),
      });
    }
    setShowHistory(false);
    setAutoMsg(`Se reabrieron ${purchased.length} producto(s) como pendientes para una nueva compra.`);
  };

  const handleClearPurchasedHistory = async () => {
    const purchased = listScopedItems.filter((i) => i.checked);
    if (purchased.length === 0) return;
    for (const item of purchased) {
      await deleteFamilyDoc('shoppingItems', item.id);
    }
    setClearingHistoryConfirm(false);
    setAutoMsg(`Se limpiaron ${purchased.length} registro(s) del historial.`);
  };

  const buildShareText = () => {
    const pending = listScopedItems.filter((i) => !i.checked);
    const byCat = new Map<string, ShoppingItem[]>();
    pending.forEach((item) => {
      const arr = byCat.get(item.category) || [];
      arr.push(item);
      byCat.set(item.category, arr);
    });
    const lines: string[] = [`*${activeListName}* (${pending.length} pendientes)`];
    byCat.forEach((items, cat) => {
      lines.push(`\n_${cat}_:`);
      items.forEach((item) => {
        const priceTxt = item.estimatedPrice > 0 ? ` — ${formatMoney(item.estimatedPrice, currency)}` : '';
        lines.push(`• ${item.name} (${item.quantity})${priceTxt}`);
      });
    });
    if (summaryTotals.pendingEstimated > 0) {
      lines.push(`\nTotal estimado: ${formatMoney(summaryTotals.pendingEstimated, currency)}`);
    }
    return lines.join('\n');
  };

  const handleCopyShareList = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      setAutoMsg('No se pudo copiar al portapapeles en este navegador.');
    }
  };

  const exportListCsv = () => {
    const header = [
      'Lista',
      'Producto',
      'Marca',
      'Categoría',
      'Cantidad',
      'PrecioUnitEst',
      'EstimadoTotal',
      'Comprado',
      'FechaCompra',
      'GastadoReal',
      'Responsable',
      'CódigoBarras',
    ];
    const rows = listScopedItems.map((i) => [
      i.listId === 'general'
        ? 'General'
        : customLists.find((l) => l.id === i.listId)?.name || i.listId,
      i.name,
      i.brand || '',
      i.category,
      i.quantity,
      getItemUnitPrice(i),
      i.estimatedPrice || 0,
      i.checked ? 'Sí' : 'No',
      i.purchasedAt || '',
      i.actualPrice ?? '',
      i.assigneeName || '',
      i.barcode || '',
    ]);
    const lines = rows.map((row) =>
      row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([`\ufeff${[header.join(','), ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compras_${selectedListId}_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredCatalogEntries = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return Object.values(catalogMap)
      .filter((p) => (q ? `${p.name} ${p.brand || ''} ${p.barcode}`.toLowerCase().includes(q) : true))
      .sort((a, b) => (b.scanCount || 0) - (a.scanCount || 0))
      .slice(0, 50);
  }, [catalogMap, catalogSearch]);

  const otherListsForMove = useMemo(() => {
    return [
      { id: 'general', name: 'Lista General del Hogar' },
      ...customLists.map((l) => ({ id: l.id, name: l.name })),
    ];
  }, [customLists]);

  const renderProductCard = (item: ShoppingItem, compact = false) => {
    const hasActual = typeof item.actualPrice === 'number';
    const displayAmount = item.checked && hasActual ? item.actualPrice! : item.estimatedPrice;
    const unitDetail =
      item.checked && typeof item.purchasedQty === 'number' && typeof item.unitPrice === 'number'
        ? item.purchaseMode === 'pack'
          ? item.packCalcMode === 'unit_in_pack'
            ? `${item.purchasedQty} ${item.purchasedQty === 1 ? 'pack' : 'packs'} × ${item.packUnits || 1} u. × ${formatMoney(item.unitPrice, currency)}`
            : `${item.purchasedQty} ${item.purchasedQty === 1 ? 'pack' : 'packs'}${item.packUnits && item.packUnits > 1 ? ` (${item.packUnits} u./pack)` : ''} × ${formatMoney(item.unitPrice, currency)}`
          : `${item.purchasedQty} unid. × ${formatMoney(item.unitPrice, currency)}`
        : null;

    const isEditingEstimate = inlinePriceItemId === item.id;
    const itemQtyNum = getItemQtyCount(item);
    const itemUnitNum = getItemUnitPrice(item);
    const itemSubtotal = round2(itemUnitNum * itemQtyNum);
    const isMoving = movingItemId === item.id;
    const isSelected = selectedItemIds.includes(item.id);
    const priceTrend = priceTrendByName.get(item.name.trim().toLowerCase());

    return (
      <div
        key={item.id}
        className={`ui-surface-card ${
          compact ? 'p-3' : 'p-3.5 sm:p-4'
        } flex flex-col justify-between gap-3 transition-colors ${
          item.checked ? 'opacity-80' : ''
        } ${isSelected ? 'ring-2 ring-teal-500/70' : ''}`}
      >
        <div className="flex items-start gap-3 min-w-0">
          {editable && selectionMode && !item.checked ? (
            <button
              type="button"
              onClick={() =>
                setSelectedItemIds((prev) =>
                  prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                )
              }
              className={`min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                isSelected
                  ? 'accent-bg border-transparent text-white'
                  : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/60 text-transparent'
              }`}
              aria-label={isSelected ? `Deseleccionar ${item.name}` : `Seleccionar ${item.name}`}
              title="Seleccionar producto"
            >
              <Check className="w-4 h-4" />
            </button>
          ) : editable ? (
            <button
              type="button"
              onClick={() => {
                if (!item.checked) {
                  if (storeMode && itemUnitNum > 0) {
                    void handleQuickBuyInStore(item);
                  } else {
                    openCheckoutModal(item);
                  }
                } else {
                  void handleUncheckItem(item);
                }
              }}
              className={`${
                storeMode ? 'min-w-[46px] min-h-[46px]' : 'min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px]'
              } rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                item.checked
                  ? 'accent-bg border-transparent text-white'
                  : 'border-slate-300 dark:border-slate-600 hover:border-teal-500 text-transparent hover:text-teal-500'
              }`}
              aria-label={item.checked ? 'Desmarcar comprado' : 'Marcar comprado'}
              title={
                item.checked
                  ? 'Desmarcar compra'
                  : storeMode && itemUnitNum > 0
                  ? 'Compra rápida en tienda'
                  : 'Marcar comprado e ingresar precio'
              }
            >
              <Check className="w-4 h-4" />
            </button>
          ) : null}

          <ProductThumb item={item} size={compact ? 'sm' : 'md'} />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p
                  className={`text-sm font-semibold leading-snug break-words ${
                    item.checked ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {item.name}
                </p>
                {/* Unboxed metadata with typographic separators */}
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${getCategoryAccentDot(item.category)}`} aria-hidden="true" />
                    {item.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.presentation || item.quantity}
                  </span>
                  {item.brand && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.brand}</span>
                    </>
                  )}
                  {!storeMode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.assigneeName || 'Sin asignar'}</span>
                    </>
                  )}
                  {!item.checked && priceTrend && typeof priceTrend.deltaPercent === 'number' && priceTrend.deltaPercent !== 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono font-medium tabular-nums ${
                          priceTrend.deltaPercent > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                        title={`Último precio: ${formatMoney(priceTrend.latestPrice, currency)}`}
                      >
                        {priceTrend.deltaPercent > 0 ? `+${priceTrend.deltaPercent}%` : `${priceTrend.deltaPercent}%`} vs ant.
                      </span>
                    </>
                  )}
                  {item.checked && item.financeTxId && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">En Finanzas</span>
                    </>
                  )}
                  {item.purchasedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Comprado {item.purchasedAt}</span>
                    </>
                  )}
                </div>
                {item.barcode && !compact && (
                  <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums">
                    Cód. {item.barcode}
                  </p>
                )}
                {unitDetail && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {unitDetail}
                  </p>
                )}
              </div>

              {/* Right-side price readout for compact or checked items */}
              {(item.checked || !editable) && displayAmount > 0 && (
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-bold font-mono tabular-nums privacy-amount ${
                      item.checked && hasActual
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatMoney(displayAmount, currency)}
                  </p>
                  {item.checked && hasActual && item.estimatedPrice > 0 && item.estimatedPrice !== item.actualPrice && (
                    <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                      Est: {formatMoney(item.estimatedPrice, currency)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom interactive row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
          {!item.checked && editable ? (
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60"
                aria-label="Control de cantidad"
              >
                <button
                  type="button"
                  onClick={() => void handleAdjustItemQty(item, -1)}
                  disabled={itemQtyNum <= 1}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-35"
                  title="Disminuir cantidad"
                  aria-label="Disminuir cantidad"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {itemQtyNum}
                </span>
                <button
                  type="button"
                  onClick={() => void handleAdjustItemQty(item, 1)}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                  title="Aumentar cantidad"
                  aria-label="Aumentar cantidad"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {isEditingEstimate ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveInlineUnitPrice(item, Number(inlinePriceDraft) || 0);
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    type="number"
                    min="0"
                    step="any"
                    autoFocus
                    value={inlinePriceDraft}
                    onChange={(e) => setInlinePriceDraft(e.target.value)}
                    placeholder={`Unit. (${currency})`}
                    className="w-24 min-h-[34px] rounded-lg border border-teal-500 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                  />
                  <button
                    type="submit"
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg accent-bg text-white"
                    title="Guardar precio unitario"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInlinePriceItemId(null);
                      setInlinePriceDraft('');
                    }}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                    title="Cancelar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : itemUnitNum > 0 ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInlinePriceItemId(item.id);
                      setInlinePriceDraft(String(itemUnitNum));
                    }}
                    className="text-left group"
                    title="Editar precio unitario"
                  >
                    <span className="text-xs font-bold font-mono tabular-nums privacy-amount text-slate-900 dark:text-white group-hover:underline">
                      {formatMoney(itemSubtotal, currency)}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums ml-1.5">
                      ({formatMoney(itemUnitNum, currency)}/u)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveInlineUnitPrice(item, 0)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Quitar precio"
                    aria-label="Quitar precio"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInlinePriceItemId(item.id);
                      setInlinePriceDraft(priceTrend && priceTrend.latestPrice > 0 ? String(priceTrend.latestPrice) : '');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg border border-dashed border-amber-400/80 dark:border-amber-700 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50/70 dark:hover:bg-amber-950/30"
                    title="Cargar precio unitario"
                  >
                    <DollarSign className="w-3 h-3" />
                    <span>Cargar precio</span>
                  </button>
                  {priceTrend && priceTrend.latestPrice > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleSaveInlineUnitPrice(item, priceTrend.latestPrice)}
                      className="px-2 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 tabular-nums"
                      title="Aplicar último precio pagado"
                    >
                      Últ: {formatMoney(priceTrend.latestPrice, currency)}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {item.checked ? 'Compra registrada' : itemUnitNum <= 0 ? 'Precio pendiente' : ''}
            </div>
          )}

          <div className="flex items-center gap-1 ml-auto">
            <AttachmentPreviewButton
              attachmentId={item.receiptAttachmentId}
              label="Ticket"
              title={`Comprobante · ${item.name}`}
              compact
            />

            {editable && !item.checked && (
              <button
                type="button"
                onClick={() => openCheckoutModal(item)}
                className="px-2.5 min-h-[34px] rounded-lg accent-soft-bg accent-text text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                title="Confirmar compra con medio de pago y finanzas"
              >
                Comprar
              </button>
            )}

            {editable && item.checked && (
              <button
                type="button"
                onClick={() => openCheckoutModal(item)}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-emerald-600"
                title="Editar precio o medio de pago"
              >
                <DollarSign className="w-4 h-4" />
              </button>
            )}

            {editable && otherListsForMove.length > 1 && !storeMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMovingItemId(isMoving ? null : item.id)}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  title="Mover a otra lista"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                </button>
                {isMoving && (
                  <div className="absolute right-0 bottom-full mb-1 z-30 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 space-y-0.5">
                    <p className="px-2 py-1 text-[11px] font-semibold text-slate-500">Mover a:</p>
                    {otherListsForMove
                      .filter((l) => l.id !== item.listId)
                      .map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => void handleMoveItemToList(item, l.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                        >
                          {l.name}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {editable && !storeMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItemId(item.id);
                    setItemName(item.name);
                    setItemQty(item.quantity);
                    const unitP = getItemUnitPrice(item);
                    setItemPrice(unitP > 0 ? String(unitP) : '');
                    setItemPriceIsUnit(true);
                    setItemCat(item.category);
                    setItemAssignee(item.assigneeName || 'Cualquiera');
                    setItemAttachmentId(item.receiptAttachmentId);
                    setShowItemAdvanced(true);
                  }}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                  title="Editar producto"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingItemId === item.id) resetItemForm();
                    void deleteFamilyDoc('shoppingItems', item.id);
                  }}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                  title="Eliminar producto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderListsSidebarContent = () => (
    <>
      <div className="ui-surface-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Tus listas</h2>
          {editable && (
            <button
              type="button"
              onClick={() => {
                if (editingListId) resetListForm();
                else setShowNewListForm((v) => !v);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg accent-soft-bg accent-text text-xs font-semibold hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showNewListForm ? 'Cerrar' : 'Nueva lista'}</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          {listSummaries.map((lst) => {
            const active = selectedListId === lst.id;
            return (
              <div
                key={lst.id}
                className={`rounded-xl border p-3 transition-colors ${
                  active
                    ? 'accent-border accent-soft-bg'
                    : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white/60 dark:bg-slate-950/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedListId(lst.id);
                      setEditingBudgetCard(false);
                      setEditingMoneyCard(false);
                      setShowListManagerDrawer(false);
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          active ? 'accent-text' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {lst.name}
                      </span>
                      {lst.pendingEst > 0 && (
                        <span className="text-xs font-mono font-semibold tabular-nums privacy-amount text-slate-700 dark:text-slate-200 shrink-0">
                          {formatMoney(lst.pendingEst, currency)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      <span>{lst.pendingCount} pend.</span>
                      {lst.purchasedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{lst.purchasedCount} comp.</span>
                        </>
                      )}
                      {lst.id !== 'all' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{lst.scope === 'personal' ? 'Personal' : 'Compartida'}</span>
                        </>
                      )}
                      {lst.isFrequent && lst.id !== 'all' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Frecuente</span>
                        </>
                      )}
                    </div>
                    {lst.totalCount > 0 && (
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full accent-bg transition-all"
                          style={{ width: `${lst.pct}%` }}
                        />
                      </div>
                    )}
                  </button>

                  {editable && !lst.virtual && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const target = customLists.find((x) => x.id === lst.id);
                          if (target) void handleDuplicateList(target);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                        title="Duplicar lista para una nueva compra"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = customLists.find((x) => x.id === lst.id);
                          if (!target) return;
                          setEditingListId(target.id);
                          setNewListName(target.name);
                          setNewListScope(target.scope);
                          setNewListFreq(target.isFrequent);
                          setNewListBudget(target.estimatedBudget ? String(target.estimatedBudget) : '');
                          setNewListAvailableMoney(target.availableMoney ? String(target.availableMoney) : '');
                          setShowNewListForm(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                        title="Editar lista"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteListId === lst.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingListId === lst.id) resetListForm();
                            if (selectedListId === lst.id) setSelectedListId('general');
                            void deleteFamilyDoc('shoppingLists', lst.id);
                            setConfirmDeleteListId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteListId(lst.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar lista"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editable && (showNewListForm || editingListId) && (
        <form onSubmit={handleCreateList} className="ui-surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingListId ? 'Editar lista' : 'Crear nueva lista'}
            </h3>
            <button
              type="button"
              onClick={resetListForm}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingListId && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Plantillas rápidas:</p>
              <div className="flex flex-wrap gap-1.5">
                {LIST_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => void handleCreateFromTemplate(tpl)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            type="text"
            required
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="Ej. Mayorista / Ferretería / Fiestas"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              step="any"
              value={newListAvailableMoney}
              onChange={(e) => setNewListAvailableMoney(e.target.value)}
              placeholder="Dinero disp."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={newListBudget}
              onChange={(e) => setNewListBudget(e.target.value)}
              placeholder="Tope estimado"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <select
              value={newListScope}
              onChange={(e) => setNewListScope(e.target.value as 'shared' | 'personal')}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
            >
              <option value="shared">Compartida con la familia</option>
              <option value="personal">Solo para mí</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newListFreq}
                onChange={(e) => setNewListFreq(e.target.checked)}
              />
              Frecuente
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetListForm}
              className="px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
            >
              {editingListId ? 'Guardar cambios' : 'Crear lista'}
            </button>
          </div>
        </form>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Listas de Compras
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Control colaborativo por pasillos, cálculo unitario o por pack, escáner en tienda y enlace directo con Finanzas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editable && (
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <ScanBarcode className="w-4 h-4 shrink-0" />
              <span>Escanear producto</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setStoreMode((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              storeMode
                ? 'accent-border accent-soft-bg accent-text'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Activa una vista simplificada con botones grandes para usar mientras compras en el supermercado"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span>{storeMode ? 'Salir de Modo Súper' : 'Modo Súper'}</span>
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => setShowEssentialsModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              title="Reponer productos frecuentes y canasta básica"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Básicos</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowComparatorModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            title="Comparar precio por kilo/litro y calcular ofertas"
          >
            <Scale className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Comparar</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAnalyticsModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            title="Análisis de gastos, variaciones de precio y reparto por integrante"
          >
            <TrendingUp className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Análisis</span>
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => setShowScanHistoryModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              title="Catálogo guardado y códigos escaneados"
            >
              <History className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Catálogo</span>
              {(scanHistory.length > 0 || barcodeProducts.length > 0) && (
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  ({Object.keys(catalogMap).length || scanHistory.length})
                </span>
              )}
              {offlineQueue.length > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 text-[11px] font-mono tabular-nums"
                  title="Códigos pendientes sin red"
                >
                  <WifiOff className="w-3 h-3" />
                  {offlineQueue.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mode Banner when in Store Mode */}
      {storeMode && (
        <div className="ui-surface-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Modo Súper activo · {activeListName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {summaryTotals.pendingCount} pendientes ({formatMoney(summaryTotals.pendingEstimated, currency)}) ·{' '}
                {summaryTotals.purchasedCount} en carrito ({formatMoney(summaryTotals.totalSpent, currency)})
                {summaryTotals.hasAvailableMoney
                  ? ` · Saldo: ${formatMoney(summaryTotals.remainingMoney, currency)}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowComparatorModal(true)}
              className="px-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Scale className="w-3.5 h-3.5" />
              Comparar oferta
            </button>
            <button
              type="button"
              onClick={() => setViewMode('aisles')}
              className="px-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Ver por pasillos
            </button>
            {editable && summaryTotals.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const pendingIds = listScopedItems.filter((i) => !i.checked).map((i) => i.id);
                  setSelectedItemIds(pendingIds);
                  setShowBatchCheckoutModal(true);
                }}
                className="px-3.5 min-h-[36px] rounded-lg accent-bg text-white text-xs font-semibold hover:opacity-95"
              >
                Cerrar changuito
              </button>
            )}
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {autoMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl accent-soft-bg border accent-border px-4 py-2.5 text-xs accent-text font-medium">
          <span>{autoMsg}</span>
          <button
            type="button"
            onClick={() => setAutoMsg(null)}
            className="p-1 hover:opacity-75 shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Card Live KPI Strip (single-elevation clean cards, tabular-nums) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. Dinero disponible */}
        <div className="ui-surface-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dinero disponible
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {editable && !editingMoneyCard ? (
                <>
                  {summaryTotals.hasAvailableMoney && selectedListId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => void saveListAvailableMoney(null)}
                      disabled={savingMoneyCard}
                      className="px-1.5 py-0.5 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Limpiar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const baseVal =
                        selectedListId === 'all'
                          ? generalListMeta?.availableMoney ?? 0
                          : summaryTotals.availableMoney;
                      setMoneyCardDraft(baseVal > 0 ? String(baseVal) : '');
                      setEditingMoneyCard(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold accent-text hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Editar dinero disponible"
                  >
                    {summaryTotals.hasAvailableMoney ? (
                      <Pencil className="w-3 h-3" />
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Cargar</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <Wallet className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>

          {editingMoneyCard ? (
            <form onSubmit={handleMoneyCardSubmit} className="mt-2 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  autoFocus
                  value={moneyCardDraft}
                  onChange={(e) => setMoneyCardDraft(e.target.value)}
                  placeholder="Ej. 150000"
                  className="w-full min-w-0 min-h-[36px] rounded-xl border border-teal-500 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  disabled={savingMoneyCard}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl accent-bg text-white shrink-0"
                  title="Guardar"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMoneyCard(false);
                    setMoneyCardDraft('');
                  }}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 shrink-0"
                  title="Cancelar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500">Se resta en vivo al confirmar compras.</p>
            </form>
          ) : (
            <div className="mt-2">
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums privacy-amount text-slate-900 dark:text-white">
                {formatMoney(summaryTotals.availableMoney, currency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summaryTotals.hasAvailableMoney
                  ? `${summaryTotals.moneyUsedPercent}% utilizado de tu billetera`
                  : 'Opcional para calcular vuelto'}
              </p>
            </div>
          )}
        </div>

        {/* 2. Presupuesto estimado */}
        <div className="ui-surface-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Presupuesto estimado
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {editable && !editingBudgetCard ? (
                <>
                  {summaryTotals.hasManualBudget && selectedListId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => void saveListEstimatedBudget(null)}
                      disabled={savingBudgetCard}
                      className="px-1.5 py-0.5 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      title="Volver a suma automática de productos"
                    >
                      Auto
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const baseVal =
                        selectedListId === 'all'
                          ? generalListMeta?.estimatedBudget ?? 0
                          : summaryTotals.manualBudget;
                      setBudgetCardDraft(baseVal > 0 ? String(baseVal) : '');
                      setEditingBudgetCard(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold accent-text hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Definir tope estimado"
                  >
                    {summaryTotals.hasManualBudget ? (
                      <Pencil className="w-3 h-3" />
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Tope</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <ShoppingBag className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>

          {editingBudgetCard ? (
            <form onSubmit={handleBudgetCardSubmit} className="mt-2 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  autoFocus
                  value={budgetCardDraft}
                  onChange={(e) => setBudgetCardDraft(e.target.value)}
                  placeholder="Ej. 120000"
                  className="w-full min-w-0 min-h-[36px] rounded-xl border border-teal-500 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  disabled={savingBudgetCard}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl accent-bg text-white shrink-0"
                  title="Guardar"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBudgetCard(false);
                    setBudgetCardDraft('');
                  }}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 shrink-0"
                  title="Cancelar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500">Deja en 0 para cálculo automático.</p>
            </form>
          ) : (
            <div className="mt-2">
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums privacy-amount ${
                  summaryTotals.effectiveEstimated > 0 && summaryTotals.remainingBudget < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatMoney(summaryTotals.effectiveEstimated, currency)}
              </p>
              {summaryTotals.effectiveEstimated > 0 && (
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full transition-all ${
                      summaryTotals.usedPercent > 100
                        ? 'bg-rose-500'
                        : summaryTotals.usedPercent >= 85
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, summaryTotals.usedPercent))}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summaryTotals.effectiveEstimated > 0 ? (
                  summaryTotals.remainingBudget < 0 ? (
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Excedido {formatMoney(Math.abs(summaryTotals.remainingBudget), currency)}
                    </span>
                  ) : (
                    <span>
                      Margen {formatMoney(summaryTotals.remainingBudget, currency)} · {summaryTotals.usedPercent}%
                    </span>
                  )
                ) : (
                  <span>Pendiente: {formatMoney(summaryTotals.pendingEstimated, currency)}</span>
                )}
              </p>
            </div>
          )}
        </div>

        {/* 3. Gastado real */}
        <div className="ui-surface-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Gastado real
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2">
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums privacy-amount text-emerald-700 dark:text-emerald-400">
              {formatMoney(summaryTotals.totalSpent, currency)}
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${summaryTotals.completionPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {summaryTotals.purchasedCount} de {summaryTotals.totalCount} comprados
              {summaryTotals.todaySpent > 0 ? ` · Hoy ${formatMoney(summaryTotals.todaySpent, currency)}` : ''}
            </p>
          </div>
        </div>

        {/* 4. Saldo / Proyectado */}
        <div className="ui-surface-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {summaryTotals.hasAvailableMoney ? 'Saldo restante' : 'Total proyectado'}
            </span>
            <ShoppingCart className="w-4 h-4 accent-text shrink-0" />
          </div>
          {summaryTotals.hasAvailableMoney ? (
            <div className="mt-2">
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums privacy-amount ${
                  summaryTotals.remainingMoney < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatMoney(summaryTotals.remainingMoney, currency)}
              </p>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                <div
                  className={`h-full rounded-full transition-all ${
                    summaryTotals.remainingMoney < 0
                      ? 'bg-rose-500'
                      : summaryTotals.moneyUsedPercent >= 85
                      ? 'bg-amber-500'
                      : 'accent-bg'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, 100 - summaryTotals.moneyUsedPercent))}%`,
                  }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summaryTotals.pendingEstimated > 0
                  ? `Tras pendientes: ${formatMoney(summaryTotals.remainingAfterPending, currency)}`
                  : summaryTotals.remainingMoney < 0
                  ? 'Superaste el dinero disponible'
                  : 'Cobertura completa'}
              </p>
            </div>
          ) : (
            <div className="mt-2">
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums privacy-amount ${
                  summaryTotals.hasManualBudget && summaryTotals.projectedMargin < 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatMoney(summaryTotals.projectedTotal, currency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summaryTotals.pendingCount > 0
                  ? `Faltan ${summaryTotals.pendingCount} (${formatMoney(summaryTotals.pendingEstimated, currency)})`
                  : 'Lista al día sin pendientes'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile List Bar + Drawer Trigger */}
      <div className="lg:hidden flex items-center gap-2">
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {listSummaries.map((lst) => (
            <button
              key={lst.id}
              type="button"
              onClick={() => {
                setSelectedListId(lst.id);
                setEditingBudgetCard(false);
                setEditingMoneyCard(false);
              }}
              className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                selectedListId === lst.id
                  ? 'accent-bg text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span>{lst.id === 'general' ? 'General' : lst.id === 'all' ? 'Todas' : lst.name}</span>
              <span className="opacity-75 font-mono tabular-nums">({lst.pendingCount})</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowListManagerDrawer(true)}
          className="min-w-[40px] min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
          title="Gestionar o crear listas"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Listas</span>
        </button>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Lists Sidebar (hidden in Modo Súper for clean full-width cart experience) */}
        {!storeMode && (
          <div className="hidden lg:block lg:col-span-4 space-y-4">
            {renderListsSidebarContent()}
          </div>
        )}

        {/* Active List Workspace */}
        <div className={`${storeMode ? 'lg:col-span-12' : 'lg:col-span-8'} space-y-4`}>
          {/* Quick-Add Product Form (compact by default, expandable advanced options) */}
          {editable && !storeMode && (
            <form onSubmit={handleAddItem} className="ui-surface-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {editingItemId ? 'Editar producto' : `Agregar a ${activeListName}`}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowBulkPasteModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <ClipboardList className="w-3 h-3" />
                    Pegar varios
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEssentialsModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3 h-3" />
                    Básicos
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalSource('inventory')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Desde inventario
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalSource('meals')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Utensils className="w-3 h-3" />
                    Desde menú
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-5 relative">
                  <input
                    type="text"
                    required
                    value={itemName}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItemName(val);
                      setShowSuggestions(true);
                      if (!editingItemId && !itemCatManuallyPicked) {
                        setItemCat(inferShoppingCategory(val, itemCat));
                      }
                    }}
                    placeholder="Nombre del producto (ej. Leche 1L)"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                  {showSuggestions && quickSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 space-y-0.5 max-h-60 overflow-y-auto">
                      <p className="px-2 py-1 text-[11px] font-medium text-slate-400">
                        Sugerencias rápidas (un toque para agregar):
                      </p>
                      {quickSuggestions.map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            void handleSelectSuggestion(s);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{s.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[s.brand, s.category, s.sourceLabel].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          {s.unitPrice > 0 && (
                            <span className="font-mono text-xs font-semibold accent-text tabular-nums shrink-0">
                              {formatMoney(s.unitPrice, currency)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  placeholder="Cant. (ej. 2 u)"
                  className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />

                <div className="sm:col-span-2 relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    placeholder={itemPriceIsUnit ? 'Precio unit.' : 'Precio total'}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
                  />
                </div>

                <select
                  value={itemCat}
                  onChange={(e) => {
                    setItemCat(e.target.value);
                    setItemCatManuallyPicked(true);
                  }}
                  className="sm:col-span-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  {SHOPPING_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => setShowItemAdvanced((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showItemAdvanced ? 'Menos opciones' : 'Responsable y ticket'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemPriceIsUnit((v) => !v)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline decoration-dotted"
                  >
                    Precio: {itemPriceIsUnit ? 'por unidad' : 'subtotal total'}
                  </button>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={resetItemForm}
                      className="px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{editingItemId ? 'Guardar' : 'Agregar producto'}</span>
                  </button>
                </div>
              </div>

              {showItemAdvanced && (
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <span>Responsable:</span>
                    <select
                      value={itemAssignee}
                      onChange={(e) => setItemAssignee(e.target.value)}
                      className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="Cualquiera">Cualquier integrante</option>
                      {members.map((m) => (
                        <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                      ))}
                    </select>
                  </div>
                  <AttachmentField
                    attachmentId={itemAttachmentId}
                    onChange={setItemAttachmentId}
                    label="Adjuntar foto o ticket"
                    compact
                  />
                </div>
              )}
            </form>
          )}

          {/* Main Product Collection Card */}
          <div className="ui-surface-card p-4 sm:p-5 space-y-4">
            {/* Collection Top Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Segmented Pendientes / Comprados */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory(false);
                    setClearingHistoryConfirm(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    !showHistory
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Pendientes ({summaryTotals.pendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory(true);
                    setSelectionMode(false);
                    setSelectedItemIds([]);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    showHistory
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Comprados ({summaryTotals.purchasedCount})
                </button>
              </div>

              {/* View mode + Multi-select + Share + Export */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'cards'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Vista tarjetas"
                    aria-label="Vista tarjetas"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('aisles')}
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'aisles'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Agrupado por pasillos / categorías"
                    aria-label="Agrupado por pasillos"
                  >
                    <Tag className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compact')}
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'compact'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Lista compacta"
                    aria-label="Lista compacta"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                {editable && !showHistory && summaryTotals.pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectionMode) {
                        setSelectionMode(false);
                        setSelectedItemIds([]);
                        setBulkDeleteConfirm(false);
                      } else {
                        setSelectionMode(true);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
                      selectionMode
                        ? 'accent-border accent-soft-bg accent-text font-semibold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Seleccionar varios productos para cerrar changuito o editar en lote"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>{selectionMode ? 'Salir' : 'Seleccionar'}</span>
                  </button>
                )}

                {editable && activeListMeta?.isFrequent && !showHistory && summaryTotals.purchasedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleReopenPurchasedList()}
                    className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    title="Reabrir productos ya comprados para una nueva vuelta en esta lista frecuente"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Nueva vuelta</span>
                  </button>
                )}

                {summaryTotals.pendingCount > 0 && !showHistory && (
                  <button
                    type="button"
                    onClick={() => void handleCopyShareList()}
                    className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    title="Copiar lista formateada para enviar por WhatsApp"
                  >
                    {copiedNotice ? (
                      <>
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-400">Copiada</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Copiar lista</span>
                      </>
                    )}
                  </button>
                )}

                {listScopedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={exportListCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    title="Exportar lista a CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">CSV</span>
                  </button>
                )}
              </div>
            </div>

            {/* Multi-select Batch Operations Bar */}
            {editable && selectionMode && !showHistory && (
              <div className="rounded-xl border accent-border accent-soft-bg p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold accent-text tabular-nums">
                    {selectedItemIds.length} seleccionado(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItemIds(visibleItems.map((i) => i.id))}
                    className="underline decoration-dotted text-slate-700 dark:text-slate-200 hover:opacity-80"
                  >
                    Todos ({visibleItems.length})
                  </button>
                  {selectedItemIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedItemIds([])}
                      className="underline decoration-dotted text-slate-500 hover:opacity-80"
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                {selectedItemIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowBatchCheckoutModal(true)}
                      className="px-3 min-h-[34px] rounded-lg accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Cerrar changuito</span>
                    </button>

                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) void handleBatchUpdateCategory(e.target.value);
                      }}
                      className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                      aria-label="Cambiar categoría en lote"
                    >
                      <option value="">Pasillo...</option>
                      {SHOPPING_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>

                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) void handleBatchUpdateAssignee(e.target.value);
                      }}
                      className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                      aria-label="Asignar responsable en lote"
                    >
                      <option value="">Responsable...</option>
                      <option value="Cualquiera">Cualquiera</option>
                      {members.map((m) => (
                        <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                      ))}
                    </select>

                    {otherListsForMove.length > 1 && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) void handleBatchMove(e.target.value);
                        }}
                        className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        aria-label="Mover seleccionados a lista"
                      >
                        <option value="">Mover a...</option>
                        {otherListsForMove.map((l) => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                      </select>
                    )}

                    {bulkDeleteConfirm ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleBatchDelete()}
                          className="px-2.5 min-h-[34px] rounded-lg bg-rose-600 text-white text-xs font-semibold"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkDeleteConfirm(false)}
                          className="px-2 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setBulkDeleteConfirm(true)}
                        className="p-2 min-h-[34px] rounded-lg border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Eliminar seleccionados"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Purchased History Batch Toolbar */}
            {editable && showHistory && summaryTotals.purchasedCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Total comprado en esta vista:{' '}
                  <strong className="text-slate-900 dark:text-white font-mono">
                    {formatMoney(summaryTotals.totalSpent, currency)}
                  </strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {canSyncInventory && (
                    <button
                      type="button"
                      disabled={syncingInv}
                      onClick={() => void handleSyncPurchasedToInventory()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>{syncingInv ? 'Sincronizando...' : 'Pasar al Inventario'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleReopenPurchasedList()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reabrir todos</span>
                  </button>
                  {clearingHistoryConfirm ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleClearPurchasedHistory()}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        Confirmar borrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setClearingHistoryConfirm(false)}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setClearingHistoryConfirm(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Limpiar historial</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Search, Category, Assignee & Sort Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="relative sm:col-span-5">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Buscar producto, marca o código..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={itemCatFilter}
                onChange={(e) => setItemCatFilter(e.target.value)}
                className="sm:col-span-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                aria-label="Filtrar por categoría"
              >
                <option value="all">Todas las categorías</option>
                {SHOPPING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={itemAssigneeFilter}
                onChange={(e) => setItemAssigneeFilter(e.target.value)}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                aria-label="Filtrar por responsable"
              >
                <option value="all">Todos</option>
                {distinctAssignees.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                aria-label="Ordenar productos"
              >
                <option value="natural">Orden original</option>
                <option value="category">Por pasillo</option>
                <option value="price_desc">Mayor precio</option>
                <option value="price_asc">Menor precio</option>
                <option value="name">Alfabético</option>
              </select>
            </div>

            {/* Category Breakdown Bar */}
            {categoryBreakdown.length > 0 && categoryBreakdown.some((c) => c.amount > 0) && (
              <div className="pt-1 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  {categoryBreakdown
                    .filter((c) => c.pct > 0)
                    .map((c) => (
                      <div
                        key={c.category}
                        className={`h-full ${getCategoryAccentDot(c.category)}`}
                        style={{ width: `${c.pct}%` }}
                        title={`${c.category}: ${formatMoney(c.amount, currency)} (${c.pct}%)`}
                      />
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {categoryBreakdown.map((c) => (
                    <span key={c.category} className="inline-flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${getCategoryAccentDot(c.category)}`} aria-hidden="true" />
                      <span>{c.category}</span>
                      {c.amount > 0 && (
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {c.pct}%
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State vs Populated Product Views */}
            {visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
                  <ListChecks className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {showHistory
                      ? 'Todavía no hay compras registradas'
                      : itemSearch || itemCatFilter !== 'all' || itemAssigneeFilter !== 'all'
                      ? 'No hay productos que coincidan con el filtro'
                      : 'Esta lista no tiene productos pendientes'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {showHistory
                      ? 'Cuando marques productos como comprados aparecerán aquí con el gasto real y el enlace a Finanzas.'
                      : 'Agrega productos arriba, importa faltantes desde el inventario o menú semanal, o escanea el código de barras.'}
                  </p>
                </div>
                {editable && !showHistory && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ScanBarcode className="w-3.5 h-3.5" />
                      Escanear producto
                    </button>
                      <button
                        type="button"
                        onClick={() => setImportModalSource('inventory')}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Traer del inventario
                      </button>
                  </div>
                )}
              </div>
            ) : viewMode === 'aisles' ? (
              <div className="space-y-5">
                {groupedByCategory.map(([cat, items]) => {
                  const catSubtotal = round2(
                    items.reduce(
                      (s, i) => s + (i.checked ? i.actualPrice ?? i.estimatedPrice ?? 0 : i.estimatedPrice || 0),
                      0
                    )
                  );
                  return (
                    <section key={cat} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${getCategoryAccentDot(cat)}`} aria-hidden="true" />
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{cat}</h3>
                          <span className="text-xs text-slate-500 tabular-nums">· {items.length}</span>
                        </div>
                        {catSubtotal > 0 && (
                          <span className="text-xs font-mono font-semibold tabular-nums privacy-amount text-slate-700 dark:text-slate-300">
                            {formatMoney(catSubtotal, currency)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {items.map((item) => renderProductCard(item, false))}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : viewMode === 'compact' ? (
              <div className="space-y-2">
                {visibleItems.map((item) => renderProductCard(item, true))}
              </div>
            ) : (
              <div className={`grid grid-cols-1 ${storeMode ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
                {visibleItems.map((item) => renderProductCard(item, false))}
              </div>
            )}

            {/* Clean Typographic Totals Summary Footer */}
            {!showHistory && summaryTotals.pendingCount > 0 && (
              <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    <strong className="text-slate-900 dark:text-white font-mono">
                      {summaryTotals.totalPendingUnits}
                    </strong>{' '}
                    unidades ({summaryTotals.pendingCount} ítems)
                  </span>
                  {summaryTotals.pendingPriceCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        {summaryTotals.pendingPriceCount} sin precio cargado
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-slate-500 dark:text-slate-400">Estimado pendiente:</span>
                  <span className="text-sm font-bold font-mono tabular-nums privacy-amount text-slate-900 dark:text-white">
                    {formatMoney(summaryTotals.pendingEstimated, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Lists Management Drawer */}
      {showListManagerDrawer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 lg:hidden">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Gestionar listas</h2>
              <button
                type="button"
                onClick={() => setShowListManagerDrawer(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderListsSidebarContent()}
          </div>
        </div>
      )}

      {/* Purchase Confirmation Modal */}
      {checkoutItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
          <form
            onSubmit={handleConfirmPurchase}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {checkoutItem.checked ? 'Editar detalle de compra' : 'Registrar compra'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {checkoutItem.name} · Lista ({checkoutItem.quantity})
                  {checkoutItem.estimatedPrice > 0 ? ` · Estimado: ${formatMoney(checkoutItem.estimatedPrice, currency)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutItem(null)}
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Unit vs Pack Selector */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setPurchaseMode('unit')}
                className={`py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  purchaseMode === 'unit'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Por unidad
              </button>
              <button
                type="button"
                onClick={() => {
                  setPurchaseMode('pack');
                  if (!purchasePackUnits || Number(purchasePackUnits) < 1) {
                    setPurchasePackUnits('1');
                  }
                }}
                className={`py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  purchaseMode === 'pack'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                Por pack
              </button>
            </div>

            {purchaseMode === 'pack' && (
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Modo de cálculo por pack:</span>
                  <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPackCalcMode('unit_in_pack')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        packCalcMode === 'unit_in_pack'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Precio × unidad
                    </button>
                    <button
                      type="button"
                      onClick={() => setPackCalcMode('pack_price')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        packCalcMode === 'pack_price'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Precio del pack
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  {packCalcMode === 'unit_in_pack'
                    ? 'Multiplica automáticamente: Precio × Unidades por pack × Cantidad de packs.'
                    : 'Multiplica automáticamente: Precio del pack × Cantidad de packs.'}
                </p>
              </div>
            )}

            <div className={`grid gap-3 ${purchaseMode === 'pack' ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {purchaseMode === 'pack' ? 'Packs' : 'Cantidad'}
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="any"
                  value={purchaseQty}
                  onChange={(e) => setPurchaseQty(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              {purchaseMode === 'pack' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Unid. / pack
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={purchasePackUnits}
                    onChange={(e) => setPurchasePackUnits(e.target.value)}
                    placeholder="Ej. 6"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {purchaseMode === 'pack'
                    ? packCalcMode === 'unit_in_pack'
                      ? 'Precio x unid.'
                      : 'Precio x pack'
                    : 'Precio x unidad'}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  autoFocus
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Total de esta compra
                </p>
                {purchaseMode === 'pack' && (
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">
                    {packCalcMode === 'unit_in_pack'
                      ? `${Number(purchaseQty) || 0} packs × ${Math.max(1, Number(purchasePackUnits) || 1)} u. × ${formatMoney(Number(purchasePrice) || 0, currency)}`
                      : Number(purchasePackUnits) > 1 && Number(purchasePrice) > 0
                      ? `Equivale a ${formatMoney(Number(purchasePrice) / Number(purchasePackUnits), currency)} / unidad`
                      : `${Number(purchaseQty) || 0} packs × ${formatMoney(Number(purchasePrice) || 0, currency)}`}
                  </p>
                )}
              </div>
              <span className="text-lg font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                {formatMoney(computedPurchaseTotal, currency)}
              </span>
            </div>

            <AttachmentField
              attachmentId={purchaseAttachmentId}
              onChange={setPurchaseAttachmentId}
              label="Adjuntar ticket / factura / PDF"
              compact
            />

            {canSyncInventory && !checkoutItem.checked && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={singleSyncInventory}
                  onChange={(e) => setSingleSyncInventory(e.target.checked)}
                />
                Sumar también al Inventario del hogar
              </label>
            )}

            {canSyncFinances && (
              <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToFinances}
                    onChange={(e) => setSyncToFinances(e.target.checked)}
                  />
                  Sumar automáticamente como gasto en Finanzas
                </label>

                {syncToFinances && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Medio de pago</label>
                        <select
                          value={purchasePayment}
                          onChange={(e) => setPurchasePayment(e.target.value)}
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                        >
                          <option value="Débito">Débito</option>
                          <option value="Efectivo">Efectivo</option>
                          <option value="Crédito">Crédito</option>
                          <option value="Transferencia">Transferencia</option>
                          <option value="Billetera virtual">Billetera virtual</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Cuenta</label>
                        <select
                          value={purchaseAccount}
                          onChange={(e) => setPurchaseAccount(e.target.value)}
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                        >
                          {accountOptions.map((acc) => (
                            <option key={acc} value={acc}>{acc}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {purchasePayment === 'Efectivo' && (
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                        <Calculator className="w-3.5 h-3.5 accent-text shrink-0" />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={singlePaidCash}
                          onChange={(e) => setSinglePaidCash(e.target.value)}
                          placeholder="Pagás con (vuelto)..."
                          className="flex-1 min-w-0 bg-transparent text-xs font-mono tabular-nums outline-none"
                        />
                        {Number(singlePaidCash) > 0 && (
                          <span
                            className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                              Number(singlePaidCash) - computedPurchaseTotal >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {Number(singlePaidCash) - computedPurchaseTotal >= 0
                              ? `Vuelto: ${formatMoney(round2(Number(singlePaidCash) - computedPurchaseTotal), currency)}`
                              : `Falta: ${formatMoney(round2(computedPurchaseTotal - Number(singlePaidCash)), currency)}`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckoutItem(null)}
                className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPurchase}
                className="px-4 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-60"
              >
                {savingPurchase ? 'Guardando...' : checkoutItem.checked ? 'Actualizar' : 'Confirmar compra'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Real-time Continuous Barcode & QR Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        familyId={familyId}
        targetListId={selectedListId === 'all' ? 'general' : selectedListId}
        targetListLabel={activeListName}
        currency={currency}
        catalogMap={catalogMap}
        pendingItemsInList={shoppingItems.filter((i) => !i.checked)}
        canSyncFinances={canSyncFinances}
        accountOptions={accountOptions}
        onClose={() => setScannerOpen(false)}
        onBarcodeProductReady={handleAddOrIncrementScannedProduct}
        onSaveCustomBarcodeProduct={handleSaveCustomBarcodeProduct}
        onOfflineQueueChanged={refreshLocalScannerMeta}
        onScanHistoryChanged={refreshLocalScannerMeta}
      />

      {/* Scan History & Saved Barcode Catalog Modal */}
      {showScanHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ScanBarcode className="w-4 h-4 accent-text" />
                  Catálogo familiar y escaneos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reagrega con un toque productos escaneados previamente con su último precio conocido.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScanHistoryModal(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Cerrar historial"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Buscar en catálogo por nombre, marca o código..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {offlineQueue.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5" />
                    Pendientes sin conexión ({offlineQueue.length})
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                    {offlineQueue.map((q) => q.barcode).join(', ')}
                  </p>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-2">
                  Productos guardados ({filteredCatalogEntries.length})
                </h3>
                {filteredCatalogEntries.length === 0 ? (
                  <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    No hay productos coincidentes en el catálogo de códigos.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {filteredCatalogEntries.map((prod) => {
                      const isEditingCat = editingCatalogBarcode === prod.barcode;
                      const cloudEntry = barcodeProducts.find((b) => b.barcode === prod.barcode);
                      const docId = cloudEntry?.id || sanitizeBarcodeDocId(prod.barcode);

                      if (isEditingCat) {
                        return (
                          <form
                            key={prod.barcode}
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const cleanName = editCatName.trim().slice(0, 120);
                              if (!cleanName) return;
                              const cleanBrand = editCatBrand.trim().slice(0, 80);
                              const cleanPres = editCatPresentation.trim().slice(0, 80);
                              const numPrice = Number(editCatPrice);
                              const hasValidPrice =
                                editCatPrice.trim() !== '' && Number.isFinite(numPrice) && numPrice >= 0;
                              setSavingCatEdit(true);
                              try {
                                if (cloudEntry) {
                                  await updateFamilyDoc('barcodeProducts', docId, {
                                    name: cleanName,
                                    category: editCatCategory.slice(0, 60),
                                    brand: cleanBrand ? cleanBrand : deleteField(),
                                    presentation: cleanPres ? cleanPres : deleteField(),
                                    lastPrice: hasValidPrice ? round2(numPrice) : deleteField(),
                                  });
                                } else if (editable) {
                                  await upsertFamilyDoc(
                                    'barcodeProducts',
                                    docId,
                                    { barcode: prod.barcode.slice(0, 64) },
                                    {
                                      name: cleanName,
                                      category: editCatCategory.slice(0, 60),
                                      source: prod.source || 'custom',
                                      scanCount: Math.max(1, prod.scanCount || 1),
                                      ...(cleanBrand ? { brand: cleanBrand } : {}),
                                      ...(cleanPres ? { presentation: cleanPres } : {}),
                                      ...(hasValidPrice ? { lastPrice: round2(numPrice) } : {}),
                                    }
                                  );
                                }
                                saveBarcodeCacheEntry(familyId, {
                                  ...prod,
                                  name: cleanName,
                                  brand: cleanBrand || undefined,
                                  presentation: cleanPres || undefined,
                                  category: editCatCategory,
                                  lastPrice: hasValidPrice ? round2(numPrice) : undefined,
                                });
                                setCatalogRefreshNonce((n) => n + 1);
                                setEditingCatalogBarcode(null);
                              } finally {
                                setSavingCatEdit(false);
                              }
                            }}
                            className="p-3 bg-slate-50 dark:bg-slate-950/60 space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                required
                                maxLength={120}
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                                placeholder="Nombre del producto"
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                              />
                              <select
                                value={editCatCategory}
                                onChange={(e) => setEditCatCategory(e.target.value)}
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                              >
                                {SHOPPING_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                maxLength={80}
                                value={editCatBrand}
                                onChange={(e) => setEditCatBrand(e.target.value)}
                                placeholder="Marca"
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                maxLength={80}
                                value={editCatPresentation}
                                onChange={(e) => setEditCatPresentation(e.target.value)}
                                placeholder="Formato / kg / L"
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                              />
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={editCatPrice}
                                onChange={(e) => setEditCatPrice(e.target.value)}
                                placeholder="Último precio"
                                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs tabular-nums"
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingCatalogBarcode(null)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={savingCatEdit}
                                className="px-3 py-1 rounded-lg accent-bg text-white text-[11px] font-bold disabled:opacity-50"
                              >
                                {savingCatEdit ? 'Guardando...' : 'Guardar'}
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div key={prod.barcode} className="p-2.5 flex items-center justify-between gap-2.5 bg-white dark:bg-slate-900">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-lg object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                                <Barcode className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{prod.name}</p>
                              <p className="text-[11px] text-slate-500 truncate tabular-nums">
                                {[
                                  prod.brand,
                                  prod.presentation,
                                  prod.lastPrice ? formatMoney(prod.lastPrice, currency) : null,
                                  prod.barcode,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {editable && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatalogBarcode(prod.barcode);
                                    setEditCatName(prod.name);
                                    setEditCatBrand(prod.brand || '');
                                    setEditCatPresentation(prod.presentation || '');
                                    setEditCatPrice(typeof prod.lastPrice === 'number' ? String(prod.lastPrice) : '');
                                    setEditCatCategory(prod.category || SHOPPING_CATEGORIES[0]);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                                  title="Editar producto del catálogo"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteCatalogBarcode === prod.barcode ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      removeBarcodeCacheEntry(familyId, prod.barcode);
                                      if (cloudEntry) {
                                        await deleteFamilyDoc('barcodeProducts', docId);
                                      }
                                      setCatalogRefreshNonce((n) => n + 1);
                                      setConfirmDeleteCatalogBarcode(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                  >
                                    Confirmar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCatalogBarcode(prod.barcode)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                                    title="Eliminar del catálogo"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await handleAddOrIncrementScannedProduct(prod, {
                                  format: 'Catálogo',
                                  isAutoIncrement: true,
                                  purchaseMode: 'unit',
                                  packCalcMode: 'unit_in_pack',
                                  qty: 1,
                                  packUnits: 1,
                                  unitPrice: typeof prod.lastPrice === 'number' && prod.lastPrice > 0 ? prod.lastPrice : 0,
                                  confirmPurchase: false,
                                  syncToFinances: false,
                                  paymentMethod: 'Débito',
                                  accountName: accountOptions[0] || 'Cuenta familiar',
                                });
                                setAutoMsg(
                                  res.action === 'incremented'
                                    ? `${res.itemName} — Cantidad: ${res.qtyCount}`
                                    : `Se agregó "${res.itemName}" a la lista.`
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg accent-bg text-white text-[11px] font-semibold shrink-0"
                            >
                              + Lista
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Escaneos recientes ({scanHistory.length})
                  </h3>
                  {scanHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearScanHistory(familyId);
                        refreshLocalScannerMeta();
                      }}
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      Limpiar historial
                    </button>
                  )}
                </div>
                {scanHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 text-center">Sin escaneos recientes todavía.</p>
                ) : (
                  <div className="space-y-1.5">
                    {scanHistory.slice(0, 25).map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">{entry.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {entry.format} · {entry.barcode}
                          </p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {new Date(entry.timestamp).toLocaleTimeString('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Bulk Paste Modal */}
      <BulkPasteModal
        isOpen={showBulkPasteModal}
        targetListLabel={activeListName}
        currency={currency}
        onClose={() => setShowBulkPasteModal(false)}
        onConfirmImport={handleBulkPasteConfirm}
      />

      {/* Essentials & Family Favorites Modal */}
      <EssentialsCatalogModal
        isOpen={showEssentialsModal}
        targetListLabel={activeListName}
        currency={currency}
        shoppingItems={shoppingItems}
        pendingNamesInTargetList={pendingNamesInTargetList}
        onClose={() => setShowEssentialsModal(false)}
        onAddItems={handleEssentialsAdd}
      />

      {/* Price-per-Unit & Promo Comparator Modal */}
      <PriceComparatorModal
        isOpen={showComparatorModal}
        currency={currency}
        onClose={() => setShowComparatorModal(false)}
      />

      {/* Batch Cart Checkout Modal ("Cierre de changuito") */}
      <BatchCheckoutModal
        isOpen={showBatchCheckoutModal}
        items={selectedItemsList}
        listName={activeListName}
        currency={currency}
        canSyncFinances={canSyncFinances}
        canSyncInventory={canSyncInventory}
        accountOptions={accountOptions}
        onClose={() => setShowBatchCheckoutModal(false)}
        onConfirmBatch={handleBatchCheckoutConfirm}
      />

      {/* Selective Import Preview Modal (Inventory or Weekly Meals) */}
      <ImportPreviewModal
        isOpen={importModalSource !== null}
        source={importModalSource || 'inventory'}
        targetListLabel={activeListName}
        candidates={importCandidates}
        onClose={() => setImportModalSource(null)}
        onConfirmImport={handleImportCandidatesConfirm}
      />

      {/* Analytics & Price History Modal */}
      <ShoppingAnalyticsModal
        isOpen={showAnalyticsModal}
        currency={currency}
        listScopedItems={listScopedItems}
        allShoppingItems={shoppingItems}
        activeListName={activeListName}
        onClose={() => setShowAnalyticsModal(false)}
      />
    </div>
  );
};
