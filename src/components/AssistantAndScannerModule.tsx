import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  Copy,
  Download,
  FileUp,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PanelLeft,
  PanelLeftClose,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  SquarePen,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  ALL_ASSISTANT_QUESTIONS_COUNT,
  ASSISTANT_QUESTION_CATEGORIES,
} from '../data/assistantQuestions';
import { compressFileForCloud } from '../firebase';
import {
  FINANCE_CATEGORIES,
  ROLE_LABELS,
  SHOPPING_CATEGORIES,
  formatMoney,
  nowTimeHHMM,
  todayISO,
} from '../types';

interface AssistantActionPayload {
  amount?: number;
  deltaAmount?: number;
  currentAmount?: number;
  targetAmount?: number;
  monthlyCost?: number;
  accountKind?: 'account' | 'debt' | 'subscription' | 'budget' | 'goal';
  description?: string;
  financeType?: 'fixed_expense' | 'variable_expense' | 'extraordinary_expense' | 'income';
  category?: string;
  paymentMethod?: string;
  accountName?: string;
  date?: string;
  time?: string;
  isRecurring?: boolean;
  itemName?: string;
  quantity?: string;
  quantityNum?: number;
  minStock?: number;
  unit?: string;
  estimatedPrice?: number;
  actualPrice?: number;
  shoppingCategory?: string;
  checked?: boolean;
  condition?: 'optimal' | 'low' | 'missing' | 'expired' | 'damaged';
  title?: string;
  area?: 'home' | 'garden';
  priority?: 'low' | 'medium' | 'high';
  frequency?: 'once' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'custom';
  status?: string;
  assigneeName?: string;
  location?: string;
  eventCategory?: string;
  serviceName?: string;
  company?: string;
  targetName?: string;
  issue?: string;
  cost?: number;
  vehicleName?: string;
  logType?: string;
  serviceCategory?: string;
  mileage?: number;
  liters?: number;
  notes?: string;
  budget?: number;
  spent?: number;
  progressPercent?: number;
  personName?: string;
  direction?: 'lent' | 'borrowed';
  petName?: string;
  nextDueDate?: string;
  severity?: 'info' | 'warning' | 'urgent';
  message?: string;
  content?: string;
  noteCategory?: 'acuerdo' | 'wifi_claves' | 'aviso' | 'regla' | 'recado';
  pinned?: boolean;
}

interface AssistantActionOperation {
  module: string;
  operation: 'add' | 'update' | 'delete' | 'complete' | 'toggle' | 'pay' | string;
  summary: string;
  targetId?: string;
  matchText?: string;
  payload?: AssistantActionPayload;
}

interface AssistantResponse {
  intent: string;
  requiresConfirmation: boolean;
  isAmbiguous?: boolean;
  reply: string;
  confirmationMessage?: string;
  actions?: AssistantActionOperation[];
}

interface UndoActionRecord {
  subcollection: string;
  mode: 'created' | 'updated' | 'deleted';
  docId: string;
  previousData?: Record<string, unknown>;
}

interface ScannedReceiptResult {
  merchant: string;
  date: string;
  items: { name: string; quantity?: string; price: number }[];
  subtotal?: number;
  taxes?: number;
  total: number;
  suggestedCategory: string;
  suggestedFinanceType: 'fixed_expense' | 'variable_expense' | 'extraordinary_expense';
  paymentMethod?: string;
  notes?: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pendingAction?: AssistantResponse;
  executedLabel?: string;
  isError?: boolean;
}

function formatClientAIError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('503') || lower.includes('high demand') || lower.includes('unavailable') || lower.includes('alta demanda')) {
    return 'El servicio de IA está experimentando alta demanda temporal. Pulsa "Reintentar" en unos segundos.';
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('límite')) {
    return 'Se alcanzó temporalmente el límite de consultas de IA. Espera unos segundos y pulsa "Reintentar".';
  }
  return raw;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  turns: ChatTurn[];
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Registrar ingresos o gastos',
    prompt: 'Ingresé 250000 de sueldo hoy y gasté 18500 en supermercado',
  },
  {
    title: 'Gestionar compras e inventario',
    prompt: 'Agrega leche y pan a compras o marca lo pendiente como comprado',
  },
  {
    title: 'Agendar turnos y tareas',
    prompt: 'Agenda control médico el viernes a las 10:30 y crea tarea de revisar filtros',
  },
  {
    title: 'Deudas, cuentas y vencimientos',
    prompt: '¿Qué facturas vencen pronto, cuánto saldo hay en cuentas y qué deudas quedan?',
  },
  {
    title: 'Resumen financiero del mes',
    prompt: '¿Cuál es el resumen de ingresos, gastos y balance de este mes?',
  },
  {
    title: 'Vehículos, hogar y mascotas',
    prompt: '¿Qué servicios de vehículos, vacunas de mascotas o reparaciones están pendientes?',
  },
];

const createEmptySession = (): ChatSession => ({
  id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  title: 'Nueva conversación',
  updatedAt: Date.now(),
  turns: [],
});

export const AssistantAndScannerModule: React.FC = () => {
  const { activeFamily, authUser, currentMember, members, privateInfo, canWrite } = useApp();
  const {
    transactions,
    financeAccounts,
    bills,
    utilityReadings,
    tasks,
    shoppingLists,
    shoppingItems,
    inventory,
    assets,
    repairs,
    vehicles,
    vehicleLogs,
    projects,
    loans,
    pets,
    petLogs,
    healthRecords,
    events,
    meals,
    educationItems,
    trips,
    documents,
    contacts,
    timeline,
    notifications,
    familyNotes,
    assistantChats,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
    uploadCloudAttachment,
    saveAssistantChat,
    deleteAssistantChat,
  } = useFamilyData();

  const currency = activeFamily?.currency ?? 'ARS';
  const activeFamilyIdSafe = activeFamily?.id || '';
  const familyStorageKey = `nexohogar_chatgpt_sessions_${activeFamilyIdSafe || 'default'}`;

  const [activeTab, setActiveTab] = useState<'assistant' | 'scanner'>('assistant');
  const [autoExecuteActions, setAutoExecuteActions] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nexohogar_ai_auto_execute');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [undoByTurnId, setUndoByTurnId] = useState<Record<string, UndoActionRecord[]>>({});

  // ChatGPT shell layout state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'questions'>('chats');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

  // Cloud-synced sessions + optional local empty draft
  const [draftSession, setDraftSession] = useState<ChatSession>(() => createEmptySession());
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingSessionTitle, setEditingSessionTitle] = useState('');
  const migratedFamiliesRef = useRef<Set<string>>(new Set());

  const cloudFamilySessions: ChatSession[] = useMemo(
    () =>
      assistantChats
        .filter((c) => !activeFamilyIdSafe || c.familyId === activeFamilyIdSafe)
        .map((c) => ({
          id: c.id,
          title: c.title,
          updatedAt: c.updatedAtMs,
          turns: (c.turns || []) as ChatTurn[],
        })),
    [assistantChats, activeFamilyIdSafe]
  );

  const sessions: ChatSession[] = useMemo(() => {
    const draftIncluded =
      draftSession && !cloudFamilySessions.some((s) => s.id === draftSession.id)
        ? [draftSession, ...cloudFamilySessions]
        : cloudFamilySessions;
    return draftIncluded.length > 0 ? draftIncluded : [createEmptySession()];
  }, [draftSession, cloudFamilySessions]);

  // Keep valid activeSessionId when switching family or deleting a chat
  useEffect(() => {
    if (sessions.length === 0) return;
    if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
      setActiveSessionId(sessions[0].id);
    }
  }, [sessions, activeSessionId]);

  // One-time migration of legacy localStorage chats into Firestore cloud storage
  useEffect(() => {
    if (!activeFamilyIdSafe || !authUser?.uid || migratedFamiliesRef.current.has(activeFamilyIdSafe)) return;
    migratedFamiliesRef.current.add(activeFamilyIdSafe);
    try {
      const raw = localStorage.getItem(familyStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ChatSession[];
      localStorage.removeItem(familyStorageKey);
      if (!Array.isArray(parsed)) return;
      const nonEmpty = parsed.filter((s) => Array.isArray(s.turns) && s.turns.length > 0).slice(0, 20);
      nonEmpty.forEach((s) => {
        void saveAssistantChat({
          id: s.id,
          familyId: activeFamilyIdSafe,
          title: s.title || 'Conversación guardada',
          updatedAtMs: Number(s.updatedAt) || Date.now(),
          turns: s.turns.map((t) => ({
            id: t.id,
            role: t.role,
            text: t.text,
            ...(t.pendingAction ? { pendingAction: t.pendingAction as unknown as Record<string, unknown> } : {}),
            ...(t.executedLabel ? { executedLabel: t.executedLabel } : {}),
            ...(t.isError ? { isError: t.isError } : {}),
          })),
        });
      });
    } catch {
      // ignore malformed legacy cache
    }
  }, [activeFamilyIdSafe, authUser?.uid, familyStorageKey, saveAssistantChat]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );
  const turns = activeSession?.turns ?? [];

  const updateActiveSessionTurns = (updater: (prevTurns: ChatTurn[]) => ChatTurn[]) => {
    const current = activeSession;
    if (!current) return;
    const nextTurns = updater(current.turns);
    const firstUserTurn = nextTurns.find((t) => t.role === 'user');
    const nextTitle =
      firstUserTurn && current.title === 'Nueva conversación'
        ? firstUserTurn.text.slice(0, 42) + (firstUserTurn.text.length > 42 ? '…' : '')
        : current.title;
    const updatedSession: ChatSession = {
      ...current,
      title: nextTitle,
      updatedAt: Date.now(),
      turns: nextTurns,
    };

    if (current.id === draftSession.id) {
      setDraftSession(updatedSession);
    }

    if (activeFamilyIdSafe && nextTurns.length > 0) {
      void saveAssistantChat({
        id: updatedSession.id,
        familyId: activeFamilyIdSafe,
        title: updatedSession.title,
        updatedAtMs: updatedSession.updatedAt,
        turns: updatedSession.turns.map((t) => ({
          id: t.id,
          role: t.role,
          text: t.text,
          ...(t.pendingAction ? { pendingAction: t.pendingAction as unknown as Record<string, unknown> } : {}),
          ...(t.executedLabel ? { executedLabel: t.executedLabel } : {}),
          ...(t.isError ? { isError: t.isError } : {}),
        })),
      });
    }
  };

  const handleNewChat = () => {
    setActiveTab('assistant');
    if (draftSession.turns.length === 0) {
      setActiveSessionId(draftSession.id);
      if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
      setTimeout(() => textareaRef.current?.focus(), 40);
      return;
    }
    const fresh = createEmptySession();
    setDraftSession(fresh);
    setActiveSessionId(fresh.id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (editingSessionId === sessionId) {
      setEditingSessionId(null);
      setEditingSessionTitle('');
    }
    if (cloudFamilySessions.some((s) => s.id === sessionId)) {
      void deleteAssistantChat(sessionId);
    }
    if (sessionId === draftSession.id) {
      const fresh = createEmptySession();
      setDraftSession(fresh);
      if (activeSessionId === sessionId) setActiveSessionId(fresh.id);
    } else if (activeSessionId === sessionId) {
      const fallback = sessions.find((s) => s.id !== sessionId);
      if (fallback) setActiveSessionId(fallback.id);
    }
  };

  const handleSaveSessionTitle = (session: ChatSession) => {
    const cleanTitle = editingSessionTitle.trim().slice(0, 80);
    setEditingSessionId(null);
    if (!cleanTitle || cleanTitle === session.title) return;
    const updated: ChatSession = {
      ...session,
      title: cleanTitle,
      updatedAt: Date.now(),
    };
    if (session.id === draftSession.id) {
      setDraftSession(updated);
    }
    if (activeFamilyIdSafe && (cloudFamilySessions.some((s) => s.id === session.id) || session.turns.length > 0)) {
      void saveAssistantChat({
        id: updated.id,
        familyId: activeFamilyIdSafe,
        title: updated.title,
        updatedAtMs: updated.updatedAt,
        turns: updated.turns.map((t) => ({
          id: t.id,
          role: t.role,
          text: t.text,
          ...(t.pendingAction ? { pendingAction: t.pendingAction as unknown as Record<string, unknown> } : {}),
          ...(t.executedLabel ? { executedLabel: t.executedLabel } : {}),
          ...(t.isError ? { isError: t.isError } : {}),
        })),
      });
    }
  };

  const handleExportChat = () => {
    if (!activeSession || activeSession.turns.length === 0) return;
    const lines = [
      `NexoHogar · ${activeFamily?.name || 'Hogar'}`,
      `Conversación: ${activeSession.title}`,
      `Exportado: ${new Date().toLocaleString('es-AR')}`,
      '',
      ...activeSession.turns.map(
        (t) => `[${t.role === 'user' ? 'Tú' : 'Asistente'}]\n${t.text}${t.executedLabel ? `\n(Acción: ${t.executedLabel})` : ''}\n`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat_asistente_${todayISO()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 150-questions browser state
  const [questionCategoryFilter, setQuestionCategoryFilter] = useState<string>('all');
  const [questionSearch, setQuestionSearch] = useState('');

  // Assistant & Voice state
  const [prompt, setPrompt] = useState('');
  const [loadingAI, setLoadingAI] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatCameraInputRef = useRef<HTMLInputElement | null>(null);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-scroll chat feed
  useEffect(() => {
    if (activeTab === 'assistant') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [turns.length, loadingAI, activeTab]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [prompt]);

  // Scanner state
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [compressedAttachment, setCompressedAttachment] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);

  // Editable receipt review fields
  const [recMerchant, setRecMerchant] = useState('');
  const [recDate, setRecDate] = useState(todayISO());
  const [recType, setRecType] = useState<'fixed_expense' | 'variable_expense' | 'extraordinary_expense'>('variable_expense');
  const [recCategory, setRecCategory] = useState('Supermercado');
  const [recPayment, setRecPayment] = useState('Tarjeta de débito');
  const [recAccount, setRecAccount] = useState('Cuenta familiar');
  const [recTotal, setRecTotal] = useState('');
  const [recNotes, setRecNotes] = useState('');

  const filteredQuestions = useMemo(() => {
    const qLower = questionSearch.trim().toLowerCase();
    const cats =
      questionCategoryFilter === 'all'
        ? ASSISTANT_QUESTION_CATEGORIES
        : ASSISTANT_QUESTION_CATEGORIES.filter((c) => c.id === questionCategoryFilter);

    const out: { categoryLabel: string; categoryId: string; index: number; text: string }[] = [];
    let runningIdx = 1;
    for (const cat of ASSISTANT_QUESTION_CATEGORIES) {
      const included = cats.some((c) => c.id === cat.id);
      for (const q of cat.questions) {
        if (included && (!qLower || q.toLowerCase().includes(qLower) || cat.label.toLowerCase().includes(qLower))) {
          out.push({ categoryLabel: cat.label, categoryId: cat.id, index: runningIdx, text: q });
        }
        runningIdx += 1;
      }
    }
    return out;
  }, [questionCategoryFilter, questionSearch]);

  const contextSummary = useMemo(() => {
    const today = todayISO();
    const monthPrefix = today.slice(0, 7);
    const monthTx = transactions.filter((t) => t.date.startsWith(monthPrefix));
    const income = monthTx.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const fixedExp = monthTx.filter((t) => t.type === 'fixed_expense').reduce((a, b) => a + b.amount, 0);
    const varExp = monthTx.filter((t) => t.type === 'variable_expense').reduce((a, b) => a + b.amount, 0);
    const extraExp = monthTx.filter((t) => t.type === 'extraordinary_expense').reduce((a, b) => a + b.amount, 0);
    const expenses = fixedExp + varExp + extraExp;

    const catTotals = new Map<string, number>();
    const memberTotals = new Map<string, number>();
    monthTx
      .filter((t) => t.type !== 'income')
      .forEach((t) => {
        catTotals.set(t.category, (catTotals.get(t.category) || 0) + t.amount);
        memberTotals.set(t.memberName, (memberTotals.get(t.memberName) || 0) + t.amount);
      });
    const topCats = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c, v]) => `${c}: ${formatMoney(v, currency)}`)
      .join(', ');
    const memberSpend = Array.from(memberTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([m, v]) => `${m}: ${formatMoney(v, currency)}`)
      .join(', ');

    const accountsSum = financeAccounts
      .filter((a) => a.kind === 'account')
      .reduce((acc, a) => acc + a.currentAmount, 0);
    const debts = financeAccounts.filter((a) => a.kind === 'debt');
    const subs = financeAccounts.filter((a) => a.kind === 'subscription');
    const budgets = financeAccounts.filter((a) => a.kind === 'budget');
    const goals = financeAccounts.filter((a) => a.kind === 'goal');

    const pendingBills = bills.filter((b) => b.status !== 'paid');
    const paidBills = bills.filter((b) => b.status === 'paid');
    const pendingTasks = tasks.filter((t) => t.status !== 'completed');
    const completedTasks = tasks.filter((t) => t.status === 'completed');
    const uncheckedShopping = shoppingItems.filter((i) => !i.checked);
    const checkedShopping = shoppingItems.filter((i) => i.checked);
    const estimatedPendingTotal = uncheckedShopping.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const spentShoppingTotal = checkedShopping.reduce((s, i) => s + (i.actualPrice ?? i.estimatedPrice ?? 0), 0);
    const lowStock = inventory.filter((i) => i.quantity <= i.minStock || i.condition === 'missing' || i.condition === 'expired' || i.condition === 'damaged');
    const pendingRepairs = repairs.filter((r) => r.status !== 'completed');
    const activeLoans = loans.filter((l) => l.status !== 'returned');
    const unreadNotifs = notifications.filter((n) => authUser?.uid && !n.readBy.includes(authUser.uid));

    const recentTxLines = [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 24)
      .map((t) => `[id:${t.id}] ${t.date} ${t.type} ${t.category} "${t.description}" ${formatMoney(t.amount, currency)} (${t.memberName}${t.isRecurring ? ', recurrente' : ''})`)
      .join(' | ');

    const lines = [
      `=== HOGAR Y MIEMBROS ===`,
      `Familia: ${activeFamily?.name || 'Hogar'} | Moneda: ${currency} | Hoy: ${today}`,
      `Usuario actual: ${currentMember?.displayName || 'Usuario'} (${currentMember ? ROLE_LABELS[currentMember.role] : 'Miembro'})`,
      `Integrantes activos (${members.filter((m) => m.status === 'active').length}): ${members.filter((m) => m.status === 'active').map((m) => `${m.displayName} [${m.customRoleName || ROLE_LABELS[m.role]}]`).join(', ') || 'Solo usuario actual'}`,
      `Emergencia familiar: ${activeFamily?.emergencyInstructions || 'Sin instrucciones cargadas'} | Seguros: ${activeFamily?.insuranceSummary || 'Sin resumen'} | Ubicación docs físicos: ${activeFamily?.documentsLocationNote || 'Sin nota'}`,
      `Ficha personal usuario actual: Tel=${privateInfo?.phone || 's/d'}, Nac=${privateInfo?.birthDate || 's/d'}, Sangre=${privateInfo?.bloodType || 's/d'}, Alergias=${privateInfo?.allergies || 'ninguna'}, Notas=${privateInfo?.emergencyNotes || 's/d'}`,

      `=== FINANZAS (${monthPrefix}) ===`,
      `Ingresos mes: ${formatMoney(income, currency)} | Egresos mes: ${formatMoney(expenses, currency)} (Fijos=${formatMoney(fixedExp, currency)}, Variables=${formatMoney(varExp, currency)}, Extraord=${formatMoney(extraExp, currency)}) | Balance=${formatMoney(income - expenses, currency)}`,
      `Top categorías gasto mes: ${topCats || 'Sin gastos este mes'} | Gasto por integrante: ${memberSpend || 'Sin datos'}`,
      `Saldo en cuentas (${financeAccounts.filter((a) => a.kind === 'account').length}): ${formatMoney(accountsSum, currency)} | Cuentas detalle: ${financeAccounts.filter((a) => a.kind === 'account').slice(0, 8).map((a) => `[id:${a.id}] ${a.name} ${formatMoney(a.currentAmount, currency)}`).join('; ') || 'Ninguna'}`,
      `Deudas (${debts.length}): ${debts.slice(0, 10).map((d) => `[id:${d.id}] ${d.name} (${formatMoney(d.currentAmount, currency)}/${formatMoney(d.targetAmount, currency)}, vence ${d.dueDate || 's/d'}, cuotas ${d.installmentsPaid ?? 0}/${d.installmentsTotal ?? 0})`).join('; ') || 'Ninguna'}`,
      `Suscripciones (${subs.length}): ${subs.slice(0, 10).map((s) => `[id:${s.id}] ${s.name} ${formatMoney(s.monthlyCost ?? s.currentAmount, currency)}/mes (${s.status})`).join('; ') || 'Ninguna'}`,
      `Presupuestos (${budgets.length}): ${budgets.slice(0, 8).map((b) => `[id:${b.id}] ${b.name} ${formatMoney(b.currentAmount, currency)}/${formatMoney(b.targetAmount, currency)}`).join('; ') || 'Ninguno'}`,
      `Metas ahorro (${goals.length}): ${goals.slice(0, 10).map((g) => `[id:${g.id}] ${g.name} ${formatMoney(g.currentAmount, currency)}/${formatMoney(g.targetAmount, currency)} (${g.status})`).join('; ') || 'Ninguna'}`,
      `Últimos movimientos (${transactions.length} totales): ${recentTxLines || 'Ninguno'}`,

      `=== COMPRAS E INVENTARIO ===`,
      `Listas (${shoppingLists.length}): ${shoppingLists.map((l) => `[id:${l.id}] ${l.name} (${l.scope}${l.isFrequent ? ', frecuente' : ''})`).join(', ') || 'Ninguna'}`,
      `Compras pendientes (${uncheckedShopping.length}, est. ${formatMoney(estimatedPendingTotal, currency)}): ${uncheckedShopping.slice(0, 25).map((i) => `[id:${i.id}] ${i.name} x${i.quantity} (${i.category}, est.${formatMoney(i.estimatedPrice, currency)}${i.assigneeName ? `, resp:${i.assigneeName}` : ''})`).join('; ') || 'Nada pendiente'}`,
      `Ya comprados (${checkedShopping.length}, gastado ${formatMoney(spentShoppingTotal, currency)}): ${checkedShopping.slice(0, 15).map((i) => `[id:${i.id}] ${i.name} ${i.purchaseMode || 'unit'} ${formatMoney(i.actualPrice ?? i.estimatedPrice, currency)}`).join('; ') || 'Ninguno'}`,
      `Inventario (${inventory.length} items, alertas=${lowStock.length}): ${inventory.slice(0, 25).map((i) => `[id:${i.id}] ${i.name} (${i.quantity}/${i.minStock} ${i.unit}, cond:${i.condition}, ubic:${i.location}${i.expiryDate ? `, vence:${i.expiryDate}` : ''})`).join('; ') || 'Vacío'}`,

      `=== FACTURAS Y MEDIDORES ===`,
      `Facturas pendientes (${pendingBills.length}, total=${formatMoney(pendingBills.reduce((s, b) => s + b.amount, 0), currency)}): ${pendingBills.slice(0, 14).map((b) => `[id:${b.id}] ${b.serviceName} (${b.company}) ${formatMoney(b.amount, currency)} vence ${b.dueDate} [${b.status}]${b.referenceNumber ? ` ref:${b.referenceNumber}` : ''}`).join('; ') || 'Ninguna'}`,
      `Facturas pagadas (${paidBills.length}): ${paidBills.slice(0, 8).map((b) => `[id:${b.id}] ${b.serviceName} ${formatMoney(b.amount, currency)} pagada ${b.paidDate || b.dueDate}`).join('; ') || 'Ninguna'}`,
      `Lecturas servicios (${utilityReadings.length}): ${utilityReadings.slice(0, 10).map((u) => `${u.utilityType} ${u.date}: ${u.readingValue} ${u.unit} (delta ${u.consumptionDelta}, ${formatMoney(u.cost, currency)})`).join('; ') || 'Ninguna'}`,

      `=== TAREAS HOGAR Y JARDÍN ===`,
      `Tareas pendientes (${pendingTasks.length}): ${pendingTasks.slice(0, 22).map((t) => `[id:${t.id}] [${t.area === 'garden' ? 'Jardín' : 'Hogar'}] ${t.title} (resp:${t.assigneeName}, vence:${t.dueDate}, prio:${t.priority}, freq:${t.frequency}, estado:${t.status})`).join('; ') || 'Ninguna'}`,
      `Tareas completadas recientes (${completedTasks.length}): ${completedTasks.slice(0, 8).map((t) => `[id:${t.id}] ${t.title} por ${t.completedBy || t.assigneeName}`).join('; ') || 'Ninguna'}`,

      `=== VEHÍCULOS, BIENES Y REPARACIONES ===`,
      `Vehículos (${vehicles.length}): ${vehicles.map((v) => `[id:${v.id}] ${v.vehicleType} ${v.make} ${v.model} ${v.year} (${v.plate}, ${v.mileage}km, VTV:${v.vtvExpiry || 's/d'}, Seguro:${v.insuranceExpiry || 's/d'}, PróxAceite:${v.nextOilChangeKm || 's/d'}km)`).join('; ') || 'Ninguno'}`,
      `Historial vehicular (${vehicleLogs.length}): ${vehicleLogs.slice(0, 10).map((l) => `[id:${l.id}] ${l.date} ${l.serviceCategory || l.logType} ${formatMoney(l.cost, currency)} (${l.mileage}km)`).join('; ') || 'Sin registros'}`,
      `Bienes/Electrodomésticos (${assets.length}): ${assets.slice(0, 12).map((a) => `[id:${a.id}] ${a.name} ${a.brand} ${a.model} [${a.status}] (garantía:${a.warrantyExpiry || 's/d'})`).join('; ') || 'Ninguno'}`,
      `Reparaciones (${repairs.length}, pendientes=${pendingRepairs.length}): ${repairs.slice(0, 12).map((r) => `[id:${r.id}] ${r.targetName}: ${r.issue} [${r.status}] ${formatMoney(r.cost, currency)} (${r.date})`).join('; ') || 'Ninguna'}`,

      `=== PROYECTOS Y PRÉSTAMOS ===`,
      `Proyectos (${projects.length}): ${projects.slice(0, 10).map((p) => `[id:${p.id}] ${p.title} [${p.status}, ${p.progressPercent}%] pres:${formatMoney(p.budget, currency)} gastado:${formatMoney(p.spent, currency)}`).join('; ') || 'Ninguno'}`,
      `Préstamos herramientas (${loans.length}, activos=${activeLoans.length}): ${loans.slice(0, 12).map((l) => `[id:${l.id}] ${l.itemName} (${l.direction === 'lent' ? 'prestado a' : 'pedido a'} ${l.personName}, estado:${l.status}, dev:${l.expectedReturnDate || 's/d'})`).join('; ') || 'Ninguno'}`,

      `=== MASCOTAS Y SALUD ===`,
      `Mascotas (${pets.length}): ${pets.map((p) => `[id:${p.id}] ${p.name} (${p.species}${p.breed ? ` ${p.breed}` : ''}, ${p.weightKg ?? '?'}kg, vet:${p.vetName || 's/d'}, comida:${p.feedingPlan})`).join('; ') || 'Ninguna'}`,
      `Registros mascotas (${petLogs.length}): ${petLogs.slice(0, 10).map((l) => `[id:${l.id}] ${l.date} ${l.logType} "${l.title}" ${formatMoney(l.cost, currency)}${l.nextDueDate ? ` próx:${l.nextDueDate}` : ''}`).join('; ') || 'Ninguno'}`,
      `Salud (${healthRecords.length}): ${healthRecords.slice(0, 12).map((h) => `[id:${h.id}] ${h.date} ${h.memberName}: [${h.recordType}] ${h.title}${h.doctor ? ` Dr.${h.doctor}` : ''}`).join('; ') || 'Sin registros'}`,

      `=== AGENDA, TABLÓN, EDUCACIÓN, VIAJES Y COCINA ===`,
      `Eventos calendario (${events.length}): ${events.slice(0, 16).map((e) => `[id:${e.id}] ${e.date} ${e.time} [${e.category}] ${e.title} (${e.assigneeName}${e.location ? `, ${e.location}` : ''})`).join('; ') || 'Ninguno'}`,
      `Notas del tablón (${familyNotes.length}): ${familyNotes.slice(0, 12).map((n) => `[id:${n.id}] [${n.category}${n.pinned ? '/fijada' : ''}] ${n.title}: ${n.content.slice(0, 90)}`).join('; ') || 'Ninguna'}`,
      `Educación (${educationItems.length}): ${educationItems.slice(0, 12).map((e) => `${e.studentName} [${e.itemType}/${e.status}] ${e.subject}: ${e.title}${e.date ? ` (${e.date})` : ''}`).join('; ') || 'Sin registros'}`,
      `Viajes y festejos (${trips.length}): ${trips.slice(0, 8).map((t) => `[${t.kind}] ${t.title} (${t.startDate}, pres:${formatMoney(t.budget, currency)})`).join('; ') || 'Ninguno'}`,
      `Menú y recetas (${meals.length}): ${meals.slice(0, 15).map((m) => `[${m.entryType}] ${m.dayOfWeek || ''} ${m.mealSlot}: ${m.title}`).join('; ') || 'Sin menú cargado'}`,

      `=== DOCUMENTOS, CONTACTOS, HISTORIAL Y ALERTAS ===`,
      `Documentos (${documents.length}): ${documents.slice(0, 12).map((d) => `${d.title} [${d.folder}]`).join('; ') || 'Ninguno'}`,
      `Contactos y emergencias (${contacts.length}): ${contacts.slice(0, 12).map((c) => `${c.name} (${c.specialty}, tel:${c.phone})`).join('; ') || 'Ninguno'}`,
      `Notificaciones (${notifications.length}, sin leer=${unreadNotifs.length}): ${notifications.slice(0, 10).map((n) => `[id:${n.id}] [${n.severity}] ${n.title}: ${n.message}`).join('; ') || 'Ninguna'}`,
      `Hitos / Línea de tiempo (${timeline.length}): ${timeline.slice(0, 8).map((t) => `${t.date} [${t.module}] ${t.title} (${t.actorName})`).join('; ') || 'Sin registros'}`,
    ];

    return lines.join('\n');
  }, [
    activeFamily,
    currency,
    currentMember,
    members,
    privateInfo,
    transactions,
    financeAccounts,
    bills,
    utilityReadings,
    tasks,
    shoppingLists,
    shoppingItems,
    inventory,
    assets,
    repairs,
    vehicles,
    vehicleLogs,
    projects,
    loans,
    pets,
    petLogs,
    healthRecords,
    events,
    familyNotes,
    meals,
    educationItems,
    trips,
    documents,
    contacts,
    timeline,
    notifications,
    authUser?.uid,
  ]);

  const runAssistantOperations = async (
    ops: AssistantActionOperation[]
  ): Promise<{ summaries: string[]; undos: UndoActionRecord[] }> => {
    const summaries: string[] = [];
    const undos: UndoActionRecord[] = [];

    const findMatch = <T extends { id: string }>(
      list: T[],
      targetId: string | undefined,
      matchText: string | undefined,
      labelFn: (item: T) => string
    ): T | undefined => {
      if (targetId) {
        const cleanId = targetId.replace(/^id:/i, '').replace(/[\[\]]/g, '').trim();
        const byId = list.find((x) => x.id === cleanId);
        if (byId) return byId;
      }
      if (matchText) {
        const q = matchText.trim().toLowerCase();
        const byText = list.find((x) => labelFn(x).toLowerCase().includes(q));
        if (byText) return byText;
      }
      return undefined;
    };

    for (const op of ops) {
      const mod = op.module;
      const actionType = op.operation;
      const p = op.payload || {};

      if (mod === 'finances') {
        if (!canWrite('finances') || !authUser) throw new Error('Sin permiso de edición en Finanzas.');
        if (actionType === 'add') {
          const isIncome = p.financeType === 'income';
          const txType = isIncome
            ? 'income'
            : p.financeType && ['fixed_expense', 'variable_expense', 'extraordinary_expense'].includes(p.financeType)
            ? p.financeType
            : 'variable_expense';
          const desc = (p.description || p.title || op.summary || 'Movimiento por asistente').slice(0, 180);
          const amount = Math.max(0, Number(p.amount) || 0);
          const newId = await createFamilyDoc(
            'finances',
            {
              type: txType,
              amount,
              date: p.date || todayISO(),
              time: p.time || nowTimeHHMM(),
              description: desc,
              category: (p.category || (isIncome ? 'Sueldos' : 'Supermercado')).slice(0, 60),
              memberUid: authUser.uid,
              memberName: currentMember?.displayName || 'Integrante',
              paymentMethod: (p.paymentMethod || 'Efectivo').slice(0, 60),
              accountName: (p.accountName || 'Cuenta familiar').slice(0, 80),
              isRecurring: Boolean(p.isRecurring || txType === 'fixed_expense'),
              ...(p.notes ? { notes: p.notes.slice(0, 500) } : {}),
            },
            'tx',
            { title: `${isIncome ? 'Ingreso' : 'Gasto'}: ${desc}`, module: 'Finanzas', amount }
          );
          undos.push({ subcollection: 'finances', mode: 'created', docId: newId });
          summaries.push(`${isIncome ? 'Ingreso' : 'Gasto'}: ${desc} (${formatMoney(amount, currency)})`);
        } else if (actionType === 'update') {
          const target = findMatch(transactions, op.targetId, op.matchText || p.description || p.title, (t) => `${t.description} ${t.category} ${t.amount}`);
          if (!target) throw new Error(`No encontré el movimiento "${op.matchText || op.summary}" para modificar.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const updates: Record<string, unknown> = {};
          if (typeof p.amount === 'number' && p.amount >= 0) updates.amount = p.amount;
          if (p.description || p.title) updates.description = (p.description || p.title)!.slice(0, 180);
          if (p.category) updates.category = p.category.slice(0, 60);
          if (p.date) updates.date = p.date;
          if (p.paymentMethod) updates.paymentMethod = p.paymentMethod.slice(0, 60);
          if (p.financeType && ['income', 'fixed_expense', 'variable_expense', 'extraordinary_expense'].includes(p.financeType)) {
            updates.type = p.financeType;
          }
          if (p.notes !== undefined) updates.notes = p.notes.slice(0, 500);
          await updateFamilyDoc('finances', target.id, updates);
          undos.push({ subcollection: 'finances', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Actualizado: ${String(updates.description || target.description)}`);
        } else if (actionType === 'delete') {
          const target = findMatch(transactions, op.targetId, op.matchText || p.description || p.title, (t) => `${t.description} ${t.category} ${t.amount}`);
          if (!target) throw new Error(`No encontré el movimiento "${op.matchText || op.summary}" para eliminar.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('finances', target.id);
          undos.push({ subcollection: 'finances', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Eliminado: ${target.description} (${formatMoney(target.amount, currency)})`);
        }
      } else if (mod === 'accounts') {
        if (!canWrite('finances') && !canWrite('savings')) throw new Error('Sin permiso de edición en Cuentas y Metas.');
        if (actionType === 'add') {
          const kind = p.accountKind && ['account', 'debt', 'subscription', 'budget', 'goal'].includes(p.accountKind) ? p.accountKind : 'goal';
          const name = (p.title || p.description || op.summary || 'Cuenta / Meta').slice(0, 120);
          const currentAmount = Number(p.currentAmount ?? p.amount ?? 0) || 0;
          const targetAmount = Math.max(0, Number(p.targetAmount ?? p.amount ?? currentAmount) || 0);
          const newId = await createFamilyDoc(
            'accounts',
            {
              kind,
              name,
              currentAmount,
              targetAmount,
              ...(typeof p.monthlyCost === 'number' ? { monthlyCost: p.monthlyCost } : {}),
              ...(p.date ? { dueDate: p.date } : {}),
              status: 'active',
              ...(p.notes ? { notes: p.notes.slice(0, 400) } : {}),
            },
            'acc'
          );
          undos.push({ subcollection: 'accounts', mode: 'created', docId: newId });
          summaries.push(`Registrado (${kind}): ${name}`);
        } else if (actionType === 'update' || actionType === 'pay' || actionType === 'complete') {
          const target = findMatch(financeAccounts, op.targetId, op.matchText || p.title || p.description, (a) => `${a.name} ${a.kind}`);
          if (!target) throw new Error(`No encontré "${op.matchText || op.summary}" en Cuentas/Deudas/Metas.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const updates: Record<string, unknown> = {};
          if (typeof p.deltaAmount === 'number') {
            const nextAmt = Math.max(0, (target.currentAmount || 0) + p.deltaAmount);
            updates.currentAmount = nextAmt;
            if (target.targetAmount > 0 && nextAmt >= target.targetAmount) updates.status = 'completed';
          } else if (typeof p.currentAmount === 'number' || typeof p.amount === 'number') {
            updates.currentAmount = Number(p.currentAmount ?? p.amount);
          }
          if (typeof p.targetAmount === 'number') updates.targetAmount = p.targetAmount;
          if (actionType === 'complete' || p.status === 'completed') updates.status = 'completed';
          else if (p.status && ['active', 'completed', 'paused'].includes(p.status)) updates.status = p.status;
          if (target.kind === 'debt' && actionType === 'pay' && typeof target.installmentsPaid === 'number') {
            updates.installmentsPaid = target.installmentsPaid + 1;
          }
          await updateFamilyDoc('accounts', target.id, updates);
          undos.push({ subcollection: 'accounts', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Actualizado: ${target.name}`);
        } else if (actionType === 'delete') {
          const target = findMatch(financeAccounts, op.targetId, op.matchText || p.title || p.description, (a) => `${a.name} ${a.kind}`);
          if (!target) throw new Error(`No encontré "${op.matchText || op.summary}" para eliminar.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('accounts', target.id);
          undos.push({ subcollection: 'accounts', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Eliminado: ${target.name}`);
        }
      } else if (mod === 'shoppingItems') {
        if (!canWrite('shopping')) throw new Error('Sin permiso de edición en Listas de Compras.');
        if (actionType === 'add') {
          let listId = shoppingLists[0]?.id;
          if (!listId) {
            listId = await createFamilyDoc('shoppingLists', { name: 'Supermercado', scope: 'shared', isFrequent: true }, 'lst');
          }
          const name = (p.itemName || p.title || p.description || 'Producto').slice(0, 120);
          const cat = SHOPPING_CATEGORIES.includes(p.shoppingCategory || '') ? p.shoppingCategory! : 'Supermercado';
          const newId = await createFamilyDoc(
            'shoppingItems',
            {
              listId,
              name,
              quantity: (p.quantity || '1 u').slice(0, 40),
              estimatedPrice: Math.max(0, Number(p.estimatedPrice ?? p.amount) || 0),
              category: cat,
              checked: false,
            },
            'itm'
          );
          undos.push({ subcollection: 'shoppingItems', mode: 'created', docId: newId });
          summaries.push(`Agregado a compras: ${name}`);
        } else if (actionType === 'complete' || actionType === 'toggle' || actionType === 'update') {
          const target = findMatch(shoppingItems, op.targetId, op.matchText || p.itemName || p.title, (i) => `${i.name} ${i.category}`);
          if (!target) throw new Error(`No encontré "${op.matchText || p.itemName || op.summary}" en Compras.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const updates: Record<string, unknown> = {};
          if (actionType === 'complete') {
            updates.checked = true;
            updates.purchasedAt = todayISO();
          } else if (actionType === 'toggle') {
            const nextChecked = typeof p.checked === 'boolean' ? p.checked : !target.checked;
            updates.checked = nextChecked;
            if (nextChecked) updates.purchasedAt = todayISO();
          }
          if (p.itemName || p.title) updates.name = (p.itemName || p.title)!.slice(0, 120);
          if (p.quantity) updates.quantity = p.quantity.slice(0, 40);
          if (typeof p.estimatedPrice === 'number') updates.estimatedPrice = Math.max(0, p.estimatedPrice);
          if (typeof p.actualPrice === 'number') updates.actualPrice = Math.max(0, p.actualPrice);
          await updateFamilyDoc('shoppingItems', target.id, updates);
          undos.push({ subcollection: 'shoppingItems', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`${updates.checked ? 'Comprado' : 'Actualizado'}: ${String(updates.name || target.name)}`);
        } else if (actionType === 'delete') {
          const target = findMatch(shoppingItems, op.targetId, op.matchText || p.itemName || p.title, (i) => i.name);
          if (!target) throw new Error(`No encontré "${op.matchText || op.summary}" en Compras.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('shoppingItems', target.id);
          undos.push({ subcollection: 'shoppingItems', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Eliminado de compras: ${target.name}`);
        }
      } else if (mod === 'inventory') {
        if (!canWrite('inventory')) throw new Error('Sin permiso de edición en Inventario.');
        if (actionType === 'add') {
          const name = (p.itemName || p.title || 'Producto inventario').slice(0, 120);
          const qty = Math.max(0, Number(p.quantityNum ?? p.amount ?? 1) || 1);
          const minStock = Math.max(0, Number(p.minStock ?? 1) || 1);
          const newId = await createFamilyDoc(
            'inventory',
            {
              name,
              category: (p.category || 'Alimentos').slice(0, 60),
              quantity: qty,
              minStock,
              unit: (p.unit || 'u').slice(0, 30),
              location: (p.location || 'Alacena').slice(0, 80),
              condition: qty <= minStock ? 'low' : 'optimal',
              ...(p.notes ? { notes: p.notes.slice(0, 400) } : {}),
            },
            'inv'
          );
          undos.push({ subcollection: 'inventory', mode: 'created', docId: newId });
          summaries.push(`Agregado al inventario: ${name} (${qty})`);
        } else if (actionType === 'update') {
          const target = findMatch(inventory, op.targetId, op.matchText || p.itemName || p.title, (i) => `${i.name} ${i.location}`);
          if (!target) throw new Error(`No encontré "${op.matchText || op.summary}" en Inventario.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const nextQty =
            typeof p.deltaAmount === 'number'
              ? Math.max(0, target.quantity + p.deltaAmount)
              : typeof p.quantityNum === 'number'
              ? Math.max(0, p.quantityNum)
              : typeof p.amount === 'number'
              ? Math.max(0, p.amount)
              : target.quantity;
          const nextCond = p.condition || (nextQty === 0 ? 'missing' : nextQty <= target.minStock ? 'low' : 'optimal');
          await updateFamilyDoc('inventory', target.id, {
            quantity: nextQty,
            condition: nextCond,
            ...(p.location ? { location: p.location.slice(0, 80) } : {}),
          });
          undos.push({ subcollection: 'inventory', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Stock actualizado: ${target.name} -> ${nextQty} ${target.unit}`);
        } else if (actionType === 'delete') {
          const target = findMatch(inventory, op.targetId, op.matchText || p.itemName || p.title, (i) => i.name);
          if (!target) throw new Error(`No encontré "${op.matchText || op.summary}" en Inventario.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('inventory', target.id);
          undos.push({ subcollection: 'inventory', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Eliminado de inventario: ${target.name}`);
        }
      } else if (mod === 'tasks') {
        const area = p.area === 'garden' ? 'garden' : 'home';
        if (actionType === 'add') {
          if (!canWrite(area === 'garden' ? 'garden' : 'chores')) throw new Error('Sin permiso para crear tareas.');
          const title = (p.title || p.description || 'Tarea del hogar').slice(0, 140);
          const validFreqs = ['once', 'daily', 'weekly', 'biweekly', 'monthly', 'custom'];
          const newId = await createFamilyDoc(
            'tasks',
            {
              area,
              title,
              category: (p.category || (area === 'garden' ? 'Jardín' : 'Limpieza')).slice(0, 60),
              assigneeName: (p.assigneeName || currentMember?.displayName || 'Familia').slice(0, 80),
              dueDate: p.date || todayISO(),
              dueTime: p.time || '10:00',
              frequency: p.frequency && validFreqs.includes(p.frequency) ? p.frequency : 'once',
              estimatedMinutes: 30,
              priority: p.priority && ['low', 'medium', 'high'].includes(p.priority) ? p.priority : 'medium',
              status: 'pending',
            },
            'tsk'
          );
          undos.push({ subcollection: 'tasks', mode: 'created', docId: newId });
          summaries.push(`Tarea creada: ${title}`);
        } else if (actionType === 'complete' || actionType === 'update') {
          const target = findMatch(tasks, op.targetId, op.matchText || p.title, (t) => `${t.title} ${t.assigneeName}`);
          if (!target) throw new Error(`No encontré la tarea "${op.matchText || op.summary}".`);
          if (!canWrite(target.area === 'garden' ? 'garden' : 'chores')) throw new Error('Sin permiso para modificar esta tarea.');
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const updates: Record<string, unknown> = {};
          if (actionType === 'complete' || p.status === 'completed') {
            updates.status = 'completed';
            updates.completedBy = (currentMember?.displayName || 'Integrante').slice(0, 80);
            updates.completedAt = todayISO();
          } else if (p.status && ['pending', 'in_progress', 'completed'].includes(p.status)) {
            updates.status = p.status;
          }
          if (p.title) updates.title = p.title.slice(0, 140);
          if (p.date) updates.dueDate = p.date;
          if (p.assigneeName) updates.assigneeName = p.assigneeName.slice(0, 80);
          await updateFamilyDoc('tasks', target.id, updates);
          undos.push({ subcollection: 'tasks', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`${updates.status === 'completed' ? 'Tarea completada' : 'Tarea actualizada'}: ${target.title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(tasks, op.targetId, op.matchText || p.title, (t) => t.title);
          if (!target) throw new Error(`No encontré la tarea "${op.matchText || op.summary}" para eliminar.`);
          if (!canWrite(target.area === 'garden' ? 'garden' : 'chores')) throw new Error('Sin permiso para eliminar esta tarea.');
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('tasks', target.id);
          undos.push({ subcollection: 'tasks', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Tarea eliminada: ${target.title}`);
        }
      } else if (mod === 'events') {
        if (!canWrite('calendar')) throw new Error('Sin permiso de edición en Calendario.');
        const validCats = ['birthday', 'anniversary', 'medical', 'meeting', 'school', 'event', 'errand', 'reservation', 'travel'];
        if (actionType === 'add') {
          const title = (p.title || p.description || 'Recordatorio').slice(0, 140);
          const newId = await createFamilyDoc(
            'events',
            {
              title,
              category: p.eventCategory && validCats.includes(p.eventCategory) ? p.eventCategory : 'event',
              date: p.date || todayISO(),
              time: p.time || '09:00',
              ...(p.location ? { location: p.location.slice(0, 140) } : {}),
              assigneeName: (p.assigneeName || currentMember?.displayName || 'Familia').slice(0, 80),
              reminderLabel: '1 hora antes',
            },
            'evt'
          );
          undos.push({ subcollection: 'events', mode: 'created', docId: newId });
          summaries.push(`Evento agendado: ${title} (${p.date || todayISO()})`);
        } else if (actionType === 'update') {
          const target = findMatch(events, op.targetId, op.matchText || p.title, (e) => `${e.title} ${e.date}`);
          if (!target) throw new Error(`No encontré el evento "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await updateFamilyDoc('events', target.id, {
            ...(p.title ? { title: p.title.slice(0, 140) } : {}),
            ...(p.date ? { date: p.date } : {}),
            ...(p.time ? { time: p.time } : {}),
            ...(p.location ? { location: p.location.slice(0, 140) } : {}),
          });
          undos.push({ subcollection: 'events', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Evento actualizado: ${p.title || target.title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(events, op.targetId, op.matchText || p.title, (e) => e.title);
          if (!target) throw new Error(`No encontré el evento "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('events', target.id);
          undos.push({ subcollection: 'events', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Evento eliminado: ${target.title}`);
        }
      } else if (mod === 'bills') {
        if (!canWrite('bills')) throw new Error('Sin permiso de edición en Facturas.');
        if (actionType === 'add') {
          const serviceName = (p.serviceName || p.title || 'Servicio').slice(0, 100);
          const company = (p.company || serviceName).slice(0, 100);
          const amount = Math.max(0, Number(p.amount ?? p.cost) || 0);
          const newId = await createFamilyDoc(
            'bills',
            {
              serviceName,
              company,
              amount,
              dueDate: p.date || todayISO(),
              status: 'pending',
              ...(p.notes ? { notes: p.notes.slice(0, 300) } : {}),
            },
            'bill'
          );
          undos.push({ subcollection: 'bills', mode: 'created', docId: newId });
          summaries.push(`Factura registrada: ${serviceName} (${formatMoney(amount, currency)})`);
        } else if (actionType === 'pay' || actionType === 'complete' || actionType === 'update') {
          const target = findMatch(bills, op.targetId, op.matchText || p.serviceName || p.title, (b) => `${b.serviceName} ${b.company}`);
          if (!target) throw new Error(`No encontré la factura "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          const updates: Record<string, unknown> = {};
          if (actionType === 'pay' || actionType === 'complete' || p.status === 'paid') {
            updates.status = 'paid';
            updates.paidDate = todayISO();
          }
          if (typeof p.amount === 'number') updates.amount = Math.max(0, p.amount);
          if (p.date) updates.dueDate = p.date;
          await updateFamilyDoc('bills', target.id, updates);
          undos.push({ subcollection: 'bills', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`${updates.status === 'paid' ? 'Factura pagada' : 'Factura actualizada'}: ${target.serviceName}`);
        } else if (actionType === 'delete') {
          const target = findMatch(bills, op.targetId, op.matchText || p.serviceName || p.title, (b) => `${b.serviceName} ${b.company}`);
          if (!target) throw new Error(`No encontré la factura "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('bills', target.id);
          undos.push({ subcollection: 'bills', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Factura eliminada: ${target.serviceName}`);
        }
      } else if (mod === 'notifications') {
        if (!authUser) throw new Error('Sesión requerida.');
        if (actionType === 'add') {
          const title = (p.title || 'Aviso familiar').slice(0, 140);
          const message = (p.message || p.description || p.title || 'Recordatorio del asistente').slice(0, 400);
          const sev = p.severity && ['info', 'warning', 'urgent'].includes(p.severity) ? p.severity : 'info';
          const newId = await createFamilyDoc(
            'notifications',
            {
              title,
              message,
              module: (p.category || 'Recordatorio').slice(0, 60),
              severity: sev,
              targetUid: 'all',
              ...(p.date ? { dueDate: p.date } : {}),
              readBy: [authUser.uid],
            },
            'ntf'
          );
          undos.push({ subcollection: 'notifications', mode: 'created', docId: newId });
          summaries.push(`Alerta creada y enviada: ${title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(notifications, op.targetId, op.matchText || p.title, (n) => `${n.title} ${n.message}`);
          if (!target) throw new Error(`No encontré la notificación "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('notifications', target.id);
          undos.push({ subcollection: 'notifications', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Alerta eliminada: ${target.title}`);
        }
      } else if (mod === 'familyNotes') {
        if (!canWrite('board')) throw new Error('Sin permiso de edición en Tablón.');
        if (actionType === 'add') {
          const title = (p.title || 'Nota del tablón').slice(0, 120);
          const content = (p.content || p.description || p.message || title).slice(0, 1500);
          const noteCat = p.noteCategory && ['acuerdo', 'wifi_claves', 'aviso', 'regla', 'recado'].includes(p.noteCategory) ? p.noteCategory : 'aviso';
          const newId = await createFamilyDoc(
            'familyNotes',
            {
              title,
              content,
              category: noteCat,
              color: noteCat === 'wifi_claves' ? 'indigo' : 'amber',
              pinned: p.pinned ?? true,
              authorName: (currentMember?.displayName || 'Integrante').slice(0, 80),
            },
            'note'
          );
          undos.push({ subcollection: 'familyNotes', mode: 'created', docId: newId });
          summaries.push(`Nota en tablón: ${title}`);
        } else if (actionType === 'update') {
          const target = findMatch(familyNotes, op.targetId, op.matchText || p.title, (n) => `${n.title} ${n.content}`);
          if (!target) throw new Error(`No encontré la nota "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await updateFamilyDoc('familyNotes', target.id, {
            ...(p.title ? { title: p.title.slice(0, 120) } : {}),
            ...(p.content || p.description ? { content: (p.content || p.description)!.slice(0, 1500) } : {}),
            ...(typeof p.pinned === 'boolean' ? { pinned: p.pinned } : {}),
          });
          undos.push({ subcollection: 'familyNotes', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Nota actualizada: ${target.title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(familyNotes, op.targetId, op.matchText || p.title, (n) => n.title);
          if (!target) throw new Error(`No encontré la nota "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('familyNotes', target.id);
          undos.push({ subcollection: 'familyNotes', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Nota eliminada: ${target.title}`);
        }
      } else if (mod === 'repairs') {
        if (!canWrite('maintenance')) throw new Error('Sin permiso de edición en Mantenimiento.');
        if (actionType === 'add') {
          const targetName = (p.targetName || p.title || 'Hogar').slice(0, 120);
          const issue = (p.issue || p.description || p.title || 'Revisión pendiente').slice(0, 300);
          const cost = Math.max(0, Number(p.cost ?? p.amount) || 0);
          const newId = await createFamilyDoc(
            'repairs',
            { targetName, date: p.date || todayISO(), issue, cost, status: 'pending', ...(p.notes ? { notes: p.notes.slice(0, 400) } : {}) },
            'rep'
          );
          undos.push({ subcollection: 'repairs', mode: 'created', docId: newId });
          summaries.push(`Reparación creada: ${targetName}`);
        } else if (actionType === 'complete' || actionType === 'update') {
          const target = findMatch(repairs, op.targetId, op.matchText || p.targetName || p.issue, (r) => `${r.targetName} ${r.issue}`);
          if (!target) throw new Error(`No encontré la reparación "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await updateFamilyDoc('repairs', target.id, {
            ...(actionType === 'complete' ? { status: 'completed' } : {}),
            ...(typeof p.cost === 'number' ? { cost: Math.max(0, p.cost) } : {}),
          });
          undos.push({ subcollection: 'repairs', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Reparación actualizada: ${target.targetName}`);
        } else if (actionType === 'delete') {
          const target = findMatch(repairs, op.targetId, op.matchText || p.targetName, (r) => `${r.targetName} ${r.issue}`);
          if (!target) throw new Error(`No encontré la reparación "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('repairs', target.id);
          undos.push({ subcollection: 'repairs', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Reparación eliminada: ${target.targetName}`);
        }
      } else if (mod === 'vehicleLogs') {
        if (!canWrite('vehicles')) throw new Error('Sin permiso de edición en Vehículos.');
        if (actionType === 'add') {
          const targetVehicle =
            vehicles.find((v) => p.vehicleName ? `${v.make} ${v.model} ${v.plate}`.toLowerCase().includes(p.vehicleName.toLowerCase()) : false) || vehicles[0];
          if (!targetVehicle) throw new Error('Primero registra un vehículo en el módulo Vehículos.');
          const validTypes = ['fuel', 'oil_change', 'tires', 'repair', 'insurance_tax', 'other'];
          const logType = p.logType && validTypes.includes(p.logType) ? p.logType : 'fuel';
          const cost = Math.max(0, Number(p.cost ?? p.amount) || 0);
          const newId = await createFamilyDoc(
            'vehicleLogs',
            {
              vehicleId: targetVehicle.id,
              logType,
              ...(p.serviceCategory ? { serviceCategory: p.serviceCategory.slice(0, 100) } : {}),
              date: p.date || todayISO(),
              mileage: Math.max(targetVehicle.mileage, Math.round(Number(p.mileage) || targetVehicle.mileage)),
              ...(typeof p.liters === 'number' && p.liters > 0 ? { liters: p.liters } : {}),
              cost,
              ...(p.notes ? { notes: p.notes.slice(0, 400) } : {}),
            },
            'vlog'
          );
          undos.push({ subcollection: 'vehicleLogs', mode: 'created', docId: newId });
          summaries.push(`Vehículo ${targetVehicle.make}: ${p.serviceCategory || logType}`);
        } else if (actionType === 'delete') {
          const target = findMatch(vehicleLogs, op.targetId, op.matchText || p.serviceCategory, (l) => `${l.date} ${l.serviceCategory || l.logType}`);
          if (!target) throw new Error(`No encontré el registro vehicular.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('vehicleLogs', target.id);
          undos.push({ subcollection: 'vehicleLogs', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Registro vehicular eliminado`);
        }
      } else if (mod === 'projects') {
        if (!canWrite('projects')) throw new Error('Sin permiso de edición en Proyectos.');
        if (actionType === 'add') {
          const title = (p.title || p.description || 'Nuevo proyecto').slice(0, 120);
          const newId = await createFamilyDoc(
            'projects',
            {
              title,
              category: (p.category || 'Mejoras del hogar').slice(0, 60),
              budget: Math.max(0, Number(p.budget ?? p.amount) || 0),
              spent: 0,
              progressPercent: 0,
              assigneeName: (p.assigneeName || currentMember?.displayName || 'Familia').slice(0, 80),
              startDate: todayISO(),
              ...(p.date ? { targetDate: p.date } : {}),
              status: 'planned',
              ...(p.notes ? { notes: p.notes.slice(0, 500) } : {}),
            },
            'prj'
          );
          undos.push({ subcollection: 'projects', mode: 'created', docId: newId });
          summaries.push(`Proyecto creado: ${title}`);
        } else if (actionType === 'complete' || actionType === 'update') {
          const target = findMatch(projects, op.targetId, op.matchText || p.title, (pr) => pr.title);
          if (!target) throw new Error(`No encontré el proyecto "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await updateFamilyDoc('projects', target.id, {
            ...(actionType === 'complete' ? { status: 'completed', progressPercent: 100 } : {}),
            ...(typeof p.progressPercent === 'number' ? { progressPercent: Math.min(100, Math.max(0, Math.round(p.progressPercent))) } : {}),
            ...(typeof p.spent === 'number' ? { spent: Math.max(0, p.spent) } : {}),
          });
          undos.push({ subcollection: 'projects', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Proyecto actualizado: ${target.title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(projects, op.targetId, op.matchText || p.title, (pr) => pr.title);
          if (!target) throw new Error(`No encontré el proyecto "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('projects', target.id);
          undos.push({ subcollection: 'projects', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Proyecto eliminado: ${target.title}`);
        }
      } else if (mod === 'loans') {
        if (!canWrite('loans')) throw new Error('Sin permiso de edición en Préstamos.');
        if (actionType === 'add') {
          const itemName = (p.itemName || p.title || 'Herramienta').slice(0, 120);
          const personName = (p.personName || 'Contacto').slice(0, 100);
          const newId = await createFamilyDoc(
            'loans',
            {
              itemName,
              personName,
              direction: p.direction === 'borrowed' ? 'borrowed' : 'lent',
              loanDate: todayISO(),
              ...(p.date ? { expectedReturnDate: p.date } : {}),
              status: 'active',
              ...(p.notes ? { notes: p.notes.slice(0, 300) } : {}),
            },
            'loan'
          );
          undos.push({ subcollection: 'loans', mode: 'created', docId: newId });
          summaries.push(`Préstamo: ${itemName} (${personName})`);
        } else if (actionType === 'complete' || actionType === 'update') {
          const target = findMatch(loans, op.targetId, op.matchText || p.itemName || p.personName, (l) => `${l.itemName} ${l.personName}`);
          if (!target) throw new Error(`No encontré el préstamo "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await updateFamilyDoc('loans', target.id, {
            status: 'returned',
            returnedDate: todayISO(),
          });
          undos.push({ subcollection: 'loans', mode: 'updated', docId: target.id, previousData: prevRest });
          summaries.push(`Devuelto: ${target.itemName}`);
        } else if (actionType === 'delete') {
          const target = findMatch(loans, op.targetId, op.matchText || p.itemName, (l) => `${l.itemName} ${l.personName}`);
          if (!target) throw new Error(`No encontré el préstamo "${op.matchText || op.summary}".`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('loans', target.id);
          undos.push({ subcollection: 'loans', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Préstamo eliminado: ${target.itemName}`);
        }
      } else if (mod === 'petLogs') {
        if (!canWrite('pets')) throw new Error('Sin permiso de edición en Mascotas.');
        if (actionType === 'add') {
          const targetPet = pets.find((pet) => (p.petName ? pet.name.toLowerCase().includes(p.petName.toLowerCase()) : false)) || pets[0];
          if (!targetPet) throw new Error('Primero registra una mascota en Mascotas.');
          const validTypes = ['vaccine', 'deworming', 'medication', 'vet', 'bath', 'expense'];
          const logType = p.logType && validTypes.includes(p.logType) ? p.logType : 'vet';
          const title = (p.title || p.description || 'Control veterinario').slice(0, 120);
          const newId = await createFamilyDoc(
            'petLogs',
            {
              petId: targetPet.id,
              logType,
              title,
              date: p.date || todayISO(),
              ...(p.nextDueDate ? { nextDueDate: p.nextDueDate } : {}),
              cost: Math.max(0, Number(p.cost ?? p.amount) || 0),
              ...(p.notes ? { notes: p.notes.slice(0, 400) } : {}),
            },
            'plog'
          );
          undos.push({ subcollection: 'petLogs', mode: 'created', docId: newId });
          summaries.push(`Mascota (${targetPet.name}): ${title}`);
        } else if (actionType === 'delete') {
          const target = findMatch(petLogs, op.targetId, op.matchText || p.title, (l) => l.title);
          if (!target) throw new Error(`No encontré el registro de mascota.`);
          const { id: _id, familyId: _fid, createdByUid: _cby, ...prevRest } = target as unknown as Record<string, unknown>;
          await deleteFamilyDoc('petLogs', target.id);
          undos.push({ subcollection: 'petLogs', mode: 'deleted', docId: target.id, previousData: prevRest });
          summaries.push(`Registro mascota eliminado: ${target.title}`);
        }
      }
    }

    return { summaries, undos };
  };

  const sendAssistantPrompt = async (textOverride?: string) => {
    const clean = (textOverride ?? prompt).trim();
    if (!clean || loadingAI) return;
    setActiveTab('assistant');
    setAttachMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    setPrompt('');
    setVoiceError(null);
    const recentHistory = turns.slice(-8).map((t) => ({ role: t.role, text: t.text }));
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: clean };
    updateActiveSessionTurns((prev) => [...prev, userTurn]);
    setLoadingAI(true);

    try {
      const res = await fetch('/api/gemini/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          contextSummary,
          currentDate: todayISO(),
          history: recentHistory,
        }),
      });
      const data = (await res.json()) as AssistantResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo obtener respuesta del asistente.');
      }

      const actions = Array.isArray(data.actions) ? data.actions : [];
      const turnId = `a_${Date.now()}`;

      if (actions.length > 0 && autoExecuteActions && !data.requiresConfirmation && !data.isAmbiguous) {
        try {
          const { summaries, undos } = await runAssistantOperations(actions);
          if (undos.length > 0) {
            setUndoByTurnId((prev) => ({ ...prev, [turnId]: undos }));
          }
          const aiTurn: ChatTurn = {
            id: turnId,
            role: 'assistant',
            text: data.reply || 'Listo.',
            executedLabel: summaries.length > 0 ? summaries.join(' · ') : 'Acciones aplicadas',
          };
          updateActiveSessionTurns((prev) => [...prev, aiTurn]);
        } catch (execErr) {
          const aiTurn: ChatTurn = {
            id: turnId,
            role: 'assistant',
            text: execErr instanceof Error ? execErr.message : 'No se pudo aplicar alguna acción.',
            isError: true,
          };
          updateActiveSessionTurns((prev) => [...prev, aiTurn]);
        }
      } else {
        const aiTurn: ChatTurn = {
          id: turnId,
          role: 'assistant',
          text: data.reply || 'Listo.',
          pendingAction: actions.length > 0 ? data : undefined,
        };
        updateActiveSessionTurns((prev) => [...prev, aiTurn]);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Ocurrió un error al consultar al asistente.';
      updateActiveSessionTurns((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: formatClientAIError(rawMsg),
          isError: true,
        },
      ]);
    } finally {
      setLoadingAI(false);
    }
  };

  const toggleVoice = () => {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Tu navegador no admite reconocimiento de voz Web Speech API. Puedes escribir tu instrucción.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'es-AR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        setPrompt(transcript);
        void sendAssistantPrompt(transcript);
      }
    };
    rec.onerror = (ev) => {
      setVoiceError(`No se pudo captar audio (${ev.error}). Verifica permisos de micrófono.`);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const confirmAssistantAction = async (turnId: string, action: AssistantResponse) => {
    const actions = Array.isArray(action.actions) ? action.actions : [];
    if (actions.length === 0) return;

    try {
      const { summaries, undos } = await runAssistantOperations(actions);
      if (undos.length > 0) {
        setUndoByTurnId((prev) => ({ ...prev, [turnId]: undos }));
      }
      updateActiveSessionTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? { ...t, pendingAction: undefined, executedLabel: summaries.join(' · ') || 'Acción ejecutada' }
            : t
        )
      );
    } catch (err) {
      updateActiveSessionTurns((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'No se pudo completar la acción.',
          isError: true,
        },
      ]);
    }
  };

  const handleUndoTurn = async (turnId: string) => {
    const records = undoByTurnId[turnId];
    if (!records || records.length === 0) return;
    try {
      for (const rec of [...records].reverse()) {
        if (rec.mode === 'created') {
          await deleteFamilyDoc(rec.subcollection, rec.docId);
        } else if (rec.mode === 'updated' && rec.previousData) {
          await updateFamilyDoc(rec.subcollection, rec.docId, rec.previousData);
        } else if (rec.mode === 'deleted' && rec.previousData) {
          await createFamilyDoc(rec.subcollection, rec.previousData, 'rest');
        }
      }
      setUndoByTurnId((prev) => {
        const next = { ...prev };
        delete next[turnId];
        return next;
      });
      updateActiveSessionTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, executedLabel: 'Cambio deshecho correctamente' } : t))
      );
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'No se pudo deshacer la acción.');
    }
  };

  const cancelPendingAction = (turnId: string) => {
    updateActiveSessionTurns((prev) =>
      prev.map((t) =>
        t.id === turnId ? { ...t, pendingAction: undefined, executedLabel: 'Acción cancelada por el usuario' } : t
      )
    );
  };

  const handleCopyTurn = async (turnId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTurnId(turnId);
      setTimeout(() => {
        setCopiedTurnId((current) => (current === turnId ? null : current));
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRegenerateTurn = (turnIndex: number) => {
    for (let i = turnIndex - 1; i >= 0; i -= 1) {
      if (turns[i].role === 'user') {
        void sendAssistantPrompt(turns[i].text);
        return;
      }
    }
  };

  const handleReceiptUpload = async (file: File | null) => {
    if (!file) return;
    setAttachMenuOpen(false);
    setActiveTab('scanner');
    setScanError(null);
    setScanSuccess(null);
    setScanResult(null);
    setScanning(true);

    try {
      let base64Raw = '';
      let mimeType = file.type || 'image/jpeg';

      if (file.type.startsWith('image/')) {
        const compressed = await compressFileForCloud(file, 1400);
        base64Raw = compressed.base64Raw;
        mimeType = compressed.mimeType;
        setScanPreviewUrl(compressed.dataUrl);
        setCompressedAttachment({
          fileName: file.name,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
        });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('No se pudo leer el PDF.'));
          reader.readAsDataURL(file);
        });
        base64Raw = dataUrl.split(',')[1] ?? '';
        setScanPreviewUrl(null);
        setCompressedAttachment(
          dataUrl.length <= 430_000 ? { fileName: file.name, mimeType, dataUrl } : null
        );
      }

      const res = await fetch('/api/gemini/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64Raw, mimeType }),
      });
      const data = (await res.json()) as ScannedReceiptResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo analizar el comprobante.');
      }

      setScanResult(data);
      setRecMerchant(data.merchant || 'Comercio');
      setRecDate(data.date || todayISO());
      setRecType(
        data.suggestedFinanceType &&
          ['fixed_expense', 'variable_expense', 'extraordinary_expense'].includes(data.suggestedFinanceType)
          ? data.suggestedFinanceType
          : 'variable_expense'
      );
      setRecCategory(data.suggestedCategory || 'Supermercado');
      setRecPayment(data.paymentMethod || 'Tarjeta de débito');
      setRecTotal(String(data.total || 0));
      const itemSummary = data.items?.length
        ? data.items.map((i) => `${i.name} (${i.price})`).join(', ')
        : '';
      setRecNotes([data.notes, itemSummary].filter(Boolean).join(' · ').slice(0, 480));
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Error al escanear comprobante.';
      setScanError(formatClientAIError(rawMsg));
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmScannedExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !canWrite('finances')) return;
    setSavingReceipt(true);
    setScanError(null);
    try {
      let receiptAttachmentId: string | undefined;
      if (compressedAttachment) {
        receiptAttachmentId = await uploadCloudAttachment(
          compressedAttachment.fileName,
          compressedAttachment.mimeType,
          compressedAttachment.dataUrl
        );
      }
      const amount = Math.max(0, Number(recTotal) || 0);
      await createFamilyDoc(
        'finances',
        {
          type: recType,
          amount,
          date: recDate || todayISO(),
          time: nowTimeHHMM(),
          description: recMerchant.trim() || 'Ticket escaneado',
          category: recCategory,
          memberUid: authUser.uid,
          memberName: currentMember?.displayName || 'Integrante',
          paymentMethod: recPayment,
          accountName: recAccount,
          isRecurring: recType === 'fixed_expense',
          ...(receiptAttachmentId ? { receiptAttachmentId } : {}),
          ...(recNotes.trim() ? { notes: recNotes.trim() } : {}),
        },
        'tx',
        { title: `Ticket escaneado: ${recMerchant}`, module: 'Finanzas', amount }
      );
      setScanSuccess('Movimiento y comprobante guardados en Finanzas Familiares.');
      setScanResult(null);
      setScanPreviewUrl(null);
      setCompressedAttachment(null);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Error al guardar el movimiento.');
    } finally {
      setSavingReceipt(false);
    }
  };

  const allCategoryOptions = Array.from(
    new Set([
      ...FINANCE_CATEGORIES.fixed_expense,
      ...FINANCE_CATEGORIES.variable_expense,
      ...FINANCE_CATEGORIES.extraordinary_expense,
    ])
  );

  const openQuestionsDrawer = () => {
    setSidebarTab('questions');
    setSidebarOpen(true);
  };

  return (
    <div className="flex h-[calc(100dvh-7.75rem)] lg:h-[calc(100dvh-5.5rem)] min-h-[420px] rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] overflow-hidden relative">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="md:hidden absolute inset-0 z-20 bg-black/40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left ChatGPT-Style Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'translate-x-0 w-[276px] max-w-[85vw] border-r' : '-translate-x-full md:translate-x-0 w-[276px] md:w-0 md:border-r-0 overflow-hidden'
        } absolute md:relative inset-y-0 left-0 z-30 shrink-0 flex flex-col bg-[#f9f9f9] dark:bg-[#171717] border-slate-200 dark:border-white/10 transition-all duration-200`}
      >
        {/* Sidebar Top Actions */}
        <div className="p-3 space-y-2.5 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex-1 min-h-[42px] px-3 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <SquarePen className="w-4 h-4 shrink-0" />
              Nuevo chat
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/10"
              aria-label="Cerrar panel"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Chats / 150 Preguntas Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/5">
            <button
              type="button"
              onClick={() => setSidebarTab('chats')}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                sidebarTab === 'chats'
                  ? 'bg-white dark:bg-[#2a2a2a] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Chats ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('questions')}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                sidebarTab === 'questions'
                  ? 'bg-white dark:bg-[#2a2a2a] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {ALL_ASSISTANT_QUESTIONS_COUNT} Preguntas
            </button>
          </div>
        </div>

        {/* Sidebar Body */}
        {sidebarTab === 'chats' ? (
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <p className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Historial de conversaciones
            </p>
            {sessions.map((session) => {
              const isSelected = session.id === activeSession?.id && activeTab === 'assistant';
              const isEditingThis = editingSessionId === session.id;
              return (
                <div
                  key={session.id}
                  onClick={() => {
                    if (isEditingThis) return;
                    setActiveSessionId(session.id);
                    setActiveTab('assistant');
                    if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (isEditingThis) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveSessionId(session.id);
                      setActiveTab('assistant');
                    }
                  }}
                  className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl cursor-pointer text-sm transition-colors ${
                    isSelected
                      ? 'bg-slate-200/80 dark:bg-[#2a2a2a] text-slate-900 dark:text-white font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
                  }`}
                >
                  {isEditingThis ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSaveSessionTitle(session);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 w-full"
                    >
                      <input
                        type="text"
                        autoFocus
                        maxLength={80}
                        value={editingSessionTitle}
                        onChange={(e) => setEditingSessionTitle(e.target.value)}
                        className="flex-1 min-w-0 min-h-[28px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1f1f1f] text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        title="Guardar título"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSessionId(null)}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                        title="Cancelar"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span className="truncate text-[13px]">{session.title}</span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingSessionId(session.id);
                            setEditingSessionTitle(session.title);
                          }}
                          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                          title="Renombrar conversación"
                          aria-label="Renombrar conversación"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                          title="Eliminar conversación"
                          aria-label="Eliminar conversación"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 p-2.5 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
                placeholder={`Buscar en ${ALL_ASSISTANT_QUESTIONS_COUNT} preguntas...`}
                className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#242424] pl-8 pr-7 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
              {questionSearch && (
                <button
                  type="button"
                  onClick={() => setQuestionSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={questionCategoryFilter}
              onChange={(e) => setQuestionCategoryFilter(e.target.value)}
              aria-label="Categoría de preguntas"
              className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#242424] px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">Todas las categorías ({ALL_ASSISTANT_QUESTIONS_COUNT})</option>
              {ASSISTANT_QUESTION_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label} ({cat.questions.length})
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between px-1 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
              <span>Haz clic para enviar</span>
              <span>
                {filteredQuestions.length}/{ALL_ASSISTANT_QUESTIONS_COUNT}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {filteredQuestions.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Sin coincidencias para "{questionSearch}".
                </p>
              ) : (
                filteredQuestions.map((item) => (
                  <button
                    key={item.index}
                    type="button"
                    disabled={loadingAI}
                    onClick={() => void sendAssistantPrompt(item.text)}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#242424] hover:bg-slate-100 dark:hover:bg-[#2e2e2e] transition-colors disabled:opacity-50 space-y-0.5"
                  >
                    <span className="text-[10px] font-mono accent-text block tabular-nums">
                      #{item.index} · {item.categoryLabel}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-200 leading-snug block">
                      {item.text}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Sidebar Footer Shortcut to OCR Scanner */}
        <div className="p-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('scanner');
              if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
            }}
            className={`w-full min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
              activeTab === 'scanner'
                ? 'bg-slate-200/80 dark:bg-[#2a2a2a] text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0 accent-text" />
            Escáner OCR de Tickets
          </button>
          <p className="px-3 text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {activeFamily?.name || 'Hogar'} · {currency}
          </p>
        </div>
      </aside>

      {/* Main ChatGPT Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#212121]">
        {/* Top Minimal ChatGPT Header */}
        <header className="h-14 shrink-0 px-2.5 sm:px-4 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
              title={sidebarOpen ? 'Ocultar barra lateral' : 'Mostrar barra lateral'}
              aria-label={sidebarOpen ? 'Ocultar barra lateral' : 'Mostrar barra lateral'}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center rounded-xl p-0.5 bg-slate-100 dark:bg-[#2f2f2f] min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('assistant')}
                className={`px-2.5 sm:px-3 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'assistant'
                    ? 'bg-white dark:bg-[#171717] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 accent-text" />
                <span>Chat IA</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('scanner')}
                className={`px-2.5 sm:px-3 min-h-[36px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'scanner'
                    ? 'bg-white dark:bg-[#171717] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Escáner OCR</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !autoExecuteActions;
                setAutoExecuteActions(next);
                try {
                  localStorage.setItem('nexohogar_ai_auto_execute', String(next));
                } catch {
                  // ignore storage errors
                }
              }}
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                autoExecuteActions
                  ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title={
                autoExecuteActions
                  ? 'Las acciones simples se ejecutan automáticamente (con opción Deshacer)'
                  : 'Pedir confirmación antes de guardar o borrar cambios'
              }
            >
              <Check className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{autoExecuteActions ? 'Auto-ejecutar: Sí' : 'Confirmar antes'}</span>
            </button>
            <button
              type="button"
              onClick={openQuestionsDrawer}
              className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 accent-text" />
              <span className="hidden sm:inline">{ALL_ASSISTANT_QUESTIONS_COUNT} preguntas</span>
              <span className="sm:hidden">{ALL_ASSISTANT_QUESTIONS_COUNT}</span>
            </button>
            {activeTab === 'assistant' && turns.length > 0 && (
              <button
                type="button"
                onClick={handleExportChat}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
                title="Descargar conversación (.txt)"
                aria-label="Descargar conversación"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleNewChat}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
              title="Nuevo chat"
              aria-label="Nuevo chat"
            >
              <SquarePen className="w-4 h-4" />
            </button>
          </div>
        </header>

        {activeTab === 'assistant' ? (
          <>
            {/* Scrollable ChatGPT Conversation Canvas */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-6">
              <div className="max-w-3xl mx-auto w-full h-full">
                {turns.length === 0 ? (
                  <div className="min-h-full flex flex-col items-center justify-center py-8 text-center">
                    <div className="w-11 h-11 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#2f2f2f] flex items-center justify-center mb-4">
                      <Sparkles className="w-5 h-5 accent-text" />
                    </div>
                    <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-white">
                      ¿En qué te ayudo hoy?
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                      Consulta finanzas, agenda, vehículos o compras de {activeFamily?.name || 'tu hogar'}, dicta por voz o adjunta un ticket.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl mt-7 text-left">
                      {STARTER_PROMPTS.map((item) => (
                        <button
                          key={item.title}
                          type="button"
                          disabled={loadingAI}
                          onClick={() => void sendAssistantPrompt(item.prompt)}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#262626] hover:bg-slate-50 dark:hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 space-y-1"
                        >
                          <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                            {item.title}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug block">
                            {item.prompt}
                          </span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={openQuestionsDrawer}
                      className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium accent-text hover:underline"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Explorar las {ALL_ASSISTANT_QUESTIONS_COUNT} preguntas inteligentes
                    </button>
                  </div>
                ) : (
                  <div className="py-6 space-y-6">
                    {turns.map((turn, idx) =>
                      turn.role === 'user' ? (
                        <div key={turn.id} className="flex justify-end">
                          <div className="max-w-[85%] sm:max-w-[75%] rounded-3xl bg-[#f4f4f4] dark:bg-[#2f2f2f] px-4 py-2.5 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-line">
                            {turn.text}
                          </div>
                        </div>
                      ) : (
                        <div key={turn.id} className="flex items-start gap-3.5 sm:gap-4 w-full">
                          <div className="w-7 h-7 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#2f2f2f] flex items-center justify-center shrink-0 mt-0.5">
                            <Sparkles className="w-3.5 h-3.5 accent-text" />
                          </div>
                          <div className="flex-1 min-w-0 space-y-2.5">
                            <p className="text-[15px] leading-7 text-slate-800 dark:text-slate-100 whitespace-pre-line">
                              {turn.text}
                            </p>

                            {turn.pendingAction && (
                              <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#2a2a2a] p-3.5 space-y-2.5">
                                <p className="text-xs font-semibold accent-text">
                                  {turn.pendingAction.confirmationMessage || '¿Confirmas aplicar estos cambios?'}
                                </p>
                                {Array.isArray(turn.pendingAction.actions) && turn.pendingAction.actions.length > 0 && (
                                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                                    {turn.pendingAction.actions.map((act, aIdx) => (
                                      <li key={`${turn.id}_act_${aIdx}`}>{act.summary}</li>
                                    ))}
                                  </ul>
                                )}
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => confirmAssistantAction(turn.id, turn.pendingAction!)}
                                    className="px-3.5 py-2 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Confirmar y aplicar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cancelPendingAction(turn.id)}
                                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            )}

                            {turn.executedLabel && (
                              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 px-3 py-1.5">
                                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 flex-1 min-w-0">
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{turn.executedLabel}</span>
                                </p>
                                {undoByTurnId[turn.id] && undoByTurnId[turn.id].length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUndoTurn(turn.id)}
                                    className="px-2 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 inline-flex items-center gap-1 shrink-0"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Deshacer
                                  </button>
                                )}
                              </div>
                            )}

                            {turn.isError && (
                              <div>
                                <button
                                  type="button"
                                  disabled={loadingAI}
                                  onClick={() => handleRegenerateTurn(idx)}
                                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1.5 disabled:opacity-40"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Reintentar
                                </button>
                              </div>
                            )}

                            <div className="flex items-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyTurn(turn.id, turn.text)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                                title="Copiar respuesta"
                                aria-label="Copiar respuesta"
                              >
                                {copiedTurnId === turn.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={loadingAI}
                                onClick={() => handleRegenerateTurn(idx)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors disabled:opacity-40"
                                title="Volver a consultar"
                                aria-label="Volver a consultar"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    )}

                    {loadingAI && (
                      <div className="flex items-start gap-3.5 sm:gap-4 w-full">
                        <div className="w-7 h-7 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#2f2f2f] flex items-center justify-center shrink-0 mt-0.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin accent-text" />
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 pt-1">
                          Consultando los datos del hogar...
                        </p>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Sticky ChatGPT Composer */}
            <div className="shrink-0 px-3 sm:px-6 pb-3 pt-1 bg-white dark:bg-[#212121]">
              <div className="max-w-3xl mx-auto w-full relative">
                {voiceError && (
                  <div className="mb-2 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
                    <span>{voiceError}</span>
                    <button
                      type="button"
                      onClick={() => setVoiceError(null)}
                      className="text-amber-600 dark:text-amber-300 hover:opacity-80"
                      aria-label="Cerrar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Hidden inputs for quick OCR ticket scanning from the ChatGPT composer */}
                <input
                  ref={chatCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void handleReceiptUpload(e.target.files?.[0] || null);
                    e.currentTarget.value = '';
                  }}
                />
                <input
                  ref={chatFileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    void handleReceiptUpload(e.target.files?.[0] || null);
                    e.currentTarget.value = '';
                  }}
                />

                {attachMenuOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#2f2f2f] shadow-lg p-1.5 z-20 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => chatCameraInputRef.current?.click()}
                      className="w-full px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 text-left"
                    >
                      <Camera className="w-4 h-4 accent-text shrink-0" />
                      Tomar foto de ticket (OCR)
                    </button>
                    <button
                      type="button"
                      onClick={() => chatFileInputRef.current?.click()}
                      className="w-full px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 text-left"
                    >
                      <FileUp className="w-4 h-4 accent-text shrink-0" />
                      Subir factura o imagen (OCR)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        openQuestionsDrawer();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 text-left"
                    >
                      <BookOpen className="w-4 h-4 accent-text shrink-0" />
                      Ver {ALL_ASSISTANT_QUESTIONS_COUNT} preguntas inteligentes
                    </button>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendAssistantPrompt();
                  }}
                  className="rounded-[26px] border border-slate-200 dark:border-white/15 bg-[#f4f4f4] dark:bg-[#2f2f2f] px-3.5 py-2.5 focus-within:border-slate-300 dark:focus-within:border-white/25 transition-colors"
                >
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendAssistantPrompt();
                      }
                    }}
                    placeholder="Pregunta lo que quieras sobre tu hogar..."
                    className="w-full resize-none bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none max-h-36 leading-relaxed px-1"
                  />

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAttachMenuOpen((v) => !v)}
                        className="h-10 px-2.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                        title="Adjuntar ticket o ver opciones"
                      >
                        <Plus className="w-4 h-4" />
                        <span className="hidden sm:inline">Adjuntar OCR</span>
                      </button>

                      <button
                        type="button"
                        onClick={openQuestionsDrawer}
                        className="h-10 px-2.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Guía {ALL_ASSISTANT_QUESTIONS_COUNT}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleVoice}
                        className={`h-10 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          listening
                            ? 'px-3 bg-rose-600 text-white'
                            : 'w-10 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                        }`}
                        title="Dictar comando por voz"
                        aria-label="Dictar comando por voz"
                      >
                        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {listening && <span>Escuchando...</span>}
                      </button>

                      <button
                        type="submit"
                        disabled={loadingAI || !prompt.trim()}
                        className="w-10 h-10 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center disabled:opacity-25 transition-opacity shrink-0"
                        title="Enviar mensaje"
                        aria-label="Enviar mensaje"
                      >
                        {loadingAI ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </form>

                <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 mt-1.5">
                  Conversaciones sincronizadas en la nube · {autoExecuteActions ? 'Ejecuta acciones automáticamente con opción Deshacer.' : 'Solicita confirmación antes de guardar cambios.'}
                </p>
              </div>
            </div>
          </>
        ) : (
          /* Seamless ChatGPT-Styled OCR Scanner Workspace */
          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
            <div className="max-w-3xl mx-auto w-full space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Receipt className="w-5 h-5 accent-text" />
                    Escáner OCR de Tickets y Facturas
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Extrae comercio, fecha, productos, impuestos y total para registrar directo en Finanzas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('assistant')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  Volver al chat
                </button>
              </div>

              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-[#2a2a2a] p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                    <Camera className="w-4 h-4" />
                    Usar cámara
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => void handleReceiptUpload(e.target.files?.[0] || null)}
                    />
                  </label>

                  <label className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#212121] text-slate-800 dark:text-slate-100 text-xs font-medium inline-flex items-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap">
                    <Upload className="w-4 h-4" />
                    Subir imagen o PDF
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => void handleReceiptUpload(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                {scanning && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin accent-text" />
                    Analizando comprobante...
                  </div>
                )}

                {scanError && <p className="text-xs text-rose-500">{scanError}</p>}
                {scanSuccess && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 px-3 py-2">
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      {scanSuccess}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('assistant')}
                      className="text-xs font-medium accent-text hover:underline"
                    >
                      Ir al chat
                    </button>
                  </div>
                )}
              </div>

              {scanResult && (
                <form
                  onSubmit={handleConfirmScannedExpense}
                  className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#2a2a2a] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Revisión de datos detectados antes de guardar
                    </h3>
                    {typeof scanResult.taxes === 'number' && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Subtotal: {formatMoney(scanResult.subtotal || 0, currency)} · Impuestos: {formatMoney(scanResult.taxes, currency)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {scanPreviewUrl && (
                      <div>
                        <img
                          src={scanPreviewUrl}
                          alt="Comprobante escaneado"
                          className="max-h-72 rounded-2xl border border-slate-200 dark:border-white/10 object-contain mx-auto"
                        />
                      </div>
                    )}

                    <div className={scanPreviewUrl ? 'lg:col-span-2 space-y-3' : 'lg:col-span-3 space-y-3'}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Comercio / Descripción</label>
                          <input
                            type="text"
                            required
                            value={recMerchant}
                            onChange={(e) => setRecMerchant(e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Importe total</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={recTotal}
                            onChange={(e) => setRecTotal(e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-sm text-slate-900 dark:text-white font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Fecha</label>
                          <input
                            type="date"
                            required
                            value={recDate}
                            onChange={(e) => setRecDate(e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Clasificación</label>
                          <select
                            value={recType}
                            onChange={(e) => setRecType(e.target.value as typeof recType)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-sm text-slate-900 dark:text-white"
                          >
                            <option value="variable_expense">Gasto variable</option>
                            <option value="fixed_expense">Gasto fijo</option>
                            <option value="extraordinary_expense">Gasto extraordinario</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Categoría</label>
                          <select
                            value={recCategory}
                            onChange={(e) => setRecCategory(e.target.value)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-sm text-slate-900 dark:text-white"
                          >
                            {!allCategoryOptions.includes(recCategory) && <option value={recCategory}>{recCategory}</option>}
                            {allCategoryOptions.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Medio de pago / Cuenta</label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={recPayment}
                              onChange={(e) => setRecPayment(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-2 text-xs text-slate-900 dark:text-white"
                            />
                            <input
                              type="text"
                              value={recAccount}
                              onChange={(e) => setRecAccount(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-2 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      {scanResult.items.length > 0 && (
                        <div className="rounded-xl bg-slate-50 dark:bg-[#212121] p-3 text-xs space-y-1 max-h-36 overflow-y-auto">
                          <p className="font-medium text-slate-600 dark:text-slate-300">Productos detectados:</p>
                          {scanResult.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                              <span>{it.name} {it.quantity ? `(${it.quantity})` : ''}</span>
                              <span className="font-mono tabular-nums">{formatMoney(it.price, currency)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Observaciones</label>
                        <input
                          type="text"
                          value={recNotes}
                          onChange={(e) => setRecNotes(e.target.value)}
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#212121] px-3 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={savingReceipt || !canWrite('finances')}
                          className="min-h-[42px] px-5 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                          {savingReceipt ? 'Guardando...' : 'Confirmar y registrar gasto'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScanResult(null);
                            setScanPreviewUrl(null);
                          }}
                          className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          Descartar
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
