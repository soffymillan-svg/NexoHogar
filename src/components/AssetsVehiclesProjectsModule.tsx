import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Filter,
  Fuel,
  Gauge,
  Hammer,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  VEHICLE_COLOR_SWATCHES,
  VEHICLE_SERVICE_CATEGORIES,
  VEHICLE_TYPE_LABELS,
  type HomeAsset,
  type HomeProject,
  type RepairRecord,
  type ToolLoan,
  type Vehicle,
  type VehicleLog,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';
import { Vehicle3DPreview } from './Vehicle3DPreview';

function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function addYearsISO(baseIso: string, years = 1): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date((y || new Date().getFullYear()) + years, (m || 1) - 1, d || 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function diffDaysISO(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const tMs = Date.UTC(ty || 1970, (tm || 1) - 1, td || 1);
  const bMs = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((tMs - bMs) / 86400000);
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const lines = rows.map((row) =>
    row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
  );
  const blob = new Blob([`\ufeff${[headers.join(','), ...lines].join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface ProjectChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

const PROJECT_TEMPLATES: {
  id: string;
  label: string;
  title: string;
  category: string;
  materials: string;
  subtasks: string[];
}[] = [
  {
    id: 'paint',
    label: 'Pintura de ambiente',
    title: 'Pintar habitación / living',
    category: 'Pintura',
    materials: 'Pintura látex, fijador, rodillo, pincel, cinta de enmascarar, lija fina',
    subtasks: ['Mover muebles y cubrir pisos', 'Lijar y aplicar enduido', 'Aplicar 2 manos de pintura', 'Retirar cinta y limpiar'],
  },
  {
    id: 'bath_kitchen',
    label: 'Renovación baño / cocina',
    category: 'Remodelación',
    title: 'Renovación de grifería y sellado',
    materials: 'Grifería nueva, teflón, silicona antihongos, flexibles',
    subtasks: ['Cortar llave de paso', 'Retirar grifería anterior', 'Instalar nueva y verificar pérdidas', 'Sellar juntas con silicona'],
  },
  {
    id: 'roof',
    label: 'Impermeabilización techo',
    title: 'Impermeabilizar techo y canaletas',
    category: 'Construcción / Ampliación',
    materials: 'Membrana líquida, venda geotextil, sellador poliuretánico',
    subtasks: ['Limpiar hojas y polvo', 'Sellar grietas y uniones', 'Aplicar primera mano diluida', 'Aplicar 2 manos finales cruzadas'],
  },
  {
    id: 'led',
    label: 'Iluminación LED',
    title: 'Actualizar luminarias a LED',
    category: 'Mejora de instalaciones',
    materials: 'Plafones LED, cinta aisladora, borneras, tarugos y tornillos',
    subtasks: ['Cortar disyuntor general', 'Retirar artefactos antiguos', 'Conectar y fijar luminarias LED', 'Probar encendido y limpieza'],
  },
];

function parseProjectChecklist(jsonStr?: string): ProjectChecklistItem[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is ProjectChecklistItem =>
        Boolean(x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.done === 'boolean')
    );
  } catch {
    return [];
  }
}

export const MaintenanceAndWarrantiesModule: React.FC<{ initialTab?: 'assets' | 'repairs' | 'warranties' }> = ({
  initialTab = 'assets',
}) => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { assets, repairs, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [tab, setTab] = useState<'assets' | 'repairs' | 'warranties'>(initialTab);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetStatusFilter, setAssetStatusFilter] = useState<'all' | HomeAsset['status']>('all');
  const [warrantyFilter, setWarrantyFilter] = useState<'all' | 'active' | 'expiring_30' | 'expired'>('all');
  const [repairSearch, setRepairSearch] = useState('');
  const [repairStatusFilter, setRepairStatusFilter] = useState<'all' | RepairRecord['status']>('all');
  const [maintMsg, setMaintMsg] = useState<string | null>(null);
  const [copiedSerialId, setCopiedSerialId] = useState<string | null>(null);
  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('maintenance') || canWrite('warranties');
  const canSyncFinances = canWrite('finances');
  const canSyncCalendar = canWrite('calendar');
  const today = todayISO();

  // Asset form
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [aName, setAName] = useState('');
  const [aCat, setACat] = useState('Electrodoméstico');
  const [aBrand, setABrand] = useState('');
  const [aModel, setAModel] = useState('');
  const [aSerial, setASerial] = useState('');
  const [aPurchaseDate, setAPurchaseDate] = useState(today);
  const [aPrice, setAPrice] = useState('');
  const [aWarranty, setAWarranty] = useState('');
  const [aReturn, setAReturn] = useState('');
  const [aStatus, setAStatus] = useState<HomeAsset['status']>('operational');
  const [aNotes, setANotes] = useState('');
  const [aAttachmentId, setAAttachmentId] = useState<string | undefined>(undefined);

  // Repair form
  const [editingRepairId, setEditingRepairId] = useState<string | null>(null);
  const [rTargetId, setRTargetId] = useState('');
  const [rTarget, setRTarget] = useState('');
  const [rDate, setRDate] = useState(today);
  const [rIssue, setRIssue] = useState('');
  const [rWork, setRWork] = useState('');
  const [rTech, setRTech] = useState('');
  const [rCost, setRCost] = useState('');
  const [rNext, setRNext] = useState('');
  const [rStatus, setRStatus] = useState<RepairRecord['status']>('completed');
  const [rNotes, setRNotes] = useState('');
  const [rAttachmentId, setRAttachmentId] = useState<string | undefined>(undefined);
  const [rSyncFinances, setRSyncFinances] = useState(true);

  const resetAssetForm = () => {
    setEditingAssetId(null);
    setAName('');
    setACat('Electrodoméstico');
    setABrand('');
    setAModel('');
    setASerial('');
    setAPurchaseDate(today);
    setAPrice('');
    setAWarranty('');
    setAReturn('');
    setAStatus('operational');
    setANotes('');
    setAAttachmentId(undefined);
  };

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim()) return;
    const priceNum = Math.max(0, Number(aPrice) || 0);
    if (editingAssetId) {
      await updateFamilyDoc('assets', editingAssetId, {
        name: aName.trim().slice(0, 120),
        category: aCat,
        brand: (aBrand.trim() || 'Genérico').slice(0, 80),
        model: (aModel.trim() || '-').slice(0, 80),
        serialNumber: aSerial.trim().slice(0, 80),
        purchaseDate: aPurchaseDate || '',
        price: priceNum,
        status: aStatus,
        warrantyExpiry: aWarranty || '',
        returnDeadline: aReturn || '',
        notes: aNotes.trim().slice(0, 500),
        photoAttachmentId: aAttachmentId ? aAttachmentId : deleteField(),
      });
      setMaintMsg(`Bien "${aName.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'assets',
        {
          name: aName.trim().slice(0, 120),
          category: aCat,
          brand: (aBrand.trim() || 'Genérico').slice(0, 80),
          model: (aModel.trim() || '-').slice(0, 80),
          ...(aSerial.trim() ? { serialNumber: aSerial.trim().slice(0, 80) } : {}),
          purchaseDate: aPurchaseDate,
          price: priceNum,
          status: 'operational',
          ...(aWarranty ? { warrantyExpiry: aWarranty } : {}),
          ...(aReturn ? { returnDeadline: aReturn } : {}),
          ...(aNotes.trim() ? { notes: aNotes.trim().slice(0, 500) } : {}),
          ...(aAttachmentId ? { photoAttachmentId: aAttachmentId } : {}),
        },
        'ast',
        { title: `Bien registrado: ${aName.trim()} (${aBrand.trim() || 'Hogar'})`, module: 'Hogar', amount: priceNum, isMilestone: true }
      );
      setMaintMsg(`Bien "${aName.trim()}" registrado.`);
    }
    resetAssetForm();
  };

  const resetRepairForm = () => {
    setEditingRepairId(null);
    setRTargetId('');
    setRTarget('');
    setRDate(today);
    setRIssue('');
    setRWork('');
    setRTech('');
    setRCost('');
    setRNext('');
    setRStatus('completed');
    setRNotes('');
    setRAttachmentId(undefined);
    setRSyncFinances(true);
  };

  const handleAddRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rTarget.trim() || !rIssue.trim()) return;
    const costNum = Math.max(0, Number(rCost) || 0);
    if (editingRepairId) {
      await updateFamilyDoc('repairs', editingRepairId, {
        ...(rTargetId ? { targetId: rTargetId } : { targetId: deleteField() }),
        targetName: rTarget.trim().slice(0, 120),
        date: rDate,
        issue: rIssue.trim().slice(0, 300),
        workDone: rWork.trim().slice(0, 400),
        technician: rTech.trim().slice(0, 100),
        cost: costNum,
        nextMaintenanceDate: rNext || '',
        status: rStatus,
        notes: rNotes.trim().slice(0, 400),
        receiptAttachmentId: rAttachmentId ? rAttachmentId : deleteField(),
      });
      setMaintMsg(`Reparación de "${rTarget.trim()}" actualizada.`);
    } else {
      await createFamilyDoc(
        'repairs',
        {
          ...(rTargetId ? { targetId: rTargetId } : {}),
          targetName: rTarget.trim().slice(0, 120),
          date: rDate,
          issue: rIssue.trim().slice(0, 300),
          ...(rWork.trim() ? { workDone: rWork.trim().slice(0, 400) } : {}),
          ...(rTech.trim() ? { technician: rTech.trim().slice(0, 100) } : {}),
          cost: costNum,
          ...(rNext ? { nextMaintenanceDate: rNext } : {}),
          status: rStatus,
          ...(rNotes.trim() ? { notes: rNotes.trim().slice(0, 400) } : {}),
          ...(rAttachmentId ? { receiptAttachmentId: rAttachmentId } : {}),
        },
        'rep',
        { title: `Reparación: ${rTarget.trim()}`, module: 'Mantenimiento', amount: costNum, isMilestone: true }
      );

      if (rTargetId) {
        const nextAssetStatus: HomeAsset['status'] =
          rStatus === 'completed' ? 'operational' : rStatus === 'in_progress' ? 'in_repair' : 'needs_maintenance';
        await updateFamilyDoc('assets', rTargetId, { status: nextAssetStatus });
      }

      if (rSyncFinances && canSyncFinances && costNum > 0) {
        await createFamilyDoc('finances', {
          type: 'extraordinary_expense',
          amount: costNum,
          date: rDate || today,
          time: nowTimeHHMM(),
          description: `Reparación: ${rTarget.trim()} — ${rIssue.trim()}`.slice(0, 180),
          category: 'Reparaciones',
          memberUid: currentMember?.uid || authUser?.uid || 'family',
          memberName: currentMember?.displayName || 'Integrante',
          paymentMethod: 'Efectivo / Transferencia',
          accountName: 'Cuenta familiar',
          isRecurring: false,
          ...(rAttachmentId ? { receiptAttachmentId: rAttachmentId } : {}),
        }, 'tx');
      }
      setMaintMsg(`Reparación de "${rTarget.trim()}" registrada.`);
    }
    resetRepairForm();
  };

  const assetKpis = useMemo(() => {
    const totalValue = assets.reduce((s, a) => s + (a.price || 0), 0);
    const activeWarranties = assets.filter((a) => a.warrantyExpiry && a.warrantyExpiry >= today).length;
    const soonWindow = addDaysISO(today, 30);
    const expiringSoon = assets.filter(
      (a) =>
        (a.warrantyExpiry && a.warrantyExpiry >= today && a.warrantyExpiry <= soonWindow) ||
        (a.returnDeadline && a.returnDeadline >= today && a.returnDeadline <= soonWindow)
    );
    const openRepairs = repairs.filter((r) => r.status !== 'completed').length;
    const totalRepairCost = repairs.reduce((s, r) => s + (r.cost || 0), 0);
    const needMaintCount = assets.filter((a) => a.status === 'needs_maintenance' || a.status === 'in_repair').length;
    return {
      totalValue,
      activeWarranties,
      expiringSoon,
      openRepairs,
      totalRepairCost,
      needMaintCount,
    };
  }, [assets, repairs, today]);

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    const soonWindow = addDaysISO(today, 30);
    return assets
      .filter((a) => (tab === 'warranties' ? Boolean(a.warrantyExpiry || a.returnDeadline) : true))
      .filter((a) => (assetStatusFilter === 'all' ? true : a.status === assetStatusFilter))
      .filter((a) => {
        if (tab !== 'warranties' || warrantyFilter === 'all') return true;
        const refDate = a.warrantyExpiry || a.returnDeadline || '';
        if (!refDate) return false;
        if (warrantyFilter === 'active') return refDate >= today;
        if (warrantyFilter === 'expiring_30') return refDate >= today && refDate <= soonWindow;
        return refDate < today;
      })
      .filter((a) =>
        q
          ? `${a.name} ${a.brand} ${a.model} ${a.category} ${a.serialNumber || ''} ${a.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      );
  }, [assets, tab, assetStatusFilter, warrantyFilter, assetSearch, today]);

  const filteredRepairs = useMemo(() => {
    const q = repairSearch.trim().toLowerCase();
    return repairs
      .filter((r) => (repairStatusFilter === 'all' ? true : r.status === repairStatusFilter))
      .filter((r) =>
        q ? `${r.targetName} ${r.issue} ${r.workDone || ''} ${r.technician || ''} ${r.notes || ''}`.toLowerCase().includes(q) : true
      )
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [repairs, repairStatusFilter, repairSearch]);

  const handleExportCsv = () => {
    if (tab === 'repairs') {
      downloadCsvFile(
        `reparaciones_${today}.csv`,
        ['Bien', 'Fecha', 'Problema', 'Trabajo', 'Técnico', 'Estado', 'Costo', 'Próx. Mantenimiento'],
        filteredRepairs.map((r) => [
          r.targetName,
          r.date,
          r.issue,
          r.workDone || '',
          r.technician || '',
          r.status === 'completed' ? 'Completada' : r.status === 'in_progress' ? 'En curso' : 'Pendiente',
          r.cost || 0,
          r.nextMaintenanceDate || '',
        ])
      );
    } else {
      downloadCsvFile(
        `bienes_y_garantias_${today}.csv`,
        ['Nombre', 'Categoría', 'Marca', 'Modelo', 'N° Serie', 'Compra', 'Precio', 'Garantía', 'Devolución', 'Estado'],
        filteredAssets.map((a) => [
          a.name,
          a.category,
          a.brand,
          a.model,
          a.serialNumber || '',
          a.purchaseDate || '',
          a.price || 0,
          a.warrantyExpiry || '',
          a.returnDeadline || '',
          a.status,
        ])
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Mantenimiento, Reparaciones y Garantías
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Fichas técnicas de bienes del hogar, vencimientos de garantía, historial técnico y sincronización con finanzas y calendario.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={tab === 'repairs' ? filteredRepairs.length === 0 : filteredAssets.length === 0}
          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Bienes registrados</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{assets.length}</p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Valor total {formatMoney(assetKpis.totalValue, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Garantías vigentes</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {assetKpis.activeWarranties}
          </p>
          <p className={`mt-0.5 text-xs tabular-nums ${assetKpis.expiringSoon.length > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-500'}`}>
            {assetKpis.expiringSoon.length > 0
              ? `${assetKpis.expiringSoon.length} vence(n) en ≤30 días`
              : 'Sin vencimientos cercanos'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Reparaciones abiertas</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${assetKpis.openRepairs > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
            {assetKpis.openRepairs}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {assetKpis.needMaintCount} bien(es) con alerta técnica
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Gasto en reparaciones</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(assetKpis.totalRepairCost, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{repairs.length} intervención(es)</p>
        </div>
      </div>

      {/* Expiring Warranty Banner */}
      {assetKpis.expiringSoon.length > 0 && tab !== 'warranties' && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{assetKpis.expiringSoon.length} cobertura(s)</strong> próximas a vencer en 30 días:{' '}
              {assetKpis.expiringSoon.slice(0, 3).map((a) => a.name).join(', ')}
              {assetKpis.expiringSoon.length > 3 ? ` (+${assetKpis.expiringSoon.length - 3})` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('warranties');
              setWarrantyFilter('expiring_30');
            }}
            className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap"
          >
            Revisar vencimientos →
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit max-w-full">
          {[
            { id: 'assets', label: `Fichas de bienes (${assets.length})` },
            { id: 'repairs', label: `Historial de reparaciones (${repairs.length})` },
            { id: 'warranties', label: `Garantías y devoluciones (${assets.filter((a) => a.warrantyExpiry || a.returnDeadline).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === t.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {maintMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{maintMsg}</span>
          <button type="button" onClick={() => setMaintMsg(null)} aria-label="Cerrar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(tab === 'assets' || tab === 'warranties') && (
        <div className="space-y-5">
          {editable && (
            <form onSubmit={handleAddAsset} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                placeholder="Nombre (ej. Heladera / Aire Split)"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <select
                value={aCat}
                onChange={(e) => setACat(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="Electrodoméstico">Electrodoméstico</option>
                <option value="Televisor / Audio">Televisor / Audio</option>
                <option value="Aire acondicionado">Aire acondicionado</option>
                <option value="Computadora">Computadora</option>
                <option value="Instalación eléctrica">Instalación eléctrica</option>
                <option value="Instalación de agua">Instalación de agua</option>
                <option value="Techo / Estructura">Techo / Puertas / Ventanas</option>
                <option value="Mueble">Mueble</option>
                <option value="Herramienta">Herramienta</option>
              </select>
              <input
                type="text"
                value={aBrand}
                onChange={(e) => setABrand(e.target.value)}
                placeholder="Marca"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={aModel}
                  onChange={(e) => setAModel(e.target.value)}
                  placeholder="Modelo"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={aSerial}
                  onChange={(e) => setASerial(e.target.value)}
                  placeholder="N° serie (opc.)"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Fecha de compra</label>
                <input
                  type="date"
                  value={aPurchaseDate}
                  onChange={(e) => setAPurchaseDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Precio</label>
                <input
                  type="number"
                  min="0"
                  value={aPrice}
                  onChange={(e) => setAPrice(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Vencimiento garantía</label>
                <input
                  type="date"
                  value={aWarranty}
                  onChange={(e) => setAWarranty(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Límite devolución</label>
                <input
                  type="date"
                  value={aReturn}
                  onChange={(e) => setAReturn(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <input
                type="text"
                maxLength={500}
                value={aNotes}
                onChange={(e) => setANotes(e.target.value)}
                placeholder="Notas, ubicación o tienda de compra (opcional)"
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <div className="flex items-center">
                <AttachmentField
                  attachmentId={aAttachmentId}
                  onChange={setAAttachmentId}
                  label="Factura / garantía"
                  compact
                />
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {editingAssetId && (
                  <button
                    type="button"
                    onClick={resetAssetForm}
                    className="px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium whitespace-nowrap"
                >
                  {editingAssetId ? 'Guardar cambios' : 'Guardar bien'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Buscar bien, marca, modelo, n° serie o nota..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={assetStatusFilter}
              onChange={(e) => setAssetStatusFilter(e.target.value as typeof assetStatusFilter)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los estados</option>
              <option value="operational">Operativo</option>
              <option value="needs_maintenance">Requiere mantenimiento</option>
              <option value="in_repair">En reparación</option>
              <option value="retired">Dado de baja</option>
            </select>
            {tab === 'warranties' && (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    ['all', 'Todas'],
                    ['active', 'Vigentes'],
                    ['expiring_30', '≤30 días'],
                    ['expired', 'Vencidas'],
                  ] as const
                ).map(([fid, flbl]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setWarrantyFilter(fid)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                      warrantyFilter === fid
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {flbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAssets.map((a) => {
              const warDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
              const retDays = a.returnDeadline ? diffDaysISO(a.returnDeadline, today) : null;
              const repairCount = repairs.filter(
                (r) => r.targetId === a.id || r.targetName.toLowerCase() === a.name.toLowerCase()
              ).length;
              return (
                <div key={a.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{a.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {a.brand} {a.model} · {a.category}
                        </p>
                      </div>
                      {editable && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAssetId(a.id);
                              setAName(a.name);
                              setACat(a.category);
                              setABrand(a.brand);
                              setAModel(a.model);
                              setASerial(a.serialNumber || '');
                              setAPurchaseDate(a.purchaseDate || today);
                              setAPrice(String(a.price ?? 0));
                              setAWarranty(a.warrantyExpiry || '');
                              setAReturn(a.returnDeadline || '');
                              setAStatus(a.status);
                              setANotes(a.notes || '');
                              setAAttachmentId(a.photoAttachmentId);
                            }}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                            title="Editar bien"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingAssetId === a.id) resetAssetForm();
                              deleteFamilyDoc('assets', a.id);
                            }}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            title="Eliminar bien"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 tabular-nums">
                      <p className="flex flex-wrap items-center gap-x-2">
                        <span>Compra: {a.purchaseDate || '-'}</span>
                        <span>·</span>
                        <strong className="text-slate-900 dark:text-white">{formatMoney(a.price, currency)}</strong>
                        {repairCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-slate-500">{repairCount} reparac.</span>
                          </>
                        )}
                      </p>

                      {a.serialNumber && (
                        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span>Serie: <span className="font-mono text-slate-700 dark:text-slate-200">{a.serialNumber}</span></span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(a.serialNumber || '');
                              setCopiedSerialId(a.id);
                              setTimeout(() => setCopiedSerialId((cur) => (cur === a.id ? null : cur)), 1500);
                            }}
                            className="inline-flex items-center gap-0.5 text-teal-600 dark:text-teal-400 hover:underline"
                            title="Copiar número de serie"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedSerialId === a.id ? 'Copiado' : 'Copiar'}
                          </button>
                        </p>
                      )}

                      {a.warrantyExpiry && warDays !== null && (
                        <p
                          className={`flex items-center gap-1 font-medium ${
                            warDays < 0
                              ? 'text-slate-400'
                              : warDays <= 30
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Garantía: {a.warrantyExpiry}{' '}
                            {warDays < 0
                              ? `(venció hace ${Math.abs(warDays)}d)`
                              : warDays === 0
                              ? '(vence hoy)'
                              : `(quedan ${warDays}d)`}
                          </span>
                        </p>
                      )}

                      {a.returnDeadline && retDays !== null && (
                        <p className={`font-medium ${retDays < 0 ? 'text-slate-400' : 'text-amber-600 dark:text-amber-400'}`}>
                          Devolución límite: {a.returnDeadline}{' '}
                          {retDays < 0 ? '(vencida)' : retDays === 0 ? '(hoy)' : `(en ${retDays}d)`}
                        </p>
                      )}

                      {a.notes && <p className="text-[11px] text-slate-400">{a.notes}</p>}
                    </div>

                    {a.photoAttachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={a.photoAttachmentId}
                        label="Ver factura / archivo"
                        title={`Bien · ${a.name}`}
                        compact
                      />
                    )}
                  </div>

                  {editable && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <select
                        value={a.status}
                        onChange={(e) => updateFamilyDoc('assets', a.id, { status: e.target.value as HomeAsset['status'] })}
                        className="flex-1 min-w-[130px] min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                      >
                        <option value="operational">Operativo</option>
                        <option value="needs_maintenance">Requiere mantenimiento</option>
                        <option value="in_repair">En reparación</option>
                        <option value="retired">Dado de baja</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          resetRepairForm();
                          setRTargetId(a.id);
                          setRTarget(a.name);
                          setTab('repairs');
                        }}
                        className="px-2.5 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                        title="Registrar reparación para este bien"
                      >
                        <Wrench className="w-3 h-3" />
                        Reparar
                      </button>
                      {(a.warrantyExpiry || a.returnDeadline) && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const dateRef = a.returnDeadline || a.warrantyExpiry || today;
                              await createFamilyDoc('notifications', {
                                title: `Garantía / devolución: ${a.name}`,
                                message: `${a.brand} ${a.model}${a.warrantyExpiry ? ` · Garantía hasta ${a.warrantyExpiry}` : ''}${a.returnDeadline ? ` · Devolución hasta ${a.returnDeadline}` : ''}.`,
                                module: 'Garantías',
                                severity: dateRef <= addDaysISO(today, 15) ? 'warning' : 'info',
                                targetUid: 'all',
                                dueDate: dateRef,
                                readBy: [],
                              }, 'ntf');
                              setMaintMsg(`Alerta de garantía creada para "${a.name}".`);
                            }}
                            className="p-2 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                            title="Crear alerta familiar"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                          {canSyncCalendar && (
                            <button
                              type="button"
                              onClick={async () => {
                                const dateRef = a.returnDeadline || a.warrantyExpiry || today;
                                await createFamilyDoc('events', {
                                  title: `Venc. garantía: ${a.name}`.slice(0, 140),
                                  category: 'errand',
                                  date: dateRef,
                                  time: '09:00',
                                  assigneeName: currentMember?.displayName || 'Familia',
                                  reminderLabel: '3 días antes',
                                  notes: `${a.brand} ${a.model}${a.serialNumber ? ` · Serie: ${a.serialNumber}` : ''}`.slice(0, 400),
                                }, 'evt');
                                setMaintMsg(`Se agendó el vencimiento de "${a.name}" (${dateRef}) en el Calendario.`);
                              }}
                              className="p-2 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                              title="Agendar vencimiento en Calendario"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredAssets.length === 0 && (
              <p className="text-sm text-slate-500 col-span-full py-6 text-center">
                No hay bienes que coincidan con el filtro actual.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'repairs' && (
        <div className="space-y-5">
          {editable && (
            <form onSubmit={handleAddRepair} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Vincular bien registrado (opc.)</label>
                <select
                  value={rTargetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setRTargetId(id);
                    const matched = assets.find((a) => a.id === id);
                    if (matched) setRTarget(matched.name);
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                >
                  <option value="">Instalación u otro bien manual...</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.brand})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Bien o sector</label>
                <input
                  type="text"
                  required
                  value={rTarget}
                  onChange={(e) => setRTarget(e.target.value)}
                  placeholder="Ej. Heladera / Caño cocina / Techo"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Fecha</label>
                <input
                  type="date"
                  required
                  value={rDate}
                  onChange={(e) => setRDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Problema detectado</label>
                <input
                  type="text"
                  required
                  value={rIssue}
                  onChange={(e) => setRIssue(e.target.value)}
                  placeholder="Describe la falla o síntoma"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
              <input
                type="text"
                value={rWork}
                onChange={(e) => setRWork(e.target.value)}
                placeholder="Trabajo realizado / repuestos"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                value={rTech}
                onChange={(e) => setRTech(e.target.value)}
                placeholder="Técnico, servicio o contacto"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="number"
                min="0"
                value={rCost}
                onChange={(e) => setRCost(e.target.value)}
                placeholder="Importe pagado"
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              <select
                value={rStatus}
                onChange={(e) => setRStatus(e.target.value as RepairRecord['status'])}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="pending">Pendiente</option>
                <option value="in_progress">En curso</option>
                <option value="completed">Completada</option>
              </select>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Próx. mantenimiento (opc.)</label>
                <input
                  type="date"
                  value={rNext}
                  onChange={(e) => setRNext(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
              <input
                type="text"
                maxLength={400}
                value={rNotes}
                onChange={(e) => setRNotes(e.target.value)}
                placeholder="Garantía del arreglo o notas (opcional)"
                className="sm:col-span-2 min-h-[40px] self-end rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <div className="flex items-end">
                <AttachmentField
                  attachmentId={rAttachmentId}
                  onChange={setRAttachmentId}
                  label="Presupuesto / factura"
                  compact
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4">
                {!editingRepairId && canSyncFinances && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={rSyncFinances}
                      onChange={(e) => setRSyncFinances(e.target.checked)}
                    />
                    Registrar gasto automáticamente en Finanzas
                  </label>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                {editingRepairId && (
                  <button
                    type="button"
                    onClick={resetRepairForm}
                    className="px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium whitespace-nowrap"
                >
                  {editingRepairId ? 'Guardar cambios' : 'Registrar reparación'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={repairSearch}
                  onChange={(e) => setRepairSearch(e.target.value)}
                  placeholder="Buscar reparación, técnico, falla o nota..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    ['all', 'Todas'],
                    ['pending', 'Pendientes'],
                    ['in_progress', 'En curso'],
                    ['completed', 'Completadas'],
                  ] as const
                ).map(([sid, slbl]) => (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => setRepairStatusFilter(sid)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                      repairStatusFilter === sid
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {slbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRepairs.map((r) => {
                const nextDays = r.nextMaintenanceDate ? diffDaysISO(r.nextMaintenanceDate, today) : null;
                return (
                  <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Wrench className="w-3.5 h-3.5 accent-text shrink-0" />
                        <span className="truncate">{r.targetName} — {r.issue}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2">
                        <span>{r.date}</span>
                        {r.workDone && (
                          <>
                            <span>·</span>
                            <span>{r.workDone}</span>
                          </>
                        )}
                        {r.technician && (
                          <>
                            <span>·</span>
                            <span>Técnico: {r.technician}</span>
                          </>
                        )}
                        {r.nextMaintenanceDate && nextDays !== null && (
                          <>
                            <span>·</span>
                            <span className={nextDays <= 14 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-sky-600 dark:text-sky-400'}>
                              Próx. revisión: {r.nextMaintenanceDate} ({nextDays < 0 ? 'vencida' : `en ${nextDays}d`})
                            </span>
                          </>
                        )}
                      </p>
                      {r.notes && <p className="text-[11px] text-slate-400 mt-0.5">{r.notes}</p>}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                      <AttachmentPreviewButton
                        attachmentId={r.receiptAttachmentId}
                        label="Comprobante"
                        title={`Reparación · ${r.targetName}`}
                        compact
                      />
                      {r.nextMaintenanceDate && canSyncCalendar && (
                        <button
                          type="button"
                          onClick={async () => {
                            await createFamilyDoc('events', {
                              title: `Mantenimiento: ${r.targetName}`.slice(0, 140),
                              category: 'errand',
                              date: r.nextMaintenanceDate!,
                              time: '10:00',
                              assigneeName: currentMember?.displayName || 'Familia',
                              reminderLabel: '3 días antes',
                              notes: `${r.issue}${r.technician ? ` · Técnico: ${r.technician}` : ''}`.slice(0, 400),
                            }, 'evt');
                            setMaintMsg(`Próximo mantenimiento de "${r.targetName}" agendado para el ${r.nextMaintenanceDate}.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                          title="Agendar próximo mantenimiento en Calendario"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          Agendar
                        </button>
                      )}
                      <span className="text-xs font-mono font-semibold tabular-nums mr-1">{formatMoney(r.cost, currency)}</span>
                      {editable && (
                        <>
                          <select
                            value={r.status}
                            onChange={(e) => updateFamilyDoc('repairs', r.id, { status: e.target.value })}
                            className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                          >
                            <option value="pending">Pendiente</option>
                            <option value="in_progress">En curso</option>
                            <option value="completed">Completada</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRepairId(r.id);
                              setRTargetId(r.targetId || '');
                              setRTarget(r.targetName);
                              setRDate(r.date);
                              setRIssue(r.issue);
                              setRWork(r.workDone || '');
                              setRTech(r.technician || '');
                              setRCost(String(r.cost ?? 0));
                              setRNext(r.nextMaintenanceDate || '');
                              setRStatus(r.status);
                              setRNotes(r.notes || '');
                              setRAttachmentId(r.receiptAttachmentId);
                            }}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                            title="Editar reparación"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingRepairId === r.id) resetRepairForm();
                              deleteFamilyDoc('repairs', r.id);
                            }}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            title="Eliminar reparación"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredRepairs.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Sin reparaciones que coincidan con el filtro.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const VehiclesModule: React.FC = () => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { vehicles, vehicleLogs, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('vehicles');
  const canSyncFinances = canWrite('finances');
  const today = todayISO();

  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vType, setVType] = useState<Vehicle['vehicleType']>('car');
  const [vColor, setVColor] = useState('#2563eb');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('2021');
  const [plate, setPlate] = useState('');
  const [mileage, setMileage] = useState('45000');
  const [fuel, setFuel] = useState('Nafta');
  const [insExp, setInsExp] = useState('');
  const [vtvExp, setVtvExp] = useState('');
  const [taxExp, setTaxExp] = useState('');
  const [nextOil, setNextOil] = useState('50000');
  const [oilIntervalKm, setOilIntervalKm] = useState('10000');
  const [vinOrChassis, setVinOrChassis] = useState('');
  const [vAttachmentId, setVAttachmentId] = useState<string | undefined>(undefined);
  const [autoScheduleExpiries, setAutoScheduleExpiries] = useState(true);

  const [previewTarget, setPreviewTarget] = useState<'form' | 'garage'>('garage');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  // Vehicle Log state
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [serviceSearch, setServiceSearch] = useState('');
  const [onlyForVehicleType, setOnlyForVehicleType] = useState(true);
  const [servicePresetId, setServicePresetId] = useState<string>(VEHICLE_SERVICE_CATEGORIES[0].id);
  const [logDate, setLogDate] = useState(today);
  const [logKm, setLogKm] = useState('');
  const [logLiters, setLogLiters] = useState('');
  const [logCost, setLogCost] = useState('');
  const [logWorkshop, setLogWorkshop] = useState('');
  const [logNextDueDate, setLogNextDueDate] = useState('');
  const [logNextDueKm, setLogNextDueKm] = useState('');
  const [logWarrantyNote, setLogWarrantyNote] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [logAttachmentId, setLogAttachmentId] = useState<string | undefined>(undefined);
  const [syncLogToFinances, setSyncLogToFinances] = useState(true);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  // History filters & inline odometer updater
  const [historyVehicleFilter, setHistoryVehicleFilter] = useState<string>('all');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [kmUpdateId, setKmUpdateId] = useState<string | null>(null);
  const [kmUpdateDraft, setKmUpdateDraft] = useState('');

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null,
    [vehicles, selectedVehicleId]
  );

  const activeFormVehicleType: Vehicle['vehicleType'] = activeVehicle?.vehicleType || vType;

  const filteredServiceCategories = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return VEHICLE_SERVICE_CATEGORIES.filter((s) => {
      if (onlyForVehicleType && s.applicableTypes && !s.applicableTypes.includes(activeFormVehicleType)) {
        return false;
      }
      if (!q) return true;
      return s.label.toLowerCase().includes(q) || s.group.toLowerCase().includes(q);
    });
  }, [serviceSearch, onlyForVehicleType, activeFormVehicleType]);

  const groupedServiceOptions = useMemo(() => {
    const map = new Map<string, typeof VEHICLE_SERVICE_CATEGORIES>();
    for (const item of filteredServiceCategories) {
      const arr = map.get(item.group) || [];
      arr.push(item);
      map.set(item.group, arr);
    }
    return Array.from(map.entries());
  }, [filteredServiceCategories]);

  const selectedServicePreset = useMemo(
    () =>
      VEHICLE_SERVICE_CATEGORIES.find((s) => s.id === servicePresetId) ||
      filteredServiceCategories[0] ||
      VEHICLE_SERVICE_CATEGORIES[0],
    [servicePresetId, filteredServiceCategories]
  );

  // Garage Analytics (fuel consumption, cost per km, total spent, active alerts)
  const garageStats = useMemo(() => {
    const targetLogs = activeVehicle
      ? vehicleLogs.filter((l) => l.vehicleId === activeVehicle.id)
      : vehicleLogs;
    const totalSpent = targetLogs.reduce((s, l) => s + (l.cost || 0), 0);
    const fuelLogs = targetLogs
      .filter((l) => l.logType === 'fuel' && (l.liters || 0) > 0)
      .slice()
      .sort((a, b) => a.mileage - b.mileage);
    let kmPerLiter: number | null = null;
    let litersPer100: number | null = null;
    if (fuelLogs.length >= 2) {
      const dist = fuelLogs[fuelLogs.length - 1].mileage - fuelLogs[0].mileage;
      const litersUsed = fuelLogs.slice(1).reduce((s, l) => s + (l.liters || 0), 0);
      if (dist > 0 && litersUsed > 0) {
        kmPerLiter = dist / litersUsed;
        litersPer100 = (litersUsed / dist) * 100;
      }
    }
    const sortedByKm = targetLogs.slice().sort((a, b) => a.mileage - b.mileage);
    const spanKm =
      sortedByKm.length >= 2 ? sortedByKm[sortedByKm.length - 1].mileage - sortedByKm[0].mileage : 0;
    const costPerKm = spanKm > 0 ? totalSpent / spanKm : null;

    const alertsCount = vehicles.reduce((cnt, v) => {
      let c = cnt;
      if (v.nextOilChangeKm && v.mileage >= v.nextOilChangeKm) c += 1;
      if (v.vtvExpiry && v.vtvExpiry <= today) c += 1;
      if (v.insuranceExpiry && v.insuranceExpiry <= today) c += 1;
      if (v.taxExpiry && v.taxExpiry <= today) c += 1;
      return c;
    }, 0);

    return {
      totalSpent,
      servicesCount: targetLogs.filter((l) => l.logType !== 'fuel').length,
      fuelCount: fuelLogs.length,
      kmPerLiter,
      litersPer100,
      costPerKm,
      alertsCount,
    };
  }, [activeVehicle, vehicleLogs, vehicles, today]);

  const filteredHistoryLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return vehicleLogs
      .filter((l) => (historyVehicleFilter === 'all' ? true : l.vehicleId === historyVehicleFilter))
      .filter((l) => (historyTypeFilter === 'all' ? true : l.logType === historyTypeFilter))
      .filter((l) => {
        if (!q) return true;
        const veh = vehicles.find((v) => v.id === l.vehicleId);
        const text = `${veh?.make || ''} ${veh?.model || ''} ${l.serviceCategory || ''} ${l.workshop || ''} ${l.notes || ''} ${l.warrantyNote || ''}`.toLowerCase();
        return text.includes(q);
      })
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [vehicleLogs, historyVehicleFilter, historyTypeFilter, historySearch, vehicles]);

  const preview3D = useMemo(() => {
    if (previewTarget === 'garage' && activeVehicle && !editingVehicleId) {
      return {
        vehicleType: activeVehicle.vehicleType,
        colorHex: activeVehicle.colorHex || '#2563eb',
        make: activeVehicle.make,
        model: activeVehicle.model,
        year: activeVehicle.year,
        plate: activeVehicle.plate,
        title: `${activeVehicle.make} ${activeVehicle.model} (${activeVehicle.year})`,
        subtitle: `${activeVehicle.plate} · ${activeVehicle.mileage.toLocaleString('es-AR')} km`,
        activeVehId: activeVehicle.id,
      };
    }
    return {
      vehicleType: vType,
      colorHex: vColor,
      make,
      model,
      year: Number(year) || 2021,
      plate,
      title: make.trim() || model.trim() ? `${make.trim()} ${model.trim()}`.trim() : VEHICLE_TYPE_LABELS[vType],
      subtitle: plate.trim() ? plate.trim().toUpperCase() : 'Vista previa interactiva en vivo',
      activeVehId: editingVehicleId || null,
    };
  }, [previewTarget, activeVehicle, editingVehicleId, vType, vColor, make, model, year, plate]);

  const resetVehicleForm = () => {
    setEditingVehicleId(null);
    setVType('car');
    setVColor('#2563eb');
    setMake('');
    setModel('');
    setYear('2021');
    setPlate('');
    setMileage('45000');
    setFuel('Nafta');
    setInsExp('');
    setVtvExp('');
    setTaxExp('');
    setNextOil('50000');
    setOilIntervalKm('10000');
    setVinOrChassis('');
    setVAttachmentId(undefined);
    setPreviewTarget(vehicles.length > 0 ? 'garage' : 'form');
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!make.trim() || !model.trim()) return;
    const yearVal = Math.min(2100, Math.max(1950, Math.round(Number(year) || 2020)));
    const mileageVal = Math.max(0, Math.round(Number(mileage) || 0));
    const oilVal = nextOil ? Math.max(0, Math.round(Number(nextOil))) : null;
    const oilIntVal = oilIntervalKm ? Math.max(500, Math.round(Number(oilIntervalKm))) : null;

    if (editingVehicleId) {
      await updateFamilyDoc('vehicles', editingVehicleId, {
        vehicleType: vType,
        colorHex: vColor,
        make: make.trim(),
        model: model.trim(),
        year: yearVal,
        plate: plate.trim().toUpperCase(),
        mileage: mileageVal,
        fuelType: fuel,
        insuranceExpiry: insExp || '',
        vtvExpiry: vtvExp || '',
        taxExpiry: taxExp || '',
        nextOilChangeKm: oilVal !== null && Number.isFinite(oilVal) ? oilVal : deleteField(),
        oilIntervalKm: oilIntVal !== null && Number.isFinite(oilIntVal) ? oilIntVal : deleteField(),
        vinOrChassis: vinOrChassis.trim() ? vinOrChassis.trim().toUpperCase() : deleteField(),
        attachmentId: vAttachmentId ? vAttachmentId : deleteField(),
      });
      setSelectedVehicleId(editingVehicleId);
      setAutoMsg(`Vehículo "${make.trim()} ${model.trim()}" actualizado.`);
    } else {
      const id = await createFamilyDoc(
        'vehicles',
        {
          vehicleType: vType,
          colorHex: vColor,
          make: make.trim(),
          model: model.trim(),
          year: yearVal,
          plate: plate.trim().toUpperCase(),
          mileage: mileageVal,
          fuelType: fuel,
          ...(insExp ? { insuranceExpiry: insExp } : {}),
          ...(vtvExp ? { vtvExpiry: vtvExp } : {}),
          ...(taxExp ? { taxExpiry: taxExp } : {}),
          ...(oilVal !== null && Number.isFinite(oilVal) ? { nextOilChangeKm: oilVal } : {}),
          ...(oilIntVal !== null && Number.isFinite(oilIntVal) ? { oilIntervalKm: oilIntVal } : {}),
          ...(vinOrChassis.trim() ? { vinOrChassis: vinOrChassis.trim().toUpperCase() } : {}),
          ...(vAttachmentId ? { attachmentId: vAttachmentId } : {}),
        },
        'veh',
        { title: `Vehículo agregado: ${make.trim()} ${model.trim()}`, module: 'Vehículos', isMilestone: true }
      );
      setSelectedVehicleId(id);

      const scheduledNotes: string[] = [];
      if (autoScheduleExpiries) {
        const expiries: { label: string; dateStr: string }[] = [];
        if (vtvExp) expiries.push({ label: 'Vencimiento VTV', dateStr: vtvExp });
        if (insExp) expiries.push({ label: 'Vencimiento Seguro', dateStr: insExp });
        if (taxExp) expiries.push({ label: 'Vencimiento Patente', dateStr: taxExp });

        for (const item of expiries) {
          await createFamilyDoc(
            'events',
            {
              title: `${item.label}: ${make.trim()} ${model.trim()} (${plate.trim().toUpperCase()})`,
              category: 'errand',
              date: item.dateStr,
              time: '09:00',
              assigneeName: currentMember?.displayName || 'Familia',
              reminderLabel: '1 semana antes',
            },
            'evt'
          );
          await createFamilyDoc(
            'notifications',
            {
              title: `${item.label} programado`,
              message: `Recordatorio automático para ${make.trim()} ${model.trim()} el ${item.dateStr}.`,
              module: 'Vehículos',
              severity: 'info',
              targetUid: 'all',
              dueDate: item.dateStr,
              readBy: [],
            },
            'ntf'
          );
          scheduledNotes.push(item.label);
        }
      }

      setAutoMsg(
        scheduledNotes.length > 0
          ? `Vehículo guardado con vista 3D y recordatorios automáticos creados (${scheduledNotes.join(', ')}).`
          : `Vehículo "${make.trim()} ${model.trim()}" guardado en el garaje.`
      );
    }
    resetVehicleForm();
    setPreviewTarget('garage');
  };

  const resetLogForm = () => {
    setEditingLogId(null);
    setServicePresetId(VEHICLE_SERVICE_CATEGORIES[0].id);
    setLogDate(today);
    setLogKm('');
    setLogLiters('');
    setLogCost('');
    setLogWorkshop('');
    setLogNextDueDate('');
    setLogNextDueKm('');
    setLogWarrantyNote('');
    setLogNotes('');
    setLogAttachmentId(undefined);
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedVehicleId || vehicles[0]?.id;
    if (!targetId) return;
    const veh = vehicles.find((v) => v.id === targetId);
    const km = Math.max(0, Math.round(Number(logKm) || veh?.mileage || 0));
    const cost = Math.max(0, Number(logCost) || 0);
    const litersNum = logLiters ? Number(logLiters) : null;
    const nextDueKmNum = logNextDueKm ? Math.max(0, Math.round(Number(logNextDueKm))) : null;
    const preset = selectedServicePreset;

    if (editingLogId) {
      await updateFamilyDoc('vehicleLogs', editingLogId, {
        logType: preset.baseLogType,
        serviceCategory: preset.label.slice(0, 100),
        date: logDate,
        mileage: km,
        liters: litersNum !== null && Number.isFinite(litersNum) && litersNum >= 0 ? litersNum : deleteField(),
        cost,
        workshop: logWorkshop.trim() ? logWorkshop.trim() : deleteField(),
        nextDueDate: logNextDueDate ? logNextDueDate : deleteField(),
        nextDueKm: nextDueKmNum !== null && Number.isFinite(nextDueKmNum) ? nextDueKmNum : deleteField(),
        warrantyNote: logWarrantyNote.trim() ? logWarrantyNote.trim() : deleteField(),
        notes: logNotes.trim(),
        receiptAttachmentId: logAttachmentId ? logAttachmentId : deleteField(),
      });
      setAutoMsg(`Registro "${preset.label}" actualizado.`);
    } else {
      await createFamilyDoc(
        'vehicleLogs',
        {
          vehicleId: targetId,
          logType: preset.baseLogType,
          serviceCategory: preset.label.slice(0, 100),
          date: logDate,
          mileage: km,
          ...(litersNum !== null && Number.isFinite(litersNum) && litersNum >= 0 ? { liters: litersNum } : {}),
          cost,
          ...(logWorkshop.trim() ? { workshop: logWorkshop.trim() } : {}),
          ...(logNextDueDate ? { nextDueDate: logNextDueDate } : {}),
          ...(nextDueKmNum !== null && Number.isFinite(nextDueKmNum) ? { nextDueKm: nextDueKmNum } : {}),
          ...(logWarrantyNote.trim() ? { warrantyNote: logWarrantyNote.trim() } : {}),
          ...(logAttachmentId ? { receiptAttachmentId: logAttachmentId } : {}),
          ...(logNotes.trim() ? { notes: logNotes.trim() } : {}),
        },
        'vlog',
        { title: `${veh ? `${veh.make} ${veh.model}: ` : ''}${preset.label}`, module: 'Vehículos', amount: cost }
      );

      const automations: string[] = [];
      if (veh) {
        const vehiclePatch: Record<string, unknown> = {};
        if (km > veh.mileage) {
          vehiclePatch.mileage = km;
          automations.push(`odómetro actualizado a ${km.toLocaleString('es-AR')} km`);
        }

        const isTwoWheeler =
          veh.vehicleType === 'motorcycle' || veh.vehicleType === 'scooter' || veh.vehicleType === 'bicycle';
        if (preset.nextOilIntervalKm || preset.baseLogType === 'oil_change') {
          const interval = veh.oilIntervalKm || (isTwoWheeler ? 3000 : preset.nextOilIntervalKm || 10000);
          const nextKm = nextDueKmNum || km + interval;
          vehiclePatch.nextOilChangeKm = nextKm;
          automations.push(`próximo aceite en ${nextKm.toLocaleString('es-AR')} km`);
        }

        if (logNextDueDate) {
          await createFamilyDoc(
            'events',
            {
              title: `Revisión: ${preset.label} · ${veh.make} ${veh.model}`,
              category: 'errand',
              date: logNextDueDate,
              time: '09:00',
              assigneeName: currentMember?.displayName || 'Familia',
              reminderLabel: '3 días antes',
            },
            'evt'
          );
          await createFamilyDoc(
            'notifications',
            {
              title: `Próximo servicio: ${veh.make} ${veh.model}`,
              message: `Programado "${preset.label}" para el ${logNextDueDate}${logWorkshop.trim() ? ` (${logWorkshop.trim()})` : ''}.`,
              module: 'Vehículos',
              severity: 'info',
              targetUid: 'all',
              dueDate: logNextDueDate,
              readBy: [],
            },
            'ntf'
          );
          automations.push(`revisión agendada para ${logNextDueDate}`);
        }

        if (preset.triggersExpiry) {
          const nextExpiry = addYearsISO(logDate || today, 1);
          if (preset.triggersExpiry === 'vtv') vehiclePatch.vtvExpiry = nextExpiry;
          if (preset.triggersExpiry === 'insurance') vehiclePatch.insuranceExpiry = nextExpiry;
          if (preset.triggersExpiry === 'tax') vehiclePatch.taxExpiry = nextExpiry;

          const labelExp =
            preset.triggersExpiry === 'vtv'
              ? 'Renovación VTV'
              : preset.triggersExpiry === 'insurance'
              ? 'Renovación Seguro'
              : 'Vencimiento Patente';

          await createFamilyDoc(
            'events',
            {
              title: `${labelExp}: ${veh.make} ${veh.model} (${veh.plate})`,
              category: 'errand',
              date: nextExpiry,
              time: '09:00',
              assigneeName: currentMember?.displayName || 'Familia',
              reminderLabel: '1 semana antes',
            },
            'evt'
          );

          await createFamilyDoc(
            'notifications',
            {
              title: `${labelExp} agendada`,
              message: `Próximo vencimiento automático el ${nextExpiry} para ${veh.make} ${veh.model}.`,
              module: 'Vehículos',
              severity: 'info',
              targetUid: 'all',
              dueDate: nextExpiry,
              readBy: [],
            },
            'ntf'
          );

          automations.push(`vencimiento renovado al ${nextExpiry}`);
        }

        if (Object.keys(vehiclePatch).length > 0) {
          await updateFamilyDoc('vehicles', targetId, vehiclePatch);
        }
      }

      if (syncLogToFinances && canSyncFinances && cost > 0) {
        await createFamilyDoc(
          'finances',
          {
            type:
              preset.baseLogType === 'fuel'
                ? 'variable_expense'
                : preset.baseLogType === 'insurance_tax'
                ? 'fixed_expense'
                : 'extraordinary_expense',
            amount: cost,
            date: logDate || today,
            time: nowTimeHHMM(),
            description: `${veh ? `${veh.make} ${veh.model} · ` : ''}${preset.label}`.slice(0, 180),
            category:
              preset.baseLogType === 'fuel'
                ? 'Combustible'
                : preset.baseLogType === 'insurance_tax'
                ? 'Seguros'
                : 'Reparaciones',
            subcategory: preset.group,
            memberUid: currentMember?.uid || authUser?.uid || 'family',
            memberName: currentMember?.displayName || 'Integrante',
            paymentMethod: 'Débito',
            accountName: 'Cuenta familiar',
            isRecurring: false,
            ...(logAttachmentId ? { receiptAttachmentId: logAttachmentId } : {}),
            ...(logNotes.trim() ? { notes: logNotes.trim() } : {}),
          },
          'tx'
        );
        automations.push(`gasto de ${formatMoney(cost, currency)} sumado a Finanzas`);
      }

      setAutoMsg(
        automations.length > 0
          ? `Registrado "${preset.label}". Automático: ${automations.join(' · ')}.`
          : `Registrado "${preset.label}".`
      );
    }
    resetLogForm();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Vehículos y Garaje 3D</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Visor 3D realista adaptado por categoría y modelo, +{VEHICLE_SERVICE_CATEGORIES.length} servicios mecánicos para autos/motos/camiones, consumo, talleres y vencimientos automáticos.
        </p>
      </div>

      {autoMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            {autoMsg}
          </span>
          <button type="button" onClick={() => setAutoMsg(null)} className="p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Interactive 3D Studio Showcase */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 w-full">
            {vehicles.map((v) => {
              const isSelected = preview3D.activeVehId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedVehicleId(v.id);
                    setPreviewTarget('garage');
                  }}
                  className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'accent-bg border-transparent text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {v.make} {v.model}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPreviewTarget('form')}
              className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                previewTarget === 'form' || vehicles.length === 0
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              Vista previa formulario ({VEHICLE_TYPE_LABELS[vType]})
            </button>
          </div>
        </div>

        <Vehicle3DPreview
          vehicleType={preview3D.vehicleType}
          colorHex={preview3D.colorHex}
          make={preview3D.make}
          model={preview3D.model}
          year={preview3D.year}
          plate={preview3D.plate}
          title={preview3D.title}
          subtitle={preview3D.subtitle}
          onColorChange={
            previewTarget === 'form' || editingVehicleId || vehicles.length === 0
              ? (hex) => setVColor(hex)
              : activeVehicle && editable
              ? (hex) => updateFamilyDoc('vehicles', activeVehicle.id, { colorHex: hex })
              : undefined
          }
        />
      </div>

      {/* Garage KPI Analytics */}
      {vehicles.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-sky-500" />
              {activeVehicle ? `Invertido (${activeVehicle.make})` : 'Total garaje'}
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(garageStats.totalSpent, currency)}
            </p>
            <p className="text-[11px] text-slate-500">
              {garageStats.servicesCount} servicios · {garageStats.fuelCount} cargas
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-emerald-500" />
              Rendimiento combustible
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {garageStats.kmPerLiter !== null ? `${garageStats.kmPerLiter.toFixed(1)} km/L` : 'Sin datos aún'}
            </p>
            <p className="text-[11px] text-slate-500">
              {garageStats.litersPer100 !== null ? `${garageStats.litersPer100.toFixed(1)} L / 100 km` : 'Registrá 2+ cargas con km'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-500" />
              Costo operativo
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {garageStats.costPerKm !== null ? `${formatMoney(garageStats.costPerKm, currency)} / km` : 'Sin rango km'}
            </p>
            <p className="text-[11px] text-slate-500">
              {activeVehicle?.nextOilChangeKm
                ? `Próx. aceite: ${activeVehicle.nextOilChangeKm.toLocaleString('es-AR')} km`
                : 'Configura intervalo de aceite'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <AlertTriangle className={`w-3.5 h-3.5 ${garageStats.alertsCount > 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
              Estado de vencimientos
            </p>
            <p className={`mt-1 text-lg font-bold tabular-nums ${garageStats.alertsCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {garageStats.alertsCount > 0 ? `${garageStats.alertsCount} alerta(s)` : 'Todo al día'}
            </p>
            <p className="text-[11px] text-slate-500">Seguro, VTV, patente y aceite</p>
          </div>
        </div>
      )}

      {editable && (
        <form onSubmit={handleAddVehicle} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingVehicleId ? 'Editar vehículo' : 'Agregar vehículo al garaje'}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Color:</span>
              {VEHICLE_COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => {
                    setVColor(sw.hex);
                    setPreviewTarget('form');
                  }}
                  title={sw.label}
                  className={`w-6 h-6 sm:w-5 sm:h-5 rounded-full border ${
                    vColor.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-slate-900 dark:border-white scale-110 ring-2 ring-slate-400/40'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={vType}
              onChange={(e) => {
                const nextType = e.target.value as Vehicle['vehicleType'];
                setVType(nextType);
                if (nextType === 'motorcycle' || nextType === 'scooter') {
                  setOilIntervalKm('3000');
                } else {
                  setOilIntervalKm('10000');
                }
                setPreviewTarget('form');
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {Object.entries(VEHICLE_TYPE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={make}
              onChange={(e) => {
                setMake(e.target.value);
                setPreviewTarget('form');
              }}
              placeholder="Marca (ej. Suzuki / Motomel)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setPreviewTarget('form');
              }}
              placeholder="Modelo (ej. Swift / Skua 250)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <input
              type="text"
              required
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
              placeholder="Patente / Dominio"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm uppercase"
            />
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="Año"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="number"
              value={mileage}
              onChange={(e) => setMileage(e.target.value)}
              placeholder="Kilometraje"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
            />
            <input
              type="text"
              value={fuel}
              onChange={(e) => setFuel(e.target.value)}
              placeholder="Combustible (Nafta / Diesel)"
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <div>
              <label className="block text-[11px] text-slate-500">Vto. Seguro</label>
              <input type="date" value={insExp} onChange={(e) => setInsExp(e.target.value)} className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">Vto. VTV</label>
              <input type="date" value={vtvExp} onChange={(e) => setVtvExp(e.target.value)} className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">Vto. Patente</label>
              <input type="date" value={taxExp} onChange={(e) => setTaxExp(e.target.value)} className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-center pt-1">
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Próx. cambio aceite (km)</label>
              <input
                type="number"
                value={nextOil}
                onChange={(e) => setNextOil(e.target.value)}
                placeholder="Próx. aceite km"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Intervalo aceite (km)</label>
              <input
                type="number"
                value={oilIntervalKm}
                onChange={(e) => setOilIntervalKm(e.target.value)}
                placeholder="3000 moto / 10000 auto"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Chasis / VIN / Motor</label>
              <input
                type="text"
                value={vinOrChassis}
                onChange={(e) => setVinOrChassis(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs uppercase"
              />
            </div>
            <div className="lg:col-span-2 pt-3">
              <AttachmentField
                attachmentId={vAttachmentId}
                onChange={setVAttachmentId}
                label="Adjuntar cédula / póliza / VTV (PDF o foto)"
                compact
              />
            </div>
            <div className="flex flex-col gap-1.5">
              {!editingVehicleId && (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoScheduleExpiries}
                    onChange={(e) => setAutoScheduleExpiries(e.target.checked)}
                  />
                  Agendar alertas automáticas
                </label>
              )}
              <div className="flex gap-2 w-full sm:w-auto">
                {editingVehicleId && (
                  <button
                    type="button"
                    onClick={resetVehicleForm}
                    className="px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium shrink-0"
                  >
                    Cancelar
                  </button>
                )}
                <button type="submit" className="flex-1 px-4 min-h-[44px] rounded-xl accent-bg text-white text-xs font-medium">
                  {editingVehicleId ? 'Guardar vehículo' : 'Agregar vehículo'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {vehicles.map((v) => {
          const oilDue = v.nextOilChangeKm && v.mileage >= v.nextOilChangeKm;
          const vtvDue = v.vtvExpiry && v.vtvExpiry <= today;
          const insDue = v.insuranceExpiry && v.insuranceExpiry <= today;
          const taxDue = v.taxExpiry && v.taxExpiry <= today;
          return (
            <div
              key={v.id}
              onClick={() => {
                setSelectedVehicleId(v.id);
                setPreviewTarget('garage');
              }}
              className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 space-y-2.5 cursor-pointer transition-colors ${
                preview3D.activeVehId === v.id
                  ? 'border-sky-500 ring-1 ring-sky-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: v.colorHex || '#2563eb' }}
                  >
                    <Car className="w-4 h-4 text-white drop-shadow" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {v.make} {v.model} ({v.year})
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      {VEHICLE_TYPE_LABELS[v.vehicleType] || v.vehicleType} · {v.plate} · {v.mileage.toLocaleString('es-AR')} km · {v.fuelType}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <AttachmentPreviewButton
                    attachmentId={v.attachmentId}
                    label="Docs"
                    title={`Documentación · ${v.make} ${v.model}`}
                    compact
                  />
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVehicleId(v.id);
                          setVType(v.vehicleType);
                          setVColor(v.colorHex || '#2563eb');
                          setMake(v.make);
                          setModel(v.model);
                          setYear(String(v.year));
                          setPlate(v.plate);
                          setMileage(String(v.mileage));
                          setFuel(v.fuelType);
                          setInsExp(v.insuranceExpiry || '');
                          setVtvExp(v.vtvExpiry || '');
                          setTaxExp(v.taxExpiry || '');
                          setNextOil(v.nextOilChangeKm !== undefined ? String(v.nextOilChangeKm) : '');
                          setOilIntervalKm(v.oilIntervalKm !== undefined ? String(v.oilIntervalKm) : '10000');
                          setVinOrChassis(v.vinOrChassis || '');
                          setVAttachmentId(v.attachmentId);
                          setPreviewTarget('form');
                        }}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                        title="Editar vehículo"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingVehicleId === v.id) resetVehicleForm();
                          deleteFamilyDoc('vehicles', v.id);
                        }}
                        className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                        title="Eliminar vehículo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                <span>Seguro: {v.insuranceExpiry || '-'}</span>
                <span>VTV: {v.vtvExpiry || '-'}</span>
                {v.taxExpiry && <span>Patente: {v.taxExpiry}</span>}
                <span>Próx. aceite: {v.nextOilChangeKm?.toLocaleString('es-AR') || '-'} km</span>
                {v.vinOrChassis && <span className="font-mono text-[11px]">VIN/Chasis: {v.vinOrChassis}</span>}
              </div>
              {(oilDue || vtvDue || insDue || taxDue) && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                  <AlertTriangle className="w-4 h-4" />
                  {oilDue ? 'Cambio de aceite requerido por km. ' : ''}
                  {vtvDue ? 'VTV vencida. ' : ''}
                  {insDue ? 'Seguro vencido. ' : ''}
                  {taxDue ? 'Patente vencida.' : ''}
                </div>
              )}
              {editable && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {kmUpdateId === v.id ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="number"
                        min={v.mileage}
                        value={kmUpdateDraft}
                        onChange={(e) => setKmUpdateDraft(e.target.value)}
                        placeholder={String(v.mileage)}
                        className="w-28 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nextKm = Math.max(0, Math.round(Number(kmUpdateDraft) || v.mileage));
                          await updateFamilyDoc('vehicles', v.id, { mileage: nextKm });
                          setKmUpdateId(null);
                          setAutoMsg(`Kilometraje de ${v.make} ${v.model} actualizado a ${nextKm.toLocaleString('es-AR')} km.`);
                        }}
                        className="px-2.5 min-h-[32px] rounded-lg accent-bg text-white text-[11px] font-medium"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setKmUpdateId(null)}
                        className="px-2 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                      >
                        X
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setKmUpdateId(v.id);
                        setKmUpdateDraft(String(v.mileage));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Gauge className="w-3 h-3" />
                      Actualizar km
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const details = [
                        v.vtvExpiry ? `VTV: ${v.vtvExpiry}` : null,
                        v.insuranceExpiry ? `Seguro: ${v.insuranceExpiry}` : null,
                        v.taxExpiry ? `Patente: ${v.taxExpiry}` : null,
                        oilDue ? `Aceite vencido (${v.mileage}/${v.nextOilChangeKm} km)` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      await createFamilyDoc('notifications', {
                        title: `Control vehículo: ${v.make} ${v.model}`,
                        message: details || `Revisar vencimientos de ${v.make} ${v.model} (${v.plate}).`,
                        module: 'Vehículos',
                        severity: oilDue || vtvDue || insDue || taxDue ? 'urgent' : 'info',
                        targetUid: 'all',
                        dueDate: v.vtvExpiry || v.insuranceExpiry || v.taxExpiry || today,
                        readBy: [],
                      }, 'ntf');
                      setAutoMsg(`Aviso de vencimientos enviado para ${v.make} ${v.model}.`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    <Bell className="w-3 h-3" />
                    Avisar vencimientos
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {vehicles.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Servicios mecánicos, reparaciones, servis, repuestos y combustible
              </h2>
              <p className="text-xs text-slate-500">
                Elegí entre +{VEHICLE_SERVICE_CATEGORIES.length} rubros para motos, autos, camionetas y camiones. Actualiza kilometraje, próximo aceite, agenda y Finanzas automáticamente.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOnlyForVehicleType((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                onlyForVehicleType
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              {onlyForVehicleType ? `Filtrado para ${VEHICLE_TYPE_LABELS[activeFormVehicleType]}` : 'Mostrando todos los vehículos'}
            </button>
          </div>

          {editable && (
            <form onSubmit={handleAddLog} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
              {/* Quick Preset Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 mr-1">Accesos rápidos:</span>
                {[
                  { id: activeFormVehicleType === 'motorcycle' || activeFormVehicleType === 'scooter' ? 'oil_moto_4t' : 'oil_change', label: 'Aceite / Servis' },
                  { id: 'combustible_carga', label: 'Combustible' },
                  { id: 'cambio_acelerador', label: 'Acelerador' },
                  { id: activeFormVehicleType === 'motorcycle' || activeFormVehicleType === 'bicycle' ? 'transmision_moto' : 'pastillas_freno', label: activeFormVehicleType === 'motorcycle' ? 'Transmisión/Cadena' : 'Frenos' },
                  { id: 'cambio_cubiertas', label: 'Cubiertas' },
                  { id: 'bateria', label: 'Batería' },
                  { id: 'vtv_rto', label: 'VTV' },
                  { id: 'seguro_vehiculo', label: 'Seguro' },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setServicePresetId(chip.id);
                      setServiceSearch('');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      servicePresetId === chip.id
                        ? 'accent-bg border-transparent text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <select
                  value={selectedVehicleId || vehicles[0]?.id}
                  disabled={Boolean(editingLogId)}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs disabled:opacity-60"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.make} {v.model} ({v.plate})</option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={serviceSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setServiceSearch(val);
                      const firstMatch = VEHICLE_SERVICE_CATEGORIES.find((s) =>
                        s.label.toLowerCase().includes(val.trim().toLowerCase())
                      );
                      if (firstMatch) setServicePresetId(firstMatch.id);
                    }}
                    placeholder="Buscar servicio (cadena, bujías, frenos, carburador...)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
                  />
                </div>

                <select
                  value={selectedServicePreset.id}
                  onChange={(e) => setServicePresetId(e.target.value)}
                  className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium"
                >
                  {groupedServiceOptions.map(([groupName, items]) => (
                    <optgroup key={groupName} label={groupName}>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
                <input
                  type="number"
                  required
                  value={logKm}
                  onChange={(e) => setLogKm(e.target.value)}
                  placeholder={`Km actuales (${activeVehicle ? activeVehicle.mileage.toLocaleString('es-AR') : '0'})`}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
                />
                <input
                  type="number"
                  step="any"
                  value={logLiters}
                  onChange={(e) => setLogLiters(e.target.value)}
                  placeholder="Litros (opc.)"
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
                />
                <input
                  type="number"
                  required
                  step="any"
                  value={logCost}
                  onChange={(e) => setLogCost(e.target.value)}
                  placeholder="Importe"
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
                />
                <input
                  type="text"
                  value={logWorkshop}
                  onChange={(e) => setLogWorkshop(e.target.value)}
                  placeholder="Taller / Mecánico / Estación"
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">Próx. fecha control (agenda auto)</label>
                  <input
                    type="date"
                    value={logNextDueDate}
                    onChange={(e) => setLogNextDueDate(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">Próx. service km (opc.)</label>
                  <input
                    type="number"
                    value={logNextDueKm}
                    onChange={(e) => setLogNextDueKm(e.target.value)}
                    placeholder="Ej. 55000"
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  value={logWarrantyNote}
                  onChange={(e) => setLogWarrantyNote(e.target.value)}
                  placeholder="Garantía / repuestos (ej. Castrol 10W40, 90 días)"
                  className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
                <input
                  type="text"
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Observaciones adicionales"
                  className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <AttachmentField
                    attachmentId={logAttachmentId}
                    onChange={setLogAttachmentId}
                    label="Adjuntar factura / comprobante"
                    compact
                  />
                  {!editingLogId && canSyncFinances && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={syncLogToFinances}
                        onChange={(e) => setSyncLogToFinances(e.target.checked)}
                      />
                      Sumar gasto en Finanzas
                    </label>
                  )}
                </div>

                <div className="flex gap-2 w-full sm:w-auto">
                  {editingLogId && (
                    <button type="button" onClick={resetLogForm} className="px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      Cancelar
                    </button>
                  )}
                  <button type="submit" className="flex-1 sm:flex-initial px-5 min-h-[44px] rounded-xl accent-bg text-white text-xs font-medium">
                    {editingLogId ? 'Guardar cambios' : 'Registrar servicio'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filterable Service Log History */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Historial de servicios y cargas ({filteredHistoryLogs.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={historyVehicleFilter}
                onChange={(e) => setHistoryVehicleFilter(e.target.value)}
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="all">Todos los vehículos</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.make} {v.model}</option>
                ))}
              </select>
              <select
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="all">Todos los tipos</option>
                <option value="oil_change">Aceite y Servis</option>
                <option value="repair">Mecánica y Repuestos</option>
                <option value="tires">Neumáticos</option>
                <option value="fuel">Combustible</option>
                <option value="insurance_tax">VTV / Seguro / Patente</option>
                <option value="other">Otros gastos</option>
              </select>
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar taller, repuesto..."
                className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {filteredHistoryLogs.map((l) => {
              const veh = vehicles.find((v) => v.id === l.vehicleId);
              return (
                <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-slate-800 dark:text-slate-200">
                      <strong>{veh ? `${veh.make} ${veh.model}` : 'Vehículo'}</strong> · {l.serviceCategory || l.logType} · {l.date} · {l.mileage.toLocaleString('es-AR')} km
                      {l.liters ? ` · ${l.liters} L` : ''}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                      {l.workshop && <span>Taller: {l.workshop}</span>}
                      {l.warrantyNote && <span>Repuestos/Garantía: {l.warrantyNote}</span>}
                      {l.nextDueDate && (
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                          <Calendar className="w-3 h-3" />
                          Próx. revisión: {l.nextDueDate}
                        </span>
                      )}
                      {l.nextDueKm && <span>Próx. km: {l.nextDueKm.toLocaleString('es-AR')} km</span>}
                    </div>
                    {l.notes && <p className="text-[11px] text-slate-400">{l.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
                    <AttachmentPreviewButton
                      attachmentId={l.receiptAttachmentId}
                      label="Comprobante"
                      title={`Servicio · ${l.serviceCategory || l.logType}`}
                      compact
                    />
                    <span className="font-mono font-semibold tabular-nums mr-1">{formatMoney(l.cost, currency)}</span>
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLogId(l.id);
                            setSelectedVehicleId(l.vehicleId);
                            const matched =
                              VEHICLE_SERVICE_CATEGORIES.find((s) => s.label === l.serviceCategory) ||
                              VEHICLE_SERVICE_CATEGORIES.find((s) => s.baseLogType === l.logType) ||
                              VEHICLE_SERVICE_CATEGORIES[0];
                            setServicePresetId(matched.id);
                            setLogDate(l.date);
                            setLogKm(String(l.mileage));
                            setLogLiters(l.liters !== undefined ? String(l.liters) : '');
                            setLogCost(String(l.cost));
                            setLogWorkshop(l.workshop || '');
                            setLogNextDueDate(l.nextDueDate || '');
                            setLogNextDueKm(l.nextDueKm !== undefined ? String(l.nextDueKm) : '');
                            setLogWarrantyNote(l.warrantyNote || '');
                            setLogNotes(l.notes || '');
                            setLogAttachmentId(l.receiptAttachmentId);
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar registro"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingLogId === l.id) resetLogForm();
                            deleteFamilyDoc('vehicleLogs', l.id);
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredHistoryLogs.length === 0 && (
              <p className="text-sm text-slate-500 py-6 text-center">Sin servicios ni cargas que coincidan con el filtro.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const ProjectsAndLoansModule: React.FC<{ mode: 'projects' | 'loans' }> = ({ mode }) => {
  const { activeFamily, authUser, currentMember, members, canWrite } = useApp();
  const { projects, loans, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();
  const canSyncFinances = canWrite('finances');
  const canSyncShopping = canWrite('shopping');
  const canSyncCalendar = canWrite('calendar');

  // Project state
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState('Remodelación');
  const [pBudget, setPBudget] = useState('');
  const [pSpent, setPSpent] = useState('0');
  const [pProgress, setPProgress] = useState('0');
  const [pStatus, setPStatus] = useState<HomeProject['status']>('planned');
  const [pAssignee, setPAssignee] = useState(currentMember?.displayName || 'Familia');
  const [pStartDate, setPStartDate] = useState(today);
  const [pTargetDate, setPTargetDate] = useState('');
  const [pMaterials, setPMaterials] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pStarterChecklist, setPStarterChecklist] = useState<ProjectChecklistItem[]>([]);
  const [pAttachmentId, setPAttachmentId] = useState<string | undefined>(undefined);
  const [projFilter, setProjFilter] = useState<'all' | HomeProject['status']>('all');
  const [projSearch, setProjSearch] = useState('');
  const [projMsg, setProjMsg] = useState<string | null>(null);
  const [addingExpenseId, setAddingExpenseId] = useState<string | null>(null);
  const [expenseToAdd, setExpenseToAdd] = useState('');
  const [expenseSyncFin, setExpenseSyncFin] = useState(true);
  const [newSubtaskByProj, setNewSubtaskByProj] = useState<Record<string, string>>({});

  // Loan state
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [lItem, setLItem] = useState('');
  const [lPerson, setLPerson] = useState('');
  const [lDir, setLDir] = useState<'lent' | 'borrowed'>('lent');
  const [lCategory, setLCategory] = useState('Herramienta');
  const [lCondition, setLCondition] = useState('Bueno');
  const [lDate, setLDate] = useState(today);
  const [lExpDate, setLExpDate] = useState('');
  const [lStatus, setLStatus] = useState<ToolLoan['status']>('active');
  const [lNotes, setLNotes] = useState('');
  const [lAttachmentId, setLAttachmentId] = useState<string | undefined>(undefined);
  const [loanFilter, setLoanFilter] = useState<'all' | 'lent' | 'borrowed' | 'active' | 'overdue' | 'returned'>('all');
  const [loanSearch, setLoanSearch] = useState('');
  const [loanMsg, setLoanMsg] = useState<string | null>(null);

  const resetLoanForm = () => {
    setEditingLoanId(null);
    setLItem('');
    setLPerson('');
    setLDir('lent');
    setLCategory('Herramienta');
    setLCondition('Bueno');
    setLDate(today);
    setLExpDate('');
    setLStatus('active');
    setLNotes('');
    setLAttachmentId(undefined);
  };

  const resetProjectForm = () => {
    setEditingProjId(null);
    setPTitle('');
    setPCat('Remodelación');
    setPBudget('');
    setPSpent('0');
    setPProgress('0');
    setPStatus('planned');
    setPAssignee(currentMember?.displayName || 'Familia');
    setPStartDate(today);
    setPTargetDate('');
    setPMaterials('');
    setPNotes('');
    setPStarterChecklist([]);
    setPAttachmentId(undefined);
  };

  if (mode === 'loans') {
    const editable = canWrite('loans');
    const filteredLoans = loans
      .filter((ln) => {
        const isOverdue = ln.status !== 'returned' && Boolean(ln.expectedReturnDate && ln.expectedReturnDate < today);
        if (loanFilter === 'lent') return ln.direction === 'lent';
        if (loanFilter === 'borrowed') return ln.direction === 'borrowed';
        if (loanFilter === 'active') return ln.status === 'active' && !isOverdue;
        if (loanFilter === 'overdue') return isOverdue || ln.status === 'overdue';
        if (loanFilter === 'returned') return ln.status === 'returned';
        return true;
      })
      .filter((ln) => {
        const q = loanSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          ln.itemName.toLowerCase().includes(q) ||
          ln.personName.toLowerCase().includes(q) ||
          (ln.category || '').toLowerCase().includes(q) ||
          (ln.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.loanDate.localeCompare(a.loanDate));

    const activeLoans = loans.filter((ln) => ln.status !== 'returned');
    const activeLentCount = activeLoans.filter((ln) => ln.direction === 'lent').length;
    const activeBorrowedCount = activeLoans.filter((ln) => ln.direction === 'borrowed').length;
    const returnedCount = loans.filter((ln) => ln.status === 'returned').length;
    const overdueCount = activeLoans.filter(
      (ln) => Boolean(ln.expectedReturnDate && ln.expectedReturnDate < today)
    ).length;

    const exportLoansCsv = () => {
      downloadCsvFile(
        `prestamos_y_herramientas_${today}.csv`,
        ['Objeto', 'Persona', 'Tipo', 'Categoría', 'Estado físico', 'Fecha préstamo', 'Devolución prevista', 'Estado', 'Devuelto'],
        filteredLoans.map((ln) => [
          ln.itemName,
          ln.personName,
          ln.direction === 'lent' ? 'Prestado' : 'Recibido',
          ln.category || '',
          ln.condition || '',
          ln.loanDate,
          ln.expectedReturnDate || '',
          ln.status === 'returned' ? 'Devuelto' : ln.expectedReturnDate && ln.expectedReturnDate < today ? 'Vencido' : 'En curso',
          ln.returnedDate || '',
        ])
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Herramientas y Préstamos</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Control de herramientas y objetos prestados o recibidos, recordatorios rápidos, agenda de devoluciones y comprobantes.
            </p>
          </div>
          <button
            type="button"
            onClick={exportLoansCsv}
            disabled={filteredLoans.length === 0}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">En curso ahora</p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{activeLoans.length}</p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{returnedCount} devuelto(s)</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Lo que prestamos</p>
            <p className="mt-1 text-xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">{activeLentCount}</p>
            <p className="mt-0.5 text-xs text-slate-500">Pendientes de recuperar</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Nos prestaron</p>
            <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">{activeBorrowedCount}</p>
            <p className="mt-0.5 text-xs text-slate-500">Por devolver</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Vencidos</p>
            <p className={`mt-1 text-xl font-bold tabular-nums ${overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {overdueCount}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {overdueCount > 0 ? 'Requiere seguimiento' : 'Todos al día'}
            </p>
          </div>
        </div>

        {loanMsg && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
            <span>{loanMsg}</span>
            <button type="button" onClick={() => setLoanMsg(null)} className="p-0.5"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {editable && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!lItem.trim() || !lPerson.trim()) return;
              if (editingLoanId) {
                await updateFamilyDoc('loans', editingLoanId, {
                  itemName: lItem.trim().slice(0, 120),
                  personName: lPerson.trim().slice(0, 100),
                  direction: lDir,
                  category: lCategory,
                  condition: lCondition,
                  loanDate: lDate || today,
                  expectedReturnDate: lExpDate || '',
                  status: lStatus,
                  notes: lNotes.trim().slice(0, 300),
                  attachmentId: lAttachmentId ? lAttachmentId : deleteField(),
                });
                setLoanMsg(`Préstamo "${lItem.trim()}" actualizado.`);
              } else {
                await createFamilyDoc('loans', {
                  itemName: lItem.trim().slice(0, 120),
                  personName: lPerson.trim().slice(0, 100),
                  direction: lDir,
                  category: lCategory,
                  condition: lCondition,
                  loanDate: lDate || today,
                  ...(lExpDate ? { expectedReturnDate: lExpDate } : {}),
                  status: 'active',
                  ...(lNotes.trim() ? { notes: lNotes.trim().slice(0, 300) } : {}),
                  ...(lAttachmentId ? { attachmentId: lAttachmentId } : {}),
                }, 'ln');
                setLoanMsg(`Préstamo "${lItem.trim()}" registrado.`);
              }
              resetLoanForm();
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input type="text" required value={lItem} onChange={(e) => setLItem(e.target.value)} placeholder="Objeto o herramienta (ej. Taladro)" className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
              <input type="text" required value={lPerson} onChange={(e) => setLPerson(e.target.value)} placeholder="Persona / Vecino / Familiar" className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
              <select value={lDir} onChange={(e) => setLDir(e.target.value as 'lent' | 'borrowed')} className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
                <option value="lent">Lo prestamos</option>
                <option value="borrowed">Nos prestaron</option>
              </select>
              <select value={lCategory} onChange={(e) => setLCategory(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
                <option value="Herramienta">Herramienta</option>
                <option value="Jardinería">Jardinería</option>
                <option value="Electrodoméstico">Electrodoméstico</option>
                <option value="Camping / Deporte">Camping / Deporte</option>
                <option value="Libro / Juego">Libro / Juego</option>
                <option value="Otro">Otro objeto</option>
              </select>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Fecha préstamo</label>
                <input type="date" value={lDate} onChange={(e) => setLDate(e.target.value)} className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Devolución prevista</label>
                <input type="date" value={lExpDate} onChange={(e) => setLExpDate(e.target.value)} className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Estado físico</label>
                <select value={lCondition} onChange={(e) => setLCondition(e.target.value)} className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs">
                  <option value="Excelente">Excelente</option>
                  <option value="Bueno">Bueno</option>
                  <option value="Con detalles">Con detalles / desgaste</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Notas / accesorios</label>
                <input type="text" maxLength={300} value={lNotes} onChange={(e) => setLNotes(e.target.value)} placeholder="Ej. Incluye 2 baterías y valija" className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <AttachmentField
                attachmentId={lAttachmentId}
                onChange={setLAttachmentId}
                label="Adjuntar foto del estado / recibo / PDF"
                compact
              />
              <div className="flex gap-2 w-full sm:w-auto">
                {editingLoanId && (
                  <button type="button" onClick={resetLoanForm} className="px-3 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap">
                    Cancelar
                  </button>
                )}
                <button type="submit" className="flex-1 sm:flex-initial px-5 min-h-[44px] rounded-xl accent-bg text-white text-xs font-medium whitespace-nowrap">
                  {editingLoanId ? 'Guardar cambios' : 'Registrar préstamo'}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-fit max-w-full">
              {(
                [
                  ['all', 'Todos'],
                  ['lent', 'Prestamos'],
                  ['borrowed', 'Nos prestaron'],
                  ['active', 'En curso'],
                  ['overdue', 'Vencidos'],
                  ['returned', 'Devueltos'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLoanFilter(id)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                    loanFilter === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={loanSearch}
                onChange={(e) => setLoanSearch(e.target.value)}
                placeholder="Buscar objeto, persona o nota..."
                className="w-full sm:w-56 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLoans.map((ln) => {
              const expDays = ln.expectedReturnDate ? diffDaysISO(ln.expectedReturnDate, today) : null;
              const isOverdue = ln.status !== 'returned' && expDays !== null && expDays < 0;
              return (
                <div key={ln.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Hammer className="w-4 h-4 accent-text shrink-0" />
                        <span>{ln.itemName} — {ln.personName}</span>
                      </p>
                      <span className={`text-xs font-semibold ${
                        ln.direction === 'lent' ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'
                      }`}>
                        · {ln.direction === 'lent' ? 'Prestado' : 'Recibido'}
                      </span>
                      {isOverdue && expDays !== null && (
                        <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                          · Vencido hace {Math.abs(expDays)}d
                        </span>
                      )}
                      {ln.status !== 'returned' && !isOverdue && expDays !== null && (
                        <span className={`text-xs font-medium tabular-nums ${expDays <= 2 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}`}>
                          · {expDays === 0 ? 'Vence hoy' : `Faltan ${expDays}d`}
                        </span>
                      )}
                      {ln.status === 'returned' && (
                        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          · Devuelto
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {ln.category ? `${ln.category} · ` : ''}
                      {ln.condition ? `Estado: ${ln.condition} · ` : ''}
                      {ln.direction === 'lent' ? 'Prestado el' : 'Recibido el'} {ln.loanDate}
                      {ln.expectedReturnDate ? ` · Devolución prevista: ${ln.expectedReturnDate}` : ''}
                      {ln.status === 'returned' && ln.returnedDate ? ` · Devuelto el ${ln.returnedDate}` : ''}
                    </p>
                    {ln.notes && <p className="text-[11px] text-slate-400 mt-0.5">{ln.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto">
                    <AttachmentPreviewButton
                      attachmentId={ln.attachmentId}
                      label="Foto / Recibo"
                      title={`Préstamo · ${ln.itemName}`}
                      compact
                    />
                    {ln.status !== 'returned' && (
                      <button
                        type="button"
                        onClick={() => {
                          const text =
                            ln.direction === 'lent'
                              ? `Hola ${ln.personName}, te escribo para coordinar la devolución de "${ln.itemName}" que te prestamos el ${ln.loanDate}. ¡Gracias!`
                              : `Hola ${ln.personName}, te aviso para coordinar la devolución de "${ln.itemName}" que nos prestaste el ${ln.loanDate}.`;
                          navigator.clipboard?.writeText(text);
                          setLoanMsg(`Mensaje para ${ln.personName} copiado al portapapeles.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        title="Copiar mensaje de recordatorio"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copiar mensaje
                      </button>
                    )}
                    {editable && ln.status !== 'returned' && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextDate = addDaysISO(ln.expectedReturnDate || today, 7);
                            await updateFamilyDoc('loans', ln.id, { expectedReturnDate: nextDate, status: 'active' });
                            setLoanMsg(`Plazo de "${ln.itemName}" extendido al ${nextDate}.`);
                          }}
                          className="px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap tabular-nums"
                          title="Extender 7 días la fecha de devolución"
                        >
                          +7 días
                        </button>
                        {ln.expectedReturnDate && canSyncCalendar && (
                          <button
                            type="button"
                            onClick={async () => {
                              await createFamilyDoc('events', {
                                title: `${ln.direction === 'lent' ? 'Recuperar' : 'Devolver'}: ${ln.itemName}`.slice(0, 140),
                                category: 'errand',
                                date: ln.expectedReturnDate!,
                                time: '10:00',
                                assigneeName: currentMember?.displayName || 'Familia',
                                reminderLabel: '1 día antes',
                                notes: `Persona: ${ln.personName}${ln.notes ? ` · ${ln.notes}` : ''}`.slice(0, 400),
                              }, 'evt');
                              setLoanMsg(`Devolución de "${ln.itemName}" agendada en Calendario (${ln.expectedReturnDate}).`);
                            }}
                            className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                            title="Agendar devolución en Calendario"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await createFamilyDoc('notifications', {
                              title: `Recordatorio de devolución: ${ln.itemName}`,
                              message: `${ln.direction === 'lent' ? `Reclamar a ${ln.personName}` : `Devolver a ${ln.personName}`} (${ln.itemName}).`,
                              module: 'Préstamos',
                              severity: isOverdue ? 'urgent' : 'warning',
                              targetUid: 'all',
                              dueDate: ln.expectedReturnDate || today,
                              readBy: [],
                            }, 'ntf');
                            setLoanMsg(`Se creó un recordatorio familiar para "${ln.itemName}".`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          title="Enviar alerta familiar"
                        >
                          <Bell className="w-3.5 h-3.5 text-amber-500" />
                          Alertar
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFamilyDoc('loans', ln.id, { status: 'returned', returnedDate: today })}
                          className="px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                        >
                          Marcar devuelto
                        </button>
                      </>
                    )}
                    {editable && ln.status === 'returned' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFamilyDoc('loans', ln.id, {
                            status: 'active',
                            returnedDate: deleteField(),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        title="Reabrir préstamo"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reabrir
                      </button>
                    )}
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLoanId(ln.id);
                            setLItem(ln.itemName);
                            setLPerson(ln.personName);
                            setLDir(ln.direction);
                            setLCategory(ln.category || 'Herramienta');
                            setLCondition(ln.condition || 'Bueno');
                            setLDate(ln.loanDate);
                            setLExpDate(ln.expectedReturnDate || '');
                            setLStatus(ln.status);
                            setLNotes(ln.notes || '');
                            setLAttachmentId(ln.attachmentId);
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar préstamo"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingLoanId === ln.id) resetLoanForm();
                            deleteFamilyDoc('loans', ln.id);
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar préstamo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredLoans.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">No hay préstamos para el filtro actual.</p>}
          </div>
        </div>
      </div>
    );
  }

  const editableProj = canWrite('projects');
  const filteredProjects = projects
    .filter((p) => (projFilter === 'all' ? true : p.status === projFilter))
    .filter((p) => {
      const q = projSearch.trim().toLowerCase();
      return q
        ? `${p.title} ${p.category} ${p.materials || ''} ${p.assigneeName || ''} ${p.notes || ''}`
            .toLowerCase()
            .includes(q)
        : true;
    });

  const projKpis = useMemo(() => {
    const activeCount = projects.filter((p) => p.status !== 'completed').length;
    const completedCount = projects.filter((p) => p.status === 'completed').length;
    const totalBudget = projects.reduce((s, p) => s + (p.budget || 0), 0);
    const totalSpent = projects.reduce((s, p) => s + (p.spent || 0), 0);
    const avgProgress =
      projects.length > 0
        ? Math.round(projects.reduce((s, p) => s + (p.progressPercent || 0), 0) / projects.length)
        : 0;
    const budgetRatio = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    return { activeCount, completedCount, totalBudget, totalSpent, avgProgress, budgetRatio };
  }, [projects]);

  const exportProjectsCsv = () => {
    downloadCsvFile(
      `proyectos_hogar_${today}.csv`,
      ['Proyecto', 'Categoría', 'Responsable', 'Estado', 'Avance %', 'Presupuesto', 'Gastado', 'Inicio', 'Fecha objetivo', 'Materiales'],
      filteredProjects.map((p) => [
        p.title,
        p.category,
        p.assigneeName || 'Familia',
        p.status === 'completed' ? 'Completado' : p.status === 'in_progress' ? 'En curso' : 'Planificado',
        p.progressPercent,
        p.budget,
        p.spent,
        p.startDate || '',
        p.targetDate || '',
        p.materials || '',
      ])
    );
  };

  const saveChecklist = async (proj: HomeProject, nextList: ProjectChecklistItem[]) => {
    const doneCount = nextList.filter((c) => c.done).length;
    const nextProgress = nextList.length > 0 ? Math.round((doneCount / nextList.length) * 100) : proj.progressPercent;
    const nextStatus: HomeProject['status'] =
      nextProgress === 100 ? 'completed' : nextProgress > 0 ? 'in_progress' : 'planned';
    await updateFamilyDoc('projects', proj.id, {
      checklistJson: JSON.stringify(nextList).slice(0, 2000),
      progressPercent: nextProgress,
      status: nextStatus,
    });
  };

  const handleSendMaterialsToShopping = async (proj: HomeProject) => {
    if (!proj.materials || !canSyncShopping) return;
    const rawItems = proj.materials
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (rawItems.length === 0) return;
    for (const itemName of rawItems) {
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: 'general',
          name: itemName.slice(0, 100),
          quantity: '1 u',
          estimatedPrice: 0,
          category: 'Hogar',
          assigneeName: proj.assigneeName || currentMember?.displayName || 'Familia',
          checked: false,
        },
        'si'
      );
    }
    setProjMsg(`Se agregaron ${rawItems.length} material(es) de "${proj.title}" a la Lista de Compras.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Proyectos y Mejoras del Hogar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Remodelaciones con plantillas, checklist de subtareas, materiales hacia Compras y control presupuestario en Finanzas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={projSearch}
              onChange={(e) => setProjSearch(e.target.value)}
              placeholder="Buscar proyecto..."
              className="w-full sm:w-44 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit max-w-full">
            {(
              [
                ['all', 'Todos'],
                ['planned', 'Planificados'],
                ['in_progress', 'En curso'],
                ['completed', 'Completados'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setProjFilter(id)}
                className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                  projFilter === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportProjectsCsv}
            disabled={filteredProjects.length === 0}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Proyectos activos</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{projKpis.activeCount}</p>
          <p className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
            {projKpis.completedCount} finalizado(s)
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Presupuesto asignado</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(projKpis.totalBudget, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{projects.length} proyecto(s)</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Ejecutado</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${projKpis.budgetRatio > 100 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
            {formatMoney(projKpis.totalSpent, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {projKpis.totalBudget > 0 ? `${projKpis.budgetRatio}% del presupuesto` : 'Sin tope fijado'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Avance promedio</p>
          <p className="mt-1 text-xl font-bold accent-text tabular-nums">{projKpis.avgProgress}%</p>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full accent-bg" style={{ width: `${projKpis.avgProgress}%` }} />
          </div>
        </div>
      </div>

      {projMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{projMsg}</span>
          <button type="button" onClick={() => setProjMsg(null)} className="p-0.5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {editableProj && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pTitle.trim()) return;
            if (editingProjId) {
              const prog = Math.min(100, Math.max(0, Math.round(Number(pProgress) || 0)));
              await updateFamilyDoc('projects', editingProjId, {
                title: pTitle.trim().slice(0, 120),
                category: pCat,
                budget: Math.max(0, Number(pBudget) || 0),
                spent: Math.max(0, Number(pSpent) || 0),
                progressPercent: prog,
                assigneeName: pAssignee || 'Familia',
                startDate: pStartDate || today,
                targetDate: pTargetDate || '',
                materials: pMaterials.trim().slice(0, 600),
                notes: pNotes.trim().slice(0, 500),
                status: prog === 100 ? 'completed' : pStatus,
                attachmentId: pAttachmentId ? pAttachmentId : deleteField(),
              });
              setProjMsg(`Proyecto "${pTitle.trim()}" actualizado.`);
            } else {
              const checklistStr =
                pStarterChecklist.length > 0 ? JSON.stringify(pStarterChecklist).slice(0, 2000) : '';
              await createFamilyDoc('projects', {
                title: pTitle.trim().slice(0, 120),
                category: pCat,
                budget: Math.max(0, Number(pBudget) || 0),
                spent: 0,
                progressPercent: 0,
                assigneeName: pAssignee || currentMember?.displayName || 'Familia',
                startDate: pStartDate || today,
                ...(pTargetDate ? { targetDate: pTargetDate } : {}),
                materials: pMaterials.trim().slice(0, 600),
                ...(checklistStr ? { checklistJson: checklistStr } : {}),
                ...(pNotes.trim() ? { notes: pNotes.trim().slice(0, 500) } : {}),
                status: 'planned',
                ...(pAttachmentId ? { attachmentId: pAttachmentId } : {}),
              }, 'prj', { title: `Nuevo proyecto: ${pTitle.trim()}`, module: 'Proyectos', isMilestone: true });
              setProjMsg(`Proyecto "${pTitle.trim()}" creado.`);
            }
            resetProjectForm();
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          {!editingProjId && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              <span className="text-[11px] font-medium text-slate-500 mr-1 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 accent-text" />
                Plantillas rápidas:
              </span>
              {PROJECT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setPTitle(tpl.title);
                    setPCat(tpl.category);
                    setPMaterials(tpl.materials);
                    setPStarterChecklist(
                      tpl.subtasks.map((text, idx) => ({
                        id: `tpl_${Date.now()}_${idx}`,
                        text,
                        done: false,
                      }))
                    );
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {tpl.label}
                </button>
              ))}
              {pStarterChecklist.length > 0 && (
                <span className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">
                  · {pStarterChecklist.length} subtareas listas
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input type="text" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Nombre del proyecto" className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
            <select value={pCat} onChange={(e) => setPCat(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              <option value="Remodelación">Remodelación</option>
              <option value="Pintura">Pintura</option>
              <option value="Construcción / Ampliación">Construcción / Ampliación</option>
              <option value="Jardinería">Jardinería</option>
              <option value="Compra de muebles">Compra de muebles</option>
              <option value="Mejora de instalaciones">Mejora de instalaciones</option>
            </select>
            <select value={pAssignee} onChange={(e) => setPAssignee(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              <option value="Familia">Todos / Familia</option>
              {members.map((m) => (
                <option key={m.uid} value={m.displayName}>{m.displayName}</option>
              ))}
            </select>
            <input type="number" min="0" value={pBudget} onChange={(e) => setPBudget(e.target.value)} placeholder="Presupuesto estimado" className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500">Inicio</label>
                <input type="date" value={pStartDate} onChange={(e) => setPStartDate(e.target.value)} className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Objetivo</label>
                <input type="date" value={pTargetDate} onChange={(e) => setPTargetDate(e.target.value)} className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs" />
              </div>
            </div>
          </div>

          {editingProjId && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input type="number" min="0" value={pSpent} onChange={(e) => setPSpent(e.target.value)} placeholder="Gastado" className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums" />
              <input type="number" min="0" max="100" value={pProgress} onChange={(e) => setPProgress(e.target.value)} placeholder="Avance %" className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums" />
              <select value={pStatus} onChange={(e) => setPStatus(e.target.value as HomeProject['status'])} className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs">
                <option value="planned">Planificado</option>
                <option value="in_progress">En curso</option>
                <option value="completed">Completado</option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            <input type="text" maxLength={600} value={pMaterials} onChange={(e) => setPMaterials(e.target.value)} placeholder="Materiales (separados por coma)" className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs" />
            <input type="text" maxLength={500} value={pNotes} onChange={(e) => setPNotes(e.target.value)} placeholder="Notas, medidas o proveedor (opcional)" className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs" />
            <AttachmentField
              attachmentId={pAttachmentId}
              onChange={setPAttachmentId}
              label="Plano / presupuesto"
              compact
            />
            <div className="flex gap-2 justify-end">
              {editingProjId && (
                <button type="button" onClick={resetProjectForm} className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap">
                  Cancelar
                </button>
              )}
              <button type="submit" className="flex-1 sm:flex-initial px-5 min-h-[42px] rounded-xl accent-bg text-white text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap">
                <Plus className="w-4 h-4" />
                {editingProjId ? 'Guardar' : 'Crear proyecto'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredProjects.map((p) => {
          const checklist = parseProjectChecklist(p.checklistJson);
          const overBudget = p.budget > 0 && p.spent > p.budget;
          const budgetPct = p.budget > 0 ? Math.min(100, Math.round((p.spent / p.budget) * 100)) : 0;
          const remaining = p.budget > 0 ? p.budget - p.spent : 0;
          const targetDays = p.targetDate ? diffDaysISO(p.targetDate, today) : null;
          const draftTask = newSubtaskByProj[p.id] || '';
          return (
            <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">{p.title}</h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {p.category} · Resp: {p.assigneeName || 'Familia'}
                    {p.targetDate && targetDays !== null
                      ? ` · Meta: ${p.targetDate}${p.status !== 'completed' ? (targetDays < 0 ? ` (atrasado ${Math.abs(targetDays)}d)` : ` (en ${targetDays}d)`) : ''}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <AttachmentPreviewButton
                    attachmentId={p.attachmentId}
                    label="Plano/Presup."
                    title={`Proyecto · ${p.title}`}
                    compact
                  />
                  <span className="text-xs font-mono font-bold accent-text tabular-nums">{p.progressPercent}%</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full ${p.progressPercent === 100 ? 'bg-emerald-500' : 'accent-bg'}`} style={{ width: `${p.progressPercent}%` }} />
                </div>
                {editableProj && (
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={p.progressPercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateFamilyDoc('projects', p.id, {
                        progressPercent: val,
                        status: val === 100 ? 'completed' : val > 0 ? 'in_progress' : 'planned',
                      });
                    }}
                    className="w-full h-1.5 accent-teal-600 cursor-pointer"
                    aria-label="Ajustar progreso del proyecto"
                  />
                )}
              </div>

              {/* Budget bar + amounts */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex flex-wrap justify-between items-center text-xs text-slate-600 dark:text-slate-300 tabular-nums gap-2">
                  <span>Gastado: <strong>{formatMoney(p.spent, currency)}</strong></span>
                  <span>Presupuesto: <strong>{formatMoney(p.budget, currency)}</strong></span>
                </div>
                {p.budget > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${overBudget ? 'bg-rose-500' : budgetPct >= 85 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                    <p className={`text-[11px] tabular-nums ${overBudget ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-slate-500'}`}>
                      {overBudget
                        ? `Presupuesto excedido por ${formatMoney(p.spent - p.budget, currency)}`
                        : `Disponible: ${formatMoney(remaining, currency)} (${budgetPct}% usado)`}
                    </p>
                  </div>
                )}
              </div>

              {p.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{p.notes}</p>}

              {p.materials && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="flex-1 min-w-0">Materiales: {p.materials}</span>
                  {editableProj && canSyncShopping && (
                    <button
                      type="button"
                      onClick={() => handleSendMaterialsToShopping(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                    >
                      <ShoppingCart className="w-3 h-3" />
                      Pasar a Compras
                    </button>
                  )}
                </div>
              )}

              {/* Interactive Checklist */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <ListChecks className="w-3.5 h-3.5 accent-text" />
                    Subtareas ({checklist.filter((c) => c.done).length}/{checklist.length})
                  </span>
                </div>
                {checklist.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {checklist.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            disabled={!editableProj}
                            checked={item.done}
                            onChange={() =>
                              saveChecklist(
                                p,
                                checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                              )
                            }
                          />
                          <span className={item.done ? 'line-through text-slate-400 truncate' : 'text-slate-700 dark:text-slate-200 truncate'}>
                            {item.text}
                          </span>
                        </label>
                        {editableProj && (
                          <button
                            type="button"
                            onClick={() => saveChecklist(p, checklist.filter((c) => c.id !== item.id))}
                            className="p-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                            title="Quitar subtarea"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {editableProj && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={draftTask}
                      onChange={(e) => setNewSubtaskByProj((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder="Nueva subtarea..."
                      className="flex-1 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = draftTask.trim();
                        if (!clean) return;
                        const nextList: ProjectChecklistItem[] = [
                          ...checklist,
                          { id: `st_${Date.now()}`, text: clean, done: false },
                        ];
                        setNewSubtaskByProj((prev) => ({ ...prev, [p.id]: '' }));
                        saveChecklist(p, nextList);
                      }}
                      className="px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      + Etapa
                    </button>
                  </div>
                )}
              </div>

              {editableProj && addingExpenseId === p.id && (
                <div className="space-y-2 pt-1 rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      value={expenseToAdd}
                      onChange={(e) => setExpenseToAdd(e.target.value)}
                      placeholder="Importe gasto"
                      className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const add = Number(expenseToAdd);
                        if (Number.isFinite(add) && add > 0) {
                          await updateFamilyDoc('projects', p.id, { spent: p.spent + add });
                          if (expenseSyncFin && canSyncFinances) {
                            await createFamilyDoc('finances', {
                              type: 'extraordinary_expense',
                              amount: add,
                              date: today,
                              time: nowTimeHHMM(),
                              description: `Proyecto: ${p.title}`.slice(0, 180),
                              category: 'Remodelaciones',
                              memberUid: currentMember?.uid || authUser?.uid || 'family',
                              memberName: currentMember?.displayName || 'Integrante',
                              paymentMethod: 'Débito',
                              accountName: 'Cuenta familiar',
                              isRecurring: false,
                            }, 'tx');
                          }
                          setProjMsg(`Se sumó ${formatMoney(add, currency)} a "${p.title}".`);
                        }
                        setAddingExpenseId(null);
                        setExpenseToAdd('');
                      }}
                      className="px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-medium whitespace-nowrap"
                    >
                      Sumar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingExpenseId(null);
                        setExpenseToAdd('');
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                  </div>
                  {canSyncFinances && (
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={expenseSyncFin}
                        onChange={(e) => setExpenseSyncFin(e.target.checked)}
                      />
                      Registrar también como gasto en Finanzas
                    </label>
                  )}
                </div>
              )}

              {editableProj && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const nextProg = Math.min(100, p.progressPercent + 25);
                      updateFamilyDoc('projects', p.id, {
                        progressPercent: nextProg,
                        status: nextProg === 100 ? 'completed' : 'in_progress',
                      });
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap tabular-nums"
                  >
                    +25% avance
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingExpenseId(p.id);
                      setExpenseToAdd('');
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                  >
                    + Sumar gasto
                  </button>
                  {p.targetDate && canSyncCalendar && (
                    <button
                      type="button"
                      onClick={async () => {
                        await createFamilyDoc('events', {
                          title: `Meta proyecto: ${p.title}`.slice(0, 140),
                          category: 'event',
                          date: p.targetDate!,
                          time: '10:00',
                          assigneeName: p.assigneeName || currentMember?.displayName || 'Familia',
                          reminderLabel: '3 días antes',
                          notes: p.materials ? `Materiales: ${p.materials}`.slice(0, 400) : '',
                        }, 'evt');
                        setProjMsg(`Fecha objetivo de "${p.title}" agendada en Calendario (${p.targetDate}).`);
                      }}
                      className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                      title="Agendar fecha objetivo en Calendario"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProjId(p.id);
                        setPTitle(p.title);
                        setPCat(p.category);
                        setPBudget(String(p.budget));
                        setPSpent(String(p.spent));
                        setPProgress(String(p.progressPercent));
                        setPStatus(p.status);
                        setPAssignee(p.assigneeName || 'Familia');
                        setPStartDate(p.startDate || today);
                        setPTargetDate(p.targetDate || '');
                        setPMaterials(p.materials || '');
                        setPNotes(p.notes || '');
                        setPAttachmentId(p.attachmentId);
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                      title="Editar proyecto"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingProjId === p.id) resetProjectForm();
                        deleteFamilyDoc('projects', p.id);
                      }}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      title="Eliminar proyecto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filteredProjects.length === 0 && <p className="text-sm text-slate-500 col-span-full py-6 text-center">No hay proyectos para este filtro.</p>}
      </div>
    </div>
  );
};
