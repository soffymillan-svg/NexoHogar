import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import { Check, Hammer, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, todayISO, type GardenMaterial } from '../../types';

const MATERIAL_CATEGORIES: GardenMaterial['category'][] = [
  'macetas',
  'palas',
  'rastrillos',
  'tijeras',
  'mangueras',
  'regaderas',
  'sistemas de riego',
  'tierra',
  'sustratos',
  'piedras',
  'fertilizantes',
  'semillas',
  'herramientas',
];

const CONDITION_LABELS: Record<GardenMaterial['condition'], string> = {
  nuevo: 'Nuevo',
  bueno: 'Buen estado',
  desgastado: 'Desgastado',
  reparar: 'Requiere reparación',
  faltante: 'Por comprar / Faltante',
};

export const GardenMaterialsTab: React.FC = () => {
  const { canWrite, activeFamily } = useApp();
  const editable = canWrite('garden');
  const currency = activeFamily?.currency || 'ARS';
  const { gardenMaterials, gardenDesigns, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [searchQ, setSearchQ] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [condFilter, setCondFilter] = useState('Todas');

  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GardenMaterial['category']>('herramientas');
  const [quantity, setQuantity] = useState(1);
  const [neededQty, setNeededQty] = useState(0);
  const [unit, setUnit] = useState('u');
  const [condition, setCondition] = useState<GardenMaterial['condition']>('bueno');
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [price, setPrice] = useState(0);
  const [projectId, setProjectId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingMaterialId(null);
    setName('');
    setCategory('herramientas');
    setQuantity(1);
    setNeededQty(0);
    setUnit('u');
    setCondition('bueno');
    setPurchaseDate(todayISO());
    setPrice(0);
    setProjectId('');
    setNotes('');
  };

  const startEdit = (m: GardenMaterial) => {
    setEditingMaterialId(m.id);
    setName(m.name);
    setCategory(m.category);
    setQuantity(m.quantity);
    setNeededQty(m.neededQty ?? 0);
    setUnit(m.unit || 'u');
    setCondition(m.condition);
    setPurchaseDate(m.purchaseDate || '');
    setPrice(m.price ?? 0);
    setProjectId(m.projectId || '');
    setNotes(m.notes || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !name.trim()) return;
    setSaving(true);
    try {
      const linkedProj = gardenDesigns.find((d) => d.id === projectId);
      const cleanName = name.trim().slice(0, 140);
      const cleanQty = Math.max(0, Number(quantity) || 0);
      const cleanNeeded = Number(neededQty) || 0;
      const cleanUnit = (unit.trim() || 'u').slice(0, 30);
      const cleanPrice = Math.max(0, Number(price) || 0);
      const cleanNotes = notes.trim().slice(0, 500);

      if (editingMaterialId) {
        await updateFamilyDoc('gardenMaterials', editingMaterialId, {
          name: cleanName,
          category,
          quantity: cleanQty,
          neededQty: cleanNeeded > 0 ? cleanNeeded : deleteField(),
          unit: cleanUnit,
          condition,
          purchaseDate: purchaseDate ? purchaseDate : deleteField(),
          price: cleanPrice,
          projectId: linkedProj ? linkedProj.id : deleteField(),
          projectName: linkedProj ? linkedProj.name.slice(0, 140) : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'gardenMaterials',
          {
            name: cleanName,
            category,
            quantity: cleanQty,
            ...(cleanNeeded > 0 ? { neededQty: cleanNeeded } : {}),
            unit: cleanUnit,
            condition,
            ...(purchaseDate ? { purchaseDate } : {}),
            price: cleanPrice,
            ...(linkedProj ? { projectId: linkedProj.id, projectName: linkedProj.name.slice(0, 140) } : {}),
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'gmat'
        );
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return gardenMaterials.filter((m) => {
      if (catFilter !== 'Todas' && m.category !== catFilter) return false;
      if (condFilter !== 'Todas' && m.condition !== condFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.projectName || '').toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [gardenMaterials, searchQ, catFilter, condFilter]);

  const totalSpent = gardenMaterials.reduce((s, m) => s + (m.price || 0), 0);
  const missingCount = gardenMaterials.filter((m) => m.condition === 'faltante' || (m.neededQty && m.quantity < m.neededQty)).length;

  return (
    <div className="space-y-6">
      {/* KPI Header */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Equipamiento, Sustratos y Compras de Proyectos
          </p>
          <h3 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Hammer className="w-5 h-5 text-emerald-700" />
            Materiales y Herramientas ({gardenMaterials.length})
          </h3>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <div className="px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800">
            <span className="text-stone-500 block">Gasto registrado</span>
            <strong className="text-sm text-stone-900 dark:text-white tabular-nums">
              {formatMoney(totalSpent, currency)}
            </strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
            <span className="text-amber-700 dark:text-amber-300 block">Faltantes / por adquirir</span>
            <strong className="text-sm text-amber-900 dark:text-amber-100 tabular-nums">{missingCount}</strong>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {editable && (
          <form
            onSubmit={handleSave}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-stone-900 dark:text-white">
                {editingMaterialId ? 'Editar material o herramienta' : 'Agregar material o herramienta'}
              </h4>
              {editingMaterialId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-stone-400 hover:text-stone-700 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar
                </button>
              )}
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Nombre *</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Tijera de podar bypass / Bolsa compost 40L"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-semibold">Categoría</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GardenMaterial['category'])}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 capitalize"
                >
                  {MATERIAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Estado</span>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as GardenMaterial['condition'])}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Object.entries(CONDITION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Cantidad actual</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Unidad (u, kg, L, m, m²)</span>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Fecha compra</span>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Precio ({currency})</span>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Proyecto de jardín asociado (opcional)</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Uso general en jardín</option>
                {gardenDesigns.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.areaM2} m²)
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Cantidad requerida proyecto (opcional)</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={neededQty}
                onChange={(e) => setNeededQty(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Notas</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <div className="flex gap-2">
              {editingMaterialId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 font-semibold"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                {editingMaterialId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {saving ? 'Guardando...' : editingMaterialId ? 'Guardar cambios' : 'Guardar en inventario'}
              </button>
            </div>
          </form>
        )}

        <div className={`${editable ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4`}>
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Buscar materiales, herramientas o proyectos..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 capitalize"
            >
              <option value="Todas">Todas categorías</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={condFilter}
              onChange={(e) => setCondFilter(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Todas">Todos estados</option>
              {Object.entries(CONDITION_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-stone-500 py-10 text-center">No hay materiales cargados con este filtro.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-slate-950 text-stone-600 dark:text-slate-300 border-b border-stone-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3 font-semibold">Elemento</th>
                    <th className="p-3 font-semibold">Stock / Req.</th>
                    <th className="p-3 font-semibold">Estado</th>
                    <th className="p-3 font-semibold">Proyecto / Costo</th>
                    <th className="p-3 font-semibold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                  {filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-stone-50 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <p className="font-bold text-stone-900 dark:text-white">{m.name}</p>
                        <p className="text-stone-500 dark:text-slate-400 capitalize">{m.category}</p>
                      </td>
                      <td className="p-3 tabular-nums">
                        <span className="font-bold text-stone-900 dark:text-white">
                          {m.quantity} {m.unit}
                        </span>
                        {m.neededQty ? (
                          <span className="block text-stone-500">Req.: {m.neededQty} {m.unit}</span>
                        ) : null}
                      </td>
                      <td className="p-3">
                        {editable ? (
                          <select
                            value={m.condition}
                            onChange={(e) =>
                              updateFamilyDoc('gardenMaterials', m.id, {
                                condition: e.target.value as GardenMaterial['condition'],
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {Object.entries(CONDITION_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>{CONDITION_LABELS[m.condition]}</span>
                        )}
                      </td>
                      <td className="p-3">
                        <p className="text-stone-700 dark:text-slate-300">{m.projectName || 'General'}</p>
                        <p className="text-stone-500 tabular-nums">
                          {m.price ? formatMoney(m.price, currency) : 'Sin costo'}
                        </p>
                      </td>
                      <td className="p-3 text-right">
                        {editable && (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(m)}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700"
                              title="Editar material"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {confirmDeleteMaterialId === m.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingMaterialId === m.id) resetForm();
                                  void deleteFamilyDoc('gardenMaterials', m.id);
                                  setConfirmDeleteMaterialId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMaterialId(m.id)}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600"
                                title="Eliminar material"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
