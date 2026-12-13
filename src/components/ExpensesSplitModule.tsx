import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  Receipt,
  Scale,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { formatMoney, nowTimeHHMM, todayISO, type SharedExpense } from '../types';

interface SettlementTransfer {
  from: string;
  to: string;
  amount: number;
}

function computeNetBalances(expenses: SharedExpense[]): Map<string, number> {
  const balances = new Map<string, number>();
  const add = (name: string, delta: number) => {
    const clean = name.trim();
    if (!clean) return;
    balances.set(clean, (balances.get(clean) || 0) + delta);
  };

  for (const exp of expenses) {
    if (exp.splitType === 'settlement') {
      // Payer gives money to recipient(s) listed in splits, reducing payer's debt and recipient's credit
      add(exp.paidByName, exp.amount);
      for (const [person, share] of Object.entries(exp.splits || {})) {
        add(person, -(Number(share) || 0));
      }
      continue;
    }
    if (exp.settled) continue;
    add(exp.paidByName, exp.amount);
    for (const [person, share] of Object.entries(exp.splits || {})) {
      add(person, -(Number(share) || 0));
    }
  }
  return balances;
}

function simplifySettlements(balances: Map<string, number>): SettlementTransfer[] {
  const debtors: { name: string; amount: number }[] = [];
  const creditors: { name: string; amount: number }[] = [];

  balances.forEach((raw, name) => {
    const val = Math.round(raw * 100) / 100;
    if (val < -0.5) debtors.push({ name, amount: -val });
    else if (val > 0.5) creditors.push({ name, amount: val });
  });

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0.5) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: Math.round(pay * 100) / 100,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount <= 0.5) i++;
    if (creditors[j].amount <= 0.5) j++;
  }
  return transfers;
}

export const ExpensesSplitModule: React.FC = () => {
  const { authUser, activeFamily, members, currentMember, canWrite } = useApp();
  const { sharedExpenses, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('expenses_split');
  const currency = activeFamily?.currency ?? 'ARS';
  const uid = authUser?.uid || '';

  const [tab, setTab] = useState<'balances' | 'movements' | 'groups'>('balances');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Form state
  const [groupName, setGroupName] = useState('Casa mensual');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [paidByName, setPaidByName] = useState(currentMember?.displayName || 'Integrante');
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(() =>
    members.filter((m) => m.status === 'active').map((m) => m.displayName)
  );
  const [customParticipantInput, setCustomParticipantInput] = useState('');
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [alsoSaveFinance, setAlsoSaveFinance] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeMemberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  const knownPeople = useMemo(() => {
    const set = new Set<string>(activeMemberNames);
    sharedExpenses.forEach((e) => {
      if (e.paidByName) set.add(e.paidByName);
      e.participants.forEach((p) => set.add(p));
    });
    return Array.from(set).filter(Boolean);
  }, [activeMemberNames, sharedExpenses]);

  const groupNames = useMemo(() => {
    const set = new Set<string>();
    sharedExpenses.forEach((e) => {
      if (e.groupName) set.add(e.groupName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sharedExpenses]);

  const scopedExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...sharedExpenses]
      .filter((e) => (selectedGroup === 'all' ? true : e.groupName === selectedGroup))
      .filter((e) =>
        !q || `${e.title} ${e.groupName} ${e.paidByName} ${e.participants.join(' ')} ${e.notes || ''}`.toLowerCase().includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sharedExpenses, selectedGroup, search]);

  const netBalances = useMemo(() => computeNetBalances(scopedExpenses), [scopedExpenses]);
  const transfers = useMemo(() => simplifySettlements(netBalances), [netBalances]);

  const totals = useMemo(() => {
    const realExpenses = scopedExpenses.filter((e) => e.splitType !== 'settlement');
    const totalShared = realExpenses.reduce((s, e) => s + e.amount, 0);
    const pendingDebt = transfers.reduce((s, t) => s + t.amount, 0);
    const settledTotal = scopedExpenses
      .filter((e) => e.splitType === 'settlement')
      .reduce((s, e) => s + e.amount, 0);
    return {
      totalShared,
      pendingDebt,
      settledTotal,
      count: realExpenses.length,
    };
  }, [scopedExpenses, transfers]);

  const groupSummaries = useMemo(() => {
    const map = new Map<string, SharedExpense[]>();
    sharedExpenses.forEach((e) => {
      const list = map.get(e.groupName) || [];
      list.push(e);
      map.set(e.groupName, list);
    });
    return Array.from(map.entries()).map(([name, items]) => {
      const total = items.filter((i) => i.splitType !== 'settlement').reduce((s, i) => s + i.amount, 0);
      const bal = computeNetBalances(items);
      const pendingTransfers = simplifySettlements(bal);
      const pendingAmount = pendingTransfers.reduce((s, t) => s + t.amount, 0);
      return {
        name,
        count: items.length,
        total,
        pendingTransfers,
        pendingAmount,
      };
    });
  }, [sharedExpenses]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmount('');
    setDate(todayISO());
    setPaidByName(currentMember?.displayName || activeMemberNames[0] || 'Integrante');
    setSplitType('equal');
    setSelectedParticipants(activeMemberNames.length > 0 ? [...activeMemberNames] : ['Integrante']);
    setCustomAmounts({});
    setNotes('');
    setAlsoSaveFinance(false);
    setFormError(null);
    setShowForm(false);
  };

  const startEdit = (exp: SharedExpense) => {
    setEditingId(exp.id);
    setGroupName(exp.groupName);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setDate(exp.date);
    setPaidByName(exp.paidByName);
    setSplitType(exp.splitType === 'custom' ? 'custom' : 'equal');
    setSelectedParticipants([...exp.participants]);
    const customMap: Record<string, string> = {};
    Object.entries(exp.splits || {}).forEach(([k, v]) => {
      customMap[k] = String(v);
    });
    setCustomAmounts(customMap);
    setNotes(exp.notes || '');
    setAlsoSaveFinance(false);
    setFormError(null);
    setShowForm(true);
  };

  const toggleParticipant = (name: string) => {
    setSelectedParticipants((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const addCustomParticipant = () => {
    const clean = customParticipantInput.trim().slice(0, 60);
    if (!clean) return;
    if (!selectedParticipants.includes(clean)) {
      setSelectedParticipants((prev) => [...prev, clean]);
    }
    setCustomParticipantInput('');
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const totalNum = Number(amount);
    if (!title.trim() || !groupName.trim() || !Number.isFinite(totalNum) || totalNum <= 0) {
      setFormError('Completa título, grupo y un monto válido mayor a 0.');
      return;
    }
    const cleanParts = selectedParticipants.map((p) => p.trim()).filter(Boolean);
    if (cleanParts.length === 0) {
      setFormError('Selecciona al menos un participante para dividir el gasto.');
      return;
    }

    const splits: Record<string, number> = {};
    if (splitType === 'equal') {
      const perPerson = Math.round((totalNum / cleanParts.length) * 100) / 100;
      let assigned = 0;
      cleanParts.forEach((p, idx) => {
        if (idx === cleanParts.length - 1) {
          splits[p] = Math.round((totalNum - assigned) * 100) / 100;
        } else {
          splits[p] = perPerson;
          assigned += perPerson;
        }
      });
    } else {
      let sum = 0;
      for (const p of cleanParts) {
        const val = Number(customAmounts[p] || 0);
        if (!Number.isFinite(val) || val < 0) {
          setFormError(`Monto inválido para ${p}.`);
          return;
        }
        splits[p] = Math.round(val * 100) / 100;
        sum += splits[p];
      }
      if (Math.abs(sum - totalNum) > 1) {
        setFormError(`La suma de las partes (${formatMoney(sum, currency)}) debe coincidir con el total (${formatMoney(totalNum, currency)}).`);
        return;
      }
    }

    setSaving(true);
    try {
      let financeTxId: string | undefined;
      if (!editingId && alsoSaveFinance && canWrite('finances')) {
        financeTxId = await createFamilyDoc(
          'finances',
          {
            type: 'variable_expense',
            amount: totalNum,
            date,
            time: nowTimeHHMM(),
            description: `${title.trim()} (${groupName.trim()})`.slice(0, 180),
            category: 'Compras personales',
            memberUid: uid,
            memberName: paidByName.slice(0, 80),
            paymentMethod: 'Compartido',
            accountName: 'Caja familiar',
            isRecurring: false,
            notes: `Gasto compartido registrado desde Gastos Compartidos`,
          },
          'tx'
        );
      }

      if (editingId) {
        await updateFamilyDoc('sharedExpenses', editingId, {
          groupName: groupName.trim().slice(0, 100),
          title: title.trim().slice(0, 140),
          amount: totalNum,
          date,
          paidByName: paidByName.trim().slice(0, 80),
          splitType,
          participants: cleanParts.slice(0, 25),
          splits,
          notes: notes.trim() ? notes.trim().slice(0, 400) : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'sharedExpenses',
          {
            groupName: groupName.trim().slice(0, 100),
            title: title.trim().slice(0, 140),
            amount: totalNum,
            date,
            paidByName: paidByName.trim().slice(0, 80),
            splitType,
            participants: cleanParts.slice(0, 25),
            splits,
            settled: false,
            ...(financeTxId ? { financeTxId } : {}),
            ...(notes.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
          },
          'exp',
          { title: `Gasto compartido: ${title.trim()}`, module: 'Gastos Compartidos', amount: totalNum }
        );
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleSettleTransfer = async (transfer: SettlementTransfer) => {
    if (!editable) return;
    const targetGroup = selectedGroup !== 'all' ? selectedGroup : 'Liquidaciones';
    await createFamilyDoc(
      'sharedExpenses',
      {
        groupName: targetGroup.slice(0, 100),
        title: `Liquidación: ${transfer.from} → ${transfer.to}`.slice(0, 140),
        amount: transfer.amount,
        date: todayISO(),
        paidByName: transfer.from.slice(0, 80),
        splitType: 'settlement',
        participants: [transfer.from, transfer.to],
        splits: { [transfer.to]: transfer.amount },
        settled: true,
        notes: 'Pago de saldo calculado automáticamente',
      },
      'exp',
      { title: `Saldo liquidado: ${transfer.from} a ${transfer.to}`, module: 'Gastos Compartidos', amount: transfer.amount }
    );
  };

  const copySummary = () => {
    const scopeLabel = selectedGroup === 'all' ? 'Todos los grupos' : selectedGroup;
    const lines = [
      `Resumen de Gastos Compartidos · ${activeFamily?.name || 'Hogar'} (${scopeLabel})`,
      `Total gastado: ${formatMoney(totals.totalShared, currency)}`,
      '',
      transfers.length === 0
        ? 'Todas las cuentas están saldadas ($0 pendiente).'
        : 'Liquidaciones pendientes:',
      ...transfers.map((t) => `- ${t.from} debe transferir ${formatMoney(t.amount, currency)} a ${t.to}`),
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Gastos Compartidos y Cuentas Claras
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Divide salidas, compras grupales, viajes o gastos de casa y calcula quién le debe a quién al instante.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copySummary}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSummary ? 'Resumen copiado' : 'Copiar resumen'}
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Nuevo gasto compartido
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ui-surface-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total compartido</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatMoney(totals.totalShared, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{totals.count} gastos registrados</p>
        </div>
        <div className="ui-surface-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Por liquidar</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {formatMoney(totals.pendingDebt, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{transfers.length} transferencias</p>
        </div>
        <div className="ui-surface-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ya liquidado</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatMoney(totals.settledTotal, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Pagos compensados</p>
        </div>
        <div className="ui-surface-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Grupos activos</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {groupSummaries.length}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">{knownPeople.length} participantes</p>
        </div>
      </div>

      {/* Controls & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-xl w-full sm:w-fit">
          {[
            { id: 'balances', label: 'Saldos y Liquidar', icon: Scale },
            { id: 'movements', label: `Gastos (${scopedExpenses.length})`, icon: Receipt },
            { id: 'groups', label: `Grupos (${groupSummaries.length})`, icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as 'balances' | 'movements' | 'groups')}
                className={`flex-1 sm:flex-initial px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                  tab === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">Todos los grupos</option>
            {groupNames.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar gasto..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && editable && (
        <form onSubmit={handleSaveExpense} className="ui-surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar gasto compartido' : 'Cargar gasto para dividir'}
            </h2>
            <button type="button" onClick={resetForm} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Concepto</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Asado domingo, Supermercado..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Grupo / Evento</label>
              <input
                type="text"
                required
                maxLength={100}
                list="shared-expense-groups"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Casa mensual, Viaje..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <datalist id="shared-expense-groups">
                <option value="Casa mensual" />
                <option value="Salidas y cenas" />
                <option value="Viaje familiar" />
                <option value="Regalos" />
                {groupNames.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Monto total ({currency})</label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Pagado por</label>
              <select
                value={paidByName}
                onChange={(e) => setPaidByName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              >
                {knownPeople.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Modo de división</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSplitType('equal')}
                  className={`flex-1 min-h-[40px] rounded-xl border text-xs font-medium ${
                    splitType === 'equal'
                      ? 'accent-bg text-white border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Partes iguales
                </button>
                <button
                  type="button"
                  onClick={() => setSplitType('custom')}
                  className={`flex-1 min-h-[40px] rounded-xl border text-xs font-medium ${
                    splitType === 'custom'
                      ? 'accent-bg text-white border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Montos exactos
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-slate-500">
              Participantes ({selectedParticipants.length})
              {splitType === 'equal' && Number(amount) > 0 && selectedParticipants.length > 0 && (
                <span className="ml-2 font-semibold accent-text tabular-nums">
                  · {formatMoney(Number(amount) / selectedParticipants.length, currency)} c/u
                </span>
              )}
            </label>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...knownPeople, ...selectedParticipants])).map((person) => {
                const active = selectedParticipants.includes(person);
                return (
                  <button
                    key={person}
                    type="button"
                    onClick={() => toggleParticipant(person)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-colors ${
                      active
                        ? 'accent-bg text-white border-transparent'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {person}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 max-w-sm">
              <input
                type="text"
                maxLength={60}
                value={customParticipantInput}
                onChange={(e) => setCustomParticipantInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomParticipant();
                  }
                }}
                placeholder="Agregar invitado externo (ej. Tío Lucas)"
                className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <button
                type="button"
                onClick={addCustomParticipant}
                className="px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                + Sumar
              </button>
            </div>
          </div>

          {splitType === 'custom' && selectedParticipants.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {selectedParticipants.map((p) => (
                <div key={p} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 flex-1 truncate">{p}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={customAmounts[p] || ''}
                    onChange={(e) => setCustomAmounts((prev) => ({ ...prev, [p]: e.target.value }))}
                    placeholder="0"
                    className="w-28 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-right tabular-nums"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas opcionales (lugar, comprobante...)"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
            {!editingId && canWrite('finances') && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoSaveFinance}
                  onChange={(e) => setAlsoSaveFinance(e.target.checked)}
                  className="rounded"
                />
                Registrar también como gasto en Finanzas
              </label>
            )}
          </div>

          {formError && <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={resetForm} className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar gasto' : 'Guardar y dividir'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: BALANCES & SETTLEMENTS */}
      {tab === 'balances' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 ui-surface-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Transferencias recomendadas para saldar cuentas
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">{transfers.length} movimientos</span>
            </div>

            {transfers.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">¡Todo al día!</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No hay deudas pendientes entre participantes en este filtro.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {transfers.map((tr, idx) => (
                  <div key={`${tr.from}-${tr.to}-${idx}`} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-sm font-semibold text-rose-600 dark:text-rose-400">{tr.from}</span>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{tr.to}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(tr.amount, currency)}
                      </span>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => void handleSettleTransfer(tr)}
                          className="min-h-[36px] px-3 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Liquidar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 ui-surface-card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Balance neto por persona
            </h2>
            {netBalances.size === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Registra un gasto compartido para ver balances individuales.
              </p>
            ) : (
              <div className="space-y-2.5">
                {Array.from(netBalances.entries())
                  .sort((a, b) => b[1] - a[1])
                  .map(([person, bal]) => {
                    const rounded = Math.round(bal * 100) / 100;
                    const positive = rounded > 0.5;
                    const negative = rounded < -0.5;
                    return (
                      <div
                        key={person}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{person}</p>
                          <p className="text-[11px] text-slate-500">
                            {positive ? 'Le deben dinero' : negative ? 'Debe aportar' : 'En cero'}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            positive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : negative
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {positive ? '+' : ''}{formatMoney(rounded, currency)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MOVEMENTS */}
      {tab === 'movements' && (
        <div className="ui-surface-card overflow-hidden">
          {scopedExpenses.length === 0 ? (
            <div className="py-12 text-center space-y-2 px-4">
              <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Sin gastos compartidos registrados
              </p>
              <p className="text-xs text-slate-500">
                Crea el primero para dividir comidas, compras, regalos o gastos de viaje.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedExpenses.map((exp) => (
                <div key={exp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white text-sm">{exp.title}</span>
                      <span className="text-slate-400">·</span>
                      <span className="accent-text font-medium">{exp.groupName}</span>
                      {exp.splitType === 'settlement' && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· Liquidación</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {exp.date} · Pagó <strong className="text-slate-700 dark:text-slate-200">{exp.paidByName}</strong> · Entre {exp.participants.join(', ')}
                    </p>
                    {exp.notes && <p className="text-[11px] text-slate-400">{exp.notes}</p>}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatMoney(exp.amount, currency)}
                      </p>
                      {exp.splitType !== 'settlement' && exp.participants.length > 0 && (
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {exp.splitType === 'equal'
                            ? `${formatMoney(exp.amount / exp.participants.length, currency)} c/u`
                            : 'División personalizada'}
                        </p>
                      )}
                    </div>

                    {editable && (
                      <div className="flex items-center gap-1">
                        {exp.splitType !== 'settlement' && (
                          <button
                            type="button"
                            onClick={() => startEdit(exp)}
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {confirmDeleteId === exp.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteFamilyDoc('sharedExpenses', exp.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(exp.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: GROUPS */}
      {tab === 'groups' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupSummaries.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 ui-surface-card p-10 text-center text-xs text-slate-500">
              Aún no hay grupos creados. Agrega un gasto compartido con un nombre de grupo (ej. "Asado", "Viaje", "Casa mensual").
            </div>
          ) : (
            groupSummaries.map((g) => (
              <div key={g.name} className="ui-surface-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{g.name}</h3>
                    <p className="text-xs text-slate-500 tabular-nums">{g.count} registros</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGroup(g.name);
                      setTab('balances');
                    }}
                    className="text-xs font-semibold accent-text hover:underline"
                  >
                    Ver saldos
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                    <p className="text-[11px] text-slate-500">Total gastado</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatMoney(g.total, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                    <p className="text-[11px] text-slate-500">Por liquidar</p>
                    <p className={`text-sm font-bold tabular-nums mt-0.5 ${g.pendingAmount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {formatMoney(g.pendingAmount, currency)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
