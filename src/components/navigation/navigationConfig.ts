import type { ModuleKey } from '../../types';

export type NavCategoryId =
  | 'inicio'
  | 'familia'
  | 'finanzas'
  | 'compras'
  | 'hogar'
  | 'organizacion'
  | 'herramientas'
  | 'configuracion'
  | 'todas';

export interface NavCategoryDef {
  id: NavCategoryId;
  label: string;
  description: string;
  modules: ModuleKey[];
  sectionDividerBefore?: boolean;
}

export interface SubmoduleLink {
  subKey: string;
  label: string;
  hint?: string;
}

export interface RelatedModuleLink {
  module: ModuleKey;
  label: string;
}

export const NAV_CATEGORIES: NavCategoryDef[] = [
  {
    id: 'inicio',
    label: 'Inicio',
    description: 'Resumen diario, mapa familiar, mensajes y avisos',
    modules: ['dashboard', 'familia_gps', 'chat', 'notifications', 'board', 'assistant'],
  },
  {
    id: 'familia',
    label: 'Familia',
    description: 'Bienestar, salud, crecimiento, rutinas, recuerdos y mascotas',
    modules: [
      'family_allowances',
      'family_meetings',
      'health',
      'child_growth',
      'routines',
      'family_memories',
      'rewards',
      'cycle',
      'emergency',
    ],
  },
  {
    id: 'finanzas',
    label: 'Finanzas',
    description: 'Ingresos, gastos, sueños y metas, cuentas, servicios y presupuestos',
    modules: [
      'finances',
      'family_dreams',
      'bills',
      'family_budgets',
      'family_subscriptions',
      'savings',
      'expenses_split',
      'utilities',
    ],
  },
  {
    id: 'compras',
    label: 'Compras',
    description: 'Listas compartidas, comparador de precios, ofertas y tarjetas',
    modules: ['shopping', 'price_compare'],
  },
  {
    id: 'hogar',
    label: 'Hogar',
    description: 'Limpieza, mantenimiento, jardín, inventario, mascotas y vehículos',
    modules: [
      'chores',
      'maintenance',
      'garden',
      'inventory',
      'pets',
      'vehicles',
      'projects',
      'warranties',
      'guest_guide',
    ],
  },
  {
    id: 'organizacion',
    label: 'Organización',
    description: 'Calendario, turnos, mochilas, comidas, educación y ocio',
    modules: [
      'calendar',
      'family_shifts',
      'family_packlists',
      'family_turns',
      'meals',
      'education',
      'travel',
      'procedures',
      'family_library',
    ],
  },
  {
    id: 'herramientas',
    label: 'Herramientas',
    description: 'Documentos, contactos técnicos, préstamos y auditoría',
    modules: ['loans', 'documents', 'contacts', 'timeline', 'history'],
  },
  {
    id: 'configuracion',
    label: 'Configuración',
    description: 'Integrantes, permisos, códigos de invitación y apariencia',
    modules: ['family_settings'],
    sectionDividerBefore: true,
  },
  {
    id: 'todas',
    label: 'Todas las funciones',
    description: 'Explorar todos los módulos activos de NexoHogar',
    modules: [],
  },
];

export const MODULE_SUBMODULES: Partial<Record<ModuleKey, SubmoduleLink[]>> = {
  maintenance: [
    { subKey: 'dashboard', label: 'Panel de mantenimiento' },
    { subKey: 'repairs', label: 'Reparaciones' },
    { subKey: 'assets', label: 'Inventario' },
    { subKey: 'planner', label: 'Planificador preventivo' },
    { subKey: 'providers', label: 'Profesionales' },
    { subKey: 'budgets', label: 'Presupuestos y gastos' },
    { subKey: 'warranties', label: 'Garantías' },
    { subKey: 'calendar', label: 'Calendario técnico' },
    { subKey: 'history', label: 'Historial' },
    { subKey: 'reports', label: 'Informes PDF / Excel' },
  ],
  finances: [
    { subKey: 'movements', label: 'Resumen y movimientos' },
    { subKey: 'income', label: 'Ingresos' },
    { subKey: 'expense', label: 'Gastos' },
    { subKey: 'accounts', label: 'Cuentas y saldos' },
    { subKey: 'budgets', label: 'Presupuestos' },
    { subKey: 'stats', label: 'Estadísticas' },
    { subKey: 'goals', label: 'Metas financieras' },
    { subKey: 'history', label: 'Historial contable' },
  ],
  garden: [
    { subKey: 'panel', label: 'Panel Principal' },
    { subKey: 'myplants', label: 'Mis Plantas' },
    { subKey: 'identify', label: 'Identificar Planta' },
    { subKey: 'search', label: 'Buscador Botánico' },
    { subKey: 'diagnostics', label: 'Diagnóstico' },
    { subKey: 'pests', label: 'Plagas y Enfermedades' },
    { subKey: 'designer', label: 'Diseñador 2D' },
    { subKey: 'huerta', label: 'Huerta y Cultivos' },
    { subKey: 'calendar', label: 'Calendario de Jardín' },
    { subKey: 'watering', label: 'Riego y Clima' },
    { subKey: 'materials', label: 'Materiales' },
    { subKey: 'reports', label: 'Informes' },
  ],
  documents: [
    { subKey: 'all', label: 'Todas las carpetas' },
    { subKey: 'facturas', label: 'Facturas' },
    { subKey: 'recibos', label: 'Recibos' },
    { subKey: 'dni', label: 'DNI e Identidad' },
    { subKey: 'contratos', label: 'Contratos' },
    { subKey: 'escrituras', label: 'Escrituras' },
    { subKey: 'seguros', label: 'Seguros' },
    { subKey: 'garantias', label: 'Garantías' },
    { subKey: 'manuales', label: 'Manuales' },
    { subKey: 'fotos', label: 'Fotografías' },
  ],
  family_dreams: [
    { subKey: 'Todas', label: 'Todos los sueños' },
    { subKey: 'Vehículos', label: 'Vehículos' },
    { subKey: 'Hogar', label: 'Hogar' },
    { subKey: 'Viajes', label: 'Viajes' },
    { subKey: 'Tecnología', label: 'Tecnología' },
    { subKey: 'Educación', label: 'Educación' },
    { subKey: 'Emprendimientos', label: 'Emprendimientos' },
  ],
  family_library: [
    { subKey: 'inicio', label: 'Inicio y Cartelera' },
    { subKey: 'estrenos', label: 'Estrenos' },
    { subKey: 'peliculas', label: 'Películas' },
    { subKey: 'series', label: 'Series' },
    { subKey: 'plataformas', label: 'Por plataformas' },
    { subKey: 'mi_lista', label: 'Mi lista' },
    { subKey: 'ocio_libros', label: 'Libros y juegos' },
  ],
};

export const MODULE_RELATED_ACCESS: Partial<Record<ModuleKey, RelatedModuleLink[]>> = {
  dashboard: [
    { module: 'finances', label: 'Finanzas' },
    { module: 'shopping', label: 'Listas de Compras' },
    { module: 'maintenance', label: 'Mantenimiento' },
    { module: 'calendar', label: 'Calendario' },
  ],
  maintenance: [
    { module: 'warranties', label: 'Garantías y Devoluciones' },
    { module: 'contacts', label: 'Agenda de Proveedores' },
    { module: 'projects', label: 'Proyectos y Mejoras' },
    { module: 'documents', label: 'Carpeta de Garantías' },
  ],
  finances: [
    { module: 'family_dreams', label: 'Sueños y Metas' },
    { module: 'family_budgets', label: 'Presupuestos y Sobres' },
    { module: 'bills', label: 'Facturas y Vencimientos' },
    { module: 'family_subscriptions', label: 'Suscripciones y Cuotas' },
  ],
  family_dreams: [
    { module: 'savings', label: 'Ahorros y Objetivos' },
    { module: 'finances', label: 'Finanzas' },
    { module: 'family_allowances', label: 'Mesadas Infantiles' },
  ],
  shopping: [
    { module: 'price_compare', label: 'Comparador y Ofertas' },
    { module: 'inventory', label: 'Inventario del Hogar' },
    { module: 'meals', label: 'Cocina y Comidas' },
  ],
  chores: [
    { module: 'maintenance', label: 'Mantenimiento del Hogar' },
    { module: 'garden', label: 'Jardín y Exteriores' },
    { module: 'rewards', label: 'Puntos y Regalos' },
  ],
  garden: [
    { module: 'chores', label: 'Hogar y Limpieza' },
    { module: 'maintenance', label: 'Mantenimiento' },
    { module: 'inventory', label: 'Inventario' },
  ],
  calendar: [
    { module: 'family_shifts', label: 'Turnos y Traslados' },
    { module: 'bills', label: 'Vencimientos' },
    { module: 'procedures', label: 'Trámites y Reclamos' },
  ],
  family_settings: [
    { module: 'notifications', label: 'Notificaciones' },
    { module: 'documents', label: 'Documentos' },
    { module: 'history', label: 'Historial de Actividad' },
  ],
};

export function findCategoryForModule(mod: ModuleKey): NavCategoryId {
  for (const cat of NAV_CATEGORIES) {
    if (cat.modules.includes(mod)) return cat.id;
  }
  return 'todas';
}
