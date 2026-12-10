import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  BarChart3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import {
  clearSourceTraceabilityLog,
  getSourceTraceabilityLog,
} from '../../services/gardenApi';
import { formatMoney, todayISO } from '../../types';

export const GardenReportsAndSourcesTab: React.FC<{
  initialSubView?: 'reports' | 'sources';
}> = ({ initialSubView = 'reports' }) => {
  const { activeFamily } = useApp();
  const currency = activeFamily?.currency || 'ARS';
  const {
    gardenPlants,
    gardenDesigns,
    gardenDiagnostics,
    gardenCrops,
    gardenMaterials,
    tasks,
  } = useFamilyData();

  const [subView, setSubView] = useState<'reports' | 'sources'>(initialSubView);
  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);
  const [sourceLog, setSourceLog] = useState(() => getSourceTraceabilityLog());

  const gardenTasks = useMemo(() => tasks.filter((t) => t.area === 'garden'), [tasks]);
  const totalMaterialsSpent = gardenMaterials.reduce((s, m) => s + (m.price || 0), 0);
  const totalDesignsBudget = gardenDesigns.reduce((s, d) => s + (d.estimatedCost || 0), 0);

  const plantsByCategoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of gardenPlants) {
      map.set(p.category, (map.get(p.category) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, cantidad]) => ({ name, cantidad }));
  }, [gardenPlants]);

  const tasksSummaryData = useMemo(() => {
    const pending = gardenTasks.filter((t) => t.status !== 'completed').length;
    const completed = gardenTasks.filter((t) => t.status === 'completed').length;
    return [
      { estado: 'Pendientes', cantidad: pending },
      { estado: 'Completadas', cantidad: completed },
      { estado: 'Diagnósticos activos', cantidad: gardenDiagnostics.filter((d) => d.status !== 'resolved').length },
      { estado: 'Cultivos huerta', cantidad: gardenCrops.length },
    ];
  }, [gardenTasks, gardenDiagnostics, gardenCrops]);

  const exportFullExcel = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        gardenPlants.map((p) => ({
          NombreComun: p.commonName,
          NombreCientifico: p.scientificName,
          Categoria: p.category,
          Ubicacion: p.location,
          Estado: p.healthStatus,
          UltimoRiego: p.lastWateredDate || '',
          UltimaPoda: p.lastPrunedDate || '',
          UltimaFertilizacion: p.lastFertilizedDate || '',
          Fuente: p.speciesSource || 'Colección',
        }))
      ),
      'MisPlantas'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        gardenTasks.map((t) => ({
          Tarea: t.title,
          Tipo: t.category,
          Fecha: t.dueDate,
          Estado: t.status,
          Responsable: t.assigneeName,
          Frecuencia: t.frequency,
        }))
      ),
      'CalendarioTareas'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        gardenDiagnostics.map((d) => ({
          Fecha: d.date,
          Planta: d.plantName,
          Categoria: d.category,
          Diagnostico: d.matchedTitle,
          Sintomas: d.symptoms,
          Estado: d.status,
          Fuente: d.sourceName,
          URL: d.sourceUrl || '',
        }))
      ),
      'Diagnosticos'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        gardenDesigns.map((d) => ({
          Proyecto: d.name,
          Tipo: d.projectType,
          LargoM: d.lengthM,
          AnchoM: d.widthM,
          AreaM2: d.areaM2,
          Estilo: d.styleTemplate,
          PresupuestoEst: d.estimatedCost || 0,
        }))
      ),
      'DisenosJardin'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        gardenMaterials.map((m) => ({
          Material: m.name,
          Categoria: m.category,
          Cantidad: m.quantity,
          Requerido: m.neededQty || 0,
          Unidad: m.unit,
          Estado: m.condition,
          Precio: m.price || 0,
          Proyecto: m.projectName || 'General',
        }))
      ),
      'MaterialesGastos'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        sourceLog.map((s) => ({
          Fuente: s.sourceName,
          Tema: s.queriedTopic,
          Especie: s.speciesId || '',
          Estado: s.verificationStatus,
          Fecha: s.queriedAt,
          URL: s.sourceUrl,
        }))
      ),
      'FuentesConsultadas'
    );
    XLSX.writeFile(wb, `NexoHogar_Jardin_Integral_${todayISO()}.xlsx`);
  };

  const exportSummaryPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`NexoHogar — Informe de Jardín y Espacios Exteriores`, 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Fecha: ${todayISO()} · Plantas: ${gardenPlants.length} · Diseños: ${gardenDesigns.length} · Cultivos Huerta: ${gardenCrops.length}`,
      14,
      25
    );

    autoTable(doc, {
      startY: 32,
      head: [['Planta', 'Nombre Científico', 'Ubicación', 'Estado', 'Últ. Riego']],
      body: gardenPlants.map((p) => [
        p.commonName,
        p.scientificName,
        p.location,
        p.healthStatus,
        p.lastWateredDate || '-',
      ]),
    });

    const afterPlantsY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 70;
    autoTable(doc, {
      startY: afterPlantsY + 8,
      head: [['Tarea Jardín', 'Categoría', 'Fecha', 'Estado', 'Responsable']],
      body: gardenTasks.slice(0, 30).map((t) => [t.title, t.category, t.dueDate, t.status, t.assigneeName]),
    });

    const afterTasksY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;
    autoTable(doc, {
      startY: afterTasksY + 8,
      head: [['Material / Herramienta', 'Cantidad', 'Estado', 'Proyecto', 'Costo']],
      body: gardenMaterials.slice(0, 25).map((m) => [
        m.name,
        `${m.quantity} ${m.unit}`,
        m.condition,
        m.projectName || 'General',
        m.price ? formatMoney(m.price, currency) : '-',
      ]),
    });

    doc.save(`NexoHogar_Informe_Jardin_${todayISO()}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('reports')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
              subView === 'reports'
                ? 'bg-emerald-800 text-white'
                : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> Informes y Estadísticas
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceLog(getSourceTraceabilityLog());
              setSubView('sources');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
              subView === 'sources'
                ? 'bg-emerald-800 text-white'
                : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Fuentes y Trazabilidad ({sourceLog.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportFullExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Exportar Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={exportSummaryPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" /> Exportar Informe PDF
          </button>
        </div>
      </div>

      {subView === 'reports' ? (
        <div className="space-y-5">
          {/* Metrics summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-stone-500 dark:text-slate-400 block">Colección registrada</span>
              <p className="text-2xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {gardenPlants.length} plantas
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-stone-500 dark:text-slate-400 block">Superficie total diseñada</span>
              <p className="text-2xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {gardenDesigns.reduce((s, d) => s + d.areaM2, 0).toFixed(1)} m²
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-stone-500 dark:text-slate-400 block">Gastos en materiales</span>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                {formatMoney(totalMaterialsSpent, currency)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4">
              <span className="text-stone-500 dark:text-slate-400 block">Presupuesto proyectos 2D</span>
              <p className="text-2xl font-bold text-stone-900 dark:text-white tabular-nums mt-1">
                {formatMoney(totalDesignsBudget, currency)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5">
              <h4 className="text-sm font-bold text-stone-900 dark:text-white mb-4">Plantas por Ubicación</h4>
              {plantsByCategoryData.length === 0 ? (
                <p className="text-xs text-stone-500 py-12 text-center">Registra plantas para visualizar la distribución.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={plantsByCategoryData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="cantidad" fill="#15803d" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5">
              <h4 className="text-sm font-bold text-stone-900 dark:text-white mb-4">
                Actividad, Diagnósticos y Huerta
              </h4>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tasksSummaryData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="estado" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="cantidad" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-bold text-stone-900 dark:text-white">
                Registro de Fuentes Externas y Trazabilidad Botánica
              </h4>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Auditoría en tiempo real de todas las consultas reales realizadas a Pl@ntNet, Perenual, GBIF, iNaturalist y Open-Meteo (cero contenido generado por IA).
              </p>
            </div>
            {sourceLog.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearSourceTraceabilityLog();
                  setSourceLog([]);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs text-stone-600 dark:text-slate-300"
              >
                <Trash2 className="w-3.5 h-3.5" /> Limpiar registro local
              </button>
            )}
          </div>

          {sourceLog.length === 0 ? (
            <p className="text-xs text-stone-500 py-8 text-center">
              Aún no se registran consultas externas en esta sesión.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-slate-950 text-stone-600 dark:text-slate-300 border-b border-stone-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3 font-semibold">Fuente</th>
                    <th className="p-3 font-semibold">Información consultada</th>
                    <th className="p-3 font-semibold">Especie / ID</th>
                    <th className="p-3 font-semibold">Estado</th>
                    <th className="p-3 font-semibold">Fecha</th>
                    <th className="p-3 font-semibold text-right">Enlace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                  {sourceLog.map((s) => (
                    <tr key={s.id}>
                      <td className="p-3 font-bold text-emerald-800 dark:text-emerald-400">{s.sourceName}</td>
                      <td className="p-3 text-stone-800 dark:text-slate-200">{s.queriedTopic}</td>
                      <td className="p-3 italic text-stone-600 dark:text-slate-400">{s.speciesId || '-'}</td>
                      <td className="p-3">
                        <span
                          className={`font-semibold ${
                            s.verificationStatus === 'Confirmada'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {s.verificationStatus}
                        </span>
                      </td>
                      <td className="p-3 tabular-nums text-stone-500">{s.queriedAt.slice(0, 16).replace('T', ' ')}</td>
                      <td className="p-3 text-right">
                        <a
                          href={s.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Abrir <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
