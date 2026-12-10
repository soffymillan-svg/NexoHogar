import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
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
  type HomeAsset,
  type RepairRecord,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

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

const ASSET_CATEGORIES = [
  'Electrodoméstico',
  'Climatización',
  'Electrónica',
  'Herramienta',
  'Mueble',
  'Instalación hogar',
  'Otro',
];

const ASSET_STATUS_LABELS: Record<HomeAsset['status'], string> = {
  operational: 'Operativo',
  needs_maintenance: 'Requiere revisión',
  in_repair: 'En reparación',
  retired: 'Dado de baja',
};

const REPAIR_STATUS_LABELS: Record<RepairRecord['status'], string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Completada',
};

const PREVENTIVE_TEMPLATES: {
  id: string;
  targetName: string;
  issue: string;
  intervalDays: number;
  notes: string;
}[] = [
  {
    id: 'ac_filters',
    targetName: 'Aire acondicionado',
    issue: 'Limpieza preventiva de filtros y desagüe',
    intervalDays: 90,
    notes: 'Lavar filtros con agua tibia y revisar bandeja de condensación.',
  },
  {
    id: 'water_heater',
    targetName: 'Termotanque / Calefón',
    issue: 'Purga de sedimentos y control de ánodo / quemador',
    intervalDays: 180,
    notes: 'Vaciar sedimentos inferiores y verificar llama o resistencia.',
  },
  {
    id: 'electrical_breaker',
    targetName: 'Tablero eléctrico principal',
    issue: 'Prueba mensual de botón Test del disyuntor diferencial',
    intervalDays: 30,
    notes: 'Presionar botón Test y confirmar corte inmediato de seguridad.',
  },
  {
    id: 'water_tank',
    targetName: 'Tanque de agua / Cisterna',
    issue: 'Limpieza, desinfección y revisión de flotante',
    intervalDays: 180,
    notes: 'Cepillar paredes y desinfectar con proporción segura de lavandina.',
  },
  {
    id: 'gas_heater',
    targetName: 'Caldera / Estufa a gas',
    issue: 'Control anual de tiraje, combustión y monóxido',
    intervalDays: 365,
    notes: 'Solicitar gasista matriculado antes de temporada de frío.',
  },
  {
    id: 'washer_hoses',
    targetName: 'Lavarropas',
    issue: 'Limpieza de filtro de bomba, goma y manguera de carga',
    intervalDays: 90,
    notes: 'Revisar pérdidas en acoples y limpiar jabonera.',
  },
];

export const MaintenanceAndWarrantiesModule: React.FC<{
  initialTab?: 'assets' | 'repairs' | 'warranties' | 'preventive';
}> = ({ initialTab = 'assets' }) => {
  const { activeFamily, authUser, currentMember, canWrite } = useApp();
  const { assets, repairs, contacts, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [tab, setTab] = useState<'assets' | 'repairs' | 'warranties' | 'preventive'>(initialTab);
  const [showAssetForm, setShowAssetForm] = useState(false);
  const [showRepairForm, setShowRepairForm] = useState(false);

  const [assetSearch, setAssetSearch] = useState('');
  const [assetCategoryFilter, setAssetCategoryFilter] = useState<string>('all');
  const [assetStatusFilter, setAssetStatusFilter] = useState<'all' | HomeAsset['status']>('all');
  const [warrantyFilter, setWarrantyFilter] = useState<'all' | 'active' | 'expiring_30' | 'expired'>('all');
  const [repairSearch, setRepairSearch] = useState('');
  const [repairStatusFilter, setRepairStatusFilter] = useState<'all' | RepairRecord['status']>('all');
  const [maintMsg, setMaintMsg] = useState<string | null>(null);
  const [copiedSerialId, setCopiedSerialId] = useState<string | null>(null);
  const [schedulingTemplateId, setSchedulingTemplateId] = useState<string | null>(null);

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
  const [aDate, setADate] = useState(today);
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
  const [rIssue, setRIssue] = useState('');
  const [rWork, setRWork] = useState('');
  const [rTech, setRTech] = useState('');
  const [rCost, setRCost] = useState('');
  const [rDate, setRDate] = useState(today);
  const [rNext, setRNext] = useState('');
  const [rStatus, setRStatus] = useState<RepairRecord['status']>('pending');
  const [rNotes, setRNotes] = useState('');
  const [rAttachmentId, setRAttachmentId] = useState<string | undefined>(undefined);
  const [syncRepairToFinances, setSyncRepairToFinances] = useState(true);

  const resetAssetForm = (closePanel = false) => {
    setEditingAssetId(null);
    setAName('');
    setACat('Electrodoméstico');
    setABrand('');
    setAModel('');
    setASerial('');
    setADate(today);
    setAPrice('');
    setAWarranty('');
    setAReturn('');
    setAStatus('operational');
    setANotes('');
    setAAttachmentId(undefined);
    if (closePanel) setShowAssetForm(false);
  };

  const resetRepairForm = (closePanel = false) => {
    setEditingRepairId(null);
    setRTargetId('');
    setRTarget('');
    setRIssue('');
    setRWork('');
    setRTech('');
    setRCost('');
    setRDate(today);
    setRNext('');
    setRStatus('pending');
    setRNotes('');
    setRAttachmentId(undefined);
    if (closePanel) setShowRepairForm(false);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim()) return;
    if (editingAssetId) {
      await updateFamilyDoc('assets', editingAssetId, {
        name: aName.trim().slice(0, 120),
        category: aCat.slice(0, 60),
        brand: (aBrand.trim() || 'Genérica').slice(0, 80),
        model: (aModel.trim() || 'Estándar').slice(0, 80),
        serialNumber: aSerial.trim() ? aSerial.trim().slice(0, 80) : deleteField(),
        purchaseDate: aDate ? aDate : deleteField(),
        price: Math.max(0, Number(aPrice) || 0),
        status: aStatus,
        warrantyExpiry: aWarranty ? aWarranty : deleteField(),
        returnDeadline: aReturn ? aReturn : deleteField(),
        photoAttachmentId: aAttachmentId ? aAttachmentId : deleteField(),
        notes: aNotes.trim() ? aNotes.trim().slice(0, 500) : deleteField(),
      });
      setMaintMsg(`Bien "${aName.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'assets',
        {
          name: aName.trim().slice(0, 120),
          category: aCat.slice(0, 60),
          brand: (aBrand.trim() || 'Genérica').slice(0, 80),
          model: (aModel.trim() || 'Estándar').slice(0, 80),
          ...(aSerial.trim() ? { serialNumber: aSerial.trim().slice(0, 80) } : {}),
          ...(aDate ? { purchaseDate: aDate } : {}),
          price: Math.max(0, Number(aPrice) || 0),
          status: aStatus,
          ...(aWarranty ? { warrantyExpiry: aWarranty } : {}),
          ...(aReturn ? { returnDeadline: aReturn } : {}),
          ...(aAttachmentId ? { photoAttachmentId: aAttachmentId } : {}),
          ...(aNotes.trim() ? { notes: aNotes.trim().slice(0, 500) } : {}),
        },
        'ast',
        { title: `Bien registrado: ${aName.trim()}`, module: 'Mantenimiento' }
      );
      setMaintMsg(`Bien "${aName.trim()}" registrado correctamente.`);
    }
    resetAssetForm(true);
  };

  const handleSaveRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = rTarget.trim() || assets.find((a) => a.id === rTargetId)?.name || 'Hogar';
    if (!rIssue.trim()) return;
    const costNum = Math.max(0, Number(rCost) || 0);

    if (editingRepairId) {
      await updateFamilyDoc('repairs', editingRepairId, {
        targetId: rTargetId ? rTargetId : deleteField(),
        targetName: targetName.slice(0, 120),
        date: rDate || today,
        issue: rIssue.trim().slice(0, 300),
        workDone: rWork.trim() ? rWork.trim().slice(0, 400) : deleteField(),
        technician: rTech.trim() ? rTech.trim().slice(0, 100) : deleteField(),
        cost: costNum,
        nextMaintenanceDate: rNext ? rNext : deleteField(),
        status: rStatus,
        receiptAttachmentId: rAttachmentId ? rAttachmentId : deleteField(),
        notes: rNotes.trim() ? rNotes.trim().slice(0, 400) : deleteField(),
      });
      setMaintMsg(`Reparación de "${targetName}" actualizada.`);
    } else {
      await createFamilyDoc(
        'repairs',
        {
          ...(rTargetId ? { targetId: rTargetId } : {}),
          targetName: targetName.slice(0, 120),
          date: rDate || today,
          issue: rIssue.trim().slice(0, 300),
          ...(rWork.trim() ? { workDone: rWork.trim().slice(0, 400) } : {}),
          ...(rTech.trim() ? { technician: rTech.trim().slice(0, 100) } : {}),
          cost: costNum,
          ...(rNext ? { nextMaintenanceDate: rNext } : {}),
          status: rStatus,
          ...(rAttachmentId ? { receiptAttachmentId: rAttachmentId } : {}),
          ...(rNotes.trim() ? { notes: rNotes.trim().slice(0, 400) } : {}),
        },
        'rep',
        { title: `Reparación: ${targetName}`, module: 'Mantenimiento', amount: costNum }
      );

      if (rTargetId && rStatus !== 'completed') {
        await updateFamilyDoc('assets', rTargetId, {
          status: rStatus === 'in_progress' ? 'in_repair' : 'needs_maintenance',
        });
      }

      if (syncRepairToFinances && canSyncFinances && costNum > 0) {
        await createFamilyDoc(
          'transactions',
          {
            type: 'extraordinary_expense',
            amount: costNum,
            currency,
            category: 'Reparaciones',
            description: `${targetName}: ${rIssue.trim()}`.slice(0, 120),
            date: rDate || today,
            time: nowTimeHHMM(),
            paymentMethod: 'Efectivo / Débito',
            memberUid: authUser?.uid || 'member',
            memberName: currentMember?.displayName || 'Integrante',
            status: 'paid',
          },
          'tx'
        );
      }
      setMaintMsg(`Reparación registrada${syncRepairToFinances && canSyncFinances && costNum > 0 ? ' y sincronizada en Finanzas' : ''}.`);
    }
    resetRepairForm(true);
  };

  const assetRepairSpendMap = useMemo(() => {
    const m = new Map<string, { totalCost: number; count: number }>();
    for (const r of repairs) {
      if (!r.targetId) continue;
      const cur = m.get(r.targetId) || { totalCost: 0, count: 0 };
      cur.totalCost += r.cost || 0;
      cur.count += 1;
      m.set(r.targetId, cur);
    }
    return m;
  }, [repairs]);

  const technicianSuggestions = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c.name) set.add(c.specialty ? `${c.name} (${c.specialty})` : c.name);
    });
    repairs.forEach((r) => {
      if (r.technician) set.add(r.technician);
    });
    return Array.from(set).slice(0, 25);
  }, [contacts, repairs]);

  const repairCostTotal = useMemo(() => repairs.reduce((s, r) => s + r.cost, 0), [repairs]);
  const openRepairsCount = useMemo(() => repairs.filter((r) => r.status !== 'completed').length, [repairs]);
  const totalAssetsValue = useMemo(() => assets.reduce((s, a) => s + (a.price || 0), 0), [assets]);

  const expiringWarranties = useMemo(
    () =>
      assets.filter((a) => {
        if (!a.warrantyExpiry && !a.returnDeadline) return false;
        const wDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : 999;
        const rDays = a.returnDeadline ? diffDaysISO(a.returnDeadline, today) : 999;
        return (wDays >= 0 && wDays <= 30) || (rDays >= 0 && rDays <= 14);
      }),
    [assets, today]
  );

  const activeWarrantiesCount = useMemo(
    () => assets.filter((a) => a.warrantyExpiry && a.warrantyExpiry >= today).length,
    [assets, today]
  );

  const preventiveQueue = useMemo(() => {
    return repairs
      .filter((r) => Boolean(r.nextMaintenanceDate))
      .map((r) => ({
        repair: r,
        daysUntil: diffDaysISO(r.nextMaintenanceDate!, today),
      }))
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [repairs, today]);

  const urgentPreventiveCount = useMemo(
    () => preventiveQueue.filter((item) => item.daysUntil <= 14).length,
    [preventiveQueue]
  );

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return assets
      .filter((a) => (assetCategoryFilter === 'all' ? true : a.category === assetCategoryFilter))
      .filter((a) => (assetStatusFilter === 'all' ? true : a.status === assetStatusFilter))
      .filter((a) =>
        q
          ? `${a.name} ${a.category} ${a.brand} ${a.model} ${a.serialNumber || ''} ${a.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assets, assetCategoryFilter, assetStatusFilter, assetSearch]);

  const warrantyAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return assets
      .filter((a) => a.warrantyExpiry || a.returnDeadline)
      .filter((a) =>
        q ? `${a.name} ${a.brand} ${a.model} ${a.serialNumber || ''}`.toLowerCase().includes(q) : true
      )
      .filter((a) => {
        if (warrantyFilter === 'all') return true;
        const wDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
        if (warrantyFilter === 'active') return wDays !== null && wDays >= 0;
        if (warrantyFilter === 'expiring_30') return wDays !== null && wDays >= 0 && wDays <= 30;
        if (warrantyFilter === 'expired') return wDays !== null && wDays < 0;
        return true;
      })
      .sort((a, b) => (a.warrantyExpiry || '9999-12-31').localeCompare(b.warrantyExpiry || '9999-12-31'));
  }, [assets, assetSearch, warrantyFilter, today]);

  const filteredRepairs = useMemo(() => {
    const q = repairSearch.trim().toLowerCase();
    return repairs
      .filter((r) => (repairStatusFilter === 'all' ? true : r.status === repairStatusFilter))
      .filter((r) =>
        q
          ? `${r.targetName} ${r.issue} ${r.workDone || ''} ${r.technician || ''} ${r.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [repairs, repairStatusFilter, repairSearch]);

  const filteredRepairsCost = useMemo(
    () => filteredRepairs.reduce((s, r) => s + r.cost, 0),
    [filteredRepairs]
  );

  const handleScheduleAssetExpiry = async (a: HomeAsset) => {
    const eventDate = a.warrantyExpiry || a.returnDeadline;
    if (!eventDate || !canSyncCalendar) return;
    await createFamilyDoc(
      'events',
      {
        title: `Vence garantía/cambio: ${a.name}`.slice(0, 140),
        category: 'errand',
        date: eventDate,
        time: '10:00',
        assigneeName: currentMember?.displayName || 'Familia',
        reminderLabel: '7 días antes',
        notes: `Marca ${a.brand} ${a.model}${a.serialNumber ? ` · Serie ${a.serialNumber}` : ''}`.slice(0, 400),
      },
      'evt'
    );
    setMaintMsg(`Vencimiento de "${a.name}" agendado en Calendario (${eventDate}).`);
  };

  const handleNotifyAssetExpiry = async (a: HomeAsset) => {
    const targetDate = a.warrantyExpiry || a.returnDeadline || today;
    await createFamilyDoc(
      'notifications',
      {
        title: `Cobertura / Garantía: ${a.name}`.slice(0, 140),
        message: `${a.brand} ${a.model} · Vencimiento ${targetDate}${a.serialNumber ? ` (Serie ${a.serialNumber})` : ''}`.slice(0, 300),
        module: 'Garantías',
        severity: 'warning',
        targetUid: 'all',
        dueDate: targetDate,
        readBy: [],
      },
      'ntf'
    );
    setMaintMsg(`Alerta enviada a la familia por "${a.name}".`);
  };

  const handleScheduleRepairFollowUp = async (r: RepairRecord, customDate?: string) => {
    const targetDate = customDate || r.nextMaintenanceDate;
    if (!targetDate || !canSyncCalendar) return;
    await createFamilyDoc(
      'events',
      {
        title: `Revisión preventiva: ${r.targetName}`.slice(0, 140),
        category: 'errand',
        date: targetDate,
        time: '10:00',
        assigneeName: currentMember?.displayName || 'Familia',
        reminderLabel: '3 días antes',
        notes: `${r.issue}${r.technician ? ` · Técnico sugerido: ${r.technician}` : ''}`.slice(0, 400),
      },
      'evt'
    );
    setMaintMsg(`Revisión de "${r.targetName}" agendada en Calendario (${targetDate}).`);
  };

  const handleCopySerial = async (id: string, serial: string) => {
    try {
      await navigator.clipboard.writeText(serial);
      setCopiedSerialId(id);
      setTimeout(() => setCopiedSerialId(null), 1800);
    } catch {
      setMaintMsg(`Número de serie: ${serial}`);
    }
  };

  const handleActivatePreventiveTemplate = async (tpl: (typeof PREVENTIVE_TEMPLATES)[number]) => {
    setSchedulingTemplateId(tpl.id);
    try {
      const nextDate = addDaysISO(today, tpl.intervalDays);
      await createFamilyDoc(
        'repairs',
        {
          targetName: tpl.targetName.slice(0, 120),
          date: today,
          issue: tpl.issue.slice(0, 300),
          cost: 0,
          nextMaintenanceDate: nextDate,
          status: 'pending',
          notes: tpl.notes.slice(0, 400),
        },
        'rep',
        { title: `Plan preventivo: ${tpl.targetName}`, module: 'Mantenimiento' }
      );
      if (canSyncCalendar) {
        await createFamilyDoc(
          'events',
          {
            title: `Preventivo: ${tpl.targetName} — ${tpl.issue}`.slice(0, 140),
            category: 'errand',
            date: nextDate,
            time: '10:00',
            assigneeName: currentMember?.displayName || 'Familia',
            reminderLabel: '3 días antes',
            notes: tpl.notes.slice(0, 400),
          },
          'evt'
        );
      }
      setMaintMsg(`Recordatorio preventivo "${tpl.targetName}" creado para el ${nextDate}.`);
    } finally {
      setSchedulingTemplateId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Mantenimiento, Reparaciones y Garantías
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control patrimonial del hogar, vigencia de garantías, historial técnico y plan preventivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (tab === 'repairs' || tab === 'preventive') {
                downloadCsvFile(
                  `reparaciones_${today}.csv`,
                  ['Equipo/Sector', 'Fecha', 'Problema', 'Trabajo realizado', 'Técnico', 'Costo', 'Estado', 'Próximo control'],
                  filteredRepairs.map((r) => [
                    r.targetName,
                    r.date,
                    r.issue,
                    r.workDone || '',
                    r.technician || '',
                    r.cost,
                    REPAIR_STATUS_LABELS[r.status],
                    r.nextMaintenanceDate || '',
                  ])
                );
              } else {
                downloadCsvFile(
                  `bienes_y_garantias_${today}.csv`,
                  ['Bien', 'Categoría', 'Marca', 'Modelo', 'Serie', 'Fecha compra', 'Valor', 'Garantía', 'Cambio/Devolución', 'Estado'],
                  assets.map((a) => [
                    a.name,
                    a.category,
                    a.brand,
                    a.model,
                    a.serialNumber || '',
                    a.purchaseDate || '',
                    a.price,
                    a.warrantyExpiry || '',
                    a.returnDeadline || '',
                    ASSET_STATUS_LABELS[a.status],
                  ])
                );
              }
            }}
            disabled={tab === 'repairs' || tab === 'preventive' ? filteredRepairs.length === 0 : assets.length === 0}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>

          {editable && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab('assets');
                  setShowRepairForm(false);
                  setShowAssetForm((prev) => (editingAssetId ? true : !prev));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 accent-text" />
                {showAssetForm && !editingAssetId ? 'Cerrar ficha' : 'Nuevo bien'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('repairs');
                  setShowAssetForm(false);
                  setShowRepairForm((prev) => (editingRepairId ? true : !prev));
                }}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                {showRepairForm && !editingRepairId ? 'Cerrar reparación' : 'Registrar reparación'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Bienes y patrimonio</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{assets.length}</p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">Valor {formatMoney(totalAssetsValue, currency)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Garantías activas</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{activeWarrantiesCount}</p>
          <p className={`mt-0.5 text-xs tabular-nums ${expiringWarranties.length > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-500'}`}>
            {expiringWarranties.length > 0 ? `${expiringWarranties.length} por vencer (≤30d)` : 'Sin vencimientos próximos'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Reparaciones / Preventivo</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{openRepairsCount} abiertas</p>
          <p className={`mt-0.5 text-xs tabular-nums ${urgentPreventiveCount > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-500'}`}>
            {urgentPreventiveCount > 0 ? `${urgentPreventiveCount} controles ≤14 días` : 'Preventivo al día'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Inversión en arreglos</p>
          <p className="mt-1 text-xl font-bold accent-text tabular-nums">{formatMoney(repairCostTotal, currency)}</p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{repairs.length} registros totales</p>
        </div>
      </div>

      {/* Unified Radar Banner */}
      {(expiringWarranties.length > 0 || urgentPreventiveCount > 0) && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Radar de cobertura y mantenimiento</p>
              <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                {expiringWarranties.length > 0 && `${expiringWarranties.length} garantía(s) o cambios vencen pronto. `}
                {urgentPreventiveCount > 0 && `${urgentPreventiveCount} control(es) preventivo(s) requieren atención en los próximos 14 días.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {expiringWarranties.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTab('warranties');
                  setWarrantyFilter('expiring_30');
                }}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-200 whitespace-nowrap"
              >
                Ver coberturas
              </button>
            )}
            {urgentPreventiveCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('preventive')}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-200 whitespace-nowrap"
              >
                Ver plan preventivo
              </button>
            )}
          </div>
        </div>
      )}

      {maintMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{maintMsg}</span>
          <button type="button" onClick={() => setMaintMsg(null)} className="p-0.5 text-teal-600 dark:text-teal-300">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-auto">
        {(
          [
            ['assets', `Bienes (${assets.length})`, ShieldCheck],
            ['repairs', `Reparaciones (${repairs.length})`, Wrench],
            ['warranties', `Garantías (${assets.filter((a) => a.warrantyExpiry || a.returnDeadline).length})`, ShieldCheck],
            ['preventive', `Plan preventivo (${preventiveQueue.length})`, Calendar],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Collapsible Asset Form */}
      {editable && (showAssetForm || Boolean(editingAssetId)) && (
        <form onSubmit={handleSaveAsset} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingAssetId ? 'Editar ficha de bien o equipo' : 'Registrar nuevo bien o equipo del hogar'}
            </h2>
            <button
              type="button"
              onClick={() => resetAssetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Equipo / Bien</label>
              <input
                type="text"
                required
                maxLength={120}
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                placeholder="Ej. Heladera Inverter, Aire Split"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={aCat}
                onChange={(e) => setACat(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Marca</label>
              <input
                type="text"
                maxLength={80}
                value={aBrand}
                onChange={(e) => setABrand(e.target.value)}
                placeholder="Samsung, LG, Bosch..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Modelo</label>
              <input
                type="text"
                maxLength={80}
                value={aModel}
                onChange={(e) => setAModel(e.target.value)}
                placeholder="Código o modelo"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">N° de serie / factura</label>
              <input
                type="text"
                maxLength={80}
                value={aSerial}
                onChange={(e) => setASerial(e.target.value)}
                placeholder="Opcional para reclamos"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha de compra</label>
              <input
                type="date"
                value={aDate}
                onChange={(e) => setADate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Valor ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={aPrice}
                onChange={(e) => setAPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado operativo</label>
              <select
                value={aStatus}
                onChange={(e) => setAStatus(e.target.value as HomeAsset['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="text-xs text-slate-500">Vencimiento de garantía</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAWarranty(addYearsISO(aDate || today, 1))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    +1 año
                  </button>
                  <button
                    type="button"
                    onClick={() => setAWarranty(addYearsISO(aDate || today, 2))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    +2 años
                  </button>
                  <button
                    type="button"
                    onClick={() => setAWarranty(addYearsISO(aDate || today, 3))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    +3 años
                  </button>
                </div>
              </div>
              <input
                type="date"
                value={aWarranty}
                onChange={(e) => setAWarranty(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="text-xs text-slate-500">Límite cambio / devolución</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAReturn(addDaysISO(aDate || today, 10))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    +10d
                  </button>
                  <button
                    type="button"
                    onClick={() => setAReturn(addDaysISO(aDate || today, 30))}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    +30d
                  </button>
                </div>
              </div>
              <input
                type="date"
                value={aReturn}
                onChange={(e) => setAReturn(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Notas (local, vendedor, cobertura)</label>
              <input
                type="text"
                maxLength={500}
                value={aNotes}
                onChange={(e) => setANotes(e.target.value)}
                placeholder="Tienda, teléfono del soporte o detalle de póliza"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={aAttachmentId}
                onChange={setAAttachmentId}
                label="Factura / Ticket de compra / Póliza"
                compact
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => resetAssetForm(true)}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {editingAssetId ? 'Guardar cambios' : 'Guardar ficha'}
            </button>
          </div>
        </form>
      )}

      {/* Collapsible Repair Form */}
      {editable && (showRepairForm || Boolean(editingRepairId)) && (
        <form onSubmit={handleSaveRepair} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingRepairId ? 'Editar registro de reparación' : 'Registrar reparación o servicio técnico'}
            </h2>
            <button
              type="button"
              onClick={() => resetRepairForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Vincular bien (opcional)</label>
              <select
                value={rTargetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRTargetId(id);
                  const found = assets.find((a) => a.id === id);
                  if (found) setRTarget(found.name);
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="">General / Sector del hogar</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.brand})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Equipo o sector</label>
              <input
                type="text"
                required
                maxLength={120}
                value={rTarget}
                onChange={(e) => setRTarget(e.target.value)}
                placeholder="Ej. Lavadero, Termotanque..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Problema o falla detectada</label>
              <input
                type="text"
                required
                maxLength={300}
                value={rIssue}
                onChange={(e) => setRIssue(e.target.value)}
                placeholder="Ej. No enfría, pérdida en flexible, corte eléctrico..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Técnico / Especialista</label>
              <input
                type="text"
                list="repair-tech-datalist"
                maxLength={100}
                value={rTech}
                onChange={(e) => setRTech(e.target.value)}
                placeholder="Nombre o servicio"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="repair-tech-datalist">
                {technicianSuggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Trabajo realizado / Repuestos</label>
              <input
                type="text"
                maxLength={400}
                value={rWork}
                onChange={(e) => setRWork(e.target.value)}
                placeholder="Cambio de placa, sellado..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha del servicio</label>
              <input
                type="date"
                value={rDate}
                onChange={(e) => setRDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Costo ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={rCost}
                onChange={(e) => setRCost(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={rStatus}
                onChange={(e) => setRStatus(e.target.value as RepairRecord['status'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="pending">Pendiente</option>
                <option value="in_progress">En curso</option>
                <option value="completed">Completada</option>
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Próximo mantenimiento</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRNext(addDaysISO(rDate || today, 90))}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                  >
                    +3m
                  </button>
                  <button
                    type="button"
                    onClick={() => setRNext(addDaysISO(rDate || today, 180))}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                  >
                    +6m
                  </button>
                  <button
                    type="button"
                    onClick={() => setRNext(addYearsISO(rDate || today, 1))}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]"
                  >
                    +1a
                  </button>
                </div>
              </div>
              <input
                type="date"
                value={rNext}
                onChange={(e) => setRNext(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Notas / Garantía del arreglo</label>
              <input
                type="text"
                maxLength={400}
                value={rNotes}
                onChange={(e) => setRNotes(e.target.value)}
                placeholder="Garantía 90 días..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <AttachmentField
                attachmentId={rAttachmentId}
                onChange={setRAttachmentId}
                label="Recibo / Presupuesto"
                compact
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            {canSyncFinances && !editingRepairId ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncRepairToFinances}
                  onChange={(e) => setSyncRepairToFinances(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Registrar automáticamente como gasto extraordinario en Finanzas
              </label>
            ) : (
              <span />
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => resetRepairForm(true)}
                className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" />
                {editingRepairId ? 'Guardar cambios' : 'Registrar reparación'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB: ASSETS */}
      {tab === 'assets' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="relative sm:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Buscar bien, marca, modelo o serie..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={assetCategoryFilter}
              onChange={(e) => setAssetCategoryFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
            >
              <option value="all">Todas las categorías</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={assetStatusFilter}
              onChange={(e) => setAssetStatusFilter(e.target.value as typeof assetStatusFilter)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
            >
              <option value="all">Todos los estados</option>
              {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredAssets.map((a) => {
              const warrantyDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
              const repairStats = assetRepairSpendMap.get(a.id);
              return (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 bg-white dark:bg-slate-900"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{a.name}</p>
                        <p className="text-xs text-slate-500">
                          {a.category} · {a.brand} {a.model}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatMoney(a.price, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span
                        className={`font-medium ${
                          a.status === 'operational'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : a.status === 'in_repair'
                            ? 'text-amber-600 dark:text-amber-400'
                            : a.status === 'needs_maintenance'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {ASSET_STATUS_LABELS[a.status]}
                      </span>
                      {a.purchaseDate && <span className="tabular-nums">Compra {a.purchaseDate}</span>}
                      {a.warrantyExpiry && (
                        <span
                          className={`tabular-nums ${
                            warrantyDays !== null && warrantyDays < 0
                              ? 'text-slate-400'
                              : warrantyDays !== null && warrantyDays <= 30
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          Garantía {a.warrantyExpiry}
                          {warrantyDays !== null && (warrantyDays < 0 ? ' (vencida)' : ` (${warrantyDays}d)`)}
                        </span>
                      )}
                      {repairStats && repairStats.count > 0 && (
                        <span className="tabular-nums text-slate-700 dark:text-slate-300">
                          {repairStats.count} arreglos ({formatMoney(repairStats.totalCost, currency)})
                        </span>
                      )}
                    </div>

                    {a.serialNumber && (
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                        <span className="truncate">Serie: {a.serialNumber}</span>
                        <button
                          type="button"
                          onClick={() => handleCopySerial(a.id, a.serialNumber!)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-sans text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {copiedSerialId === a.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {copiedSerialId === a.id ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    )}

                    {a.notes && <p className="text-xs text-slate-500 line-clamp-2">{a.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AttachmentPreviewButton
                        attachmentId={a.photoAttachmentId}
                        label="Factura"
                        title={`Comprobante · ${a.name}`}
                        compact
                      />
                      {editable && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRepairId(null);
                            setRTargetId(a.id);
                            setRTarget(a.name);
                            setRIssue('');
                            setRStatus('pending');
                            setShowAssetForm(false);
                            setShowRepairForm(true);
                            setTab('repairs');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Wrench className="w-3 h-3 text-amber-600" />
                          Registrar falla
                        </button>
                      )}
                      {canSyncCalendar && (a.warrantyExpiry || a.returnDeadline) && (
                        <button
                          type="button"
                          onClick={() => handleScheduleAssetExpiry(a)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                          title="Agendar vencimiento en Calendario"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {editable && (a.warrantyExpiry || a.returnDeadline) && (
                        <button
                          type="button"
                          onClick={() => handleNotifyAssetExpiry(a)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                          title="Enviar alerta de cobertura"
                        >
                          <Bell className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {editable && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Estado de ${a.name}`}
                          value={a.status}
                          onChange={(e) => updateFamilyDoc('assets', a.id, { status: e.target.value })}
                          className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                        >
                          {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssetId(a.id);
                            setAName(a.name);
                            setACat(a.category);
                            setABrand(a.brand);
                            setAModel(a.model);
                            setASerial(a.serialNumber || '');
                            setADate(a.purchaseDate || today);
                            setAPrice(String(a.price));
                            setAWarranty(a.warrantyExpiry || '');
                            setAReturn(a.returnDeadline || '');
                            setAStatus(a.status);
                            setANotes(a.notes || '');
                            setAAttachmentId(a.photoAttachmentId);
                            setShowRepairForm(false);
                            setShowAssetForm(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar bien"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingAssetId === a.id) resetAssetForm(true);
                            deleteFamilyDoc('assets', a.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar bien"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {filteredAssets.length === 0 && (
            <p className="text-sm text-slate-500 py-8 text-center">No hay bienes registrados que coincidan con el filtro.</p>
          )}
        </div>
      )}

      {/* TAB: REPAIRS */}
      {tab === 'repairs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={repairSearch}
                  onChange={(e) => setRepairSearch(e.target.value)}
                  placeholder="Buscar equipo, falla, técnico o trabajo..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={repairStatusFilter}
                onChange={(e) => setRepairStatusFilter(e.target.value as typeof repairStatusFilter)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="all">Todos los estados ({repairs.length})</option>
                <option value="pending">Pendientes</option>
                <option value="in_progress">En curso</option>
                <option value="completed">Completadas</option>
              </select>
            </div>
            <span className="text-xs text-slate-500 tabular-nums shrink-0">
              Total filtrado: <strong className="text-slate-900 dark:text-white font-mono">{formatMoney(filteredRepairsCost, currency)}</strong>
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRepairs.map((r) => {
              const nextDays = r.nextMaintenanceDate ? diffDaysISO(r.nextMaintenanceDate, today) : null;
              return (
                <div key={r.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.targetName}</p>
                      <span
                        className={`text-xs font-medium ${
                          r.status === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.status === 'in_progress'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {REPAIR_STATUS_LABELS[r.status]}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">{r.date}</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{r.issue}</p>
                    <p className="text-xs text-slate-500">
                      {r.workDone ? `${r.workDone} · ` : ''}
                      {r.technician ? `Técnico: ${r.technician}` : 'Sin técnico asignado'}
                      {r.nextMaintenanceDate && (
                        <span className={nextDays !== null && nextDays <= 14 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
                          {' '}· Próximo control: {r.nextMaintenanceDate}
                        </span>
                      )}
                    </p>
                    {r.notes && <p className="text-xs text-slate-400">{r.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums mr-1">
                      {formatMoney(r.cost, currency)}
                    </span>
                    <AttachmentPreviewButton
                      attachmentId={r.receiptAttachmentId}
                      label="Recibo"
                      title={`Reparación · ${r.targetName}`}
                      compact
                    />
                    {canSyncCalendar && r.nextMaintenanceDate && (
                      <button
                        type="button"
                        onClick={() => handleScheduleRepairFollowUp(r)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        title="Agendar próximo mantenimiento"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRepairId(null);
                            setRTargetId(r.targetId || '');
                            setRTarget(r.targetName);
                            setRIssue(r.issue);
                            setRWork('');
                            setRTech(r.technician || '');
                            setRCost(r.cost ? String(r.cost) : '');
                            setRDate(today);
                            setRNext(addDaysISO(today, 180));
                            setRStatus('pending');
                            setRNotes(r.notes || '');
                            setShowAssetForm(false);
                            setShowRepairForm(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          title="Repetir este servicio técnico"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Repetir
                        </button>
                        <select
                          aria-label={`Estado reparación ${r.targetName}`}
                          value={r.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as RepairRecord['status'];
                            await updateFamilyDoc('repairs', r.id, { status: nextStatus });
                            if (r.targetId && nextStatus === 'completed') {
                              await updateFamilyDoc('assets', r.targetId, { status: 'operational' });
                            }
                          }}
                          className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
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
                            setRIssue(r.issue);
                            setRWork(r.workDone || '');
                            setRTech(r.technician || '');
                            setRCost(String(r.cost));
                            setRDate(r.date);
                            setRNext(r.nextMaintenanceDate || '');
                            setRStatus(r.status);
                            setRNotes(r.notes || '');
                            setRAttachmentId(r.receiptAttachmentId);
                            setShowAssetForm(false);
                            setShowRepairForm(true);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar reparación"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRepairId === r.id) resetRepairForm(true);
                            deleteFamilyDoc('repairs', r.id);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar reparación"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {filteredRepairs.length === 0 && (
            <p className="text-sm text-slate-500 py-8 text-center">Sin reparaciones que coincidan con el filtro.</p>
          )}
        </div>
      )}

      {/* TAB: WARRANTIES */}
      {tab === 'warranties' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  ['all', 'Todas'],
                  ['active', 'Vigentes'],
                  ['expiring_30', 'Vencen ≤30d'],
                  ['expired', 'Vencidas'],
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setWarrantyFilter(fid)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    warrantyFilter === fid ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Buscar garantía o serie..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {warrantyAssets.map((a) => {
              const wDays = a.warrantyExpiry ? diffDaysISO(a.warrantyExpiry, today) : null;
              const rDays = a.returnDeadline ? diffDaysISO(a.returnDeadline, today) : null;
              let elapsedPct: number | null = null;
              if (a.purchaseDate && a.warrantyExpiry && a.warrantyExpiry > a.purchaseDate) {
                const totalSpan = Math.max(1, diffDaysISO(a.warrantyExpiry, a.purchaseDate));
                const elapsed = Math.max(0, diffDaysISO(today, a.purchaseDate));
                elapsedPct = Math.min(100, Math.round((elapsed / totalSpan) * 100));
              }
              return (
                <div key={a.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{a.name}</p>
                      <span className="text-xs text-slate-500">{a.brand} {a.model}</span>
                      {a.serialNumber && <span className="text-xs font-mono text-slate-400">#{a.serialNumber}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                      {a.warrantyExpiry && (
                        <span
                          className={
                            wDays !== null && wDays < 0
                              ? 'text-slate-400'
                              : wDays !== null && wDays <= 30
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-emerald-600 dark:text-emerald-400 font-medium'
                          }
                        >
                          Garantía hasta {a.warrantyExpiry}
                          {wDays !== null && (wDays < 0 ? ` (venció hace ${Math.abs(wDays)}d)` : ` (${wDays}d restantes)`)}
                        </span>
                      )}
                      {a.returnDeadline && (
                        <span className={rDays !== null && rDays >= 0 && rDays <= 14 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-500'}>
                          Cambio / Devolución: {a.returnDeadline}
                          {rDays !== null && rDays >= 0 ? ` (${rDays}d)` : ''}
                        </span>
                      )}
                    </div>
                    {elapsedPct !== null && (
                      <div className="max-w-md flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              wDays !== null && wDays < 0
                                ? 'bg-slate-400'
                                : wDays !== null && wDays <= 30
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${elapsedPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums">{elapsedPct}% consumida</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
                    <AttachmentPreviewButton
                      attachmentId={a.photoAttachmentId}
                      label="Factura / Póliza"
                      title={`Garantía · ${a.name}`}
                      compact
                    />
                    {canSyncCalendar && (
                      <button
                        type="button"
                        onClick={() => handleScheduleAssetExpiry(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Agendar
                      </button>
                    )}
                    {editable && (
                      <button
                        type="button"
                        onClick={() => handleNotifyAssetExpiry(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        Notificar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {warrantyAssets.length === 0 && (
            <p className="text-sm text-slate-500 py-8 text-center">No hay garantías o plazos registrados para este filtro.</p>
          )}
        </div>
      )}

      {/* TAB: PREVENTIVE MAINTENANCE */}
      {tab === 'preventive' && (
        <div className="space-y-4">
          {editable && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 accent-text" />
                    Plantillas rápidas de mantenimiento preventivo
                  </h3>
                  <p className="text-xs text-slate-500">
                    Programa controles periódicos con un clic y sincronízalos con el calendario familiar.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {PREVENTIVE_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{tpl.targetName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{tpl.issue}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">Cada {tpl.intervalDays} días</p>
                    </div>
                    <button
                      type="button"
                      disabled={schedulingTemplateId === tpl.id}
                      onClick={() => handleActivatePreventiveTemplate(tpl)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 accent-text" />
                      Programar próximo
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agenda de próximos controles técnicos ({preventiveQueue.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {preventiveQueue.map(({ repair, daysUntil }) => (
                <div key={repair.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{repair.targetName}</p>
                      <span
                        className={`text-xs font-medium tabular-nums ${
                          daysUntil < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : daysUntil <= 14
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {daysUntil < 0
                          ? `Atrasado ${Math.abs(daysUntil)} día(s) (${repair.nextMaintenanceDate})`
                          : daysUntil === 0
                          ? `Hoy (${repair.nextMaintenanceDate})`
                          : `En ${daysUntil} día(s) (${repair.nextMaintenanceDate})`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{repair.issue}</p>
                    {repair.notes && <p className="text-[11px] text-slate-400">{repair.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
                    {canSyncCalendar && (
                      <button
                        type="button"
                        onClick={() => handleScheduleRepairFollowUp(repair)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Agendar
                      </button>
                    )}
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const renewed = addDaysISO(today, 90);
                            await updateFamilyDoc('repairs', repair.id, {
                              status: 'completed',
                              date: today,
                              nextMaintenanceDate: renewed,
                            });
                            setMaintMsg(`Control de "${repair.targetName}" marcado al día. Próximo: ${renewed}.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Realizado (+90d)
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFamilyDoc('repairs', repair.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar control"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {preventiveQueue.length === 0 && (
              <p className="text-sm text-slate-500 py-6 text-center">
                Aún no hay controles preventivos programados. Usa las plantillas de arriba o define una fecha en cualquier reparación.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
