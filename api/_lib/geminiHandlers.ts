import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentParameters } from '@google/genai';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseGeminiError(err: unknown): { status: number; userMessage: string; isTransient: boolean } {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  let code = 500;
  let apiStatus = '';
  let apiMessage = rawMessage;

  const anyErr = err as { status?: number; code?: number };
  if (typeof anyErr?.status === 'number') code = anyErr.status;
  else if (typeof anyErr?.code === 'number') code = anyErr.code;

  try {
    const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { error?: { code?: number; status?: string; message?: string } };
      if (typeof parsed?.error?.code === 'number') code = parsed.error.code;
      if (typeof parsed?.error?.status === 'string') apiStatus = parsed.error.status;
      if (typeof parsed?.error?.message === 'string') apiMessage = parsed.error.message;
    }
  } catch {
    // ignore non-JSON error message
  }

  const lower = `${apiStatus} ${apiMessage}`.toLowerCase();
  const is503 =
    code === 503 ||
    apiStatus === 'UNAVAILABLE' ||
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded');
  const is429 =
    code === 429 || apiStatus === 'RESOURCE_EXHAUSTED' || lower.includes('quota') || lower.includes('rate limit');
  const isNetwork =
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed') ||
    code === 502 ||
    code === 504;

  if (is503 || isNetwork) {
    return {
      status: 503,
      userMessage: 'El servicio de IA está experimentando alta demanda temporal. Intenta nuevamente en unos segundos.',
      isTransient: true,
    };
  }
  if (is429) {
    return {
      status: 429,
      userMessage: 'Se alcanzó temporalmente el límite de consultas de IA. Espera unos segundos e intenta de nuevo.',
      isTransient: true,
    };
  }
  if (code === 401 || code === 403 || apiStatus === 'PERMISSION_DENIED') {
    return {
      status: 403,
      userMessage: 'La clave de API no tiene permisos activos para este modelo. Verifica la configuración de GEMINI_API_KEY.',
      isTransient: false,
    };
  }
  return {
    status: code >= 400 && code < 600 ? code : 500,
    userMessage: apiMessage || 'Error al procesar la solicitud con IA.',
    isTransient: code >= 500,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonResponseText(text: string | undefined): Record<string, unknown> {
  const cleaned = (text ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as Record<string, unknown>;
}

async function generateWithRetry(ai: GoogleGenAI, params: Omit<GenerateContentParameters, 'model'>) {
  const baseConfig = params.config ?? {};
  const attempts: Array<{ model: string; delayBeforeMs: number; useLowThinking: boolean }> = [
    { model: 'gemini-4-hydrogen', delayBeforeMs: 0, useLowThinking: true },
    { model: 'gemini-4-hydrogen', delayBeforeMs: 900, useLowThinking: true },
    { model: 'gemini-3.1-flash-lite', delayBeforeMs: 1400, useLowThinking: false },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i += 1) {
    const attempt = attempts[i];
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      return await ai.models.generateContent({
        ...params,
        model: attempt.model,
        config: attempt.useLowThinking
          ? { ...baseConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : baseConfig,
      });
    } catch (err) {
      lastError = err;
      const parsed = parseGeminiError(err);
      if (!parsed.isTransient && i === 0) {
        throw err;
      }
    }
  }
  throw lastError;
}

export async function handleAssistantRequest(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      prompt?: unknown;
      contextSummary?: unknown;
      currentDate?: unknown;
      history?: unknown;
    };

    const { prompt, contextSummary, currentDate, history } = body;

    if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 2000) {
      return {
        status: 400,
        body: { error: 'La instrucción debe ser un texto válido de hasta 2000 caracteres.' },
      };
    }

    const safeContext = typeof contextSummary === 'string' ? contextSummary.slice(0, 48000) : '';
    const safeDate = typeof currentDate === 'string' ? currentDate.slice(0, 30) : new Date().toISOString().slice(0, 10);

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (h): h is { role: string; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              typeof (h as { role?: unknown }).role === 'string' &&
              typeof (h as { text?: unknown }).text === 'string'
          )
          .map((h) => `${h.role === 'user' ? 'Usuario' : 'Asistente'}: ${h.text.slice(0, 500)}`)
          .join('\n')
      : '';

    const ai = getGeminiClient();

    const response = await generateWithRetry(ai, {
      contents: `Fecha actual: ${safeDate}

Contexto completo real del hogar (incluye los [id:...] exactos de cada registro):
${safeContext}

${safeHistory ? `Historial reciente de esta conversación:\n${safeHistory}\n` : ''}Instrucción o pregunta del usuario:
"${prompt.trim()}"`,
      config: {
        systemInstruction: `Eres el Asistente Inteligente Familiar de NexoHogar. Respondes en español claro, directo, útil y preciso.
Además de responder preguntas con cifras reales, puedes EJECUTAR ACCIONES COMPLETAS (agregar, modificar/editar, completar, pagar y eliminar) en TODOS los módulos del hogar usando el arreglo "actions".

Módulos y operaciones válidas en "actions":
1. module: "finances"
   - operation: "add" | "update" | "delete"
   - Para "add": extrae amount, description, financeType ("income" para ingresos/sueldos/cobros, "fixed_expense", "variable_expense", "extraordinary_expense"), category (ej. "Sueldos", "Trabajos independientes", "Otros ingresos", "Supermercado", "Verdulería", "Carnicería", "Combustible", "Restaurantes", "Electricidad", etc.), paymentMethod, accountName, date (YYYY-MM-DD), isRecurring.
   - Para "update" o "delete": busca el movimiento en el contexto y coloca su id exacto en "targetId" (sin los corchetes ni "id:"), además de "matchText" descriptivo y los campos modificados en payload.
2. module: "accounts" (cuentas bancarias/billeteras, deudas, suscripciones, presupuestos, metas de ahorro)
   - operation: "add" | "update" | "pay" | "delete"
   - payload: accountKind ("account" | "debt" | "subscription" | "budget" | "goal"), title/description (nombre), currentAmount, targetAmount, deltaAmount (si suma o resta al saldo actual, ej: "sumé 20000 a la meta" o "pagué 15000 de la deuda"), monthlyCost, date (dueDate), status ("active" | "completed" | "paused").
3. module: "shoppingItems"
   - operation: "add" | "toggle" | "complete" | "update" | "delete"
   - Para agregar varios productos distintos, emite una acción "add" por producto (con itemName, quantity, estimatedPrice, shoppingCategory) O múltiples entradas.
   - Para marcar como comprado ("complete" o "toggle", con checked: true/false), editar o borrar un producto existente, coloca su "targetId" del contexto y "matchText".
4. module: "inventory"
   - operation: "add" | "update" | "delete"
   - payload: itemName/title, category, quantity (número en quantityNum o amount), minStock, unit (ej. "u", "kg", "lt"), location (ej. "Alacena", "Heladera"), deltaAmount (si suma/resta stock), condition ("optimal" | "low" | "missing" | "expired" | "damaged").
5. module: "tasks"
   - operation: "add" | "complete" | "update" | "delete"
   - payload: title, area ("home" | "garden"), category, assigneeName, date (dueDate), time (dueTime), priority ("low" | "medium" | "high"), frequency ("once" | "daily" | "weekly" | "biweekly" | "monthly" | "custom"), status ("pending" | "in_progress" | "completed").
6. module: "events"
   - operation: "add" | "update" | "delete"
   - payload: title, eventCategory ("birthday" | "anniversary" | "medical" | "meeting" | "school" | "event" | "errand" | "reservation" | "travel"), date, time, location, assigneeName, notes.
7. module: "bills"
   - operation: "add" | "pay" | "update" | "delete"
   - payload: serviceName, company, amount, date (dueDate), status ("pending" | "paid"), notes.
8. module: "notifications" (alertas / avisos push al resto de la familia)
   - operation: "add" | "delete"
   - payload: title, message (texto del aviso), severity ("info" | "warning" | "urgent"), date (dueDate), category (módulo relacionado).
9. module: "familyNotes" (notas del tablón familiar / Wi-Fi / acuerdos / recados)
   - operation: "add" | "update" | "delete"
   - payload: title, content, noteCategory ("acuerdo" | "wifi_claves" | "aviso" | "regla" | "recado"), pinned (bool).
10. module: "repairs", "vehicleLogs", "petLogs", "loans", "projects"
   - operation: "add" | "complete" | "update" | "delete"
   - Para vehicleLogs incluye vehicleName; para petLogs incluye petName; para loans direction ("lent"|"borrowed"), personName, itemName; para projects budget, spent, progressPercent.

Reglas estrictas:
- Si el usuario pide una o varias acciones claras (ej. "ingresé 150000 de sueldo", "borra el gasto de café", "marca como comprada la leche y agrega pan", "cambia el monto de X a 5000", "recuérdame mañana a las 10 pagar internet"):
  1) Llena "actions" con todas las acciones necesarias en orden.
  2) En "reply", confirma de manera natural y concisa qué hiciste (o qué vas a hacer si requiere confirmación).
  3) Marca "isAmbiguous": false y "requiresConfirmation": false salvo si es una eliminación masiva (más de 3 registros a borrar de golpe) o si realmente falta información crítica o no se identifica qué registro borrar/editar.
- Si es ambiguo (ej: "borra ese gasto" cuando hay varios recientes distintos o falta el monto al registrar un gasto/ingreso), deja "actions": [], marca "isAmbiguous": true y pregunta claramente en "reply" qué dato falta.
- Para consultas o análisis sin escritura ("query_answer"), deja "actions": [], "requiresConfirmation": false, "isAmbiguous": false, y da una respuesta completa usando EXCLUSIVAMENTE los datos reales del contexto.
- Cuando referencies un registro existente del contexto para update/complete/toggle/pay/delete, copia el identificador exacto que aparece dentro de [id:...] en "targetId".`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              description:
                'execute_actions, query_answer, o unknown',
            },
            requiresConfirmation: { type: Type.BOOLEAN },
            isAmbiguous: { type: Type.BOOLEAN },
            reply: { type: Type.STRING, description: 'Respuesta natural en español para el usuario' },
            confirmationMessage: { type: Type.STRING },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  module: { type: Type.STRING },
                  operation: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  targetId: { type: Type.STRING },
                  matchText: { type: Type.STRING },
                  payload: {
                    type: Type.OBJECT,
                    properties: {
                      amount: { type: Type.NUMBER },
                      deltaAmount: { type: Type.NUMBER },
                      currentAmount: { type: Type.NUMBER },
                      targetAmount: { type: Type.NUMBER },
                      monthlyCost: { type: Type.NUMBER },
                      accountKind: { type: Type.STRING },
                      description: { type: Type.STRING },
                      financeType: { type: Type.STRING },
                      category: { type: Type.STRING },
                      paymentMethod: { type: Type.STRING },
                      accountName: { type: Type.STRING },
                      date: { type: Type.STRING },
                      time: { type: Type.STRING },
                      isRecurring: { type: Type.BOOLEAN },
                      itemName: { type: Type.STRING },
                      quantity: { type: Type.STRING },
                      quantityNum: { type: Type.NUMBER },
                      minStock: { type: Type.NUMBER },
                      unit: { type: Type.STRING },
                      estimatedPrice: { type: Type.NUMBER },
                      actualPrice: { type: Type.NUMBER },
                      shoppingCategory: { type: Type.STRING },
                      checked: { type: Type.BOOLEAN },
                      condition: { type: Type.STRING },
                      title: { type: Type.STRING },
                      area: { type: Type.STRING },
                      priority: { type: Type.STRING },
                      frequency: { type: Type.STRING },
                      status: { type: Type.STRING },
                      assigneeName: { type: Type.STRING },
                      location: { type: Type.STRING },
                      eventCategory: { type: Type.STRING },
                      serviceName: { type: Type.STRING },
                      company: { type: Type.STRING },
                      targetName: { type: Type.STRING },
                      issue: { type: Type.STRING },
                      cost: { type: Type.NUMBER },
                      vehicleName: { type: Type.STRING },
                      logType: { type: Type.STRING },
                      serviceCategory: { type: Type.STRING },
                      mileage: { type: Type.NUMBER },
                      liters: { type: Type.NUMBER },
                      notes: { type: Type.STRING },
                      budget: { type: Type.NUMBER },
                      spent: { type: Type.NUMBER },
                      progressPercent: { type: Type.NUMBER },
                      personName: { type: Type.STRING },
                      direction: { type: Type.STRING },
                      petName: { type: Type.STRING },
                      nextDueDate: { type: Type.STRING },
                      severity: { type: Type.STRING },
                      message: { type: Type.STRING },
                      content: { type: Type.STRING },
                      noteCategory: { type: Type.STRING },
                      pinned: { type: Type.BOOLEAN },
                    },
                  },
                },
                required: ['module', 'operation', 'summary'],
              },
            },
          },
          required: ['intent', 'requiresConfirmation', 'reply'],
        },
      },
    });

    const parsed = parseJsonResponseText(response.text);
    return { status: 200, body: parsed };
  } catch (err) {
    console.error('Error en /api/gemini/assistant:', err);
    const { status, userMessage, isTransient } = parseGeminiError(err);
    return { status, body: { error: userMessage, retryable: isTransient } };
  }
}

export async function handleScanReceiptRequest(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      imageBase64?: unknown;
      mimeType?: unknown;
    };

    const { imageBase64, mimeType } = body;

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (
      typeof imageBase64 !== 'string' ||
      imageBase64.length < 20 ||
      imageBase64.length > 8_000_000 ||
      typeof mimeType !== 'string' ||
      !allowedMimes.includes(mimeType)
    ) {
      return {
        status: 400,
        body: { error: 'Formato de comprobante inválido o demasiado grande.' },
      };
    }

    const ai = getGeminiClient();
    const response = await generateWithRetry(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: `Analiza este ticket, factura o comprobante de compra y extrae todos los datos financieros estructurados en español.
Si algún campo no es visible, usa un valor razonable (fecha actual si falta fecha, 0 si no hay impuestos discriminados).
Sugiere la categoría más apropiada entre: Supermercado, Carnicería, Verdulería, Panadería, Farmacia, Combustible, Transporte, Restaurantes, Electricidad, Agua, Gas, Internet, Educación, Reparaciones, Electrodomésticos, Ropa, Compras personales.
Sugiere financeType entre: fixed_expense, variable_expense, extraordinary_expense.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant: { type: Type.STRING, description: 'Nombre del comercio o empresa emisora' },
            date: { type: Type.STRING, description: 'Fecha YYYY-MM-DD' },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantity: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                },
                required: ['name', 'price'],
              },
            },
            subtotal: { type: Type.NUMBER },
            taxes: { type: Type.NUMBER },
            total: { type: Type.NUMBER },
            suggestedCategory: { type: Type.STRING },
            suggestedFinanceType: { type: Type.STRING },
            paymentMethod: { type: Type.STRING },
            notes: { type: Type.STRING },
          },
          required: ['merchant', 'date', 'items', 'total', 'suggestedCategory', 'suggestedFinanceType'],
        },
      },
    });

    const parsed = parseJsonResponseText(response.text);
    return { status: 200, body: parsed };
  } catch (err) {
    console.error('Error en /api/gemini/scan-receipt:', err);
    const { status, userMessage, isTransient } = parseGeminiError(err);
    return { status, body: { error: userMessage, retryable: isTransient } };
  }
}
