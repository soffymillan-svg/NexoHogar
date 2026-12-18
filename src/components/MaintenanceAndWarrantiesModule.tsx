import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  FileBarChart2,
  History,
  LayoutDashboard,
  Package,
  Plus,
  Receipt,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import { todayISO, type HomeAsset } from '../types';
import { BudgetsAndExpensesTab } from './maintenance/BudgetsAndExpensesTab';
import { HomeHistoryTab } from './maintenance/HomeHistoryTab';
import { HomeInventoryTab } from './maintenance/HomeInventoryTab';
import { MaintenanceCalendarTab } from './maintenance/MaintenanceCalendarTab';
import {
  MaintenanceDashboardTab,
  type MaintTabId,
} from './maintenance/MaintenanceDashboardTab';
import { MaintenancePlannerTab } from './maintenance/MaintenancePlannerTab';
import { MaintenanceReportsTab } from './maintenance/MaintenanceReportsTab';
import { ProfessionalsTab } from './maintenance/ProfessionalsTab';
import { RepairsManagementTab } from './maintenance/RepairsManagementTab';
import { WarrantiesAndDocsTab } from './maintenance/WarrantiesAndDocsTab';
import {
  REPAIR_STATUS_META,
  buildUnifiedHousingHistory,
  diffDaysISO,
} from './maintenance/maintenanceConstants';

type InitialMaintProp = MaintTabId | 'preventive';

function normalizeInitialTab(initial: InitialMaintProp): MaintTabId {
  if (initial === 'preventive') return 'planner';
  return initial;
}

export const MaintenanceAndWarrantiesModule: React.FC<{
  initialTab?: InitialMaintProp;
}> = ({ initialTab = 'dashboard' }) => {
  const { canWrite } = useApp();
  const {
    assets,
    repairs,
    contacts,
    homeMaintPlans,
    homeMaintExpenses,
    homeHistoryLogs,
  } = useFamilyData();

  const [tab, setTab] = useState<MaintTabId>(() => normalizeInitialTab(initialTab));
  const [maintMsg, setMaintMsg] = useState<string | null>(null);
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module === 'maintenance') {
      setTab(normalizeInitialTab(subNavRequest.subKey as InitialMaintProp));
    }
  }, [subNavRequest]);

  // Cross-tab coordination & prefill triggers
  const [openAssetCreateTick, setOpenAssetCreateTick] = useState(0);
  const [openPlanCreateTick, setOpenPlanCreateTick] = useState(0);
  const [openRepairCreateTick, setOpenRepairCreateTick] = useState(0);
  const [planPrefillAsset, setPlanPrefillAsset] = useState<HomeAsset | null>(null);
  const [repairPrefillAsset, setRepairPrefillAsset] = useState<HomeAsset | null>(null);
  const [historyAssetFilter, setHistoryAssetFilter] = useState('');

  const editable = canWrite('maintenance') || canWrite('warranties');
  const canSyncFinances = canWrite('finances');
  const canSyncCalendar = canWrite('calendar');
  const today = todayISO();

  const navCounts = useMemo(() => {
    const overduePlans = homeMaintPlans.filter(
      (p) => p.status !== 'paused' && p.status !== 'completed' && p.nextDate < today
    ).length;
    const openRepairs = repairs.filter(
      (r) => REPAIR_STATUS_META[r.status]?.isOpen !== false
    ).length;
    const expiringWarranties = assets.filter((a) => {
      if (!a.warrantyExpiry) return false;
      const d = diffDaysISO(a.warrantyExpiry, today);
      return d >= 0 && d <= (a.warrantyAlertDays ?? 30);
    }).length;
    const warrantiesCount = assets.filter(
      (a) => a.warrantyExpiry || a.returnDeadline
    ).length;
    const historyCount = buildUnifiedHousingHistory({
      homeHistoryLogs,
      repairs,
      homeMaintPlans,
      assets,
    }).length;

    return {
      overduePlans,
      openRepairs,
      expiringWarranties,
      warrantiesCount,
      historyCount,
    };
  }, [assets, repairs, homeMaintPlans, homeHistoryLogs, today]);

  const handleDashboardNavigate = (nextTab: MaintTabId, opts?: { assetId?: string }) => {
    if (opts?.assetId) setHistoryAssetFilter(opts.assetId);
    setTab(nextTab);
  };

  const handleQuickAction = (action: 'new_asset' | 'new_plan' | 'new_repair') => {
    if (!editable) return;
    if (action === 'new_asset') {
      setTab('assets');
      setOpenAssetCreateTick((n) => n + 1);
    } else if (action === 'new_plan') {
      setPlanPrefillAsset(null);
      setTab('planner');
      setOpenPlanCreateTick((n) => n + 1);
    } else {
      setRepairPrefillAsset(null);
      setTab('repairs');
      setOpenRepairCreateTick((n) => n + 1);
    }
  };

  const tabs: { id: MaintTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Panel', icon: LayoutDashboard },
    { id: 'assets', label: `Inventario (${assets.length})`, icon: Package },
    { id: 'planner', label: `Planificador (${homeMaintPlans.length})`, icon: CalendarClock },
    { id: 'repairs', label: `Reparaciones (${repairs.length})`, icon: Wrench },
    { id: 'providers', label: `Profesionales (${contacts.length})`, icon: Users },
    { id: 'budgets', label: `Presupuestos y gastos (${homeMaintExpenses.length})`, icon: Receipt },
    { id: 'warranties', label: `Garantías (${navCounts.warrantiesCount})`, icon: ShieldCheck },
    { id: 'calendar', label: 'Calendario', icon: CalendarDays },
    { id: 'history', label: `Historial (${navCounts.historyCount})`, icon: History },
    { id: 'reports', label: 'Informes', icon: FileBarChart2 },
  ];

  const hasAlerts =
    navCounts.overduePlans > 0 || navCounts.expiringWarranties > 0;

  return (
    <div className="space-y-5">
      {/* Unified Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Mantenimiento del Hogar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Centro integral de inventario, mantenimiento preventivo, reparaciones, profesionales, presupuestos, garantías e historial.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickAction('new_asset')}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 accent-text" /> Nuevo bien
            </button>
            <button
              type="button"
              onClick={() => handleQuickAction('new_plan')}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <CalendarClock className="w-3.5 h-3.5 accent-text" /> Planificar
            </button>
            <button
              type="button"
              onClick={() => handleQuickAction('new_repair')}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" /> Reportar avería
            </button>
          </div>
        )}
      </div>

      {/* Compact Alert Radar */}
      {hasAlerts && tab !== 'dashboard' && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {navCounts.overduePlans > 0 &&
                `${navCounts.overduePlans} mantenimiento(s) atrasado(s). `}
              {navCounts.expiringWarranties > 0 &&
                `${navCounts.expiringWarranties} garantía(s) próxima(s) a vencer.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {navCounts.overduePlans > 0 && (
              <button
                type="button"
                onClick={() => setTab('planner')}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-200"
              >
                Ver planificador
              </button>
            )}
            {navCounts.expiringWarranties > 0 && (
              <button
                type="button"
                onClick={() => setTab('warranties')}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-200"
              >
                Ver garantías
              </button>
            )}
          </div>
        </div>
      )}

      {/* Action Feedback Banner */}
      {maintMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{maintMsg}</span>
          <button
            type="button"
            onClick={() => setMaintMsg(null)}
            className="p-0.5 text-teal-600 dark:text-teal-300"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Horizontally Scrollable Navigation Strip */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl min-w-max">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-module */}
      {tab === 'dashboard' && (
        <MaintenanceDashboardTab
          onNavigate={handleDashboardNavigate}
          onQuickAction={handleQuickAction}
          editable={editable}
        />
      )}

      {tab === 'assets' && (
        <HomeInventoryTab
          editable={editable}
          externalOpenCreate={openAssetCreateTick}
          onNotify={setMaintMsg}
          onOpenHistoryForAsset={(assetId) => {
            setHistoryAssetFilter(assetId);
            setTab('history');
          }}
          onCreateRepairForAsset={(asset) => {
            setRepairPrefillAsset(asset);
            setTab('repairs');
          }}
          onCreatePlanForAsset={(asset) => {
            setPlanPrefillAsset(asset);
            setTab('planner');
          }}
        />
      )}

      {tab === 'planner' && (
        <MaintenancePlannerTab
          editable={editable}
          canSyncCalendar={canSyncCalendar}
          prefillAsset={planPrefillAsset}
          externalOpenCreate={openPlanCreateTick}
          onClearPrefill={() => setPlanPrefillAsset(null)}
          onNotify={setMaintMsg}
        />
      )}

      {tab === 'repairs' && (
        <RepairsManagementTab
          editable={editable}
          canSyncFinances={canSyncFinances}
          prefillAsset={repairPrefillAsset}
          externalOpenCreate={openRepairCreateTick}
          onClearPrefill={() => setRepairPrefillAsset(null)}
          onNotify={setMaintMsg}
        />
      )}

      {tab === 'providers' && (
        <ProfessionalsTab editable={editable} onNotify={setMaintMsg} />
      )}

      {tab === 'budgets' && (
        <BudgetsAndExpensesTab
          editable={editable}
          canSyncFinances={canSyncFinances}
          onNotify={setMaintMsg}
        />
      )}

      {tab === 'warranties' && (
        <WarrantiesAndDocsTab
          editable={editable}
          canSyncCalendar={canSyncCalendar}
          onNotify={setMaintMsg}
        />
      )}

      {tab === 'calendar' && (
        <MaintenanceCalendarTab
          editable={editable}
          canSyncCalendar={canSyncCalendar}
          onNotify={setMaintMsg}
          onNavigateTab={(nextTab) => setTab(nextTab)}
        />
      )}

      {tab === 'history' && (
        <HomeHistoryTab
          editable={editable}
          selectedAssetId={historyAssetFilter}
          onChangeAssetFilter={setHistoryAssetFilter}
          onNotify={setMaintMsg}
        />
      )}

      {tab === 'reports' && (
        <MaintenanceReportsTab
          defaultAssetId={historyAssetFilter}
          onNotify={setMaintMsg}
        />
      )}
    </div>
  );
};
