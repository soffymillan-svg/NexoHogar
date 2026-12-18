import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { buildUnifiedHousingHistory } from './maintenanceConstants';
import {
  exportMaintenanceExcel,
  exportMaintenancePdf,
  type MaintenanceExportPayload,
  type MaintenanceReportScope,
} from './maintenanceReports';

interface Props {
  defaultAssetId?: string;
  onNotify: (msg: string) => void;
}

export const MaintenanceReportsTab: React.FC<Props> = ({
  defaultAssetId = '',
  onNotify,
}) => {
  const { activeFamily } = useApp();
  const {
    assets,
    repairs,
    homeMaintPlans,
    homeMaintExpenses,
    homeHistoryLogs,
    contacts,
  } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const [historyAssetId, setHistoryAssetId] = useState(defaultAssetId);

  const unifiedHistory = useMemo(
    () =>
      buildUnifiedHousingHistory({
        homeHistoryLogs,
        repairs,
        homeMaintPlans,
        assets,
      }),
    [homeHistoryLogs, repairs, homeMaintPlans, assets]
  );

  const filteredHistory = useMemo(
    () =>
      historyAssetId
        ? unifiedHistory.filter((h) => h.assetId === historyAssetId)
        : unifiedHistory,
    [unifiedHistory, historyAssetId]
  );

  const selectedAssetName = useMemo(
    () => assets.find((a) => a.id === historyAssetId)?.name,
    [assets, historyAssetId]
  );

  const buildPayload = (scope: MaintenanceReportScope): MaintenanceExportPayload => ({
    familyName: activeFamily?.name || 'Hogar',
    currency,
    assets,
    repairs,
    plans: homeMaintPlans,
    expenses: homeMaintExpenses,
    contacts,
    history: scope === 'history' ? filteredHistory : unifiedHistory,
    filterAssetName: scope === 'history' ? selectedAssetName : undefined,
  });

  const handleExport = (scope: MaintenanceReportScope, format: 'pdf' | 'excel', label: string) => {
    const payload = buildPayload(scope);
    if (format === 'pdf') exportMaintenancePdf(scope, payload);
    else exportMaintenanceExcel(scope, payload);
    onNotify(`Informe "${label}" descargado en ${format.toUpperCase()}.`);
  };

  const reportCards: {
    scope: MaintenanceReportScope;
    title: string;
    description: string;
    countLabel: string;
  }[] = [
    {
      scope: 'integral',
      title: 'Informe Integral del Hogar',
      description:
        'Incluye inventario completo, mantenimientos pendientes y realizados, reparaciones, gastos, garantías, profesionales e historial.',
      countLabel: `${assets.length} bienes · ${homeMaintPlans.length} planes · ${repairs.length} reparaciones`,
    },
    {
      scope: 'maint_done',
      title: 'Mantenimientos Realizados',
      description: 'Rutinas completadas con última fecha de ejecución, responsable y costo estimado.',
      countLabel: `${homeMaintPlans.filter((p) => p.status === 'completed' || Boolean(p.lastDoneDate)).length} tareas`,
    },
    {
      scope: 'maint_pending',
      title: 'Mantenimientos Pendientes',
      description: 'Cronograma próximo a vencer, frecuencia, prioridad y responsable asignado.',
      countLabel: `${homeMaintPlans.filter((p) => p.status !== 'completed' && p.status !== 'paused').length} pendientes`,
    },
    {
      scope: 'expenses',
      title: 'Gastos y Presupuestos',
      description: 'Cotizaciones comparadas, presupuestos aprobados y egresos por categoría.',
      countLabel: `${homeMaintExpenses.length} registros`,
    },
    {
      scope: 'repairs',
      title: 'Reparaciones y Averías',
      description: 'Fallas reportadas, estado actual, profesional interviniente, presupuesto y resultado.',
      countLabel: `${repairs.length} reparaciones`,
    },
    {
      scope: 'inventory',
      title: 'Inventario del Hogar',
      description: 'Listado patrimonial completo con ubicación, marca, modelo, serie y estado.',
      countLabel: `${assets.length} bienes`,
    },
    {
      scope: 'warranties',
      title: 'Garantías y Coberturas',
      description: 'Vencimientos de garantía, plazos de devolución, condiciones y proveedores.',
      countLabel: `${assets.filter((a) => a.warrantyExpiry || a.returnDeadline).length} pólizas`,
    },
    {
      scope: 'history',
      title: 'Historial Técnico de la Vivienda',
      description: 'Línea cronológica de intervenciones de toda la casa o filtrada por un bien específico.',
      countLabel: `${filteredHistory.length} eventos`,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Informes PDF y Excel
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Genera reportes listos para imprimir, archivar o compartir con técnicos, seguros y familiares.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 whitespace-nowrap">
            Filtrar informe de historial:
          </label>
          <select
            value={historyAssetId}
            onChange={(e) => setHistoryAssetId(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
          >
            <option value="">Toda la vivienda</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reportCards.map((card) => (
          <div
            key={card.scope}
            className="ui-surface-card rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{card.title}</h3>
                <span className="text-[11px] font-semibold accent-text tabular-nums shrink-0">
                  {card.countLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {card.description}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleExport(card.scope, 'pdf', card.title)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
              >
                <FileText className="w-3.5 h-3.5" /> Descargar PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport(card.scope, 'excel', card.title)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{' '}
                Descargar Excel (.xlsx)
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
