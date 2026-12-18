import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { HUERTA_CATALOG_INTA, type HuertaCropReference } from '../../data/gardenHorticultureCatalog';
import { todayISO, type GardenCrop } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';

const STATUS_LABELS: Record<GardenCrop['status'], string> = {
  semillero: 'Semillero / Almácigo',
  crecimiento: 'Crecimiento vegetativo',
  floracion: 'Floración / Cuaje',
  cosecha: 'En cosecha',
  finalizado: 'Finalizado',
};

const ROTATION_ORDER: Record<HuertaCropReference['rotationGroup'], string> = {
  Leguminosa: 'Siguiente sugerido en rotación: Cultivos de Hoja (aprovechan nitrógeno fijado)',
  Hoja: 'Siguiente sugerido en rotación: Cultivos de Fruto',
  Fruto: 'Siguiente sugerido en rotación: Raíces / Bulbos',
  'Raíz / Bulbo': 'Siguiente sugerido en rotación: Leguminosas (recuperan nitrógeno)',
};

export const HuertaTab: React.FC = () => {
  const { canWrite } = useApp();
  const editable = canWrite('garden');
  const { gardenCrops, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [groupFilter, setGroupFilter] = useState<string>('Todos');
  const [selectedRef, setSelectedRef] = useState<HuertaCropReference | null>(HUERTA_CATALOG_INTA[0]);

  // Add / edit crop form
  const [editingCropId, setEditingCropId] = useState<string | null>(null);
  const [confirmDeleteCropId, setConfirmDeleteCropId] = useState<string | null>(null);
  const [cropName, setCropName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [variety, setVariety] = useState('');
  const [bedOrLocation, setBedOrLocation] = useState('Bancal 1 (Sol directo)');
  const [sownDate, setSownDate] = useState(todayISO());
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [quantityOrArea, setQuantityOrArea] = useState('');
  const [status, setStatus] = useState<GardenCrop['status']>('semillero');
  const [companions, setCompanions] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentId, setAttachmentId] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredCatalog = useMemo(
    () =>
      HUERTA_CATALOG_INTA.filter((c) => (groupFilter === 'Todos' ? true : c.rotationGroup === groupFilter)),
    [groupFilter]
  );

  const prefillFromReference = (ref: HuertaCropReference) => {
    setEditingCropId(null);
    setSelectedRef(ref);
    setCropName(ref.commonName);
    setScientificName(ref.scientificName);
    setCompanions(ref.compatibleCompanions.join(', '));
    setNotes(`Marco: ${ref.plantSpacingCm}×${ref.rowSpacingCm} cm · Germinación: ${ref.germinationDays}`);
  };

  const resetCropForm = () => {
    setEditingCropId(null);
    setCropName('');
    setScientificName('');
    setVariety('');
    setBedOrLocation('Bancal 1 (Sol directo)');
    setSownDate(todayISO());
    setExpectedHarvestDate('');
    setQuantityOrArea('');
    setStatus('semillero');
    setCompanions('');
    setNotes('');
    setAttachmentId('');
  };

  const startEditCrop = (c: GardenCrop) => {
    setEditingCropId(c.id);
    setCropName(c.cropName);
    setScientificName(c.scientificName || '');
    setVariety(c.variety || '');
    setBedOrLocation(c.bedOrLocation || '');
    setSownDate(c.sownDate || todayISO());
    setExpectedHarvestDate(c.expectedHarvestDate || '');
    setQuantityOrArea(c.quantityOrArea || '');
    setStatus(c.status);
    setCompanions(c.companions || '');
    setNotes(c.notes || '');
    setAttachmentId(c.attachmentId || '');
  };

  const handleAddOrUpdateCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !cropName.trim()) return;
    setSaving(true);
    try {
      const cleanName = cropName.trim().slice(0, 120);
      const cleanSci = scientificName.trim().slice(0, 140);
      const cleanVar = variety.trim().slice(0, 80);
      const cleanBed = bedOrLocation.trim().slice(0, 100);
      const cleanSown = sownDate || todayISO();
      const cleanQty = quantityOrArea.trim().slice(0, 80);
      const cleanComp = companions.trim().slice(0, 240);
      const cleanNotes = notes.trim().slice(0, 600);

      if (editingCropId) {
        await updateFamilyDoc('gardenCrops', editingCropId, {
          cropName: cleanName,
          scientificName: cleanSci ? cleanSci : deleteField(),
          variety: cleanVar ? cleanVar : deleteField(),
          bedOrLocation: cleanBed ? cleanBed : deleteField(),
          sownDate: cleanSown,
          expectedHarvestDate: expectedHarvestDate ? expectedHarvestDate : deleteField(),
          quantityOrArea: cleanQty ? cleanQty : deleteField(),
          status,
          companions: cleanComp ? cleanComp : deleteField(),
          attachmentId: attachmentId ? attachmentId : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'gardenCrops',
          {
            cropName: cleanName,
            ...(cleanSci ? { scientificName: cleanSci } : {}),
            ...(cleanVar ? { variety: cleanVar } : {}),
            ...(cleanBed ? { bedOrLocation: cleanBed } : {}),
            sownDate: cleanSown,
            ...(expectedHarvestDate ? { expectedHarvestDate } : {}),
            ...(cleanQty ? { quantityOrArea: cleanQty } : {}),
            status,
            ...(cleanComp ? { companions: cleanComp } : {}),
            sourceName: selectedRef?.sourceName || 'INTA ProHuerta',
            sourceUrl: selectedRef?.sourceUrl || 'https://inta.gob.ar/documentos/la-huerta-organica',
            ...(attachmentId ? { attachmentId } : {}),
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'hcrop',
          {
            title: `Siembra en Huerta: ${cleanName}`,
            module: 'Jardín',
            isMilestone: false,
          }
        );
      }
      resetCropForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Cultivos Comestibles · Hemisferio Sur (Fuente: INTA ProHuerta)
            </p>
            <h3 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Sprout className="w-5 h-5 text-emerald-700" />
              Huerta y Cultivos ({gardenCrops.length} activos en tu hogar)
            </h3>
          </div>
          <a
            href="https://inta.gob.ar/documentos/la-huerta-organica"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Consultar Manual INTA La Huerta Orgánica <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Rotation guide banner */}
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center gap-2">
          <RefreshCw className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            <strong>Rotación recomendada por bancal:</strong> Leguminosas (arveja/haba) → Hoja (lechuga/acelga/espinaca) → Fruto (tomate/pimiento/zapallito) → Raíz/Bulbo (zanahoria/rabanito/cebolla).
          </span>
        </div>
      </div>

      {/* Add Crop + Active Crops */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {editable && (
          <form
            onSubmit={handleAddOrUpdateCrop}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-stone-900 dark:text-white">
                {editingCropId ? 'Editar cultivo de Mi Huerta' : 'Registrar siembra o trasplante'}
              </h4>
              {editingCropId && (
                <button
                  type="button"
                  onClick={resetCropForm}
                  className="text-stone-400 hover:text-stone-700 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancelar
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-semibold">Cultivo *</span>
                <input
                  required
                  type="text"
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  placeholder="Ej: Tomate perita"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Nombre científico</span>
                <input
                  type="text"
                  value={scientificName}
                  onChange={(e) => setScientificName(e.target.value)}
                  placeholder="Solanum lycopersicum"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 italic"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Bancal / Maceta / Sector</span>
                <input
                  type="text"
                  value={bedOrLocation}
                  onChange={(e) => setBedOrLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Cantidad / Superficie</span>
                <input
                  type="text"
                  value={quantityOrArea}
                  onChange={(e) => setQuantityOrArea(e.target.value)}
                  placeholder="Ej: 12 plantines / 2 m²"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Fecha de siembra</span>
                <input
                  type="date"
                  value={sownDate}
                  onChange={(e) => setSownDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Cosecha estimada</span>
                <input
                  type="date"
                  value={expectedHarvestDate}
                  onChange={(e) => setExpectedHarvestDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-semibold">Variedad (opcional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder="Ej: Cherry, Criolla..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Estado actual</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as GardenCrop['status'])}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Asociación de cultivos (compañeras)</span>
              <input
                type="text"
                value={companions}
                onChange={(e) => setCompanions(e.target.value)}
                placeholder="Ej: Albahaca, Caléndula, Zanahoria"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <AttachmentField
              label="Fotografía del bancal (opcional)"
              attachmentId={attachmentId || undefined}
              onChange={(id) => setAttachmentId(id || '')}
            />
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
              {editingCropId && (
                <button
                  type="button"
                  onClick={resetCropForm}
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
                {editingCropId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {saving ? 'Guardando...' : editingCropId ? 'Guardar cambios' : 'Agregar cultivo a Mi Huerta'}
              </button>
            </div>
          </form>
        )}

        {/* User's Active Crops */}
        <div className={`${editable ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-3`}>
          <h4 className="text-sm font-bold text-stone-900 dark:text-white">
            Mis Cultivos Plantados ({gardenCrops.length})
          </h4>
          {gardenCrops.length === 0 ? (
            <p className="text-xs text-stone-500 py-10 text-center">
              Selecciona una hortaliza de la guía técnica inferior o carga tu primer cultivo para seguir siembra y cosecha.
            </p>
          ) : (
            <div className="space-y-2.5">
              {gardenCrops.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-stone-900 dark:text-white text-sm">
                      {c.cropName}{' '}
                      {c.scientificName && (
                        <span className="italic font-normal text-xs text-emerald-700 dark:text-emerald-400">
                          ({c.scientificName})
                        </span>
                      )}
                    </p>
                    <p className="text-stone-600 dark:text-slate-300">
                      {c.bedOrLocation || 'Huerta'} · Siembra:{' '}
                      <span className="tabular-nums font-medium">{c.sownDate}</span>
                      {c.expectedHarvestDate ? ` · Cosecha est.: ${c.expectedHarvestDate}` : ''}
                      {c.quantityOrArea ? ` · ${c.quantityOrArea}` : ''}
                    </p>
                    {c.companions && (
                      <p className="text-emerald-800 dark:text-emerald-300">Asociadas: {c.companions}</p>
                    )}
                    {c.attachmentId && <AttachmentPreviewButton attachmentId={c.attachmentId} label="Ver foto" />}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {editable && (
                      <select
                        value={c.status}
                        onChange={(e) =>
                          updateFamilyDoc('gardenCrops', c.id, { status: e.target.value as GardenCrop['status'] })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      >
                        {Object.entries(STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    )}
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditCrop(c)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700"
                          title="Editar cultivo"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {confirmDeleteCropId === c.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingCropId === c.id) resetCropForm();
                              void deleteFamilyDoc('gardenCrops', c.id);
                              setConfirmDeleteCropId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCropId(c.id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600"
                            title="Eliminar cultivo"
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

      {/* Documented Technical Reference Catalog (INTA ProHuerta) */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-base font-bold text-stone-900 dark:text-white">
              Guía Técnica de Huerta y Calendario de Siembra (Hemisferio Sur)
            </h4>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Datos verificados de siembra, distancia, germinación, asociaciones y rotación. Clic en cualquier cultivo para cargar sus datos.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {['Todos', 'Hoja', 'Fruto', 'Raíz / Bulbo', 'Leguminosa'].map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setGroupFilter(grp)}
                className={`px-3 py-1.5 rounded-xl font-semibold border ${
                  groupFilter === grp
                    ? 'bg-emerald-800 border-emerald-800 text-white'
                    : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCatalog.map((ref) => (
            <div
              key={ref.id}
              className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-col justify-between space-y-3 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                      Grupo: {ref.rotationGroup}
                    </span>
                    <h5 className="text-base font-bold text-stone-900 dark:text-white">{ref.commonName}</h5>
                    <p className="italic text-stone-500 dark:text-slate-400">
                      {ref.scientificName} · {ref.family}
                    </p>
                  </div>
                  <a
                    href={ref.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                    title={ref.sourceName}
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>

                <p className="text-stone-700 dark:text-slate-300">
                  <strong>Época (Hem. Sur):</strong> {ref.sowingSeasonSouth}
                </p>
                <p className="text-stone-700 dark:text-slate-300">
                  <strong>Método:</strong> {ref.sowingMethod} · <strong>Prof.:</strong> {ref.sowingDepthCm}
                </p>
                <p className="text-stone-700 dark:text-slate-300 tabular-nums">
                  <strong>Distancia:</strong> {ref.plantSpacingCm} cm planta / {ref.rowSpacingCm} cm línea
                </p>
                <p className="text-stone-700 dark:text-slate-300">
                  <strong>Germinación:</strong> {ref.germinationDays} · <strong>Cosecha:</strong> {ref.harvestDays}
                </p>
                <p className="text-emerald-800 dark:text-emerald-300">
                  <strong>Asociar con:</strong> {ref.compatibleCompanions.join(', ')}
                </p>
                <p className="text-rose-700 dark:text-rose-400">
                  <strong>Evitar junto a:</strong> {ref.avoidCompanions.join(', ')}
                </p>
                <p className="text-stone-500 dark:text-slate-400">
                  <strong>Plagas frecuentes:</strong> {ref.commonPests.join(', ')}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-slate-400 pt-1 border-t border-stone-200 dark:border-slate-800 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {ROTATION_ORDER[ref.rotationGroup]}
                </p>
              </div>

              {editable && (
                <button
                  type="button"
                  onClick={() => prefillFromReference(ref)}
                  className="w-full px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  Cargar para sembrar en Mi Huerta
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
