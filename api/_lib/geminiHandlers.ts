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

    const safeContext = typeof contextSummary === 'string' ? contextSummary.slice(0, 36000) : '';
    const safeDate = typeof currentDate === 'string' ? currentDate.slice(0, 30) : new Date().toISOString().slice(0, 10);

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .filter(
            (h): h is { role: string; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              typeof (h as { role?: unknown }).role === 'string' &&
              typeof (h as { text?: unknown }).text === 'string'
          )
          .map((h) => `${h.role === 'user' ? 'Usuario' : 'Asistente'}: ${h.text.slice(0, 400)}`)
          .join('\n')
      : '';

    const ai = getGeminiClient();

    const response = await generateWithRetry(ai, {
      contents: `Fecha actual: ${safeDate}

Contexto completo real del hogar:
${safeContext}

${safeHistory ? `Historial reciente de esta conversación:\n${safeHistory}\n` : ''}Instrucción o pregunta del usuario:
"${prompt.trim()}"`,
      config: {
        systemInstruction: `Eres el Asistente Inteligente Familiar de NexoHogar. Respondes siempre en español claro, útil, estructurado y preciso.
Analiza la intención del usuario y clasifícala en una de las siguientes operaciones:
- "add_shopping_item": Agregar uno o varios productos a la lista de compras (usa "items" cuando haya múltiples productos o "itemName"/"quantity"/"estimatedPrice"/"shoppingCategory" si es uno).
- "log_expense": Registrar un gasto (extrae amount, description, financeType ["fixed_expense" | "variable_expense" | "extraordinary_expense"], category, paymentMethod, date).
- "log_income": Registrar un ingreso (extrae amount, description, category, date).
- "create_task": Crear tarea de hogar o jardín (extrae title, area ["home" | "garden"], date, time, priority ["low" | "medium" | "high"], frequency ["once" | "daily" | "weekly" | "monthly"], category, assigneeName).
- "create_event": Programar evento o recordatorio en calendario (extrae title, date, time, eventCategory, location, assigneeName).
- "create_bill": Crear una factura de servicio pendiente (extrae serviceName, company, amount, date como fecha de vencimiento YYYY-MM-DD).
- "create_repair": Crear una reparación o mantenimiento del hogar pendiente (extrae targetName, issue, cost, date).
- "create_vehicle_log": Registrar carga de combustible o mantenimiento de vehículo (extrae vehicleName, logType ["fuel" | "oil_change" | "tires" | "repair" | "insurance_tax" | "other"], serviceCategory, cost, mileage, liters, date, notes).
- "create_project": Crear un proyecto de mejora del hogar (extrae title, category, budget, date, notes).
- "create_loan": Registrar préstamo de herramienta u objeto (extrae itemName, personName, direction ["lent" | "borrowed"], date como devolución esperada, notes).
- "create_pet_log": Registrar vacuna, baño o visita veterinaria de mascota (extrae petName, logType ["vaccine" | "deworming" | "medication" | "vet" | "bath" | "expense"], title, date, nextDueDate, cost, notes).
- "query_answer": Responder consultas, análisis, comparaciones, resúmenes, consejos de ahorro, organización semanal, recetas con inventario o redacción de mensajes usando EXCLUSIVAMENTE los datos reales del contexto provisto.
- "unknown": Solo si la solicitud no tiene relación alguna con el hogar ni puede responderse.

Reglas estrictas:
1. Para TODA acción de escritura (todas excepto "query_answer" y "unknown"), SIEMPRE solicita confirmación resumiendo exactamente qué se va a guardar en "confirmationMessage" y marca "requiresConfirmation": true.
2. Para consultas ("query_answer"), marca "requiresConfirmation": false y da una respuesta completa, clara y directa en "reply" citando montos, fechas, nombres y cifras reales del contexto.
3. Si un módulo no tiene datos cargados en el contexto, indícalo con honestidad sin inventar cifras ficticias, y aporta igual una recomendación práctica útil basada en lo que sí existe.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              description:
                'Una de: add_shopping_item, log_expense, log_income, create_task, create_event, create_bill, create_repair, create_vehicle_log, create_project, create_loan, create_pet_log, query_answer, unknown',
            },
            requiresConfirmation: { type: Type.BOOLEAN },
            reply: { type: Type.STRING, description: 'Respuesta completa y clara en español para el usuario' },
            confirmationMessage: {
              type: Type.STRING,
              description: 'Pregunta de confirmación clara cuando requiresConfirmation es true',
            },
            payload: {
              type: Type.OBJECT,
              properties: {
                itemName: { type: Type.STRING },
                quantity: { type: Type.STRING },
                estimatedPrice: { type: Type.NUMBER },
                shoppingCategory: { type: Type.STRING },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      itemName: { type: Type.STRING },
                      quantity: { type: Type.STRING },
                      estimatedPrice: { type: Type.NUMBER },
                      shoppingCategory: { type: Type.STRING },
                    },
                  },
                },
                amount: { type: Type.NUMBER },
                description: { type: Type.STRING },
                financeType: { type: Type.STRING },
                category: { type: Type.STRING },
                paymentMethod: { type: Type.STRING },
                date: { type: Type.STRING },
                time: { type: Type.STRING },
                title: { type: Type.STRING },
                area: { type: Type.STRING },
                priority: { type: Type.STRING },
                frequency: { type: Type.STRING },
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
                personName: { type: Type.STRING },
                direction: { type: Type.STRING },
                petName: { type: Type.STRING },
                nextDueDate: { type: Type.STRING },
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
