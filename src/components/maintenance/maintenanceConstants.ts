import type {
  HomeAsset,
  HomeHistoryLog,
  HomeMaintenanceExpense,
  HomeMaintenancePlan,
  RepairRecord,
} from '../../types';

export const HOME_INVENTORY_CATEGORIES = [
  'Electricidad',
  'Plomería',
  'Gas',
  'Pintura',
  'Techos y paredes',
  'Puertas y ventanas',
  'Muebles',
  'Electrodomésticos',
  'Climatización',
  'Jardín y exteriores',
  'Piscinas',
  'Seguridad',
  'Otros',
] as const;

export const HOME_PROVIDER_SPECIALTIES = [
  'Electricistas',
  'Plomeros',
  'Gasistas',
  'Pintores',
  'Albañiles',
  'Técnicos',
  'Jardineros',
  'Otros',
] as const;

export const HOME_EXPENSE_CATEGORIES = [
  'Materiales',
  'Mano de obra',
  'Reparaciones',
  'Herramientas',
  'Servicios técnicos',
  'Mejoras de la vivienda',
] as const;

export const HOME_FREQUENCIES: {
  value: HomeMaintenancePlan['frequency'];
  label: string;
  defaultDays: number;
}[] = [
  { value: 'daily', label: 'Diario', defaultDays: 1 },
  { value: 'weekly', label: 'Semanal', defaultDays: 7 },
  { value: 'monthly', label: 'Mensual', defaultDays: 30 },
  { value: 'quarterly', label: 'Trimestral', defaultDays: 90 },
  { value: 'semiannual', label: 'Semestral', defaultDays: 180 },
  { value: 'annual', label: 'Anual', defaultDays: 365 },
  { value: 'custom', label: 'Personalizado', defaultDays: 45 },
];

export const FREQUENCY_LABELS: Record<HomeMaintenancePlan['frequency'], string> = {
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
  custom: 'Personalizado',
};

export const ASSET_STATUS_META: Record<
  HomeAsset['status'],
  { label: string; toneClass: string }
> = {
  operational: {
    label: 'Operativo',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
  },
  needs_maintenance: {
    label: 'Requiere revisión',
    toneClass: 'text-amber-700 dark:text-amber-400',
  },
  in_repair: {
    label: 'En reparación',
    toneClass: 'text-rose-700 dark:text-rose-400',
  },
  retired: {
    label: 'Dado de baja',
    toneClass: 'text-slate-500 dark:text-slate-400',
  },
};

export const REPAIR_STATUS_META: Record<
  RepairRecord['status'],
  { label: string; toneClass: string; isOpen: boolean }
> = {
  pending: {
    label: 'Pendiente',
    toneClass: 'text-amber-700 dark:text-amber-400',
    isOpen: true,
  },
  in_review: {
    label: 'En revisión',
    toneClass: 'text-sky-700 dark:text-sky-400',
    isOpen: true,
  },
  quoted: {
    label: 'Presupuestado',
    toneClass: 'text-indigo-700 dark:text-indigo-400',
    isOpen: true,
  },
  in_progress: {
    label: 'En reparación',
    toneClass: 'text-orange-700 dark:text-orange-400',
    isOpen: true,
  },
  completed: {
    label: 'Finalizado',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
    isOpen: false,
  },
  cancelled: {
    label: 'Cancelado',
    toneClass: 'text-slate-500 dark:text-slate-400',
    isOpen: false,
  },
};

export const PRIORITY_META: Record<
  'low' | 'medium' | 'high' | 'urgent',
  { label: string; toneClass: string }
> = {
  low: { label: 'Baja', toneClass: 'text-slate-600 dark:text-slate-400' },
  medium: { label: 'Media', toneClass: 'text-sky-700 dark:text-sky-400' },
  high: { label: 'Alta', toneClass: 'text-amber-700 dark:text-amber-400' },
  urgent: { label: 'Urgente', toneClass: 'text-rose-700 dark:text-rose-400' },
};

export const PLAN_STATUS_META: Record<
  HomeMaintenancePlan['status'],
  { label: string; toneClass: string }
> = {
  pending: { label: 'Pendiente', toneClass: 'text-amber-700 dark:text-amber-400' },
  in_progress: { label: 'En curso', toneClass: 'text-sky-700 dark:text-sky-400' },
  completed: { label: 'Al día', toneClass: 'text-emerald-700 dark:text-emerald-400' },
  paused: { label: 'Pausado', toneClass: 'text-slate-500 dark:text-slate-400' },
};

export const EXPENSE_STATUS_META: Record<
  HomeMaintenanceExpense['status'],
  { label: string; toneClass: string }
> = {
  pending: { label: 'En evaluación', toneClass: 'text-amber-700 dark:text-amber-400' },
  approved: { label: 'Aprobado', toneClass: 'text-sky-700 dark:text-sky-400' },
  rejected: { label: 'Descartado', toneClass: 'text-slate-500 dark:text-slate-400' },
  paid: { label: 'Pagado', toneClass: 'text-emerald-700 dark:text-emerald-400' },
};

export const HISTORY_EVENT_META: Record<
  HomeHistoryLog['eventType'],
  { label: string; toneClass: string }
> = {
  maintenance: { label: 'Mantenimiento', toneClass: 'text-sky-700 dark:text-sky-400' },
  repair: { label: 'Reparación', toneClass: 'text-orange-700 dark:text-orange-400' },
  improvement: { label: 'Mejora', toneClass: 'text-emerald-700 dark:text-emerald-400' },
  installation: { label: 'Instalación / Alta', toneClass: 'text-indigo-700 dark:text-indigo-400' },
  inspection: { label: 'Inspección', toneClass: 'text-amber-700 dark:text-amber-400' },
  warranty: { label: 'Garantía', toneClass: 'text-teal-700 dark:text-teal-400' },
};

export interface MaintenancePreset {
  id: string;
  title: string;
  category: string;
  frequency: HomeMaintenancePlan['frequency'];
  priority: HomeMaintenancePlan['priority'];
  location: string;
  notes: string;
}

export const HOME_PREVENTIVE_PRESETS: MaintenancePreset[] = [
  {
    id: 'elec_check',
    title: 'Revisar instalaciones eléctricas',
    category: 'Electricidad',
    frequency: 'monthly',
    priority: 'high',
    location: 'Tablero principal',
    notes: 'Probar botón Test de disyuntor diferencial, revisar llaves térmicas y tomas con carga alta.',
  },
  {
    id: 'ac_filters',
    title: 'Limpiar filtros de aire acondicionado',
    category: 'Climatización',
    frequency: 'quarterly',
    priority: 'medium',
    location: 'Ambientes climatizados',
    notes: 'Lavar filtros con agua tibia, desinfectar rejillas y revisar drenaje de condensación.',
  },
  {
    id: 'calefon_service',
    title: 'Revisar calefón / termotanque',
    category: 'Gas',
    frequency: 'semiannual',
    priority: 'high',
    location: 'Lavadero / Cocina',
    notes: 'Purgar sedimentos, verificar quemador, tiraje y ausencia de pérdidas o coloración de llama.',
  },
  {
    id: 'gutters_clean',
    title: 'Limpiar canaletas y desagües',
    category: 'Techos y paredes',
    frequency: 'quarterly',
    priority: 'medium',
    location: 'Techo y aleros',
    notes: 'Retirar hojas y sedimentos para evitar desbordes y filtraciones en lluvia.',
  },
  {
    id: 'humidity_check',
    title: 'Controlar humedad en muros y sellados',
    category: 'Techos y paredes',
    frequency: 'semiannual',
    priority: 'medium',
    location: 'Baños, zócalos y medianeras',
    notes: 'Inspeccionar juntas de silicona, pintura ampollada y ventilación de baños.',
  },
  {
    id: 'paint_walls',
    title: 'Pintar paredes y retoques protectores',
    category: 'Pintura',
    frequency: 'annual',
    priority: 'low',
    location: 'Frente y zonas de alto tránsito',
    notes: 'Repasar sectores desgastados, rejas y aberturas exteriores.',
  },
  {
    id: 'roof_inspect',
    title: 'Revisar techos, membrana y tejas',
    category: 'Techos y paredes',
    frequency: 'semiannual',
    priority: 'high',
    location: 'Cubierta superior',
    notes: 'Verificar estado de membrana asfáltica, babetas y fijaciones de chapas o tejas.',
  },
  {
    id: 'water_tank',
    title: 'Limpiar tanques de agua y cisterna',
    category: 'Plomería',
    frequency: 'semiannual',
    priority: 'urgent',
    location: 'Reserva de agua',
    notes: 'Vaciar, cepillar paredes, desinfectar y controlar cierre de flotante y tapa sanitaria.',
  },
  {
    id: 'faucets_check',
    title: 'Revisar griferías, válvulas y flexibles',
    category: 'Plomería',
    frequency: 'quarterly',
    priority: 'medium',
    location: 'Cocina y baños',
    notes: 'Controlar goteos, aireadores, llaves de paso y estado de flexibles bajo mesada.',
  },
];

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function addMonthsISO(baseIso: string, months: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1 + months, d || 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function addYearsISO(baseIso: string, years = 1): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date((y || new Date().getFullYear()) + years, (m || 1) - 1, d || 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function diffDaysISO(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const tMs = Date.UTC(ty || 1970, (tm || 1) - 1, td || 1);
  const bMs = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((tMs - bMs) / 86400000);
}

export function computeNextPlanDate(
  baseIso: string,
  frequency: HomeMaintenancePlan['frequency'],
  customIntervalDays?: number
): string {
  switch (frequency) {
    case 'daily':
      return addDaysISO(baseIso, 1);
    case 'weekly':
      return addDaysISO(baseIso, 7);
    case 'monthly':
      return addMonthsISO(baseIso, 1);
    case 'quarterly':
      return addMonthsISO(baseIso, 3);
    case 'semiannual':
      return addMonthsISO(baseIso, 6);
    case 'annual':
      return addYearsISO(baseIso, 1);
    case 'custom':
      return addDaysISO(baseIso, Math.max(1, customIntervalDays || 30));
  }
}

export function getMonthDaysMatrix(year: number, monthIndex: number): (string | null)[][] {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDate = new Date(year, monthIndex + 1, 0).getDate();
  const startDow = (firstDay.getDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let day = 1; day <= lastDate; day++) {
    cells.push(`${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function getWeekDatesISO(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  const dow = (dt.getDay() + 6) % 7;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() - dow);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    return `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
  });
}

export interface UnifiedHistoryRow {
  id: string;
  source: 'manual' | 'repair' | 'plan' | 'asset';
  rawId: string;
  eventType: HomeHistoryLog['eventType'];
  title: string;
  description: string;
  date: string;
  performedBy: string;
  cost: number;
  budgetAmount?: number;
  assetId?: string;
  assetName?: string;
  location?: string;
  photoAttachmentId?: string;
  invoiceAttachmentId?: string;
  notes?: string;
}

export function buildUnifiedHousingHistory(params: {
  homeHistoryLogs: HomeHistoryLog[];
  repairs: RepairRecord[];
  homeMaintPlans: HomeMaintenancePlan[];
  assets: HomeAsset[];
}): UnifiedHistoryRow[] {
  const rows: UnifiedHistoryRow[] = [];

  for (const log of params.homeHistoryLogs) {
    rows.push({
      id: `log_${log.id}`,
      source: 'manual',
      rawId: log.id,
      eventType: log.eventType,
      title: log.title,
      description: log.description,
      date: log.date,
      performedBy: log.performedBy,
      cost: log.cost || 0,
      budgetAmount: log.budgetAmount,
      assetId: log.assetId,
      assetName: log.assetName,
      location: log.location,
      photoAttachmentId: log.photoAttachmentId,
      invoiceAttachmentId: log.invoiceAttachmentId,
      notes: log.notes,
    });
  }

  for (const r of params.repairs) {
    rows.push({
      id: `rep_${r.id}`,
      source: 'repair',
      rawId: r.id,
      eventType: 'repair',
      title: `${r.targetName}: ${r.issue}`,
      description:
        r.resultNotes ||
        r.workDone ||
        `Estado: ${REPAIR_STATUS_META[r.status]?.label || r.status}`,
      date: r.date,
      performedBy: r.technician || r.assigneeName || 'Sin asignar',
      cost: r.cost || 0,
      budgetAmount: r.budgetAmount,
      assetId: r.targetId,
      assetName: r.targetName,
      location: r.location,
      photoAttachmentId: r.problemPhotoId,
      invoiceAttachmentId: r.receiptAttachmentId,
      notes: r.notes,
    });
  }

  for (const p of params.homeMaintPlans) {
    if (!p.lastDoneDate) continue;
    rows.push({
      id: `plan_${p.id}`,
      source: 'plan',
      rawId: p.id,
      eventType: 'maintenance',
      title: p.title,
      description: `Plan preventivo (${FREQUENCY_LABELS[p.frequency]}) completado el ${p.lastDoneDate}.`,
      date: p.lastDoneDate,
      performedBy: p.providerName || p.assigneeName || 'Familia',
      cost: p.estimatedCost || 0,
      assetId: p.assetId,
      assetName: p.assetName,
      location: p.location,
      invoiceAttachmentId: p.attachmentId,
      notes: p.notes,
    });
  }

  for (const a of params.assets) {
    const installOrPurchase = a.installDate || a.purchaseDate;
    if (!installOrPurchase) continue;
    rows.push({
      id: `ast_${a.id}`,
      source: 'asset',
      rawId: a.id,
      eventType: 'installation',
      title: `Alta / Instalación: ${a.name}`,
      description: `${a.brand} ${a.model}${a.warrantyExpiry ? ` · Garantía hasta ${a.warrantyExpiry}` : ''}`,
      date: installOrPurchase,
      performedBy: a.providerName || 'Hogar',
      cost: a.price || 0,
      assetId: a.id,
      assetName: a.name,
      location: a.location,
      photoAttachmentId: a.photoAttachmentId,
      invoiceAttachmentId: a.certificateAttachmentId,
      notes: a.notes,
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
