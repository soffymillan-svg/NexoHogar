import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import { useFamilyData } from '../context/FamilyDataContext';
import { compressFileForCloud } from '../firebase';

export const DEFAULT_ATTACHMENT_ACCEPT =
  'image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';

export function extractMimeFromDataUrl(dataUrl: string): string {
  const match = dataUrl.match(/^data:([^;]+);/i);
  return (match?.[1] || '').toLowerCase();
}

interface ViewerModalProps {
  title?: string;
  url: string;
  fileName?: string;
  onClose: () => void;
}

export const AttachmentViewerModal: React.FC<ViewerModalProps> = ({
  title = 'Comprobante o archivo adjunto',
  url,
  fileName,
  onClose,
}) => {
  const mime = extractMimeFromDataUrl(url);
  const isImage = mime.startsWith('image/');
  const isPdf = mime === 'application/pdf';
  const ext = isPdf ? 'pdf' : isImage ? 'jpg' : 'archivo';
  const downloadName = fileName || `comprobante.${ext}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-3 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
            {mime && (
              <p className="text-[11px] text-slate-500 font-mono truncate">{mime}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href={url}
              download={downloadName}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isImage ? (
          <div className="rounded-xl bg-slate-100 dark:bg-slate-950 p-2 flex items-center justify-center">
            <img
              src={url}
              alt={title}
              className="max-h-[68vh] w-auto object-contain rounded-lg"
            />
          </div>
        ) : isPdf ? (
          <iframe
            src={url}
            title={title}
            className="w-full h-[68vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
          />
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-3">
            <FileText className="w-10 h-10 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Vista previa directa no disponible para este formato ({mime || 'documento'}).
            </p>
            <p className="text-xs text-slate-500">
              Descarga el archivo para abrirlo con tu visor local de oficina o sistema.
            </p>
            <a
              href={url}
              download={downloadName}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-medium"
            >
              <Download className="w-4 h-4" />
              Descargar archivo
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

interface PreviewButtonProps {
  attachmentId?: string;
  label?: string;
  title?: string;
  compact?: boolean;
}

export const AttachmentPreviewButton: React.FC<PreviewButtonProps> = ({
  attachmentId,
  label = 'Ver adjunto',
  title = 'Comprobante adjunto',
  compact = false,
}) => {
  const { getCloudAttachmentUrl } = useFamilyData();
  const [loading, setLoading] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  if (!attachmentId) return null;

  const handleOpen = async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const url = await getCloudAttachmentUrl(attachmentId);
      if (url) {
        setViewerUrl(url);
      } else {
        setNotFound(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={loading}
        title={notFound ? 'Archivo no disponible en la nube' : label}
        className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 min-h-[32px] text-[11px]' : 'px-3 min-h-[36px] text-xs'
        }`}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Eye className="w-3.5 h-3.5 accent-text" />
        )}
        <span>{notFound ? 'No hallado' : label}</span>
      </button>

      {viewerUrl && (
        <AttachmentViewerModal
          title={title}
          url={viewerUrl}
          onClose={() => setViewerUrl(null)}
        />
      )}
    </>
  );
};

interface AttachmentFieldProps {
  attachmentId?: string;
  onChange: (id: string | undefined) => void;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
  accept?: string;
}

export const AttachmentField: React.FC<AttachmentFieldProps> = ({
  attachmentId,
  onChange,
  label = 'Adjuntar comprobante / PDF / foto',
  compact = false,
  disabled = false,
  accept = DEFAULT_ATTACHMENT_ACCEPT,
}) => {
  const { uploadCloudAttachment, getCloudAttachmentUrl, deleteCloudAttachment } = useFamilyData();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileNameHint, setFileNameHint] = useState<string>('');
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    const previousAttachmentId = attachmentId;
    try {
      const comp = await compressFileForCloud(file, 1200);
      const id = await uploadCloudAttachment(file.name, comp.mimeType, comp.dataUrl);
      setFileNameHint(file.name);
      onChange(id);
      if (previousAttachmentId) {
        void deleteCloudAttachment(previousAttachmentId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el comprobante.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handlePreview = async () => {
    if (!attachmentId) return;
    const url = await getCloudAttachmentUrl(attachmentId);
    if (url) setViewerUrl(url);
  };

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        onChange={handleSelect}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => fileRef.current?.click()}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 ${
            compact ? 'px-3 min-h-[38px] text-[11px]' : 'px-3.5 min-h-[42px] text-xs font-medium'
          }`}
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
          ) : (
            <Paperclip className="w-3.5 h-3.5 accent-text" />
          )}
          <span>
            {uploading
              ? 'Subiendo...'
              : attachmentId
              ? 'Reemplazar archivo'
              : label}
          </span>
        </button>

        {attachmentId && (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-2.5 min-h-[38px] text-[11px] text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[130px] truncate">{fileNameHint || 'Adjuntado'}</span>
            <button
              type="button"
              onClick={handlePreview}
              className="p-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:text-emerald-900 dark:hover:text-white"
              title="Vista previa"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            {!disabled && (
              <button
                type="button"
                onClick={() => {
                  const toDelete = attachmentId;
                  setFileNameHint('');
                  onChange(undefined);
                  if (toDelete) {
                    void deleteCloudAttachment(toDelete);
                  }
                }}
                className="p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 hover:text-rose-600"
                title="Quitar archivo"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}

      {viewerUrl && (
        <AttachmentViewerModal
          title={fileNameHint || 'Vista previa del comprobante'}
          fileName={fileNameHint || undefined}
          url={viewerUrl}
          onClose={() => setViewerUrl(null)}
        />
      )}
    </div>
  );
};
