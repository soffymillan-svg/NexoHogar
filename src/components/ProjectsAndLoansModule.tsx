import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Hammer,
  Kanban,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type HomeProject,
  type ToolLoan,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function diffDaysISO(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const tMs = Date.UTC(ty || 1970, (tm || 1) - 1, td || 1);
  const bMs = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((tMs - bMs) / 86400000);
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const lines = rows.map((row) =>
    row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
  );
  const blob = new Blob([`\ufeff${[headers.join(','), ...lines].join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface ProjectChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

const PROJECT_CATEGORIES = [
  'Remodelación',
  'Pintura',
  'Mantenimiento mayor',
  'Jardín / Exterior',
  'Construcción / Ampliación',
  'Mejora de instalaciones',
];

const PROJECT_STATUS_LABELS: Record<HomeProject['status'], string> = {
  planned: 'Planificado',
  in_progress: 'En curso',
  completed: 'Completado',
};

const PROJECT_TEMPLATES: {
  id: string;
  label: string;
  title: string;
  category: string;
  suggestedBudget: number;
  materials: string;
  subtasks: string[];
}[] = [
  {
    id: 'paint',
    label: 'Pintura de ambiente',
    title: 'Pintar habitación / living',
    category: 'Pintura',
    suggestedBudget: 45000,
    materials: 'Pintura látex, fijador, rodillo, pincel, cinta de enmascarar, lija fina',
    subtasks: ['Mover muebles y cubrir pisos', 'Lijar y aplicar enduido', 'Aplicar 2 manos de pintura', 'Retirar cinta y limpiar'],
  },
  {
    id: 'bath_kitchen',
    label: 'Grifería y sellado',
    title: 'Renovación de grifería y sellado',
    category: 'Remodelación',
    suggestedBudget: 85000,
    materials: 'Grifería nueva, teflón, silicona antihongos, flexibles',
    subtasks: ['Cortar llave de paso', 'Retirar grifería anterior', 'Instalar nueva y verificar pérdidas', 'Sellar juntas con silicona'],
  },
  {
    id: 'roof',
    label: 'Impermeabilizar techo',
    title: 'Impermeabilizar techo y canaletas',
    category: 'Construcción / Ampliación',
    suggestedBudget: 120000,
    materials: 'Membrana líquida, venda geotextil, sellador poliuretánico',
    subtasks: ['Limpiar hojas y polvo', 'Sellar grietas y uniones', 'Aplicar primera mano diluida', 'Aplicar 2 manos finales cruzadas'],
  },
  {
    id: 'led',
    label: 'Iluminación LED',
    title: 'Actualizar luminarias a LED',
    category: 'Mejora de instalaciones',
    suggestedBudget: 35000,
    materials: 'Plafones LED, cinta aisladora, borneras, tarugos y tornillos',
    subtasks: ['Cortar disyuntor general', 'Retirar artefactos antiguos', 'Conectar y fijar luminarias LED', 'Probar encendido y limpieza'],
  },
  {
    id: 'pergola',
    label: 'Pérgola / Deck patio',
    title: 'Armar pérgola o deck de madera',
    category: 'Jardín / Exterior',
    suggestedBudget: 160000,
    materials: 'Tirantes de madera, protector lasur, escuadras metálicas, tirafondos',
    subtasks: ['Nivelar y marcar bases', 'Aplicar protector a la madera', 'Fijar estructura principal', 'Terminaciones y limpieza'],
  },
  {
    id: 'shelving',
    label: 'Organizador / Estantería',
    title: 'Instalar estanterías y guardado',
    category: 'Remodelación',
    suggestedBudget: 50000,
    materials: 'Estantes de melamina o madera, ménsulas, tarugos del 8, tornillos',
    subtasks: ['Medir y marcar nivel', 'Perforar y colocar tarugos', 'Fijar ménsulas y estantes', 'Ordenar objetos'],
  },
];

function parseProjectChecklist(jsonStr?: string): ProjectChecklistItem[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is ProjectChecklistItem =>
        Boolean(x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.done === 'boolean')
    );
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/*                               PROJECTS PANEL                               */
/* -------------------------------------------------------------------------- */

const ProjectsPanel: React.FC = () => {
  const { activeFamily, authUser, currentMember, members, canWrite } = useApp();
  const {
    projects,
    shoppingLists,
    shoppingItems,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
  } = useFamilyData();

  const currency = activeFamily?.currency ?? 'ARS';
  const today = todayISO();
  const editable = canWrite('projects');
  const canSyncFinances = canWrite('finances');
  const canSyncShopping = canWrite('shopping');
  const canSyncCalendar = canWrite('calendar');
  const canSyncChores = canWrite('chores');

  const [showForm, setShowForm] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'board'>('cards');
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState('Remodelación');
  const [pBudget, setPBudget] = useState('');
  const [pSpent, setPSpent] = useState('0');
  const [pProgress, setPProgress] = useState('0');
  const [pStatus, setPStatus] = useState<HomeProject['status']>('planned');
  const [pAssignee, setPAssignee] = useState(currentMember?.displayName || 'Familia');
  const [pStartDate, setPStartDate] = useState(today);
  const [pTargetDate, setPTargetDate] = useState('');
  const [pMaterials, setPMaterials] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pStarterChecklist, setPStarterChecklist] = useState<ProjectChecklistItem[]>([]);
  const [pAttachmentId, setPAttachmentId] = useState<string | undefined>(undefined);

  const [projFilter, setProjFilter] = useState<'all' | HomeProject['status']>('all');
  const [projSearch, setProjSearch] = useState('');
  const [projMsg, setProjMsg] = useState<string | null>(null);

  const [addingExpenseId, setAddingExpenseId] = useState<string | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [syncExpenseFinances, setSyncExpenseFinances] = useState(true);
  const [newSubtaskDraft, setNewSubtaskDraft] = useState<Record<string, string>>({});

  const resetProjForm = (closePanel = false) => {
    setEditingProjId(null);
    setPTitle('');
    setPCat('Remodelación');
    setPBudget('');
    setPSpent('0');
    setPProgress('0');
    setPStatus('planned');
    setPAssignee(currentMember?.displayName || 'Familia');
    setPStartDate(today);
    setPTargetDate('');
    setPMaterials('');
    setPNotes('');
    setPStarterChecklist([]);
    setPAttachmentId(undefined);
    if (closePanel) setShowForm(false);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    const budget = Math.max(0, Number(pBudget) || 0);
    const spent = Math.max(0, Number(pSpent) || 0);
    const prog = Math.min(100, Math.max(0, Math.round(Number(pProgress) || 0)));
    const finalStatus: HomeProject['status'] = prog === 100 ? 'completed' : pStatus;

    if (editingProjId) {
      await updateFamilyDoc('projects', editingProjId, {
        title: pTitle.trim().slice(0, 120),
        category: pCat.slice(0, 60),
        budget,
        spent,
        progressPercent: prog,
        status: finalStatus,
        assigneeName: pAssignee ? pAssignee.slice(0, 80) : deleteField(),
        startDate: pStartDate ? pStartDate : deleteField(),
        targetDate: pTargetDate ? pTargetDate : deleteField(),
        materials: pMaterials.trim() ? pMaterials.trim().slice(0, 600) : deleteField(),
        notes: pNotes.trim() ? pNotes.trim().slice(0, 500) : deleteField(),
        attachmentId: pAttachmentId ? pAttachmentId : deleteField(),
      });
      setProjMsg(`Proyecto "${pTitle.trim()}" actualizado.`);
    } else {
      const checklistStr = pStarterChecklist.length > 0 ? JSON.stringify(pStarterChecklist).slice(0, 2000) : '';
      await createFamilyDoc(
        'projects',
        {
          title: pTitle.trim().slice(0, 120),
          category: pCat.slice(0, 60),
          budget,
          spent,
          progressPercent: prog,
          status: finalStatus,
          ...(pAssignee ? { assigneeName: pAssignee.slice(0, 80) } : {}),
          ...(pStartDate ? { startDate: pStartDate } : {}),
          ...(pTargetDate ? { targetDate: pTargetDate } : {}),
          ...(pMaterials.trim() ? { materials: pMaterials.trim().slice(0, 600) } : {}),
          ...(checklistStr ? { checklistJson: checklistStr } : {}),
          ...(pAttachmentId ? { attachmentId: pAttachmentId } : {}),
          ...(pNotes.trim() ? { notes: pNotes.trim().slice(0, 500) } : {}),
        },
        'prj',
        { title: `Proyecto: ${pTitle.trim()}`, module: 'Proyectos' }
      );
      setProjMsg(`Proyecto "${pTitle.trim()}" creado.`);
    }
    resetProjForm(true);
  };

  const applyTemplate = (tpl: (typeof PROJECT_TEMPLATES)[number]) => {
    setEditingProjId(null);
    setPTitle(tpl.title);
    setPCat(tpl.category);
    setPBudget(String(tpl.suggestedBudget));
    setPMaterials(tpl.materials);
    setPStarterChecklist(
      tpl.subtasks.map((txt, idx) => ({ id: `tpl_${Date.now()}_${idx}`, text: txt, done: false }))
    );
    setShowForm(true);
    setProjMsg(`Plantilla "${tpl.label}" cargada con ${tpl.subtasks.length} etapas.`);
  };

  const saveChecklist = async (project: HomeProject, nextList: ProjectChecklistItem[]) => {
    const serialized = JSON.stringify(nextList);
    if (serialized.length > 1950) {
      setProjMsg('La lista de subtareas alcanzó el tamaño máximo permitido.');
      return;
    }
    const doneCount = nextList.filter((x) => x.done).length;
    const autoProgress = nextList.length > 0 ? Math.round((doneCount / nextList.length) * 100) : project.progressPercent;
    const autoStatus: HomeProject['status'] =
      autoProgress === 100
        ? 'completed'
        : autoProgress > 0 && project.status === 'planned'
        ? 'in_progress'
        : project.status;
    await updateFamilyDoc('projects', project.id, {
      checklistJson: nextList.length > 0 ? serialized : deleteField(),
      progressPercent: autoProgress,
      status: autoStatus,
    });
  };

  const handleDuplicateProject = async (p: HomeProject) => {
    await createFamilyDoc(
      'projects',
      {
        title: `${p.title} (copia)`.slice(0, 120),
        category: p.category,
        budget: p.budget,
        spent: 0,
        progressPercent: 0,
        status: 'planned',
        ...(p.assigneeName ? { assigneeName: p.assigneeName } : {}),
        startDate: today,
        ...(p.materials ? { materials: p.materials } : {}),
        ...(p.checklistJson
          ? {
              checklistJson: JSON.stringify(
                parseProjectChecklist(p.checklistJson).map((item) => ({ ...item, done: false }))
              ).slice(0, 2000),
            }
          : {}),
        ...(p.notes ? { notes: p.notes } : {}),
      },
      'prj'
    );
    setProjMsg(`Proyecto "${p.title}" duplicado como planificado.`);
  };

  const handleSendSubtaskToChores = async (p: HomeProject, subtask: ProjectChecklistItem) => {
    if (!canSyncChores) return;
    await createFamilyDoc(
      'tasks',
      {
        area: 'home',
        title: `${p.title}: ${subtask.text}`.slice(0, 140),
        category: 'Proyectos',
        assigneeName: p.assigneeName || currentMember?.displayName || 'Familia',
        dueDate: p.targetDate || today,
        dueTime: '10:00',
        frequency: 'once',
        estimatedMinutes: 60,
        priority: 'medium',
        status: 'pending',
        notes: `Etapa de proyecto "${p.title}"`.slice(0, 400),
      },
      'tsk'
    );
    setProjMsg(`Etapa "${subtask.text}" enviada a Organización del Hogar.`);
  };

  const handleSendMaterialsToShopping = async (p: HomeProject) => {
    if (!p.materials?.trim() || !canSyncShopping) return;
    const tokens = p.materials
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    if (tokens.length === 0) return;

    const existingPendingNames = new Set(
      shoppingItems
        .filter((it) => !it.checked)
        .map((it) => it.name.trim().toLowerCase())
    );
    const defaultListId =
      shoppingLists.find((l) => l.scope === 'shared')?.id ||
      shoppingLists[0]?.id ||
      `lst_${activeFamily?.id || 'main'}`;

    let added = 0;
    let skipped = 0;
    for (const item of tokens) {
      if (existingPendingNames.has(item.toLowerCase())) {
        skipped++;
        continue;
      }
      await createFamilyDoc(
        'shoppingItems',
        {
          listId: defaultListId,
          name: item.slice(0, 120),
          quantity: '1 unid.',
          estimatedPrice: 0,
          category: 'Ferretería',
          checked: false,
          assigneeName: p.assigneeName || currentMember?.displayName || 'Familia',
        },
        'shp'
      );
      existingPendingNames.add(item.toLowerCase());
      added++;
    }
    setProjMsg(
      added > 0
        ? `${added} material(es) de "${p.title}" agregados a Compras${skipped > 0 ? ` (${skipped} ya estaban pendientes)` : ''}.`
        : `Todos los materiales de "${p.title}" ya figuran pendientes en Compras.`
    );
  };

  const projKpis = useMemo(() => {
    const active = projects.filter((p) => p.status !== 'completed');
    const totalBudget = projects.reduce((s, p) => s + p.budget, 0);
    const totalSpent = projects.reduce((s, p) => s + p.spent, 0);
    const avgProgress =
      projects.length > 0 ? Math.round(projects.reduce((s, p) => s + p.progressPercent, 0) / projects.length) : 0;
    const nextDeadline =
      active
        .filter((p) => p.targetDate)
        .sort((a, b) => (a.targetDate || '').localeCompare(b.targetDate || ''))[0] || null;
    return {
      activeCount: active.length,
      completedCount: projects.length - active.length,
      totalBudget,
      totalSpent,
      avgProgress,
      nextDeadline,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = projSearch.trim().toLowerCase();
    return projects
      .filter((p) => (viewMode === 'board' || projFilter === 'all' ? true : p.status === projFilter))
      .filter((p) =>
        q
          ? `${p.title} ${p.category} ${p.assigneeName || ''} ${p.materials || ''} ${p.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0));
  }, [projects, projFilter, projSearch, viewMode]);

  const renderProjectCard = (p: HomeProject) => {
    const checklist = parseProjectChecklist(p.checklistJson);
    const doneTasks = checklist.filter((c) => c.done).length;
    const nextPendingSubtask = checklist.find((c) => !c.done) || null;
    const budgetRatio = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
    const overBudget = p.budget > 0 && p.spent > p.budget;
    const daysToTarget = p.targetDate ? diffDaysISO(p.targetDate, today) : null;

    return (
      <div
        key={p.id}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {p.category}
              {p.assigneeName ? ` · ${p.assigneeName}` : ''}
              {p.targetDate ? ` · Meta ${p.targetDate}` : ''}
              {daysToTarget !== null && p.status !== 'completed' && (
                <span className={daysToTarget < 0 ? ' text-rose-600 dark:text-rose-400 font-medium' : ''}>
                  {daysToTarget < 0 ? ` (${Math.abs(daysToTarget)}d atraso)` : ` (${daysToTarget}d)`}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`text-xs font-medium mr-1 ${
                p.status === 'completed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : p.status === 'in_progress'
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500'
              }`}
            >
              {PROJECT_STATUS_LABELS[p.status]}
            </span>
            {editable && (
              <>
                <button
                  type="button"
                  onClick={() => handleDuplicateProject(p)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                  title="Duplicar proyecto"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProjId(p.id);
                    setPTitle(p.title);
                    setPCat(p.category);
                    setPBudget(String(p.budget));
                    setPSpent(String(p.spent));
                    setPProgress(String(p.progressPercent));
                    setPStatus(p.status);
                    setPAssignee(p.assigneeName || 'Familia');
                    setPStartDate(p.startDate || today);
                    setPTargetDate(p.targetDate || '');
                    setPMaterials(p.materials || '');
                    setPNotes(p.notes || '');
                    setPAttachmentId(p.attachmentId);
                    setShowForm(true);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
                  title="Editar proyecto"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingProjId === p.id) resetProjForm(true);
                    deleteFamilyDoc('projects', p.id);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                  title="Eliminar proyecto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Budget and Progress bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Avance general</span>
              <span className="font-mono font-semibold accent-text tabular-nums">{p.progressPercent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full accent-bg transition-all" style={{ width: `${p.progressPercent}%` }} />
            </div>
            {editable && (
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={p.progressPercent}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  updateFamilyDoc('projects', p.id, {
                    progressPercent: pct,
                    status: pct === 100 ? 'completed' : pct === 0 ? 'planned' : 'in_progress',
                  });
                }}
                className="w-full accent-teal-600 cursor-pointer"
                aria-label={`Avance de ${p.title}`}
              />
            )}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Ejecución presupuestaria</span>
              <span className={`font-mono font-semibold tabular-nums ${overBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                {formatMoney(p.spent, currency)} / {formatMoney(p.budget, currency)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all ${overBudget ? 'bg-rose-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(100, budgetRatio)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {overBudget
                ? `Excedido por ${formatMoney(p.spent - p.budget, currency)}`
                : p.budget > 0
                ? `Disponible ${formatMoney(p.budget - p.spent, currency)} (${budgetRatio}%)`
                : 'Sin tope de presupuesto'}
            </p>
          </div>
        </div>

        {/* Subtask Checklist */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5 accent-text" />
              Etapas ({doneTasks}/{checklist.length})
            </span>
            {editable && canSyncChores && nextPendingSubtask && (
              <button
                type="button"
                onClick={() => handleSendSubtaskToChores(p, nextPendingSubtask)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 whitespace-nowrap"
                title={`Crear tarea en Hogar: ${nextPendingSubtask.text}`}
              >
                <Plus className="w-3 h-3" />
                Siguiente a Hogar
              </button>
            )}
          </div>

          {checklist.length > 0 && (
            <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={item.done}
                      disabled={!editable}
                      onChange={() =>
                        saveChecklist(
                          p,
                          checklist.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                        )
                      }
                      className="rounded border-slate-300"
                    />
                    <span className={item.done ? 'line-through text-slate-400 truncate' : 'text-slate-700 dark:text-slate-300 truncate'}>
                      {item.text}
                    </span>
                  </label>
                  {editable && (
                    <button
                      type="button"
                      onClick={() =>
                        saveChecklist(
                          p,
                          checklist.filter((x) => x.id !== item.id)
                        )
                      }
                      className="p-0.5 text-slate-400 hover:text-rose-500"
                      title="Quitar etapa"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {editable && (
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={80}
                value={newSubtaskDraft[p.id] || ''}
                onChange={(e) => setNewSubtaskDraft((prev) => ({ ...prev, [p.id]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const txt = (newSubtaskDraft[p.id] || '').trim();
                    if (!txt) return;
                    saveChecklist(p, [...checklist, { id: `st_${Date.now()}`, text: txt, done: false }]);
                    setNewSubtaskDraft((prev) => ({ ...prev, [p.id]: '' }));
                  }
                }}
                placeholder="Agregar nueva etapa..."
                className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const txt = (newSubtaskDraft[p.id] || '').trim();
                  if (!txt) return;
                  saveChecklist(p, [...checklist, { id: `st_${Date.now()}`, text: txt, done: false }]);
                  setNewSubtaskDraft((prev) => ({ ...prev, [p.id]: '' }));
                }}
                className="px-2.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                + Etapa
              </button>
            </div>
          )}
        </div>

        {p.materials && (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            <strong className="text-slate-700 dark:text-slate-300">Materiales:</strong> {p.materials}
          </p>
        )}
        {p.notes && <p className="text-xs text-slate-500">{p.notes}</p>}

        {/* Quick Expense Form */}
        {addingExpenseId === p.id && editable && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder={`Monto gastado (${currency})`}
                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs tabular-nums"
              />
              <input
                type="text"
                maxLength={100}
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                placeholder="Detalle (pintura, mano de obra...)"
                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {canSyncFinances && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncExpenseFinances}
                    onChange={(e) => setSyncExpenseFinances(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Registrar en Finanzas
                </label>
              )}
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    setAddingExpenseId(null);
                    setExpenseAmount('');
                    setExpenseNote('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const addVal = Math.max(0, Number(expenseAmount) || 0);
                    if (addVal <= 0) return;
                    const newSpent = p.spent + addVal;
                    await updateFamilyDoc('projects', p.id, {
                      spent: newSpent,
                      ...(p.status === 'planned' ? { status: 'in_progress' } : {}),
                    });
                    if (syncExpenseFinances && canSyncFinances) {
                      await createFamilyDoc(
                        'transactions',
                        {
                          type: 'extraordinary_expense',
                          amount: addVal,
                          currency,
                          category: 'Remodelaciones',
                          description: `${p.title}${expenseNote.trim() ? `: ${expenseNote.trim()}` : ''}`.slice(0, 120),
                          date: today,
                          time: nowTimeHHMM(),
                          paymentMethod: 'Efectivo / Débito',
                          memberUid: authUser?.uid || 'member',
                          memberName: currentMember?.displayName || 'Integrante',
                          status: 'paid',
                        },
                        'tx'
                      );
                    }
                    setProjMsg(`Se sumaron ${formatMoney(addVal, currency)} a "${p.title}".`);
                    setAddingExpenseId(null);
                    setExpenseAmount('');
                    setExpenseNote('');
                  }}
                  className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold"
                >
                  Guardar gasto
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <AttachmentPreviewButton
              attachmentId={p.attachmentId}
              label="Plano / Presup."
              title={`Proyecto · ${p.title}`}
              compact
            />
            {editable && (
              <button
                type="button"
                onClick={() => {
                  setAddingExpenseId(addingExpenseId === p.id ? null : p.id);
                  setExpenseAmount('');
                  setExpenseNote('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3 h-3 accent-text" />
                Sumar gasto
              </button>
            )}
            {editable && canSyncShopping && p.materials && (
              <button
                type="button"
                onClick={() => handleSendMaterialsToShopping(p)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ShoppingCart className="w-3 h-3 text-teal-600" />
                A Compras
              </button>
            )}
            {canSyncCalendar && p.targetDate && (
              <button
                type="button"
                onClick={async () => {
                  await createFamilyDoc(
                    'events',
                    {
                      title: `Meta proyecto: ${p.title}`.slice(0, 140),
                      category: 'errand',
                      date: p.targetDate!,
                      time: '10:00',
                      assigneeName: p.assigneeName || 'Familia',
                      reminderLabel: '3 días antes',
                      notes: `Presupuesto ${formatMoney(p.budget, currency)}`.slice(0, 400),
                    },
                    'evt'
                  );
                  setProjMsg(`Meta de "${p.title}" agendada en Calendario (${p.targetDate}).`);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                title="Agendar meta en Calendario"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {editable && (
            <select
              aria-label={`Estado proyecto ${p.title}`}
              value={p.status}
              onChange={(e) => {
                const st = e.target.value as HomeProject['status'];
                updateFamilyDoc('projects', p.id, {
                  status: st,
                  ...(st === 'completed' ? { progressPercent: 100 } : {}),
                });
              }}
              className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
            >
              <option value="planned">Planificado</option>
              <option value="in_progress">En curso</option>
              <option value="completed">Completado</option>
            </select>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Proyectos y Mejoras del Hogar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Remodelaciones, etapas accionables, presupuesto vs. gasto real y sincronización con Compras y Tareas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={projects.length === 0}
            onClick={() =>
              downloadCsvFile(
                `proyectos_hogar_${today}.csv`,
                ['Proyecto', 'Categoría', 'Responsable', 'Presupuesto', 'Invertido', 'Avance %', 'Estado', 'Inicio', 'Meta', 'Materiales'],
                projects.map((p) => [
                  p.title,
                  p.category,
                  p.assigneeName || '',
                  p.budget,
                  p.spent,
                  p.progressPercent,
                  PROJECT_STATUS_LABELS[p.status],
                  p.startDate || '',
                  p.targetDate || '',
                  p.materials || '',
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => {
                if (editingProjId) resetProjForm(true);
                else setShowForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showForm && !editingProjId ? 'Cerrar formulario' : 'Nuevo proyecto'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Proyectos activos</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">{projKpis.activeCount}</p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{projKpis.completedCount} completados</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Avance promedio</p>
          <p className="mt-1 text-xl font-bold accent-text tabular-nums">{projKpis.avgProgress}%</p>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full accent-bg" style={{ width: `${projKpis.avgProgress}%` }} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Presupuesto / Invertido</p>
          <p className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums truncate">
            {formatMoney(projKpis.totalSpent, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            de {formatMoney(projKpis.totalBudget, currency)} estimados
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Próxima meta</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
            {projKpis.nextDeadline ? projKpis.nextDeadline.title : 'Sin fecha definida'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {projKpis.nextDeadline?.targetDate || 'Agrega fechas objetivo'}
          </p>
        </div>
      </div>

      {projMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{projMsg}</span>
          <button type="button" onClick={() => setProjMsg(null)} className="p-0.5 text-teal-600 dark:text-teal-300">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Creation / Edit Form */}
      {editable && (showForm || Boolean(editingProjId)) && (
        <form onSubmit={handleSaveProject} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingProjId ? 'Editar proyecto del hogar' : 'Crear nuevo proyecto o mejora'}
            </h2>
            <button
              type="button"
              onClick={() => resetProjForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingProjId && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Plantillas listas:</span>
              {PROJECT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Nombre del proyecto</label>
              <input
                type="text"
                required
                maxLength={120}
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="Ej. Pintura cocina, Mueble lavadero..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={pCat}
                onChange={(e) => setPCat(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Responsable</label>
              <select
                value={pAssignee}
                onChange={(e) => setPAssignee(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="Familia">Todos / Familia</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Presupuesto ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={pBudget}
                onChange={(e) => setPBudget(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Gastado actual ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={pSpent}
                onChange={(e) => setPSpent(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Avance % y estado</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pProgress}
                  onChange={(e) => setPProgress(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums"
                />
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as HomeProject['status'])}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                >
                  <option value="planned">Planificado</option>
                  <option value="in_progress">En curso</option>
                  <option value="completed">Completado</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Inicio / Fecha meta</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={pStartDate}
                  onChange={(e) => setPStartDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs tabular-nums"
                />
                <input
                  type="date"
                  value={pTargetDate}
                  onChange={(e) => setPTargetDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Lista de materiales (separados por coma)</label>
              <input
                type="text"
                maxLength={600}
                value={pMaterials}
                onChange={(e) => setPMaterials(e.target.value)}
                placeholder="Pintura, rodillo, cinta, tornillos..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Notas y medidas</label>
              <input
                type="text"
                maxLength={500}
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Medidas de pared, presupuesto del pintor, referencias..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <AttachmentField
                attachmentId={pAttachmentId}
                onChange={setPAttachmentId}
                label="Plano, boceto o presupuesto PDF"
                compact
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => resetProjForm(true)}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Hammer className="w-4 h-4" />
              {editingProjId ? 'Guardar cambios' : 'Crear proyecto'}
            </button>
          </div>
        </form>
      )}

      {/* Workspace Controls & View Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'cards' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Tarjetas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'board' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                Tablero por estado
              </button>
            </div>

            {viewMode === 'cards' && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    ['all', 'Todos'],
                    ['planned', 'Planificados'],
                    ['in_progress', 'En curso'],
                    ['completed', 'Completados'],
                  ] as const
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setProjFilter(fid)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                      projFilter === fid ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={projSearch}
              onChange={(e) => setProjSearch(e.target.value)}
              placeholder="Buscar proyecto, categoría o material..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            No hay proyectos que coincidan con el filtro actual.
          </p>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{filteredProjects.map(renderProjectCard)}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(
              [
                { status: 'planned', title: 'Planificados', tone: 'text-slate-700 dark:text-slate-200' },
                { status: 'in_progress', title: 'En curso', tone: 'text-teal-600 dark:text-teal-400' },
                { status: 'completed', title: 'Completados', tone: 'text-emerald-600 dark:text-emerald-400' },
              ] as const
            ).map((col) => {
              const colProjects = filteredProjects.filter((p) => p.status === col.status);
              return (
                <div
                  key={col.status}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3 space-y-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <h3 className={`text-xs font-bold uppercase tracking-wider ${col.tone}`}>{col.title}</h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">{colProjects.length}</span>
                  </div>
                  <div className="space-y-3">
                    {colProjects.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{p.title}</p>
                          <span className="font-mono text-[11px] font-semibold accent-text tabular-nums">{p.progressPercent}%</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {p.category} · {formatMoney(p.spent, currency)} / {formatMoney(p.budget, currency)}
                        </p>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full accent-bg" style={{ width: `${p.progressPercent}%` }} />
                        </div>
                        {editable && (
                          <div className="flex items-center justify-between gap-1.5 pt-1">
                            <select
                              aria-label={`Mover ${p.title}`}
                              value={p.status}
                              onChange={(e) => {
                                const st = e.target.value as HomeProject['status'];
                                updateFamilyDoc('projects', p.id, {
                                  status: st,
                                  ...(st === 'completed' ? { progressPercent: 100 } : {}),
                                });
                              }}
                              className="min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                            >
                              <option value="planned">Planificado</option>
                              <option value="in_progress">En curso</option>
                              <option value="completed">Completado</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProjId(p.id);
                                setPTitle(p.title);
                                setPCat(p.category);
                                setPBudget(String(p.budget));
                                setPSpent(String(p.spent));
                                setPProgress(String(p.progressPercent));
                                setPStatus(p.status);
                                setPAssignee(p.assigneeName || 'Familia');
                                setPStartDate(p.startDate || today);
                                setPTargetDate(p.targetDate || '');
                                setPMaterials(p.materials || '');
                                setPNotes(p.notes || '');
                                setPAttachmentId(p.attachmentId);
                                setShowForm(true);
                              }}
                              className="p-1 text-slate-400 hover:text-teal-600"
                              title="Editar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                    {colProjects.length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-4">Sin proyectos</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                                 LOANS PANEL                                */
/* -------------------------------------------------------------------------- */

const LOAN_CATEGORIES = [
  'Herramienta eléctrica',
  'Herramienta manual',
  'Jardín / Escalera',
  'Accesorio auto',
  'Equipo hogar',
  'Otro',
];

const LOAN_CONDITIONS = [
  'Excelente',
  'Buen estado',
  'Con desgaste normal',
  'Requiere cuidado',
];

const LoansPanel: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const { loans, assets, contacts, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const today = todayISO();
  const editable = canWrite('loans');
  const canSyncCalendar = canWrite('calendar');

  const [showForm, setShowForm] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'people'>('list');
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [lItem, setLItem] = useState('');
  const [lPerson, setLPerson] = useState('');
  const [lDir, setLDir] = useState<ToolLoan['direction']>('lent');
  const [lCategory, setLCategory] = useState('Herramienta eléctrica');
  const [lCondition, setLCondition] = useState('Buen estado');
  const [lDate, setLDate] = useState(today);
  const [lExpected, setLExpected] = useState(addDaysISO(today, 7));
  const [lNotes, setLNotes] = useState('');
  const [lAttachmentId, setLAttachmentId] = useState<string | undefined>(undefined);

  const [loanFilter, setLoanFilter] = useState<'all' | 'lent' | 'borrowed' | 'active' | 'overdue' | 'returned'>('all');
  const [loanSearch, setLoanSearch] = useState('');
  const [loanMsg, setLoanMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const resetLoanForm = (closePanel = false) => {
    setEditingLoanId(null);
    setLItem('');
    setLPerson('');
    setLDir('lent');
    setLCategory('Herramienta eléctrica');
    setLCondition('Buen estado');
    setLDate(today);
    setLExpected(addDaysISO(today, 7));
    setLNotes('');
    setLAttachmentId(undefined);
    if (closePanel) setShowForm(false);
  };

  const handleSaveLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lItem.trim() || !lPerson.trim()) return;
    const isOverdue = Boolean(lExpected && lExpected < today);
    if (editingLoanId) {
      await updateFamilyDoc('loans', editingLoanId, {
        itemName: lItem.trim().slice(0, 120),
        personName: lPerson.trim().slice(0, 100),
        direction: lDir,
        category: lCategory.slice(0, 60),
        condition: lCondition.slice(0, 60),
        loanDate: lDate || today,
        expectedReturnDate: lExpected ? lExpected : deleteField(),
        notes: lNotes.trim() ? lNotes.trim().slice(0, 300) : deleteField(),
        attachmentId: lAttachmentId ? lAttachmentId : deleteField(),
      });
      setLoanMsg(`Préstamo de "${lItem.trim()}" actualizado.`);
    } else {
      await createFamilyDoc(
        'loans',
        {
          itemName: lItem.trim().slice(0, 120),
          personName: lPerson.trim().slice(0, 100),
          direction: lDir,
          category: lCategory.slice(0, 60),
          condition: lCondition.slice(0, 60),
          loanDate: lDate || today,
          ...(lExpected ? { expectedReturnDate: lExpected } : {}),
          status: isOverdue ? 'overdue' : 'active',
          ...(lAttachmentId ? { attachmentId: lAttachmentId } : {}),
          ...(lNotes.trim() ? { notes: lNotes.trim().slice(0, 300) } : {}),
        },
        'lon',
        { title: `${lDir === 'lent' ? 'Prestado' : 'Recibido'}: ${lItem.trim()}`, module: 'Préstamos' }
      );
      setLoanMsg(`Registro "${lItem.trim()}" guardado.`);
    }
    resetLoanForm(true);
  };

  const toolSuggestions = useMemo(() => {
    const set = new Set<string>();
    assets
      .filter((a) => /herramienta|jardín|electr/i.test(a.category))
      .forEach((a) => set.add(a.name));
    loans.forEach((l) => {
      if (l.itemName) set.add(l.itemName);
    });
    return Array.from(set).slice(0, 25);
  }, [assets, loans]);

  const personSuggestions = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      if (m.displayName) set.add(m.displayName);
    });
    contacts.forEach((c) => {
      if (c.name) set.add(c.name);
    });
    loans.forEach((l) => {
      if (l.personName) set.add(l.personName);
    });
    return Array.from(set).slice(0, 25);
  }, [members, contacts, loans]);

  const enrichedLoans = useMemo(
    () =>
      loans.map((l) => {
        const isOverdue = l.status !== 'returned' && Boolean(l.expectedReturnDate && l.expectedReturnDate < today);
        const daysLeft = l.expectedReturnDate ? diffDaysISO(l.expectedReturnDate, today) : null;
        return { loan: l, isOverdue, daysLeft };
      }),
    [loans, today]
  );

  const loanStats = useMemo(() => {
    const active = enrichedLoans.filter((x) => x.loan.status !== 'returned');
    return {
      activeLent: active.filter((x) => x.loan.direction === 'lent').length,
      activeBorrowed: active.filter((x) => x.loan.direction === 'borrowed').length,
      overdueCount: active.filter((x) => x.isOverdue).length,
      dueSoonCount: active.filter((x) => !x.isOverdue && x.daysLeft !== null && x.daysLeft <= 3).length,
      returnedCount: loans.filter((l) => l.status === 'returned').length,
    };
  }, [enrichedLoans, loans]);

  const filteredLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    return enrichedLoans
      .filter(({ loan: l, isOverdue }) => {
        if (loanFilter === 'lent') return l.direction === 'lent' && l.status !== 'returned';
        if (loanFilter === 'borrowed') return l.direction === 'borrowed' && l.status !== 'returned';
        if (loanFilter === 'active') return l.status !== 'returned';
        if (loanFilter === 'overdue') return isOverdue;
        if (loanFilter === 'returned') return l.status === 'returned';
        return true;
      })
      .filter(({ loan: l }) =>
        q
          ? `${l.itemName} ${l.personName} ${l.category || ''} ${l.condition || ''} ${l.notes || ''}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => {
        if (a.loan.status === 'returned' && b.loan.status !== 'returned') return 1;
        if (a.loan.status !== 'returned' && b.loan.status === 'returned') return -1;
        return b.loan.loanDate.localeCompare(a.loan.loanDate);
      });
  }, [enrichedLoans, loanFilter, loanSearch]);

  const loansByPerson = useMemo(() => {
    const map = new Map<string, typeof filteredLoans>();
    for (const entry of filteredLoans) {
      const key = entry.loan.personName.trim() || 'Sin nombre';
      const arr = map.get(key) || [];
      arr.push(entry);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredLoans]);

  const handleCopyReminder = async (l: ToolLoan) => {
    const text =
      l.direction === 'lent'
        ? `Hola ${l.personName}, te escribo para coordinar la devolución de "${l.itemName}" (prestado el ${l.loanDate}${l.expectedReturnDate ? `, estimado ${l.expectedReturnDate}` : ''}).`
        : `Hola ${l.personName}, te recuerdo que tengo tu "${l.itemName}" desde el ${l.loanDate} para coordinar devolución.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(l.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setLoanMsg(text);
    }
  };

  const renderLoanRow = ({ loan: l, isOverdue, daysLeft }: (typeof enrichedLoans)[number]) => (
    <div key={l.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{l.itemName}</p>
          <span
            className={`text-xs font-medium ${
              l.status === 'returned'
                ? 'text-emerald-600 dark:text-emerald-400'
                : isOverdue
                ? 'text-rose-600 dark:text-rose-400'
                : l.direction === 'lent'
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {l.direction === 'lent' ? 'Prestado a' : 'Recibido de'} {l.personName}
          </span>
          {l.status === 'returned' ? (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
              Devuelto {l.returnedDate || ''}
            </span>
          ) : isOverdue ? (
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
              Vencido hace {Math.abs(daysLeft || 0)}d
            </span>
          ) : daysLeft !== null ? (
            <span className={`text-xs tabular-nums ${daysLeft <= 3 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-500'}`}>
              {daysLeft === 0 ? 'Vence hoy' : `Devolución en ${daysLeft}d`}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          Fecha {l.loanDate}
          {l.expectedReturnDate ? ` · Estimada ${l.expectedReturnDate}` : ''}
          {l.category ? ` · ${l.category}` : ''}
          {l.condition ? ` · Estado: ${l.condition}` : ''}
        </p>
        {l.notes && <p className="text-xs text-slate-400">{l.notes}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
        <AttachmentPreviewButton
          attachmentId={l.attachmentId}
          label="Foto"
          title={`Préstamo · ${l.itemName}`}
          compact
        />
        {l.status !== 'returned' && (
          <button
            type="button"
            onClick={() => handleCopyReminder(l)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            title="Copiar recordatorio para WhatsApp"
          >
            {copiedId === l.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === l.id ? 'Copiado' : 'Mensaje'}
          </button>
        )}
        {canSyncCalendar && l.status !== 'returned' && l.expectedReturnDate && (
          <button
            type="button"
            onClick={async () => {
              await createFamilyDoc(
                'events',
                {
                  title: `${l.direction === 'lent' ? 'Recuperar' : 'Devolver'}: ${l.itemName} (${l.personName})`.slice(0, 140),
                  category: 'errand',
                  date: l.expectedReturnDate!,
                  time: '10:00',
                  assigneeName: currentMember?.displayName || 'Familia',
                  reminderLabel: '1 día antes',
                  notes: l.notes ? l.notes.slice(0, 400) : `Préstamo desde ${l.loanDate}`,
                },
                'evt'
              );
              setLoanMsg(`Recordatorio agendado en Calendario (${l.expectedReturnDate}).`);
            }}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
            title="Agendar devolución en Calendario"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
          </button>
        )}
        {editable && (
          <>
            {l.status !== 'returned' && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    const nextDate = addDaysISO(l.expectedReturnDate || today, 7);
                    await updateFamilyDoc('loans', l.id, {
                      expectedReturnDate: nextDate,
                      status: nextDate >= today ? 'active' : 'overdue',
                    });
                    setLoanMsg(`Plazo de "${l.itemName}" extendido al ${nextDate}.`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap tabular-nums"
                  title="Extender 7 días"
                >
                  +7d
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await createFamilyDoc(
                      'notifications',
                      {
                        title: `Devolución pendiente: ${l.itemName}`.slice(0, 140),
                        message: `${l.direction === 'lent' ? 'Prestado a' : 'Recibido de'} ${l.personName}${l.expectedReturnDate ? ` (est. ${l.expectedReturnDate})` : ''}.`.slice(0, 300),
                        module: 'Préstamos',
                        severity: isOverdue ? 'urgent' : 'warning',
                        targetUid: 'all',
                        dueDate: l.expectedReturnDate || today,
                        readBy: [],
                      },
                      'ntf'
                    );
                    setLoanMsg(`Alerta enviada a la familia por "${l.itemName}".`);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  title="Alertar a la familia"
                >
                  <Bell className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateFamilyDoc('loans', l.id, { status: 'returned', returnedDate: today })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Devuelto
                </button>
              </>
            )}
            {l.status === 'returned' && (
              <button
                type="button"
                onClick={() =>
                  updateFamilyDoc('loans', l.id, {
                    status: 'active',
                    returnedDate: deleteField(),
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reabrir
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingLoanId(l.id);
                setLItem(l.itemName);
                setLPerson(l.personName);
                setLDir(l.direction);
                setLCategory(l.category || 'Herramienta eléctrica');
                setLCondition(l.condition || 'Buen estado');
                setLDate(l.loanDate);
                setLExpected(l.expectedReturnDate || '');
                setLNotes(l.notes || '');
                setLAttachmentId(l.attachmentId);
                setShowForm(true);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600"
              title="Editar préstamo"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (editingLoanId === l.id) resetLoanForm(true);
                deleteFamilyDoc('loans', l.id);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
              title="Eliminar préstamo"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Herramientas y Préstamos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control ágil de herramientas prestadas o recibidas, estado físico, plazos y recordatorios por WhatsApp o calendario.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loans.length === 0}
            onClick={() =>
              downloadCsvFile(
                `herramientas_prestamos_${today}.csv`,
                ['Objeto/Herramienta', 'Persona', 'Dirección', 'Categoría', 'Condición', 'Fecha préstamo', 'Devolución est.', 'Devuelto', 'Estado', 'Notas'],
                loans.map((l) => [
                  l.itemName,
                  l.personName,
                  l.direction === 'lent' ? 'Prestado a' : 'Nos prestaron',
                  l.category || '',
                  l.condition || '',
                  l.loanDate,
                  l.expectedReturnDate || '',
                  l.returnedDate || '',
                  l.status,
                  l.notes || '',
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>

          {editable && (
            <button
              type="button"
              onClick={() => {
                if (editingLoanId) resetLoanForm(true);
                else setShowForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showForm && !editingLoanId ? 'Cerrar formulario' : 'Registrar préstamo'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Prestamos activos</p>
          <p className="mt-1 text-xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">{loanStats.activeLent}</p>
          <p className="mt-0.5 text-xs text-slate-500">Herramientas nuestras fuera</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Nos prestaron</p>
          <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">{loanStats.activeBorrowed}</p>
          <p className="mt-0.5 text-xs text-slate-500">Por devolver</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Vencidos / Próximos</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${loanStats.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {loanStats.overdueCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{loanStats.dueSoonCount} vencen ≤3 días</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Historial devueltos</p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{loanStats.returnedCount}</p>
          <p className="mt-0.5 text-xs text-slate-500">Cerrados sin incidentes</p>
        </div>
      </div>

      {(loanStats.overdueCount > 0 || loanStats.dueSoonCount > 0) && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Control de devoluciones</p>
              <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                {loanStats.overdueCount > 0 && `${loanStats.overdueCount} préstamo(s) vencido(s). `}
                {loanStats.dueSoonCount > 0 && `${loanStats.dueSoonCount} por vencer en los próximos 3 días.`}
              </p>
            </div>
          </div>
          {loanStats.overdueCount > 0 && (
            <button
              type="button"
              onClick={() => setLoanFilter('overdue')}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-200 whitespace-nowrap self-start sm:self-auto"
            >
              Ver vencidos
            </button>
          )}
        </div>
      )}

      {loanMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <span>{loanMsg}</span>
          <button type="button" onClick={() => setLoanMsg(null)} className="p-0.5 text-teal-600 dark:text-teal-300">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Loan Form */}
      {editable && (showForm || Boolean(editingLoanId)) && (
        <form onSubmit={handleSaveLoan} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingLoanId ? 'Editar préstamo' : 'Registrar préstamo o herramienta recibida'}
            </h2>
            <button
              type="button"
              onClick={() => resetLoanForm(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setLDir('lent')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                lDir === 'lent' ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm' : 'text-slate-500'
              }`}
            >
              Lo prestamos (sale del hogar)
            </button>
            <button
              type="button"
              onClick={() => setLDir('borrowed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                lDir === 'borrowed' ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm' : 'text-slate-500'
              }`}
            >
              Nos prestaron (por devolver)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Herramienta / Objeto</label>
              <input
                type="text"
                required
                list="loan-item-datalist"
                maxLength={120}
                value={lItem}
                onChange={(e) => setLItem(e.target.value)}
                placeholder="Ej. Taladro percutor, Escalera..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="loan-item-datalist">
                {toolSuggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {lDir === 'lent' ? '¿A quién se prestó?' : '¿Quién nos prestó?'}
              </label>
              <input
                type="text"
                required
                list="loan-person-datalist"
                maxLength={100}
                value={lPerson}
                onChange={(e) => setLPerson(e.target.value)}
                placeholder="Vecino, familiar, colega..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="loan-person-datalist">
                {personSuggestions.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={lCategory}
                onChange={(e) => setLCategory(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {LOAN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado físico entregado</label>
              <select
                value={lCondition}
                onChange={(e) => setLCondition(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {LOAN_CONDITIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha de entrega</label>
              <input
                type="date"
                value={lDate}
                onChange={(e) => setLDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">Devolución estimada</label>
                <div className="flex items-center gap-1">
                  {[3, 7, 15, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setLExpected(addDaysISO(lDate || today, days))}
                      className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      +{days}d
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="date"
                value={lExpected}
                onChange={(e) => setLExpected(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Notas / Accesorios incluidos</label>
              <input
                type="text"
                maxLength={300}
                value={lNotes}
                onChange={(e) => setLNotes(e.target.value)}
                placeholder="Con cargador, batería 20V y maletín..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <AttachmentField
                attachmentId={lAttachmentId}
                onChange={setLAttachmentId}
                label="Foto de estado / entrega"
                compact
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => resetLoanForm(true)}
              className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Wrench className="w-4 h-4" />
              {editingLoanId ? 'Guardar cambios' : 'Guardar préstamo'}
            </button>
          </div>
        </form>
      )}

      {/* Workspace List / By Person */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'list' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode('people')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  viewMode === 'people' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Por persona ({loansByPerson.length})
              </button>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  ['all', 'Todos'],
                  ['active', 'En curso'],
                  ['lent', 'Prestamos'],
                  ['borrowed', 'Nos prestaron'],
                  ['overdue', 'Vencidos'],
                  ['returned', 'Devueltos'],
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setLoanFilter(fid)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    loanFilter === fid ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={loanSearch}
              onChange={(e) => setLoanSearch(e.target.value)}
              placeholder="Buscar herramienta o persona..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        {filteredLoans.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Sin registros de préstamos que coincidan con este filtro.
          </p>
        ) : viewMode === 'list' ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLoans.map(renderLoanRow)}
          </div>
        ) : (
          <div className="space-y-4">
            {loansByPerson.map(([person, entries]) => {
              const activeLent = entries.filter((e) => e.loan.status !== 'returned' && e.loan.direction === 'lent').length;
              const activeBorrowed = entries.filter((e) => e.loan.status !== 'returned' && e.loan.direction === 'borrowed').length;
              return (
                <div key={person} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{person}</h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {activeLent > 0 && <span className="text-sky-600 dark:text-sky-400 mr-2">{activeLent} en su poder</span>}
                      {activeBorrowed > 0 && <span className="text-amber-600 dark:text-amber-400 mr-2">{activeBorrowed} por devolverle</span>}
                      {entries.length} registro(s)
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {entries.map(renderLoanRow)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const ProjectsAndLoansModule: React.FC<{ mode: 'projects' | 'loans' }> = ({ mode }) => {
  return mode === 'loans' ? <LoansPanel /> : <ProjectsPanel />;
};
