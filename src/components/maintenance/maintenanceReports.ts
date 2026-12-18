import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  formatMoney,
  todayISO,
  type CurrencyCode,
  type HomeAsset,
  type HomeMaintenanceExpense,
  type HomeMaintenancePlan,
  type ProviderContact,
  type RepairRecord,
} from '../../types';
import {
  ASSET_STATUS_META,
  EXPENSE_STATUS_META,
  FREQUENCY_LABELS,
  HISTORY_EVENT_META,
  PLAN_STATUS_META,
  PRIORITY_META,
  REPAIR_STATUS_META,
  type UnifiedHistoryRow,
} from './maintenanceConstants';

export type MaintenanceReportScope =
  | 'integral'
  | 'maint_done'
  | 'maint_pending'
  | 'expenses'
  | 'repairs'
  | 'inventory'
  | 'warranties'
  | 'history';

export interface MaintenanceExportPayload {
  familyName: string;
  currency: CurrencyCode;
  assets: HomeAsset[];
  repairs: RepairRecord[];
  plans: HomeMaintenancePlan[];
  expenses: HomeMaintenanceExpense[];
  contacts: ProviderContact[];
  history: UnifiedHistoryRow[];
  filterAssetName?: string;
}

export function exportMaintenanceExcel(
  scope: MaintenanceReportScope,
  data: MaintenanceExportPayload
): void {
  const wb = XLSX.utils.book_new();
  const { currency, assets, repairs, plans, expenses, contacts, history } = data;
  const today = todayISO();

  const appendInventory = () => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        assets.map((a) => ({
          Nombre: a.name,
          Categoria: a.category,
          Ubicacion: a.location || '-',
          Marca: a.brand,
          Modelo: a.model,
          Serie: a.serialNumber || '-',
          FechaInstalacionCompra: a.installDate || a.purchaseDate || '-',
          Valor: a.price || 0,
          Moneda: currency,
          Estado: ASSET_STATUS_META[a.status]?.label || a.status,
          GarantiaVence: a.warrantyExpiry || '-',
          Proveedor: a.providerName || '-',
          Observaciones: a.notes || '',
        }))
      ),
      'InventarioHogar'
    );
  };

  const appendPlans = (onlyDone?: boolean) => {
    const filtered =
      onlyDone === undefined
        ? plans
        : onlyDone
          ? plans.filter((p) => p.status === 'completed' || Boolean(p.lastDoneDate))
          : plans.filter((p) => p.status !== 'completed' && p.status !== 'paused');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        filtered.map((p) => ({
          Tarea: p.title,
          Categoria: p.category,
          Frecuencia: FREQUENCY_LABELS[p.frequency] || p.frequency,
          ProximaFecha: p.nextDate,
          UltimaEjecucion: p.lastDoneDate || '-',
          Prioridad: PRIORITY_META[p.priority]?.label || p.priority,
          Estado: PLAN_STATUS_META[p.status]?.label || p.status,
          Responsable: p.assigneeName,
          BienAsociado: p.assetName || '-',
          Ubicacion: p.location || '-',
          CostoEstimado: p.estimatedCost || 0,
        }))
      ),
      onlyDone === undefined ? 'PlanMantenimiento' : onlyDone ? 'MantRealizados' : 'MantPendientes'
    );
  };

  const appendRepairs = () => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        repairs.map((r) => ({
          Fecha: r.date,
          BienOSector: r.targetName,
          Ubicacion: r.location || '-',
          FallaOProblema: r.issue,
          Prioridad: r.priority ? PRIORITY_META[r.priority].label : 'Media',
          Responsable: r.assigneeName || '-',
          Estado: REPAIR_STATUS_META[r.status]?.label || r.status,
          Presupuesto: r.budgetAmount || 0,
          GastoReal: r.cost || 0,
          Profesional: r.technician || '-',
          TrabajoRealizado: r.workDone || '-',
          ResultadoFinal: r.resultNotes || '-',
        }))
      ),
      'Reparaciones'
    );
  };

  const appendExpenses = () => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        expenses.map((e) => ({
          Fecha: e.date,
          Tipo: e.kind === 'quote' ? 'Presupuesto' : 'Gasto',
          Concepto: e.title,
          Categoria: e.category,
          Importe: e.amount,
          Moneda: currency,
          Estado: EXPENSE_STATUS_META[e.status]?.label || e.status,
          Proveedor: e.providerName || '-',
          GrupoComparativa: e.quoteGroup || '-',
          Bien: e.assetName || '-',
          Observaciones: e.notes || '',
        }))
      ),
      'PresupuestosYGastos'
    );
  };

  const appendWarranties = () => {
    const wAssets = assets.filter((a) => a.warrantyExpiry || a.returnDeadline);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        wAssets.map((a) => ({
          Bien: a.name,
          MarcaModelo: `${a.brand} ${a.model}`,
          FechaCompra: a.purchaseDate || '-',
          VencimientoGarantia: a.warrantyExpiry || '-',
          LimiteCambio: a.returnDeadline || '-',
          DiasAlerta: a.warrantyAlertDays ?? 30,
          Proveedor: a.providerName || '-',
          Condiciones: a.warrantyConditions || '-',
        }))
      ),
      'Garantias'
    );
  };

  const appendHistory = () => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        history.map((h) => ({
          Fecha: h.date,
          Tipo: HISTORY_EVENT_META[h.eventType]?.label || h.eventType,
          Titulo: h.title,
          Bien: h.assetName || 'General hogar',
          Ubicacion: h.location || '-',
          RealizadoPor: h.performedBy,
          Presupuesto: h.budgetAmount ?? '-',
          Costo: h.cost,
          Detalle: h.description,
        }))
      ),
      'HistorialVivienda'
    );
  };

  const appendProviders = () => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        contacts.map((c) => ({
          Nombre: c.name,
          Especialidad: c.specialty,
          Telefono: c.phone,
          Direccion: c.address || '-',
          Urgencias24h: c.isEmergency ? 'Sí' : 'No',
          UltimoTrabajo: c.lastQuoteOrWork || '-',
          Notas: c.notes || '',
        }))
      ),
      'Profesionales'
    );
  };

  if (scope === 'integral') {
    appendInventory();
    appendPlans();
    appendRepairs();
    appendExpenses();
    appendWarranties();
    appendProviders();
    appendHistory();
  } else if (scope === 'maint_done') {
    appendPlans(true);
  } else if (scope === 'maint_pending') {
    appendPlans(false);
  } else if (scope === 'expenses') {
    appendExpenses();
  } else if (scope === 'repairs') {
    appendRepairs();
  } else if (scope === 'inventory') {
    appendInventory();
  } else if (scope === 'warranties') {
    appendWarranties();
  } else if (scope === 'history') {
    appendHistory();
  }

  XLSX.writeFile(wb, `NexoHogar_Mantenimiento_${scope}_${today}.xlsx`);
}

export function exportMaintenancePdf(
  scope: MaintenanceReportScope,
  data: MaintenanceExportPayload
): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const { familyName, currency, assets, repairs, plans, expenses, history, filterAssetName } = data;
  const today = todayISO();

  const scopeLabels: Record<MaintenanceReportScope, string> = {
    integral: 'Informe Integral de Mantenimiento del Hogar',
    maint_done: 'Mantenimientos Realizados',
    maint_pending: 'Mantenimientos Pendientes y Programados',
    expenses: 'Presupuestos y Gastos de Mantenimiento',
    repairs: 'Registro de Reparaciones e Incidencias',
    inventory: 'Inventario de Bienes y Equipamiento del Hogar',
    warranties: 'Garantías y Documentación del Hogar',
    history: filterAssetName
      ? `Historial Técnico — ${filterAssetName}`
      : 'Historial Cronológico de la Vivienda',
  };

  doc.setFontSize(15);
  doc.text(`NexoHogar · ${familyName || 'Hogar'} — ${scopeLabels[scope]}`, 14, 16);
  doc.setFontSize(9.5);
  doc.text(
    `Generado: ${today} · Inventario: ${assets.length} bienes · Planes: ${plans.length} · Reparaciones: ${repairs.length}`,
    14,
    22
  );

  let startY = 28;
  const addSection = (title: string, head: string[][], body: (string | number)[][]) => {
    if (startY > 170) {
      doc.addPage();
      startY = 18;
    }
    doc.setFontSize(11);
    doc.text(title, 14, startY);
    autoTable(doc, {
      startY: startY + 3,
      head,
      body: body.length > 0 ? body : [['Sin registros en esta sección', '', '', '', '']],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 118, 110] },
    });
    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    startY = (lastY || startY + 25) + 10;
  };

  if (scope === 'integral' || scope === 'inventory') {
    addSection(
      'Inventario del Hogar',
      [['Bien', 'Categoría', 'Ubicación', 'Marca / Modelo', 'Estado', 'Garantía']],
      assets.map((a) => [
        a.name,
        a.category,
        a.location || '-',
        `${a.brand} ${a.model}`,
        ASSET_STATUS_META[a.status]?.label || a.status,
        a.warrantyExpiry || '-',
      ])
    );
  }

  if (scope === 'integral' || scope === 'maint_pending') {
    const pendingPlans = plans.filter((p) => p.status !== 'completed' && p.status !== 'paused');
    addSection(
      'Mantenimientos Pendientes y Programados',
      [['Tarea', 'Frecuencia', 'Próxima fecha', 'Prioridad', 'Responsable', 'Bien / Sector']],
      pendingPlans.map((p) => [
        p.title,
        FREQUENCY_LABELS[p.frequency] || p.frequency,
        p.nextDate,
        PRIORITY_META[p.priority]?.label || p.priority,
        p.assigneeName,
        p.assetName || p.location || 'Hogar',
      ])
    );
  }

  if (scope === 'integral' || scope === 'maint_done') {
    const donePlans = plans.filter((p) => p.status === 'completed' || Boolean(p.lastDoneDate));
    addSection(
      'Mantenimientos Realizados',
      [['Tarea', 'Última ejecución', 'Frecuencia', 'Responsable', 'Bien / Sector', 'Costo est.']],
      donePlans.map((p) => [
        p.title,
        p.lastDoneDate || p.nextDate,
        FREQUENCY_LABELS[p.frequency] || p.frequency,
        p.providerName || p.assigneeName,
        p.assetName || p.location || 'Hogar',
        p.estimatedCost ? formatMoney(p.estimatedCost, currency) : '-',
      ])
    );
  }

  if (scope === 'integral' || scope === 'repairs') {
    addSection(
      'Reparaciones y Averías',
      [['Fecha', 'Bien / Sector', 'Problema', 'Estado', 'Profesional', 'Presupuesto / Costo']],
      repairs.map((r) => [
        r.date,
        r.targetName,
        r.issue,
        REPAIR_STATUS_META[r.status]?.label || r.status,
        r.technician || r.assigneeName || '-',
        `${r.budgetAmount ? formatMoney(r.budgetAmount, currency) : '-'} / ${formatMoney(r.cost || 0, currency)}`,
      ])
    );
  }

  if (scope === 'integral' || scope === 'expenses') {
    addSection(
      'Presupuestos y Gastos',
      [['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Proveedor', 'Estado', 'Importe']],
      expenses.map((e) => [
        e.date,
        e.kind === 'quote' ? 'Presupuesto' : 'Gasto',
        e.title,
        e.category,
        e.providerName || '-',
        EXPENSE_STATUS_META[e.status]?.label || e.status,
        formatMoney(e.amount || 0, currency),
      ])
    );
  }

  if (scope === 'warranties') {
    const wAssets = assets.filter((a) => a.warrantyExpiry || a.returnDeadline);
    addSection(
      'Garantías Vigentes e Históricas',
      [['Bien', 'Marca / Modelo', 'Compra', 'Vence Garantía', 'Cambio / Dev.', 'Proveedor']],
      wAssets.map((a) => [
        a.name,
        `${a.brand} ${a.model}`,
        a.purchaseDate || '-',
        a.warrantyExpiry || '-',
        a.returnDeadline || '-',
        a.providerName || '-',
      ])
    );
  }

  if (scope === 'integral' || scope === 'history') {
    addSection(
      filterAssetName ? `Historial de ${filterAssetName}` : 'Historial de la Vivienda',
      [['Fecha', 'Tipo', 'Intervención', 'Bien / Sector', 'Realizado por', 'Costo']],
      history.slice(0, 60).map((h) => [
        h.date,
        HISTORY_EVENT_META[h.eventType]?.label || h.eventType,
        h.title,
        h.assetName || h.location || 'Vivienda',
        h.performedBy,
        formatMoney(h.cost || 0, currency),
      ])
    );
  }

  doc.save(`NexoHogar_Mantenimiento_${scope}_${today}.pdf`);
}
