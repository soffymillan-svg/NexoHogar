import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import heroUtilityImg from '../../assets/images/home_maintenance_hub_hero_1797603746177.jpg';
import climateCareImg from '../../assets/images/home_preventive_climate_1797603745935.jpg';
import workshopToolsImg from '../../assets/images/home_tools_workshop_1797603746435.jpg';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, todayISO } from '../../types';
import {
  ASSET_STATUS_META,
  FREQUENCY_LABELS,
  MONTH_NAMES_ES,
  PRIORITY_META,
  REPAIR_STATUS_META,
  diffDaysISO,
} from './maintenanceConstants';

export type MaintTabId =
  | 'dashboard'
  | 'assets'
  | 'planner'
  | 'repairs'
  | 'providers'
  | 'budgets'
  | 'warranties'
  | 'calendar'
  | 'history'
  | 'reports';

interface Props {
  onNavigate: (tab: MaintTabId, opts?: { assetId?: string }) => void;
  onQuickAction: (action: 'new_asset' | 'new_plan' | 'new_repair') => void;
  editable: boolean;
}

export const MaintenanceDashboardTab: React.FC<Props> = ({
  onNavigate,
  onQuickAction,
  editable,
}) => {
  const { activeFamily } = useApp();
  const { assets, repairs, homeMaintPlans, homeMaintExpenses, homeHistoryLogs } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();
  const currentMonthKey = today.slice(0, 7);

  const healthMetrics = useMemo(() => {
    const activeAssets = assets.filter((a) => a.status !== 'retired');
    const operational = activeAssets.filter((a) => a.status === 'operational').length;
    const reviewNeeded = activeAssets.filter(
      (a) => a.status === 'needs_maintenance' || a.status === 'in_repair'
    );
    const openRepairs = repairs.filter((r) => REPAIR_STATUS_META[r.status]?.isOpen !== false);
    const overduePlans = homeMaintPlans.filter(
      (p) => p.status !== 'paused' && p.status !== 'completed' && p.nextDate < today
    );
    const upcomingPlans = homeMaintPlans
      .filter((p) => p.status !== 'paused' && p.nextDate >= today)
      .sort((a, b) => a.nextDate.localeCompare(b.nextDate));

    const completedCount =
      repairs.filter((r) => r.status === 'completed').length +
      homeMaintPlans.filter((p) => p.status === 'completed' || Boolean(p.lastDoneDate)).length +
      homeHistoryLogs.length;

    const expiringWarranties = assets.filter((a) => {
      if (!a.warrantyExpiry) return false;
      const days = diffDaysISO(a.warrantyExpiry, today);
      const limit = a.warrantyAlertDays ?? 30;
      return days >= 0 && days <= limit;
    });

    const expiredWarranties = assets.filter(
      (a) => a.warrantyExpiry && a.warrantyExpiry < today
    );

    const scoreBase = activeAssets.length > 0 ? (operational / activeAssets.length) * 70 : 70;
    const penalty = Math.min(35, overduePlans.length * 6 + openRepairs.length * 5);
    const bonus = Math.min(30, homeMaintPlans.length > 0 ? 30 - Math.min(30, overduePlans.length * 5) : 15);
    const score = Math.max(15, Math.min(100, Math.round(scoreBase + bonus - penalty)));

    return {
      activeAssets,
      operational,
      reviewNeeded,
      openRepairs,
      overduePlans,
      upcomingPlans,
      completedCount,
      expiringWarranties,
      expiredWarranties,
      score,
    };
  }, [assets, repairs, homeMaintPlans, homeHistoryLogs, today]);

  // Combined spend avoiding double-counting expenses linked to a repair
  const spendSummary = useMemo(() => {
    const linkedRepairIds = new Set(
      homeMaintExpenses.filter((e) => e.repairId && e.kind === 'expense').map((e) => e.repairId!)
    );
    const realExpenses = homeMaintExpenses.filter(
      (e) => e.kind === 'expense' && e.status !== 'rejected'
    );
    const unlinkedRepairs = repairs.filter(
      (r) => r.cost > 0 && !linkedRepairIds.has(r.id)
    );

    let totalAllTime = 0;
    let totalThisMonth = 0;
    const byCategory = new Map<string, number>();
    const byMonth = new Map<string, number>();

    for (const e of realExpenses) {
      totalAllTime += e.amount;
      if (e.date.startsWith(currentMonthKey)) totalThisMonth += e.amount;
      byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount);
      const mk = e.date.slice(0, 7);
      byMonth.set(mk, (byMonth.get(mk) || 0) + e.amount);
    }

    for (const r of unlinkedRepairs) {
      totalAllTime += r.cost;
      if (r.date.startsWith(currentMonthKey)) totalThisMonth += r.cost;
      byCategory.set('Reparaciones', (byCategory.get('Reparaciones') || 0) + r.cost);
      const mk = r.date.slice(0, 7);
      byMonth.set(mk, (byMonth.get(mk) || 0) + r.cost);
    }

    const monthlySeries = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i));
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return {
        mes: MONTH_NAMES_ES[d.getMonth()]?.slice(0, 3) || mk,
        monto: Math.round(byMonth.get(mk) || 0),
      };
    });

    const categorySeries = Array.from(byCategory.entries())
      .map(([categoria, monto]) => ({ categoria, monto: Math.round(monto) }))
      .sort((a, b) => b.monto - a.monto)
      .slice(0, 6);

    return {
      totalAllTime,
      totalThisMonth,
      monthlySeries,
      categorySeries,
    };
  }, [homeMaintExpenses, repairs, currentMonthKey]);

  const urgentRepairs = useMemo(
    () =>
      healthMetrics.openRepairs.filter(
        (r) => r.priority === 'urgent' || r.priority === 'high'
      ),
    [healthMetrics.openRepairs]
  );

  return (
    <div className="space-y-6">
      {/* Architectural Control Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 ui-surface-card rounded-2xl overflow-hidden flex flex-col sm:flex-row">
          <div className="sm:w-56 md:w-64 shrink-0 bg-slate-900 relative overflow-hidden">
            <img
              src={heroUtilityImg}
              alt="Centro técnico y mantenimiento del hogar"
              className="w-full h-44 sm:h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-white">
              <p className="text-[11px] uppercase tracking-wider text-teal-300 font-semibold">
                Índice de estado
              </p>
              <p className="text-2xl font-bold tabular-nums">{healthMetrics.score}% óptimo</p>
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Estado Integral de la Vivienda
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Supervisa equipos, mantenimientos preventivos, averías activas, garantías y presupuestos desde un único panel operativo.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Operativos</p>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {healthMetrics.operational} / {healthMetrics.activeAssets.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Por revisar</p>
                <p className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {healthMetrics.reviewNeeded.length} equipos
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Gasto del mes</p>
                <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatMoney(spendSummary.totalThisMonth, currency)}
                </p>
              </div>
            </div>

            {editable && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onQuickAction('new_plan')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
                >
                  <CalendarClock className="w-3.5 h-3.5" /> Programar mantenimiento
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAction('new_repair')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Wrench className="w-3.5 h-3.5" /> Reportar avería
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAction('new_asset')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" /> Alta en inventario
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Visual Prevention & Workshop Quick Cards */}
        <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('planner')}
            className="ui-surface-card rounded-2xl overflow-hidden flex items-center text-left hover:border-teal-500/50 transition-colors"
          >
            <div className="w-24 h-24 shrink-0 bg-slate-900">
              <img
                src={climateCareImg}
                alt="Climatización y prevención"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-3.5 min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                Planificador Preventivo
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {homeMaintPlans.length} rutinas · {healthMetrics.overduePlans.length} vencidas
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text mt-1.5">
                Abrir agenda <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('providers')}
            className="ui-surface-card rounded-2xl overflow-hidden flex items-center text-left hover:border-teal-500/50 transition-colors"
          >
            <div className="w-24 h-24 shrink-0 bg-slate-900">
              <img
                src={workshopToolsImg}
                alt="Profesionales y reparaciones"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-3.5 min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                Técnicos y Presupuestos
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {healthMetrics.openRepairs.length} averías abiertas
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text mt-1.5">
                Gestionar <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* 4 Core KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="ui-surface-card rounded-2xl p-4 text-left hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Próximos mant.</span>
            <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {healthMetrics.upcomingPlans.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {healthMetrics.overduePlans.length > 0
              ? `${healthMetrics.overduePlans.length} atrasado(s)`
              : 'Sin retrasos'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('repairs')}
          className="ui-surface-card rounded-2xl p-4 text-left hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Reparaciones pend.</span>
            <Wrench className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {healthMetrics.openRepairs.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {urgentRepairs.length > 0
              ? `${urgentRepairs.length} prioridad alta/urgente`
              : 'Prioridad controlada'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="ui-surface-card rounded-2xl p-4 text-left hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Tareas completadas</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {healthMetrics.completedCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Historial acumulado</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('budgets')}
          className="ui-surface-card rounded-2xl p-4 text-left hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Gasto acumulado</span>
            <TrendingUp className="w-4 h-4 accent-text" />
          </div>
          <p className="mt-1.5 text-2xl font-bold accent-text tabular-nums">
            {formatMoney(spendSummary.totalAllTime, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Este mes: {formatMoney(spendSummary.totalThisMonth, currency)}
          </p>
        </button>
      </div>

      {/* Important Alerts & Equipment Needing Review */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ui-surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Alertas importantes del hogar
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-medium accent-text hover:underline"
            >
              Ver calendario
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {healthMetrics.overduePlans.slice(0, 4).map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 truncate">
                    Mantenimiento vencido · {p.title}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Fecha límite {p.nextDate} · {p.assigneeName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline shrink-0"
                >
                  Atender
                </button>
              </div>
            ))}

            {urgentRepairs.slice(0, 3).map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-orange-700 dark:text-orange-400 truncate">
                    Avería {PRIORITY_META[r.priority || 'medium'].label} · {r.targetName}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{r.issue}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline shrink-0"
                >
                  Revisar
                </button>
              </div>
            ))}

            {healthMetrics.expiringWarranties.slice(0, 3).map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 truncate">
                    Garantía próxima a vencer · {a.name}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Vence {a.warrantyExpiry} ({diffDaysISO(a.warrantyExpiry!, today)}d)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('warranties')}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline shrink-0"
                >
                  Ver póliza
                </button>
              </div>
            ))}

            {healthMetrics.overduePlans.length === 0 &&
              urgentRepairs.length === 0 &&
              healthMetrics.expiringWarranties.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-500">
                  No hay alertas críticas activas en este momento.
                </div>
              )}
          </div>
        </div>

        {/* Equipment Needing Review + Next Scheduled */}
        <div className="ui-surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Equipos que requieren revisión y próximos controles
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('assets')}
              className="text-xs font-medium accent-text hover:underline"
            >
              Ver inventario
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {healthMetrics.reviewNeeded.slice(0, 4).map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {a.name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {a.category}
                    {a.location ? ` · ${a.location}` : ''} ·{' '}
                    <span className={ASSET_STATUS_META[a.status].toneClass}>
                      {ASSET_STATUS_META[a.status].label}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('history', { assetId: a.id })}
                  className="text-xs font-medium accent-text hover:underline shrink-0"
                >
                  Historial
                </button>
              </div>
            ))}

            {healthMetrics.upcomingPlans.slice(0, 4).map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {p.title}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums truncate">
                    {p.nextDate} · {FREQUENCY_LABELS[p.frequency]} · {p.assigneeName}
                  </p>
                </div>
                <span className={`text-[11px] font-semibold shrink-0 ${PRIORITY_META[p.priority].toneClass}`}>
                  {PRIORITY_META[p.priority].label}
                </span>
              </div>
            ))}

            {healthMetrics.reviewNeeded.length === 0 && healthMetrics.upcomingPlans.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">
                Todos los equipos registrados están operativos y sin controles pendientes.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ui-surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Evolución de gastos de mantenimiento (últimos 6 meses)
          </h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendSummary.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v: unknown) => [formatMoney(Number(v) || 0, currency), 'Gasto']}
                />
                <Bar dataKey="monto" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ui-surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Distribución por rubro de mantenimiento
          </h3>
          {spendSummary.categorySeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Registra gastos o reparaciones con costo para visualizar el desglose por categoría.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendSummary.categorySeries} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="categoria"
                    width={125}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    formatter={(v: unknown) => [formatMoney(Number(v) || 0, currency), 'Total']}
                  />
                  <Bar dataKey="monto" fill="#0284c7" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
