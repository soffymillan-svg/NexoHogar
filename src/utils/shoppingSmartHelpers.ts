import { SHOPPING_CATEGORIES, type ShoppingItem } from '../types';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getItemQtyCount(item: ShoppingItem): number {
  if (typeof item.qtyCount === 'number' && Number.isFinite(item.qtyCount) && item.qtyCount > 0) {
    return round2(item.qtyCount);
  }
  const match = (item.quantity || '').trim().match(/^(\d+(?:[.,]\d+)?)/);
  const parsed = match ? Number(match[1].replace(',', '.')) : 1;
  return Number.isFinite(parsed) && parsed > 0 ? round2(parsed) : 1;
}

export function getItemUnitPrice(item: ShoppingItem): number {
  if (
    typeof item.unitEstimatedPrice === 'number' &&
    Number.isFinite(item.unitEstimatedPrice) &&
    item.unitEstimatedPrice >= 0
  ) {
    return round2(item.unitEstimatedPrice);
  }
  if (typeof item.estimatedPrice === 'number' && item.estimatedPrice > 0) {
    const qty = getItemQtyCount(item);
    return round2(item.estimatedPrice / Math.max(qty, 1));
  }
  return 0;
}

export function formatQtyLabel(qtyCount: number, presentation?: string, existingLabel?: string): string {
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

export function parseInitialPurchaseSetup(item: ShoppingItem): { mode: 'unit' | 'pack'; qty: number } {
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

export function getCategoryAccentDot(category: string): string {
  switch (category) {
    case 'Supermercado':
      return 'bg-teal-500';
    case 'Carnicería':
      return 'bg-rose-500';
    case 'Verdulería':
      return 'bg-emerald-500';
    case 'Panadería':
      return 'bg-amber-500';
    case 'Farmacia':
      return 'bg-sky-500';
    case 'Ferretería':
      return 'bg-orange-500';
    case 'Limpieza':
      return 'bg-indigo-500';
    case 'Ropa':
      return 'bg-fuchsia-500';
    case 'Electrónica':
      return 'bg-slate-600';
    default:
      return 'bg-slate-400';
  }
}

const CATEGORY_KEYWORD_MAP: { category: string; keywords: string[] }[] = [
  {
    category: 'Carnicería',
    keywords: [
      'pollo',
      'pechuga',
      'pata muslo',
      'carne',
      'asado',
      'vacio',
      'vacío',
      'bife',
      'nalga',
      'peceto',
      'picada',
      'milanesa',
      'cerdo',
      'bondiola',
      'costilla',
      'chorizo',
      'morcilla',
      'salchicha',
      'hamburguesa',
      'pescado',
      'merluza',
      'salmon',
      'salmón',
      'lomo',
      'cuadril',
      'matambre',
    ],
  },
  {
    category: 'Verdulería',
    keywords: [
      'papa',
      'papas',
      'tomate',
      'cebolla',
      'lechuga',
      'zanahoria',
      'manzana',
      'banana',
      'naranja',
      'limon',
      'limón',
      'palta',
      'aguacate',
      'zapallo',
      'calabaza',
      'morron',
      'morrón',
      'pimiento',
      'ajo',
      'perejil',
      'rucula',
      'rúcula',
      'espinaca',
      'acelga',
      'berenjena',
      'zucchini',
      'batata',
      'mandarina',
      'pera',
      'uva',
      'frutilla',
      'durazno',
      'kiwi',
      'palta',
      'verdura',
      'fruta',
      'brocoli',
      'brócoli',
      'coliflor',
      'pepino',
      'choclo',
    ],
  },
  {
    category: 'Panadería',
    keywords: [
      'pan',
      'pan lactal',
      'baguette',
      'medialuna',
      'factura',
      'facturas',
      'bizcocho',
      'criollo',
      'figaza',
      'pan rallado',
      'prepizza',
      'tapa empanada',
      'tapa tarta',
      'pan dulce',
      'budin',
      'budín',
      'torta',
    ],
  },
  {
    category: 'Limpieza',
    keywords: [
      'detergente',
      'lavandina',
      'cloro',
      'jabon liquido',
      'jabón líquido',
      'jabon en polvo',
      'jabón en polvo',
      'suavizante',
      'esponja',
      'trapo',
      'rejilla',
      'escoba',
      'secador',
      'desinfectante',
      'lysoform',
      'papel higienico',
      'papel higiénico',
      'rollo cocina',
      'servilleta',
      'bolsa residuo',
      'bolsa consorcio',
      'limpiavidrios',
      'limpiapisos',
      'cif',
      'antigrasa',
      'quitamanchas',
      'lustramuebles',
      'insecticida',
      'raid',
      'guantes',
    ],
  },
  {
    category: 'Farmacia',
    keywords: [
      'ibuprofeno',
      'paracetamol',
      'aspirina',
      'alcohol',
      'gasa',
      'curita',
      'venda',
      'crema',
      'protector solar',
      'pasta dental',
      'dentrifico',
      'cepillo dental',
      'desodorante',
      'shampoo',
      'acondicionador',
      'jabon tocador',
      'jabón tocador',
      'pañal',
      'pañales',
      'toallitas',
      'algodon',
      'algodón',
      'remedio',
      'jarabe',
      'vitamina',
      'termometro',
      'termómetro',
      'barbijos',
      'repelente',
      'talco',
      'hilo dental',
    ],
  },
  {
    category: 'Ferretería',
    keywords: [
      'tornillo',
      'clavo',
      'foco',
      'lampara',
      'lámpara',
      'led',
      'pila',
      'pilas',
      'cinta aisladora',
      'cinta',
      'pegamento',
      'silicona',
      'pintura',
      'rodillo',
      'pincel',
      'lija',
      'llave',
      'enchufe',
      'zapatilla electrica',
      'alargue',
      'precinto',
      'tarugo',
      'candado',
      'manguera',
      'destornillador',
    ],
  },
  {
    category: 'Ropa',
    keywords: [
      'remera',
      'pantalon',
      'pantalón',
      'jean',
      'media',
      'medias',
      'zapatilla',
      'calzado',
      'campera',
      'buzo',
      'camisa',
      'uniforme',
      'guardapolvo',
      'ropa interior',
    ],
  },
  {
    category: 'Electrónica',
    keywords: [
      'cargador',
      'cable usb',
      'auricular',
      'auriculares',
      'mouse',
      'teclado',
      'pendrive',
      'adaptador',
      'hdmi',
      'bateria',
      'batería',
      'parlante',
    ],
  },
  {
    category: 'Supermercado',
    keywords: [
      'leche',
      'yogur',
      'manteca',
      'queso',
      'crema de leche',
      'dulce de leche',
      'huevo',
      'huevos',
      'arroz',
      'fideo',
      'fideos',
      'pasta',
      'aceite',
      'azucar',
      'azúcar',
      'yerba',
      'cafe',
      'café',
      'te ',
      'té ',
      'mate cocido',
      'harina',
      'sal',
      'pimienta',
      'gaseosa',
      'coca',
      'agua',
      'soda',
      'jugo',
      'cerveza',
      'vino',
      'atun',
      'atún',
      'pure',
      'puré',
      'salsa',
      'mayonesa',
      'ketchup',
      'mostaza',
      'vinagre',
      'lenteja',
      'garbanzo',
      'poroto',
      'polenta',
      'avena',
      'cereal',
      'galletita',
      'mermelada',
      'fiambre',
      'jamon',
      'jamón',
      'salame',
      'helado',
    ],
  },
];

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function inferShoppingCategory(name: string, fallback = SHOPPING_CATEGORIES[0]): string {
  const norm = normalizeText(name);
  if (!norm) return fallback;

  for (const entry of CATEGORY_KEYWORD_MAP) {
    for (const kw of entry.keywords) {
      const nkw = normalizeText(kw);
      if (norm === nkw || norm.includes(nkw)) {
        return entry.category;
      }
    }
  }
  return fallback;
}

export interface ParsedBulkItem {
  id: string;
  selected: boolean;
  name: string;
  quantity: string;
  qtyCount: number;
  unitPrice: number;
  estimatedPrice: number;
  category: string;
}

export function parseBulkShoppingLines(rawText: string): ParsedBulkItem[] {
  const lines = rawText
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines
    .map((line, idx): ParsedBulkItem | null => {
      // Strip bullet prefixes or markdown checkboxes like "- [ ]", "•", "* ", "1."
      let clean = line
        .replace(/^[-•*]\s*(\[[ xX]\]\s*)?/, '')
        .replace(/^\d+[.)]\s+/, '')
        .trim();
      if (!clean) return null;

      // Extract optional trailing or inline price like "$1500", "$ 1.500", "1500$"
      let parsedPrice = 0;
      const priceMatch = clean.match(/(?:^|\s)\$\s*(\d+(?:[.,]\d{1,3})*(?:[.,]\d{1,2})?)\b/);
      if (priceMatch) {
        const rawNum = priceMatch[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.');
        const val = Number(rawNum);
        if (Number.isFinite(val) && val > 0) {
          parsedPrice = round2(val);
        }
        clean = clean.replace(priceMatch[0], ' ').trim();
      }

      // Extract leading quantity like "2 kg papas", "3x leche", "1.5 l aceite"
      let qtyCount = 1;
      let unitSuffix = 'u';
      const leadQtyMatch = clean.match(
        /^(\d+(?:[.,]\d+)?)\s*(?:x\b|×\b)?\s*(kg|g|gr|l|lt|lts|ml|u|unid(?:ades)?|pack|packs|caja|cajas|docena|botella|lata)?\s+(.+)$/i
      );

      if (leadQtyMatch) {
        const q = Number(leadQtyMatch[1].replace(',', '.'));
        if (Number.isFinite(q) && q > 0) {
          qtyCount = round2(q);
          unitSuffix = (leadQtyMatch[2] || 'u').toLowerCase();
          clean = leadQtyMatch[3].trim();
        }
      } else {
        // Check trailing "(2)" or "x2" or "2 kg"
        const trailMatch = clean.match(
          /^(.+?)\s+(?:x\s*(\d+(?:[.,]\d+)?)|\((\d+(?:[.,]\d+)?)\)|(\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|lt|lts|ml|u|pack|caja|docena))$/i
        );
        if (trailMatch) {
          const qStr = trailMatch[2] || trailMatch[3] || trailMatch[4];
          const q = Number((qStr || '1').replace(',', '.'));
          if (Number.isFinite(q) && q > 0) {
            qtyCount = round2(q);
            unitSuffix = (trailMatch[5] || 'u').toLowerCase();
            clean = trailMatch[1].trim();
          }
        }
      }

      clean = clean.replace(/[-–—:]\s*$/, '').trim();
      if (!clean) return null;

      // Capitalize first letter nicely
      const finalName = (clean.charAt(0).toUpperCase() + clean.slice(1)).slice(0, 120);
      const quantity = `${Number.isInteger(qtyCount) ? qtyCount : qtyCount} ${unitSuffix}`.slice(0, 40);
      const category = inferShoppingCategory(finalName);

      return {
        id: `bulk_${idx}_${finalName.slice(0, 12)}`,
        selected: true,
        name: finalName,
        quantity,
        qtyCount,
        unitPrice: parsedPrice,
        estimatedPrice: round2(parsedPrice * qtyCount),
        category,
      };
    })
    .filter((x): x is ParsedBulkItem => x !== null);
}

export interface ProductPriceTrend {
  name: string;
  category: string;
  latestPrice: number;
  previousPrice?: number;
  deltaAmount?: number;
  deltaPercent?: number;
  avgPrice: number;
  purchaseCount: number;
  lastPurchasedAt: string;
  lastQuantityLabel: string;
  itemSample: ShoppingItem;
}

export function computeProductPriceTrends(items: ShoppingItem[]): ProductPriceTrend[] {
  const byName = new Map<string, ShoppingItem[]>();

  items.forEach((item) => {
    if (!item.checked) return;
    const unit =
      typeof item.unitPrice === 'number' && item.unitPrice > 0
        ? item.unitPrice
        : typeof item.actualPrice === 'number' && item.actualPrice > 0
        ? round2(item.actualPrice / Math.max(item.purchasedQty || getItemQtyCount(item), 1))
        : 0;
    if (unit <= 0) return;

    const key = normalizeText(item.name);
    if (!key) return;
    const arr = byName.get(key) || [];
    arr.push(item);
    byName.set(key, arr);
  });

  const trends: ProductPriceTrend[] = [];
  byName.forEach((group) => {
    const sorted = [...group].sort((a, b) =>
      (b.purchasedAt || '').localeCompare(a.purchasedAt || '')
    );
    const getUnit = (it: ShoppingItem) =>
      typeof it.unitPrice === 'number' && it.unitPrice > 0
        ? round2(it.unitPrice)
        : round2((it.actualPrice || 0) / Math.max(it.purchasedQty || getItemQtyCount(it), 1));

    const latest = sorted[0];
    const latestPrice = getUnit(latest);
    const previous = sorted.length > 1 ? sorted[1] : undefined;
    const previousPrice = previous ? getUnit(previous) : undefined;
    const deltaAmount =
      typeof previousPrice === 'number' && previousPrice > 0
        ? round2(latestPrice - previousPrice)
        : undefined;
    const deltaPercent =
      typeof previousPrice === 'number' && previousPrice > 0 && typeof deltaAmount === 'number'
        ? Math.round((deltaAmount / previousPrice) * 100)
        : undefined;

    const prices = sorted.map(getUnit).filter((p) => p > 0);
    const avgPrice = prices.length > 0 ? round2(prices.reduce((s, p) => s + p, 0) / prices.length) : latestPrice;

    trends.push({
      name: latest.name,
      category: latest.category,
      latestPrice,
      previousPrice,
      deltaAmount,
      deltaPercent,
      avgPrice,
      purchaseCount: sorted.length,
      lastPurchasedAt: latest.purchasedAt || '',
      lastQuantityLabel: latest.presentation || latest.quantity,
      itemSample: latest,
    });
  });

  return trends.sort((a, b) => b.purchaseCount - a.purchaseCount || a.name.localeCompare(b.name));
}

export interface EssentialGroup {
  category: string;
  items: { name: string; defaultQty: string }[];
}

export const HOUSEHOLD_ESSENTIALS_GROUPS: EssentialGroup[] = [
  {
    category: 'Supermercado',
    items: [
      { name: 'Leche entera / descremada', defaultQty: '2 L' },
      { name: 'Huevos', defaultQty: '1 docena' },
      { name: 'Aceite de girasol / oliva', defaultQty: '1 u' },
      { name: 'Arroz largo fino', defaultQty: '1 kg' },
      { name: 'Fideos secos', defaultQty: '2 u' },
      { name: 'Yerba mate / Café', defaultQty: '1 kg' },
      { name: 'Azúcar', defaultQty: '1 kg' },
      { name: 'Queso cremoso / rallado', defaultQty: '1 u' },
      { name: 'Yogur bebible / firme', defaultQty: '2 u' },
      { name: 'Manteca', defaultQty: '1 u' },
      { name: 'Puré de tomate', defaultQty: '2 u' },
      { name: 'Harina 000 / leudante', defaultQty: '1 kg' },
    ],
  },
  {
    category: 'Verdulería',
    items: [
      { name: 'Papas', defaultQty: '2 kg' },
      { name: 'Cebollas', defaultQty: '1 kg' },
      { name: 'Tomates', defaultQty: '1 kg' },
      { name: 'Lechuga / Rúcula', defaultQty: '1 u' },
      { name: 'Zanahorias', defaultQty: '1 kg' },
      { name: 'Bananas', defaultQty: '1 kg' },
      { name: 'Manzanas', defaultQty: '1 kg' },
      { name: 'Limones', defaultQty: '500 g' },
    ],
  },
  {
    category: 'Carnicería',
    items: [
      { name: 'Pechuga de pollo', defaultQty: '1 kg' },
      { name: 'Carne picada', defaultQty: '1 kg' },
      { name: 'Milanesas', defaultQty: '1 kg' },
      { name: 'Bifes / Cortes', defaultQty: '1 kg' },
      { name: 'Filet de pescado', defaultQty: '1 kg' },
    ],
  },
  {
    category: 'Panadería',
    items: [
      { name: 'Pan lactal / integral', defaultQty: '1 u' },
      { name: 'Pan fresco del día', defaultQty: '1 kg' },
      { name: 'Tapas de empanadas / tarta', defaultQty: '2 u' },
    ],
  },
  {
    category: 'Limpieza',
    items: [
      { name: 'Jabón líquido para ropa', defaultQty: '1 u' },
      { name: 'Suavizante para ropa', defaultQty: '1 u' },
      { name: 'Detergente vajilla', defaultQty: '1 u' },
      { name: 'Lavandina / Desinfectante', defaultQty: '1 u' },
      { name: 'Papel higiénico', defaultQty: '1 pack' },
      { name: 'Rollo de cocina', defaultQty: '1 pack' },
      { name: 'Bolsas de residuos', defaultQty: '1 u' },
      { name: 'Esponja cocina', defaultQty: '1 u' },
    ],
  },
  {
    category: 'Farmacia',
    items: [
      { name: 'Pasta dental', defaultQty: '1 u' },
      { name: 'Shampoo y acondicionador', defaultQty: '1 u' },
      { name: 'Jabón de tocador', defaultQty: '3 u' },
      { name: 'Desodorante', defaultQty: '1 u' },
      { name: 'Ibuprofeno / Analgésico', defaultQty: '1 caja' },
      { name: 'Alcohol etílico', defaultQty: '1 u' },
    ],
  },
];
