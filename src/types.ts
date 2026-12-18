export type ThemeMode = 'light' | 'dark';
export type AccentColor = 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate';
export type CurrencyCode = 'ARS' | 'USD' | 'EUR' | 'MXN' | 'COP' | 'CLP';

export type FamilyRole = 'primary_admin' | 'secondary_admin' | 'adult' | 'child' | 'custom';
export type PermissionLevel = 'none' | 'view' | 'edit' | 'admin';

export type ModuleKey =
  | 'dashboard'
  | 'chat'
  | 'finances'
  | 'shopping'
  | 'inventory'
  | 'chores'
  | 'garden'
  | 'maintenance'
  | 'vehicles'
  | 'calendar'
  | 'meals'
  | 'health'
  | 'cycle'
  | 'pets'
  | 'documents'
  | 'bills'
  | 'utilities'
  | 'projects'
  | 'education'
  | 'travel'
  | 'contacts'
  | 'loans'
  | 'warranties'
  | 'savings'
  | 'emergency'
  | 'history'
  | 'notifications'
  | 'assistant'
  | 'timeline'
  | 'board'
  | 'rewards'
  | 'expenses_split'
  | 'routines'
  | 'child_growth'
  | 'family_library'
  | 'guest_guide'
  | 'family_turns'
  | 'price_compare'
  | 'procedures'
  | 'family_memories'
  | 'familia_gps'
  | 'family_budgets'
  | 'family_subscriptions'
  | 'family_shifts'
  | 'family_packlists'
  | 'family_allowances'
  | 'family_meetings'
  | 'family_dreams'
  | 'family_settings';

export type ModuleGroupKey =
  | 'principal'
  | 'economia'
  | 'finanzas_pro'
  | 'hogar'
  | 'organizacion'
  | 'planificacion'
  | 'familia_bienestar'
  | 'vida'
  | 'archivo';

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  group: ModuleGroupKey;
  description: string;
  customizable: boolean;
}

export const ALL_MODULES: ModuleDefinition[] = [
  { key: 'dashboard', label: 'Panel Principal', group: 'principal', description: 'Resumen diario, balance y accesos rápidos', customizable: false },
  { key: 'familia_gps', label: 'FAMILIA GPS', group: 'principal', description: 'Mapa en tiempo real, ubicación voluntaria y zonas seguras', customizable: false },
  { key: 'chat', label: 'Mensajes', group: 'principal', description: 'Chat familiar y mensajes privados con audio y archivos', customizable: false },
  { key: 'assistant', label: 'Asistente e Escáner', group: 'principal', description: 'Asistente IA, voz y escaneo de tickets', customizable: true },
  { key: 'board', label: 'Tablón y Votaciones', group: 'principal', description: 'Notas fijadas, claves Wi-Fi, acuerdos y encuestas', customizable: false },
  { key: 'family_turns', label: 'Ruleta y Turnos', group: 'principal', description: 'Turnos rotativos justos y ruleta de decisiones familiares', customizable: true },
  { key: 'notifications', label: 'Notificaciones', group: 'principal', description: 'Bandeja central de alertas y vencimientos', customizable: false },
  { key: 'finances', label: 'Finanzas', group: 'economia', description: 'Ingresos, gastos, cuentas, deudas y reportes PDF/Excel', customizable: true },
  { key: 'expenses_split', label: 'Gastos Compartidos', group: 'economia', description: 'División de cuentas entre integrantes y liquidaciones', customizable: true },
  { key: 'price_compare', label: 'Precios, Ofertas y Tarjetas', group: 'economia', description: 'Comparador por comercio, cupones por día y tarjetas de puntos', customizable: true },
  { key: 'savings', label: 'Ahorros y Objetivos', group: 'economia', description: 'Metas financieras y progreso', customizable: true },
  { key: 'bills', label: 'Facturas y Vencimientos', group: 'economia', description: 'Servicios, emisión, vencimiento y comprobantes', customizable: true },
  { key: 'utilities', label: 'Control de Consumo', group: 'economia', description: 'Lecturas de electricidad, agua y gas', customizable: true },
  { key: 'family_budgets', label: 'Presupuestos y Sobres', group: 'finanzas_pro', description: 'Topes mensuales por categoría y seguimiento real del gasto', customizable: true },
  { key: 'family_subscriptions', label: 'Suscripciones y Cuotas', group: 'finanzas_pro', description: 'Streaming, servicios recurrentes, cuotas y simulación de ahorro', customizable: true },
  { key: 'shopping', label: 'Listas de Compras', group: 'hogar', description: 'Listas compartidas, frecuentes y autogeneradas', customizable: true },
  { key: 'inventory', label: 'Inventario Familiar', group: 'hogar', description: 'Stock, ubicaciones y alertas de faltantes', customizable: true },
  { key: 'chores', label: 'Hogar y Limpieza', group: 'hogar', description: 'Tareas domésticas programadas y cumplimiento', customizable: true },
  { key: 'garden', label: 'Jardín y Exteriores', group: 'hogar', description: 'Pasto, riego, poda, piscina y canaletas', customizable: true },
  { key: 'maintenance', label: 'Mantenimiento del Hogar', group: 'hogar', description: 'Panel integral de vivienda, inventario, reparaciones, planificador, proveedores y presupuestos', customizable: true },
  { key: 'vehicles', label: 'Vehículos', group: 'hogar', description: 'Autos, motos, VTV, seguro, combustible y km', customizable: true },
  { key: 'projects', label: 'Proyectos y Mejoras', group: 'hogar', description: 'Remodelaciones, presupuestos y avances', customizable: true },
  { key: 'loans', label: 'Herramientas y Préstamos', group: 'hogar', description: 'Control de objetos prestados y devoluciones', customizable: true },
  { key: 'warranties', label: 'Garantías y Devoluciones', group: 'hogar', description: 'Alertas de cobertura y fechas límite', customizable: true },
  { key: 'guest_guide', label: 'Guía del Hogar y Llaves', group: 'hogar', description: 'Instrucciones para niñera/invitados, llaves de paso y copias', customizable: true },
  { key: 'family_shifts', label: 'Turnos y Traslados', group: 'organizacion', description: 'Logística semanal, colegio, guardias y uso del vehículo', customizable: true },
  { key: 'family_packlists', label: 'Mochilas y Salidas', group: 'organizacion', description: 'Checklists reutilizables para escuela, deporte, botiquín y viajes', customizable: true },
  { key: 'calendar', label: 'Calendario y Agenda', group: 'planificacion', description: 'Cumpleaños, turnos, trámites y eventos', customizable: true },
  { key: 'procedures', label: 'Trámites y Reclamos', group: 'planificacion', description: 'Gestiones, tickets de reclamo, pasos y vencimientos', customizable: true },
  { key: 'meals', label: 'Cocina y Comidas', group: 'planificacion', description: 'Menú semanal, recetario y lista de ingredientes', customizable: true },
  { key: 'education', label: 'Educación Escolar', group: 'planificacion', description: 'Horarios, tareas, exámenes y cuotas', customizable: true },
  { key: 'travel', label: 'Viajes y Eventos', group: 'planificacion', description: 'Vacaciones, itinerarios, equipaje y fiestas', customizable: true },
  { key: 'family_library', label: 'Películas, Libros y Ocio', group: 'planificacion', description: 'Cine, lecturas, juegos, IPTV y Modo TV familiar', customizable: true },
  { key: 'family_allowances', label: 'Mesadas y Ahorro Infantil', group: 'familia_bienestar', description: 'Saldo personal, premios, metas de ahorro y educación financiera', customizable: true },
  { key: 'family_meetings', label: 'Reuniones y Acuerdos', group: 'familia_bienestar', description: 'Agenda de temas, decisiones del hogar y tareas acordadas', customizable: true },
  { key: 'family_dreams', label: 'Sueños y Metas', group: 'familia_bienestar', description: 'Objetivos visuales con fotografía, anillo circular luminoso y aportes familiares', customizable: true },
  { key: 'health', label: 'Salud Familiar', group: 'vida', description: 'Turnos médicos, vacunas, estudios y recetas', customizable: true },
  { key: 'child_growth', label: 'Crecimiento y Talles', group: 'vida', description: 'Peso, altura, talles, hitos y calculadora pediátrica', customizable: true },
  { key: 'routines', label: 'Rutinas y Hábitos', group: 'vida', description: 'Check-in diario por momento del día y rachas familiares', customizable: true },
  { key: 'family_memories', label: 'Recuerdos y Cápsula', group: 'vida', description: 'Álbum fotográfico familiar y cápsulas del tiempo con fecha', customizable: true },
  { key: 'cycle', label: 'Ciclo Menstrual', group: 'vida', description: 'Módulo privado personal de salud femenina', customizable: true },
  { key: 'pets', label: 'Mascotas', group: 'vida', description: 'Fichas, vacunas, baños y gastos veterinarios', customizable: true },
  { key: 'rewards', label: 'Puntos y Regalos', group: 'vida', description: 'Ranking por tareas, recompensas y lista de deseos', customizable: false },
  { key: 'emergency', label: 'Seguridad y Emergencias', group: 'vida', description: 'Teléfonos útiles, seguros e instrucciones', customizable: true },
  { key: 'documents', label: 'Documentos', group: 'archivo', description: 'Archivo digital en la nube por carpetas', customizable: true },
  { key: 'contacts', label: 'Contactos y Proveedores', group: 'archivo', description: 'Electricistas, plomeros, médicos y presupuestos', customizable: true },
  { key: 'timeline', label: 'Línea de Tiempo', group: 'archivo', description: 'Hitos permanentes de la vivienda', customizable: true },
  { key: 'history', label: 'Estadísticas e Historial', group: 'archivo', description: 'Auditoría cronológica filtrable de actividad', customizable: true },
  { key: 'family_settings', label: 'Familia y Permisos', group: 'principal', description: 'Integrantes, códigos de invitación y módulos', customizable: false },
];

export const V3_NEW_MODULES: ModuleKey[] = [
  'expenses_split',
  'routines',
  'child_growth',
  'family_library',
  'guest_guide',
  'family_turns',
];

export const V4_NEW_MODULES: ModuleKey[] = [
  'price_compare',
  'procedures',
  'family_memories',
];

export const V5_NEW_MODULES: ModuleKey[] = [
  'family_budgets',
  'family_subscriptions',
  'family_shifts',
  'family_packlists',
  'family_allowances',
  'family_meetings',
];

export const V6_NEW_MODULES: ModuleKey[] = ['family_dreams'];

export const DEFAULT_ENABLED_MODULES: ModuleKey[] = ALL_MODULES.map((m) => m.key);

export const ROLE_LABELS: Record<FamilyRole, string> = {
  primary_admin: 'Administrador principal',
  secondary_admin: 'Administrador secundario',
  adult: 'Adulto',
  child: 'Hijo / Hija',
  custom: 'Integrante personalizado',
};

export function defaultPermissionsForRole(role: FamilyRole): Record<string, PermissionLevel> {
  const perms: Record<string, PermissionLevel> = {};
  for (const mod of ALL_MODULES) {
    if (role === 'primary_admin' || role === 'secondary_admin') {
      perms[mod.key] = 'admin';
    } else if (role === 'adult') {
      perms[mod.key] = mod.key === 'family_settings' ? 'view' : 'edit';
    } else if (role === 'child') {
      if (['dashboard', 'chat', 'chores', 'shopping', 'calendar', 'meals', 'education', 'pets', 'notifications', 'assistant', 'board', 'rewards', 'routines', 'family_library', 'family_turns', 'family_memories', 'family_shifts', 'family_packlists', 'family_meetings', 'family_dreams'].includes(mod.key)) {
        perms[mod.key] = 'edit';
      } else if (['inventory', 'garden', 'emergency', 'timeline', 'guest_guide', 'expenses_split', 'price_compare', 'family_budgets', 'family_subscriptions', 'family_allowances'].includes(mod.key)) {
        perms[mod.key] = 'view';
      } else {
        perms[mod.key] = 'none';
      }
    } else {
      perms[mod.key] = mod.key === 'dashboard' || mod.key === 'notifications' ? 'view' : 'none';
    }
  }
  return perms;
}

export const AVATAR_PRESETS = [
  '/src/assets/images/avatar_parent_one_1796482021232.jpg',
  '/src/assets/images/avatar_parent_two_1796482021546.jpg',
  '/src/assets/images/avatar_child_one_1796482022348.jpg',
];

export const HOME_BANNER_IMAGE = '/src/assets/images/family_home_banner_1796482021077.jpg';
export const PET_DEFAULT_AVATAR = '/src/assets/images/pet_companion_avatar_1796482023034.jpg';

export const FINANCE_CATEGORIES: Record<
  'income' | 'fixed_expense' | 'variable_expense' | 'extraordinary_expense',
  string[]
> = {
  fixed_expense: [
    'Alquiler',
    'Hipoteca',
    'Electricidad',
    'Agua',
    'Gas',
    'Internet',
    'Telefonía',
    'Seguros',
    'Impuestos',
    'Educación',
    'Cuotas',
    'Suscripciones',
    'Servicios contratados',
  ],
  variable_expense: [
    'Supermercado',
    'Kiosco',
    'Carnicería',
    'Verdulería',
    'Panadería',
    'Farmacia',
    'Combustible',
    'Transporte',
    'Ropa',
    'Calzado',
    'Peluquería',
    'Restaurantes',
    'Entretenimiento',
    'Salidas',
    'Compras personales',
  ],
  extraordinary_expense: [
    'Reparaciones',
    'Electrodomésticos',
    'Muebles',
    'Emergencias',
    'Gastos médicos imprevistos',
    'Remodelaciones',
    'Compras importantes',
    'Mudanzas',
  ],
  income: [
    'Sueldos',
    'Trabajos independientes',
    'Pensiones',
    'Alquileres cobrados',
    'Intereses',
    'Otros ingresos',
  ],
};

export const SHOPPING_CATEGORIES = [
  'Supermercado',
  'Carnicería',
  'Verdulería',
  'Panadería',
  'Farmacia',
  'Ferretería',
  'Limpieza',
  'Ropa',
  'Electrónica',
  'Compras generales',
];

export const INVENTORY_CATEGORIES = [
  'Alimentos',
  'Bebidas',
  'Limpieza',
  'Higiene personal',
  'Botiquín y Farmacia',
  'Herramientas',
  'Electrodomésticos',
  'Muebles',
  'Equipos electrónicos',
  'Elementos de jardín',
];

export const CHORE_PRESETS = [
  'Barrer',
  'Limpiar pisos',
  'Pasar aspiradora',
  'Limpiar cocina y hornallas',
  'Desengrasar campana y horno',
  'Lavar platos y ordenar mesada',
  'Lavar baños',
  'Desinfectar griferías y espejos',
  'Limpiar ventanas y vidrios',
  'Lavar ropa blanca y color',
  'Colgar, doblar y guardar ropa',
  'Planchar prendas',
  'Cambiar sábanas y fundas',
  'Limpiar heladera y freezer',
  'Revisar alacena y vencimientos',
  'Ordenar habitaciones',
  'Ordenar placares y cajones',
  'Desempolvar muebles y repisas',
  'Sacar basura y separar reciclaje',
  'Sanitizar picaportes e interruptores',
  'Limpiar lavadero',
  'Ordenar entrada y calzado',
  'Limpiar garage o baulera',
  'Ventilar todos los ambientes',
  'Limpiar filtros de aire acondicionado',
  'Lavar cortinas o tapizados',
  'Ordenar escritorio y papeles',
  'Limpiar patio interno / balcón',
];

export const GARDEN_PRESETS = [
  'Cortar el pasto',
  'Desmalezar bordes y canteros',
  'Regar plantas y macetas',
  'Regar césped',
  'Podar árboles y arbustos',
  'Podar rosales y cercos vivos',
  'Fertilizar tierra y césped',
  'Controlar plagas y hormigas',
  'Limpiar patios y veredas',
  'Barrer hojas secas y compostar',
  'Mantener piscinas y medir cloro/pH',
  'Pasar barrefondo y limpiar filtro de piscina',
  'Limpiar canaletas y desagües pluviales',
  'Revisar iluminación exterior y sensores',
  'Limpiar parrilla y quincho',
  'Lavar muebles de jardín',
  'Revisar mangueras y aspersores',
  'Sembrar huerta de estación',
  'Trasplantar macetas',
  'Proteger o pintar maderas exteriores',
  'Limpiar frente, rejas y portón',
  'Revisar cierre perimetral',
];

export interface VehicleServicePreset {
  id: string;
  label: string;
  group: string;
  baseLogType: VehicleLog['logType'];
  applicableTypes?: Vehicle['vehicleType'][];
  nextOilIntervalKm?: number;
  triggersExpiry?: 'vtv' | 'insurance' | 'tax';
}

export const VEHICLE_TYPE_LABELS: Record<Vehicle['vehicleType'], string> = {
  car: 'Automóvil / Sedán',
  suv: 'SUV / 4x4',
  pickup: 'Camioneta / Pick-up',
  van: 'Utilitario / Van',
  motorcycle: 'Motocicleta',
  scooter: 'Scooter / Moto urbana',
  truck: 'Camión',
  bicycle: 'Bicicleta / E-bike',
};

export const VEHICLE_COLOR_SWATCHES = [
  { label: 'Gris plata', hex: '#cbd5e1' },
  { label: 'Blanco perla', hex: '#f8fafc' },
  { label: 'Negro grafito', hex: '#1e293b' },
  { label: 'Azul océano', hex: '#2563eb' },
  { label: 'Rojo carmesí', hex: '#dc2626' },
  { label: 'Verde bosque', hex: '#059669' },
  { label: 'Ámbar cobre', hex: '#d97706' },
];

const FOUR_WHEELERS: Vehicle['vehicleType'][] = ['car', 'suv', 'pickup', 'van', 'truck'];
const TWO_WHEELERS_MOTOR: Vehicle['vehicleType'][] = ['motorcycle', 'scooter'];
const ALL_MOTOR_VEHICLES: Vehicle['vehicleType'][] = ['car', 'suv', 'pickup', 'van', 'truck', 'motorcycle', 'scooter'];

export const VEHICLE_SERVICE_CATEGORIES: VehicleServicePreset[] = [
  // Motor, Aceite y Servis
  { id: 'oil_change', label: 'Cambio de aceite de motor', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: ALL_MOTOR_VEHICLES, nextOilIntervalKm: 10000 },
  { id: 'oil_synthetic', label: 'Cambio de aceite sintético + aditivo', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: ALL_MOTOR_VEHICLES, nextOilIntervalKm: 12000 },
  { id: 'oil_moto_4t', label: 'Cambio de aceite moto 4T / 2T y tamiz', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: TWO_WHEELERS_MOTOR, nextOilIntervalKm: 3000 },
  { id: 'oil_filters_full', label: 'Cambio de aceite y todos los filtros', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: ALL_MOTOR_VEHICLES, nextOilIntervalKm: 10000 },
  { id: 'service_programado', label: 'Service / Servis completo programado', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: ALL_MOTOR_VEHICLES, nextOilIntervalKm: 10000 },
  { id: 'service_mayor', label: 'Service mayor (distribución + fluidos + bujías)', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'filtro_aire', label: 'Cambio o limpieza de filtro de aire', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'filtro_aceite', label: 'Cambio de filtro de aceite', group: 'Motor, Aceite y Servis', baseLogType: 'oil_change', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'filtro_combustible', label: 'Cambio de filtro de combustible / nafta / gasoil', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'filtro_habitaculo', label: 'Cambio de filtro de habitáculo / polen', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'cambio_acelerador', label: 'Cambio de cable / comando de acelerador', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'cuerpo_aceleracion', label: 'Limpieza de cuerpo de aceleración / mariposa', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'carburador_moto', label: 'Limpieza, regulación y carburación', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'bujias', label: 'Cambio de bujías (estándar / iridio) y cables', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'inyectores', label: 'Limpieza ultrasónica y calibración de inyectores', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'correa_distribucion', label: 'Cambio de kit de distribución (correa/cadena + tensores)', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'cadena_distribucion_moto', label: 'Cambio de cadena de distribución y guías (moto)', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'correa_poliv', label: 'Cambio de correa poli-V / accesorios', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'regulacion_valvulas', label: 'Regulación de luz de válvulas', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'tapa_cilindros', label: 'Junta de tapa de cilindros / plano / rectificación', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'junta_motor', label: 'Cambio de juntas / retenes / pérdidas de aceite', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'soporte_motor', label: 'Cambio de soportes / patas de motor', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'turbo_intercooler', label: 'Service de turbo / mangueras e intercooler', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'piston_aros_moto', label: 'Cambio de pistón, aros y cilindro (motor moto)', group: 'Motor, Aceite y Servis', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },

  // Frenos, Embrague y Transmisión
  { id: 'pastillas_freno', label: 'Cambio de pastillas de freno delanteras / traseras', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair' },
  { id: 'cintas_freno', label: 'Cambio de cintas / zapatas de freno trasero', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'discos_campanas', label: 'Cambio o rectificado de discos / campanas', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair' },
  { id: 'caliper_freno', label: 'Reparación de mordaza / caliper y pistón de freno', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair' },
  { id: 'liquido_frenos', label: 'Purga y cambio de líquido de frenos DOT3/DOT4', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair' },
  { id: 'sensor_abs', label: 'Revisión / cambio de sensor o módulo ABS', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'embrague', label: 'Cambio de kit de embrague / placa y disco', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'cable_embrague', label: 'Cambio de cable de embrague o bomba hidráulica', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'caja_transmision', label: 'Service de caja manual / automática / diferencial', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'transmision_moto', label: 'Kit de transmisión moto (cadena, piñón y corona)', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'tension_cadena', label: 'Limpieza, tensión y lubricación de cadena', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ['motorcycle', 'bicycle'] },
  { id: 'variador_scooter', label: 'Service de variador, correa y rodillos CVT (scooter)', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ['scooter', 'motorcycle'] },
  { id: 'transmision_bici', label: 'Regulación de cambios, descarrilador y piñón (bici)', group: 'Frenos, Embrague y Transmisión', baseLogType: 'repair', applicableTypes: ['bicycle'] },

  // Suspensión, Dirección y Tren
  { id: 'amortiguadores', label: 'Cambio de amortiguadores y espirales', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'monoshock_moto', label: 'Service o cambio de monoshock / suspensión trasera', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'barrales_horquilla', label: 'Cambio de retenes y aceite de barrales / horquilla', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: ['motorcycle', 'scooter', 'bicycle'] },
  { id: 'cristo_direccion', label: 'Cambio de rulemanes de cristo / juego de dirección', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: ['motorcycle', 'scooter', 'bicycle'] },
  { id: 'tren_delantero', label: 'Tren delantero (bujes, rótulas, extremos, parrillas)', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'caja_direccion', label: 'Cremallera / bomba hidráulica / fluido dirección', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'semiejes', label: 'Homocinética, fuelles, tricetas y semiejes', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'rodamientos', label: 'Cambio de rulemanes / rodamientos de rueda', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair' },
  { id: 'horquillon_bujes', label: 'Bujes de horquillón trasero / bieletas', group: 'Suspensión, Dirección y Tren', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },

  // Neumáticos y Ruedas
  { id: 'cambio_cubiertas', label: 'Cambio de cubiertas / neumáticos nuevos', group: 'Neumáticos y Ruedas', baseLogType: 'tires' },
  { id: 'cubierta_trasera_moto', label: 'Cambio de cubierta trasera + cámara / válvula', group: 'Neumáticos y Ruedas', baseLogType: 'tires', applicableTypes: ['motorcycle', 'scooter', 'bicycle'] },
  { id: 'alineacion_balanceo', label: 'Alineación y balanceo computarizado', group: 'Neumáticos y Ruedas', baseLogType: 'tires', applicableTypes: FOUR_WHEELERS },
  { id: 'rotacion_neumaticos', label: 'Rotación y control de desgaste de neumáticos', group: 'Neumáticos y Ruedas', baseLogType: 'tires', applicableTypes: FOUR_WHEELERS },
  { id: 'pinchadura', label: 'Reparación de pinchadura / vulcanizado / cámara', group: 'Neumáticos y Ruedas', baseLogType: 'tires' },
  { id: 'centrado_llanta', label: 'Centrado de llanta y tensado de rayos', group: 'Neumáticos y Ruedas', baseLogType: 'tires', applicableTypes: ['motorcycle', 'bicycle'] },

  // Electricidad, Batería y Diagnóstico
  { id: 'bateria', label: 'Cambio de batería (12V / AGM / Gel / E-bike)', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair' },
  { id: 'alternador', label: 'Reparación de alternador / estator / regulador voltaje', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'arranque', label: 'Reparación de motor de arranque / burro / bendix', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'cdi_bobina_moto', label: 'Cambio de bobina de alta / CDI / captor encendido', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'luces_lamparas', label: 'Cambio de faros, lámparas LED / guiños / stop', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair' },
  { id: 'fusibles_scanner', label: 'Diagnóstico con escáner OBD2 / inyección / electricidad', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'tablero_sensores', label: 'Sensor de velocidad / velocímetro / tripa tablero', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'alarma_gps', label: 'Instalación o service de alarma / rastreador GPS', group: 'Electricidad, Batería y Diagnóstico', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },

  // Refrigeración, Escape y Clima
  { id: 'refrigerante', label: 'Cambio de líquido refrigerante y limpieza de circuito', group: 'Refrigeración, Clima y Escape', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'radiador_bomba', label: 'Radiador, termostato, electroventilador o bomba agua', group: 'Refrigeración, Clima y Escape', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'aire_acondicionado', label: 'Carga de gas y service de aire acondicionado', group: 'Refrigeración, Clima y Escape', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'escape', label: 'Reparación o cambio de escape / silenciador / junta', group: 'Refrigeración, Clima y Escape', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'sonda_catalizador', label: 'Cambio de sonda lambda / catalizador / DPF', group: 'Refrigeración, Clima y Escape', baseLogType: 'repair', applicableTypes: ALL_MOTOR_VEHICLES },

  // Carrocería, Comandos y Seguridad
  { id: 'espejos_manubrio', label: 'Cambio de espejos, manijas, palancas o manubrio', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair' },
  { id: 'cachas_plasticos', label: 'Cambio o reparación de cachas, guardabarros o carenado', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair', applicableTypes: TWO_WHEELERS_MOTOR },
  { id: 'parabrisas_escobillas', label: 'Cambio de parabrisas, luneta o escobillas', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'chapa_pintura', label: 'Trabajo de chapa, paragolpes y pintura', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'asiento_tapizado', label: 'Retapizado de asiento o fundas / baúl / portaequipaje', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair' },
  { id: 'levanta_cristales', label: 'Levantavidrios eléctrico / cerraduras / cierre central', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair', applicableTypes: FOUR_WHEELERS },
  { id: 'control_bici_completo', label: 'Service integral de bicicleta (frenos, rayos, caja, engrase)', group: 'Carrocería, Cristales y Accesorios', baseLogType: 'repair', applicableTypes: ['bicycle'] },

  // Combustible, Documentación y Cuidado
  { id: 'combustible_carga', label: 'Carga de combustible (Nafta / Gasoil / GNC)', group: 'Combustible, Documentación y Cuidado', baseLogType: 'fuel', applicableTypes: ALL_MOTOR_VEHICLES },
  { id: 'vtv_rto', label: 'VTV / RTO / Revisión técnica obligatoria', group: 'Combustible, Documentación y Cuidado', baseLogType: 'insurance_tax', applicableTypes: ALL_MOTOR_VEHICLES, triggersExpiry: 'vtv' },
  { id: 'seguro_vehiculo', label: 'Pago / renovación de seguro', group: 'Combustible, Documentación y Cuidado', baseLogType: 'insurance_tax', triggersExpiry: 'insurance' },
  { id: 'patente_impuesto', label: 'Pago de patente / impuesto automotor', group: 'Combustible, Documentación y Cuidado', baseLogType: 'insurance_tax', applicableTypes: ALL_MOTOR_VEHICLES, triggersExpiry: 'tax' },
  { id: 'oblea_gnc', label: 'Renovación oblea GNC / prueba hidráulica', group: 'Combustible, Documentación y Cuidado', baseLogType: 'insurance_tax', applicableTypes: FOUR_WHEELERS },
  { id: 'lavado_detailing', label: 'Lavado completo / chasis / pulido y detailing', group: 'Combustible, Documentación y Cuidado', baseLogType: 'other' },
  { id: 'cochera_estacionamiento', label: 'Cochera mensual / estacionamiento / peajes', group: 'Combustible, Documentación y Cuidado', baseLogType: 'other' },
  { id: 'cerrajeria_auxilio', label: 'Cerrajería, grúa, auxilio mecánico u otro gasto', group: 'Combustible, Documentación y Cuidado', baseLogType: 'other' },
];

export const DOCUMENT_FOLDERS = [
  { id: 'facturas', label: 'Facturas' },
  { id: 'recibos', label: 'Recibos' },
  { id: 'dni', label: 'DNI e Identidad' },
  { id: 'contratos', label: 'Contratos' },
  { id: 'escrituras', label: 'Escrituras' },
  { id: 'seguros', label: 'Seguros' },
  { id: 'garantias', label: 'Garantías' },
  { id: 'manuales', label: 'Manuales' },
  { id: 'comprobantes', label: 'Comprobantes' },
  { id: 'fotos', label: 'Fotografías importantes' },
] as const;

export function formatMoney(amount: number, currency: CurrencyCode = 'ARS'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'ARS' || currency === 'CLP' || currency === 'COP' ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `$${safeAmount.toLocaleString('es-AR')}`;
  }
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nowTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Interfaces matching Firestore documents
export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  defaultFamilyId?: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  birthDate?: string;
  bloodType?: string;
  allergies?: string;
  emergencyNotes?: string;
}

export interface UserMembership {
  uid: string;
  familyId: string;
  familyName: string;
  role: FamilyRole;
}

export interface Family {
  id: string;
  name: string;
  currency: CurrencyCode;
  ownerUid: string;
  enabledModules: ModuleKey[];
  emergencyInstructions?: string;
  insuranceSummary?: string;
  documentsLocationNote?: string;
}

export interface FamilyMember {
  uid: string;
  familyId: string;
  displayName: string;
  photoURL?: string;
  role: FamilyRole;
  customRoleName?: string;
  inviteCode?: string;
  status: 'active' | 'revoked';
  permissions: Record<string, PermissionLevel>;
  locationConsent?: boolean;
  locationAlertsEnabled?: boolean;
  locationStoppedAt?: { toDate: () => Date } | Date | unknown;
}

export interface FamilyInvite {
  code: string;
  familyId: string;
  familyName: string;
  assignedRole: Exclude<FamilyRole, 'primary_admin'>;
  customRoleName?: string;
  maxUses: number;
  usedCount: number;
  status: 'active' | 'revoked' | 'exhausted';
  expiresAt: { toDate: () => Date } | Date | unknown;
  createdByUid: string;
}

export interface FinanceTransaction {
  id: string;
  familyId: string;
  type: 'income' | 'fixed_expense' | 'variable_expense' | 'extraordinary_expense';
  amount: number;
  date: string;
  time: string;
  description: string;
  category: string;
  subcategory?: string;
  memberUid: string;
  memberName: string;
  paymentMethod: string;
  accountName: string;
  isRecurring: boolean;
  installmentInfo?: string;
  receiptAttachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface FinanceAccountItem {
  id: string;
  familyId: string;
  kind: 'account' | 'debt' | 'subscription' | 'budget' | 'goal';
  name: string;
  subtype?: string;
  currentAmount: number;
  targetAmount: number;
  monthlyCost?: number;
  dueDate?: string;
  installmentsPaid?: number;
  installmentsTotal?: number;
  ownerName?: string;
  status: 'active' | 'completed' | 'paused';
  notes?: string;
  createdByUid: string;
}

export interface ShoppingList {
  id: string;
  familyId: string;
  name: string;
  scope: 'shared' | 'personal';
  isFrequent: boolean;
  estimatedBudget?: number;
  availableMoney?: number;
  createdByUid: string;
}

export interface ShoppingItem {
  id: string;
  familyId: string;
  listId: string;
  name: string;
  quantity: string;
  estimatedPrice: number;
  category: string;
  assigneeName?: string;
  checked: boolean;
  purchasedAt?: string;
  purchaseMode?: 'unit' | 'pack';
  packCalcMode?: 'unit_in_pack' | 'pack_price';
  unitPrice?: number;
  purchasedQty?: number;
  packUnits?: number;
  actualPrice?: number;
  financeTxId?: string;
  receiptAttachmentId?: string;
  barcode?: string;
  brand?: string;
  presentation?: string;
  description?: string;
  imageUrl?: string;
  qtyCount?: number;
  unitEstimatedPrice?: number;
  createdByUid: string;
}

export interface BarcodeProduct {
  id: string;
  familyId: string;
  barcode: string;
  name: string;
  brand?: string;
  description?: string;
  presentation?: string;
  category: string;
  imageUrl?: string;
  source: 'openfoodfacts' | 'custom';
  lastPrice?: number;
  scanCount: number;
  createdByUid: string;
}

export interface InventoryItem {
  id: string;
  familyId: string;
  name: string;
  category: string;
  quantity: number;
  minStock: number;
  unit: string;
  location: string;
  purchaseDate?: string;
  expiryDate?: string;
  condition: 'optimal' | 'low' | 'missing' | 'expired' | 'damaged';
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface HouseholdTask {
  id: string;
  familyId: string;
  area: 'home' | 'garden';
  title: string;
  category: string;
  assigneeName: string;
  dueDate: string;
  dueTime?: string;
  frequency: 'once' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'custom';
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  completedBy?: string;
  completedAt?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface HomeAsset {
  id: string;
  familyId: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  serialNumber?: string;
  purchaseDate?: string;
  installDate?: string;
  price: number;
  status: 'operational' | 'needs_maintenance' | 'in_repair' | 'retired';
  location?: string;
  description?: string;
  warrantyExpiry?: string;
  returnDeadline?: string;
  warrantyConditions?: string;
  warrantyAlertDays?: number;
  providerName?: string;
  photoAttachmentId?: string;
  manualAttachmentId?: string;
  certificateAttachmentId?: string;
  documentAttachmentIds?: string[];
  notes?: string;
  createdByUid: string;
}

export interface RepairRecord {
  id: string;
  familyId: string;
  targetId?: string;
  targetName: string;
  date: string;
  issue: string;
  location?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assigneeName?: string;
  budgetAmount?: number;
  workDone?: string;
  resultNotes?: string;
  technician?: string;
  providerId?: string;
  cost: number;
  nextMaintenanceDate?: string;
  status: 'pending' | 'in_review' | 'quoted' | 'in_progress' | 'completed' | 'cancelled';
  problemPhotoId?: string;
  receiptAttachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface Vehicle {
  id: string;
  familyId: string;
  vehicleType: 'car' | 'suv' | 'pickup' | 'van' | 'motorcycle' | 'scooter' | 'truck' | 'bicycle';
  make: string;
  model: string;
  year: number;
  plate: string;
  mileage: number;
  fuelType: string;
  colorHex?: string;
  insuranceExpiry?: string;
  vtvExpiry?: string;
  taxExpiry?: string;
  nextOilChangeKm?: number;
  oilIntervalKm?: number;
  vinOrChassis?: string;
  tireNote?: string;
  attachmentId?: string;
  createdByUid: string;
}

export interface VehicleLog {
  id: string;
  familyId: string;
  vehicleId: string;
  logType: 'fuel' | 'oil_change' | 'tires' | 'repair' | 'insurance_tax' | 'other';
  serviceCategory?: string;
  date: string;
  mileage: number;
  liters?: number;
  cost: number;
  workshop?: string;
  nextDueDate?: string;
  nextDueKm?: number;
  warrantyNote?: string;
  receiptAttachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface CalendarEvent {
  id: string;
  familyId: string;
  title: string;
  category: 'birthday' | 'anniversary' | 'medical' | 'meeting' | 'school' | 'event' | 'errand' | 'reservation' | 'travel';
  date: string;
  time: string;
  location?: string;
  assigneeName: string;
  reminderLabel?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface MealEntry {
  id: string;
  familyId: string;
  entryType: 'plan' | 'recipe';
  dayOfWeek?: string;
  mealSlot: 'breakfast' | 'lunch' | 'snack' | 'dinner';
  title: string;
  isFavorite: boolean;
  ingredients: string[];
  instructions?: string;
  createdByUid: string;
}

export interface HealthRecord {
  id: string;
  familyId: string;
  memberName: string;
  recordType: 'appointment' | 'vaccine' | 'study' | 'medication' | 'consultation';
  title: string;
  date: string;
  doctor?: string;
  clinic?: string;
  dosageOrDetail?: string;
  privacyLevel: 'family' | 'private_owner';
  ownerUid: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface CycleLog {
  id: string;
  uid: string;
  startDate: string;
  endDate?: string;
  flowLevel: 'spotting' | 'light' | 'medium' | 'heavy';
  crampsLevel: 'none' | 'mild' | 'moderate' | 'severe';
  mood?: string;
  sleepHours?: number;
  energyLevel: 'low' | 'medium' | 'high';
  ovulationTest: 'not_taken' | 'negative' | 'positive';
  symptoms?: string;
  notes?: string;
}

export interface CycleSettings {
  uid: string;
  averageCycleDays: number;
  averagePeriodDays: number;
}

export interface PetProfile {
  id: string;
  familyId: string;
  name: string;
  species: string;
  breed?: string;
  birthDate?: string;
  weightKg?: number;
  vetName?: string;
  feedingPlan: string;
  photoUrl?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface PetLog {
  id: string;
  familyId: string;
  petId: string;
  logType: 'vaccine' | 'deworming' | 'medication' | 'vet' | 'bath' | 'expense';
  title: string;
  date: string;
  nextDueDate?: string;
  cost: number;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface FamilyDocument {
  id: string;
  familyId: string;
  title: string;
  folder: 'facturas' | 'recibos' | 'dni' | 'contratos' | 'escrituras' | 'seguros' | 'garantias' | 'manuales' | 'comprobantes' | 'fotos';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  attachmentId?: string;
  uploadedByName?: string;
  isRestrictedToAdmins: boolean;
  notes?: string;
  createdByUid: string;
}

export interface ServiceBill {
  id: string;
  familyId: string;
  serviceName: string;
  company: string;
  referenceNumber?: string;
  amount: number;
  issueDate?: string;
  dueDate: string;
  paidDate?: string;
  status: 'pending' | 'due_soon' | 'overdue' | 'paid';
  receiptAttachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface UtilityReading {
  id: string;
  familyId: string;
  utilityType: 'electricity' | 'water' | 'gas';
  date: string;
  readingValue: number;
  consumptionDelta: number;
  unit: string;
  cost: number;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface HomeProject {
  id: string;
  familyId: string;
  title: string;
  category: string;
  budget: number;
  spent: number;
  progressPercent: number;
  assigneeName?: string;
  startDate?: string;
  targetDate?: string;
  materials?: string;
  checklistJson?: string;
  attachmentId?: string;
  status: 'planned' | 'in_progress' | 'completed';
  notes?: string;
  createdByUid: string;
}

export interface EducationItem {
  id: string;
  familyId: string;
  studentName: string;
  itemType: 'schedule' | 'homework' | 'exam' | 'meeting' | 'fee' | 'supply';
  subject: string;
  title: string;
  date?: string;
  time?: string;
  amount?: number;
  status: 'pending' | 'completed';
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface TripOrCelebration {
  id: string;
  familyId: string;
  kind: 'trip' | 'celebration';
  title: string;
  destinationOrVenue?: string;
  startDate: string;
  endDate?: string;
  budget: number;
  spent: number;
  lodgingOrTheme?: string;
  transportOrGifts?: string;
  itinerary?: string;
  checklist?: string;
  attachmentId?: string;
  createdByUid: string;
}

export interface ProviderContact {
  id: string;
  familyId: string;
  name: string;
  specialty: string;
  phone: string;
  address?: string;
  isEmergency: boolean;
  lastQuoteOrWork?: string;
  notes?: string;
  createdByUid: string;
}

export interface ToolLoan {
  id: string;
  familyId: string;
  itemName: string;
  personName: string;
  direction: 'lent' | 'borrowed';
  category?: string;
  condition?: string;
  loanDate: string;
  expectedReturnDate?: string;
  returnedDate?: string;
  status: 'active' | 'returned' | 'overdue';
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface TimelineEntry {
  id: string;
  familyId: string;
  title: string;
  module: string;
  date: string;
  amount?: number;
  actorName: string;
  description?: string;
  isMilestone: boolean;
  photoAttachmentId?: string;
  createdByUid: string;
}

export interface FamilyNotification {
  id: string;
  familyId: string;
  title: string;
  message: string;
  module: string;
  severity: 'info' | 'warning' | 'urgent';
  targetUid: string;
  dueDate?: string;
  readBy: string[];
  createdByUid: string;
}

export interface CustomCategory {
  id: string;
  familyId: string;
  scope: 'finance' | 'shopping' | 'task' | 'custom_field';
  parentType: string;
  name: string;
  subcategories: string[];
  createdByUid: string;
}

export interface AssistantChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pendingAction?: Record<string, unknown>;
  executedLabel?: string;
  isError?: boolean;
}

export interface AssistantChatSession {
  id: string;
  uid: string;
  familyId: string;
  title: string;
  updatedAtMs: number;
  turns: AssistantChatTurn[];
}

export interface FamilyNote {
  id: string;
  familyId: string;
  title: string;
  content: string;
  category: 'acuerdo' | 'wifi_claves' | 'aviso' | 'regla' | 'recado';
  color: 'amber' | 'teal' | 'indigo' | 'rose' | 'slate';
  pinned: boolean;
  authorName: string;
  attachmentId?: string;
  createdByUid: string;
}

export interface FamilyPoll {
  id: string;
  familyId: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  status: 'open' | 'closed';
  closesAt?: string;
  authorName: string;
  createdByUid: string;
}

export interface FamilyRewardItem {
  id: string;
  familyId: string;
  kind: 'reward' | 'wishlist' | 'bonus';
  title: string;
  description?: string;
  pointsCost: number;
  estimatedPrice?: number;
  targetMemberName?: string;
  linkOrStore?: string;
  status: 'available' | 'claimed' | 'delivered';
  claimedByUid?: string;
  claimedByName?: string;
  attachmentId?: string;
  createdByUid: string;
}

export interface FamilyChatMessage {
  id: string;
  familyId: string;
  channelId: string;
  participants: string[];
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string;
  messageType: 'text' | 'image' | 'file' | 'audio';
  text: string;
  attachmentId?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  audioDurationSec?: number;
  replyToId?: string;
  replyToSenderName?: string;
  replyToSnippet?: string;
  reactions: Record<string, string[]>;
  readBy: string[];
  pinned: boolean;
  pinnedBy?: string;
  editedAtMs?: number;
  deleted: boolean;
  createdAtMs: number;
  createdByUid: string;
}

export interface GardenPlantGrowthLog {
  id: string;
  date: string;
  heightCm?: number;
  note: string;
  attachmentId?: string;
}

export interface GardenPlant {
  id: string;
  familyId: string;
  commonName: string;
  scientificName: string;
  speciesSource?: string;
  speciesExternalId?: string;
  familyName?: string;
  genusName?: string;
  category: 'Interior' | 'Exterior' | 'Patio' | 'Jardín delantero' | 'Jardín trasero' | 'Terraza' | 'Balcón' | 'Huerta' | 'Macetas';
  location: string;
  potType?: string;
  dimensions?: string;
  healthStatus: 'saludable' | 'atencion' | 'tratamiento' | 'critica';
  isFavorite: boolean;
  incorporatedDate: string;
  wateringEveryDays?: number;
  lastWateredDate?: string;
  lastPrunedDate?: string;
  lastFertilizedDate?: string;
  sunExposure?: string;
  attachmentId?: string;
  externalPhotoUrl?: string;
  growthLogsJson?: string;
  notes?: string;
  createdByUid: string;
}

export interface GardenCanvasElement {
  id: string;
  kind: 'bed' | 'tree' | 'shrub' | 'flower' | 'lawn' | 'path' | 'stone' | 'seating' | 'light' | 'furniture' | 'pool' | 'pot';
  label: string;
  scientificName?: string;
  xM: number;
  yM: number;
  wM: number;
  hM: number;
  rotationDeg?: number;
  colorHex: string;
  sunZone?: 'sol' | 'media_sombra' | 'sombra';
  notes?: string;
}

export interface GardenDesign {
  id: string;
  familyId: string;
  name: string;
  projectType:
    | 'Jardín delantero'
    | 'Jardín trasero'
    | 'Patio'
    | 'Terraza'
    | 'Balcón'
    | 'Parque'
    | 'Canteros'
    | 'Espacios verdes'
    | 'Veredas'
    | 'Alrededor de piscinas';
  lengthM: number;
  widthM: number;
  areaM2: number;
  orientation?: string;
  location?: string;
  soilType?: string;
  sunZones?: string;
  waterAvailability?: string;
  slope?: string;
  styleTemplate: string;
  elementsJson?: string;
  materialsJson?: string;
  estimatedCost?: number;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface GardenDiagnostic {
  id: string;
  familyId: string;
  plantId?: string;
  plantName: string;
  category: string;
  symptoms: string;
  matchedTitle: string;
  matchedScientific?: string;
  sourceName: string;
  sourceUrl?: string;
  precautions?: string;
  treatmentNotes?: string;
  date: string;
  status: 'active' | 'monitoring' | 'resolved';
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface GardenCrop {
  id: string;
  familyId: string;
  cropName: string;
  scientificName?: string;
  variety?: string;
  bedOrLocation?: string;
  sownDate: string;
  expectedHarvestDate?: string;
  quantityOrArea?: string;
  status: 'semillero' | 'crecimiento' | 'floracion' | 'cosecha' | 'finalizado';
  companions?: string;
  sourceName?: string;
  sourceUrl?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface GardenMaterial {
  id: string;
  familyId: string;
  name: string;
  category:
    | 'macetas'
    | 'palas'
    | 'rastrillos'
    | 'tijeras'
    | 'mangueras'
    | 'regaderas'
    | 'sistemas de riego'
    | 'tierra'
    | 'sustratos'
    | 'piedras'
    | 'fertilizantes'
    | 'semillas'
    | 'herramientas';
  quantity: number;
  neededQty?: number;
  unit: string;
  condition: 'nuevo' | 'bueno' | 'desgastado' | 'reparar' | 'faltante';
  purchaseDate?: string;
  price?: number;
  projectId?: string;
  projectName?: string;
  notes?: string;
  createdByUid: string;
}

export interface SharedExpense {
  id: string;
  familyId: string;
  groupName: string;
  title: string;
  amount: number;
  date: string;
  paidByName: string;
  splitType: 'equal' | 'custom' | 'settlement';
  participants: string[];
  splits: Record<string, number>;
  settled: boolean;
  financeTxId?: string;
  notes?: string;
  createdByUid: string;
}

export interface FamilyRoutine {
  id: string;
  familyId: string;
  title: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  assigneeName: string;
  category: string;
  targetPerWeek: number;
  completedDates: string[];
  active: boolean;
  reminderTime?: string;
  notes?: string;
  createdByUid: string;
}

export interface ChildGrowthRecord {
  id: string;
  familyId: string;
  childName: string;
  date: string;
  weightKg?: number;
  heightCm?: number;
  headCircumferenceCm?: number;
  clothingSize?: string;
  shoeSize?: string;
  milestone?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface FamilyLibraryItem {
  id: string;
  familyId: string;
  mediaType: 'movie' | 'book' | 'game' | 'place';
  title: string;
  creatorOrAuthor?: string;
  platformOrLocation?: string;
  status: 'pending' | 'in_progress' | 'completed';
  rating?: number;
  isFavorite: boolean;
  recommendedBy?: string;
  borrowedBy?: string;
  notes?: string;
  externalSource?: string;
  externalId?: string;
  posterUrl?: string;
  mediaSubtype?: string;
  releaseYear?: string;
  genresSummary?: string;
  createdByUid: string;
}

export interface HomeGuideItem {
  id: string;
  familyId: string;
  category: 'wifi_tech' | 'security_keys' | 'utilities_valves' | 'babysitter' | 'pets_care' | 'trash_recycling' | 'general';
  title: string;
  content: string;
  location?: string;
  keyHolderName?: string;
  keyStatus?: 'at_home' | 'lent' | 'lost';
  includeInGuestCard: boolean;
  attachmentId?: string;
  createdByUid: string;
}

export interface FamilyTurnItem {
  id: string;
  familyId: string;
  kind: 'rotation' | 'wheel_preset';
  title: string;
  participants: string[];
  currentIndex: number;
  counts: Record<string, number>;
  recentHistory: string[];
  lastRotatedDate?: string;
  lastResult?: string;
  notes?: string;
  createdByUid: string;
}

export interface FamilyIptvList {
  id: string;
  familyId: string;
  name: string;
  sourceType: 'url' | 'file' | 'provider';
  url?: string;
  username?: string;
  password?: string;
  enabled: boolean;
  channelCount: number;
  movieCount: number;
  seriesCount: number;
  lastUpdated: string;
  createdByUid: string;
}

export interface FamilyIptvChannel {
  id: string;
  familyId: string;
  listId: string;
  name: string;
  streamUrl: string;
  logoUrl?: string;
  groupTitle: string;
  category: 'live_tv' | 'movie' | 'series' | 'sports' | 'news' | 'kids' | 'music' | 'documentary' | 'other';
  tvgId?: string;
  tvgName?: string;
  isFavorite: boolean;
  lastPlayedAt?: string;
  createdByUid: string;
}

export interface PriceRecord {
  id: string;
  familyId: string;
  productName: string;
  brand?: string;
  category: string;
  storeName: string;
  price: number;
  quantityAmount: number;
  quantityUnit: 'g' | 'kg' | 'ml' | 'l' | 'un';
  unitNormalizedPrice: number;
  observedDate: string;
  isOffer: boolean;
  notes?: string;
  createdByUid: string;
}

export interface DealCoupon {
  id: string;
  familyId: string;
  kind: 'coupon' | 'bank_promo' | 'loyalty_card';
  title: string;
  storeOrBank: string;
  discountLabel?: string;
  codeOrCardNumber?: string;
  validDays: string[];
  expiryDate?: string;
  maxCapAmount?: number;
  holderName?: string;
  pointsBalance?: number;
  used: boolean;
  notes?: string;
  createdByUid: string;
}

export interface FamilyProcedure {
  id: string;
  familyId: string;
  kind: 'procedure' | 'claim';
  title: string;
  entityOrCompany: string;
  referenceCode?: string;
  personName: string;
  status: 'pending' | 'in_progress' | 'waiting_response' | 'resolved';
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  amountInDispute?: number;
  steps: string[];
  completedSteps: string[];
  followUpNotes: string[];
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface FamilyMemory {
  id: string;
  familyId: string;
  kind: 'memory' | 'capsule';
  title: string;
  album: 'Viajes' | 'Cumpleaños' | 'Logros' | 'Día a día' | 'Mascotas' | 'Hogar' | 'Cápsula';
  memoryDate: string;
  unlockDate?: string;
  location?: string;
  taggedMembers: string[];
  story: string;
  attachmentId?: string;
  isFavorite: boolean;
  opened: boolean;
  authorName: string;
  createdByUid: string;
}

export interface FamilyLocation {
  id: string;
  uid: string;
  familyId: string;
  memberName: string;
  photoURL?: string;
  lat: number;
  lng: number;
  accuracy: number;
  heading?: number;
  speed?: number;
  platform?: 'android' | 'ios' | 'web';
  sharing: boolean;
  createdAt?: { toDate: () => Date } | Date | unknown;
  updatedAt?: { toDate: () => Date } | Date | unknown;
}

export interface FamilySafeZone {
  id: string;
  familyId: string;
  name: string;
  zoneType: 'home' | 'school' | 'work' | 'other';
  addressLabel?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  alertOnEnter: boolean;
  alertOnExit: boolean;
  watchedMemberUids: string[];
  active: boolean;
  createdByUid: string;
}

export interface FamilyBudget {
  id: string;
  familyId: string;
  monthKey: string;
  category: string;
  budgetLimit: number;
  notes?: string;
  createdByUid: string;
}

export interface FamilySubscription {
  id: string;
  familyId: string;
  name: string;
  kind: 'subscription' | 'installment';
  category: string;
  amount: number;
  billingCycle: 'monthly' | 'yearly';
  billingDay: number;
  paymentMethod?: string;
  ownerName?: string;
  installmentsPaid?: number;
  installmentsTotal?: number;
  status: 'active' | 'paused' | 'cancelled';
  notes?: string;
  createdByUid: string;
}

export interface FamilyShift {
  id: string;
  familyId: string;
  title: string;
  category: 'school_run' | 'activity' | 'work_shift' | 'medical' | 'car_use' | 'other';
  dayOfWeek: 'Lunes' | 'Martes' | 'Miércoles' | 'Jueves' | 'Viernes' | 'Sábado' | 'Domingo';
  timeSlot: string;
  responsibleName: string;
  passengerOrTarget?: string;
  vehicleOrMethod?: string;
  status: 'scheduled' | 'in_progress' | 'done';
  notes?: string;
  createdByUid: string;
}

export interface FamilyPacklist {
  id: string;
  familyId: string;
  title: string;
  category: 'school' | 'sports' | 'medical' | 'baby' | 'weekend' | 'trip' | 'other';
  ownerName: string;
  items: string[];
  checkedItems: string[];
  notes?: string;
  createdByUid: string;
}

export interface FamilyAllowance {
  id: string;
  familyId: string;
  memberName: string;
  balance: number;
  periodicAmount: number;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  goalName?: string;
  goalTarget?: number;
  recentMovements: string[];
  notes?: string;
  createdByUid: string;
}

export interface FamilyMeeting {
  id: string;
  familyId: string;
  kind: 'topic' | 'agreement';
  title: string;
  proposedBy: string;
  responsibleName?: string;
  meetingDate: string;
  status: 'pending' | 'agreed' | 'completed' | 'archived';
  linkedTaskId?: string;
  notes?: string;
  createdByUid: string;
}

export type DreamCategory =
  | 'Vehículos'
  | 'Hogar'
  | 'Viajes'
  | 'Tecnología'
  | 'Educación'
  | 'Familia'
  | 'Emprendimientos'
  | 'Ahorro'
  | 'Otros';

export type DreamRingColor = 'emerald' | 'cyan' | 'indigo' | 'amber' | 'rose' | 'orange';

export interface DreamMovement {
  id: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  date: string;
  memberUid: string;
  memberName: string;
  note?: string;
}

export interface FamilyDream {
  id: string;
  familyId: string;
  title: string;
  category: DreamCategory;
  targetAmount: number;
  savedAmount: number;
  ringColor: DreamRingColor;
  photoUrl: string;
  estimatedDate?: string;
  description?: string;
  notes?: string;
  status: 'active' | 'completed' | 'paused';
  movementsJson: string;
  createdByUid: string;
}

export interface HomeMaintenancePlan {
  id: string;
  familyId: string;
  title: string;
  category: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom';
  customIntervalDays?: number;
  nextDate: string;
  lastDoneDate?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'paused';
  assigneeName: string;
  assetId?: string;
  assetName?: string;
  location?: string;
  estimatedCost?: number;
  providerName?: string;
  reminderDaysBefore?: number;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface HomeMaintenanceExpense {
  id: string;
  familyId: string;
  kind: 'quote' | 'expense';
  title: string;
  category: string;
  amount: number;
  date: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  providerName?: string;
  providerId?: string;
  assetId?: string;
  assetName?: string;
  repairId?: string;
  planId?: string;
  quoteGroup?: string;
  validUntil?: string;
  attachmentId?: string;
  notes?: string;
  createdByUid: string;
}

export interface HomeHistoryLog {
  id: string;
  familyId: string;
  eventType: 'maintenance' | 'repair' | 'improvement' | 'installation' | 'inspection' | 'warranty';
  title: string;
  description: string;
  date: string;
  performedBy: string;
  cost: number;
  budgetAmount?: number;
  assetId?: string;
  assetName?: string;
  location?: string;
  photoAttachmentId?: string;
  invoiceAttachmentId?: string;
  notes?: string;
  createdByUid: string;
}

