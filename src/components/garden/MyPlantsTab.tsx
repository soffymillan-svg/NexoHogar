import React, { useMemo, useState } from 'react';
import {
  Camera,
  Droplets,
  ExternalLink,
  Heart,
  Leaf,
  Loader2,
  Pencil,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { compressFileForCloud } from '../../firebase';
import {
  fetchFullBotanicalSpeciesSheet,
  type BotanicalSpeciesSheet,
} from '../../services/gardenApi';
import { todayISO, type GardenPlant, type GardenPlantGrowthLog } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import { PlantPhoto } from './GardenSharedUi';

const PLANT_CATEGORIES: GardenPlant['category'][] = [
  'Interior',
  'Exterior',
  'Patio',
  'Jardín delantero',
  'Jardín trasero',
  'Terraza',
  'Balcón',
  'Huerta',
  'Macetas',
];

const HEALTH_LABELS: Record<GardenPlant['healthStatus'], string> = {
  saludable: 'Saludable',
  atencion: 'Requiere atención',
  tratamiento: 'En tratamiento',
  critica: 'Crítica',
};

export interface PrefillNewPlant {
  commonName: string;
  scientificName: string;
  speciesSource?: string;
  speciesExternalId?: string;
  familyName?: string;
  genusName?: string;
  externalPhotoUrl?: string;
  initialPhotoDataUrl?: string;
}

export const MyPlantsTab: React.FC<{
  prefillPlant?: PrefillNewPlant | null;
  onClearPrefill?: () => void;
  onOpenSheet: (sheet: BotanicalSpeciesSheet) => void;
}> = ({ prefillPlant, onClearPrefill, onOpenSheet }) => {
  const { canWrite } = useApp();
  const editable = canWrite('garden');
  const {
    gardenPlants,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
    uploadCloudAttachment,
    deleteCloudAttachment,
  } = useFamilyData();

  const [searchQ, setSearchQ] = useState('');
  const [catFilter, setCatFilter] = useState<string>('Todas');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [showForm, setShowForm] = useState<boolean>(Boolean(prefillPlant));
  const [editingPlantId, setEditingPlantId] = useState<string | null>(null);
  const [commonName, setCommonName] = useState(prefillPlant?.commonName || '');
  const [scientificName, setScientificName] = useState(prefillPlant?.scientificName || '');
  const [speciesSource, setSpeciesSource] = useState(prefillPlant?.speciesSource || '');
  const [speciesExternalId, setSpeciesExternalId] = useState(prefillPlant?.speciesExternalId || '');
  const [familyName, setFamilyName] = useState(prefillPlant?.familyName || '');
  const [genusName, setGenusName] = useState(prefillPlant?.genusName || '');
  const [category, setCategory] = useState<GardenPlant['category']>('Exterior');
  const [location, setLocation] = useState('Patio principal');
  const [potType, setPotType] = useState('Suelo directo / Cantero');
  const [dimensions, setDimensions] = useState('');
  const [healthStatus, setHealthStatus] = useState<GardenPlant['healthStatus']>('saludable');
  const [incorporatedDate, setIncorporatedDate] = useState(todayISO());
  const [wateringEveryDays, setWateringEveryDays] = useState<string>('');
  const [lastWateredDate, setLastWateredDate] = useState('');
  const [lastPrunedDate, setLastPrunedDate] = useState('');
  const [lastFertilizedDate, setLastFertilizedDate] = useState('');
  const [sunExposure, setSunExposure] = useState('');
  const [attachmentId, setAttachmentId] = useState('');
  const [externalPhotoUrl, setExternalPhotoUrl] = useState(prefillPlant?.externalPhotoUrl || '');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Growth timeline modal
  const [timelinePlant, setTimelinePlant] = useState<GardenPlant | null>(null);
  const [editingGrowthLogId, setEditingGrowthLogId] = useState<string | null>(null);
  const [confirmDeleteGrowthLogId, setConfirmDeleteGrowthLogId] = useState<string | null>(null);
  const [growthDate, setGrowthDate] = useState(todayISO());
  const [growthHeightCm, setGrowthHeightCm] = useState('');
  const [growthNote, setGrowthNote] = useState('');
  const [growthAttId, setGrowthAttId] = useState('');
  const [savingGrowth, setSavingGrowth] = useState(false);
  const [openingSci, setOpeningSci] = useState<string | null>(null);

  React.useEffect(() => {
    if (prefillPlant) {
      setShowForm(true);
      setEditingPlantId(null);
      setCommonName(prefillPlant.commonName);
      setScientificName(prefillPlant.scientificName);
      setSpeciesSource(prefillPlant.speciesSource || '');
      setSpeciesExternalId(prefillPlant.speciesExternalId || '');
      setFamilyName(prefillPlant.familyName || '');
      setGenusName(prefillPlant.genusName || '');
      setExternalPhotoUrl(prefillPlant.externalPhotoUrl || '');
      setAttachmentId('');
      if (prefillPlant.initialPhotoDataUrl) {
        void (async () => {
          const attId = await uploadCloudAttachment(
            `${prefillPlant.scientificName.replace(/\s+/g, '_')}.jpg`,
            'image/jpeg',
            prefillPlant.initialPhotoDataUrl!
          );
          setAttachmentId(attId);
        })();
      }
      onClearPrefill?.();
    }
  }, [prefillPlant]);

  const parseGrowthLogs = (json?: string): GardenPlantGrowthLog[] => {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const resetForm = () => {
    setEditingPlantId(null);
    setCommonName('');
    setScientificName('');
    setSpeciesSource('');
    setSpeciesExternalId('');
    setFamilyName('');
    setGenusName('');
    setCategory('Exterior');
    setLocation('Patio principal');
    setPotType('');
    setDimensions('');
    setHealthStatus('saludable');
    setIncorporatedDate(todayISO());
    setWateringEveryDays('');
    setLastWateredDate('');
    setLastPrunedDate('');
    setLastFertilizedDate('');
    setSunExposure('');
    setAttachmentId('');
    setExternalPhotoUrl('');
    setNotes('');
    setShowForm(false);
  };

  const startEdit = (p: GardenPlant) => {
    setEditingPlantId(p.id);
    setCommonName(p.commonName);
    setScientificName(p.scientificName);
    setSpeciesSource(p.speciesSource || '');
    setSpeciesExternalId(p.speciesExternalId || '');
    setFamilyName(p.familyName || '');
    setGenusName(p.genusName || '');
    setCategory(p.category);
    setLocation(p.location);
    setPotType(p.potType || '');
    setDimensions(p.dimensions || '');
    setHealthStatus(p.healthStatus);
    setIncorporatedDate(p.incorporatedDate);
    setWateringEveryDays(p.wateringEveryDays !== undefined ? String(p.wateringEveryDays) : '');
    setLastWateredDate(p.lastWateredDate || '');
    setLastPrunedDate(p.lastPrunedDate || '');
    setLastFertilizedDate(p.lastFertilizedDate || '');
    setSunExposure(p.sunExposure || '');
    setAttachmentId(p.attachmentId || '');
    setExternalPhotoUrl(p.externalPhotoUrl || '');
    setNotes(p.notes || '');
    setShowForm(true);
  };

  const handleSavePlant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !commonName.trim() || !scientificName.trim()) return;
    setSaving(true);
    try {
      const wateringInt = wateringEveryDays.trim() ? Math.max(0, Math.min(365, Math.round(Number(wateringEveryDays)))) : undefined;
      const payload: Record<string, unknown> = {
        commonName: commonName.trim().slice(0, 140),
        scientificName: scientificName.trim().slice(0, 160),
        ...(speciesSource ? { speciesSource: speciesSource.slice(0, 60) } : {}),
        ...(speciesExternalId ? { speciesExternalId: speciesExternalId.slice(0, 120) } : {}),
        ...(familyName ? { familyName: familyName.slice(0, 100) } : {}),
        ...(genusName ? { genusName: genusName.slice(0, 100) } : {}),
        category,
        location: (location.trim() || 'Jardín').slice(0, 120),
        ...(potType.trim() ? { potType: potType.trim().slice(0, 80) } : {}),
        ...(dimensions.trim() ? { dimensions: dimensions.trim().slice(0, 80) } : {}),
        healthStatus,
        isFavorite: editingPlantId
          ? gardenPlants.find((x) => x.id === editingPlantId)?.isFavorite ?? false
          : false,
        incorporatedDate: incorporatedDate || todayISO(),
        ...(wateringInt !== undefined && !Number.isNaN(wateringInt) ? { wateringEveryDays: wateringInt } : {}),
        ...(lastWateredDate ? { lastWateredDate } : {}),
        ...(lastPrunedDate ? { lastPrunedDate } : {}),
        ...(lastFertilizedDate ? { lastFertilizedDate } : {}),
        ...(sunExposure.trim() ? { sunExposure: sunExposure.trim().slice(0, 60) } : {}),
        ...(attachmentId ? { attachmentId } : {}),
        ...(externalPhotoUrl.trim() ? { externalPhotoUrl: externalPhotoUrl.trim().slice(0, 600) } : {}),
        ...(notes.trim() ? { notes: notes.trim().slice(0, 800) } : {}),
      };

      if (editingPlantId) {
        await updateFamilyDoc('gardenPlants', editingPlantId, payload);
      } else {
        await createFamilyDoc('gardenPlants', payload, 'gpl', {
          title: `Nueva planta registrada: ${commonName.trim()} (${scientificName.trim()})`,
          module: 'Jardín',
          isMilestone: false,
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlant = async (p: GardenPlant) => {
    if (!editable) return;
    const logs = parseGrowthLogs(p.growthLogsJson);
    for (const lg of logs) {
      if (lg.attachmentId) {
        await deleteCloudAttachment(lg.attachmentId);
      }
    }
    await deleteFamilyDoc('gardenPlants', p.id);
  };

  const resetGrowthForm = () => {
    setEditingGrowthLogId(null);
    setGrowthDate(todayISO());
    setGrowthHeightCm('');
    setGrowthNote('');
    setGrowthAttId('');
  };

  const startEditGrowthLog = (lg: GardenPlantGrowthLog) => {
    setEditingGrowthLogId(lg.id);
    setGrowthDate(lg.date || todayISO());
    setGrowthHeightCm(typeof lg.heightCm === 'number' ? String(lg.heightCm) : '');
    setGrowthNote(lg.note || '');
    setGrowthAttId(lg.attachmentId || '');
  };

  const handleAddGrowthEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timelinePlant || !editable) return;
    setSavingGrowth(true);
    try {
      const existingLogs = parseGrowthLogs(timelinePlant.growthLogsJson);
      const parsedHeight = growthHeightCm.trim() ? Number(growthHeightCm) : undefined;
      const validHeight = typeof parsedHeight === 'number' && Number.isFinite(parsedHeight) && parsedHeight >= 0 ? parsedHeight : undefined;
      let nextLogs: GardenPlantGrowthLog[];

      if (editingGrowthLogId) {
        nextLogs = existingLogs.map((lg) => {
          if (lg.id !== editingGrowthLogId) return lg;
          return {
            id: lg.id,
            date: growthDate || todayISO(),
            ...(validHeight !== undefined ? { heightCm: validHeight } : {}),
            note: (growthNote.trim() || 'Registro de evolución').slice(0, 200),
            ...(growthAttId ? { attachmentId: growthAttId } : {}),
          };
        });
      } else {
        const entry: GardenPlantGrowthLog = {
          id: `gr_${Date.now()}`,
          date: growthDate || todayISO(),
          ...(validHeight !== undefined ? { heightCm: validHeight } : {}),
          note: (growthNote.trim() || 'Registro de evolución').slice(0, 200),
          ...(growthAttId ? { attachmentId: growthAttId } : {}),
        };
        nextLogs = [entry, ...existingLogs].slice(0, 20);
      }

      const nextJson = JSON.stringify(nextLogs).slice(0, 6000);
      await updateFamilyDoc('gardenPlants', timelinePlant.id, { growthLogsJson: nextJson });
      setTimelinePlant({ ...timelinePlant, growthLogsJson: nextJson });
      resetGrowthForm();
    } finally {
      setSavingGrowth(false);
    }
  };

  const handleUploadGrowthPhotoDirectly = async (file: File) => {
    const compressed = await compressFileForCloud(file);
    const attId = await uploadCloudAttachment(file.name, compressed.mimeType, compressed.dataUrl);
    setGrowthAttId(attId);
  };

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return gardenPlants
      .filter((p) => {
        if (catFilter !== 'Todas' && p.category !== catFilter) return false;
        if (onlyFavorites && !p.isFavorite) return false;
        if (!q) return true;
        return (
          p.commonName.toLowerCase().includes(q) ||
          p.scientificName.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));
  }, [gardenPlants, searchQ, catFilter, onlyFavorites]);

  return (
    <div className="space-y-5">
      {/* Header & filters */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Colección Personal en la Nube · Evolución y Cuidados
            </p>
            <h3 className="text-lg font-bold text-stone-900 dark:text-white">MIS PLANTAS ({gardenPlants.length})</h3>
          </div>
          {editable && (
            <button
              type="button"
              onClick={() => (showForm ? resetForm() : setShowForm(true))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showForm ? 'Cerrar formulario' : 'Registrar planta'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Buscar por nombre común, científico o ubicación..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-stone-900 dark:text-white"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-stone-900 dark:text-white"
          >
            <option value="Todas">Todas las ubicaciones</option>
            {PLANT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap ${
              onlyFavorites
                ? 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                : 'border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-rose-500 text-rose-500' : ''}`} />
            Favoritas
          </button>
        </div>

        {/* Create / Edit Plant Form */}
        {showForm && editable && (
          <form onSubmit={handleSavePlant} className="pt-4 border-t border-stone-200 dark:border-slate-800 space-y-4">
            <h4 className="text-sm font-bold text-stone-900 dark:text-white">
              {editingPlantId ? 'Editar ficha de planta' : 'Nueva planta en colección familiar'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Nombre común *</span>
                <input
                  required
                  type="text"
                  value={commonName}
                  onChange={(e) => setCommonName(e.target.value)}
                  placeholder="Ej: Lavanda"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Nombre científico *</span>
                <input
                  required
                  type="text"
                  value={scientificName}
                  onChange={(e) => setScientificName(e.target.value)}
                  placeholder="Ej: Lavandula angustifolia"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 italic"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Categoría</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GardenPlant['category'])}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {PLANT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Ubicación exacta *</span>
                <input
                  required
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Cantero norte, galería, balcón..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Tipo de maceta / sustrato</span>
                <input
                  type="text"
                  value={potType}
                  onChange={(e) => setPotType(e.target.value)}
                  placeholder="Terracota 30 cm / suelo directo"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Dimensiones</span>
                <input
                  type="text"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="Alto 60 cm × Diám. 45 cm"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Estado sanitario</span>
                <select
                  value={healthStatus}
                  onChange={(e) => setHealthStatus(e.target.value as GardenPlant['healthStatus'])}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Object.entries(HEALTH_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Fecha de incorporación</span>
                <input
                  type="date"
                  value={incorporatedDate}
                  onChange={(e) => setIncorporatedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Intervalo orientativo riego (días, según especie)
                </span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={wateringEveryDays}
                  onChange={(e) => setWateringEveryDays(e.target.value)}
                  placeholder="Opcional según especie"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Último riego</span>
                <input
                  type="date"
                  value={lastWateredDate}
                  onChange={(e) => setLastWateredDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Última poda</span>
                <input
                  type="date"
                  value={lastPrunedDate}
                  onChange={(e) => setLastPrunedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Última fertilización</span>
                <input
                  type="date"
                  value={lastFertilizedDate}
                  onChange={(e) => setLastFertilizedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <AttachmentField
                label="Fotografía principal (nube)"
                attachmentId={attachmentId || undefined}
                onChange={(id) => setAttachmentId(id || '')}
              />
              <label className="space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Observaciones</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sustrato usado, exposición real, notas de vivero..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                {saving ? 'Guardando...' : editingPlantId ? 'Guardar cambios' : 'Agregar a colección'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Plant Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Leaf className="w-8 h-8 text-emerald-600/60 mx-auto" />
          <p className="text-sm font-semibold text-stone-700 dark:text-slate-300">
            No hay plantas registradas con los filtros actuales.
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Registra tus plantas manualmente o guarda especies desde Identificar Planta o el Buscador Botánico.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const growthLogs = parseGrowthLogs(p.growthLogsJson);
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative">
                    <PlantPhoto src={p.externalPhotoUrl} alt={p.commonName} className="w-full h-40" />
                    <button
                      type="button"
                      disabled={!editable}
                      onClick={() => updateFamilyDoc('gardenPlants', p.id, { isFavorite: !p.isFavorite })}
                      className="absolute top-3 right-3 p-2 rounded-xl bg-black/55 text-white hover:bg-black/75 transition-colors"
                      title="Marcar como favorita"
                    >
                      <Heart className={`w-4 h-4 ${p.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <div className="absolute bottom-2 left-3 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-semibold">
                      {p.category} · {HEALTH_LABELS[p.healthStatus]}
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div>
                      <h4 className="text-base font-bold text-stone-900 dark:text-white truncate">{p.commonName}</h4>
                      <p className="text-xs italic text-emerald-700 dark:text-emerald-400 truncate">
                        {p.scientificName}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                        Ubicación: <strong className="text-stone-700 dark:text-slate-200">{p.location}</strong>
                        {p.potType ? ` · ${p.potType}` : ''}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[11px] bg-stone-50 dark:bg-slate-950 p-2.5 rounded-xl border border-stone-100 dark:border-slate-800 tabular-nums">
                      <div>
                        <span className="text-stone-400 block">Últ. riego</span>
                        <span className="font-semibold text-stone-800 dark:text-slate-200">
                          {p.lastWateredDate || 'Sin dato'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block">Últ. poda</span>
                        <span className="font-semibold text-stone-800 dark:text-slate-200">
                          {p.lastPrunedDate || 'Sin dato'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block">Fertilización</span>
                        <span className="font-semibold text-stone-800 dark:text-slate-200">
                          {p.lastFertilizedDate || 'Sin dato'}
                        </span>
                      </div>
                    </div>

                    {p.attachmentId && (
                      <div className="pt-0.5">
                        <AttachmentPreviewButton attachmentId={p.attachmentId} label="Ver foto en nube" />
                      </div>
                    )}
                    {p.notes && <p className="text-xs text-stone-600 dark:text-slate-400 line-clamp-2">{p.notes}</p>}
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-stone-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-xs">
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateFamilyDoc('gardenPlants', p.id, { lastWateredDate: todayISO() })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 font-semibold hover:bg-sky-100"
                        title="Registrar riego hoy"
                      >
                        <Droplets className="w-3.5 h-3.5" /> Regar
                      </button>
                      <button
                        type="button"
                        onClick={() => updateFamilyDoc('gardenPlants', p.id, { lastPrunedDate: todayISO() })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold hover:bg-amber-100"
                        title="Registrar poda hoy"
                      >
                        <Scissors className="w-3.5 h-3.5" /> Poda
                      </button>
                      <button
                        type="button"
                        onClick={() => updateFamilyDoc('gardenPlants', p.id, { lastFertilizedDate: todayISO() })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100"
                        title="Registrar fertilización hoy"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Abonar
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setTimelinePlant(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 font-semibold hover:border-emerald-500"
                  >
                    <Camera className="w-3.5 h-3.5" /> Evolución ({growthLogs.length})
                  </button>
                  <button
                    type="button"
                    disabled={openingSci === p.scientificName}
                    onClick={async () => {
                      setOpeningSci(p.scientificName);
                      try {
                        const sheet = await fetchFullBotanicalSpeciesSheet({
                          scientificName: p.scientificName,
                          commonName: p.commonName,
                          sourceHint: p.speciesSource || 'Colección personal',
                        });
                        onOpenSheet(sheet);
                      } finally {
                        setOpeningSci(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 font-semibold"
                  >
                    {openingSci === p.scientificName ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    Ficha
                  </button>
                  {editable && (
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlant(p)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Growth Photo Timeline Modal */}
      {timelinePlant && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-stone-900 dark:text-white">
                  Seguimiento de Crecimiento · {timelinePlant.commonName}
                </h4>
                <p className="text-xs italic text-stone-500 dark:text-slate-400">{timelinePlant.scientificName}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetGrowthForm();
                  setConfirmDeleteGrowthLogId(null);
                  setTimelinePlant(null);
                }}
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {editable && (
                <form
                  onSubmit={handleAddGrowthEntry}
                  className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-stone-800 dark:text-slate-200">
                      {editingGrowthLogId ? 'Editar registro cronológico' : 'Agregar registro cronológico'}
                    </p>
                    {editingGrowthLogId && (
                      <button
                        type="button"
                        onClick={resetGrowthForm}
                        className="text-stone-400 hover:text-stone-700 inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Cancelar
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1">
                      <span>Fecha</span>
                      <input
                        type="date"
                        value={growthDate}
                        onChange={(e) => setGrowthDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Altura aprox. (cm)</span>
                      <input
                        type="number"
                        min={0}
                        value={growthHeightCm}
                        onChange={(e) => setGrowthHeightCm(e.target.value)}
                        placeholder="Ej: 45"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Foto de evolución</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) await handleUploadGrowthPhotoDirectly(f);
                        }}
                        className="w-full text-[11px]"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={growthNote}
                    onChange={(e) => setGrowthNote(e.target.value)}
                    placeholder="Ej: Brotes nuevos tras poda, primera floración..."
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      {growthAttId ? 'Foto adjuntada y lista para guardar' : 'Foto opcional'}
                    </span>
                    <div className="flex items-center gap-2">
                      {editingGrowthLogId && (
                        <button
                          type="button"
                          onClick={resetGrowthForm}
                          className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 font-semibold"
                        >
                          Cancelar
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingGrowth}
                        className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                      >
                        {savingGrowth ? 'Guardando...' : editingGrowthLogId ? 'Guardar cambios' : 'Agregar registro'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {parseGrowthLogs(timelinePlant.growthLogsJson).length === 0 ? (
                  <p className="text-xs text-stone-500 text-center py-6">Sin registros de evolución todavía.</p>
                ) : (
                  parseGrowthLogs(timelinePlant.growthLogsJson).map((lg) => (
                    <div
                      key={lg.id}
                      className="p-3 rounded-xl border border-stone-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-stone-900 dark:text-white tabular-nums">
                          {lg.date} {lg.heightCm ? `· ${lg.heightCm} cm` : ''}
                        </p>
                        <p className="text-stone-600 dark:text-slate-300">{lg.note}</p>
                        {lg.attachmentId && (
                          <AttachmentPreviewButton attachmentId={lg.attachmentId} label="Ver fotografía del día" />
                        )}
                      </div>
                      {editable && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditGrowthLog(lg)}
                            className="p-1.5 text-stone-400 hover:text-emerald-700"
                            title="Editar registro"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {confirmDeleteGrowthLogId === lg.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (editingGrowthLogId === lg.id) resetGrowthForm();
                                if (lg.attachmentId) await deleteCloudAttachment(lg.attachmentId);
                                const remaining = parseGrowthLogs(timelinePlant.growthLogsJson).filter((x) => x.id !== lg.id);
                                const nextJson = JSON.stringify(remaining).slice(0, 6000);
                                await updateFamilyDoc('gardenPlants', timelinePlant.id, { growthLogsJson: nextJson });
                                setTimelinePlant({ ...timelinePlant, growthLogsJson: nextJson });
                                setConfirmDeleteGrowthLogId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteGrowthLogId(lg.id)}
                              className="p-1.5 text-stone-400 hover:text-rose-600"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
