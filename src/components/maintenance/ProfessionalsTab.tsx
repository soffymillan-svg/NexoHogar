import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertCircle,
  Briefcase,
  MapPin,
  Pencil,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { formatMoney, type ProviderContact } from '../../types';
import { HOME_PROVIDER_SPECIALTIES } from './maintenanceConstants';

interface Props {
  editable: boolean;
  onNotify: (msg: string) => void;
}

interface ProviderJobSummary {
  id: string;
  date: string;
  title: string;
  kind: 'Reparación' | 'Mantenimiento' | 'Presupuesto / Gasto' | 'Nota registrada';
  cost?: number;
  statusLabel?: string;
}

export const ProfessionalsTab: React.FC<Props> = ({ editable, onNotify }) => {
  const { activeFamily } = useApp();
  const {
    contacts,
    repairs,
    homeMaintPlans,
    homeMaintExpenses,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();
  const currency = activeFamily?.currency ?? 'ARS';

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedJobsId, setExpandedJobsId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('all');
  const [onlyEmergency, setOnlyEmergency] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState<string>('Electricistas');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [lastQuoteOrWork, setLastQuoteOrWork] = useState('');
  const [notes, setNotes] = useState('');

  const specialtyOptions = useMemo(() => {
    const base = [...HOME_PROVIDER_SPECIALTIES] as string[];
    contacts.forEach((c) => {
      if (c.specialty && !base.includes(c.specialty)) base.push(c.specialty);
    });
    return base;
  }, [contacts]);

  const jobsByProvider = useMemo(() => {
    const map = new Map<string, ProviderJobSummary[]>();
    for (const c of contacts) {
      const list: ProviderJobSummary[] = [];
      const cNameNorm = c.name.trim().toLowerCase();

      for (const r of repairs) {
        const matchesId = r.providerId === c.id;
        const matchesText =
          cNameNorm.length >= 2 && (r.technician || '').toLowerCase().includes(cNameNorm);
        if (matchesId || matchesText) {
          list.push({
            id: `rep_${r.id}`,
            date: r.date,
            title: `${r.targetName}: ${r.issue}`,
            kind: 'Reparación',
            cost: r.cost || undefined,
            statusLabel: r.workDone || undefined,
          });
        }
      }

      for (const p of homeMaintPlans) {
        const matchesText =
          cNameNorm.length >= 2 && (p.providerName || '').toLowerCase().includes(cNameNorm);
        if (matchesText) {
          list.push({
            id: `plan_${p.id}`,
            date: p.lastDoneDate || p.nextDate,
            title: p.title,
            kind: 'Mantenimiento',
            cost: p.estimatedCost || undefined,
            statusLabel: p.lastDoneDate ? `Realizado ${p.lastDoneDate}` : `Programado ${p.nextDate}`,
          });
        }
      }

      for (const e of homeMaintExpenses) {
        const matchesId = e.providerId === c.id;
        const matchesText =
          cNameNorm.length >= 2 && (e.providerName || '').toLowerCase().includes(cNameNorm);
        if (matchesId || matchesText) {
          list.push({
            id: `exp_${e.id}`,
            date: e.date,
            title: e.title,
            kind: 'Presupuesto / Gasto',
            cost: e.amount,
            statusLabel: e.kind === 'quote' ? 'Presupuesto' : 'Gasto',
          });
        }
      }

      if (c.lastQuoteOrWork) {
        list.push({
          id: `note_${c.id}`,
          date: 'Referencia',
          title: c.lastQuoteOrWork,
          kind: 'Nota registrada',
        });
      }

      list.sort((a, b) => b.date.localeCompare(a.date));
      map.set(c.id, list);
    }
    return map;
  }, [contacts, repairs, homeMaintPlans, homeMaintExpenses]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => (specialtyFilter === 'all' ? true : c.specialty === specialtyFilter))
      .filter((c) => (onlyEmergency ? c.isEmergency : true))
      .filter((c) =>
        q
          ? `${c.name} ${c.specialty} ${c.phone} ${c.address || ''} ${c.lastQuoteOrWork || ''} ${c.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => Number(b.isEmergency) - Number(a.isEmergency) || a.name.localeCompare(b.name));
  }, [contacts, specialtyFilter, onlyEmergency, search]);

  const resetForm = (closePanel = false) => {
    setEditingId(null);
    setName('');
    setSpecialty('Electricistas');
    setPhone('');
    setAddress('');
    setIsEmergency(false);
    setLastQuoteOrWork('');
    setNotes('');
    if (closePanel) setShowForm(false);
  };

  const startEdit = (c: ProviderContact) => {
    setEditingId(c.id);
    setName(c.name);
    setSpecialty(c.specialty || 'Otros');
    setPhone(c.phone);
    setAddress(c.address || '');
    setIsEmergency(Boolean(c.isEmergency));
    setLastQuoteOrWork(c.lastQuoteOrWork || '');
    setNotes(c.notes || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    if (editingId) {
      await updateFamilyDoc('contacts', editingId, {
        name: name.trim().slice(0, 100),
        specialty: specialty.trim().slice(0, 80) || 'Otros',
        phone: phone.trim().slice(0, 40),
        isEmergency,
        address: address.trim() ? address.trim().slice(0, 160) : deleteField(),
        lastQuoteOrWork: lastQuoteOrWork.trim()
          ? lastQuoteOrWork.trim().slice(0, 400)
          : deleteField(),
        notes: notes.trim() ? notes.trim().slice(0, 400) : deleteField(),
      });
      onNotify(`Profesional "${name.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'contacts',
        {
          name: name.trim().slice(0, 100),
          specialty: specialty.trim().slice(0, 80) || 'Otros',
          phone: phone.trim().slice(0, 40),
          isEmergency,
          ...(address.trim() ? { address: address.trim().slice(0, 160) } : {}),
          ...(lastQuoteOrWork.trim()
            ? { lastQuoteOrWork: lastQuoteOrWork.trim().slice(0, 400) }
            : {}),
          ...(notes.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
        },
        'cnt',
        { title: `Profesional agregado: ${name.trim()}`, module: 'Mantenimiento' }
      );
      onNotify(`Profesional "${name.trim()}" guardado en agenda.`);
    }
    resetForm(true);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Profesionales y Proveedores del Hogar
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Agenda técnica compartida con contacto directo, guardias 24h e historial de trabajos realizados.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) resetForm(true);
              else {
                resetForm(false);
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showForm && !editingId ? 'Cerrar ficha' : 'Agregar profesional'}
          </button>
        )}
      </div>

      {/* Create / Edit Form */}
      {editable && (showForm || Boolean(editingId)) && (
        <form
          onSubmit={handleSave}
          className="ui-surface-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar profesional o proveedor' : 'Nuevo profesional o proveedor'}
            </h3>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre o empresa *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Carlos Gómez / Service Norte"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Especialidad *</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {specialtyOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Teléfono / WhatsApp *</label>
              <input
                type="tel"
                required
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. +54 9 11 5555-1234"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Dirección o zona</label>
              <input
                type="text"
                maxLength={160}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, barrio o taller"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">
                Trabajos realizados / referencia de último presupuesto
              </label>
              <input
                type="text"
                maxLength={400}
                value={lastQuoteOrWork}
                onChange={(e) => setLastQuoteOrWork(e.target.value)}
                placeholder="Ej. Cambio de tablero principal y cableado cocina"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Observaciones</label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Horarios, matrícula, garantía de mano de obra..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
              className="rounded border-slate-300"
            />
            Atiende urgencias / guardia 24 horas
          </label>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold"
            >
              {editingId ? 'Guardar cambios' : 'Guardar profesional'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, rubro, teléfono, zona u observaciones..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todas las especialidades ({contacts.length})</option>
          {specialtyOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOnlyEmergency((v) => !v)}
          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
            onlyEmergency
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
          }`}
        >
          Solo urgencias 24h
        </button>
      </div>

      {/* Professionals List */}
      {filteredContacts.length === 0 ? (
        <div className="ui-surface-card rounded-2xl p-8 text-center text-sm text-slate-500">
          No hay profesionales registrados que coincidan con el filtro actual.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredContacts.map((c) => {
            const jobs = jobsByProvider.get(c.id) || [];
            const isExpanded = expandedJobsId === c.id;
            const totalSpentWithProvider = jobs.reduce((s, j) => s + (j.cost || 0), 0);

            return (
              <div key={c.id} className="ui-surface-card rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {c.name}
                        </h3>
                        {c.isEmergency && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            <AlertCircle className="w-3 h-3" /> Urgencias 24h
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium accent-text">{c.specialty}</p>
                    </div>

                    <a
                      href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 tabular-nums"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      {c.phone}
                    </a>
                  </div>

                  {c.address && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {c.address}
                    </p>
                  )}

                  {c.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {c.notes}
                    </p>
                  )}

                  {/* Linked Work History Summary */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 flex items-center gap-1.5 tabular-nums">
                        <Briefcase className="w-3.5 h-3.5" />
                        {jobs.length} trabajo(s) / registro(s)
                        {totalSpentWithProvider > 0 && (
                          <> · {formatMoney(totalSpentWithProvider, currency)}</>
                        )}
                      </span>
                      {jobs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedJobsId(isExpanded ? null : c.id)}
                          className="text-xs font-semibold accent-text hover:underline"
                        >
                          {isExpanded ? 'Ocultar trabajos' : 'Ver trabajos'}
                        </button>
                      )}
                    </div>

                    {isExpanded && jobs.length > 0 && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50 dark:bg-slate-950/60 rounded-xl px-3">
                        {jobs.map((job) => (
                          <div key={job.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-100">
                                {job.title}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {job.date} · {job.kind}
                                {job.statusLabel ? ` · ${job.statusLabel}` : ''}
                              </p>
                            </div>
                            {job.cost !== undefined && job.cost > 0 && (
                              <span className="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                                {formatMoney(job.cost, currency)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {editable && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                    {confirmDeleteId === c.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          ¿Eliminar?
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteFamilyDoc('contacts', c.id);
                            setConfirmDeleteId(null);
                            onNotify(`Profesional "${c.name}" eliminado.`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Eliminar
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
