import type { GardenCanvasElement } from '../types';

export interface HuertaCropReference {
  id: string;
  commonName: string;
  scientificName: string;
  family: string;
  rotationGroup: 'Hoja' | 'Fruto' | 'Raíz / Bulbo' | 'Leguminosa';
  sowingSeasonSouth: string; // Hemisferio Sur / Concordia
  sowingMethod: 'Siembra directa' | 'Almácigo y trasplante' | 'Ambos';
  germinationDays: string;
  harvestDays: string;
  plantSpacingCm: number;
  rowSpacingCm: number;
  sowingDepthCm: string;
  sunExposure: string;
  wateringCare: string;
  compatibleCompanions: string[];
  avoidCompanions: string[];
  commonPests: string[];
  sourceName: string;
  sourceUrl: string;
}

export const HUERTA_CATALOG_INTA: HuertaCropReference[] = [
  {
    id: 'tomate',
    commonName: 'Tomate',
    scientificName: 'Solanum lycopersicum',
    family: 'Solanaceae',
    rotationGroup: 'Fruto',
    sowingSeasonSouth: 'Julio–Septiembre (almácigo protegido) / Septiembre–Diciembre (trasplante)',
    sowingMethod: 'Almácigo y trasplante',
    germinationDays: '6 a 10 días',
    harvestDays: '80 a 110 días desde trasplante',
    plantSpacingCm: 45,
    rowSpacingCm: 80,
    sowingDepthCm: '0,5 a 1 cm',
    sunExposure: 'Pleno sol (6+ horas diarias)',
    wateringCare: 'Riego regular en la base evitando mojar el follaje para reducir riesgo de hongos.',
    compatibleCompanions: ['Albahaca', 'Zanahoria', 'Cebolla', 'Lechuga', 'Caléndula'],
    avoidCompanions: ['Papa', 'Berenjena', 'Hinojo'],
    commonPests: ['Oídio', 'Tizón tardío', 'Mosca blanca', 'Oruga cogollera'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'lechuga',
    commonName: 'Lechuga',
    scientificName: 'Lactuca sativa',
    family: 'Asteraceae',
    rotationGroup: 'Hoja',
    sowingSeasonSouth: 'Todo el año (variedades de primavera-verano y otoño-invierno)',
    sowingMethod: 'Ambos',
    germinationDays: '4 a 8 días',
    harvestDays: '50 a 75 días',
    plantSpacingCm: 25,
    rowSpacingCm: 35,
    sowingDepthCm: '0,5 cm (superficial)',
    sunExposure: 'Sol suave / media sombra en verano intenso',
    wateringCare: 'Mantener humedad superficial pareja sin encharcar.',
    compatibleCompanions: ['Zanahoria', 'Rabanito', 'Cebolla', 'Tomate', 'Frutilla'],
    avoidCompanions: ['Apio', 'Perejil (competencia en espacios muy reducidos)'],
    commonPests: ['Pulgones', 'Babosas y caracoles', 'Mildiu'],
    sourceName: 'INTA ProHuerta — Planificador de Huerta',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'zanahoria',
    commonName: 'Zanahoria',
    scientificName: 'Daucus carota',
    family: 'Apiaceae',
    rotationGroup: 'Raíz / Bulbo',
    sowingSeasonSouth: 'Febrero–Mayo y Agosto–Noviembre',
    sowingMethod: 'Siembra directa',
    germinationDays: '10 a 18 días',
    harvestDays: '80 a 110 días',
    plantSpacingCm: 8,
    rowSpacingCm: 25,
    sowingDepthCm: '0,5 a 1 cm en suelo profundo y mullido',
    sunExposure: 'Sol directo',
    wateringCare: 'Humedad constante durante la germinación; luego riegos regulares profundos.',
    compatibleCompanions: ['Cebolla', 'Puerro', 'Lechuga', 'Tomate', 'Romero'],
    avoidCompanions: ['Eneldo', 'Apio'],
    commonPests: ['Pulgón de la zanahoria', 'Alternaria', 'Nematodos'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'acelga',
    commonName: 'Acelga',
    scientificName: 'Beta vulgaris var. cicla',
    family: 'Amaranthaceae',
    rotationGroup: 'Hoja',
    sowingSeasonSouth: 'Todo el año (óptimo Febrero–Mayo y Agosto–Octubre)',
    sowingMethod: 'Ambos',
    germinationDays: '7 a 12 días',
    harvestDays: '60 a 75 días (corte escalonado de hojas externas)',
    plantSpacingCm: 30,
    rowSpacingCm: 40,
    sowingDepthCm: '1,5 a 2 cm',
    sunExposure: 'Sol directo o media sombra',
    wateringCare: 'Riego regular; tolera bien el clima templado-cálido del Litoral.',
    compatibleCompanions: ['Lechuga', 'Cebolla', 'Repollo', 'Rabanito', 'Poroto'],
    avoidCompanions: ['Espinaca', 'Remolacha (misma familia, rotar después)'],
    commonPests: ['Cercospora (viruela)', 'Pulgón', 'Caracoles'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'pimiento',
    commonName: 'Pimiento / Morrón',
    scientificName: 'Capsicum annuum',
    family: 'Solanaceae',
    rotationGroup: 'Fruto',
    sowingSeasonSouth: 'Julio–Septiembre (almácigo) / Septiembre–Noviembre (trasplante)',
    sowingMethod: 'Almácigo y trasplante',
    germinationDays: '10 a 18 días',
    harvestDays: '85 a 120 días desde trasplante',
    plantSpacingCm: 45,
    rowSpacingCm: 70,
    sowingDepthCm: '0,5 a 1 cm',
    sunExposure: 'Pleno sol',
    wateringCare: 'Riego regular sin exceso; sensible a heladas y encharcamientos.',
    compatibleCompanions: ['Albahaca', 'Zanahoria', 'Cebolla', 'Acelga'],
    avoidCompanions: ['Hinojo', 'Papa'],
    commonPests: ['Trips', 'Pulgones', 'Arañuela roja', 'Podredumbre apical por falta de calcio/riego irregular'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'albahaca',
    commonName: 'Albahaca',
    scientificName: 'Ocimum basilicum',
    family: 'Lamiaceae',
    rotationGroup: 'Hoja',
    sowingSeasonSouth: 'Agosto–Diciembre (sin riesgo de heladas)',
    sowingMethod: 'Ambos',
    germinationDays: '5 a 10 días',
    harvestDays: '45 a 60 días (despuntar flores para prolongar hojas)',
    plantSpacingCm: 25,
    rowSpacingCm: 35,
    sowingDepthCm: '0,5 cm',
    sunExposure: 'Sol directo o media sombra en horas pico de verano',
    wateringCare: 'Riego frecuente moderado sin encharcar; muy sensible al frío.',
    compatibleCompanions: ['Tomate', 'Pimiento', 'Calabacín'],
    avoidCompanions: ['Ruda', 'Salvia en contacto directo'],
    commonPests: ['Pulgones', 'Babosas', 'Fusarium'],
    sourceName: 'INTA ProHuerta — Aromáticas en la Huerta',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'zapallito',
    commonName: 'Zapallito redondo / de tronco',
    scientificName: 'Cucurbita maxima var. zapallito',
    family: 'Cucurbitaceae',
    rotationGroup: 'Fruto',
    sowingSeasonSouth: 'Septiembre–Enero',
    sowingMethod: 'Siembra directa',
    germinationDays: '5 a 9 días',
    harvestDays: '50 a 65 días',
    plantSpacingCm: 70,
    rowSpacingCm: 100,
    sowingDepthCm: '2 a 3 cm',
    sunExposure: 'Pleno sol',
    wateringCare: 'Riego abundante en la base durante floración y cuaje de frutos.',
    compatibleCompanions: ['Maíz', 'Poroto', 'Albahaca', 'Caléndula'],
    avoidCompanions: ['Papa'],
    commonPests: ['Oídio en cucurbitáceas', 'Vaquita de los melones', 'Mosca blanca'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'rabanito',
    commonName: 'Rabanito',
    scientificName: 'Raphanus sativus',
    family: 'Brassicaceae',
    rotationGroup: 'Raíz / Bulbo',
    sowingSeasonSouth: 'Marzo–Noviembre',
    sowingMethod: 'Siembra directa',
    germinationDays: '3 a 6 días',
    harvestDays: '25 a 35 días',
    plantSpacingCm: 6,
    rowSpacingCm: 15,
    sowingDepthCm: '1 cm',
    sunExposure: 'Sol o media sombra',
    wateringCare: 'Riego regular; la falta de agua endurece y vuelve picante la raíz.',
    compatibleCompanions: ['Lechuga', 'Zanahoria', 'Espinaca', 'Arveja'],
    avoidCompanions: ['Hinojo', 'Otras brasicáceas juntas en exceso'],
    commonPests: ['Pulguilla de las crucíferas', 'Pulgón del repollo'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'cebolla_verdeo',
    commonName: 'Cebolla de verdeo',
    scientificName: 'Allium fistulosum',
    family: 'Amaryllidaceae',
    rotationGroup: 'Raíz / Bulbo',
    sowingSeasonSouth: 'Febrero–Mayo y Agosto–Octubre',
    sowingMethod: 'Ambos',
    germinationDays: '8 a 14 días',
    harvestDays: '75 a 95 días',
    plantSpacingCm: 8,
    rowSpacingCm: 25,
    sowingDepthCm: '1 cm',
    sunExposure: 'Pleno sol',
    wateringCare: 'Riego moderado con buen drenaje.',
    compatibleCompanions: ['Zanahoria', 'Lechuga', 'Tomate', 'Acelga', 'Frutilla'],
    avoidCompanions: ['Arveja', 'Haba', 'Poroto'],
    commonPests: ['Trips de la cebolla', 'Mildiu (Peronospora)'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'arveja',
    commonName: 'Arveja',
    scientificName: 'Pisum sativum',
    family: 'Fabaceae',
    rotationGroup: 'Leguminosa',
    sowingSeasonSouth: 'Abril–Julio (ciclo otoño-invierno)',
    sowingMethod: 'Siembra directa',
    germinationDays: '7 a 12 días',
    harvestDays: '80 a 105 días',
    plantSpacingCm: 10,
    rowSpacingCm: 50,
    sowingDepthCm: '3 cm',
    sunExposure: 'Sol directo',
    wateringCare: 'Moderado; fija nitrógeno en el suelo favoreciendo cultivos posteriores de hoja.',
    compatibleCompanions: ['Zanahoria', 'Lechuga', 'Rabanito', 'Espinaca'],
    avoidCompanions: ['Cebolla', 'Ajo', 'Puerro'],
    commonPests: ['Pulgón verde', 'Oídio'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'rucula',
    commonName: 'Rúcula',
    scientificName: 'Eruca vesicaria',
    family: 'Brassicaceae',
    rotationGroup: 'Hoja',
    sowingSeasonSouth: 'Febrero–Noviembre',
    sowingMethod: 'Siembra directa',
    germinationDays: '4 a 7 días',
    harvestDays: '35 a 50 días',
    plantSpacingCm: 10,
    rowSpacingCm: 20,
    sowingDepthCm: '0,5 cm',
    sunExposure: 'Sol suave / media sombra en verano',
    wateringCare: 'Humedad constante para hojas tiernas.',
    compatibleCompanions: ['Lechuga', 'Zanahoria', 'Acelga'],
    avoidCompanions: ['Repollo / brócoli en mismo sector continuo'],
    commonPests: ['Pulguilla', 'Pulgones'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'espinaca',
    commonName: 'Espinaca',
    scientificName: 'Spinacia oleracea',
    family: 'Amaranthaceae',
    rotationGroup: 'Hoja',
    sowingSeasonSouth: 'Febrero–Julio',
    sowingMethod: 'Siembra directa',
    germinationDays: '7 a 12 días',
    harvestDays: '45 a 65 días',
    plantSpacingCm: 15,
    rowSpacingCm: 30,
    sowingDepthCm: '1,5 cm',
    sunExposure: 'Sol o media sombra',
    wateringCare: 'Riego regular; las temperaturas altas inducen floración prematura.',
    compatibleCompanions: ['Arveja', 'Haba', 'Rabanito', 'Frutilla', 'Lechuga'],
    avoidCompanions: ['Acelga', 'Remolacha (misma familia)'],
    commonPests: ['Mildiu de la espinaca', 'Pulgones'],
    sourceName: 'INTA ProHuerta — La Huerta Orgánica',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
];

export interface DocumentedPhytosanitaryEntry {
  id: string;
  title: string;
  scientificName?: string;
  category:
    | 'Hongos'
    | 'Bacterias'
    | 'Insectos'
    | 'Ácaros'
    | 'Deficiencias nutricionales'
    | 'Problemas de riego'
    | 'Exceso de sol'
    | 'Frío'
    | 'Suelo';
  symptomKeywords: string[];
  description: string;
  managementMeasures: string[];
  safetyPrecautions: string;
  sourceName: string;
  sourceUrl: string;
}

export const PHYTOSANITARY_CATALOG: DocumentedPhytosanitaryEntry[] = [
  {
    id: 'oidio',
    title: 'Oídio (Cenicilla o polvo blanco)',
    scientificName: 'Erysiphales (ej. Podosphaera spp. / Erysiphe spp.)',
    category: 'Hongos',
    symptomKeywords: ['polvo blanco', 'manchas blancas', 'hojas deformadas', 'moho superficial'],
    description:
      'Hongo ectoparásito frecuente en cucurbitáceas, rosales y ornamentales con noches húmedas y días templados.',
    managementMeasures: [
      'Retirar y desechar (no compostar) hojas muy afectadas para disminuir esporas.',
      'Mejorar la ventilación entre plantas mediante poda de aclareo y evitar riego por aspersión al atardecer.',
      'Aplicar productos registrados habilitados para jardinería doméstica (ej. azufre mojable o bicarbonato potásico según etiqueta vigente).',
    ],
    safetyPrecautions:
      'Mantener niños y mascotas alejados hasta que el follaje esté completamente seco. No aplicar azufre con temperaturas superiores a 28–30 °C ni sobre polinizadores activos.',
    sourceName: 'RHS Gardening Advice — Powdery Mildews',
    sourceUrl: 'https://www.rhs.org.uk/disease/powdery-mildews',
  },
  {
    id: 'pulgones',
    title: 'Pulgones (Áfidos)',
    scientificName: 'Aphididae (ej. Myzus persicae / Aphis gossypii)',
    category: 'Insectos',
    symptomKeywords: ['brotes deformados', 'melaza pegajosa', 'hormigas', 'insectos pequeños verdes o negros', 'hojas enrolladas'],
    description:
      'Insectos chupadores que se agrupan en brotes tiernos y envés de hojas, secretando melaza que atrae hormigas y favorece fumagina.',
    managementMeasures: [
      'Lavar los brotes afectados con chorro moderado de agua o aplicar jabón potásico agrícola según dosis de marbete.',
      'Favorecer enemigos naturales (vaquitas de San Antonio / Coccinellidae y crisopas) evitando insecticidas de amplio espectro.',
      'Controlar el exceso de fertilización nitrogenada que genera brotes muy suculentos.',
    ],
    safetyPrecautions:
      'Incluso el jabón potásico debe aplicarse al atardecer para no afectar abejas y polinizadores. Evitar contacto ocular y mantener envases fuera del alcance de niños y mascotas.',
    sourceName: 'INTA — Manejo Integrado de Plagas en Huerta',
    sourceUrl: 'https://inta.gob.ar/documentos/la-huerta-organica',
  },
  {
    id: 'aranuela_roja',
    title: 'Arañuela roja (Ácaro de dos manchas)',
    scientificName: 'Tetranychus urticae',
    category: 'Ácaros',
    symptomKeywords: ['punteado amarillo', 'telarañas finas', 'envés bronceado', 'ambiente seco y caluroso'],
    description:
      'Ácaro microscópico que prospera con clima cálido y baja humedad ambiental, produciendo punteado clorótico y finas telas.',
    managementMeasures: [
      'Incrementar la humedad ambiental alrededor del follaje en horas frescas (no al sol pleno).',
      'Aislar inmediatamente las macetas afectadas de otras plantas sanas para evitar propagación por contacto.',
      'Consultar acaricidas específicos de bajo impacto o jabón potásico/aceite mineral hortícola siguiendo etiqueta.',
    ],
    safetyPrecautions:
      'No pulverizar aceites hortícolas bajo radiación solar directa ni con calor extremo (riesgo de fitotoxicidad). Respetar período de reingreso para mascotas y niños.',
    sourceName: 'Missouri Botanical Garden — Spider Mites',
    sourceUrl: 'https://www.missouribotanicalgarden.org/gardens-gardening/your-garden/help-for-the-home-gardener/advice-tips-resources/insects-pests-and-problems/insects/mites/spider-mites-indoors',
  },
  {
    id: 'mancha_bacteriana',
    title: 'Mancha bacteriana / Bacteriosis foliar',
    scientificName: 'Xanthomonas spp. / Pseudomonas spp.',
    category: 'Bacterias',
    symptomKeywords: ['manchas húmedas oscuras', 'halo amarillo', 'tejido blando', 'olor desagradable', 'necrosis'],
    description:
      'Lesiones acuosas que evolucionan a manchas oscuras con halo clorótico, agravadas por salpicaduras de agua y heridas.',
    managementMeasures: [
      'Suspender riego por aspersión y desinfectar tijeras de poda con alcohol al 70% entre cada corte.',
      'Podar partes enfermas en días secos y aislar la planta afectada.',
      'Evaluar aplicaciones preventivas autorizadas a base de cobre si corresponde según especie y etiqueta.',
    ],
    safetyPrecautions:
      'Los compuestos cúpricos pueden acumularse en el suelo y resultar tóxicos para lombrices, peces y mascotas si se aplican en exceso. Respetar dosis de etiqueta y usar guantes.',
    sourceName: 'EPPO Global Database / Extension Horticulture',
    sourceUrl: 'https://gd.eppo.int/',
  },
  {
    id: 'clorosis_ferrica',
    title: 'Clorosis férrica / Deficiencia nutricional',
    scientificName: 'Deficiencia fisiológica de Fe / Mg / N',
    category: 'Deficiencias nutricionales',
    symptomKeywords: ['hojas amarillas con nervaduras verdes', 'amarillamiento general en hojas viejas', 'crecimiento lento'],
    description:
      'Amarillamiento foliar por pH de suelo alcalino que bloquea hierro, lavado de nutrientes o falta de nitrógeno/magnesio.',
    managementMeasures: [
      'Verificar drenaje y pH del sustrato antes de fertilizar (un exceso de agua también impide absorber hierro).',
      'Diferenciar: nervaduras verdes en hojas jóvenes sugiere hierro; hojas viejas amarillas de manera pareja sugiere nitrógeno.',
      'Aplicar compost maduro o quelatos de hierro / fertilizante equilibrado respetando dosis recomendadas.',
    ],
    safetyPrecautions:
      'Almacenar fertilizantes y quelatos en envases originales cerrados lejos de niños y perros/gatos (riesgo de ingestión accidental).',
    sourceName: 'RHS — Nutrient Deficiencies',
    sourceUrl: 'https://www.rhs.org.uk/soil-composts-mulches/nutrient-deficiencies',
  },
  {
    id: 'estres_hidrico_asfixia',
    title: 'Asfixia radicular por exceso de riego o mal drenaje',
    category: 'Problemas de riego',
    symptomKeywords: ['sustrato encharcado', 'hojas lacias con tierra húmeda', 'raíces marrones o blandas', 'pudrición de cuello'],
    description:
      'La falta de oxígeno en el sustrato daña las raíces absorbentes e impide que la planta tome agua, generando aspecto marchito.',
    managementMeasures: [
      'Suspender el riego y revisar orificios de drenaje de macetas o compactación del cantero.',
      'Retirar platos con agua estancada bajo las macetas.',
      'En casos avanzados, extraer el cepellón, recortar raíces podridas con herramienta limpia y trasplantar a sustrato aireado.',
    ],
    safetyPrecautions:
      'No reutilizar sustrato proveniente de plantas con pudrición radicular en otros ejemplares sanos para prevenir patógenos como Phytophthora o Pythium.',
    sourceName: 'RHS — Overwatering and Underwatering',
    sourceUrl: 'https://www.rhs.org.uk/problems/overwatering-and-underwatering',
  },
  {
    id: 'quemadura_solar',
    title: 'Fotoinhibición / Quemadura solar foliar',
    category: 'Exceso de sol',
    symptomKeywords: ['manchas blanquecinas o marrones secas en caras expuestas al sol', 'bordes quemados tras mover planta'],
    description:
      'Daño físico del tejido por exposición repentina a radiación solar intensa o calor reflejado en paredes/baldosas.',
    managementMeasures: [
      'Reubicar en media sombra o colocar malla media sombra temporal durante olas de calor.',
      'Aclimatación gradual al mover plantas de interior o vivero hacia exterior.',
      'No retirar todas las hojas quemadas de golpe si aún tienen tejido verde activo hasta que broten nuevas.',
    ],
    safetyPrecautions:
      'Evitar mojar las hojas bajo sol directo en horas centrales del día; regar temprano por la mañana o al caer el sol.',
    sourceName: 'Missouri Botanical Garden — Sunscald & Leaf Scorch',
    sourceUrl: 'https://www.missouribotanicalgarden.org/gardens-gardening/your-garden/help-for-the-home-gardener/advice-tips-resources/visual-guides/leaf-scorch',
  },
  {
    id: 'dano_helada',
    title: 'Daño por frío o heladas',
    category: 'Frío',
    symptomKeywords: ['tejido traslúcido u oscuro tras madrugada fría', 'brotes negros', 'hojas marchitas post helada'],
    description:
      'Congelamiento intracelular en especies sensibles durante heladas tardías o invernales (frecuentes en Concordia junio–agosto).',
    managementMeasures: [
      'No podar de inmediato las ramas quemadas: el follaje seco protege los brotes internos de futuras heladas.',
      'Usar tela antihelada respirable (no plástico pegado directamente a la hoja) durante las noches con alerta <= 2 °C.',
      'Acolchar (mulching) la base radicular con corteza o paja seca.',
    ],
    safetyPrecautions:
      'Asegurar estacas o soportes de cobertores antihelada para que no dañen ramas ni causen tropiezos en zonas de paso.',
    sourceName: 'RHS — Frost Damage',
    sourceUrl: 'https://www.rhs.org.uk/problems/frost-damage',
  },
  {
    id: 'compactacion_salinidad',
    title: 'Suelo compactado, costra superficial o exceso de sales',
    category: 'Suelo',
    symptomKeywords: ['agua no infiltra y escurre', 'costra blanca en maceta', 'puntas secas por sales'],
    description:
      'Pérdida de porosidad del terreno o acumulación mineral por aguas duras y fertilizaciones reiteradas sin lavado.',
    managementMeasures: [
      'Descompactar suavemente la capa superficial sin dañar raíces e incorporar compost maduro o turba/fibra según especie.',
      'En macetas con costra blanca, realizar riegos lentos de lavado dejando drenar completamente el exceso.',
      'Renovar parcialmente el sustrato superficial cada temporada.',
    ],
    safetyPrecautions:
      'Usar guantes al manipular sustratos o enmiendas y lavar herramientas luego de trabajar suelos con sospecha de hongos.',
    sourceName: 'INTA — Manejo de Suelos y Compostaje',
    sourceUrl: 'https://inta.gob.ar/',
  },
];

export interface GardenStyleTemplateInfo {
  name: string;
  description: string;
  recommendedConditions: string;
  buildElements: (lengthM: number, widthM: number) => GardenCanvasElement[];
}

export const GARDEN_STYLE_TEMPLATES: GardenStyleTemplateInfo[] = [
  {
    name: 'Moderno',
    description: 'Líneas geométricas limpias, solados ordenados, canteros perimetrales e iluminación puntual.',
    recommendedConditions: 'Patios, frentes, piscinas y terrazas urbanas',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Césped principal', xM: 0.4, yM: 0.4, wM: Math.max(1.5, L - 0.8), hM: Math.max(1.5, W - 0.8), colorHex: '#4ade80', sunZone: 'sol' },
      { id: 'el_2', kind: 'path', label: 'Sendero lajas geométricas', xM: L * 0.15, yM: 0.4, wM: Math.max(1, L * 0.16), hM: Math.max(1.5, W - 0.8), colorHex: '#cbd5e1' },
      { id: 'el_3', kind: 'bed', label: 'Cantero lineal arquitectónico', xM: 0.4, yM: 0.4, wM: Math.max(1, L * 0.25), hM: Math.max(1.2, W * 0.35), colorHex: '#854d0e', sunZone: 'sol' },
      { id: 'el_4', kind: 'seating', label: 'Deck / Estar exterior', xM: L * 0.55, yM: W * 0.55, wM: Math.max(1.5, L * 0.35), hM: Math.max(1.5, W * 0.35), colorHex: '#d97706' },
      { id: 'el_5', kind: 'light', label: 'Luminaria baliza LED', xM: L * 0.34, yM: W * 0.3, wM: 0.4, hM: 0.4, colorHex: '#facc15' },
    ],
  },
  {
    name: 'Tropical',
    description: 'Capas frondosas de follaje amplio, media sombra fresca y vegetación exuberante húmeda.',
    recommendedConditions: 'Clima cálido húmedo como Concordia (resguardado de heladas fuertes)',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Base verde húmeda', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#22c55e', sunZone: 'media_sombra' },
      { id: 'el_2', kind: 'tree', label: 'Palmera o árbol tropical', xM: L * 0.15, yM: W * 0.15, wM: Math.max(1.4, L * 0.22), hM: Math.max(1.4, L * 0.22), colorHex: '#15803d', sunZone: 'sol' },
      { id: 'el_3', kind: 'shrub', label: 'Macizo de hojas grandes', xM: L * 0.65, yM: W * 0.15, wM: Math.max(1.2, L * 0.25), hM: Math.max(1.2, W * 0.35), colorHex: '#166534', sunZone: 'media_sombra' },
      { id: 'el_4', kind: 'path', label: 'Camino curvo en piedra', xM: L * 0.4, yM: 0.3, wM: Math.max(0.9, L * 0.15), hM: Math.max(1.5, W - 0.6), colorHex: '#94a3b8' },
    ],
  },
  {
    name: 'Mediterráneo',
    description: 'Especies resistentes al sol y sequía moderada combinadas con gravas claras y aromáticas.',
    recommendedConditions: 'Pleno sol y suelos con excelente drenaje',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'stone', label: 'Superficie grava clara', xM: 0.3, yM: 0.3, wM: Math.max(1.5, L - 0.6), hM: Math.max(1.5, W - 0.6), colorHex: '#e7e5e4', sunZone: 'sol' },
      { id: 'el_2', kind: 'bed', label: 'Cantero aromáticas (Lavanda/Romero)', xM: 0.5, yM: 0.5, wM: Math.max(1.5, L * 0.4), hM: Math.max(1, W * 0.28), colorHex: '#a16207', sunZone: 'sol' },
      { id: 'el_3', kind: 'tree', label: 'Ejemplar porte mediterráneo', xM: L * 0.7, yM: W * 0.2, wM: Math.max(1.2, L * 0.2), hM: Math.max(1.2, L * 0.2), colorHex: '#4d7c0f', sunZone: 'sol' },
      { id: 'el_4', kind: 'pot', label: 'Macetón terracota', xM: L * 0.2, yM: W * 0.65, wM: 0.8, hM: 0.8, colorHex: '#c2410c' },
    ],
  },
  {
    name: 'Minimalista',
    description: 'Máxima simplicidad espacial, pocas especies repetidas en bloque y amplio respiro visual.',
    recommendedConditions: 'Balcones, patios chicos y frentes contemporáneos',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'stone', label: 'Base mineral uniforme', xM: 0.3, yM: 0.3, wM: Math.max(1.4, L - 0.6), hM: Math.max(1.4, W - 0.6), colorHex: '#d6d3d1' },
      { id: 'el_2', kind: 'bed', label: 'Franja única gramíneas/bajo porte', xM: 0.4, yM: W * 0.1, wM: Math.max(1.4, L - 0.8), hM: Math.max(0.8, W * 0.22), colorHex: '#3f6212', sunZone: 'sol' },
      { id: 'el_3', kind: 'furniture', label: 'Banco lineal', xM: L * 0.3, yM: W * 0.68, wM: Math.max(1.2, L * 0.4), hM: Math.max(0.6, W * 0.15), colorHex: '#57534e' },
    ],
  },
  {
    name: 'Japonés',
    description: 'Asimetría armónica, piedras focales, sendero de paso y especies de textura serena.',
    recommendedConditions: 'Patios contemplativos con media sombra o sol filtrado',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'stone', label: 'Jardín de grava rastrillada', xM: 0.3, yM: 0.3, wM: Math.max(1.5, L - 0.6), hM: Math.max(1.5, W - 0.6), colorHex: '#e2e8f0' },
      { id: 'el_2', kind: 'stone', label: 'Grupo rocas focales', xM: L * 0.25, yM: W * 0.25, wM: Math.max(1, L * 0.2), hM: Math.max(0.9, W * 0.2), colorHex: '#64748b' },
      { id: 'el_3', kind: 'tree', label: 'Árbol escultural', xM: L * 0.65, yM: W * 0.2, wM: Math.max(1.2, L * 0.22), hM: Math.max(1.2, L * 0.22), colorHex: '#15803d', sunZone: 'media_sombra' },
      { id: 'el_4', kind: 'path', label: 'Pasos de piedra', xM: L * 0.42, yM: W * 0.45, wM: Math.max(0.8, L * 0.15), hM: Math.max(1.2, W * 0.48), colorHex: '#94a3b8' },
    ],
  },
  {
    name: 'Natural',
    description: 'Canteros orgánicos curvos que integran alturas escalonadas sin rigidez geométrica.',
    recommendedConditions: 'Jardines traseros, parques y bordes amplios',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Pradera verde orgánica', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#4ade80', sunZone: 'sol' },
      { id: 'el_2', kind: 'bed', label: 'Cantero curvo mixto', xM: 0.4, yM: 0.4, wM: Math.max(1.4, L * 0.38), hM: Math.max(1.2, W * 0.4), colorHex: '#713f12', sunZone: 'sol' },
      { id: 'el_3', kind: 'flower', label: 'Grupo herbáceas con flor', xM: L * 0.6, yM: W * 0.55, wM: Math.max(1, L * 0.28), hM: Math.max(1, W * 0.28), colorHex: '#ec4899', sunZone: 'sol' },
    ],
  },
  {
    name: 'Silvestre',
    description: 'Estética tipo pradera de bajo disturbio pensada para atraer mariposas y polinizadores.',
    recommendedConditions: 'Soleado y abierto',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Pradera silvestre', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#86efac', sunZone: 'sol' },
      { id: 'el_2', kind: 'flower', label: 'Manchón polinizadores', xM: L * 0.15, yM: W * 0.2, wM: Math.max(1.2, L * 0.35), hM: Math.max(1.2, W * 0.45), colorHex: '#f59e0b', sunZone: 'sol' },
      { id: 'el_3', kind: 'flower', label: 'Borde floral rústico', xM: L * 0.55, yM: W * 0.45, wM: Math.max(1.2, L * 0.35), hM: Math.max(1.2, W * 0.38), colorHex: '#a855f7', sunZone: 'sol' },
    ],
  },
  {
    name: 'Plantas nativas',
    description: 'Diseño adaptado a la flora regional del Litoral / Entre Ríos para mayor resiliencia y fauna benéfica.',
    recommendedConditions: 'Clima local Concordia con menor demanda hídrica tras arraigo',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Cobertura rústica adaptada', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#4ade80', sunZone: 'sol' },
      { id: 'el_2', kind: 'tree', label: 'Árbol nativo regional', xM: L * 0.2, yM: W * 0.15, wM: Math.max(1.4, L * 0.24), hM: Math.max(1.4, L * 0.24), colorHex: '#15803d', sunZone: 'sol' },
      { id: 'el_3', kind: 'shrub', label: 'Arbustiva nativa melífera', xM: L * 0.62, yM: W * 0.3, wM: Math.max(1.1, L * 0.26), hM: Math.max(1.1, W * 0.34), colorHex: '#166534', sunZone: 'sol' },
    ],
  },
  {
    name: 'Bajo mantenimiento',
    description: 'Zonas cubiertas con mulch o piedra, riego optimizado y especies perennes rústicas.',
    recommendedConditions: 'Cualquier espacio familiar con poco tiempo semanal disponible',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'stone', label: 'Mulch / Piedra anti-maleza', xM: 0.3, yM: 0.3, wM: Math.max(1.5, L - 0.6), hM: Math.max(1.5, W - 0.6), colorHex: '#d6d3d1' },
      { id: 'el_2', kind: 'shrub', label: 'Arbusto rústico perenne', xM: L * 0.2, yM: W * 0.25, wM: Math.max(1.1, L * 0.24), hM: Math.max(1.1, W * 0.28), colorHex: '#16a34a', sunZone: 'sol' },
      { id: 'el_3', kind: 'pot', label: 'Maceta suculentas / resistentes', xM: L * 0.65, yM: W * 0.55, wM: Math.max(0.8, L * 0.18), hM: Math.max(0.8, L * 0.18), colorHex: '#65a30d', sunZone: 'sol' },
    ],
  },
  {
    name: 'Con flores',
    description: 'Canteros de floración escalonada y coloración visible desde los ambientes principales.',
    recommendedConditions: 'Sectores soleados o media sombra luminosa',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Césped marco verde', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#4ade80', sunZone: 'sol' },
      { id: 'el_2', kind: 'flower', label: 'Cantero floración primavera-verano', xM: 0.4, yM: 0.4, wM: Math.max(1.4, L * 0.4), hM: Math.max(1, W * 0.32), colorHex: '#f43f5e', sunZone: 'sol' },
      { id: 'el_3', kind: 'flower', label: 'Cantero floración otoño-invierno', xM: L * 0.52, yM: W * 0.58, wM: Math.max(1.4, L * 0.4), hM: Math.max(1, W * 0.32), colorHex: '#8b5cf6', sunZone: 'sol' },
    ],
  },
  {
    name: 'Árboles y arbustos',
    description: 'Estructura permanente de sombra, cerco vivo perimetral y volumen arbóreo ordenado.',
    recommendedConditions: 'Parques, jardines amplios y medianeras',
    buildElements: (L, W) => [
      { id: 'el_1', kind: 'lawn', label: 'Parque abierto', xM: 0.2, yM: 0.2, wM: Math.max(1.5, L - 0.4), hM: Math.max(1.5, W - 0.4), colorHex: '#4ade80', sunZone: 'sol' },
      { id: 'el_2', kind: 'tree', label: 'Árbol de sombra principal', xM: L * 0.25, yM: W * 0.2, wM: Math.max(1.6, L * 0.28), hM: Math.max(1.6, L * 0.28), colorHex: '#14532d', sunZone: 'sol' },
      { id: 'el_3', kind: 'shrub', label: 'Cerco vivo perimetral', xM: 0.3, yM: W - 1.1, wM: Math.max(1.5, L - 0.6), hM: 0.8, colorHex: '#166534', sunZone: 'sol' },
    ],
  },
];

export interface SouthernSeasonGuide {
  season: 'Verano' | 'Otoño' | 'Invierno' | 'Primavera';
  months: string;
  climateNote: string;
  keyTasks: string[];
}

export function getCurrentSouthernSeason(): SouthernSeasonGuide {
  const month = new Date().getMonth() + 1; // 1..12
  if (month === 12 || month <= 2) {
    return {
      season: 'Verano',
      months: 'Diciembre – Febrero (Hemisferio Sur)',
      climateNote: 'En Concordia y el Litoral las máximas superan con frecuencia los 33 °C; priorizar riegos al amanecer o atardecer y acolchado.',
      keyTasks: [
        'Revisar humedad profunda en macetas y huerta antes de olas de calor.',
        'Evitar trasplantes a raíz desnuda en días de calor extremo.',
        'Vigilar arañuela roja y trips en épocas secas y calurosas.',
      ],
    };
  }
  if (month >= 3 && month <= 5) {
    return {
      season: 'Otoño',
      months: 'Marzo – Mayo (Hemisferio Sur)',
      climateNote: 'Estación ideal para implantación de césped, árboles, arbustos perennes y huerta de otoño-invierno.',
      keyTasks: [
        'Sembrar huerta otoño-invierno (acelga, lechuga, arveja, espinaca, rabanito).',
        'Preparar compost y mulch protector antes del descenso térmico.',
        'Reducir gradualmente riegos en especies que entran en reposo.',
      ],
    };
  }
  if (month >= 6 && month <= 8) {
    return {
      season: 'Invierno',
      months: 'Junio – Agosto (Hemisferio Sur)',
      climateNote: 'Posibles heladas agrometeorológicas (<= 2 °C en abrigo); proteger especies tropicales y cítricos jóvenes.',
      keyTasks: [
        'Realizar podas de formación o limpieza en especies caducas en reposo.',
        'Colocar tela antihelada por la noche si Open-Meteo anuncia mínima <= 2 °C.',
        'Iniciar almácigos protegidos de tomate y pimiento hacia fines de julio-agosto.',
      ],
    };
  }
  return {
    season: 'Primavera',
    months: 'Septiembre – Noviembre (Hemisferio Sur)',
    climateNote: 'Aumento de horas de luz y temperatura; fase activa de brotación, floración y trasplante exterior.',
    keyTasks: [
      'Trasplantar cultivos de primavera-verano pasado el riesgo de heladas.',
      'Controlar aparición temprana de pulgones en brotes tiernos.',
      'Fertilizar orgánicamente canteros y revisar sistemas de riego antes del verano.',
    ],
  };
}

export const BOTANICAL_PLANTING_GUIDES = [
  {
    name: 'Rosa / Rosal',
    scientificName: 'Rosa chinensis / Rosa hybrida',
    tags: ['Sol directo', 'Flores', 'Arbustos', 'Poda invernal'],
    note: 'Apta para pleno sol en Concordia; podar a fines de invierno.',
  },
  {
    name: 'Lavanda',
    scientificName: 'Lavandula angustifolia',
    tags: ['Sol directo', 'Poco riego', 'Flores', 'Bajo mantenimiento', 'Perennes', 'Clima cálido'],
    note: 'Requiere drenaje excelente y sustrato suelto sin encharcamiento.',
  },
  {
    name: 'Jazmín del cabo / Gardenia',
    scientificName: 'Gardenia jasminoides',
    tags: ['Media sombra', 'Flores', 'Arbustos', 'Hojas decorativas', 'Perennes'],
    note: 'Prefiere suelo levemente ácido y humedad constante sin encharcar.',
  },
  {
    name: 'Lapacho rosado (Nativo regional)',
    scientificName: 'Handroanthus impetiginosus',
    tags: ['Sol directo', 'Árboles', 'Flores', 'Nativas', 'Clima cálido', 'Resistencia al frío'],
    note: 'Especie nativa sudamericana muy adaptada al Litoral.',
  },
  {
    name: 'Ceibo (Nativo regional)',
    scientificName: 'Erythrina crista-galli',
    tags: ['Sol directo', 'Árboles', 'Flores', 'Nativas', 'Riego frecuente'],
    note: 'Tolerante a suelos húmedos del Litoral argentino.',
  },
  {
    name: 'Romero',
    scientificName: 'Salvia rosmarinus',
    tags: ['Sol directo', 'Poco riego', 'Bajo mantenimiento', 'Perennes', 'Clima cálido', 'Resistencia al frío'],
    note: 'Aromática rústica ideal en suelo drenado y sol pleno.',
  },
  {
    name: 'Helecho serrucho',
    scientificName: 'Nephrolepis exaltata',
    tags: ['Sombra', 'Media sombra', 'Hojas decorativas', 'Riego frecuente', 'Perennes'],
    note: 'Proteger de sol directo fuerte y heladas.',
  },
  {
    name: 'Santa Rita / Buganvilla',
    scientificName: 'Bougainvillea spectabilis',
    tags: ['Sol directo', 'Trepadoras', 'Flores', 'Poco riego', 'Clima cálido', 'Bajo mantenimiento'],
    note: 'Florece intensamente a pleno sol; proteger ejemplares jóvenes de heladas intensas.',
  },
  {
    name: 'Bignonia / Trompeta trepadora',
    scientificName: 'Podranea ricasoliana',
    tags: ['Sol directo', 'Trepadoras', 'Flores', 'Clima cálido'],
    note: 'Cobertura rápida para pérgolas y cercos soleados.',
  },
  {
    name: 'Dicondra / Oreja de ratón',
    scientificName: 'Dichondra repens',
    tags: ['Media sombra', 'Sombra', 'Cubresuelos', 'Perennes'],
    note: 'Tapizante de porte bajo para sectores con menor pisoteo.',
  },
  {
    name: 'Falsa viña / Enredadera de muro',
    scientificName: 'Parthenocissus tricuspidata',
    tags: ['Sol directo', 'Media sombra', 'Trepadoras', 'Resistencia al frío'],
    note: 'Follaje caduco otoñal rojizo muy resistente.',
  },
  {
    name: 'Jacarandá',
    scientificName: 'Jacaranda mimosifolia',
    tags: ['Sol directo', 'Árboles', 'Flores', 'Nativas', 'Clima cálido'],
    note: 'Nativo del norte/litoral sudamericano con floración primaveral celeste-violácea.',
  },
];
