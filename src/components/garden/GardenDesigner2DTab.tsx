import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Layers,
  Move,
  PackagePlus,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { GARDEN_STYLE_TEMPLATES } from '../../data/gardenHorticultureCatalog';
import { todayISO, type GardenCanvasElement, type GardenDesign } from '../../types';

const PROJECT_TYPES: GardenDesign['projectType'][] = [
  'Jardín delantero',
  'Jardín trasero',
  'Patio',
  'Terraza',
  'Balcón',
  'Parque',
  'Canteros',
  'Espacios verdes',
  'Veredas',
  'Alrededor de piscinas',
];

const PALETTE_ITEMS: Array<{
  kind: GardenCanvasElement['kind'];
  label: string;
  defaultW: number;
  defaultH: number;
  color: string;
}> = [
  { kind: 'bed', label: 'Cantero', defaultW: 2.2, defaultH: 1.0, color: '#854d0e' },
  { kind: 'tree', label: 'Árbol', defaultW: 1.8, defaultH: 1.8, color: '#15803d' },
  { kind: 'shrub', label: 'Arbusto / Cerco', defaultW: 1.2, defaultH: 1.0, color: '#166534' },
  { kind: 'flower', label: 'Flores / Macizo', defaultW: 1.4, defaultH: 1.0, color: '#ec4899' },
  { kind: 'lawn', label: 'Césped', defaultW: 3.0, defaultH: 2.5, color: '#4ade80' },
  { kind: 'path', label: 'Camino / Vereda', defaultW: 1.0, defaultH: 3.0, color: '#cbd5e1' },
  { kind: 'stone', label: 'Piedras / Grava', defaultW: 2.0, defaultH: 1.5, color: '#d6d3d1' },
  { kind: 'seating', label: 'Descanso / Deck', defaultW: 2.4, defaultH: 2.0, color: '#d97706' },
  { kind: 'light', label: 'Iluminación', defaultW: 0.45, defaultH: 0.45, color: '#facc15' },
  { kind: 'furniture', label: 'Mobiliario', defaultW: 1.4, defaultH: 0.7, color: '#57534e' },
  { kind: 'pool', label: 'Piscina / Espejo agua', defaultW: 3.5, defaultH: 2.2, color: '#38bdf8' },
  { kind: 'pot', label: 'Maceta', defaultW: 0.7, defaultH: 0.7, color: '#c2410c' },
];

export const GardenDesigner2DTab: React.FC = () => {
  const { canWrite } = useApp();
  const editable = canWrite('garden');
  const { gardenDesigns, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteDesignId, setConfirmDeleteDesignId] = useState<string | null>(null);
  const [name, setName] = useState('Diseño Jardín Principal');
  const [projectType, setProjectType] = useState<GardenDesign['projectType']>('Jardín trasero');
  const [lengthM, setLengthM] = useState(10);
  const [widthM, setWidthM] = useState(6);
  const [orientation, setOrientation] = useState('Norte');
  const [location, setLocation] = useState('Concordia, Entre Ríos');
  const [soilType, setSoilType] = useState('Franco arcilloso');
  const [sunZones, setSunZones] = useState('Pleno sol centro, media sombra lateral');
  const [waterAvailability, setWaterAvailability] = useState('Canilla y manguera en galería');
  const [slope, setSlope] = useState('Plano con leve pendiente hacia drenaje');
  const [styleTemplate, setStyleTemplate] = useState(GARDEN_STYLE_TEMPLATES[0].name);
  const [notes, setNotes] = useState('');
  const [estimatedCost, setEstimatedCost] = useState(0);

  const [elements, setElements] = useState<GardenCanvasElement[]>(() =>
    GARDEN_STYLE_TEMPLATES[0].buildElements(10, 6)
  );
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ id: string; offsetXM: number; offsetYM: number } | null>(null);

  const areaM2 = Math.max(0.1, Math.round(lengthM * widthM * 100) / 100);
  const selectedEl = elements.find((e) => e.id === selectedElId) || null;

  const materialSummary = useMemo(() => {
    let lawnArea = 0;
    let bedArea = 0;
    let stoneArea = 0;
    let pathArea = 0;
    let trees = 0;
    let shrubs = 0;
    let lights = 0;
    let pots = 0;
    for (const el of elements) {
      const a = Math.max(0, el.wM * el.hM);
      if (el.kind === 'lawn') lawnArea += a;
      if (el.kind === 'bed' || el.kind === 'flower') bedArea += a;
      if (el.kind === 'stone') stoneArea += a;
      if (el.kind === 'path') pathArea += a;
      if (el.kind === 'tree') trees += 1;
      if (el.kind === 'shrub') shrubs += 1;
      if (el.kind === 'light') lights += 1;
      if (el.kind === 'pot') pots += 1;
    }
    return {
      lawnArea: Math.round(lawnArea * 10) / 10,
      bedArea: Math.round(bedArea * 10) / 10,
      stoneArea: Math.round(stoneArea * 10) / 10,
      pathArea: Math.round(pathArea * 10) / 10,
      trees,
      shrubs,
      lights,
      pots,
    };
  }, [elements]);

  const applyTemplate = (templateName: string) => {
    const tpl = GARDEN_STYLE_TEMPLATES.find((t) => t.name === templateName);
    if (!tpl) return;
    setStyleTemplate(tpl.name);
    setElements(tpl.buildElements(lengthM, widthM));
    setSelectedElId(null);
  };

  const addElement = (item: (typeof PALETTE_ITEMS)[number]) => {
    if (elements.length >= 90) {
      setFeedback('Alcanzaste el límite de 90 elementos por plano.');
      return;
    }
    const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const next: GardenCanvasElement = {
      id,
      kind: item.kind,
      label: item.label,
      xM: Math.max(0.2, Math.round((lengthM / 2 - item.defaultW / 2) * 10) / 10),
      yM: Math.max(0.2, Math.round((widthM / 2 - item.defaultH / 2) * 10) / 10),
      wM: Math.min(lengthM, item.defaultW),
      hM: Math.min(widthM, item.defaultH),
      colorHex: item.color,
      sunZone: 'sol',
    };
    setElements((prev) => [...prev, next]);
    setSelectedElId(id);
  };

  const updateElement = (id: string, patch: Partial<GardenCanvasElement>) => {
    setElements((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current || !editable) return;
    const rect = svgRef.current.getBoundingClientRect();
    const xM = ((e.clientX - rect.left) / rect.width) * lengthM;
    const yM = ((e.clientY - rect.top) / rect.height) * widthM;
    const target = elements.find((el) => el.id === dragRef.current?.id);
    if (!target) return;
    const nextX = Math.max(0, Math.min(lengthM - target.wM, Math.round((xM - dragRef.current.offsetXM) * 10) / 10));
    const nextY = Math.max(0, Math.min(widthM - target.hM, Math.round((yM - dragRef.current.offsetYM) * 10) / 10));
    updateElement(target.id, { xM: nextX, yM: nextY });
  };

  const loadDesign = (d: GardenDesign) => {
    setEditingId(d.id);
    setName(d.name);
    setProjectType(d.projectType);
    setLengthM(d.lengthM);
    setWidthM(d.widthM);
    setOrientation(d.orientation || '');
    setLocation(d.location || '');
    setSoilType(d.soilType || '');
    setSunZones(d.sunZones || '');
    setWaterAvailability(d.waterAvailability || '');
    setSlope(d.slope || '');
    setStyleTemplate(d.styleTemplate);
    setEstimatedCost(d.estimatedCost || 0);
    setNotes(d.notes || '');
    try {
      const parsed = d.elementsJson ? JSON.parse(d.elementsJson) : [];
      setElements(Array.isArray(parsed) ? parsed : []);
    } catch {
      setElements([]);
    }
    setSelectedElId(null);
    setFeedback(null);
  };

  const handleSaveDesign = async () => {
    if (!editable) return;
    if (!name.trim()) {
      setFeedback('Ingresa un nombre para el proyecto de diseño.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const elementsJson = JSON.stringify(elements).slice(0, 24000);
      const materialsJson = JSON.stringify(materialSummary).slice(0, 4000);
      const payload = {
        name: name.trim().slice(0, 140),
        projectType,
        lengthM: Math.max(0.5, Number(lengthM) || 1),
        widthM: Math.max(0.5, Number(widthM) || 1),
        areaM2,
        orientation: orientation.trim().slice(0, 60),
        location: location.trim().slice(0, 140),
        soilType: soilType.trim().slice(0, 80),
        sunZones: sunZones.trim().slice(0, 160),
        waterAvailability: waterAvailability.trim().slice(0, 80),
        slope: slope.trim().slice(0, 80),
        styleTemplate: styleTemplate.slice(0, 80),
        elementsJson,
        materialsJson,
        estimatedCost: Math.max(0, Number(estimatedCost) || 0),
        notes: notes.trim().slice(0, 800),
      };

      if (editingId) {
        await updateFamilyDoc('gardenDesigns', editingId, payload);
        setFeedback('Diseño actualizado en la nube correctamente.');
      } else {
        const newId = await createFamilyDoc('gardenDesigns', payload, 'gdes', {
          title: `Nuevo diseño de jardín: ${name.trim()} (${areaM2} m²)`,
          module: 'Jardín',
          isMilestone: true,
        });
        setEditingId(newId);
        setFeedback('Diseño guardado permanentemente.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportMaterialsToInventory = async () => {
    if (!editable) return;
    const rows: Array<{ name: string; category: string; neededQty: number; unit: string }> = [];
    if (materialSummary.lawnArea > 0) {
      rows.push({ name: `Césped para ${name}`, category: 'semillas', neededQty: materialSummary.lawnArea, unit: 'm²' });
    }
    if (materialSummary.bedArea > 0) {
      rows.push({
        name: `Tierra fértil / sustrato canteros (${name})`,
        category: 'tierra',
        neededQty: Math.round(materialSummary.bedArea * 0.25 * 10) / 10,
        unit: 'm³',
      });
    }
    if (materialSummary.stoneArea > 0) {
      rows.push({ name: `Piedra / grava decorativa (${name})`, category: 'piedras', neededQty: materialSummary.stoneArea, unit: 'm²' });
    }
    if (materialSummary.pots > 0) {
      rows.push({ name: `Macetas del plano (${name})`, category: 'macetas', neededQty: materialSummary.pots, unit: 'u' });
    }
    if (rows.length === 0) {
      setFeedback('Agrega elementos vegetales, piedra o macetas al plano para generar materiales.');
      return;
    }
    for (const r of rows) {
      await createFamilyDoc(
        'gardenMaterials',
        {
          name: r.name.slice(0, 140),
          category: r.category,
          quantity: 0,
          neededQty: r.neededQty,
          unit: r.unit,
          condition: 'faltante',
          purchaseDate: todayISO(),
          price: 0,
          ...(editingId ? { projectId: editingId } : {}),
          projectName: name.slice(0, 140),
        },
        'gmat'
      );
    }
    setFeedback(`Se enviaron ${rows.length} partidas de materiales a la sección Materiales y Herramientas.`);
  };

  const downloadSvgPlan = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/\s+/g, '_')}_plano_2d.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Saved Designs Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-stone-600 dark:text-slate-300 mr-1">
            Proyectos guardados ({gardenDesigns.length}):
          </span>
          {gardenDesigns.map((d) => (
            <div
              key={d.id}
              className={`inline-flex items-center gap-1 rounded-xl border transition-colors ${
                editingId === d.id
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:border-emerald-500'
              }`}
            >
              <button
                type="button"
                onClick={() => loadDesign(d)}
                className="px-3 py-1.5 text-xs font-semibold text-left"
              >
                {d.name} ({d.areaM2} m²)
              </button>
              {editable && (
                <div className="flex items-center pr-1.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => loadDesign(d)}
                    title="Editar proyecto"
                    className={`p-1 rounded-lg ${
                      editingId === d.id ? 'text-white/90 hover:bg-white/15' : 'text-stone-400 hover:text-emerald-700'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  {confirmDeleteDesignId === d.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteFamilyDoc('gardenDesigns', d.id);
                        if (editingId === d.id) setEditingId(null);
                        setConfirmDeleteDesignId(null);
                        setFeedback('Proyecto eliminado.');
                      }}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold"
                    >
                      Confirmar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDesignId(d.id)}
                      title="Eliminar proyecto"
                      className={`p-1 rounded-lg ${
                        editingId === d.id ? 'text-white/90 hover:bg-rose-500/30' : 'text-stone-400 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setName('Nuevo Proyecto Exterior');
              setElements(GARDEN_STYLE_TEMPLATES[0].buildElements(lengthM, widthM));
              setSelectedElId(null);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-dashed border-emerald-600 text-emerald-700 dark:text-emerald-400"
          >
            <Plus className="w-3.5 h-3.5" /> Nuevo diseño
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadSvgPlan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Descargar plano SVG
          </button>
          {editable && editingId && (
            confirmDeleteDesignId === editingId ? (
              <button
                type="button"
                onClick={async () => {
                  await deleteFamilyDoc('gardenDesigns', editingId);
                  setEditingId(null);
                  setConfirmDeleteDesignId(null);
                  setFeedback('Proyecto eliminado.');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Confirmar borrado
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteDesignId(editingId)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 dark:text-rose-400 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
              </button>
            )
          )}
        </div>
      </div>

      {/* Project Configuration & 11 Style Templates */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Planificación Espacial y Paisajismo 2D
            </p>
            <h3 className="text-lg font-bold text-stone-900 dark:text-white">DISEÑAR MI JARDÍN</h3>
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportMaterialsToInventory}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
              >
                <PackagePlus className="w-3.5 h-3.5" /> Enviar materiales a lista
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDesign}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar diseño'}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Nombre del proyecto</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Tipo de espacio</span>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value as GardenDesign['projectType'])}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
            >
              {PROJECT_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Largo (metros)</span>
            <input
              type="number"
              min={1}
              max={200}
              step={0.5}
              value={lengthM}
              onChange={(e) => setLengthM(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Ancho (metros) · Área: {areaM2} m²</span>
            <input
              type="number"
              min={1}
              max={200}
              step={0.5}
              value={widthM}
              onChange={(e) => setWidthM(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Orientación</span>
            <input
              type="text"
              value={orientation}
              onChange={(e) => setOrientation(e.target.value)}
              placeholder="Norte, Noreste..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Tipo de suelo</span>
            <input
              type="text"
              value={soilType}
              onChange={(e) => setSoilType(e.target.value)}
              placeholder="Arenoso, franco, arcilloso..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Zonas de sol / sombra</span>
            <input
              type="text"
              value={sunZones}
              onChange={(e) => setSunZones(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-stone-700 dark:text-slate-300">Disponibilidad de agua / Presupuesto</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={waterAvailability}
                onChange={(e) => setWaterAvailability(e.target.value)}
                placeholder="Riego"
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
              />
              <input
                type="number"
                min={0}
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(Number(e.target.value) || 0)}
                placeholder="$ Est."
                className="w-24 px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white tabular-nums"
              />
            </div>
          </label>
        </div>

        {/* 11 Editable Templates */}
        <div className="space-y-2 pt-1">
          <p className="text-xs font-semibold text-stone-700 dark:text-slate-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Plantillas de estilo editables (clic para aplicar al plano):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {GARDEN_STYLE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => applyTemplate(tpl.name)}
                title={tpl.description}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  styleTemplate === tpl.name
                    ? 'bg-emerald-800 border-emerald-800 text-white'
                    : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-emerald-500'
                }`}
              >
                {tpl.name}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
            {feedback}
          </div>
        )}
      </div>

      {/* 2D Interactive Canvas + Palette + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Element Palette */}
        <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wide text-stone-700 dark:text-slate-300">
            Elementos del Plano 2D
          </h4>
          <p className="text-[11px] text-stone-500 dark:text-slate-400">
            Haz clic en un elemento para sumarlo al plano y arrástralo sobre la grilla.
          </p>
          <div className="grid grid-cols-2 xl:grid-cols-1 gap-1.5">
            {PALETTE_ITEMS.map((item) => (
              <button
                key={item.kind}
                type="button"
                disabled={!editable}
                onClick={() => addElement(item)}
                className="flex items-center justify-between px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 hover:border-emerald-500 text-left text-xs font-medium text-stone-800 dark:text-slate-200 disabled:opacity-50"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="truncate">{item.label}</span>
                </span>
                <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-stone-200 dark:border-slate-800 space-y-1 text-xs">
            <p className="font-bold text-stone-700 dark:text-slate-300">Cómputo del plano:</p>
            <p className="text-stone-600 dark:text-slate-400 tabular-nums">Césped: {materialSummary.lawnArea} m²</p>
            <p className="text-stone-600 dark:text-slate-400 tabular-nums">Canteros/Flores: {materialSummary.bedArea} m²</p>
            <p className="text-stone-600 dark:text-slate-400 tabular-nums">Caminos/Piedra: {(materialSummary.pathArea + materialSummary.stoneArea).toFixed(1)} m²</p>
            <p className="text-stone-600 dark:text-slate-400 tabular-nums">
              Árboles: {materialSummary.trees} · Arbustos: {materialSummary.shrubs} · Luces: {materialSummary.lights}
            </p>
          </div>
        </div>

        {/* SVG Interactive Grid */}
        <div className="xl:col-span-6 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-700 dark:text-slate-300 flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-emerald-700" />
              Vista en planta ({lengthM} m × {widthM} m = {areaM2} m²)
            </span>
            <span className="text-stone-500 dark:text-slate-400">Grilla: 1 cuadro = 1 m²</span>
          </div>

          <div className="w-full overflow-hidden rounded-xl border-2 border-emerald-900/40 dark:border-emerald-700/50 bg-stone-100 dark:bg-slate-950">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${lengthM} ${widthM}`}
              className="w-full h-auto max-h-[520px] select-none touch-none cursor-crosshair"
              onPointerMove={handleSvgPointerMove}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerLeave={() => {
                dragRef.current = null;
              }}
              onClick={(e) => {
                if (e.target === svgRef.current) setSelectedElId(null);
              }}
            >
              <defs>
                <pattern id="gardenMeterGrid" width="1" height="1" patternUnits="userSpaceOnUse">
                  <path d="M 1 0 L 0 0 0 1" fill="none" stroke="rgba(100,116,139,0.22)" strokeWidth="0.03" />
                </pattern>
              </defs>
              <rect x="0" y="0" width={lengthM} height={widthM} fill="url(#gardenMeterGrid)" />

              {elements.map((el) => {
                const isSelected = el.id === selectedElId;
                const isCircle = el.kind === 'tree' || el.kind === 'light' || el.kind === 'pot';
                const cx = el.xM + el.wM / 2;
                const cy = el.yM + el.hM / 2;
                return (
                  <g
                    key={el.id}
                    transform={el.rotationDeg ? `rotate(${el.rotationDeg} ${cx} ${cy})` : undefined}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                      if (!svgRef.current || !editable) return;
                      const rect = svgRef.current.getBoundingClientRect();
                      const px = ((e.clientX - rect.left) / rect.width) * lengthM;
                      const py = ((e.clientY - rect.top) / rect.height) * widthM;
                      dragRef.current = { id: el.id, offsetXM: px - el.xM, offsetYM: py - el.yM };
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    {isCircle ? (
                      <ellipse
                        cx={cx}
                        cy={cy}
                        rx={el.wM / 2}
                        ry={el.hM / 2}
                        fill={el.colorHex}
                        fillOpacity={0.78}
                        stroke={isSelected ? '#0f172a' : '#ffffff'}
                        strokeWidth={isSelected ? 0.09 : 0.04}
                      />
                    ) : (
                      <rect
                        x={el.xM}
                        y={el.yM}
                        width={el.wM}
                        height={el.hM}
                        rx={0.14}
                        fill={el.colorHex}
                        fillOpacity={0.74}
                        stroke={isSelected ? '#0f172a' : '#ffffff'}
                        strokeWidth={isSelected ? 0.09 : 0.04}
                      />
                    )}
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={Math.max(0.24, Math.min(0.45, Math.min(el.wM, el.hM) * 0.28))}
                      fontWeight="600"
                      fill="#0f172a"
                      style={{ pointerEvents: 'none' }}
                    >
                      {el.label.slice(0, 18)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Element Inspector */}
        <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wide text-stone-700 dark:text-slate-300">
            Propiedades del Elemento
          </h4>
          {!selectedEl ? (
            <p className="text-xs text-stone-500 dark:text-slate-400 py-8 text-center">
              Haz clic en cualquier elemento del plano 2D para ajustar medidas, color, rotación o especie.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Etiqueta</span>
                <input
                  type="text"
                  value={selectedEl.label}
                  onChange={(e) => updateElement(selectedEl.id, { label: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Especie botánica (opcional)</span>
                <input
                  type="text"
                  value={selectedEl.scientificName || ''}
                  onChange={(e) => updateElement(selectedEl.id, { scientificName: e.target.value })}
                  placeholder="Ej: Handroanthus impetiginosus"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Ancho X (m)</span>
                  <input
                    type="number"
                    min={0.2}
                    max={lengthM}
                    step={0.1}
                    value={selectedEl.wM}
                    onChange={(e) => updateElement(selectedEl.id, { wM: Math.max(0.2, Number(e.target.value) || 0.2) })}
                    className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Alto Y (m)</span>
                  <input
                    type="number"
                    min={0.2}
                    max={widthM}
                    step={0.1}
                    value={selectedEl.hM}
                    onChange={(e) => updateElement(selectedEl.id, { hM: Math.max(0.2, Number(e.target.value) || 0.2) })}
                    className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Rotación (°)</span>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    step={15}
                    value={selectedEl.rotationDeg || 0}
                    onChange={(e) => updateElement(selectedEl.id, { rotationDeg: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">Color</span>
                  <input
                    type="color"
                    value={selectedEl.colorHex}
                    onChange={(e) => updateElement(selectedEl.id, { colorHex: e.target.value })}
                    className="w-full h-8 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 cursor-pointer"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700 dark:text-slate-300">Zona solar</span>
                <select
                  value={selectedEl.sunZone || 'sol'}
                  onChange={(e) =>
                    updateElement(selectedEl.id, { sunZone: e.target.value as GardenCanvasElement['sunZone'] })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="sol">Sol directo</option>
                  <option value="media_sombra">Media sombra</option>
                  <option value="sombra">Sombra</option>
                </select>
              </label>

              {editable && (
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const dupId = `el_${Date.now()}`;
                      setElements((prev) => [
                        ...prev,
                        {
                          ...selectedEl,
                          id: dupId,
                          xM: Math.min(lengthM - selectedEl.wM, selectedEl.xM + 0.4),
                          yM: Math.min(widthM - selectedEl.hM, selectedEl.yM + 0.4),
                        },
                      ]);
                      setSelectedElId(dupId);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" /> Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setElements((prev) => prev.filter((e) => e.id !== selectedEl.id));
                      setSelectedElId(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-400 font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Quitar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
