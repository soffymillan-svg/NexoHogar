import React, { useEffect, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import {
  PHYTOSANITARY_CATALOG,
  type DocumentedPhytosanitaryEntry,
} from '../../data/gardenHorticultureCatalog';
import {
  fetchGardenApiStatus,
  searchPerenualPests,
  type GardenApiStatus,
  type PerenualPestItem,
} from '../../services/gardenApi';
import { todayISO, type GardenDiagnostic } from '../../types';
import { AttachmentField, AttachmentPreviewButton } from '../AttachmentField';
import { ApiMissingNotice } from './GardenSharedUi';

const DIAGNOSTIC_CATEGORIES = [
  'Hongos',
  'Bacterias',
  'Insectos',
  'Ácaros',
  'Deficiencias nutricionales',
  'Problemas de riego',
  'Exceso de sol',
  'Frío',
  'Suelo',
] as const;

const COMMON_SYMPTOMS = [
  'Polvo blanco o cenicilla',
  'Hojas amarillas con nervaduras verdes',
  'Amarillamiento general de hojas bajas',
  'Manchas oscuras o húmedas con halo amarillo',
  'Bordes secos o quemados',
  'Punteado amarillento y telarañas finas',
  'Brotes enrollados o deformados',
  'Melaza pegajosa y presencia de hormigas',
  'Sustrato muy encharcado / hojas lacias',
  'Hojas traslúcidas tras noche fría',
  'Pudrición en base de tallo o cuello',
  'Costra blanca salina en maceta',
];

export const DiagnosticsTab: React.FC = () => {
  const { canWrite } = useApp();
  const editable = canWrite('garden');
  const { gardenPlants, gardenDiagnostics, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [apiStatus, setApiStatus] = useState<GardenApiStatus | null>(null);
  const [selectedPlantId, setSelectedPlantId] = useState<string>('');
  const [customPlantName, setCustomPlantName] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [symptomText, setSymptomText] = useState<string>('');
  const [attachmentId, setAttachmentId] = useState<string>('');

  const [searching, setSearching] = useState(false);
  const [perenualPests, setPerenualPests] = useState<PerenualPestItem[]>([]);
  const [perenualError, setPerenualError] = useState<string | null>(null);
  const [perenualUrl, setPerenualUrl] = useState<string>('https://perenual.com/plant-pest-disease-search-finder');
  const [localMatches, setLocalMatches] = useState<DocumentedPhytosanitaryEntry[]>(PHYTOSANITARY_CATALOG);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Manual create / edit diagnostic form
  const [showManualForm, setShowManualForm] = useState(false);
  const [editingDiagId, setEditingDiagId] = useState<string | null>(null);
  const [confirmDeleteDiagId, setConfirmDeleteDiagId] = useState<string | null>(null);
  const [formPlantId, setFormPlantId] = useState('');
  const [formCustomPlantName, setFormCustomPlantName] = useState('');
  const [formCategory, setFormCategory] = useState<string>(DIAGNOSTIC_CATEGORIES[0]);
  const [formMatchedTitle, setFormMatchedTitle] = useState('');
  const [formMatchedScientific, setFormMatchedScientific] = useState('');
  const [formSymptoms, setFormSymptoms] = useState('');
  const [formTreatmentNotes, setFormTreatmentNotes] = useState('');
  const [formPrecautions, setFormPrecautions] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDate, setFormDate] = useState(todayISO());
  const [formStatus, setFormStatus] = useState<GardenDiagnostic['status']>('active');
  const [formAttId, setFormAttId] = useState('');
  const [savingManualDiag, setSavingManualDiag] = useState(false);

  useEffect(() => {
    void fetchGardenApiStatus().then(setApiStatus);
  }, []);

  const selectedPlant = gardenPlants.find((p) => p.id === selectedPlantId);
  const resolvedPlantName = selectedPlant
    ? `${selectedPlant.commonName} (${selectedPlant.scientificName})`
    : customPlantName.trim();

  const toggleSymptom = (sym: string) => {
    setSelectedSymptoms((prev) => (prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]));
  };

  const runDiagnosticSearch = async () => {
    setSearching(true);
    setPerenualError(null);
    setStatusMsg(null);

    const combinedText = `${selectedSymptoms.join(' ')} ${symptomText} ${
      selectedCategory !== 'Todas' ? selectedCategory : ''
    }`
      .toLowerCase()
      .trim();

    // 1. Score documented phytosanitary catalog by category + keyword overlap (deterministic, never LLM)
    const scored = PHYTOSANITARY_CATALOG.filter((entry) =>
      selectedCategory === 'Todas' ? true : entry.category === selectedCategory
    )
      .map((entry) => {
        let score = 0;
        if (selectedCategory !== 'Todas' && entry.category === selectedCategory) score += 3;
        for (const kw of entry.symptomKeywords) {
          const words = kw.toLowerCase().split(/\s+/);
          if (words.some((w) => w.length > 3 && combinedText.includes(w))) score += 2;
        }
        if (combinedText.includes(entry.title.toLowerCase().split(' ')[0])) score += 3;
        return { entry, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.entry);

    setLocalMatches(scored);

    // 2. Query Perenual official pest-disease-list API
    const queryTerm = symptomText.trim() || selectedCategory !== 'Todas' ? symptomText.trim() || selectedCategory : '';
    const pRes = await searchPerenualPests(queryTerm);
    setPerenualPests(pRes.items);
    setPerenualUrl(pRes.sourceUrl);
    if (!pRes.available && pRes.error) {
      setPerenualError(pRes.error);
    }

    setSearching(false);
  };

  const saveDiagnosticToHistory = async (params: {
    id: string;
    title: string;
    scientific?: string;
    category: string;
    sourceName: string;
    sourceUrl: string;
    precautions: string;
    treatmentNotes: string;
  }) => {
    if (!editable) return;
    if (!resolvedPlantName) {
      setStatusMsg('Selecciona una planta de Mis Plantas o escribe el nombre de la planta antes de guardar.');
      return;
    }
    setSavingId(params.id);
    setStatusMsg(null);
    try {
      const symDesc = [...selectedSymptoms, symptomText.trim()].filter(Boolean).join('; ') || 'Observación fitosanitaria';
      await createFamilyDoc(
        'gardenDiagnostics',
        {
          ...(selectedPlant ? { plantId: selectedPlant.id } : {}),
          plantName: resolvedPlantName.slice(0, 140),
          category: params.category.slice(0, 80),
          symptoms: symDesc.slice(0, 600),
          matchedTitle: params.title.slice(0, 160),
          ...(params.scientific ? { matchedScientific: params.scientific.slice(0, 160) } : {}),
          sourceName: params.sourceName.slice(0, 80),
          sourceUrl: params.sourceUrl.slice(0, 500),
          precautions: params.precautions.slice(0, 800),
          treatmentNotes: params.treatmentNotes.slice(0, 800),
          date: todayISO(),
          status: 'active',
          ...(attachmentId ? { attachmentId } : {}),
        },
        'gdiag',
        {
          title: `Diagnóstico jardín: ${params.title} en ${resolvedPlantName}`,
          module: 'Jardín',
          isMilestone: false,
        }
      );
      setStatusMsg(`Diagnóstico "${params.title}" guardado en el historial familiar.`);
    } finally {
      setSavingId(null);
    }
  };

  const toggleDiagStatus = async (d: GardenDiagnostic) => {
    if (!editable) return;
    const next: GardenDiagnostic['status'] =
      d.status === 'active' ? 'monitoring' : d.status === 'monitoring' ? 'resolved' : 'active';
    await updateFamilyDoc('gardenDiagnostics', d.id, { status: next });
  };

  const resetManualDiagForm = () => {
    setShowManualForm(false);
    setEditingDiagId(null);
    setFormPlantId('');
    setFormCustomPlantName('');
    setFormCategory(DIAGNOSTIC_CATEGORIES[0]);
    setFormMatchedTitle('');
    setFormMatchedScientific('');
    setFormSymptoms('');
    setFormTreatmentNotes('');
    setFormPrecautions('');
    setFormNotes('');
    setFormDate(todayISO());
    setFormStatus('active');
    setFormAttId('');
  };

  const openNewManualDiag = () => {
    resetManualDiagForm();
    setFormPlantId(selectedPlantId);
    setFormCustomPlantName(selectedPlant ? '' : customPlantName);
    setFormCategory(selectedCategory !== 'Todas' ? selectedCategory : DIAGNOSTIC_CATEGORIES[0]);
    setFormSymptoms([...selectedSymptoms, symptomText.trim()].filter(Boolean).join('; '));
    setFormAttId(attachmentId);
    setShowManualForm(true);
  };

  const startEditDiag = (d: GardenDiagnostic) => {
    setEditingDiagId(d.id);
    setFormPlantId(d.plantId || '');
    setFormCustomPlantName(d.plantId ? '' : d.plantName);
    setFormCategory(d.category || DIAGNOSTIC_CATEGORIES[0]);
    setFormMatchedTitle(d.matchedTitle);
    setFormMatchedScientific(d.matchedScientific || '');
    setFormSymptoms(d.symptoms);
    setFormTreatmentNotes(d.treatmentNotes || '');
    setFormPrecautions(d.precautions || '');
    setFormNotes(d.notes || '');
    setFormDate(d.date || todayISO());
    setFormStatus(d.status);
    setFormAttId(d.attachmentId || '');
    setShowManualForm(true);
  };

  const handleSaveManualDiag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    const pickedPlant = gardenPlants.find((p) => p.id === formPlantId);
    const resolvedName = (
      pickedPlant ? `${pickedPlant.commonName} (${pickedPlant.scientificName})` : formCustomPlantName.trim()
    ).slice(0, 140);
    const cleanTitle = formMatchedTitle.trim().slice(0, 160);
    const cleanSymptoms = formSymptoms.trim().slice(0, 600);
    if (!resolvedName || !cleanTitle || !cleanSymptoms) return;

    const cleanCat = (formCategory.trim() || DIAGNOSTIC_CATEGORIES[0]).slice(0, 80);
    const cleanSci = formMatchedScientific.trim().slice(0, 160);
    const cleanTreat = formTreatmentNotes.trim().slice(0, 800);
    const cleanPrec = formPrecautions.trim().slice(0, 800);
    const cleanNotes = formNotes.trim().slice(0, 500);
    const cleanDate = formDate || todayISO();

    setSavingManualDiag(true);
    try {
      if (editingDiagId) {
        await updateFamilyDoc('gardenDiagnostics', editingDiagId, {
          plantId: pickedPlant ? pickedPlant.id : deleteField(),
          plantName: resolvedName,
          category: cleanCat,
          symptoms: cleanSymptoms,
          matchedTitle: cleanTitle,
          matchedScientific: cleanSci ? cleanSci : deleteField(),
          precautions: cleanPrec ? cleanPrec : deleteField(),
          treatmentNotes: cleanTreat ? cleanTreat : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
          date: cleanDate,
          status: formStatus,
          attachmentId: formAttId ? formAttId : deleteField(),
        });
        setStatusMsg(`Diagnóstico "${cleanTitle}" actualizado.`);
      } else {
        await createFamilyDoc(
          'gardenDiagnostics',
          {
            ...(pickedPlant ? { plantId: pickedPlant.id } : {}),
            plantName: resolvedName,
            category: cleanCat,
            symptoms: cleanSymptoms,
            matchedTitle: cleanTitle,
            ...(cleanSci ? { matchedScientific: cleanSci } : {}),
            sourceName: 'Registro manual del hogar',
            ...(cleanPrec ? { precautions: cleanPrec } : {}),
            ...(cleanTreat ? { treatmentNotes: cleanTreat } : {}),
            ...(cleanNotes ? { notes: cleanNotes } : {}),
            date: cleanDate,
            status: formStatus,
            ...(formAttId ? { attachmentId: formAttId } : {}),
          },
          'gdiag'
        );
        setStatusMsg(`Diagnóstico "${cleanTitle}" guardado en el historial familiar.`);
      }
      resetManualDiagForm();
    } finally {
      setSavingManualDiag(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & strict diagnostic disclaimer */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Sanidad Vegetal · Perenual + Fuentes Fitosanitarias Documentadas
          </p>
          <h3 className="text-lg font-bold text-stone-900 dark:text-white mt-0.5">DIAGNOSTICAR MI PLANTA</h3>
          <p className="text-xs text-stone-600 dark:text-slate-400 mt-1">
            Combina la selección de tu planta, fotografía de registro y síntomas reales observados para consultar el catálogo de plagas de Perenual y fichas técnicas de extensión (INTA / RHS / EPPO / Missouri Botanical Garden). Nunca se emiten diagnósticos automáticos por simple similitud visual de la foto.
          </p>
        </div>

        {apiStatus && !apiStatus.perenualConfigured && (
          <ApiMissingNotice
            title="Perenual Pest & Disease API no configurada"
            missingKey="PERENUAL_API_KEY"
            setupUrl="https://perenual.com/docs/api"
            description="El módulo sigue ofreciendo las fichas fitosanitarias documentadas (INTA, RHS, EPPO, Missouri Botanical Garden). Configura PERENUAL_API_KEY para sumar consultas en vivo a /api/pest-disease-list."
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                1. Planta afectada (desde Mis Plantas)
              </label>
              <select
                value={selectedPlantId}
                onChange={(e) => setSelectedPlantId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
              >
                <option value="">-- Otra planta / escribir nombre manual --</option>
                {gardenPlants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.commonName} ({p.scientificName}) · {p.location}
                  </option>
                ))}
              </select>
            </div>

            {!selectedPlantId && (
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                  Nombre de la planta
                </label>
                <input
                  type="text"
                  value={customPlantName}
                  onChange={(e) => setCustomPlantName(e.target.value)}
                  placeholder="Ej: Rosal del frente, Limonero..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                2. Categoría sospechada / agente
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
              >
                <option value="Todas">Todas las categorías</option>
                {DIAGNOSTIC_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                3. Descripción adicional o término de búsqueda
              </label>
              <textarea
                rows={2}
                value={symptomText}
                onChange={(e) => setSymptomText(e.target.value)}
                placeholder="Ej: manchas blancas en hojas jóvenes, riego cada 2 días..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-stone-900 dark:text-white"
              />
            </div>

            {editable && (
              <AttachmentField
                label="Fotografía de síntomas (registro en expediente)"
                attachmentId={attachmentId || undefined}
                onChange={(id) => setAttachmentId(id || '')}
              />
            )}
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
              4. Síntomas visibles observados (selecciona todos los que apliquen)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SYMPTOMS.map((sym) => {
                const active = selectedSymptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleSymptom(sym)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border text-left transition-colors ${
                      active
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-emerald-500'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={runDiagnosticSearch}
                disabled={searching}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap disabled:opacity-60"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Consultar fuentes fitosanitarias
              </button>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-2 text-xs text-rose-900 dark:text-rose-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                <strong>Precaución familiar y ambiental:</strong> Antes de aplicar cualquier fitosanitario comercial u orgánico, revisa su etiqueta vigente y mantén aislados a niños, mascotas, abejas/polinizadores y plantas comestibles cercanas.
              </span>
            </div>
          </div>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusMsg}
          </div>
        )}
      </div>

      {/* Perenual live pests results */}
      {perenualError && (
        <p className="text-xs text-amber-700 dark:text-amber-300 px-1">
          Consulta Perenual: {perenualError}
        </p>
      )}
      {perenualPests.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-bold uppercase tracking-wide text-stone-700 dark:text-slate-300">
            Resultados en Perenual Pest & Disease API ({perenualPests.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {perenualPests.slice(0, 6).map((pest) => {
              const desc = (pest.description || []).map((d) => d.description).filter(Boolean).join(' ');
              const sol = (pest.solution || []).map((s) => s.description).filter(Boolean).join(' ');
              const imgUrl = pest.images?.[0]?.regular_url || pest.images?.[0]?.thumbnail || null;
              return (
                <div
                  key={pest.id}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      {imgUrl && (
                        <img
                          src={imgUrl}
                          alt={pest.common_name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-stone-100"
                        />
                      )}
                      <div>
                        <h5 className="text-sm font-bold text-stone-900 dark:text-white">{pest.common_name}</h5>
                        {pest.scientific_name && (
                          <p className="text-xs italic text-emerald-700 dark:text-emerald-400">{pest.scientific_name}</p>
                        )}
                        <a
                          href={perenualUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          Fuente: Perenual <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    {desc && <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-3">{desc}</p>}
                    {sol && (
                      <p className="text-xs text-stone-700 dark:text-slate-200 bg-stone-50 dark:bg-slate-950 p-2.5 rounded-xl line-clamp-3">
                        <strong>Manejo documentado:</strong> {sol}
                      </p>
                    )}
                  </div>
                  {editable && (
                    <button
                      type="button"
                      disabled={savingId === `p_${pest.id}`}
                      onClick={() =>
                        saveDiagnosticToHistory({
                          id: `p_${pest.id}`,
                          title: pest.common_name,
                          scientific: pest.scientific_name,
                          category: pest.family || selectedCategory,
                          sourceName: 'Perenual',
                          sourceUrl: perenualUrl,
                          precautions:
                            'Seguir etiqueta oficial del insumo utilizado; proteger niños, mascotas y polinizadores.',
                          treatmentNotes: sol || desc || 'Revisar guía en Perenual.',
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {savingId === `p_${pest.id}` ? 'Guardando...' : 'Registrar este diagnóstico'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Documented Phytosanitary Reference Matches */}
      <div className="space-y-3">
        <h4 className="text-sm font-bold uppercase tracking-wide text-stone-700 dark:text-slate-300">
          Fichas Fitosanitarias Documentadas ({localMatches.length})
        </h4>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {localMatches.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                      {item.category}
                    </span>
                    <h5 className="text-base font-bold text-stone-900 dark:text-white">{item.title}</h5>
                    {item.scientificName && (
                      <p className="text-xs italic text-stone-500 dark:text-slate-400">{item.scientificName}</p>
                    )}
                  </div>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                  >
                    {item.sourceName} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <p className="text-xs text-stone-600 dark:text-slate-300">{item.description}</p>

                <div className="bg-stone-50 dark:bg-slate-950 rounded-xl p-3 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-stone-600 dark:text-slate-400">
                    Medidas técnicas documentadas
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-stone-700 dark:text-slate-300">
                    {item.managementMeasures.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Seguridad (niños / mascotas / polinizadores):</strong> {item.safetyPrecautions}
                  </span>
                </div>
              </div>

              {editable && (
                <button
                  type="button"
                  disabled={savingId === item.id}
                  onClick={() =>
                    saveDiagnosticToHistory({
                      id: item.id,
                      title: item.title,
                      scientific: item.scientificName,
                      category: item.category,
                      sourceName: item.sourceName,
                      sourceUrl: item.sourceUrl,
                      precautions: item.safetyPrecautions,
                      treatmentNotes: item.managementMeasures.join(' '),
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingId === item.id ? 'Guardando...' : 'Guardar diagnóstico en planta'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Saved Diagnostic History in Firestore */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Bug className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Historial de Diagnósticos Guardados ({gardenDiagnostics.length})
          </h4>
          {editable && (
            <button
              type="button"
              onClick={openNewManualDiag}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Nuevo diagnóstico manual
            </button>
          )}
        </div>

        {editable && showManualForm && (
          <form
            onSubmit={handleSaveManualDiag}
            className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-slate-950 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h5 className="text-sm font-bold text-stone-900 dark:text-white">
                {editingDiagId ? 'Editar diagnóstico guardado' : 'Registrar diagnóstico manual'}
              </h5>
              <button
                type="button"
                onClick={resetManualDiagForm}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-semibold">Planta de Mis Plantas</span>
                <select
                  value={formPlantId}
                  onChange={(e) => setFormPlantId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">-- Otra planta / escribir nombre --</option>
                  {gardenPlants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.commonName} ({p.scientificName})
                    </option>
                  ))}
                </select>
              </label>
              {!formPlantId && (
                <label className="space-y-1">
                  <span className="font-semibold">Nombre de la planta *</span>
                  <input
                    required
                    type="text"
                    maxLength={140}
                    value={formCustomPlantName}
                    onChange={(e) => setFormCustomPlantName(e.target.value)}
                    placeholder="Ej: Limonero del fondo"
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-semibold">Diagnóstico / Problema *</span>
                <input
                  required
                  type="text"
                  maxLength={160}
                  value={formMatchedTitle}
                  onChange={(e) => setFormMatchedTitle(e.target.value)}
                  placeholder="Ej: Oídio, Cochinilla algodonosa, Clorosis férrica..."
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Nombre científico (opcional)</span>
                <input
                  type="text"
                  maxLength={160}
                  value={formMatchedScientific}
                  onChange={(e) => setFormMatchedScientific(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 italic"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Categoría</span>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {DIAGNOSTIC_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!DIAGNOSTIC_CATEGORIES.includes(formCategory as (typeof DIAGNOSTIC_CATEGORIES)[number]) && (
                    <option value={formCategory}>{formCategory}</option>
                  )}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold">Fecha</span>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Estado</span>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as GardenDiagnostic['status'])}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="active">Activo</option>
                    <option value="monitoring">En seguimiento</option>
                    <option value="resolved">Resuelto</option>
                  </select>
                </label>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Síntomas observados *</span>
              <textarea
                required
                rows={2}
                maxLength={600}
                value={formSymptoms}
                onChange={(e) => setFormSymptoms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Tratamiento y cuidados</span>
              <textarea
                rows={2}
                maxLength={800}
                value={formTreatmentNotes}
                onChange={(e) => setFormTreatmentNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="font-semibold">Precauciones (opcional)</span>
                <input
                  type="text"
                  maxLength={800}
                  value={formPrecautions}
                  onChange={(e) => setFormPrecautions(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Notas adicionales (opcional)</span>
                <input
                  type="text"
                  maxLength={500}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
            </div>
            <AttachmentField
              label="Fotografía del diagnóstico (opcional)"
              attachmentId={formAttId || undefined}
              onChange={(id) => setFormAttId(id || '')}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetManualDiagForm}
                className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingManualDiag}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {savingManualDiag ? 'Guardando...' : editingDiagId ? 'Guardar cambios' : 'Guardar diagnóstico'}
              </button>
            </div>
          </form>
        )}

        {gardenDiagnostics.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-slate-400 py-4 text-center">
            Aún no registraste diagnósticos fitosanitarios en el hogar.
          </p>
        ) : (
          <div className="space-y-3">
            {gardenDiagnostics
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((diag) => (
                <div
                  key={diag.id}
                  className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-stone-900 dark:text-white">{diag.matchedTitle}</span>
                      <span className="text-stone-400">·</span>
                      <span className="text-emerald-800 dark:text-emerald-400 font-semibold">{diag.plantName}</span>
                      <span className="text-stone-400">·</span>
                      <span className="tabular-nums text-stone-500 dark:text-slate-400">{diag.date}</span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-slate-300">
                      <strong>Síntomas:</strong> {diag.symptoms}
                    </p>
                    {diag.treatmentNotes && (
                      <p className="text-xs text-stone-600 dark:text-slate-400">{diag.treatmentNotes}</p>
                    )}
                    {diag.notes && (
                      <p className="text-xs text-stone-500 dark:text-slate-400 italic">{diag.notes}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                      {diag.sourceUrl && (
                        <a
                          href={diag.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          Fuente: {diag.sourceName} <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {diag.attachmentId && <AttachmentPreviewButton attachmentId={diag.attachmentId} label="Ver foto síntoma" />}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleDiagStatus(diag)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                            diag.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : diag.status === 'monitoring'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {diag.status === 'resolved'
                            ? 'Resuelto'
                            : diag.status === 'monitoring'
                            ? 'En seguimiento'
                            : 'Activo'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditDiag(diag)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-700"
                          title="Editar diagnóstico"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {confirmDeleteDiagId === diag.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingDiagId === diag.id) resetManualDiagForm();
                              void deleteFamilyDoc('gardenDiagnostics', diag.id);
                              setConfirmDeleteDiagId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDiagId(diag.id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600"
                            title="Eliminar registro"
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
