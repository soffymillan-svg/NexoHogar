import { SHOPPING_CATEGORIES, type BarcodeProduct } from '../types';

export interface ScannedProductInfo {
  barcode: string;
  name: string;
  brand?: string;
  description?: string;
  presentation?: string;
  category: string;
  imageUrl?: string;
  source: 'openfoodfacts' | 'custom';
  lastPrice?: number;
  scanCount?: number;
  updatedAtMs?: number;
}

export interface ScanHistoryEntry {
  id: string;
  barcode: string;
  name: string;
  brand?: string;
  presentation?: string;
  format: string;
  status: 'added' | 'incremented' | 'custom_saved' | 'queued_offline' | 'qr_info';
  timestamp: number;
}

export interface OfflinePendingScan {
  barcode: string;
  listId: string;
  scannedAt: number;
}

export type OpenFoodFactsLookupResult =
  | { status: 'found'; product: ScannedProductInfo }
  | { status: 'not_found' }
  | { status: 'offline_or_error'; message: string };

export type QrClassification =
  | { kind: 'product_code'; code: string; label: string; rawText: string; url?: string }
  | { kind: 'url'; url: string; label: string; rawText: string }
  | { kind: 'wifi'; summary: string; label: string; rawText: string }
  | { kind: 'contact'; summary: string; label: string; rawText: string }
  | { kind: 'payment'; summary: string; label: string; rawText: string }
  | { kind: 'text'; label: string; rawText: string };

const CACHE_PREFIX = 'nexohogar_barcode_cache_v1_';
const HISTORY_PREFIX = 'nexohogar_barcode_history_v1_';
const OFFLINE_QUEUE_PREFIX = 'nexohogar_barcode_offline_v1_';

export function sanitizeBarcodeDocId(barcode: string): string {
  const cleaned = barcode.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return `bc_${cleaned || 'item'}`;
}

export function normalizeImageUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  const upgraded = trimmed.startsWith('http://') ? `https://${trimmed.slice(7)}` : trimmed;
  if (!upgraded.startsWith('https://')) return undefined;
  return upgraded.slice(0, 500);
}

export function mapOpenFoodFactsCategory(rawCategories?: string, tags?: string[]): string {
  const haystack = `${rawCategories || ''} ${(tags || []).join(' ')}`.toLowerCase();
  if (/clean|detergent|bleach|jabon.*ropa|limpi|suavizante|desinfect/.test(haystack)) {
    return 'Limpieza';
  }
  if (/pharma|medic|vitamin|supplement|hygien|shampoo|toothpaste|deodorant|diaper|pañal|farmac/.test(haystack)) {
    return 'Farmacia';
  }
  if (/bread|bakery|panad|croissant|gallet|biscuit|pastry|factura/.test(haystack)) {
    return 'Panadería';
  }
  if (/meat|beef|pork|chicken|poultry|fish|seafood|carne|pollo|pescad|fiambre|embutido/.test(haystack)) {
    return 'Carnicería';
  }
  if (/fruit|vegetable|produce|fruta|verdura|hortaliza/.test(haystack)) {
    return 'Verdulería';
  }
  return SHOPPING_CATEGORIES[0]; // 'Supermercado'
}

export async function fetchOpenFoodFactsProduct(barcode: string): Promise<OpenFoodFactsLookupResult> {
  const cleanCode = barcode.trim();
  if (!cleanCode) return { status: 'not_found' };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline_or_error', message: 'Sin conexión a Internet.' };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7500);

  try {
    const fields = [
      'product_name',
      'product_name_es',
      'generic_name',
      'generic_name_es',
      'brands',
      'quantity',
      'categories',
      'categories_tags',
      'image_front_small_url',
      'image_front_url',
      'image_url',
    ].join(',');

    const response = await fetch(
      `https://world.openfoodfacts.org/api/v3/product/${encodeURIComponent(cleanCode)}?fields=${fields}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );

    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      return { status: 'offline_or_error', message: `Error de consulta (${response.status}).` };
    }

    const json = (await response.json()) as {
      status?: string | number;
      result?: { id?: string };
      product?: {
        product_name?: string;
        product_name_es?: string;
        generic_name?: string;
        generic_name_es?: string;
        brands?: string;
        quantity?: string;
        categories?: string;
        categories_tags?: string[];
        image_front_small_url?: string;
        image_front_url?: string;
        image_url?: string;
      };
    };

    if (
      json.status === 'failure' ||
      json.status === 0 ||
      json.result?.id === 'product_not_found' ||
      !json.product
    ) {
      return { status: 'not_found' };
    }

    const p = json.product;
    const rawName = (
      p.product_name_es ||
      p.product_name ||
      p.generic_name_es ||
      p.generic_name ||
      ''
    ).trim();

    if (!rawName) {
      return { status: 'not_found' };
    }

    const brand = (p.brands || '').split(',')[0]?.trim().slice(0, 80) || undefined;
    const presentation = (p.quantity || '').trim().slice(0, 80) || undefined;
    const rawDesc = (p.generic_name_es || p.generic_name || p.categories || '')
      .trim()
      .slice(0, 240);
    const description =
      rawDesc && rawDesc.toLowerCase() !== rawName.toLowerCase() ? rawDesc : undefined;
    const imageUrl = normalizeImageUrl(
      p.image_front_small_url || p.image_front_url || p.image_url
    );
    const category = mapOpenFoodFactsCategory(p.categories, p.categories_tags);

    return {
      status: 'found',
      product: {
        barcode: cleanCode,
        name: rawName.slice(0, 120),
        brand,
        description,
        presentation,
        category,
        imageUrl,
        source: 'openfoodfacts',
        updatedAtMs: Date.now(),
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'offline_or_error',
      message: isAbort
        ? 'Tiempo de espera agotado al consultar la base de productos.'
        : 'No se pudo consultar la base de productos por falta de conexión.',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function classifyQrPayload(rawText: string): QrClassification {
  const trimmed = (rawText || '').trim();

  // Pure numeric GTIN/EAN/UPC encoded inside a QR
  if (/^\d{8}$|^\d{12,14}$/.test(trimmed)) {
    return {
      kind: 'product_code',
      code: trimmed,
      label: 'Código de producto en QR',
      rawText: trimmed,
    };
  }

  // GS1 Digital Link or URL with explicit product code parameter (e.g. /01/07790040123456)
  const gs1Match = trimmed.match(/\/01\/(\d{8,14})(?:[/?#]|$)/);
  if (gs1Match?.[1]) {
    const code = gs1Match[1].length === 14 && gs1Match[1].startsWith('0')
      ? gs1Match[1].slice(1)
      : gs1Match[1];
    return {
      kind: 'product_code',
      code,
      label: 'QR GS1 con código de producto',
      rawText: trimmed,
      url: /^https?:\/\//i.test(trimmed) ? trimmed : undefined,
    };
  }

  const queryGtinMatch = trimmed.match(/[?&](?:gtin|ean|upc|barcode|cod)=([0-9]{8,14})(?:&|$)/i);
  if (queryGtinMatch?.[1]) {
    return {
      kind: 'product_code',
      code: queryGtinMatch[1],
      label: 'QR con código de barras asociado',
      rawText: trimmed,
      url: /^https?:\/\//i.test(trimmed) ? trimmed : undefined,
    };
  }

  // Wi-Fi QR
  if (/^WIFI:/i.test(trimmed)) {
    const ssid = trimmed.match(/S:([^;]*)/)?.[1] || 'Red sin nombre';
    return {
      kind: 'wifi',
      summary: `Red Wi-Fi: ${ssid}`,
      label: 'QR de red Wi-Fi',
      rawText: trimmed,
    };
  }

  // Contact vCard QR
  if (/^BEGIN:VCARD/i.test(trimmed)) {
    const fn = trimmed.match(/FN:([^\r\n]+)/i)?.[1] || 'Contacto';
    return {
      kind: 'contact',
      summary: `Tarjeta de contacto: ${fn}`,
      label: 'QR de contacto (vCard)',
      rawText: trimmed,
    };
  }

  // Payment / EMVCo QR (e.g., QR interoperable Argentina / Mercado Pago / PIX)
  if (/^000201/.test(trimmed) || /mercadopago\.com|pagos|transferencia/i.test(trimmed)) {
    return {
      kind: 'payment',
      summary: 'Código QR de pago o transferencia',
      label: 'QR de pago / cobro',
      rawText: trimmed,
    };
  }

  // Generic URL (never auto-opened)
  if (/^https?:\/\//i.test(trimmed)) {
    return {
      kind: 'url',
      url: trimmed,
      label: 'Enlace web detectado',
      rawText: trimmed,
    };
  }

  return {
    kind: 'text',
    label: 'QR de texto',
    rawText: trimmed,
  };
}

export function mergeCloudAndLocalCatalog(
  familyId: string,
  cloudProducts: BarcodeProduct[]
): Record<string, ScannedProductInfo> {
  const local = loadBarcodeCache(familyId);
  const merged: Record<string, ScannedProductInfo> = { ...local };
  for (const p of cloudProducts) {
    if (!p.barcode) continue;
    merged[p.barcode] = {
      barcode: p.barcode,
      name: p.name,
      brand: p.brand,
      description: p.description,
      presentation: p.presentation,
      category: p.category,
      imageUrl: p.imageUrl,
      source: p.source,
      lastPrice: p.lastPrice,
      scanCount: p.scanCount,
      updatedAtMs: merged[p.barcode]?.updatedAtMs ?? Date.now(),
    };
  }
  return merged;
}

export function loadBarcodeCache(familyId: string): Record<string, ScannedProductInfo> {
  if (!familyId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${familyId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ScannedProductInfo>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBarcodeCacheEntry(familyId: string, entry: ScannedProductInfo): void {
  if (!familyId || !entry.barcode || typeof window === 'undefined') return;
  try {
    const cache = loadBarcodeCache(familyId);
    const prev = cache[entry.barcode];
    cache[entry.barcode] = {
      ...prev,
      ...entry,
      scanCount: entry.scanCount ?? (prev?.scanCount ?? 0) + 1,
      updatedAtMs: Date.now(),
    };
    window.localStorage.setItem(`${CACHE_PREFIX}${familyId}`, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeBarcodeCacheEntry(familyId: string, barcode: string): void {
  if (!familyId || !barcode || typeof window === 'undefined') return;
  try {
    const cache = loadBarcodeCache(familyId);
    if (barcode in cache) {
      delete cache[barcode];
      window.localStorage.setItem(`${CACHE_PREFIX}${familyId}`, JSON.stringify(cache));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadScanHistory(familyId: string): ScanHistoryEntry[] {
  if (!familyId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${HISTORY_PREFIX}${familyId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScanHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendScanHistory(familyId: string, entry: Omit<ScanHistoryEntry, 'id'>): ScanHistoryEntry[] {
  if (!familyId || typeof window === 'undefined') return [];
  try {
    const current = loadScanHistory(familyId);
    const next: ScanHistoryEntry[] = [
      { ...entry, id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}` },
      ...current,
    ].slice(0, 100);
    window.localStorage.setItem(`${HISTORY_PREFIX}${familyId}`, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearScanHistory(familyId: string): void {
  if (!familyId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${HISTORY_PREFIX}${familyId}`);
  } catch {
    // ignore
  }
}

export function loadOfflineQueue(familyId: string): OfflinePendingScan[] {
  if (!familyId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${OFFLINE_QUEUE_PREFIX}${familyId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflinePendingScan[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineBarcode(familyId: string, barcode: string, listId: string): OfflinePendingScan[] {
  if (!familyId || !barcode || typeof window === 'undefined') return [];
  try {
    const current = loadOfflineQueue(familyId);
    if (!current.some((x) => x.barcode === barcode)) {
      const next = [...current, { barcode, listId, scannedAt: Date.now() }];
      window.localStorage.setItem(`${OFFLINE_QUEUE_PREFIX}${familyId}`, JSON.stringify(next));
      return next;
    }
    return current;
  } catch {
    return [];
  }
}

export function removeOfflineBarcode(familyId: string, barcode: string): OfflinePendingScan[] {
  if (!familyId || typeof window === 'undefined') return [];
  try {
    const current = loadOfflineQueue(familyId);
    const next = current.filter((x) => x.barcode !== barcode);
    window.localStorage.setItem(`${OFFLINE_QUEUE_PREFIX}${familyId}`, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

let sharedAudioCtx: AudioContext | null = null;

export function playScanBeep(kind: 'success' | 'increment' | 'warning' = 'success'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1318.5, now + 0.06);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'increment') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1174.7, now + 0.05);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(349.2, now + 0.09);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  } catch {
    // Ignore audio errors
  }
}
