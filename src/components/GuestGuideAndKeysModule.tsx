import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Baby,
  Check,
  Copy,
  FileText,
  Flame,
  Info,
  KeyRound,
  MapPin,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Printer,
  Recycle,
  Search,
  ShieldAlert,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import type { HomeGuideItem } from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

const GUIDE_CATEGORIES: {
  id: HomeGuideItem['category'];
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'wifi_tech', label: 'Wi-Fi y Tecnología', icon: Wifi },
  { id: 'security_keys', label: 'Llaves y Seguridad', icon: KeyRound },
  { id: 'utilities_valves', label: 'Llaves de paso y Tableros', icon: Flame },
  { id: 'babysitter', label: 'Niñera y Chicos', icon: Baby },
  { id: 'pets_care', label: 'Cuidado de Mascotas', icon: PawPrint },
  { id: 'trash_recycling', label: 'Basura y Reciclaje', icon: Recycle },
  { id: 'general', label: 'Reglas y General', icon: Info },
];

const KEY_STATUS_META: Record<NonNullable<HomeGuideItem['keyStatus']>, { label: string; tone: string }> = {
  at_home: {
    label: 'En casa',
    tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
  },
  lent: {
    label: 'Prestada',
    tone: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
  },
  lost: {
    label: 'Extraviada',
    tone: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
  },
};

const GUIDE_TEMPLATES: Array<{
  category: HomeGuideItem['category'];
  title: string;
  location: string;
  content: string;
  includeInGuestCard: boolean;
  keyStatus?: HomeGuideItem['keyStatus'];
}> = [
  {
    category: 'utilities_valves',
    title: 'Corte general de agua, gas y electricidad',
    location: 'Pasillo lavadero / Gabinete exterior',
    content: 'Agua: llave roja bajo pileta lavadero. Gas: gabinete amarillo sobre vereda derecha. Térmica eléctrica: tablero detrás de puerta de entrada.',
    includeInGuestCard: true,
  },
  {
    category: 'wifi_tech',
    title: 'Wi-Fi Invitados y Smart TV',
    location: 'Living / Router principal',
    content: 'Red: Hogar_Invitados · Clave en etiqueta inferior del router. Para el TV presionar botón Casa en control negro.',
    includeInGuestCard: true,
  },
  {
    category: 'trash_recycling',
    title: 'Días de basura y reciclables',
    location: 'Canasto vereda frente',
    content: 'Húmedos: Lunes a Viernes 20:00 hs. Reciclables limpios y secos: Miércoles y Sábados.',
    includeInGuestCard: true,
  },
  {
    category: 'babysitter',
    title: 'Guía rápida para niñera / cuidador',
    location: 'Cocina y dormitorios',
    content: 'Merienda 17:30, baño 20:00, cena 20:45 y dormir 21:30. Alergias o medicación indicada en ficha de salud.',
    includeInGuestCard: true,
  },
  {
    category: 'pets_care',
    title: 'Rutina de alimentación y paseo mascota',
    location: 'Lavadero / Estante superior',
    content: '1 taza por la mañana (08:30) y 1 por la noche (20:30). Agua fresca siempre disponible. Correa colgada junto a la puerta.',
    includeInGuestCard: true,
  },
  {
    category: 'security_keys',
    title: 'Juego de llaves de repuesto #1 (Puerta principal)',
    location: 'Caja de llaves o familiar de confianza',
    content: 'Incluye llave de puerta blindada, portón y candado lateral.',
    includeInGuestCard: false,
    keyStatus: 'at_home',
  },
];

export const GuestGuideAndKeysModule: React.FC = () => {
  const { activeFamily, canWrite } = useApp();
  const { homeGuides, contacts, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('guest_guide');

  const [categoryFilter, setCategoryFilter] = useState<'all' | HomeGuideItem['category']>('all');
  const [onlyGuestCard, setOnlyGuestCard] = useState(false);
  const [search, setSearch] = useState('');
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state
  const [category, setCategory] = useState<HomeGuideItem['category']>('utilities_valves');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [location, setLocation] = useState('');
  const [keyHolderName, setKeyHolderName] = useState('');
  const [keyStatus, setKeyStatus] = useState<HomeGuideItem['keyStatus']>('at_home');
  const [includeInGuestCard, setIncludeInGuestCard] = useState(true);
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const emergencyContacts = useMemo(() => contacts.filter((c) => c.isEmergency), [contacts]);
  const guestCardGuides = useMemo(() => homeGuides.filter((g) => g.includeInGuestCard), [homeGuides]);

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...homeGuides]
      .filter((g) => {
        if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
        if (onlyGuestCard && !g.includeInGuestCard) return false;
        if (q) {
          const hay = `${g.title} ${g.content} ${g.location || ''} ${g.keyHolderName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  }, [homeGuides, categoryFilter, onlyGuestCard, search]);

  const keyStats = useMemo(() => {
    const keys = homeGuides.filter((g) => g.category === 'security_keys');
    return {
      total: keys.length,
      lent: keys.filter((k) => k.keyStatus === 'lent').length,
      lost: keys.filter((k) => k.keyStatus === 'lost').length,
    };
  }, [homeGuides]);

  const resetForm = () => {
    setEditingId(null);
    setCategory(categoryFilter === 'all' ? 'utilities_valves' : categoryFilter);
    setTitle('');
    setContent('');
    setLocation('');
    setKeyHolderName('');
    setKeyStatus('at_home');
    setIncludeInGuestCard(true);
    setAttachmentId(undefined);
  };

  const openEdit = (item: HomeGuideItem) => {
    setEditingId(item.id);
    setCategory(item.category);
    setTitle(item.title);
    setContent(item.content);
    setLocation(item.location || '');
    setKeyHolderName(item.keyHolderName || '');
    setKeyStatus(item.keyStatus || 'at_home');
    setIncludeInGuestCard(Boolean(item.includeInGuestCard));
    setAttachmentId(item.attachmentId);
    setShowForm(true);
  };

  const applyTemplate = (tpl: (typeof GUIDE_TEMPLATES)[number]) => {
    setEditingId(null);
    setCategory(tpl.category);
    setTitle(tpl.title);
    setLocation(tpl.location);
    setContent(tpl.content);
    setIncludeInGuestCard(tpl.includeInGuestCard);
    setKeyStatus(tpl.keyStatus || 'at_home');
    setKeyHolderName('');
    setAttachmentId(undefined);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 120);
    const cleanContent = content.trim().slice(0, 1500);
    if (!cleanTitle || !cleanContent) return;
    setSaving(true);
    try {
      const cleanLocation = location.trim().slice(0, 100);
      const cleanHolder = keyHolderName.trim().slice(0, 80);
      const isKey = category === 'security_keys';

      if (editingId) {
        await updateFamilyDoc('homeGuides', editingId, {
          category,
          title: cleanTitle,
          content: cleanContent,
          includeInGuestCard,
          location: cleanLocation ? cleanLocation : deleteField(),
          keyHolderName: cleanHolder ? cleanHolder : deleteField(),
          keyStatus: isKey ? (keyStatus || 'at_home') : deleteField(),
          attachmentId: attachmentId ? attachmentId : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'homeGuides',
          {
            category,
            title: cleanTitle,
            content: cleanContent,
            includeInGuestCard,
            ...(cleanLocation ? { location: cleanLocation } : {}),
            ...(cleanHolder ? { keyHolderName: cleanHolder } : {}),
            ...(isKey ? { keyStatus: keyStatus || 'at_home' } : {}),
            ...(attachmentId ? { attachmentId } : {}),
          },
          'guide'
        );
      }
      resetForm();
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const buildGuestCardPlainText = () => {
    const lines: string[] = [];
    lines.push(`TARJETA RÁPIDA DEL HOGAR — ${activeFamily?.name || 'Familia'}`);
    lines.push('====================================');
    if (activeFamily?.emergencyInstructions) {
      lines.push('');
      lines.push('PROTOCOLO DE EMERGENCIA:');
      lines.push(activeFamily.emergencyInstructions);
    }
    if (emergencyContacts.length > 0) {
      lines.push('');
      lines.push('CONTACTOS DE EMERGENCIA:');
      emergencyContacts.forEach((c) => {
        lines.push(`- ${c.name} (${c.specialty}): ${c.phone}`);
      });
    }
    if (guestCardGuides.length > 0) {
      lines.push('');
      lines.push('INDICACIONES DE LA CASA:');
      guestCardGuides.forEach((g) => {
        const cat = GUIDE_CATEGORIES.find((c) => c.id === g.category)?.label || g.category;
        lines.push(`\n[${cat}] ${g.title}${g.location ? ` (${g.location})` : ''}`);
        lines.push(g.content);
      });
    }
    return lines.join('\n');
  };

  const handleCopyGuestCard = () => {
    const txt = buildGuestCardPlainText();
    navigator.clipboard?.writeText(txt);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-6 h-6 accent-text shrink-0" />
            Guía del Hogar y Llaves
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Llaves de paso, Wi-Fi, reglas de la casa, copias de llaves prestadas y tarjeta rápida para invitados o niñera.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuestModal(true)}
            className="flex-1 sm:flex-none min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
          >
            <FileText className="w-4 h-4 accent-text" />
            Tarjeta Invitados / Niñera ({guestCardGuides.length})
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Nueva ficha o llave
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500">Fichas registradas</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{homeGuides.length}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500">En Tarjeta Invitados</p>
          <p className="mt-1 text-lg font-bold accent-text tabular-nums">{guestCardGuides.length}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500">Juegos de llaves</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{keyStats.total}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500">Llaves prestadas / alerta</p>
          <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {keyStats.lent} / {keyStats.lost}
          </p>
        </div>
      </div>

      {/* Quick Starter Templates when starting out */}
      {editable && (
        <div className="ui-surface-card p-3.5 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Plantillas rápidas para completar tu casa
          </p>
          <div className="flex flex-wrap gap-1.5">
            {GUIDE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3 accent-text" />
                {tpl.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="ui-surface-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 min-h-[36px] rounded-xl text-xs font-medium ${
              categoryFilter === 'all'
                ? 'accent-bg text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todas ({homeGuides.length})
          </button>
          {GUIDE_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const count = homeGuides.filter((g) => g.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 min-h-[36px] rounded-xl text-xs font-medium inline-flex items-center gap-1.5 ${
                  categoryFilter === cat.id
                    ? 'accent-bg text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar indicación, ubicación o persona con copia de llave..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyGuestCard((prev) => !prev)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
              onlyGuestCard
                ? 'accent-border accent-soft-bg accent-text'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Solo Tarjeta Invitados
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && editable && (
        <form onSubmit={handleSubmit} className="ui-surface-card ui-section-pad space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar ficha del hogar' : 'Nueva ficha o copia de llave'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HomeGuideItem['category'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {GUIDE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Título *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Llave de paso de gas / Copia abuela"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Ubicación física</label>
              <input
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Bajo mesada / Tablero entrada"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          {category === 'security_keys' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Estado de la llave</label>
                <select
                  value={keyStatus || 'at_home'}
                  onChange={(e) => setKeyStatus(e.target.value as HomeGuideItem['keyStatus'])}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="at_home">Guardada en casa</option>
                  <option value="lent">Prestada / En manos de otra persona</option>
                  <option value="lost">Extraviada / Reemplazar</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Quién la tiene / Responsable</label>
                <input
                  type="text"
                  maxLength={80}
                  value={keyHolderName}
                  onChange={(e) => setKeyHolderName(e.target.value)}
                  placeholder="Ej. Abuela Marta, Portería, Vecina Ana"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-500 mb-1">Instrucciones o detalle *</label>
            <textarea
              rows={3}
              required
              maxLength={1500}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Escribe pasos claros para cualquier integrante, niñera o invitado..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <AttachmentField
              attachmentId={attachmentId}
              onChange={setAttachmentId}
              label="Adjuntar foto de tablero / válvula / plano"
            />

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInGuestCard}
                onChange={(e) => setIncludeInGuestCard(e.target.checked)}
                className="rounded"
              />
              Incluir en Tarjeta Rápida para Invitados / Niñera
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 min-h-[42px] rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar ficha'}
            </button>
          </div>
        </form>
      )}

      {/* Cards Grid */}
      {filteredGuides.length === 0 ? (
        <div className="ui-surface-card p-8 text-center space-y-2">
          <KeyRound className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No hay fichas cargadas en esta sección
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Usa una plantilla rápida arriba para documentar llaves de corte, Wi-Fi, basura, copias de llaves o guía para niñera.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredGuides.map((g) => {
            const catMeta = GUIDE_CATEGORIES.find((c) => c.id === g.category) || GUIDE_CATEGORIES[6];
            const CatIcon = catMeta.icon;
            const kMeta = g.keyStatus ? KEY_STATUS_META[g.keyStatus] : null;
            return (
              <div key={g.id} className="ui-surface-card p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                        <CatIcon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-slate-400 block truncate">{catMeta.label}</span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{g.title}</h3>
                      </div>
                    </div>

                    {g.includeInGuestCard && (
                      <span className="px-2 py-0.5 rounded-lg border accent-border accent-soft-bg accent-text text-[10px] font-semibold shrink-0">
                        Tarjeta Invitados
                      </span>
                    )}
                  </div>

                  {g.location && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 accent-text" />
                      <span>{g.location}</span>
                    </p>
                  )}

                  {g.category === 'security_keys' && (kMeta || g.keyHolderName) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {kMeta && (
                        <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium ${kMeta.tone}`}>
                          {kMeta.label}
                        </span>
                      )}
                      {g.keyHolderName && (
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          Responsable: <strong>{g.keyHolderName}</strong>
                        </span>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {g.content}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <AttachmentPreviewButton attachmentId={g.attachmentId} label="Ver foto / plano" compact />
                    {editable && g.category === 'security_keys' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFamilyDoc('homeGuides', g.id, {
                            keyStatus: g.keyStatus === 'at_home' ? 'lent' : 'at_home',
                          })
                        }
                        className="px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {g.keyStatus === 'at_home' ? 'Marcar prestada' : 'Marcar en casa'}
                      </button>
                    )}
                  </div>

                  {editable && (
                    <div className="flex items-center gap-1 ml-auto">
                      <button
                        type="button"
                        onClick={() => openEdit(g)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteId === g.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('homeGuides', g.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-medium"
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-1 rounded-lg text-[11px] text-slate-500"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(g.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Guest / Babysitter Quick Card Modal */}
      {showGuestModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4"
          onClick={() => setShowGuestModal(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                  Hoja rápida lista para compartir o imprimir
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Tarjeta del Hogar · {activeFamily?.name || 'Familia'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuestModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyGuestCard}
                className="px-3.5 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copiedCard ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedCard ? '¡Texto copiado!' : 'Copiar texto para WhatsApp'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Imprimir / Guardar PDF
              </button>
            </div>

            {activeFamily?.emergencyInstructions && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 space-y-1">
                <p className="text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  Indicaciones de emergencia del hogar
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-300 whitespace-pre-wrap">
                  {activeFamily.emergencyInstructions}
                </p>
              </div>
            )}

            {emergencyContacts.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Phone className="w-4 h-4 accent-text" />
                  Teléfonos de emergencia y confianza
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {emergencyContacts.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {c.name} <span className="text-slate-400">({c.specialty})</span>
                      </span>
                      <a href={`tel:${c.phone}`} className="font-mono font-semibold accent-text shrink-0">
                        {c.phone}
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Fichas seleccionadas para invitados / niñera
              </p>
              {guestCardGuides.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Marca "Incluir en Tarjeta Rápida" en tus fichas de Wi-Fi, llaves de paso o niñera para verlas aquí.
                </p>
              ) : (
                <div className="space-y-2">
                  {guestCardGuides.map((g) => {
                    const cat = GUIDE_CATEGORIES.find((c) => c.id === g.category)?.label || '';
                    return (
                      <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {g.title}{' '}
                          <span className="font-normal text-slate-400">
                            · {cat}
                            {g.location ? ` · ${g.location}` : ''}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{g.content}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
