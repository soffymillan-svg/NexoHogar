import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Baby,
  Calculator,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { todayISO, type ChildGrowthRecord } from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

export const ChildGrowthModule: React.FC = () => {
  const { members, canWrite } = useApp();
  const { growthRecords, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('child_growth');

  const childNames = useMemo(() => {
    const set = new Set<string>();
    growthRecords.forEach((r) => set.add(r.childName));
    members.filter((m) => m.role === 'child').forEach((m) => set.add(m.displayName));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [growthRecords, members]);

  const [selectedChild, setSelectedChild] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state
  const [childName, setChildName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [headCircumferenceCm, setHeadCircumferenceCm] = useState('');
  const [clothingSize, setClothingSize] = useState('');
  const [shoeSize, setShoeSize] = useState('');
  const [milestone, setMilestone] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // Pediatric arithmetic helper state
  const [calcWeight, setCalcWeight] = useState('');
  const [calcMgPerKg, setCalcMgPerKg] = useState('15');
  const [calcConcentrationMgPerMl, setCalcConcentrationMgPerMl] = useState('20');

  const activeChildFilter = selectedChild === 'all' && childNames.length === 1 ? childNames[0] : selectedChild;

  const filteredRecords = useMemo(() => {
    return [...growthRecords]
      .filter((r) => (activeChildFilter === 'all' ? true : r.childName === activeChildFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [growthRecords, activeChildFilter]);

  const chartData = useMemo(() => {
    const targetName = activeChildFilter !== 'all' ? activeChildFilter : childNames[0];
    if (!targetName) return [];
    return [...growthRecords]
      .filter((r) => r.childName === targetName && (typeof r.weightKg === 'number' || typeof r.heightCm === 'number'))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: r.date,
        peso: r.weightKg ?? null,
        altura: r.heightCm ?? null,
      }));
  }, [growthRecords, activeChildFilter, childNames]);

  const latestSummary = useMemo(() => {
    const list = filteredRecords;
    const latestWeight = list.find((r) => typeof r.weightKg === 'number');
    const latestHeight = list.find((r) => typeof r.heightCm === 'number');
    const latestSize = list.find((r) => Boolean(r.clothingSize) || Boolean(r.shoeSize));
    const bmi =
      latestWeight?.weightKg && latestHeight?.heightCm && latestHeight.heightCm > 0
        ? latestWeight.weightKg / Math.pow(latestHeight.heightCm / 100, 2)
        : null;
    return { latestWeight, latestHeight, latestSize, bmi };
  }, [filteredRecords]);

  const doseResult = useMemo(() => {
    const w = Number(calcWeight || latestSummary.latestWeight?.weightKg || 0);
    const mgKg = Number(calcMgPerKg || 0);
    const conc = Number(calcConcentrationMgPerMl || 0);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(mgKg) || mgKg <= 0) return null;
    const totalMg = w * mgKg;
    const totalMl = conc > 0 ? totalMg / conc : null;
    return {
      weightUsed: w,
      totalMg: Math.round(totalMg * 10) / 10,
      totalMl: totalMl !== null ? Math.round(totalMl * 100) / 100 : null,
    };
  }, [calcWeight, calcMgPerKg, calcConcentrationMgPerMl, latestSummary]);

  const resetForm = () => {
    setEditingId(null);
    setChildName(activeChildFilter !== 'all' ? activeChildFilter : childNames[0] || '');
    setDate(todayISO());
    setWeightKg('');
    setHeightCm('');
    setHeadCircumferenceCm('');
    setClothingSize('');
    setShoeSize('');
    setMilestone('');
    setNotes('');
    setAttachmentId(undefined);
    setShowForm(false);
  };

  const startEdit = (rec: ChildGrowthRecord) => {
    setEditingId(rec.id);
    setChildName(rec.childName);
    setDate(rec.date);
    setWeightKg(typeof rec.weightKg === 'number' ? String(rec.weightKg) : '');
    setHeightCm(typeof rec.heightCm === 'number' ? String(rec.heightCm) : '');
    setHeadCircumferenceCm(typeof rec.headCircumferenceCm === 'number' ? String(rec.headCircumferenceCm) : '');
    setClothingSize(rec.clothingSize || '');
    setShoeSize(rec.shoeSize || '');
    setMilestone(rec.milestone || '');
    setNotes(rec.notes || '');
    setAttachmentId(rec.attachmentId);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childName.trim()) return;
    setSaving(true);
    try {
      const wNum = weightKg ? Number(weightKg) : undefined;
      const hNum = heightCm ? Number(heightCm) : undefined;
      const hcNum = headCircumferenceCm ? Number(headCircumferenceCm) : undefined;

      if (editingId) {
        await updateFamilyDoc('growthRecords', editingId, {
          childName: childName.trim().slice(0, 80),
          date,
          weightKg: typeof wNum === 'number' && Number.isFinite(wNum) ? wNum : deleteField(),
          heightCm: typeof hNum === 'number' && Number.isFinite(hNum) ? hNum : deleteField(),
          headCircumferenceCm: typeof hcNum === 'number' && Number.isFinite(hcNum) ? hcNum : deleteField(),
          clothingSize: clothingSize.trim() ? clothingSize.trim().slice(0, 30) : deleteField(),
          shoeSize: shoeSize.trim() ? shoeSize.trim().slice(0, 20) : deleteField(),
          milestone: milestone.trim() ? milestone.trim().slice(0, 140) : deleteField(),
          attachmentId: attachmentId ? attachmentId : deleteField(),
          notes: notes.trim() ? notes.trim().slice(0, 500) : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'growthRecords',
          {
            childName: childName.trim().slice(0, 80),
            date,
            ...(typeof wNum === 'number' && Number.isFinite(wNum) ? { weightKg: wNum } : {}),
            ...(typeof hNum === 'number' && Number.isFinite(hNum) ? { heightCm: hNum } : {}),
            ...(typeof hcNum === 'number' && Number.isFinite(hcNum) ? { headCircumferenceCm: hcNum } : {}),
            ...(clothingSize.trim() ? { clothingSize: clothingSize.trim().slice(0, 30) } : {}),
            ...(shoeSize.trim() ? { shoeSize: shoeSize.trim().slice(0, 20) } : {}),
            ...(milestone.trim() ? { milestone: milestone.trim().slice(0, 140) } : {}),
            ...(attachmentId ? { attachmentId } : {}),
            ...(notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
          },
          'grw',
          { title: `Control crecimiento: ${childName.trim()}`, module: 'Crecimiento' }
        );
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Crecimiento Infantil, Talles e Hitos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Registra peso, altura, talles actuales de ropa y calzado, hitos del desarrollo y curvas evolutivas.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            Registrar control / talle
          </button>
        )}
      </div>

      {/* Child selector */}
      {childNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedChild('all')}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium border ${
              activeChildFilter === 'all'
                ? 'accent-bg text-white border-transparent'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todos ({growthRecords.length})
          </button>
          {childNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedChild(name)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium border ${
                activeChildFilter === name
                  ? 'accent-bg text-white border-transparent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ui-surface-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Último peso</span>
            <Scale className="w-4 h-4 accent-text" />
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {latestSummary.latestWeight?.weightKg ? `${latestSummary.latestWeight.weightKg} kg` : 'Sin datos'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">{latestSummary.latestWeight?.date || 'Registra un control'}</p>
        </div>
        <div className="ui-surface-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Última altura</span>
            <Ruler className="w-4 h-4 accent-text" />
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {latestSummary.latestHeight?.heightCm ? `${latestSummary.latestHeight.heightCm} cm` : 'Sin datos'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {latestSummary.bmi ? `IMC ref: ${latestSummary.bmi.toFixed(1)}` : latestSummary.latestHeight?.date || '—'}
          </p>
        </div>
        <div className="ui-surface-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Talle ropa / calzado</span>
            <Shirt className="w-4 h-4 accent-text" />
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 truncate">
            {latestSummary.latestSize?.clothingSize || '—'} / {latestSummary.latestSize?.shoeSize || '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Última referencia</p>
        </div>
        <div className="ui-surface-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Registros e hitos</span>
            <Sparkles className="w-4 h-4 accent-text" />
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {filteredRecords.length}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {filteredRecords.filter((r) => Boolean(r.milestone)).length} hitos anotados
          </p>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && editable && (
        <form onSubmit={handleSave} className="ui-surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar medición / hito' : 'Registrar control de crecimiento o talle'}
            </h2>
            <button type="button" onClick={resetForm} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre</label>
              <input
                type="text"
                required
                maxLength={80}
                list="growth-child-names"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="Ej. Sofía, Mateo..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <datalist id="growth-child-names">
                {childNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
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
            <div>
              <label className="block text-xs text-slate-500 mb-1">Peso (kg)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="300"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="Ej. 14.5"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Altura (cm)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="260"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="Ej. 98"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Perímetro cefálico (cm)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={headCircumferenceCm}
                onChange={(e) => setHeadCircumferenceCm(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Talle de ropa</label>
              <input
                type="text"
                maxLength={30}
                value={clothingSize}
                onChange={(e) => setClothingSize(e.target.value)}
                placeholder="Ej. 6 / M / 18m"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Talle de calzado</label>
              <input
                type="text"
                maxLength={20}
                value={shoeSize}
                onChange={(e) => setShoeSize(e.target.value)}
                placeholder="Ej. 27"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Hito del desarrollo</label>
              <input
                type="text"
                maxLength={140}
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                placeholder="Ej. Primer diente, bici sin rueditas..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Indicaciones del control pediátrico, observaciones..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <AttachmentField
              label="Foto o planilla pediátrica"
              attachmentId={attachmentId}
              onChange={setAttachmentId}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={resetForm} className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar control'}
            </button>
          </div>
        </form>
      )}

      {/* Chart + Dose Helper */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 ui-surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Curva evolutiva ({activeChildFilter !== 'all' ? activeChildFilter : childNames[0] || 'Sin perfil'})
            </h2>
            <span className="text-xs text-slate-400">Peso (kg) y Altura (cm)</span>
          </div>
          {chartData.length < 2 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500 text-center px-4">
              Carga al menos 2 controles con peso o altura para visualizar la curva evolutiva.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line yAxisId="left" type="monotone" dataKey="peso" name="Peso (kg)" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line yAxisId="right" type="monotone" dataKey="altura" name="Altura (cm)" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 ui-surface-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 accent-text" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Calculadora aritmética mg/kg (Referencia)
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Calcula miligramos y mililitros a partir de la indicación médica por kilogramo de peso.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Peso (kg)</label>
              <input
                type="number"
                step="0.1"
                value={calcWeight}
                onChange={(e) => setCalcWeight(e.target.value)}
                placeholder={latestSummary.latestWeight?.weightKg ? String(latestSummary.latestWeight.weightKg) : '15'}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Dosis (mg/kg)</label>
              <input
                type="number"
                step="0.1"
                value={calcMgPerKg}
                onChange={(e) => setCalcMgPerKg(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Conc. (mg/ml)</label>
              <input
                type="number"
                step="0.1"
                value={calcConcentrationMgPerMl}
                onChange={(e) => setCalcConcentrationMgPerMl(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
            </div>
          </div>
          {doseResult ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Para <strong>{doseResult.weightUsed} kg</strong>: <strong className="accent-text">{doseResult.totalMg} mg</strong>
                {doseResult.totalMl !== null && (
                  <> · equivalen a <strong className="accent-text">{doseResult.totalMl} ml</strong></>
                )}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Solo cálculo matemático auxiliar según los valores ingresados. Confirmar siempre la dosis exacta con tu pediatra o prospecto.
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Ingresa peso y dosis indicada para ver el resultado.</p>
          )}
        </div>
      </div>

      {/* Records List */}
      <div className="ui-surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Historial de controles y talles</h2>
          <span className="text-xs text-slate-400 tabular-nums">{filteredRecords.length} registros</span>
        </div>
        {filteredRecords.length === 0 ? (
          <div className="py-12 text-center space-y-2 px-4">
            <Baby className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Sin controles registrados aún</p>
            <p className="text-xs text-slate-500">Guarda peso, altura, talles de ropa/calzado y recuerdos importantes.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRecords.map((rec) => (
              <div key={rec.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{rec.childName}</span>
                    <span className="text-xs text-slate-400 tabular-nums">· {rec.date}</span>
                    {rec.milestone && <span className="text-xs font-semibold accent-text">· {rec.milestone}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {typeof rec.weightKg === 'number' && <span>Peso: <strong>{rec.weightKg} kg</strong></span>}
                    {typeof rec.heightCm === 'number' && <span>Altura: <strong>{rec.heightCm} cm</strong></span>}
                    {typeof rec.headCircumferenceCm === 'number' && <span>PC: <strong>{rec.headCircumferenceCm} cm</strong></span>}
                    {rec.clothingSize && <span>Ropa: <strong>{rec.clothingSize}</strong></span>}
                    {rec.shoeSize && <span>Calzado: <strong>{rec.shoeSize}</strong></span>}
                  </div>
                  {rec.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{rec.notes}</p>}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {rec.attachmentId && <AttachmentPreviewButton attachmentId={rec.attachmentId} />}
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(rec)}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {confirmDeleteId === rec.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('growthRecords', rec.id);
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
                          onClick={() => setConfirmDeleteId(rec.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
