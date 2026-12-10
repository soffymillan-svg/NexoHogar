import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Crop,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  fetchFullBotanicalSpeciesSheet,
  fetchGardenApiStatus,
  GardenApiError,
  identifyPlantWithPlantNet,
  type BotanicalSpeciesSheet,
  type GardenApiStatus,
  type PlantNetCandidate,
} from '../../services/gardenApi';
import { ApiMissingNotice, PlantPhoto } from './GardenSharedUi';

type OrganType = 'auto' | 'leaf' | 'flower' | 'fruit' | 'bark';

interface CapturedPlantPhoto {
  id: string;
  originalDataUrl: string;
  editedDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  organ: OrganType;
}

const ORGAN_LABELS: Record<OrganType, string> = {
  auto: 'Automático',
  leaf: 'Hoja',
  flower: 'Flor',
  fruit: 'Fruto',
  bark: 'Tallo / Corteza',
};

export const PlantIdentifierTab: React.FC<{
  onOpenSheet: (sheet: BotanicalSpeciesSheet) => void;
  onQuickSaveToCollection: (cand: PlantNetCandidate, firstPhotoDataUrl?: string) => void;
  onGoToManualSearch: (prefill?: string) => void;
}> = ({ onOpenSheet, onQuickSaveToCollection, onGoToManualSearch }) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [apiStatus, setApiStatus] = useState<GardenApiStatus | null>(null);
  const [photos, setPhotos] = useState<CapturedPlantPhoto[]>([]);
  const [project, setProject] = useState<string>('all');
  const [identifying, setIdentifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingKeyError, setMissingKeyError] = useState<{ missingKey: string; setupUrl: string } | null>(null);
  const [results, setResults] = useState<PlantNetCandidate[]>([]);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [openingSci, setOpeningSci] = useState<string | null>(null);

  // Crop & enhance modal state
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropOffsetX, setCropOffsetX] = useState<number>(0); // -50..50
  const [cropOffsetY, setCropOffsetY] = useState<number>(0); // -50..50
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(105);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    void fetchGardenApiStatus().then(setApiStatus);
  }, []);

  const readFileAsResizedDataUrl = (file: File): Promise<{ dataUrl: string; mimeType: 'image/jpeg' }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Formato de imagen inválido.'));
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas no disponible.'));
          ctx.drawImage(img, 0, 0, width, height);
          resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), mimeType: 'image/jpeg' });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const remainingSlots = Math.max(0, 5 - photos.length);
    const files = Array.from(fileList).slice(0, remainingSlots);
    if (files.length === 0) {
      setErrorMsg('Puedes enviar hasta 5 fotografías por identificación.');
      return;
    }

    const loaded: CapturedPlantPhoto[] = [];
    for (const f of files) {
      try {
        const { dataUrl, mimeType } = await readFileAsResizedDataUrl(f);
        loaded.push({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          originalDataUrl: dataUrl,
          editedDataUrl: dataUrl,
          mimeType,
          organ: 'auto',
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Error procesando fotografía.');
      }
    }
    setPhotos((prev) => [...prev, ...loaded].slice(0, 5));
  };

  const editingPhoto = photos.find((p) => p.id === editingPhotoId) || null;

  useEffect(() => {
    if (!editingPhoto || !previewCanvasRef.current) return;
    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      const size = 420;
      canvas.width = size;
      canvas.height = size;
      ctx.clearRect(0, 0, size, size);
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      const baseScale = Math.max(size / img.width, size / img.height);
      const scale = baseScale * cropZoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (size - drawW) / 2 + (cropOffsetX / 100) * drawW * 0.4;
      const dy = (size - drawH) / 2 + (cropOffsetY / 100) * drawH * 0.4;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.filter = 'none';
    };
    img.src = editingPhoto.originalDataUrl;
  }, [editingPhoto, cropZoom, cropOffsetX, cropOffsetY, brightness, contrast]);

  const applyPhotoEdit = () => {
    if (!editingPhoto || !previewCanvasRef.current) return;
    const out = previewCanvasRef.current.toDataURL('image/jpeg', 0.9);
    setPhotos((prev) => prev.map((p) => (p.id === editingPhoto.id ? { ...p, editedDataUrl: out } : p)));
    setEditingPhotoId(null);
  };

  const openEditor = (p: CapturedPlantPhoto) => {
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    setBrightness(100);
    setContrast(105);
    setEditingPhotoId(p.id);
  };

  const handleIdentify = async () => {
    if (photos.length === 0) {
      setErrorMsg('Agrega al menos 1 fotografía (hoja, flor, fruto o tallo) para identificar.');
      return;
    }
    setIdentifying(true);
    setErrorMsg(null);
    setNotFoundMsg(null);
    setMissingKeyError(null);
    setResults([]);
    try {
      const res = await identifyPlantWithPlantNet({
        project,
        images: photos.map((p) => ({
          imageBase64: p.editedDataUrl.split(',')[1] || p.editedDataUrl,
          mimeType: p.mimeType,
          organ: p.organ,
        })),
      });
      if (res.notFound || res.results.length === 0) {
        setNotFoundMsg(res.message || 'Pl@ntNet no identificó coincidencias con estas fotografías.');
      } else {
        setResults(res.results.slice(0, 5));
      }
    } catch (err) {
      if (err instanceof GardenApiError && err.code === 'API_KEY_MISSING') {
        setMissingKeyError({
          missingKey: err.missingKey || 'PLANTNET_API_KEY',
          setupUrl: err.setupUrl || 'https://my.plantnet.org/',
        });
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la identificación en Pl@ntNet.');
      }
    } finally {
      setIdentifying(false);
    }
  };

  const handleOpenResultSheet = async (cand: PlantNetCandidate) => {
    setOpeningSci(cand.scientificName);
    try {
      const sheet = await fetchFullBotanicalSpeciesSheet({
        scientificName: cand.scientificName,
        commonName: cand.commonNames[0] || null,
        gbifKey: cand.gbifId ? Number(cand.gbifId) : undefined,
        sourceHint: `Pl@ntNet (${cand.scorePercent}%)`,
      });
      onOpenSheet(sheet);
    } finally {
      setOpeningSci(null);
    }
  };

  const topScore = results[0]?.score ?? 0;
  const lowConfidence = results.length > 0 && topScore < 0.25;

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Identificación Botánica Oficial · API Pl@ntNet v2
            </p>
            <h3 className="text-lg font-bold text-stone-900 dark:text-white mt-0.5">IDENTIFICAR PLANTA</h3>
            <p className="text-xs text-stone-600 dark:text-slate-400 mt-1 max-w-2xl">
              Toma fotografías con tu cámara o sube hasta 5 imágenes de hojas, flores, frutos o tallos. Puedes recortar y mejorar el encuadre antes de consultar directamente a Pl@ntNet.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-stone-600 dark:text-slate-400 font-medium">Base flora:</label>
            <select
              value={project}
              onChange={(e) => setProject(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-stone-900 dark:text-white text-xs font-medium"
            >
              <option value="all">Mundial / Todas (Recomendado)</option>
              <option value="south-america">Sudamérica</option>
              <option value="useful">Plantas útiles / Huerta</option>
              <option value="k-world-flora">World Flora</option>
            </select>
          </div>
        </div>

        {apiStatus && !apiStatus.plantnetConfigured && (
          <ApiMissingNotice
            title="Configuración pendiente para identificación fotográfica"
            missingKey="PLANTNET_API_KEY"
            setupUrl="https://my.plantnet.org/"
            description="El reconocimiento por fotografía utiliza exclusivamente la API oficial de Pl@ntNet (nunca modelos de IA conversacionales). Crea una cuenta gratuita en my.plantnet.org y configura PLANTNET_API_KEY en el servidor."
          />
        )}

        {missingKeyError && (
          <ApiMissingNotice
            title="Falta PLANTNET_API_KEY en el servidor"
            missingKey={missingKeyError.missingKey}
            setupUrl={missingKeyError.setupUrl}
            description="Agrega tu clave gratuita de Pl@ntNet en .env / Variables de Entorno de Vercel y reinicia para enviar fotos."
          />
        )}

        {/* Hidden camera & gallery inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Capture controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={photos.length >= 5}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 transition-colors"
          >
            <Camera className="w-4 h-4" />
            Abrir cámara / Tomar foto
          </button>
          <button
            type="button"
            disabled={photos.length >= 5}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-stone-50 dark:hover:bg-slate-800 text-stone-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap disabled:opacity-50 transition-colors"
          >
            <ImagePlus className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Seleccionar fotos ({photos.length}/5)
          </button>
          {photos.length > 0 && (
            <button
              type="button"
              onClick={handleIdentify}
              disabled={identifying}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-950 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap ml-auto disabled:opacity-60 transition-colors"
            >
              {identifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {identifying ? 'Identificando en Pl@ntNet...' : `Enviar ${photos.length} foto${photos.length > 1 ? 's' : ''} a Pl@ntNet`}
            </button>
          )}
        </div>

        {/* Selected photo cards */}
        {photos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
            {photos.map((p, idx) => (
              <div
                key={p.id}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-stone-200 dark:bg-slate-800">
                  <img src={p.editedDataUrl} alt={`Muestra ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white hover:bg-rose-600 transition-colors"
                    title="Quitar fotografía"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-2.5 space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-500 dark:text-slate-400 mb-1">
                      Órgano fotografiado
                    </label>
                    <select
                      value={p.organ}
                      onChange={(e) =>
                        setPhotos((prev) =>
                          prev.map((x) => (x.id === p.id ? { ...x, organ: e.target.value as OrganType } : x))
                        )
                      }
                      className="w-full px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-stone-800 dark:text-slate-200"
                    >
                      {Object.entries(ORGAN_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditor(p)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-stone-700 dark:text-slate-200 hover:border-emerald-500 transition-colors"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    Recortar / mejorar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Low confidence or not found advisory */}
      {notFoundMsg && (
        <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-stone-700 dark:text-slate-300">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm text-stone-900 dark:text-white">{notFoundMsg}</p>
              <p className="mt-0.5">Prueba tomar otra foto más nítida enfocando una hoja o flor, o utiliza el buscador botánico manual.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onGoToManualSearch()}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            Ir al buscador botánico manual
          </button>
        </div>
      )}

      {lowConfidence && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">Resultado no concluyente (confianza baja: {results[0].scorePercent}%)</p>
              <p className="mt-0.5">
                Pl@ntNet devolvió coincidencias con puntuación baja. Te recomendamos realizar otra fotografía más cerca de hojas/flores con buena luz o contrastar en el buscador botánico.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              Tomar otra foto
            </button>
            <button
              type="button"
              onClick={() => onGoToManualSearch(results[0]?.scientificName)}
              className="px-3 py-1.5 rounded-lg border border-amber-400 text-amber-900 dark:text-amber-200 text-xs font-semibold whitespace-nowrap"
            >
              Buscar manualmente
            </button>
          </div>
        </div>
      )}

      {/* Results list (up to 5) */}
      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold uppercase tracking-wide text-stone-700 dark:text-slate-300">
              Posibles coincidencias según Pl@ntNet ({results.length})
            </h4>
            <span className="text-xs text-stone-500 dark:text-slate-400">Ordenadas por puntuación de confianza</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {results.map((cand, idx) => (
              <div
                key={`${cand.scientificName}_${idx}`}
                className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative">
                  <PlantPhoto src={cand.images[0]?.url} alt={cand.scientificName} className="w-full h-44" />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-emerald-950/90 text-white text-xs font-bold tabular-nums">
                    #{idx + 1} · {cand.scorePercent}% confianza
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <p className="text-base font-bold text-stone-900 dark:text-white">
                      {cand.commonNames[0] || cand.scientificName}
                    </p>
                    <p className="text-xs italic text-emerald-800 dark:text-emerald-400 font-medium">
                      {cand.scientificName}
                    </p>
                    {cand.commonNames.length > 1 && (
                      <p className="text-[11px] text-stone-500 dark:text-slate-400 line-clamp-1">
                        También: {cand.commonNames.slice(1, 4).join(', ')}
                      </p>
                    )}
                    <div className="pt-1.5 text-xs text-stone-600 dark:text-slate-400 space-y-0.5">
                      <p>
                        <strong>Familia:</strong> {cand.family || 'No informada'} · <strong>Género:</strong>{' '}
                        {cand.genus || 'No informado'}
                      </p>
                      <p>
                        <strong>Fuente:</strong>{' '}
                        <a
                          href={cand.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          {cand.source} <ExternalLink className="w-3 h-3" />
                        </a>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={openingSci === cand.scientificName}
                      onClick={() => handleOpenResultSheet(cand)}
                      className="flex-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {openingSci === cand.scientificName ? 'Cargando ficha...' : 'Ver ficha completa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickSaveToCollection(cand, photos[0]?.editedDataUrl)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap"
                      title="Guardar en Mis Plantas"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Guardar
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Crop & enhance modal */}
      {editingPhoto && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-2xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600" />
                Recortar y mejorar fotografía
              </h4>
              <button
                type="button"
                onClick={() => setEditingPhotoId(null)}
                className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white"
              >
                Cancelar
              </button>
            </div>

            <div className="flex justify-center bg-stone-900 rounded-xl p-2">
              <canvas ref={previewCanvasRef} className="max-w-full h-auto rounded-lg" />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-stone-700 dark:text-slate-300">Zoom ({cropZoom.toFixed(1)}x)</span>
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.1}
                  value={cropZoom}
                  onChange={(e) => setCropZoom(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-700 dark:text-slate-300">Brillo ({brightness}%)</span>
                <input
                  type="range"
                  min={70}
                  max={140}
                  step={5}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-700 dark:text-slate-300">Desplazamiento horizontal</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={5}
                  value={cropOffsetX}
                  onChange={(e) => setCropOffsetX(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-700 dark:text-slate-300">Contraste ({contrast}%)</span>
                <input
                  type="range"
                  min={80}
                  max={140}
                  step={5}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setCropZoom(1);
                  setCropOffsetX(0);
                  setCropOffsetY(0);
                  setBrightness(100);
                  setContrast(100);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer
              </button>
              <button
                type="button"
                onClick={applyPhotoEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                <Check className="w-4 h-4" />
                Aplicar recorte
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
