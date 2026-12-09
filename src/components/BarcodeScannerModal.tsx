import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserCodeReader, BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flashlight,
  Keyboard,
  Loader2,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { SHOPPING_CATEGORIES, type CurrencyCode, formatMoney } from '../types';
import {
  appendScanHistory,
  classifyQrPayload,
  enqueueOfflineBarcode,
  fetchOpenFoodFactsProduct,
  playScanBeep,
  saveBarcodeCacheEntry,
  type QrClassification,
  type ScannedProductInfo,
} from '../services/barcodeProductService';

export interface ScanAddOutcome {
  action: 'added' | 'incremented';
  qtyCount: number;
  itemName: string;
}

interface BarcodeScannerModalProps {
  isOpen: boolean;
  familyId: string;
  targetListId: string;
  targetListLabel: string;
  currency: CurrencyCode;
  catalogMap: Record<string, ScannedProductInfo>;
  onClose: () => void;
  onBarcodeProductReady: (
    product: ScannedProductInfo,
    meta: { format: string; initialUnitPrice?: number }
  ) => Promise<ScanAddOutcome>;
  onSaveCustomBarcodeProduct: (
    product: ScannedProductInfo,
    initialUnitPrice?: number
  ) => Promise<ScanAddOutcome>;
  onOfflineQueueChanged?: () => void;
  onScanHistoryChanged?: () => void;
}

type CameraStatus =
  | 'starting'
  | 'active'
  | 'permission_denied'
  | 'no_camera'
  | 'insecure_context'
  | 'error';

interface LastScanBanner {
  kind: 'added' | 'incremented' | 'offline' | 'custom_saved' | 'error';
  title: string;
  subtitle?: string;
  barcode: string;
  imageUrl?: string;
  qtyCount?: number;
  sourceLabel?: string;
  timestamp: number;
}

interface NotFoundDraft {
  barcode: string;
  format: string;
}

const SUPPORTED_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.QR_CODE,
];

function formatLabelFromZxing(format?: BarcodeFormat): string {
  switch (format) {
    case BarcodeFormat.EAN_13:
      return 'EAN-13';
    case BarcodeFormat.EAN_8:
      return 'EAN-8';
    case BarcodeFormat.UPC_A:
      return 'UPC-A';
    case BarcodeFormat.UPC_E:
      return 'UPC-E';
    case BarcodeFormat.QR_CODE:
      return 'QR';
    default:
      return 'Código';
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  familyId,
  targetListId,
  targetListLabel,
  currency,
  catalogMap,
  onClose,
  onBarcodeProductReady,
  onSaveCustomBarcodeProduct,
  onOfflineQueueChanged,
  onScanHistoryChanged,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<number>(0);

  // Deduplication & in-flight state refs
  const lastDetectionRef = useRef<{ code: string; seenAt: number; processedAt: number }>({
    code: '',
    seenAt: 0,
    processedAt: 0,
  });
  const inflightCodesRef = useRef<Set<string>>(new Set());
  const pausedForFormRef = useRef<boolean>(false);
  const catalogRef = useRef(catalogMap);
  catalogRef.current = catalogMap;

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('starting');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string>('');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = soundEnabled;

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [sessionCount, setSessionCount] = useState(0);
  const [lookingUpCode, setLookingUpCode] = useState<string | null>(null);
  const [scanFlash, setScanFlash] = useState(false);
  const [banner, setBanner] = useState<LastScanBanner | null>(null);
  const [qrBanner, setQrBanner] = useState<QrClassification | null>(null);
  const [copiedQr, setCopiedQr] = useState(false);

  // Not found manual quick-registration form
  const [notFoundDraft, setNotFoundDraft] = useState<NotFoundDraft | null>(null);
  const [customName, setCustomName] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [customPresentation, setCustomPresentation] = useState('');
  const [customCategory, setCustomCategory] = useState(SHOPPING_CATEGORIES[0]);
  const [customPrice, setCustomPrice] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  // Optional manual barcode entry (fallback when barcode is damaged or no camera)
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    pausedForFormRef.current = Boolean(notFoundDraft);
  }, [notFoundDraft]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const stopCameraResources = useCallback(() => {
    sessionIdRef.current += 1;
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // ignore
      }
      controlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
    try {
      BrowserCodeReader.releaseAllStreams();
    } catch {
      // ignore
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const triggerFlash = () => {
    setScanFlash(true);
    window.setTimeout(() => setScanFlash(false), 360);
  };

  const processProductCode = useCallback(
    async (rawCode: string, formatLabel: string) => {
      const code = rawCode.trim();
      if (!code || inflightCodesRef.current.has(code)) return;

      inflightCodesRef.current.add(code);
      setLookingUpCode(code);
      setQrBanner(null);

      try {
        // 1. Check cloud catalog + localStorage cache first
        const cached = catalogRef.current[code];
        if (cached) {
          saveBarcodeCacheEntry(familyId, cached);
          const outcome = await onBarcodeProductReady(cached, { format: formatLabel });
          if (soundEnabledRef.current) {
            playScanBeep(outcome.action === 'incremented' ? 'increment' : 'success');
          }
          triggerFlash();
          setSessionCount((c) => c + 1);
          appendScanHistory(familyId, {
            barcode: code,
            name: outcome.itemName,
            brand: cached.brand,
            presentation: cached.presentation,
            format: formatLabel,
            status: outcome.action,
            timestamp: Date.now(),
          });
          onScanHistoryChanged?.();
          setBanner({
            kind: outcome.action,
            title:
              outcome.action === 'incremented'
                ? `${outcome.itemName} — Cantidad: ${outcome.qtyCount}`
                : outcome.itemName,
            subtitle:
              [cached.brand, cached.presentation].filter(Boolean).join(' · ') ||
              'Agregado automáticamente a tu lista',
            barcode: code,
            imageUrl: cached.imageUrl,
            qtyCount: outcome.qtyCount,
            sourceLabel: cached.source === 'custom' ? 'Catálogo familiar' : 'Open Food Facts (caché)',
            timestamp: Date.now(),
          });
          return;
        }

        // 2. Query Open Food Facts API v3 directly (no AI guessing)
        const lookup = await fetchOpenFoodFactsProduct(code);

        if (lookup.status === 'found') {
          const found = lookup.product;
          saveBarcodeCacheEntry(familyId, found);
          const outcome = await onBarcodeProductReady(found, { format: formatLabel });
          if (soundEnabledRef.current) {
            playScanBeep(outcome.action === 'incremented' ? 'increment' : 'success');
          }
          triggerFlash();
          setSessionCount((c) => c + 1);
          appendScanHistory(familyId, {
            barcode: code,
            name: outcome.itemName,
            brand: found.brand,
            presentation: found.presentation,
            format: formatLabel,
            status: outcome.action,
            timestamp: Date.now(),
          });
          onScanHistoryChanged?.();
          setBanner({
            kind: outcome.action,
            title:
              outcome.action === 'incremented'
                ? `${outcome.itemName} — Cantidad: ${outcome.qtyCount}`
                : outcome.itemName,
            subtitle:
              [found.brand, found.presentation].filter(Boolean).join(' · ') ||
              'Reconocido y agregado automáticamente',
            barcode: code,
            imageUrl: found.imageUrl,
            qtyCount: outcome.qtyCount,
            sourceLabel: 'Open Food Facts v3',
            timestamp: Date.now(),
          });
          return;
        }

        if (lookup.status === 'not_found') {
          if (soundEnabledRef.current) playScanBeep('warning');
          triggerFlash();
          setCustomName('');
          setCustomBrand('');
          setCustomPresentation('');
          setCustomCategory(SHOPPING_CATEGORIES[0]);
          setCustomPrice('');
          setNotFoundDraft({ barcode: code, format: formatLabel });
          return;
        }

        // 3. Offline or connection error -> save placeholder to list & enqueue for automatic resolution
        enqueueOfflineBarcode(familyId, code, targetListId);
        onOfflineQueueChanged?.();
        const fallbackProduct: ScannedProductInfo = {
          barcode: code,
          name: `Producto código ${code}`,
          category: SHOPPING_CATEGORIES[0],
          description: 'Pendiente de identificación cuando vuelva la conexión',
          source: 'openfoodfacts',
        };
        const outcome = await onBarcodeProductReady(fallbackProduct, { format: formatLabel });
        if (soundEnabledRef.current) {
          playScanBeep(outcome.action === 'incremented' ? 'increment' : 'warning');
        }
        triggerFlash();
        setSessionCount((c) => c + 1);
        appendScanHistory(familyId, {
          barcode: code,
          name: outcome.itemName,
          format: formatLabel,
          status: 'queued_offline',
          timestamp: Date.now(),
        });
        onScanHistoryChanged?.();
        setBanner({
          kind: 'offline',
          title:
            outcome.action === 'incremented'
              ? `${outcome.itemName} — Cantidad: ${outcome.qtyCount}`
              : `Código ${code} guardado (pendiente de red)`,
          subtitle: `${lookup.message} Se identificará automáticamente al volver la conexión.`,
          barcode: code,
          qtyCount: outcome.qtyCount,
          sourceLabel: 'Cola sin conexión',
          timestamp: Date.now(),
        });
      } catch (err) {
        if (soundEnabledRef.current) playScanBeep('warning');
        setBanner({
          kind: 'error',
          title: 'No se pudo agregar el producto escaneado',
          subtitle: err instanceof Error ? err.message : 'Intenta nuevamente.',
          barcode: code,
          timestamp: Date.now(),
        });
      } finally {
        inflightCodesRef.current.delete(code);
        setLookingUpCode((prev) => (prev === code ? null : prev));
      }
    },
    [familyId, targetListId, onBarcodeProductReady, onOfflineQueueChanged, onScanHistoryChanged]
  );

  const handleDecodedRawText = useCallback(
    (rawText: string, format?: BarcodeFormat) => {
      const clean = (rawText || '').trim();
      if (!clean) return;
      if (pausedForFormRef.current) return;

      const now = Date.now();
      const prev = lastDetectionRef.current;

      // Smart duplicate frame guard:
      // Ignore continuous frames of the exact same code while held steady (< 950ms absent and < 2600ms since trigger).
      // Moving away >= 950ms (exit/re-entry) or holding intentionally >= 2600ms allows incrementing quantity!
      if (prev.code === clean) {
        const msSinceLastFrame = now - prev.seenAt;
        const msSinceProcessed = now - prev.processedAt;
        lastDetectionRef.current.seenAt = now;
        if (msSinceLastFrame < 950 && msSinceProcessed < 2600) {
          return;
        }
      }

      lastDetectionRef.current = { code: clean, seenAt: now, processedAt: now };

      if (format === BarcodeFormat.QR_CODE) {
        const classification = classifyQrPayload(clean);
        if (classification.kind === 'product_code') {
          void processProductCode(classification.code, 'QR producto');
          return;
        }
        // Non-product QR (URL, Wi-Fi, vCard, Payment, Text) — display cleanly without modifying grocery list
        if (soundEnabledRef.current) playScanBeep('success');
        triggerFlash();
        setQrBanner(classification);
        setCopiedQr(false);
        appendScanHistory(familyId, {
          barcode: clean.slice(0, 64),
          name: classification.label,
          format: 'QR',
          status: 'qr_info',
          timestamp: Date.now(),
        });
        onScanHistoryChanged?.();
        return;
      }

      const formatLabel = formatLabelFromZxing(format);
      void processProductCode(clean, formatLabel);
    },
    [familyId, onScanHistoryChanged, processProductCode]
  );

  const startCameraSession = useCallback(
    async (preferredDeviceId?: string) => {
      stopCameraResources();
      const mySession = sessionIdRef.current;

      if (typeof window === 'undefined') return;
      if (!window.isSecureContext && window.location.hostname !== 'localhost') {
        setCameraStatus('insecure_context');
        setCameraErrorMsg(
          'El acceso a la cámara requiere HTTPS seguro. Abre la aplicación desde un enlace HTTPS.'
        );
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('no_camera');
        setCameraErrorMsg(
          'Tu navegador no permite acceso a la cámara. Puedes ingresar el código manualmente abajo.'
        );
        return;
      }

      setCameraStatus('starting');
      setCameraErrorMsg('');

      try {
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: preferredDeviceId
            ? {
                deviceId: { exact: preferredDeviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (sessionIdRef.current !== mySession) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        // Check torch availability
        try {
          setTorchSupported(BrowserCodeReader.mediaStreamIsTorchCompatible(stream));
        } catch {
          setTorchSupported(false);
        }

        // Enumerate cameras now that permissions are granted
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
          setCameras(videoInputs);
          const activeTrack = stream.getVideoTracks()[0];
          const currentId = activeTrack?.getSettings()?.deviceId;
          if (currentId) setActiveDeviceId(currentId);
        } catch {
          // ignore
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const hints = new Map<DecodeHintType, unknown>();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 140,
          delayBetweenScanSuccess: 140,
        });

        const controls = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (sessionIdRef.current !== mySession) return;
          if (result) {
            handleDecodedRawText(result.getText(), result.getBarcodeFormat());
          }
        });

        if (sessionIdRef.current !== mySession) {
          controls.stop();
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        controlsRef.current = controls;
        setCameraStatus('active');
      } catch (err) {
        if (sessionIdRef.current !== mySession) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('permission_denied');
          setCameraErrorMsg(
            'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador e intenta nuevamente.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraStatus('no_camera');
          setCameraErrorMsg(
            'No se detectó ninguna cámara disponible en este dispositivo.'
          );
        } else {
          setCameraStatus('error');
          setCameraErrorMsg(
            err instanceof Error
              ? `No se pudo iniciar la cámara: ${err.message}`
              : 'Ocurrió un error al acceder a la cámara.'
          );
        }
      }
    },
    [handleDecodedRawText, stopCameraResources]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCameraResources();
      return;
    }

    setSessionCount(0);
    setBanner(null);
    setQrBanner(null);
    setNotFoundDraft(null);
    lastDetectionRef.current = { code: '', seenAt: 0, processedAt: 0 };
    void startCameraSession();

    return () => {
      stopCameraResources();
    };
  }, [isOpen, startCameraSession, stopCameraResources]);

  const handleFinishAndClose = () => {
    stopCameraResources();
    onClose();
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const nextCamera = cameras[(currentIndex + 1) % cameras.length];
    if (nextCamera) {
      void startCameraSession(nextCamera.deviceId);
    }
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await BrowserCodeReader.mediaStreamSetTorch(track, next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSaveNotFoundProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notFoundDraft || !customName.trim()) return;
    setSavingCustom(true);
    try {
      const parsedPrice = Math.max(0, Math.round((Number(customPrice) || 0) * 100) / 100);
      const customProduct: ScannedProductInfo = {
        barcode: notFoundDraft.barcode,
        name: customName.trim().slice(0, 120),
        brand: customBrand.trim().slice(0, 80) || undefined,
        presentation: customPresentation.trim().slice(0, 80) || undefined,
        category: customCategory || SHOPPING_CATEGORIES[0],
        source: 'custom',
        ...(parsedPrice > 0 ? { lastPrice: parsedPrice } : {}),
        updatedAtMs: Date.now(),
      };

      saveBarcodeCacheEntry(familyId, customProduct);
      const outcome = await onSaveCustomBarcodeProduct(
        customProduct,
        parsedPrice > 0 ? parsedPrice : undefined
      );

      if (soundEnabledRef.current) playScanBeep('success');
      triggerFlash();
      setSessionCount((c) => c + 1);
      appendScanHistory(familyId, {
        barcode: customProduct.barcode,
        name: outcome.itemName,
        brand: customProduct.brand,
        presentation: customProduct.presentation,
        format: notFoundDraft.format,
        status: 'custom_saved',
        timestamp: Date.now(),
      });
      onScanHistoryChanged?.();

      setBanner({
        kind: 'custom_saved',
        title:
          outcome.action === 'incremented'
            ? `${outcome.itemName} — Cantidad: ${outcome.qtyCount}`
            : customProduct.name,
        subtitle:
          [customProduct.brand, customProduct.presentation].filter(Boolean).join(' · ') ||
          'Guardado en tu catálogo y agregado a la lista',
        barcode: customProduct.barcode,
        qtyCount: outcome.qtyCount,
        sourceLabel: 'Registro manual guardado',
        timestamp: Date.now(),
      });
      setNotFoundDraft(null);
    } finally {
      setSavingCustom(false);
    }
  };

  const handleManualBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    setManualCode('');
    await processProductCode(cleaned, 'Manual');
  };

  const handleCopyQr = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQr(true);
      window.setTimeout(() => setCopiedQr(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Escáner continuo de productos"
    >
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl flex flex-col max-h-[96dvh] overflow-hidden">
        {/* Top bar */}
        <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between gap-3 bg-slate-900/90">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ScanBarcode className="w-5 h-5 text-emerald-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold truncate">Escáner de Productos</h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  cameraStatus === 'active'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    cameraStatus === 'active' ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
                  }`}
                />
                {cameraStatus === 'active' ? 'Escaneo activo' : 'Cámara'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Destino: <span className="text-slate-200 font-medium">{targetListLabel}</span> · EAN-13, EAN-8, UPC y QR
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOnline && (
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-medium"
                title="Sin conexión: usará caché local y guardará códigos en cola"
              >
                <WifiOff className="w-3 h-3" />
                Sin red
              </span>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              title={soundEnabled ? 'Silenciar sonido al escanear' : 'Activar sonido al escanear'}
              aria-label="Alternar sonido"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={handleFinishAndClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              aria-label="Cerrar escáner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {/* Live Camera Viewport */}
          <div className="relative w-full aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-black border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-20'}`}
            />

            {/* Visual aiming reticle overlay */}
            {cameraStatus === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                <div
                  className={`relative w-full max-w-[280px] h-36 sm:h-40 rounded-2xl border-2 transition-all duration-200 ${
                    scanFlash
                      ? 'border-emerald-400 bg-emerald-400/15 shadow-[0_0_24px_rgba(52,211,153,0.5)]'
                      : notFoundDraft
                      ? 'border-amber-400/80 bg-amber-400/5'
                      : 'border-white/70 bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]'
                  }`}
                >
                  {/* Corner markers */}
                  <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />

                  {!notFoundDraft && (
                    <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400/80 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
                  )}
                </div>

                <p className="mt-3 px-3 py-1 rounded-full bg-slate-950/75 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
                  {notFoundDraft
                    ? 'Completa el registro rápido abajo para continuar'
                    : lookingUpCode
                    ? `Identificando código ${lookingUpCode}...`
                    : 'Apunta al código de barras o QR · Se agrega automáticamente'}
                </p>
              </div>
            )}

            {/* Camera Controls Overlay (Switch camera / Torch / Session count) */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 border border-slate-700/80 text-[11px] font-medium backdrop-blur-xs">
                <Package className="w-3.5 h-3.5 text-emerald-400" />
                <span>{sessionCount} escaneados</span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                {torchSupported && cameraStatus === 'active' && (
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    className={`p-2 rounded-full border backdrop-blur-xs transition-colors ${
                      torchOn
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-950/75 text-white border-slate-700 hover:bg-slate-900'
                    }`}
                    title={torchOn ? 'Apagar linterna' : 'Encender linterna'}
                    aria-label="Linterna"
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}
                {cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="p-2 rounded-full bg-slate-950/75 border border-slate-700 text-white hover:bg-slate-900 backdrop-blur-xs transition-colors"
                    title="Cambiar de cámara"
                    aria-label="Cambiar de cámara"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Loading / Error State Overlay */}
            {cameraStatus !== 'active' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-950/85">
                {cameraStatus === 'starting' ? (
                  <>
                    <Loader2 className="w-8 h-8 text-emerald-400 animate-spin mb-2" />
                    <p className="text-sm font-medium text-white">Iniciando cámara...</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Acepta el permiso del navegador si aparece en pantalla.
                    </p>
                  </>
                ) : (
                  <>
                    <Camera className="w-9 h-9 text-amber-400 mb-2" />
                    <p className="text-sm font-semibold text-white">
                      {cameraStatus === 'permission_denied'
                        ? 'Permiso de cámara requerido'
                        : cameraStatus === 'no_camera'
                        ? 'Sin cámara disponible'
                        : 'No se pudo activar la cámara'}
                    </p>
                    <p className="text-xs text-slate-300 mt-1 max-w-sm">{cameraErrorMsg}</p>
                    <button
                      type="button"
                      onClick={() => void startCameraSession(activeDeviceId)}
                      className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reintentar cámara
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Lookup spinner indicator */}
          {lookingUpCode && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-200">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
              <span>Consultando Open Food Facts para el código {lookingUpCode}...</span>
            </div>
          )}

          {/* PRODUCTO NO ENCONTRADO — Quick registration inside modal */}
          {notFoundDraft && (
            <form
              onSubmit={handleSaveNotFoundProduct}
              className="rounded-2xl border border-amber-500/60 bg-amber-950/30 p-3.5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold tracking-wide text-amber-300 uppercase">
                      PRODUCTO NO ENCONTRADO
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Código <span className="font-mono font-semibold text-white">{notFoundDraft.barcode}</span> ({notFoundDraft.format}). Regístralo una sola vez para guardarlo y agregarlo automáticamente:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotFoundDraft(null)}
                  className="p-1 text-slate-400 hover:text-white"
                  title="Descartar código"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Nombre del producto *"
                  className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-400"
                />
                <input
                  type="text"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="Marca (opcional)"
                  className="min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-400"
                />
                <input
                  type="text"
                  value={customPresentation}
                  onChange={(e) => setCustomPresentation(e.target.value)}
                  placeholder="Presentación (ej. 900 ml, 1 kg)"
                  className="min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-400"
                />
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs text-white"
                >
                  {SHOPPING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder={`Precio unit. ${currency} (opcional)`}
                  className="min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-400 font-mono tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNotFoundDraft(null)}
                  className="px-3 min-h-[38px] rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Omitir
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingCustom ? 'Guardando...' : 'Guardar y agregar a lista'}
                </button>
              </div>
            </form>
          )}

          {/* Non-product QR Info Card */}
          {qrBanner && (
            <div className="rounded-2xl border border-indigo-500/50 bg-indigo-950/35 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <QrCode className="w-4 h-4 text-indigo-400 shrink-0" />
                  <p className="text-xs font-semibold text-indigo-200 truncate">{qrBanner.label}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrBanner(null)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {'summary' in qrBanner && (
                <p className="text-xs text-white font-medium">{qrBanner.summary}</p>
              )}
              <p className="text-[11px] font-mono text-slate-300 break-all bg-slate-900/80 rounded-lg px-2.5 py-2 border border-slate-800">
                {qrBanner.rawText}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyQr(qrBanner.rawText)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200"
                >
                  <Copy className="w-3 h-3" />
                  {copiedQr ? 'Copiado' : 'Copiar contenido'}
                </button>
                {qrBanner.kind === 'url' && (
                  <a
                    href={qrBanner.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-medium text-white"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Abrir enlace manualmente
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Latest Recognized Product Feedback Card */}
          {banner && (
            <div
              className={`rounded-2xl border p-3 flex items-center gap-3 transition-all ${
                banner.kind === 'error'
                  ? 'border-rose-500/60 bg-rose-950/35'
                  : banner.kind === 'offline'
                  ? 'border-amber-500/50 bg-amber-950/30'
                  : 'border-emerald-500/50 bg-emerald-950/35'
              }`}
            >
              {banner.imageUrl ? (
                <img
                  src={banner.imageUrl}
                  alt={banner.title}
                  className="w-12 h-12 rounded-xl object-cover bg-white shrink-0 border border-slate-700"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                  <CheckCircle2
                    className={`w-6 h-6 ${
                      banner.kind === 'error'
                        ? 'text-rose-400'
                        : banner.kind === 'offline'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      banner.kind === 'incremented'
                        ? 'bg-indigo-500/25 text-indigo-200'
                        : banner.kind === 'offline'
                        ? 'bg-amber-500/25 text-amber-200'
                        : banner.kind === 'error'
                        ? 'bg-rose-500/25 text-rose-200'
                        : 'bg-emerald-500/25 text-emerald-200'
                    }`}
                  >
                    {banner.kind === 'incremented'
                      ? 'Cantidad actualizada'
                      : banner.kind === 'custom_saved'
                      ? 'Producto guardado'
                      : banner.kind === 'offline'
                      ? 'Guardado sin red'
                      : banner.kind === 'error'
                      ? 'Error'
                      : 'Agregado'}
                  </span>
                  {banner.sourceLabel && (
                    <span className="text-[10px] text-slate-400">{banner.sourceLabel}</span>
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate mt-0.5">{banner.title}</p>
                {banner.subtitle && (
                  <p className="text-[11px] text-slate-300 truncate">{banner.subtitle}</p>
                )}
                <p className="text-[10px] font-mono text-slate-400 mt-0.5">Cód: {banner.barcode}</p>
              </div>
            </div>
          )}

          {/* Optional manual barcode fallback */}
          <div className="pt-0.5">
            {!showManualInput ? (
              <button
                type="button"
                onClick={() => setShowManualInput(true)}
                className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200"
              >
                <Keyboard className="w-3.5 h-3.5" />
                ¿Etiqueta dañada o sin cámara? Ingresar código numérico manualmente
              </button>
            ) : (
              <form onSubmit={handleManualBarcodeSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Ej. 7790040123456"
                  className="flex-1 min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white font-mono placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="px-3 min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white border border-slate-700"
                >
                  Buscar y agregar
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualInput(false)}
                  className="p-2 text-slate-400 hover:text-white"
                  aria-label="Cerrar ingreso manual"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Bottom footer with FINALIZAR ESCANEO */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-400">
            La cámara sigue leyendo en vivo hasta que finalices.
          </p>
          <button
            type="button"
            onClick={handleFinishAndClose}
            className="px-4 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold tracking-wide shrink-0 shadow-sm"
          >
            FINALIZAR ESCANEO
          </button>
        </div>
      </div>
    </div>
  );
};
