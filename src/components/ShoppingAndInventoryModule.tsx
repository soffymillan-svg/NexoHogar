import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  Check,
  DollarSign,
  Download,
  History,
  Layers,
  MapPin,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Utensils,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  formatMoney,
  INVENTORY_CATEGORIES,
  nowTimeHHMM,
  SHOPPING_CATEGORIES,
  todayISO,
  type InventoryItem,
  type ShoppingItem,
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
  removeOfflineBarcode,
  sanitizeBarcodeDocId,
  saveBarcodeCacheEntry,
  type OfflinePendingScan,
  type ScanHistoryEntry,
  type ScannedProductInfo,
} from '../services/barcodeProductService';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getItemQtyCount(item: ShoppingItem): number {
  if (typeof item.qtyCount === 'number' && Number.isFinite(item.qtyCount) && item.qtyCount > 0) {
    return round2(item.qtyCount);
  }
  const match = (item.quantity || '').trim().match(/^(\d+(?:[.,]\d+)?)/);
  const parsed = match ? Number(match[1].replace(',', '.')) : 1;
  return Number.isFinite(parsed) && parsed > 0 ? round2(parsed) : 1;
}

function getItemUnitPrice(item: ShoppingItem): number {
  if (typeof item.unitEstimatedPrice === 'number' && Number.isFinite(item.unitEstimatedPrice) && item.unitEstimatedPrice >= 0) {
    return round2(item.unitEstimatedPrice);
  }
  if (typeof item.estimatedPrice === 'number' && item.estimatedPrice > 0) {
    const qty = getItemQtyCount(item);
    return round2(item.estimatedPrice / Math.max(qty, 1));
  }
  return 0;
}

function formatQtyLabel(qtyCount: number, presentation?: string, existingLabel?: string): string {
  const cleanQty = Number.isInteger(qtyCount) ? String(qtyCount) : String(round2(qtyCount));
  if (presentation && presentation.trim()) {
    return `${cleanQty} × ${presentation.trim()}`.slice(0, 40);
  }
  const suffixMatch = (existingLabel || '').trim().match(/^\d+(?:[.,]\d+)?\s*(.+)$/);
  const suffix = suffixMatch?.[1]?.trim();
  if (suffix && !suffix.startsWith('×')) {
    return `${cleanQty} ${suffix}`.slice(0, 40);
  }
  return `${cleanQty} u`.slice(0, 40);
}

function parseInitialPurchaseSetup(item: ShoppingItem): { mode: 'unit' | 'pack'; qty: number } {
  const raw = (item.quantity || '').trim().toLowerCase();
  const mode: 'unit' | 'pack' =
    item.purchaseMode ?? (/pack|caja|fardo|bulto|docena/.test(raw) ? 'pack' : 'unit');
  if (typeof item.purchasedQty === 'number' && item.purchasedQty > 0) {
    return { mode, qty: item.purchasedQty };
  }
  if (typeof item.qtyCount === 'number' && item.qtyCount > 0) {
    return { mode, qty: item.qtyCount };
  }
  const match = raw.match(/(\d+(?:[.,]\d+)?)/);
  const parsed = match ? Number(match[1].replace(',', '.')) : 1;
  return { mode, qty: Number.isFinite(parsed) && parsed > 0 ? parsed : 1 };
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

  const [selectedListId, setSelectedListId] = useState<string>('general');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [newListScope, setNewListScope] = useState<'shared' | 'personal'>('shared');
  const [newListFreq, setNewListFreq] = useState(false);
  const [newListBudget, setNewListBudget] = useState('');
  const [newListAvailableMoney, setNewListAvailableMoney] = useState('');

  const [editingBudgetCard, setEditingBudgetCard] = useState(false);
  const [budgetCardDraft, setBudgetCardDraft] = useState('');
  const [savingBudgetCard, setSavingBudgetCard] = useState(false);

  const [editingMoneyCard, setEditingMoneyCard] = useState(false);
  const [moneyCardDraft, setMoneyCardDraft] = useState('');
  const [savingMoneyCard, setSavingMoneyCard] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1 u');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCat, setItemCat] = useState(SHOPPING_CATEGORIES[0]);
  const [itemAssignee, setItemAssignee] = useState(currentMember?.displayName || '');
  const [itemAttachmentId, setItemAttachmentId] = useState<string | undefined>(undefined);
  const [showHistory, setShowHistory] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [itemCatFilter, setItemCatFilter] = useState('all');
  const [syncingInv, setSyncingInv] = useState(false);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  // Barcode & QR scanner state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showScanHistoryModal, setShowScanHistoryModal] = useState(false);
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflinePendingScan[]>([]);
  const syncingOfflineRef = useRef(false);

  // Inline estimated unit price quick edit
  const [inlinePriceItemId, setInlinePriceItemId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState('');

  // Purchase confirmation modal state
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
  const [savingPurchase, setSavingPurchase] = useState(false);

  const familyId = activeFamilyId || activeFamily?.id || '';
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('shopping');
  const canSyncFinances = canWrite('finances');

  const catalogMap = useMemo(
    () => mergeCloudAndLocalCatalog(familyId, barcodeProducts),
    [familyId, barcodeProducts]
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

  const listScopedItems = useMemo(() => {
    return shoppingItems.filter((i) => (selectedListId === 'all' ? true : i.listId === selectedListId));
  }, [shoppingItems, selectedListId]);

  const visibleItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return listScopedItems
      .filter((i) => (showHistory ? i.checked : !i.checked))
      .filter((i) => (itemCatFilter === 'all' ? true : i.category === itemCatFilter))
      .filter((i) => (q ? `${i.name} ${i.brand || ''} ${i.category} ${i.barcode || ''}`.toLowerCase().includes(q) : true));
  }, [listScopedItems, showHistory, itemSearch, itemCatFilter]);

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

    return {
      pendingCount: pendingItems.length,
      totalPendingUnits,
      pendingPriceCount,
      purchasedCount: purchasedItems.length,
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
    }
    resetListForm();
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
          ? `Monto estimado actualizado a ${formatMoney(cleanBudget, currency)}. Todo el cálculo se actualizó automáticamente.`
          : 'Monto estimado en modo automático (calculado según los productos de la lista).'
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
          ? `Dinero disponible guardado en ${formatMoney(cleanMoney, currency)}. Se descontará automáticamente en Total proyectado.`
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
    setItemCat(SHOPPING_CATEGORIES[0]);
    setItemAssignee(currentMember?.displayName || '');
    setItemAttachmentId(undefined);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    if (editingItemId) {
      const qtyLabel = (itemQty.trim() || '1 u').slice(0, 40);
      const match = qtyLabel.match(/^(\d+(?:[.,]\d+)?)/);
      const existing = shoppingItems.find((x) => x.id === editingItemId);
      const parsedQty = match
        ? Math.max(0.01, round2(Number(match[1].replace(',', '.')) || 1))
        : existing
        ? getItemQtyCount(existing)
        : 1;
      const subtotal = Math.max(0, round2(Number(itemPrice) || 0));
      const unitEst = round2(subtotal / Math.max(parsedQty, 1));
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
    } else {
      const qtyLabel = (itemQty.trim() || '1 u').slice(0, 40);
      const match = qtyLabel.match(/^(\d+(?:[.,]\d+)?)/);
      const parsedQty = match ? Math.max(0.01, Number(match[1].replace(',', '.')) || 1) : 1;
      const subtotal = Math.max(0, round2(Number(itemPrice) || 0));
      const unitEst = round2(subtotal / Math.max(parsedQty, 1));
      await createFamilyDoc('shoppingItems', {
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
      }, 'si');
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

      // Never put `barcode` inside updates (firestore.rules update allowlist excludes immutable `barcode`)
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
              (item) =>
                item.barcode === pending.barcode &&
                item.name.startsWith('Producto código ')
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
    async (
      product: ScannedProductInfo,
      options: ScanPurchaseOptions
    ): Promise<ScanAddOutcome> => {
      const targetListId = selectedListId === 'all' ? 'general' : selectedListId;
      const existing = shoppingItems.find(
        (item) =>
          !item.checked &&
          item.listId === targetListId &&
          item.barcode === product.barcode
      );

      // Fast auto-increment mode (without stopping for confirmation)
      if (options.isAutoIncrement) {
        if (existing) {
          const nextQty = round2(getItemQtyCount(existing) + 1);
          const unitPrice =
            options.unitPrice > 0 ? round2(options.unitPrice) : getItemUnitPrice(existing);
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

      // Interactive pricing / quantity / confirm purchase mode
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
      setPurchasePrice('');
    }
    setPurchasePayment(linkedTx?.paymentMethod || 'Débito');
    setPurchaseAccount(linkedTx?.accountName || accountOptions[0] || 'Cuenta familiar');
    setPurchaseAttachmentId(item.receiptAttachmentId || linkedTx?.receiptAttachmentId);
    setSyncToFinances(canSyncFinances && (item.checked ? Boolean(item.financeTxId) : true));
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

      if (syncToFinances && canSyncFinances && totalSpent > 0) {
        setAutoMsg(
          `Comprado "${checkoutItem.name}" por ${formatMoney(totalSpent, currency)} (${detailText}) y sumado a Finanzas.`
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

  const generateFromInventory = async () => {
    const lowItems = inventory.filter((inv) => inv.quantity <= inv.minStock || inv.condition === 'low' || inv.condition === 'missing');
    if (lowItems.length === 0) {
      setAutoMsg('No hay faltantes ni bajo stock en el inventario.');
      return;
    }
    let added = 0;
    const existingNames = new Set(shoppingItems.filter((s) => !s.checked).map((s) => s.name.toLowerCase()));
    for (const inv of lowItems) {
      if (!existingNames.has(inv.name.toLowerCase())) {
        await createFamilyDoc('shoppingItems', {
          listId: selectedListId === 'all' ? 'general' : selectedListId,
          name: inv.name,
          quantity: `${Math.max(1, inv.minStock - inv.quantity + 1)} ${inv.unit}`,
          estimatedPrice: 0,
          category: inv.category === 'Limpieza' ? 'Limpieza' : 'Supermercado',
          assigneeName: currentMember?.displayName || 'Familia',
          checked: false,
        }, 'si');
        added++;
      }
    }
    setAutoMsg(`Se agregaron ${added} productos desde el inventario.`);
  };

  const generateFromMeals = async () => {
    const planned = meals.filter((m) => m.entryType === 'plan' && m.ingredients.length > 0);
    if (planned.length === 0) {
      setAutoMsg('No hay comidas planificadas con ingredientes cargados.');
      return;
    }
    const existingNames = new Set(shoppingItems.filter((s) => !s.checked).map((s) => s.name.toLowerCase()));
    const invNames = new Set(inventory.filter((i) => i.quantity > 0 && i.condition !== 'missing').map((i) => i.name.toLowerCase()));
    let added = 0;
    for (const meal of planned) {
      for (const ing of meal.ingredients) {
        const clean = ing.trim();
        if (clean && !existingNames.has(clean.toLowerCase()) && !invNames.has(clean.toLowerCase())) {
          existingNames.add(clean.toLowerCase());
          await createFamilyDoc('shoppingItems', {
            listId: selectedListId === 'all' ? 'general' : selectedListId,
            name: clean,
            quantity: '1 u',
            estimatedPrice: 0,
            category: 'Supermercado',
            assigneeName: currentMember?.displayName || 'Familia',
            checked: false,
          }, 'si');
          added++;
        }
      }
    }
    setAutoMsg(`Se agregaron ${added} ingredientes faltantes desde el menú semanal.`);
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
        const existingInv = inventory.find((inv) => inv.name.trim().toLowerCase() === item.name.trim().toLowerCase());
        if (existingInv) {
          const nextQty = round2(existingInv.quantity + addedQty);
          await updateFamilyDoc('inventory', existingInv.id, {
            quantity: nextQty,
            purchaseDate: todayISO(),
            condition: nextQty <= existingInv.minStock ? 'low' : 'optimal',
          });
          updatedCount++;
        } else {
          const mappedCategory = item.category === 'Limpieza' ? 'Limpieza' : 'Alimentos';
          await createFamilyDoc('inventory', {
            name: item.name.slice(0, 120),
            category: mappedCategory,
            quantity: addedQty,
            minStock: 1,
            unit: 'u',
            location: item.category === 'Limpieza' ? 'Lavadero' : 'Despensa',
            purchaseDate: todayISO(),
            condition: 'optimal',
          }, 'inv');
          createdCount++;
        }
      }
      setAutoMsg(`Inventario actualizado: ${updatedCount} producto(s) sumado(s) y ${createdCount} nuevo(s) creado(s).`);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Listas de Compras</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Listas compartidas en tiempo real, monto estimativo editable en línea, cálculo por unidad o pack y suma automática en Finanzas.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-bold tracking-wide shadow-sm transition-transform active:scale-[0.98]"
            >
              <ScanBarcode className="w-4 h-4 shrink-0" />
              <span>ESCANEAR PRODUCTOS</span>
            </button>
            <button
              type="button"
              onClick={() => setShowScanHistoryModal(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Historial de productos escaneados y catálogo guardado"
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Escaneos</span>
              {(scanHistory.length > 0 || barcodeProducts.length > 0) && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-mono tabular-nums">
                  {barcodeProducts.length || scanHistory.length}
                </span>
              )}
              {offlineQueue.length > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px]"
                  title="Productos pendientes de identificar por falta de conexión"
                >
                  <WifiOff className="w-2.5 h-2.5" />
                  {offlineQueue.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={generateFromInventory}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Desde inventario</span>
            </button>
            <button
              type="button"
              onClick={generateFromMeals}
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Utensils className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Desde menú</span>
            </button>
          </div>
        )}
      </div>

      {autoMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{autoMsg}</span>
          <button
            type="button"
            onClick={() => setAutoMsg(null)}
            className="p-1.5 text-teal-600 dark:text-teal-300 hover:opacity-75"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile horizontal list selector */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'general', name: 'General', isFrequent: true },
          ...customLists,
          { id: 'all', name: 'Todas', isFrequent: false },
        ].map((lst) => (
          <button
            key={lst.id}
            type="button"
            onClick={() => {
              setSelectedListId(lst.id);
              setEditingBudgetCard(false);
              setEditingMoneyCard(false);
            }}
            className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedListId === lst.id
                ? 'accent-bg text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {lst.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Sidebar Lists (second on mobile so live totals & items appear first) */}
        <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Tus listas</h2>
            {[
              { id: 'general', name: 'Lista General del Hogar', isFrequent: true, estimatedBudget: generalListMeta?.estimatedBudget, virtual: true },
              ...customLists.map((l) => ({ ...l, virtual: false })),
              { id: 'all', name: 'Todas las listas', isFrequent: false, estimatedBudget: undefined, virtual: true },
            ].map((lst) => (
              <div key={lst.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedListId(lst.id);
                    setEditingBudgetCard(false);
                    setEditingMoneyCard(false);
                  }}
                  className={`flex-1 min-w-0 min-h-[40px] text-left px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                    selectedListId === lst.id
                      ? 'accent-bg text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="truncate">{lst.name}</span>
                  <span className="flex items-center gap-1.5 shrink-0 ml-2">
                    {typeof lst.estimatedBudget === 'number' && lst.estimatedBudget > 0 && (
                      <span className="opacity-85 text-[10px] font-mono tabular-nums">
                        {formatMoney(lst.estimatedBudget, currency)}
                      </span>
                    )}
                    {lst.isFrequent && <span className="opacity-75 text-[11px]">Frecuente</span>}
                  </span>
                </button>
                {editable && !lst.virtual && (
                  <>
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
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 shrink-0"
                      title="Editar lista"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingListId === lst.id) resetListForm();
                        if (selectedListId === lst.id) setSelectedListId('general');
                        deleteFamilyDoc('shoppingLists', lst.id);
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                      title="Eliminar lista"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          {editable && (
            <form
              onSubmit={handleCreateList}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                {editingListId ? 'Editar lista' : 'Nueva lista'}
              </h3>
              <input
                type="text"
                required
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Ej. Mayorista / Ferretería / Fiestas"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={newListAvailableMoney}
                onChange={(e) => setNewListAvailableMoney(e.target.value)}
                placeholder="Dinero que tengo (opcional)"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={newListBudget}
                onChange={(e) => setNewListBudget(e.target.value)}
                placeholder="Monto estimado de gasto (opcional)"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newListScope}
                  onChange={(e) => setNewListScope(e.target.value as 'shared' | 'personal')}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="shared">Compartida</option>
                  <option value="personal">Personal</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newListFreq}
                    onChange={(e) => setNewListFreq(e.target.checked)}
                  />
                  Frecuente
                </label>
              </div>
              <div className="flex gap-2">
                {editingListId && (
                  <button
                    type="button"
                    onClick={resetListForm}
                    className="px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] rounded-xl accent-bg text-white text-xs font-medium"
                >
                  {editingListId ? 'Guardar cambios' : 'Crear lista'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Items Panel */}
        <div className="order-1 lg:order-2 lg:col-span-8 space-y-4">
          {/* Live Wallet vs Estimated vs Actual Spent vs Projected Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Dinero que tengo */}
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Dinero que tengo
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {editable && !editingMoneyCard && (
                    <>
                      {summaryTotals.hasAvailableMoney && selectedListId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => saveListAvailableMoney(null)}
                          disabled={savingMoneyCard}
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-medium border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/40"
                          title="Borrar dinero disponible"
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/40"
                        title="Ingresar o editar el dinero que tengo"
                      >
                        {summaryTotals.hasAvailableMoney ? (
                          <Pencil className="w-3 h-3" />
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Ingresar</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                  {!editable && <Wallet className="w-4 h-4 text-indigo-500" />}
                </div>
              </div>

              {editingMoneyCard ? (
                <form onSubmit={handleMoneyCardSubmit} className="mt-2 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      autoFocus
                      value={moneyCardDraft}
                      onChange={(e) => setMoneyCardDraft(e.target.value)}
                      placeholder="Ej. 200000"
                      className="w-full min-w-0 min-h-[36px] rounded-xl border border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={savingMoneyCard}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-indigo-600 text-white shrink-0"
                      title="Guardar dinero que tengo"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMoneyCard(false);
                        setMoneyCardDraft('');
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 shrink-0"
                      title="Cancelar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                    {selectedListId === 'all'
                      ? 'Se guardará en Lista General y se restará automáticamente en Total proyectado.'
                      : 'Se restará automáticamente con lo que se va gastando.'}
                  </p>
                </form>
              ) : (
                <>
                  <p className="text-xl font-bold text-indigo-900 dark:text-indigo-100 font-mono tabular-nums mt-1">
                    {formatMoney(summaryTotals.availableMoney, currency)}
                  </p>
                  <p className="text-xs text-indigo-700/80 dark:text-indigo-300/80 mt-1 tabular-nums">
                    {summaryTotals.hasAvailableMoney
                      ? `Se resta en vivo · ${summaryTotals.moneyUsedPercent}% gastado`
                      : 'Ingresa cuánto dinero tienes disponible'}
                  </p>
                </>
              )}
            </div>

            {/* 2. Monto estimado de gasto */}
            <div
              className={`rounded-2xl border p-4 transition-colors ${
                summaryTotals.effectiveEstimated > 0 && summaryTotals.remainingBudget < 0
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Monto estimado de gasto
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {editable && !editingBudgetCard && (
                    <>
                      {summaryTotals.hasManualBudget && selectedListId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => saveListEstimatedBudget(null)}
                          disabled={savingBudgetCard}
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-medium border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          title="Volver a calcular automáticamente según la suma de productos"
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium accent-text hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={
                          summaryTotals.hasManualBudget
                            ? 'Editar monto estimado de gasto'
                            : 'Agregar monto estimado de gasto para automatizar control'
                        }
                      >
                        {summaryTotals.hasManualBudget ? (
                          <Pencil className="w-3 h-3" />
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Definir</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                  {!editable && <ShoppingBag className="w-4 h-4 text-slate-400" />}
                </div>
              </div>

              {editingBudgetCard ? (
                <form onSubmit={handleBudgetCardSubmit} className="mt-2 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      autoFocus
                      value={budgetCardDraft}
                      onChange={(e) => setBudgetCardDraft(e.target.value)}
                      placeholder="Ej. 150000"
                      className="w-full min-w-0 min-h-[36px] rounded-xl border border-teal-400 dark:border-teal-600 bg-white dark:bg-slate-950 px-2.5 text-sm font-mono tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={savingBudgetCard}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl accent-bg text-white shrink-0"
                      title="Guardar monto estimado"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBudgetCard(false);
                        setBudgetCardDraft('');
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 shrink-0"
                      title="Cancelar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Dejalo en 0 para cálculo automático por productos.
                  </p>
                </form>
              ) : (
                <>
                  <p
                    className={`text-xl font-bold font-mono tabular-nums mt-1 ${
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

                  <div className="mt-1.5 space-y-0.5 text-xs tabular-nums">
                    {summaryTotals.effectiveEstimated > 0 ? (
                      <p
                        className={`font-medium ${
                          summaryTotals.remainingBudget < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {summaryTotals.remainingBudget < 0
                          ? `Excedido por ${formatMoney(Math.abs(summaryTotals.remainingBudget), currency)}`
                          : `Presup. disp.: ${formatMoney(summaryTotals.remainingBudget, currency)}`}
                        <span className="text-slate-400 font-normal"> · {summaryTotals.usedPercent}%</span>
                      </p>
                    ) : (
                      <p className="text-slate-500">
                        Pendiente est.: {formatMoney(summaryTotals.pendingEstimated, currency)} ({summaryTotals.pendingCount})
                      </p>
                    )}

                    {summaryTotals.hasManualBudget && summaryTotals.totalListEstimated > 0 && (
                      <p className="text-[11px] text-slate-500">
                        Suma productos: {formatMoney(summaryTotals.totalListEstimated, currency)}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* 3. Total que se va gastando */}
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Total que se va gastando
                </span>
                <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums mt-1">
                {formatMoney(summaryTotals.totalSpent, currency)}
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1 tabular-nums">
                {summaryTotals.purchasedCount} comprados
                {summaryTotals.todaySpent > 0 ? ` · Hoy: ${formatMoney(summaryTotals.todaySpent, currency)}` : ''}
              </p>
              {summaryTotals.hasAvailableMoney ? (
                <p className="text-[11px] text-emerald-700/75 dark:text-emerald-300/75 mt-0.5 tabular-nums">
                  Se descuenta de tu dinero disponible ({summaryTotals.moneyUsedPercent}%)
                </p>
              ) : (
                summaryTotals.hasManualBudget && (
                  <p className="text-[11px] text-emerald-700/75 dark:text-emerald-300/75 mt-0.5 tabular-nums">
                    {summaryTotals.usedPercent}% del monto estimado · Sincroniza con Finanzas
                  </p>
                )
              )}
            </div>

            {/* 4. Total proyectado (Dinero que tengo - Total que se va gastando) */}
            <div
              className={`rounded-2xl border p-4 transition-colors ${
                summaryTotals.hasAvailableMoney && summaryTotals.remainingMoney < 0
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total proyectado
                </span>
                <ShoppingCart className="w-4 h-4 accent-text" />
              </div>

              {summaryTotals.hasAvailableMoney ? (
                <>
                  <p
                    className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                      summaryTotals.remainingMoney < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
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
                          : 'bg-indigo-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, 100 - summaryTotals.moneyUsedPercent)
                        )}%`,
                      }}
                    />
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 tabular-nums">
                    {summaryTotals.remainingMoney < 0
                      ? `Te faltan ${formatMoney(Math.abs(summaryTotals.remainingMoney), currency)} para cubrir lo gastado`
                      : `Saldo restante: ${formatMoney(summaryTotals.availableMoney, currency)} − ${formatMoney(summaryTotals.totalSpent, currency)}`}
                  </p>

                  {summaryTotals.pendingEstimated > 0 && (
                    <p
                      className={`text-[11px] mt-0.5 tabular-nums ${
                        summaryTotals.remainingAfterPending < 0
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : 'text-slate-500'
                      }`}
                    >
                      Si compras pendientes (-{formatMoney(summaryTotals.pendingEstimated, currency)}):{' '}
                      {formatMoney(summaryTotals.remainingAfterPending, currency)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p
                    className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                      summaryTotals.hasManualBudget && summaryTotals.projectedMargin < 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatMoney(summaryTotals.projectedTotal, currency)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {summaryTotals.hasManualBudget
                      ? summaryTotals.projectedMargin < 0
                        ? `Superaría el estimado por ${formatMoney(Math.abs(summaryTotals.projectedMargin), currency)}`
                        : `Dentro del estimado · Margen ${formatMoney(summaryTotals.projectedMargin, currency)}`
                      : 'Gastado real + pendiente est.'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {summaryTotals.pendingCount > 0
                      ? `${summaryTotals.pendingCount} pendientes (${formatMoney(summaryTotals.pendingEstimated, currency)})`
                      : 'Ingresa "Dinero que tengo" para ver tu saldo restante'}
                  </p>
                </>
              )}
            </div>
          </div>

          {editable && (
            <form
              onSubmit={handleAddItem}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
            >
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Producto a comprar"
                className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <input
                type="text"
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
                placeholder="Cant."
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="Precio est."
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
              <select
                value={itemCat}
                onChange={(e) => setItemCat(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {SHOPPING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                {editingItemId ? 'Guardar' : 'Agregar'}
              </button>
              <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span>Responsable:</span>
                    <select
                      value={itemAssignee}
                      onChange={(e) => setItemAssignee(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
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
                    label="Adjuntar ticket / foto / PDF"
                    compact
                  />
                </div>
                {editingItemId && (
                  <button
                    type="button"
                    onClick={resetItemForm}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 accent-text" />
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {showHistory ? 'Historial de comprados' : 'Productos pendientes'} ({visibleItems.length})
                </span>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  · {showHistory
                    ? `Gastado: ${formatMoney(summaryTotals.totalSpent, currency)}`
                    : `Est. pendiente: ${formatMoney(summaryTotals.pendingEstimated, currency)}`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {editable && showHistory && summaryTotals.purchasedCount > 0 && canWrite('inventory') && (
                  <button
                    type="button"
                    disabled={syncingInv}
                    onClick={handleSyncPurchasedToInventory}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 disabled:opacity-50"
                  >
                    <Package className="w-3.5 h-3.5" />
                    {syncingInv ? 'Sincronizando...' : 'Pasar al Inventario'}
                  </button>
                )}
                {editable && showHistory && summaryTotals.purchasedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReopenPurchasedList}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reabrir lista
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  {showHistory ? 'Ver pendientes' : `Ver historial (${summaryTotals.purchasedCount})`}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative sm:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Filtrar producto, marca o código..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={itemCatFilter}
                onChange={(e) => setItemCatFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="all">Todas las categorías</option>
                {SHOPPING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {visibleItems.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                {showHistory ? 'Todavía no hay compras marcadas en el historial.' : 'Esta lista no tiene productos pendientes.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleItems.map((item) => {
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

                  return (
                    <div key={item.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        {editable && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!item.checked) {
                                openCheckoutModal(item);
                              } else {
                                handleUncheckItem(item);
                              }
                            }}
                            className={`mt-0.5 sm:mt-0 w-7 h-7 sm:w-6 sm:h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                              item.checked
                                ? 'accent-bg border-transparent text-white'
                                : 'border-slate-300 dark:border-slate-600 hover:border-teal-500'
                            }`}
                            aria-label={item.checked ? 'Desmarcar comprado' : 'Marcar comprado'}
                            title={item.checked ? 'Desmarcar compra' : 'Marcar como comprado e ingresar precio'}
                          >
                            {item.checked && <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                          </button>
                        )}

                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            loading="lazy"
                            className="w-11 h-11 rounded-xl object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : item.barcode ? (
                          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400">
                            <Barcode className="w-5 h-5" />
                          </div>
                        ) : null}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className={`text-sm font-semibold truncate ${item.checked ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                              {item.name}
                            </p>
                            {item.presentation && (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {item.presentation}
                              </span>
                            )}
                            {!item.presentation && (
                              <span className="text-xs font-normal text-slate-500">({item.quantity})</span>
                            )}
                            {item.checked && item.financeTxId && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                En Finanzas
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                            {item.brand && (
                              <span className="font-medium text-slate-700 dark:text-slate-300">{item.brand}</span>
                            )}
                            <span>{item.category}</span>
                            <span>· {item.assigneeName || 'Sin asignar'}</span>
                            {item.barcode && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800/80 rounded text-slate-500 dark:text-slate-400">
                                <Barcode className="w-3 h-3" />
                                {item.barcode}
                              </span>
                            )}
                            {item.purchasedAt && <span>· Comprado {item.purchasedAt}</span>}
                            {unitDetail && <span>· {unitDetail}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                        <AttachmentPreviewButton
                          attachmentId={item.receiptAttachmentId}
                          label="Comprobante"
                          title={`Comprobante · ${item.name}`}
                          compact
                        />

                        {/* Quantity Stepper + Inline Unit Price & Subtotal for pending items */}
                        {!item.checked && editable ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <div
                              className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70"
                              aria-label="Control de cantidad"
                            >
                              <button
                                type="button"
                                onClick={() => void handleAdjustItemQty(item, -1)}
                                disabled={itemQtyNum <= 1}
                                className="p-1.5 min-w-[30px] min-h-[32px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-35"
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
                                className="p-1.5 min-w-[30px] min-h-[32px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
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
                                  placeholder={`Precio unit. (${currency})`}
                                  className="w-28 min-h-[32px] rounded-lg border border-teal-400 dark:border-teal-600 bg-white dark:bg-slate-950 px-2 text-xs font-mono tabular-nums"
                                />
                                <button
                                  type="submit"
                                  className="p-1.5 rounded-lg accent-bg text-white"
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
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            ) : itemUnitNum > 0 ? (
                              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1 bg-slate-50 dark:bg-slate-800/60">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlinePriceItemId(item.id);
                                    setInlinePriceDraft(String(itemUnitNum));
                                  }}
                                  className="text-left hover:underline"
                                  title="Editar precio unitario"
                                >
                                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                    Unit: {formatMoney(itemUnitNum, currency)}
                                  </span>
                                  <span className="block text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                                    Subt: {formatMoney(itemSubtotal, currency)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleSaveInlineUnitPrice(item, 0)}
                                  className="p-0.5 text-slate-400 hover:text-rose-600"
                                  title="Quitar precio unitario"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setInlinePriceItemId(item.id);
                                  setInlinePriceDraft('');
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-dashed border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-900/40"
                                title="Cargar precio unitario manualmente"
                              >
                                <DollarSign className="w-3 h-3" />
                                Precio pendiente
                              </button>
                            )}
                          </div>
                        ) : (
                          displayAmount > 0 ? (
                            <div className="text-right">
                              <span
                                className={`text-xs font-mono tabular-nums font-semibold ${
                                  item.checked && hasActual
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {formatMoney(displayAmount, currency)}
                              </span>
                              {item.checked && hasActual && item.estimatedPrice > 0 && item.estimatedPrice !== item.actualPrice && (
                                <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                                  Est: {formatMoney(item.estimatedPrice, currency)}
                                </p>
                              )}
                            </div>
                          ) : !item.checked ? (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                              Precio pendiente
                            </span>
                          ) : null
                        )}

                        {editable && (
                          <div className="flex items-center gap-1">
                            {item.checked && (
                              <button
                                type="button"
                                onClick={() => openCheckoutModal(item)}
                                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-emerald-600"
                                title="Editar precio / cantidad comprada"
                              >
                                <DollarSign className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItemId(item.id);
                                setItemName(item.name);
                                setItemQty(item.quantity);
                                setItemPrice(item.estimatedPrice ? String(item.estimatedPrice) : '');
                                setItemCat(item.category);
                                setItemAssignee(item.assigneeName || 'Cualquiera');
                                setItemAttachmentId(item.receiptAttachmentId);
                              }}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                              title="Editar producto"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingItemId === item.id) resetItemForm();
                                deleteFamilyDoc('shoppingItems', item.id);
                              }}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                              title="Eliminar producto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Shopping List Totals Footer */}
            {!showHistory && summaryTotals.pendingCount > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Artículos en lista</span>
                  <span className="font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {summaryTotals.totalPendingUnits} ({summaryTotals.pendingCount} ítems)
                  </span>
                </div>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 flex items-center justify-between">
                  <span className="text-amber-700 dark:text-amber-300">Con precio pendiente</span>
                  <span className="font-bold font-mono tabular-nums text-amber-800 dark:text-amber-200">
                    {summaryTotals.pendingPriceCount}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 px-3 py-2 flex items-center justify-between">
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium">Total estimado</span>
                  <span className="font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-200">
                    {formatMoney(summaryTotals.pendingEstimated, currency)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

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

            {/* Total preview */}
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

            {canSyncFinances && (
              <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={syncToFinances}
                    onChange={(e) => setSyncToFinances(e.target.checked)}
                  />
                  Sumar automáticamente como gasto en Finanzas
                </label>

                {syncToFinances && (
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
        targetListLabel={
          selectedListId === 'all' || selectedListId === 'general'
            ? 'Lista General del Hogar'
            : customLists.find((l) => l.id === selectedListId)?.name || 'Lista activa'
        }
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
                  Productos escaneados y catálogo guardado
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reagrega con un toque productos que ya escaneaste antes o revisa tus últimos códigos.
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

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {offlineQueue.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5" />
                    Pendientes de identificación sin red ({offlineQueue.length})
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Códigos: {offlineQueue.map((q) => q.barcode).join(', ')}. Se consultarán automáticamente al recuperar Internet.
                  </p>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Catálogo familiar reconocido ({Object.keys(catalogMap).length})
                </h3>
                {Object.keys(catalogMap).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    Aún no hay productos guardados en el catálogo de códigos.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {Object.values(catalogMap)
                      .sort((a, b) => (b.scanCount || 0) - (a.scanCount || 0))
                      .slice(0, 40)
                      .map((prod) => (
                        <div key={prod.barcode} className="p-2.5 flex items-center justify-between gap-2.5 bg-white dark:bg-slate-900">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="w-9 h-9 rounded-lg object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                                <Barcode className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{prod.name}</p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {[prod.brand, prod.presentation, prod.barcode].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                          </div>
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
                            className="px-2.5 py-1.5 rounded-lg accent-bg text-white text-[11px] font-medium shrink-0"
                          >
                            + Lista
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Historial reciente de escaneos ({scanHistory.length})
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
    </div>
  );
};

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
    return {
      totalItems,
      totalUnits,
      lowOrMissing,
      expiringSoonCount,
      locationsCount: distinctLocations.length,
    };
  }, [inventory, distinctLocations.length, isExpiringOrExpired]);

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

      {invMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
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
                    ? 'border-teal-500 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 font-medium'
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
                              className="p-1.5 rounded-lg text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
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
                          className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-600 dark:text-teal-400 whitespace-nowrap"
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
                            className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 font-medium"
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
                                className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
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
