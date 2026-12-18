import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { deleteField } from 'firebase/firestore';
import { ArrowRightLeft, Copy, Download, FileSpreadsheet, Filter, History, Pencil, Plus, Printer, RefreshCw, Scale, Trash2, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import {
  FINANCE_CATEGORIES,
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type FinanceAccountItem,
  type FinanceTransaction,
  type ModuleKey,
} from '../types';
import {
  exportFinancesToExcel,
  exportFinancesToPDF,
  exportHistoricalRecordsToExcel,
  exportHistoricalRecordsToPDF,
  type HistoricalExportRow,
} from '../utils/exportReports';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

const CHART_COLORS = ['#0d9488', '#4f46e5', '#d97706', '#e11d48', '#64748b', '#059669'];

type HistorySourceId =
  | 'fixed_expense'
  | 'variable_expense'
  | 'extraordinary_expense'
  | 'income'
  | 'bills'
  | 'vehicleLogs'
  | 'shopping'
  | 'repairs';

interface HistorySourceOption {
  id: HistorySourceId;
  label: string;
  badgeColor: string;
  permKey: ModuleKey;
  defaultOn: boolean;
}

const HISTORY_SOURCES: HistorySourceOption[] = [
  { id: 'fixed_expense', label: 'Gastos fijos', badgeColor: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300', permKey: 'finances', defaultOn: true },
  { id: 'variable_expense', label: 'Gastos variables', badgeColor: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300', permKey: 'finances', defaultOn: true },
  { id: 'extraordinary_expense', label: 'Gastos extraordinarios', badgeColor: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', permKey: 'finances', defaultOn: true },
  { id: 'income', label: 'Ingresos', badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', permKey: 'finances', defaultOn: false },
  { id: 'bills', label: 'Facturas de servicios', badgeColor: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300', permKey: 'bills', defaultOn: true },
  { id: 'vehicleLogs', label: 'Servicios de vehículos', badgeColor: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300', permKey: 'vehicles', defaultOn: true },
  { id: 'shopping', label: 'Compras pagadas', badgeColor: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300', permKey: 'shopping', defaultOn: true },
  { id: 'repairs', label: 'Reparaciones del hogar', badgeColor: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300', permKey: 'maintenance', defaultOn: true },
];

export const FinancesModule: React.FC<{ initialTab?: 'movements' | 'accounts' | 'budgets' | 'goals' | 'stats' | 'categories' | 'history' }> = ({
  initialTab = 'movements',
}) => {
  const { activeFamily, members, currentMember, canRead, canWrite } = useApp();
  const {
    transactions,
    financeAccounts,
    customCategories,
    bills,
    vehicleLogs,
    vehicles,
    shoppingItems,
    repairs,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();

  const [tab, setTab] = useState<'movements' | 'accounts' | 'budgets' | 'goals' | 'stats' | 'categories' | 'history'>(initialTab);
  const [selectedMonth, setSelectedMonth] = useState(todayISO().slice(0, 7));
  const [filterType, setFilterType] = useState<'all' | FinanceTransaction['type']>('all');
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module !== 'finances') return;
    const key = subNavRequest.subKey;
    if (key === 'income') {
      setTab('movements');
      setFilterType('income');
    } else if (key === 'expense') {
      setTab('movements');
      setFilterType('variable_expense');
    } else if (key === 'movements') {
      setTab('movements');
      setFilterType('all');
    } else if (
      key === 'accounts' ||
      key === 'budgets' ||
      key === 'goals' ||
      key === 'stats' ||
      key === 'categories' ||
      key === 'history'
    ) {
      setTab(key);
    }
  }, [subNavRequest]);
  const [filterMember, setFilterMember] = useState('all');
  const [filterPayment, setFilterPayment] = useState('all');
  const [search, setSearch] = useState('');

  // Historical expenses filter state
  const [histSources, setHistSources] = useState<HistorySourceId[]>(
    HISTORY_SOURCES.filter((s) => s.defaultOn).map((s) => s.id)
  );
  const [histFrom, setHistFrom] = useState('');
  const [histTo, setHistTo] = useState('');
  const [histMember, setHistMember] = useState('all');
  const [histQuery, setHistQuery] = useState('');
  const [histSort, setHistSort] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');

  // New / Edit Transaction Form
  const [showTxForm, setShowTxForm] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<FinanceTransaction['type']>('variable_expense');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [txTime, setTxTime] = useState(nowTimeHHMM());
  const [txDesc, setTxDesc] = useState('');
  const [txCat, setTxCat] = useState('Supermercado');
  const [txSubcat, setTxSubcat] = useState('');
  const [txMemberUid, setTxMemberUid] = useState(currentMember?.uid || '');
  const [txPayment, setTxPayment] = useState('Débito');
  const [txAccount, setTxAccount] = useState('Banco principal');
  const [txRecurring, setTxRecurring] = useState(false);
  const [txInstallment, setTxInstallment] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txAttachmentId, setTxAttachmentId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // Account / Debt / Subscription / Budget / Goal Form
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accKind, setAccKind] = useState<FinanceAccountItem['kind']>('account');
  const [accName, setAccName] = useState('');
  const [accSubtype, setAccSubtype] = useState('');
  const [accCurrent, setAccCurrent] = useState('');
  const [accTarget, setAccTarget] = useState('');
  const [accDueDate, setAccDueDate] = useState('');
  const [accInstallPaid, setAccInstallPaid] = useState('0');
  const [accInstallTotal, setAccInstallTotal] = useState('1');
  const [goalContribId, setGoalContribId] = useState<string | null>(null);
  const [goalContribAmount, setGoalContribAmount] = useState('10000');

  // Account-to-account transfer & debt installment payment
  const [transferFromId, setTransferFromId] = useState('');
  const [transferToId, setTransferToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferFeedback, setTransferFeedback] = useState<string | null>(null);
  const [payingDebtId, setPayingDebtId] = useState<string | null>(null);
  const [payingDebtAmount, setPayingDebtAmount] = useState('');
  const [payingDebtRecordTx, setPayingDebtRecordTx] = useState(true);

  // Custom Category Form
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catParentType, setCatParentType] = useState<FinanceTransaction['type']>('variable_expense');
  const [catName, setCatName] = useState('');
  const [catSubs, setCatSubs] = useState('');

  const currency = activeFamily?.currency ?? 'ARS';
  const editable = canWrite('finances');

  const availableCategories = useMemo(() => {
    const base = FINANCE_CATEGORIES[txType] || [];
    const custom = customCategories
      .filter((c) => c.scope === 'finance' && c.parentType === txType)
      .map((c) => c.name);
    return Array.from(new Set([...base, ...custom]));
  }, [txType, customCategories]);

  const filteredTx = useMemo(() => {
    return transactions
      .filter((t) => (selectedMonth === 'all' ? true : t.date.startsWith(selectedMonth)))
      .filter((t) => (filterType === 'all' ? true : t.type === filterType))
      .filter((t) => (filterMember === 'all' ? true : t.memberName === filterMember))
      .filter((t) => (filterPayment === 'all' ? true : t.paymentMethod === filterPayment))
      .filter((t) =>
        search.trim()
          ? `${t.description} ${t.category} ${t.memberName} ${t.accountName}`.toLowerCase().includes(search.toLowerCase())
          : true
      )
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [transactions, selectedMonth, filterType, filterMember, filterPayment, search]);

  const summary = useMemo(() => {
    const inc = filteredTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const fix = filteredTx.filter((t) => t.type === 'fixed_expense').reduce((s, t) => s + t.amount, 0);
    const vari = filteredTx.filter((t) => t.type === 'variable_expense').reduce((s, t) => s + t.amount, 0);
    const ext = filteredTx.filter((t) => t.type === 'extraordinary_expense').reduce((s, t) => s + t.amount, 0);
    return { inc, fix, vari, ext, totalExp: fix + vari + ext, balance: inc - (fix + vari + ext) };
  }, [filteredTx]);

  const monthlyComparison = useMemo(() => {
    const map = new Map<string, { month: string; Ingresos: number; Egresos: number }>();
    for (const t of transactions) {
      const m = t.date.slice(0, 7);
      if (!map.has(m)) map.set(m, { month: m, Ingresos: 0, Egresos: 0 });
      const row = map.get(m)!;
      if (t.type === 'income') row.Ingresos += t.amount;
      else row.Egresos += t.amount;
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  }, [transactions]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTx) {
      if (t.type !== 'income') {
        map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
      }
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTx]);

  const memberContributions = useMemo(() => {
    const map = new Map<string, { name: string; ingresos: number; egresos: number }>();
    for (const t of filteredTx) {
      if (!map.has(t.memberName)) map.set(t.memberName, { name: t.memberName, ingresos: 0, egresos: 0 });
      const entry = map.get(t.memberName)!;
      if (t.type === 'income') entry.ingresos += t.amount;
      else entry.egresos += t.amount;
    }
    return Array.from(map.values());
  }, [filteredTx]);

  const permittedHistorySources = useMemo(
    () => HISTORY_SOURCES.filter((s) => canRead(s.permKey)),
    [canRead]
  );

  interface HistoricalRecordRow extends HistoricalExportRow {
    id: string;
    sourceId: HistorySourceId;
    badgeColor: string;
    subtext?: string;
  }

  const allHistoricalRecords = useMemo(() => {
    const selectedSet = new Set(histSources);
    const out: HistoricalRecordRow[] = [];

    if (canRead('finances')) {
      for (const tx of transactions) {
        const srcId = tx.type as HistorySourceId;
        if (!selectedSet.has(srcId)) continue;
        const meta = HISTORY_SOURCES.find((s) => s.id === srcId);
        out.push({
          id: `tx-${tx.id}`,
          sourceId: srcId,
          sourceLabel: meta?.label || tx.type,
          badgeColor: meta?.badgeColor || 'bg-slate-100 text-slate-700',
          date: tx.date,
          category: tx.subcategory ? `${tx.category} / ${tx.subcategory}` : tx.category,
          description: tx.description,
          memberName: tx.memberName || 'Familia',
          amount: tx.amount,
          isIncome: tx.type === 'income',
          subtext: `${tx.paymentMethod} · ${tx.accountName}`,
        });
      }
    }

    if (canRead('bills') && selectedSet.has('bills')) {
      const meta = HISTORY_SOURCES.find((s) => s.id === 'bills')!;
      for (const b of bills) {
        out.push({
          id: `bill-${b.id}`,
          sourceId: 'bills',
          sourceLabel: meta.label,
          badgeColor: meta.badgeColor,
          date: b.paidDate || b.dueDate,
          category: b.serviceName,
          description: `${b.serviceName} (${b.company})`,
          memberName: 'Hogar',
          amount: b.amount,
          isIncome: false,
          subtext: b.status === 'paid' ? 'Pagada' : `Vence ${b.dueDate}`,
        });
      }
    }

    if (canRead('vehicles') && selectedSet.has('vehicleLogs')) {
      const meta = HISTORY_SOURCES.find((s) => s.id === 'vehicleLogs')!;
      for (const l of vehicleLogs) {
        const veh = vehicles.find((v) => v.id === l.vehicleId);
        out.push({
          id: `vlog-${l.id}`,
          sourceId: 'vehicleLogs',
          sourceLabel: meta.label,
          badgeColor: meta.badgeColor,
          date: l.date,
          category: l.serviceCategory || l.logType,
          description: `${veh ? `${veh.make} ${veh.model}` : 'Vehículo'} · ${l.serviceCategory || l.logType}`,
          memberName: 'Vehículos',
          amount: l.cost,
          isIncome: false,
          subtext: `${l.mileage.toLocaleString('es-AR')} km${l.workshop ? ` · ${l.workshop}` : ''}`,
        });
      }
    }

    if (canRead('shopping') && selectedSet.has('shopping')) {
      const meta = HISTORY_SOURCES.find((s) => s.id === 'shopping')!;
      for (const item of shoppingItems) {
        if (!item.checked) continue;
        const amt = item.actualPrice ?? item.estimatedPrice;
        if (!amt || amt <= 0) continue;
        out.push({
          id: `shop-${item.id}`,
          sourceId: 'shopping',
          sourceLabel: meta.label,
          badgeColor: meta.badgeColor,
          date: item.purchasedAt ? item.purchasedAt.slice(0, 10) : todayISO(),
          category: item.category || 'Supermercado',
          description: `${item.name} (${item.quantity})`,
          memberName: item.assigneeName || 'Compras',
          amount: amt,
          isIncome: false,
          subtext: item.brand || undefined,
        });
      }
    }

    if (canRead('maintenance') && selectedSet.has('repairs')) {
      const meta = HISTORY_SOURCES.find((s) => s.id === 'repairs')!;
      for (const r of repairs) {
        if (!r.cost || r.cost <= 0) continue;
        out.push({
          id: `rep-${r.id}`,
          sourceId: 'repairs',
          sourceLabel: meta.label,
          badgeColor: meta.badgeColor,
          date: r.date,
          category: 'Reparación hogar',
          description: `${r.targetName}: ${r.issue}`,
          memberName: r.technician || 'Hogar',
          amount: r.cost,
          isIncome: false,
          subtext: r.workDone || undefined,
        });
      }
    }

    return out;
  }, [histSources, canRead, transactions, bills, vehicleLogs, vehicles, shoppingItems, repairs]);

  const filteredHistorical = useMemo(() => {
    const q = histQuery.trim().toLowerCase();
    const list = allHistoricalRecords
      .filter((r) => (!histFrom ? true : r.date >= histFrom))
      .filter((r) => (!histTo ? true : r.date <= histTo))
      .filter((r) => (histMember === 'all' ? true : r.memberName.toLowerCase() === histMember.toLowerCase()))
      .filter((r) =>
        q ? `${r.description} ${r.category} ${r.sourceLabel} ${r.memberName} ${r.subtext || ''}`.toLowerCase().includes(q) : true
      );

    return list.sort((a, b) => {
      if (histSort === 'date_desc') return b.date.localeCompare(a.date);
      if (histSort === 'date_asc') return a.date.localeCompare(b.date);
      if (histSort === 'amount_desc') return b.amount - a.amount;
      return a.amount - b.amount;
    });
  }, [allHistoricalRecords, histFrom, histTo, histMember, histQuery, histSort]);

  const historicalStats = useMemo(() => {
    const expenses = filteredHistorical.filter((r) => !r.isIncome);
    const incomes = filteredHistorical.filter((r) => r.isIncome);
    const totalOut = expenses.reduce((s, r) => s + r.amount, 0);
    const totalIn = incomes.reduce((s, r) => s + r.amount, 0);
    const avgOut = expenses.length > 0 ? totalOut / expenses.length : 0;
    const maxOut = expenses.reduce((m, r) => (r.amount > m ? r.amount : m), 0);

    const bySourceMap = new Map<string, { label: string; total: number; count: number }>();
    for (const r of filteredHistorical) {
      const prev = bySourceMap.get(r.sourceLabel) || { label: r.sourceLabel, total: 0, count: 0 };
      prev.total += r.amount;
      prev.count += 1;
      bySourceMap.set(r.sourceLabel, prev);
    }

    return {
      count: filteredHistorical.length,
      totalOut,
      totalIn,
      avgOut,
      maxOut,
      bySource: Array.from(bySourceMap.values()).sort((a, b) => b.total - a.total),
    };
  }, [filteredHistorical]);

  const [applyingRecurring, setApplyingRecurring] = useState(false);

  const pendingRecurringTemplates = useMemo(() => {
    if (selectedMonth === 'all') return [];
    const existingKeys = new Set(
      transactions
        .filter((t) => t.date.startsWith(selectedMonth))
        .map((t) => `${t.type}|${t.description.trim().toLowerCase()}|${t.category.toLowerCase()}`)
    );
    const templates = new Map<string, FinanceTransaction>();
    for (const t of transactions) {
      if (!t.isRecurring || t.date.startsWith(selectedMonth)) continue;
      const key = `${t.type}|${t.description.trim().toLowerCase()}|${t.category.toLowerCase()}`;
      if (!existingKeys.has(key) && !templates.has(key)) {
        templates.set(key, t);
      }
    }
    return Array.from(templates.values());
  }, [transactions, selectedMonth]);

  const handleApplyRecurring = async () => {
    if (selectedMonth === 'all' || pendingRecurringTemplates.length === 0) return;
    setApplyingRecurring(true);
    try {
      for (const tpl of pendingRecurringTemplates) {
        const dayNum = Math.min(28, Math.max(1, Number(tpl.date.slice(8, 10)) || 1));
        const targetDate = `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
        await createFamilyDoc(
          'finances',
          {
            type: tpl.type,
            amount: tpl.amount,
            date: targetDate,
            time: tpl.time || '09:00',
            description: tpl.description,
            category: tpl.category,
            ...(tpl.subcategory ? { subcategory: tpl.subcategory } : {}),
            memberUid: tpl.memberUid || currentMember?.uid || 'family',
            memberName: tpl.memberName || currentMember?.displayName || 'Integrante',
            paymentMethod: tpl.paymentMethod || 'Débito',
            accountName: tpl.accountName || 'Banco principal',
            isRecurring: true,
            ...(tpl.notes ? { notes: tpl.notes } : {}),
          },
          'tx'
        );
      }
    } finally {
      setApplyingRecurring(false);
    }
  };

  const fairSplitStats = useMemo(() => {
    const activeNames = members.filter((m) => m.status === 'active').map((m) => m.displayName);
    const participantNames =
      activeNames.length >= 2
        ? activeNames
        : Array.from(new Set(memberContributions.map((m) => m.name)));
    if (participantNames.length < 2) {
      return { sharePerMember: 0, balances: [] as { name: string; paid: number; net: number }[], transfers: [] as { from: string; to: string; amount: number }[] };
    }
    const paidByName = new Map<string, number>();
    for (const name of participantNames) paidByName.set(name, 0);
    for (const t of filteredTx) {
      if (t.type === 'income') continue;
      const targetName = paidByName.has(t.memberName) ? t.memberName : participantNames[0];
      paidByName.set(targetName, (paidByName.get(targetName) || 0) + t.amount);
    }
    const total = Array.from(paidByName.values()).reduce((s, v) => s + v, 0);
    const sharePerMember = total / participantNames.length;
    const balances = participantNames.map((name) => {
      const paid = paidByName.get(name) || 0;
      return { name, paid, net: paid - sharePerMember };
    });

    const debtors = balances.filter((b) => b.net < -1).map((b) => ({ name: b.name, rem: Math.abs(b.net) }));
    const creditors = balances.filter((b) => b.net > 1).map((b) => ({ name: b.name, rem: b.net }));
    const transfers: { from: string; to: string; amount: number }[] = [];
    let di = 0;
    let ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const amt = Math.min(debtors[di].rem, creditors[ci].rem);
      if (amt >= 1) {
        transfers.push({ from: debtors[di].name, to: creditors[ci].name, amount: Math.round(amt) });
      }
      debtors[di].rem -= amt;
      creditors[ci].rem -= amt;
      if (debtors[di].rem < 1) di++;
      if (creditors[ci].rem < 1) ci++;
    }
    return { sharePerMember, balances, transfers };
  }, [members, memberContributions, filteredTx]);

  const savingsInsights = useMemo(() => {
    const rate = summary.inc > 0 ? Math.round(((summary.inc - summary.totalExp) / summary.inc) * 100) : 0;
    const now = new Date();
    const curMonth = todayISO().slice(0, 7);
    const isCurrentMonth = selectedMonth === curMonth;
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const projectedExp = isCurrentMonth ? Math.round((summary.totalExp / dayOfMonth) * daysInMonth) : summary.totalExp;
    return { rate, projectedExp, isCurrentMonth };
  }, [summary, selectedMonth]);

  const resetTxForm = () => {
    setEditingTxId(null);
    setTxType('variable_expense');
    setTxAmount('');
    setTxDate(todayISO());
    setTxTime(nowTimeHHMM());
    setTxDesc('');
    setTxCat(FINANCE_CATEGORIES.variable_expense[0]);
    setTxSubcat('');
    setTxMemberUid(currentMember?.uid || '');
    setTxPayment('Débito');
    setTxAccount('Banco principal');
    setTxRecurring(false);
    setTxInstallment('');
    setTxNotes('');
    setTxAttachmentId(undefined);
    setShowTxForm(false);
  };

  const startEditTx = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxAmount(String(tx.amount));
    setTxDate(tx.date);
    setTxTime(tx.time);
    setTxDesc(tx.description);
    setTxCat(tx.category);
    setTxSubcat(tx.subcategory || '');
    setTxMemberUid(tx.memberUid || currentMember?.uid || '');
    setTxPayment(tx.paymentMethod);
    setTxAccount(tx.accountName);
    setTxRecurring(Boolean(tx.isRecurring));
    setTxInstallment(tx.installmentInfo || '');
    setTxNotes(tx.notes || '');
    setTxAttachmentId(tx.receiptAttachmentId);
    setShowTxForm(true);
  };

  const duplicateTx = (tx: FinanceTransaction) => {
    setEditingTxId(null);
    setTxType(tx.type);
    setTxAmount(String(tx.amount));
    setTxDate(todayISO());
    setTxTime(nowTimeHHMM());
    setTxDesc(tx.description);
    setTxCat(tx.category);
    setTxSubcat(tx.subcategory || '');
    setTxMemberUid(tx.memberUid || currentMember?.uid || '');
    setTxPayment(tx.paymentMethod);
    setTxAccount(tx.accountName);
    setTxRecurring(Boolean(tx.isRecurring));
    setTxInstallment(tx.installmentInfo || '');
    setTxNotes(tx.notes || '');
    setTxAttachmentId(undefined);
    setShowTxForm(true);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount);
    if (!Number.isFinite(amount) || amount < 0) return;
    setSaving(true);
    try {
      const chosenMember = members.find((m) => m.uid === txMemberUid) || currentMember;
      if (editingTxId) {
        await updateFamilyDoc('finances', editingTxId, {
          type: txType,
          amount,
          date: txDate,
          time: txTime,
          description: txDesc.trim(),
          category: txCat,
          subcategory: txSubcat.trim(),
          memberUid: chosenMember?.uid || currentMember?.uid || 'family',
          memberName: chosenMember?.displayName || currentMember?.displayName || 'Integrante',
          paymentMethod: txPayment,
          accountName: txAccount,
          isRecurring: txRecurring,
          installmentInfo: txInstallment.trim(),
          notes: txNotes.trim(),
          receiptAttachmentId: txAttachmentId ? txAttachmentId : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'finances',
          {
            type: txType,
            amount,
            date: txDate,
            time: txTime,
            description: txDesc.trim(),
            category: txCat,
            ...(txSubcat.trim() ? { subcategory: txSubcat.trim() } : {}),
            memberUid: chosenMember?.uid || currentMember?.uid || 'family',
            memberName: chosenMember?.displayName || currentMember?.displayName || 'Integrante',
            paymentMethod: txPayment,
            accountName: txAccount,
            isRecurring: txRecurring,
            ...(txInstallment.trim() ? { installmentInfo: txInstallment.trim() } : {}),
            ...(txAttachmentId ? { receiptAttachmentId: txAttachmentId } : {}),
            ...(txNotes.trim() ? { notes: txNotes.trim() } : {}),
          },
          'tx',
          {
            title: `${txType === 'income' ? 'Ingreso' : 'Gasto'}: ${txDesc.trim()}`,
            module: 'Finanzas',
            amount,
          }
        );
      }
      resetTxForm();
    } finally {
      setSaving(false);
    }
  };

  const resetAccForm = () => {
    setEditingAccId(null);
    setAccName('');
    setAccSubtype('');
    setAccCurrent('');
    setAccTarget('');
    setAccDueDate('');
    setAccInstallPaid('0');
    setAccInstallTotal('1');
  };

  const startEditAcc = (item: FinanceAccountItem) => {
    setEditingAccId(item.id);
    setAccKind(item.kind);
    setAccName(item.name);
    setAccSubtype(item.subtype || '');
    setAccCurrent(String(item.currentAmount ?? 0));
    setAccTarget(String(item.targetAmount ?? 0));
    setAccDueDate(item.dueDate || '');
    setAccInstallPaid(String(item.installmentsPaid ?? 0));
    setAccInstallTotal(String(item.installmentsTotal ?? 1));
  };

  const handleSaveAccountItem = async (kind: FinanceAccountItem['kind']) => {
    if (!accName.trim()) return;
    setSaving(true);
    try {
      if (editingAccId) {
        await updateFamilyDoc('accounts', editingAccId, {
          kind,
          name: accName.trim(),
          subtype: accSubtype.trim(),
          currentAmount: Number(accCurrent) || 0,
          targetAmount: Number(accTarget) || 0,
          dueDate: accDueDate || '',
          ...(kind === 'debt'
            ? {
                installmentsPaid: Math.max(0, Math.round(Number(accInstallPaid) || 0)),
                installmentsTotal: Math.max(1, Math.round(Number(accInstallTotal) || 1)),
              }
            : {}),
          ownerName: currentMember?.displayName || 'Familia',
        });
      } else {
        await createFamilyDoc('accounts', {
          kind,
          name: accName.trim(),
          ...(accSubtype.trim() ? { subtype: accSubtype.trim() } : {}),
          currentAmount: Number(accCurrent) || 0,
          targetAmount: Number(accTarget) || 0,
          ...(accDueDate ? { dueDate: accDueDate } : {}),
          ...(kind === 'debt'
            ? {
                installmentsPaid: Math.max(0, Math.round(Number(accInstallPaid) || 0)),
                installmentsTotal: Math.max(1, Math.round(Number(accInstallTotal) || 1)),
              }
            : {}),
          ownerName: currentMember?.displayName || 'Familia',
          status: 'active',
        }, 'acc');
      }
      resetAccForm();
    } finally {
      setSaving(false);
    }
  };

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatSubs('');
  };

  const handleCreateCustomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const subs = catSubs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    if (editingCatId) {
      await updateFamilyDoc('categories', editingCatId, {
        name: catName.trim(),
        subcategories: subs,
      });
    } else {
      await createFamilyDoc('categories', {
        scope: 'finance',
        parentType: catParentType,
        name: catName.trim(),
        subcategories: subs,
      }, 'cat');
    }
    resetCatForm();
  };

  return (
    <div className="space-y-6">
      {/* Header & Report Exports */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Finanzas Familiares</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ingresos, gastos fijos/variables/extraordinarios, cuentas, deudas, presupuestos y ahorro.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-3 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportFinancesToPDF({
                  familyName: activeFamily?.name || 'Familia',
                  currency,
                  periodLabel: selectedMonth === 'all' ? 'Histórico completo' : selectedMonth,
                  transactions: filteredTx,
                  action: 'download',
                })
              }
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportFinancesToPDF({
                  familyName: activeFamily?.name || 'Familia',
                  currency,
                  periodLabel: selectedMonth === 'all' ? 'Histórico completo' : selectedMonth,
                  transactions: filteredTx,
                  action: 'print',
                })
              }
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() =>
                exportFinancesToExcel({
                  familyName: activeFamily?.name || 'Familia',
                  periodLabel: selectedMonth === 'all' ? 'Histórico completo' : selectedMonth,
                  transactions: filteredTx,
                })
              }
              className="flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
          {editable && (
            <button
              type="button"
              onClick={() => {
                if (showTxForm) resetTxForm();
                else {
                  resetTxForm();
                  setShowTxForm(true);
                }
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nuevo movimiento
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Ingresos</p>
          <p className="mt-1 text-lg font-bold text-emerald-600 tabular-nums">{formatMoney(summary.inc, currency)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Gastos fijos</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{formatMoney(summary.fix, currency)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Gastos variables</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{formatMoney(summary.vari, currency)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Extraordinarios</p>
          <p className="mt-1 text-lg font-bold text-amber-600 tabular-nums">{formatMoney(summary.ext, currency)}</p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Balance del período</p>
          <p className={`mt-1 text-lg font-bold tabular-nums ${summary.balance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatMoney(summary.balance, currency)}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-xl">
        {[
          { id: 'movements', label: 'Movimientos' },
          { id: 'history', label: 'Gastos históricos' },
          { id: 'accounts', label: 'Cuentas y Deudas' },
          { id: 'budgets', label: 'Presupuestos y Suscripciones' },
          { id: 'goals', label: 'Ahorros y Objetivos' },
          { id: 'stats', label: 'Estadísticas y Aportes' },
          { id: 'categories', label: 'Categorías' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Add Transaction Form */}
      {showTxForm && editable && (
        <form
          onSubmit={handleSaveTransaction}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {editingTxId ? 'Editar movimiento financiero' : 'Registrar ingreso o egreso'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tipo</label>
              <select
                value={txType}
                onChange={(e) => {
                  const next = e.target.value as FinanceTransaction['type'];
                  setTxType(next);
                  setTxCat(FINANCE_CATEGORIES[next][0]);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="variable_expense">Gasto variable</option>
                <option value="fixed_expense">Gasto fijo</option>
                <option value="extraordinary_expense">Gasto extraordinario</option>
                <option value="income">Ingreso</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Importe</label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha</label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Hora</label>
              <input
                type="time"
                required
                value={txTime}
                onChange={(e) => setTxTime(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Descripción</label>
              <input
                type="text"
                required
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="Ej. Compra semanal o Pago factura luz"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={txCat}
                onChange={(e) => setTxCat(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {availableCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Subcategoría (opcional)</label>
              <input
                type="text"
                value={txSubcat}
                onChange={(e) => setTxSubcat(e.target.value)}
                placeholder="Ej. Lácteos / Nafta"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Integrante responsable</label>
              <select
                value={txMemberUid}
                onChange={(e) => setTxMemberUid(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>{m.displayName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Medio de pago</label>
              <select
                value={txPayment}
                onChange={(e) => setTxPayment(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Débito">Tarjeta de débito</option>
                <option value="Crédito">Tarjeta de crédito</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Billetera virtual">Billetera virtual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Cuenta utilizada</label>
              <input
                type="text"
                required
                value={txAccount}
                onChange={(e) => setTxAccount(e.target.value)}
                placeholder="Ej. Banco Nación / MercadoPago"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Cuotas (opcional)</label>
              <input
                type="text"
                value={txInstallment}
                onChange={(e) => setTxInstallment(e.target.value)}
                placeholder="Ej. 3/6"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Comprobante o factura (imagen, PDF, Word/Excel opcional)</label>
              <AttachmentField
                attachmentId={txAttachmentId}
                onChange={setTxAttachmentId}
                label="Adjuntar comprobante / factura / PDF"
                compact
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={txRecurring}
                onChange={(e) => setTxRecurring(e.target.checked)}
                className="rounded"
              />
              Movimiento recurrente mensual
            </label>
          </div>

          <input
            type="text"
            value={txNotes}
            onChange={(e) => setTxNotes(e.target.value)}
            placeholder="Observaciones adicionales"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
            <button
              type="button"
              onClick={resetTxForm}
              className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editingTxId ? 'Guardar cambios' : 'Guardar movimiento'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: MOVEMENTS */}
      {tab === 'movements' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
            <input
              type="month"
              value={selectedMonth === 'all' ? '' : selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || 'all')}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
            <button
              type="button"
              onClick={() => setSelectedMonth(selectedMonth === 'all' ? todayISO().slice(0, 7) : 'all')}
              className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              {selectedMonth === 'all' ? 'Mes actual' : 'Ver todo'}
            </button>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as typeof filterType)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los tipos</option>
              <option value="income">Ingresos</option>
              <option value="fixed_expense">Gastos fijos</option>
              <option value="variable_expense">Gastos variables</option>
              <option value="extraordinary_expense">Extraordinarios</option>
            </select>
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los integrantes</option>
              {Array.from(new Set(transactions.map((t) => t.memberName).filter(Boolean))).map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              className="col-span-2 sm:col-span-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los medios</option>
              <option value="Efectivo">Efectivo</option>
              <option value="Débito">Débito</option>
              <option value="Crédito">Crédito</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Billetera virtual">Billetera virtual</option>
            </select>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descripción, categoría, cuenta..."
              className="col-span-2 sm:flex-1 min-w-0 sm:min-w-[180px] min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
          </div>

          {editable && selectedMonth !== 'all' && pendingRecurringTemplates.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-3.5 py-2.5 text-xs">
              <span className="text-teal-900 dark:text-teal-200">
                Tenés <strong>{pendingRecurringTemplates.length}</strong> movimiento(s) recurrente(s) de meses anteriores sin cargar en {selectedMonth}.
              </span>
              <button
                type="button"
                disabled={applyingRecurring}
                onClick={handleApplyRecurring}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg accent-bg accent-bg-hover text-white font-semibold shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${applyingRecurring ? 'animate-spin' : ''}`} />
                {applyingRecurring ? 'Aplicando...' : 'Aplicar recurrentes al mes'}
              </button>
            </div>
          )}

          {filteredTx.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No hay movimientos financieros registrados para este filtro.
            </p>
          ) : (
            <>
              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTx.map((t) => (
                  <div key={t.id} className="py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {t.description}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t.category}{t.subcategory ? ` / ${t.subcategory}` : ''} · {t.memberName}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                          t.type === 'income' ? 'text-emerald-600' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {t.type === 'income' ? '+' : '-'}{formatMoney(t.amount, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono tabular-nums">
                        {t.date} · {t.time} · {t.accountName} ({t.paymentMethod})
                        {t.installmentInfo ? ` · Cuotas ${t.installmentInfo}` : ''}
                      </span>

                      <div className="flex items-center gap-1.5 ml-auto">
                        {t.receiptAttachmentId && (
                          <AttachmentPreviewButton
                            attachmentId={t.receiptAttachmentId}
                            label="Ver"
                            title={`Comprobante: ${t.description}`}
                            compact
                          />
                        )}
                        {editable && (
                          <>
                            <button
                              type="button"
                              onClick={() => duplicateTx(t)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Duplicar movimiento"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditTx(t)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingTxId === t.id) resetTxForm();
                                deleteFamilyDoc('finances', t.id);
                              }}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              title="Eliminar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-3 font-medium">Fecha</th>
                      <th className="py-2.5 pr-3 font-medium">Descripción</th>
                      <th className="py-2.5 pr-3 font-medium">Categoría</th>
                      <th className="py-2.5 pr-3 font-medium">Integrante</th>
                      <th className="py-2.5 pr-3 font-medium">Cuenta / Medio</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Importe</th>
                      <th className="py-2.5 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTx.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap text-slate-500">
                          {t.date} · {t.time}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{t.description}</p>
                          {t.installmentInfo && (
                            <span className="text-[11px] text-slate-500">Cuotas: {t.installmentInfo}</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                          {t.category}{t.subcategory ? ` / ${t.subcategory}` : ''}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">{t.memberName}</td>
                        <td className="py-3 pr-3 text-slate-500">{t.accountName} · {t.paymentMethod}</td>
                        <td
                          className={`py-3 pr-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            t.type === 'income' ? 'text-emerald-600' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {t.type === 'income' ? '+' : '-'}{formatMoney(t.amount, currency)}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {t.receiptAttachmentId && (
                              <AttachmentPreviewButton
                                attachmentId={t.receiptAttachmentId}
                                label="Ver"
                                title={`Comprobante: ${t.description}`}
                                compact
                              />
                            )}
                            {editable && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => duplicateTx(t)}
                                  className="p-2 rounded-lg text-slate-400 hover:text-indigo-600"
                                  title="Duplicar movimiento"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditTx(t)}
                                  className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
                                  title="Editar"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingTxId === t.id) resetTxForm();
                                    deleteFamilyDoc('finances', t.id);
                                  }}
                                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ACCOUNTS & DEBTS */}
      {tab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {editable && (
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingAccId ? 'Editar cuenta o deuda' : 'Agregar cuenta o deuda'}
              </h3>
              <select
                value={accKind === 'debt' ? 'debt' : 'account'}
                onChange={(e) => setAccKind(e.target.value as 'account' | 'debt')}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="account">Cuenta / Billetera / Efectivo</option>
                <option value="debt">Deuda / Préstamo / Compra financiada</option>
              </select>
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="Nombre (ej. Banco Galicia o Préstamo auto)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                value={accSubtype}
                onChange={(e) => setAccSubtype(e.target.value)}
                placeholder="Tipo (Cuenta bancaria, Efectivo, MercadoPago, Cuotas)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={accCurrent}
                  onChange={(e) => setAccCurrent(e.target.value)}
                  placeholder={accKind === 'debt' ? 'Pagado / Saldo' : 'Saldo actual'}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
                <input
                  type="number"
                  value={accTarget}
                  onChange={(e) => setAccTarget(e.target.value)}
                  placeholder={accKind === 'debt' ? 'Monto total' : 'Límite / Meta'}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
              {accKind === 'debt' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={accInstallPaid}
                    onChange={(e) => setAccInstallPaid(e.target.value)}
                    placeholder="Cuotas pagadas"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                  <input
                    type="number"
                    value={accInstallTotal}
                    onChange={(e) => setAccInstallTotal(e.target.value)}
                    placeholder="Total cuotas"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              )}
              <div className="flex gap-2">
                {editingAccId && (
                  <button
                    type="button"
                    onClick={resetAccForm}
                    className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveAccountItem(accKind === 'debt' ? 'debt' : 'account')}
                  className="flex-1 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
                >
                  {editingAccId ? 'Guardar cambios' : 'Guardar'}
                </button>
              </div>
            </div>
          )}

          <div className={`${editable ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Cuentas, Efectivo, Billeteras y Caja Familiar
                </h3>
                <span className="text-xs font-mono font-bold text-emerald-600 tabular-nums">
                  Total disponible:{' '}
                  {formatMoney(
                    financeAccounts.filter((a) => a.kind === 'account').reduce((s, a) => s + a.currentAmount, 0),
                    currency
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {financeAccounts
                  .filter((a) => a.kind === 'account')
                  .map((a) => (
                    <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{a.name}</p>
                        <p className="text-xs text-slate-500">{a.subtype || 'Cuenta'} · {a.ownerName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(a.currentAmount, currency)}
                        </p>
                        {editable && (
                          <div className="inline-flex items-center gap-1 mt-0.5">
                            <button
                              type="button"
                              onClick={() => startEditAcc(a)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                              title="Editar cuenta"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingAccId === a.id) resetAccForm();
                                deleteFamilyDoc('accounts', a.id);
                              }}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                              title="Eliminar cuenta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                {financeAccounts.filter((a) => a.kind === 'account').length === 0 && (
                  <p className="text-xs text-slate-500 col-span-2">Sin cuentas registradas.</p>
                )}
              </div>

              {editable && financeAccounts.filter((a) => a.kind === 'account').length >= 2 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <ArrowRightLeft className="w-3.5 h-3.5 accent-text" />
                    Transferir saldo entre cuentas
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={transferFromId}
                      onChange={(e) => setTransferFromId(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="">Desde cuenta...</option>
                      {financeAccounts
                        .filter((a) => a.kind === 'account')
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.name} ({formatMoney(a.currentAmount, currency)})</option>
                        ))}
                    </select>
                    <select
                      value={transferToId}
                      onChange={(e) => setTransferToId(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="">Hacia cuenta...</option>
                      {financeAccounts
                        .filter((a) => a.kind === 'account' && a.id !== transferFromId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.name} ({formatMoney(a.currentAmount, currency)})</option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      placeholder="Monto"
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={!transferFromId || !transferToId || transferFromId === transferToId || !(Number(transferAmount) > 0)}
                      onClick={async () => {
                        const amt = Number(transferAmount);
                        const from = financeAccounts.find((a) => a.id === transferFromId);
                        const to = financeAccounts.find((a) => a.id === transferToId);
                        if (!from || !to || !(amt > 0)) return;
                        await updateFamilyDoc('accounts', from.id, { currentAmount: Math.round((from.currentAmount - amt) * 100) / 100 });
                        await updateFamilyDoc('accounts', to.id, { currentAmount: Math.round((to.currentAmount + amt) * 100) / 100 });
                        setTransferAmount('');
                        setTransferFeedback(`Transferidos ${formatMoney(amt, currency)} de ${from.name} a ${to.name}.`);
                      }}
                      className="min-h-[38px] rounded-xl accent-bg text-white text-xs font-medium disabled:opacity-50"
                    >
                      Transferir
                    </button>
                  </div>
                  {transferFeedback && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{transferFeedback}</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Deudas, Préstamos y Compras Financiadas
              </h3>
              <div className="space-y-3">
                {financeAccounts
                  .filter((a) => a.kind === 'debt')
                  .map((d) => {
                    const pct = d.targetAmount > 0 ? Math.min(100, Math.round((d.currentAmount / d.targetAmount) * 100)) : 0;
                    const defaultInst =
                      d.installmentsTotal && d.installmentsTotal > 0 && d.targetAmount > 0
                        ? Math.round(d.targetAmount / d.installmentsTotal)
                        : 0;
                    return (
                      <div key={d.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{d.name}</p>
                            <p className="text-xs text-slate-500">
                              Cuotas: {d.installmentsPaid ?? 0}/{d.installmentsTotal ?? 1} · {d.subtype || 'Financiación'}
                            </p>
                          </div>
                          <div className="text-right ml-auto">
                            <p className="text-xs font-mono tabular-nums text-slate-900 dark:text-white">
                              {formatMoney(d.currentAmount, currency)} / {formatMoney(d.targetAmount, currency)}
                            </p>
                            <div className="inline-flex items-center gap-1 mt-0.5">
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingDebtId(d.id);
                                    setPayingDebtAmount(defaultInst > 0 ? String(defaultInst) : '');
                                    setPayingDebtRecordTx(true);
                                  }}
                                  className="px-2 py-1 min-h-[32px] text-[11px] font-medium accent-text hover:underline"
                                >
                                  +1 cuota
                                </button>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => startEditAcc(d)}
                                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                                  title="Editar deuda"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingAccId === d.id) resetAccForm();
                                    deleteFamilyDoc('accounts', d.id);
                                  }}
                                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                                  title="Eliminar deuda"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        {editable && payingDebtId === d.id && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={payingDebtAmount}
                                onChange={(e) => setPayingDebtAmount(e.target.value)}
                                placeholder="Monto de la cuota"
                                className="flex-1 min-w-[120px] min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const amt = Math.max(0, Number(payingDebtAmount) || 0);
                                  const nextPaid = (d.installmentsPaid ?? 0) + 1;
                                  await updateFamilyDoc('accounts', d.id, {
                                    installmentsPaid: nextPaid,
                                    currentAmount: Math.round((d.currentAmount + amt) * 100) / 100,
                                  });
                                  if (payingDebtRecordTx && amt > 0) {
                                    await createFamilyDoc('finances', {
                                      type: 'fixed_expense',
                                      amount: amt,
                                      date: todayISO(),
                                      time: nowTimeHHMM(),
                                      description: `Cuota ${nextPaid}/${d.installmentsTotal ?? 1}: ${d.name}`,
                                      category: 'Cuotas',
                                      memberUid: currentMember?.uid || 'family',
                                      memberName: currentMember?.displayName || 'Integrante',
                                      paymentMethod: 'Débito',
                                      accountName: 'Banco principal',
                                      isRecurring: false,
                                    }, 'tx');
                                  }
                                  setPayingDebtId(null);
                                }}
                                className="px-3 min-h-[36px] rounded-lg accent-bg text-white font-medium"
                              >
                                Confirmar cuota
                              </button>
                              <button
                                type="button"
                                onClick={() => setPayingDebtId(null)}
                                className="px-2.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700"
                              >
                                Cancelar
                              </button>
                            </div>
                            <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                              <input
                                type="checkbox"
                                checked={payingDebtRecordTx}
                                onChange={(e) => setPayingDebtRecordTx(e.target.checked)}
                              />
                              Registrar también como gasto en Movimientos
                            </label>
                          </div>
                        )}
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full accent-bg" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                {financeAccounts.filter((a) => a.kind === 'debt').length === 0 && (
                  <p className="text-xs text-slate-500">No hay deudas o préstamos activos.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BUDGETS & SUBSCRIPTIONS */}
      {tab === 'budgets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {editable && (
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingAccId ? 'Editar presupuesto o suscripción' : 'Nuevo presupuesto o suscripción'}
              </h3>
              <select
                value={accKind === 'subscription' ? 'subscription' : 'budget'}
                onChange={(e) => setAccKind(e.target.value as 'budget' | 'subscription')}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="budget">Presupuesto mensual por categoría</option>
                <option value="subscription">Suscripción mensual</option>
              </select>
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder={accKind === 'subscription' ? 'Ej. Streaming / Gimnasio' : 'Nombre categoría (ej. Supermercado)'}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="number"
                value={accTarget}
                onChange={(e) => setAccTarget(e.target.value)}
                placeholder={accKind === 'subscription' ? 'Costo mensual' : 'Tope mensual'}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              {accKind === 'subscription' && (
                <input
                  type="date"
                  value={accDueDate}
                  onChange={(e) => setAccDueDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              )}
              <div className="flex gap-2">
                {editingAccId && (
                  <button
                    type="button"
                    onClick={resetAccForm}
                    className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveAccountItem(accKind === 'subscription' ? 'subscription' : 'budget')}
                  className="flex-1 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
                >
                  {editingAccId ? 'Guardar cambios' : 'Guardar'}
                </button>
              </div>
            </div>
          )}

          <div className={`${editable ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Presupuestos mensuales vs gasto real</h3>
              {financeAccounts
                .filter((a) => a.kind === 'budget')
                .map((b) => {
                  const spent = filteredTx
                    .filter((t) => t.type !== 'income' && t.category.toLowerCase() === b.name.toLowerCase())
                    .reduce((s, t) => s + t.amount, 0);
                  const pct = b.targetAmount > 0 ? Math.min(100, Math.round((spent / b.targetAmount) * 100)) : 0;
                  const over = spent > b.targetAmount && b.targetAmount > 0;
                  return (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-900 dark:text-white">{b.name}</span>
                        <div className="flex items-center gap-1 ml-auto">
                          <span className={`font-mono tabular-nums mr-1 ${over ? 'text-rose-600 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
                            {formatMoney(spent, currency)} / {formatMoney(b.targetAmount, currency)} ({pct}%)
                          </span>
                          {editable && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditAcc(b)}
                                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                                title="Editar presupuesto"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingAccId === b.id) resetAccForm();
                                  deleteFamilyDoc('accounts', b.id);
                                }}
                                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                                title="Eliminar presupuesto"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full ${over ? 'bg-rose-600' : 'accent-bg'}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              {financeAccounts.filter((a) => a.kind === 'budget').length === 0 && (
                <p className="text-xs text-slate-500">Sin presupuestos configurados.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Control de suscripciones</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {financeAccounts
                  .filter((a) => a.kind === 'subscription')
                  .map((sub) => (
                    <div key={sub.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white">{sub.name}</p>
                        <p className="text-slate-500">{sub.dueDate ? `Renovación: ${sub.dueDate}` : 'Mensual'}</p>
                      </div>
                      <div className="flex items-center gap-1 ml-auto">
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mr-1">
                          {formatMoney(sub.targetAmount, currency)}
                        </span>
                        {editable && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditAcc(sub)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                              title="Editar suscripción"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingAccId === sub.id) resetAccForm();
                                deleteFamilyDoc('accounts', sub.id);
                              }}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                              title="Eliminar suscripción"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                {financeAccounts.filter((a) => a.kind === 'subscription').length === 0 && (
                  <p className="text-xs text-slate-500 py-2">Sin suscripciones registradas.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SAVINGS & GOALS */}
      {tab === 'goals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {editable && (
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingAccId ? 'Editar objetivo de ahorro' : 'Nuevo objetivo de ahorro'}
              </h3>
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="Ej. Vacaciones / Fondo emergencia / Auto"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="number"
                value={accCurrent}
                onChange={(e) => setAccCurrent(e.target.value)}
                placeholder="Ahorro inicial / acumulado"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              <input
                type="number"
                value={accTarget}
                onChange={(e) => setAccTarget(e.target.value)}
                placeholder="Meta total"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
              <div className="flex gap-2">
                {editingAccId && (
                  <button
                    type="button"
                    onClick={resetAccForm}
                    className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveAccountItem('goal')}
                  className="flex-1 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
                >
                  {editingAccId ? 'Guardar cambios' : 'Crear objetivo'}
                </button>
              </div>
            </div>
          )}

          <div className={`${editable ? 'lg:col-span-8' : 'lg:col-span-12'} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
            {financeAccounts
              .filter((a) => a.kind === 'goal')
              .map((g) => {
                const missing = Math.max(0, g.targetAmount - g.currentAmount);
                const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                return (
                  <div key={g.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</h4>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Faltan {formatMoney(missing, currency)}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold accent-text tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full accent-bg" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>Ahorrado: {formatMoney(g.currentAmount, currency)}</span>
                      <span>Meta: {formatMoney(g.targetAmount, currency)}</span>
                    </div>
                    {editable && goalContribId === g.id && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          min="1"
                          value={goalContribAmount}
                          onChange={(e) => setGoalContribAmount(e.target.value)}
                          placeholder="Monto a aportar"
                          className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const add = Number(goalContribAmount);
                            if (Number.isFinite(add) && add > 0) {
                              await updateFamilyDoc('accounts', g.id, { currentAmount: g.currentAmount + add });
                            }
                            setGoalContribId(null);
                          }}
                          className="px-3 py-2 rounded-xl accent-bg text-white text-xs font-medium"
                        >
                          Sumar
                        </button>
                        <button
                          type="button"
                          onClick={() => setGoalContribId(null)}
                          className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                    {editable && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setGoalContribId(g.id);
                            setGoalContribAmount('10000');
                          }}
                          className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          + Aportar
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditAcc(g)}
                          className="p-2 rounded-xl text-slate-400 hover:text-teal-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                          title="Editar objetivo"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingAccId === g.id) resetAccForm();
                            deleteFamilyDoc('accounts', g.id);
                          }}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Eliminar objetivo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            {financeAccounts.filter((a) => a.kind === 'goal').length === 0 && (
              <p className="text-xs text-slate-500 col-span-2">Aún no creaste objetivos de ahorro.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: STATS & MEMBER CONTRIBUTIONS */}
      {tab === 'stats' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 accent-text" />
                Tasa de ahorro del período
              </p>
              <p className={`mt-1 text-xl font-bold tabular-nums ${savingsInsights.rate >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {savingsInsights.rate}%
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {summary.inc > 0 ? 'Porcentaje de ingresos no gastados' : 'Cargá ingresos para calcularla'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">
                {savingsInsights.isCurrentMonth ? 'Proyección cierre de mes' : 'Gasto total del período'}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatMoney(savingsInsights.projectedExp, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {savingsInsights.isCurrentMonth ? 'Estimado al ritmo actual de gasto diario' : 'Consolidado del filtro elegido'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Cuota equitativa por integrante</p>
              <p className="mt-1 text-xl font-bold accent-text tabular-nums">
                {formatMoney(fairSplitStats.sharePerMember, currency)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Dividiendo egresos en partes iguales
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Comparación mensual: Ingresos vs Egresos
            </h3>
            {monthlyComparison.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">Registra movimientos para visualizar la evolución.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="Ingresos" fill="#0d9488" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Egresos" fill="#e11d48" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Distribución por categoría
            </h3>
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">Sin gastos en este período.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryBreakdown} dataKey="value" nameKey="name" outerRadius={85} label>
                      {categoryBreakdown.map((_entry, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Aportes y gastos compartidos por integrante
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {memberContributions.map((mc) => (
                <div key={mc.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{mc.name}</p>
                  <p className="text-xs text-emerald-600 mt-1 tabular-nums">Ingresos: {formatMoney(mc.ingresos, currency)}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">Egresos: {formatMoney(mc.egresos, currency)}</p>
                </div>
              ))}
              {memberContributions.length === 0 && (
                <p className="text-xs text-slate-500">Sin datos en el período seleccionado.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="w-4 h-4 accent-text" />
              Compensación equitativa de gastos
            </h3>
            {fairSplitStats.balances.length < 2 ? (
              <p className="text-xs text-slate-500 py-2">
                Necesitás al menos 2 integrantes activos para calcular quién pagó de más o de menos.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  {fairSplitStats.balances.map((b) => (
                    <div key={b.name} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{b.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        Pagó {formatMoney(b.paid, currency)} ·{' '}
                        <span className={b.net >= 0 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                          {b.net >= 0 ? `+${formatMoney(b.net, currency)}` : formatMoney(b.net, currency)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                {fairSplitStats.transfers.length === 0 ? (
                  <p className="text-xs text-emerald-600 font-medium">Los gastos están saldados entre todos.</p>
                ) : (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Sugerencia para empatar el período
                    </p>
                    {fairSplitStats.transfers.map((tr, i) => (
                      <p key={i} className="text-xs text-slate-700 dark:text-slate-300">
                        <strong>{tr.from}</strong> transfiere{' '}
                        <strong className="accent-text font-mono">{formatMoney(tr.amount, currency)}</strong> a{' '}
                        <strong>{tr.to}</strong>
                      </p>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CUSTOM CATEGORIES */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {editable && (
            <form
              onSubmit={handleCreateCustomCategory}
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingCatId ? 'Editar categoría personalizada' : 'Crear categoría personalizada'}
              </h3>
              <select
                value={catParentType}
                disabled={Boolean(editingCatId)}
                onChange={(e) => setCatParentType(e.target.value as FinanceTransaction['type'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-60"
              >
                <option value="variable_expense">Gasto variable</option>
                <option value="fixed_expense">Gasto fijo</option>
                <option value="extraordinary_expense">Gasto extraordinario</option>
                <option value="income">Ingreso</option>
              </select>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Nombre de categoría"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="text"
                value={catSubs}
                onChange={(e) => setCatSubs(e.target.value)}
                placeholder="Subcategorías separadas por coma"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div className="flex gap-2">
                {editingCatId && (
                  <button
                    type="button"
                    onClick={resetCatForm}
                    className="px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
                >
                  {editingCatId ? 'Guardar cambios' : 'Agregar categoría'}
                </button>
              </div>
            </form>
          )}
          <div className={`${editable ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5`}>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Categorías personalizadas de la familia</h3>
            <div className="space-y-2">
              {customCategories
                .filter((c) => c.scope === 'finance')
                .map((c) => (
                  <div key={c.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 py-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-slate-500">
                        {c.parentType} {c.subcategories.length > 0 ? `· ${c.subcategories.join(', ')}` : ''}
                      </p>
                    </div>
                    {editable && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(c.id);
                            setCatParentType(c.parentType as FinanceTransaction['type']);
                            setCatName(c.name);
                            setCatSubs(c.subcategories.join(', '));
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar categoría"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingCatId === c.id) resetCatForm();
                            deleteFamilyDoc('categories', c.id);
                          }}
                          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar categoría"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              {customCategories.filter((c) => c.scope === 'finance').length === 0 && (
                <p className="text-xs text-slate-500">No hay categorías personalizadas aún.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: HISTORICAL EXPENSES EXPLORER */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 accent-text" />
                  Explorador y filtro de gastos históricos
                </h2>
                <p className="text-xs text-slate-500">
                  Elegí exactamente qué registros del historial familiar querés consultar, combinar por fecha y exportar.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportHistoricalRecordsToPDF({
                      familyName: activeFamily?.name || 'NexoHogar',
                      currency,
                      periodLabel: `${histFrom || 'inicio'}_${histTo || 'hoy'}`,
                      rows: filteredHistorical,
                    })
                  }
                  disabled={filteredHistorical.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  PDF histórico
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportHistoricalRecordsToExcel({
                      familyName: activeFamily?.name || 'NexoHogar',
                      periodLabel: `${histFrom || 'inicio'}_${histTo || 'hoy'}`,
                      rows: filteredHistorical,
                    })
                  }
                  disabled={filteredHistorical.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel histórico
                </button>
              </div>
            </div>

            {/* Source Selector Pills */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" />
                  Seleccioná qué registros ver:
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setHistSources(
                        permittedHistorySources.filter((s) => s.id !== 'income').map((s) => s.id)
                      )
                    }
                    className="text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Solo egresos
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setHistSources(permittedHistorySources.map((s) => s.id))}
                    className="text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Todos
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setHistSources([])}
                    className="text-slate-500 hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {permittedHistorySources.map((src) => {
                  const active = histSources.includes(src.id);
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() =>
                        setHistSources((prev) =>
                          prev.includes(src.id)
                            ? prev.filter((x) => x !== src.id)
                            : [...prev, src.id]
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        active
                          ? 'accent-bg border-transparent text-white shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {src.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date, Member, Search & Sort Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Desde fecha</label>
                <input
                  type="date"
                  value={histFrom}
                  onChange={(e) => setHistFrom(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Hasta fecha</label>
                <input
                  type="date"
                  value={histTo}
                  onChange={(e) => setHistTo(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Integrante / Origen</label>
                <select
                  value={histMember}
                  onChange={(e) => setHistMember(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="all">Todos</option>
                  {members.map((m) => (
                    <option key={m.uid} value={m.displayName}>
                      {m.displayName}
                    </option>
                  ))}
                  <option value="Hogar">Hogar</option>
                  <option value="Vehículos">Vehículos</option>
                  <option value="Compras">Compras</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Orden</label>
                <select
                  value={histSort}
                  onChange={(e) => setHistSort(e.target.value as typeof histSort)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                >
                  <option value="date_desc">Más recientes primero</option>
                  <option value="date_asc">Más antiguos primero</option>
                  <option value="amount_desc">Mayor importe primero</option>
                  <option value="amount_asc">Menor importe primero</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Buscar detalle o rubro</label>
                <input
                  type="text"
                  value={histQuery}
                  onChange={(e) => setHistQuery(e.target.value)}
                  placeholder="Ej. Edesur, taller, súper..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500">Rango rápido:</span>
              {[
                {
                  label: 'Este mes',
                  fn: () => {
                    const ym = todayISO().slice(0, 7);
                    setHistFrom(`${ym}-01`);
                    setHistTo(todayISO());
                  },
                },
                {
                  label: 'Últimos 90 días',
                  fn: () => {
                    const d = new Date();
                    d.setDate(d.getDate() - 90);
                    const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setHistFrom(from);
                    setHistTo(todayISO());
                  },
                },
                {
                  label: 'Este año',
                  fn: () => {
                    const y = todayISO().slice(0, 4);
                    setHistFrom(`${y}-01-01`);
                    setHistTo(todayISO());
                  },
                },
                {
                  label: 'Todo el historial',
                  fn: () => {
                    setHistFrom('');
                    setHistTo('');
                  },
                },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.fn}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filtered Historical KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Registros filtrados</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {historicalStats.count}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Total egresos seleccionados</p>
              <p className="mt-1 text-lg font-bold text-rose-600 tabular-nums">
                {formatMoney(historicalStats.totalOut, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">Promedio por gasto</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {formatMoney(historicalStats.avgOut, currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500">
                {historicalStats.totalIn > 0 ? 'Ingresos seleccionados' : 'Gasto máximo'}
              </p>
              <p className={`mt-1 text-lg font-bold tabular-nums ${historicalStats.totalIn > 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                {formatMoney(historicalStats.totalIn > 0 ? historicalStats.totalIn : historicalStats.maxOut, currency)}
              </p>
            </div>
          </div>

          {/* Source Subtotal Breakdown */}
          {historicalStats.bySource.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
                Subtotales por tipo de registro seleccionado
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                {historicalStats.bySource.map((s) => (
                  <div
                    key={s.label}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      {s.label} ({s.count})
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatMoney(s.total, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Results List */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            {filteredHistorical.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No hay registros que coincidan con los filtros seleccionados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredHistorical.map((row) => (
                  <div key={row.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${row.badgeColor}`}>
                          {row.sourceLabel}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {row.description}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {row.date} · {row.category} · {row.memberName}
                        {row.subtext ? ` · ${row.subtext}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        row.isIncome ? 'text-emerald-600' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {row.isIncome ? '+' : ''}
                      {formatMoney(row.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
