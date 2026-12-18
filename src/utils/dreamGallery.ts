import {
  HOME_BANNER_IMAGE,
  type DreamCategory,
  type DreamMovement,
  type DreamRingColor,
} from '../types';

export const DREAM_CATEGORIES: DreamCategory[] = [
  'Vehículos',
  'Hogar',
  'Viajes',
  'Tecnología',
  'Educación',
  'Familia',
  'Emprendimientos',
  'Ahorro',
  'Otros',
];

export interface DreamRingTheme {
  id: DreamRingColor;
  label: string;
  startHex: string;
  midHex: string;
  endHex: string;
  glowRgba: string;
  textClass: string;
  dotClass: string;
  badgeBgClass: string;
}

export const DREAM_RING_THEMES: Record<DreamRingColor, DreamRingTheme> = {
  emerald: {
    id: 'emerald',
    label: 'Verde Esmeralda',
    startHex: '#00d97e',
    midHex: '#10f59b',
    endHex: '#34d399',
    glowRgba: 'rgba(16, 245, 155, 0.55)',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
    badgeBgClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  cyan: {
    id: 'cyan',
    label: 'Azul Cian',
    startHex: '#06b6d4',
    midHex: '#22d3ee',
    endHex: '#38bdf8',
    glowRgba: 'rgba(34, 211, 238, 0.55)',
    textClass: 'text-cyan-400',
    dotClass: 'bg-cyan-400',
    badgeBgClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  indigo: {
    id: 'indigo',
    label: 'Índigo Eléctrico',
    startHex: '#6366f1',
    midHex: '#818cf8',
    endHex: '#a78bfa',
    glowRgba: 'rgba(129, 140, 248, 0.55)',
    textClass: 'text-indigo-400',
    dotClass: 'bg-indigo-400',
    badgeBgClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  amber: {
    id: 'amber',
    label: 'Ámbar Dorado',
    startHex: '#f59e0b',
    midHex: '#fbbf24',
    endHex: '#fde047',
    glowRgba: 'rgba(251, 191, 36, 0.55)',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400',
    badgeBgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  rose: {
    id: 'rose',
    label: 'Rosa Coral',
    startHex: '#f43f5e',
    midHex: '#fb7185',
    endHex: '#f472b6',
    glowRgba: 'rgba(251, 113, 133, 0.55)',
    textClass: 'text-rose-400',
    dotClass: 'bg-rose-400',
    badgeBgClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  orange: {
    id: 'orange',
    label: 'Naranja Solar',
    startHex: '#f97316',
    midHex: '#fb923c',
    endHex: '#facc15',
    glowRgba: 'rgba(251, 146, 60, 0.55)',
    textClass: 'text-orange-400',
    dotClass: 'bg-orange-400',
    badgeBgClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
};

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export interface DreamGalleryItem {
  id: string;
  label: string;
  category: DreamCategory;
  url: string;
}

const SVG_CAR = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f2347"/>
      <stop offset="45%" stop-color="#3b5b8c"/>
      <stop offset="72%" stop-color="#e89259"/>
      <stop offset="100%" stop-color="#f7c873"/>
    </linearGradient>
    <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#222c3c"/>
      <stop offset="100%" stop-color="#0c121e"/>
    </linearGradient>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="60%" stop-color="#d8e2ef"/>
      <stop offset="100%" stop-color="#9fb0c7"/>
    </linearGradient>
  </defs>
  <rect width="400" height="255" fill="url(#sky)"/>
  <circle cx="290" cy="185" r="44" fill="#ffe19c" opacity="0.75"/>
  <path d="M0 225 Q70 190 140 218 T290 210 T400 225 L400 255 L0 255 Z" fill="#1b2d42"/>
  <rect y="250" width="400" height="150" fill="url(#road)"/>
  <rect x="40" y="295" width="320" height="16" rx="8" fill="#060b14" opacity="0.55"/>
  <path d="M62 246 L94 202 C104 189 124 183 158 183 L244 183 C276 183 298 195 316 218 L345 232 C354 237 356 254 348 265 L335 270 L66 270 L54 260 C50 255 54 248 62 246 Z" fill="url(#body)"/>
  <path d="M115 212 L134 191 L202 191 L202 215 Z" fill="#162842"/>
  <path d="M210 191 L252 191 C268 191 282 199 294 215 L210 215 Z" fill="#162842"/>
  <path d="M72 248 L334 248" stroke="#8aa0bd" stroke-width="2.5" opacity="0.6"/>
  <rect x="315" y="232" width="28" height="10" rx="5" fill="#7df9ff"/>
  <rect x="57" y="234" width="16" height="9" rx="4" fill="#ff4d6d"/>
  <circle cx="122" cy="272" r="32" fill="#111827"/>
  <circle cx="122" cy="272" r="20" fill="#cbd5e1"/>
  <circle cx="122" cy="272" r="9" fill="#334155"/>
  <circle cx="282" cy="272" r="32" fill="#111827"/>
  <circle cx="282" cy="272" r="20" fill="#cbd5e1"/>
  <circle cx="282" cy="272" r="9" fill="#334155"/>
</svg>
`);

const SVG_MOTO = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b172c"/>
      <stop offset="55%" stop-color="#1f3a5f"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
  </defs>
  <rect width="400" height="270" fill="url(#bg)"/>
  <rect y="265" width="400" height="135" fill="#111827"/>
  <ellipse cx="205" cy="296" rx="135" ry="12" fill="#050811" opacity="0.6"/>
  <circle cx="115" cy="258" r="42" fill="#0f172a" stroke="#64748b" stroke-width="6"/>
  <circle cx="115" cy="258" r="22" fill="#94a3b8"/>
  <circle cx="290" cy="258" r="42" fill="#0f172a" stroke="#64748b" stroke-width="6"/>
  <circle cx="290" cy="258" r="22" fill="#94a3b8"/>
  <path d="M115 258 L175 215 L240 210 L290 258" fill="none" stroke="#334155" stroke-width="10" stroke-linecap="round"/>
  <path d="M128 212 C155 198 188 192 222 184 L268 182 L286 218 L244 234 L165 230 Z" fill="#ef4444"/>
  <path d="M150 202 L202 200 L214 186 L160 190 Z" fill="#1e293b"/>
  <path d="M248 182 L270 156 L288 164 L274 200" fill="none" stroke="#cbd5e1" stroke-width="8" stroke-linecap="round"/>
  <circle cx="294" cy="196" r="10" fill="#fde047"/>
</svg>
`);

const SVG_HOUSE = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="skyH" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f2948"/>
      <stop offset="60%" stop-color="#2c699a"/>
      <stop offset="100%" stop-color="#89c2d9"/>
    </linearGradient>
  </defs>
  <rect width="400" height="275" fill="url(#skyH)"/>
  <circle cx="315" cy="95" r="28" fill="#fef08a" opacity="0.85"/>
  <rect y="270" width="400" height="130" fill="#166534"/>
  <rect x="75" y="180" width="250" height="110" rx="6" fill="#f8fafc"/>
  <polygon points="55,185 200,108 345,185" fill="#1e293b"/>
  <rect x="260" y="118" width="24" height="44" fill="#334155"/>
  <rect x="100" y="205" width="58" height="44" rx="4" fill="#fbbf24"/>
  <rect x="242" y="205" width="58" height="44" rx="4" fill="#fbbf24"/>
  <rect x="176" y="212" width="48" height="78" rx="4" fill="#0f172a"/>
  <circle cx="214" cy="252" r="3.5" fill="#fbbf24"/>
  <path d="M170 290 L230 290 L255 400 L145 400 Z" fill="#cbd5e1"/>
</svg>
`);

const SVG_ROOM = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#1e293b"/>
  <rect x="35" y="40" width="330" height="230" fill="#334155"/>
  <rect y="268" width="400" height="132" fill="#78350f"/>
  <rect x="135" y="75" width="130" height="90" rx="8" fill="#38bdf8" stroke="#f8fafc" stroke-width="6"/>
  <rect x="72" y="188" width="256" height="92" rx="12" fill="#e2e8f0"/>
  <rect x="72" y="218" width="256" height="62" rx="10" fill="#10b981"/>
  <rect x="92" y="196" width="84" height="24" rx="8" fill="#ffffff"/>
  <rect x="224" y="196" width="84" height="24" rx="8" fill="#ffffff"/>
  <rect x="26" y="220" width="38" height="60" rx="6" fill="#92400e"/>
  <circle cx="45" cy="198" r="14" fill="#fde047"/>
</svg>
`);

const SVG_FURNITURE = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#1f2937"/>
  <rect x="0" y="268" width="400" height="132" fill="#451a03"/>
  <ellipse cx="200" cy="312" rx="150" ry="26" fill="#f59e0b" opacity="0.28"/>
  <rect x="65" y="175" width="270" height="92" rx="22" fill="#0f766e"/>
  <rect x="52" y="205" width="34" height="68" rx="12" fill="#115e59"/>
  <rect x="314" y="205" width="34" height="68" rx="12" fill="#115e59"/>
  <rect x="92" y="218" width="102" height="46" rx="10" fill="#14b8a6"/>
  <rect x="206" y="218" width="102" height="46" rx="10" fill="#14b8a6"/>
  <rect x="148" y="80" width="104" height="68" rx="6" fill="#fde68a" stroke="#f8fafc" stroke-width="5"/>
  <circle cx="200" cy="114" r="18" fill="#f97316"/>
</svg>
`);

const SVG_TRAVEL = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="skyT" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="65%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#bae6fd"/>
    </linearGradient>
  </defs>
  <rect width="400" height="235" fill="url(#skyT)"/>
  <circle cx="290" cy="118" r="36" fill="#fde047"/>
  <rect y="230" width="400" height="65" fill="#0369a1"/>
  <path d="M0 285 Q180 265 400 292 L400 400 L0 400 Z" fill="#fcd34d"/>
  <path d="M85 290 Q98 205 118 150" stroke="#78350f" stroke-width="11" fill="none" stroke-linecap="round"/>
  <path d="M118 150 Q72 135 55 162 M118 150 Q158 128 175 155 M118 150 Q112 108 148 110 M118 150 Q78 112 65 132" stroke="#16a34a" stroke-width="10" fill="none" stroke-linecap="round"/>
  <path d="M180 120 L250 108 L268 95 L254 114 L276 122 L248 120 L215 142 L222 120 Z" fill="#ffffff"/>
</svg>
`);

const SVG_APPLIANCES = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#0f172a"/>
  <rect y="275" width="400" height="125" fill="#1e293b"/>
  <rect x="70" y="95" width="118" height="188" rx="14" fill="#cbd5e1"/>
  <line x1="70" y1="175" x2="188" y2="175" stroke="#64748b" stroke-width="4"/>
  <rect x="166" y="125" width="6" height="32" rx="3" fill="#475569"/>
  <rect x="166" y="192" width="6" height="44" rx="3" fill="#475569"/>
  <rect x="212" y="148" width="120" height="135" rx="14" fill="#f8fafc"/>
  <circle cx="272" cy="222" r="36" fill="#0ea5e9" stroke="#334155" stroke-width="8"/>
  <rect x="228" y="160" width="88" height="14" rx="6" fill="#0f172a"/>
</svg>
`);

const SVG_TECH = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#06b6d4"/>
      <stop offset="50%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="#090d1a"/>
  <rect x="52" y="96" width="296" height="178" rx="14" fill="#1e293b" stroke="#38bdf8" stroke-width="4"/>
  <rect x="66" y="110" width="268" height="150" rx="8" fill="url(#screen)"/>
  <rect x="176" y="274" width="48" height="26" fill="#475569"/>
  <rect x="132" y="298" width="136" height="12" rx="6" fill="#64748b"/>
  <rect x="92" y="320" width="216" height="22" rx="8" fill="#1e293b" stroke="#818cf8" stroke-width="2"/>
</svg>
`);

const SVG_BUSINESS = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#0d1b2a"/>
  <rect x="65" y="150" width="270" height="165" rx="12" fill="#f8fafc"/>
  <path d="M52 155 L75 102 L325 102 L348 155 Z" fill="#f97316"/>
  <rect x="98" y="192" width="110" height="82" rx="8" fill="#38bdf8"/>
  <rect x="234" y="192" width="66" height="123" rx="6" fill="#1e293b"/>
  <circle cx="290" cy="252" r="4" fill="#fbbf24"/>
  <circle cx="152" cy="233" r="18" fill="#fde047" opacity="0.8"/>
</svg>
`);

const SVG_CELEBRATION = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#18122b"/>
  <circle cx="110" cy="128" r="34" fill="#f43f5e"/>
  <circle cx="195" cy="96" r="38" fill="#fbbf24"/>
  <circle cx="282" cy="132" r="34" fill="#38bdf8"/>
  <path d="M110 162 L120 225 M195 134 L198 225 M282 166 L272 225" stroke="#cbd5e1" stroke-width="2.5"/>
  <rect x="115" y="232" width="170" height="72" rx="12" fill="#f472b6"/>
  <rect x="135" y="196" width="130" height="40" rx="10" fill="#fdf2f8"/>
  <rect x="195" y="164" width="10" height="32" fill="#f59e0b"/>
  <circle cx="200" cy="154" r="9" fill="#fde047"/>
</svg>
`);

const SVG_EDUCATION = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#0f172a"/>
  <polygon points="200,98 330,152 200,206 70,152" fill="#6366f1"/>
  <path d="M120 176 L120 236 C120 256 280 256 280 236 L280 176" fill="#4338ca"/>
  <line x1="312" y1="160" x2="312" y2="235" stroke="#fbbf24" stroke-width="6"/>
  <circle cx="312" cy="242" r="10" fill="#fbbf24"/>
  <rect x="110" y="272" width="180" height="28" rx="6" fill="#38bdf8"/>
  <rect x="125" y="302" width="150" height="28" rx="6" fill="#10b981"/>
</svg>
`);

const SVG_SAVINGS = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#071921"/>
  <circle cx="200" cy="108" r="32" fill="#fbbf24"/>
  <text x="200" y="120" text-anchor="middle" font-size="34" font-weight="bold" fill="#78350f">$</text>
  <ellipse cx="200" cy="240" rx="108" ry="80" fill="#10b981"/>
  <rect x="142" y="295" width="26" height="36" rx="8" fill="#059669"/>
  <rect x="232" y="295" width="26" height="36" rx="8" fill="#059669"/>
  <rect x="175" y="170" width="50" height="8" rx="4" fill="#064e3b"/>
  <circle cx="272" cy="222" r="8" fill="#064e3b"/>
</svg>
`);

export const DREAM_GALLERY_ITEMS: DreamGalleryItem[] = [
  { id: 'car_suv', label: 'Auto SUV Familiar', category: 'Vehículos', url: SVG_CAR },
  { id: 'moto_sport', label: 'Moto Urbana / Ruta', category: 'Vehículos', url: SVG_MOTO },
  { id: 'house_modern', label: 'Casa Propia', category: 'Hogar', url: SVG_HOUSE },
  { id: 'home_real', label: 'Hogar Iluminado', category: 'Hogar', url: HOME_BANNER_IMAGE },
  { id: 'room_build', label: 'Construir Habitación', category: 'Hogar', url: SVG_ROOM },
  { id: 'furniture_living', label: 'Muebles y Living', category: 'Hogar', url: SVG_FURNITURE },
  { id: 'appliances_home', label: 'Electrodomésticos', category: 'Hogar', url: SVG_APPLIANCES },
  { id: 'travel_beach', label: 'Vacaciones en Familia', category: 'Viajes', url: SVG_TRAVEL },
  { id: 'tech_setup', label: 'Tecnología y PC', category: 'Tecnología', url: SVG_TECH },
  { id: 'edu_study', label: 'Educación y Estudios', category: 'Educación', url: SVG_EDUCATION },
  { id: 'biz_shop', label: 'Emprendimiento', category: 'Emprendimientos', url: SVG_BUSINESS },
  { id: 'party_fam', label: 'Celebración Familiar', category: 'Familia', url: SVG_CELEBRATION },
  { id: 'piggy_fund', label: 'Fondo de Reserva', category: 'Ahorro', url: SVG_SAVINGS },
];

export interface DreamTemplate {
  title: string;
  category: DreamCategory;
  targetAmount: number;
  ringColor: DreamRingColor;
  photoUrl: string;
  description: string;
}

export const DREAM_TEMPLATES: DreamTemplate[] = [
  {
    title: 'Comprar un Auto',
    category: 'Vehículos',
    targetAmount: 10000000,
    ringColor: 'emerald',
    photoUrl: SVG_CAR,
    description: 'Vehículo familiar para traslados diarios y viajes seguros.',
  },
  {
    title: 'Comprar una Moto',
    category: 'Vehículos',
    targetAmount: 2800000,
    ringColor: 'orange',
    photoUrl: SVG_MOTO,
    description: 'Movilidad ágil y económica para la ciudad.',
  },
  {
    title: 'Comprar una Casa',
    category: 'Hogar',
    targetAmount: 45000000,
    ringColor: 'cyan',
    photoUrl: SVG_HOUSE,
    description: 'Vivienda propia o terreno para el proyecto familiar.',
  },
  {
    title: 'Construir una Habitación',
    category: 'Hogar',
    targetAmount: 4500000,
    ringColor: 'indigo',
    photoUrl: SVG_ROOM,
    description: 'Ampliación del hogar con materiales, mano de obra y mobiliario.',
  },
  {
    title: 'Comprar Muebles',
    category: 'Hogar',
    targetAmount: 1800000,
    ringColor: 'amber',
    photoUrl: SVG_FURNITURE,
    description: 'Sillón, mesa comedor y equipamiento para el living.',
  },
  {
    title: 'Viajar de Vacaciones',
    category: 'Viajes',
    targetAmount: 3200000,
    ringColor: 'cyan',
    photoUrl: SVG_TRAVEL,
    description: 'Pasajes, alojamiento y paseos inolvidables en familia.',
  },
  {
    title: 'Comprar Electrodomésticos',
    category: 'Hogar',
    targetAmount: 1600000,
    ringColor: 'emerald',
    photoUrl: SVG_APPLIANCES,
    description: 'Heladera, lavarropas o climatización para la casa.',
  },
  {
    title: 'Comprar Tecnología',
    category: 'Tecnología',
    targetAmount: 1500000,
    ringColor: 'indigo',
    photoUrl: SVG_TECH,
    description: 'Notebook, tablet o equipamiento de estudio y trabajo.',
  },
  {
    title: 'Crear un Emprendimiento',
    category: 'Emprendimientos',
    targetAmount: 3500000,
    ringColor: 'orange',
    photoUrl: SVG_BUSINESS,
    description: 'Capital inicial, insumos y herramientas para proyecto propio.',
  },
  {
    title: 'Organizar una Celebración',
    category: 'Familia',
    targetAmount: 1200000,
    ringColor: 'rose',
    photoUrl: SVG_CELEBRATION,
    description: 'Cumpleaños especial, aniversario o fiesta familiar.',
  },
];

export async function compressDreamPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la fotografía seleccionada.'));
      el.src = imgUrl;
    });

    const size = 420;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Error al procesar la imagen.');

    // Center-crop square so it fills the circular frame cleanly
    const side = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - side) / 2);
    const sy = Math.max(0, (img.height - side) / 2);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    let quality = 0.84;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 95_000 && quality > 0.3) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 130_000) {
      throw new Error('La fotografía sigue siendo muy pesada. Prueba con otra imagen más liviana.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function parseDreamMovements(json: string): DreamMovement[] {
  if (!json || typeof json !== 'string') return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is DreamMovement =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof m.id === 'string' &&
          (m.type === 'deposit' || m.type === 'withdraw') &&
          typeof m.amount === 'number' &&
          typeof m.date === 'string' &&
          typeof m.memberName === 'string'
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

export function serializeDreamMovements(movements: DreamMovement[]): string {
  // Keep up to 160 recent entries while staying safely below the 45,000-char Firestore rule limit
  let list = movements.slice(0, 160);
  let json = JSON.stringify(list);
  while (json.length > 43_000 && list.length > 1) {
    list = list.slice(0, Math.floor(list.length * 0.8));
    json = JSON.stringify(list);
  }
  return json;
}
