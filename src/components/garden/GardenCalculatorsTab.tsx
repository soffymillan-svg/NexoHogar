import React, { useState } from 'react';
import { Calculator, CheckCircle2, PackagePlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import { todayISO } from '../../types';

type CalcId =
  | 'superficie'
  | 'tierra'
  | 'macetas'
  | 'cesped'
  | 'plantas'
  | 'cercos'
  | 'riego'
  | 'fertilizacion';

const CALC_TABS: Array<{ id: CalcId; label: string }> = [
  { id: 'superficie', label: '1. Superficie' },
  { id: 'tierra', label: '2. Tierra y sustrato' },
  { id: 'macetas', label: '3. Macetas' },
  { id: 'cesped', label: '4. Césped' },
  { id: 'plantas', label: '5. Plantas / separación' },
  { id: 'cercos', label: '6. Cercos vivos' },
  { id: 'riego', label: '7. Agua de riego' },
  { id: 'fertilizacion', label: '8. Fertilización' },
];

export const GardenCalculatorsTab: React.FC = () => {
  const { canWrite } = useApp();
  const editable = canWrite('garden');
  const { createFamilyDoc } = useFamilyData();

  const [activeCalc, setActiveCalc] = useState<CalcId>('superficie');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // 1. Superficie
  const [surfShape, setSurfShape] = useState<'rect' | 'circle' | 'tri'>('rect');
  const [surfA, setSurfA] = useState(6);
  const [surfB, setSurfB] = useState(4);
  const surfArea =
    surfShape === 'rect'
      ? surfA * surfB
      : surfShape === 'circle'
      ? Math.PI * (surfA / 2) * (surfA / 2)
      : (surfA * surfB) / 2;

  // 2. Tierra y sustrato
  const [soilArea, setSoilArea] = useState(8);
  const [soilDepthCm, setSoilDepthCm] = useState(20);
  const [bagLiters, setBagLiters] = useState(40);
  const soilM3 = soilArea * (soilDepthCm / 100);
  const soilLiters = soilM3 * 1000;
  const soilBags = Math.ceil(soilLiters / Math.max(1, bagLiters));

  // 3. Macetas
  const [potShape, setPotShape] = useState<'rect' | 'cyl'>('cyl');
  const [potDiamTopCm, setPotDiamTopCm] = useState(35);
  const [potDiamBotCm, setPotDiamBotCm] = useState(26);
  const [potWidthCm, setPotWidthCm] = useState(30);
  const [potHeightCm, setPotHeightCm] = useState(32);
  const [potQty, setPotQty] = useState(4);
  const singlePotLiters =
    potShape === 'rect'
      ? (potDiamTopCm * potWidthCm * potHeightCm) / 1000
      : (() => {
          const r1 = potDiamTopCm / 2;
          const r2 = potDiamBotCm / 2;
          const volCm3 = ((Math.PI * potHeightCm) / 3) * (r1 * r1 + r1 * r2 + r2 * r2);
          return volCm3 / 1000;
        })();
  const totalPotLiters = singlePotLiters * potQty;

  // 4. Césped
  const [lawnAreaM2, setLawnAreaM2] = useState(40);
  const [lawnMarginPct, setLawnMarginPct] = useState(10);
  const [sodTileAreaM2, setSodTileAreaM2] = useState(0.5); // ej. pan 0.5x1 m = 0.5 m2
  const [seedGramsPerM2, setSeedGramsPerM2] = useState(35);
  const lawnEffectiveM2 = lawnAreaM2 * (1 + lawnMarginPct / 100);
  const sodTilesNeeded = Math.ceil(lawnEffectiveM2 / Math.max(0.05, sodTileAreaM2));
  const seedKgNeeded = (lawnEffectiveM2 * seedGramsPerM2) / 1000;

  // 5. Plantas según separación
  const [bedLenM, setBedLenM] = useState(5);
  const [bedWidM, setBedWidM] = useState(1.2);
  const [plantSpacingCm, setPlantSpacingCm] = useState(35);
  const [plantingPattern, setPlantingPattern] = useState<'square' | 'triangle'>('square');
  const spacingM = Math.max(0.05, plantSpacingCm / 100);
  const plantsNeeded =
    plantingPattern === 'square'
      ? Math.max(1, Math.floor(bedLenM / spacingM + 1e-6) * Math.floor(bedWidM / spacingM + 1e-6))
      : Math.max(1, Math.round((bedLenM * bedWidM) / (spacingM * spacingM * 0.866)));

  // 6. Cercos vivos
  const [hedgeLenM, setHedgeLenM] = useState(15);
  const [hedgeSpacingCm, setHedgeSpacingCm] = useState(60);
  const [hedgeRows, setHedgeRows] = useState(1);
  const hedgePlants = Math.max(1, Math.ceil(hedgeLenM / Math.max(0.1, hedgeSpacingCm / 100))) * hedgeRows;

  // 7. Riego (agua necesaria)
  const [irrAreaM2, setIrrAreaM2] = useState(25);
  const [irrDepthMm, setIrrDepthMm] = useState(8); // 1 mm = 1 L / m²
  const [hoseFlowLMin, setHoseFlowLMin] = useState(12);
  const irrTotalLiters = irrAreaM2 * irrDepthMm;
  const irrMinutesNeeded = irrTotalLiters / Math.max(0.5, hoseFlowLMin);

  // 8. Fertilización
  const [fertMode, setFertMode] = useState<'area' | 'water'>('area');
  const [fertTargetQty, setFertTargetQty] = useState(20); // m² or litros
  const [fertLabelDose, setFertLabelDose] = useState(25); // g/m² or ml/L according to manufacturer label
  const fertTotal = fertTargetQty * fertLabelDose;

  const sendToMaterials = async (itemName: string, category: string, neededQty: number, unit: string) => {
    if (!editable) return;
    await createFamilyDoc(
      'gardenMaterials',
      {
        name: itemName.slice(0, 140),
        category,
        quantity: 0,
        neededQty: Math.round(neededQty * 100) / 100,
        unit: unit.slice(0, 30),
        condition: 'faltante',
        purchaseDate: todayISO(),
        price: 0,
        notes: 'Calculado desde Calculadoras de Jardín',
      },
      'gmat'
    );
    setSavedToast(`Agregado a Materiales: ${itemName} (${neededQty.toFixed(1)} ${unit})`);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Cálculo Agronómico y Dimensionamiento Exacto
          </p>
          <h3 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-700" />
            Calculadoras de Jardinería (8 herramientas)
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CALC_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveCalc(t.id);
                setSavedToast(null);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                activeCalc === t.id
                  ? 'bg-emerald-800 border-emerald-800 text-white'
                  : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-emerald-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {savedToast && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedToast}
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
        {activeCalc === 'superficie' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">1. Cálculo de Superficie</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Forma del sector</span>
                <select
                  value={surfShape}
                  onChange={(e) => setSurfShape(e.target.value as 'rect' | 'circle' | 'tri')}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="rect">Rectangular (Largo × Ancho)</option>
                  <option value="circle">Circular (π × r²)</option>
                  <option value="tri">Triangular ((Base × Altura) / 2)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">
                  {surfShape === 'circle' ? 'Diámetro (m)' : surfShape === 'tri' ? 'Base (m)' : 'Largo (m)'}
                </span>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={surfA}
                  onChange={(e) => setSurfA(Math.max(0.1, Number(e.target.value) || 0.1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              {surfShape !== 'circle' && (
                <label className="space-y-1">
                  <span className="font-semibold">{surfShape === 'tri' ? 'Altura (m)' : 'Ancho (m)'}</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.1}
                    value={surfB}
                    onChange={(e) => setSurfB(Math.max(0.1, Number(e.target.value) || 0.1))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </label>
              )}
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <p className="text-stone-600 dark:text-slate-300">Superficie total calculada:</p>
              <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums mt-0.5">
                {surfArea.toFixed(2)} m²
              </p>
            </div>
          </div>
        )}

        {activeCalc === 'tierra' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">2. Cálculo de Tierra y Sustrato</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Superficie (m²)</span>
                <input
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={soilArea}
                  onChange={(e) => setSoilArea(Math.max(0.1, Number(e.target.value) || 0.1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Espesor / profundidad (cm)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={soilDepthCm}
                  onChange={(e) => setSoilDepthCm(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Capacidad por bolsa (litros)</span>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={bagLiters}
                  onChange={(e) => setBagLiters(Math.max(5, Number(e.target.value) || 20))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-stone-500">Fórmula: Área (m²) × (Prof. cm / 100) × 1000</p>
                <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums mt-1">
                  {soilM3.toFixed(2)} m³ · {Math.round(soilLiters)} litros · {soilBags} bolsas de {bagLiters} L
                </p>
              </div>
              {editable && (
                <button
                  type="button"
                  onClick={() => sendToMaterials(`Tierra / sustrato (bolsas ${bagLiters} L)`, 'tierra', soilBags, 'bolsas')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white font-semibold"
                >
                  <PackagePlus className="w-4 h-4" /> Enviar a Materiales
                </button>
              )}
            </div>
          </div>
        )}

        {activeCalc === 'macetas' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">3. Cálculo de Volumen para Macetas</h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Formato</span>
                <select
                  value={potShape}
                  onChange={(e) => setPotShape(e.target.value as 'rect' | 'cyl')}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="cyl">Redonda / cónica</option>
                  <option value="rect">Jardinera rectangular</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{potShape === 'cyl' ? 'Diám. superior (cm)' : 'Largo (cm)'}</span>
                <input
                  type="number"
                  min={5}
                  value={potDiamTopCm}
                  onChange={(e) => setPotDiamTopCm(Math.max(5, Number(e.target.value) || 5))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{potShape === 'cyl' ? 'Diám. inferior (cm)' : 'Ancho (cm)'}</span>
                <input
                  type="number"
                  min={5}
                  value={potShape === 'cyl' ? potDiamBotCm : potWidthCm}
                  onChange={(e) =>
                    potShape === 'cyl'
                      ? setPotDiamBotCm(Math.max(5, Number(e.target.value) || 5))
                      : setPotWidthCm(Math.max(5, Number(e.target.value) || 5))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Alto (cm) / Cantidad macetas</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={5}
                    value={potHeightCm}
                    onChange={(e) => setPotHeightCm(Math.max(5, Number(e.target.value) || 5))}
                    className="w-1/2 px-2 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    value={potQty}
                    onChange={(e) => setPotQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-1/2 px-2 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                </div>
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                  {singlePotLiters.toFixed(1)} L por maceta · Total ({potQty} macetas): {totalPotLiters.toFixed(1)} litros
                </p>
                <p className="text-stone-600 dark:text-slate-300 mt-0.5">
                  Equivale a {Math.ceil(totalPotLiters / 20)} bolsas de sustrato de 20 L.
                </p>
              </div>
              {editable && (
                <button
                  type="button"
                  onClick={() => sendToMaterials('Sustrato liviano para macetas', 'sustratos', totalPotLiters, 'litros')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white font-semibold"
                >
                  <PackagePlus className="w-4 h-4" /> Enviar a Materiales
                </button>
              )}
            </div>
          </div>
        )}

        {activeCalc === 'cesped' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">4. Cálculo de Césped (Panes / Semilla)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Área neta (m²)</span>
                <input
                  type="number"
                  min={1}
                  value={lawnAreaM2}
                  onChange={(e) => setLawnAreaM2(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Margen cortes/desperdicio (%)</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={lawnMarginPct}
                  onChange={(e) => setLawnMarginPct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Superficie por pan/tepe (m²)</span>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={sodTileAreaM2}
                  onChange={(e) => setSodTileAreaM2(Math.max(0.1, Number(e.target.value) || 0.5))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Dosis semilla (g/m² según envase)</span>
                <input
                  type="number"
                  min={5}
                  value={seedGramsPerM2}
                  onChange={(e) => setSeedGramsPerM2(Math.max(5, Number(e.target.value) || 35))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                  {lawnEffectiveM2.toFixed(1)} m² con margen · {sodTilesNeeded} panes de {sodTileAreaM2} m² ·{' '}
                  {seedKgNeeded.toFixed(2)} kg semilla
                </p>
              </div>
              {editable && (
                <button
                  type="button"
                  onClick={() => sendToMaterials('Panes de césped natural', 'semillas', sodTilesNeeded, 'panes')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white font-semibold"
                >
                  <PackagePlus className="w-4 h-4" /> Enviar panes a Materiales
                </button>
              )}
            </div>
          </div>
        )}

        {activeCalc === 'plantas' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">
              5. Cálculo de Plantas según Separación (Marco de Plantación)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Largo cantero (m)</span>
                <input
                  type="number"
                  min={0.2}
                  step={0.1}
                  value={bedLenM}
                  onChange={(e) => setBedLenM(Math.max(0.2, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Ancho cantero (m)</span>
                <input
                  type="number"
                  min={0.2}
                  step={0.1}
                  value={bedWidM}
                  onChange={(e) => setBedWidM(Math.max(0.2, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Distancia entre plantas (cm)</span>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={plantSpacingCm}
                  onChange={(e) => setPlantSpacingCm(Math.max(5, Number(e.target.value) || 20))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Disposición</span>
                <select
                  value={plantingPattern}
                  onChange={(e) => setPlantingPattern(e.target.value as 'square' | 'triangle')}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="square">Marco cuadrado / filas</option>
                  <option value="triangle">Tresbolillo (triangular)</option>
                </select>
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                {plantsNeeded} ejemplares recomendados para cubrir {(bedLenM * bedWidM).toFixed(2)} m²
              </p>
              <p className="font-mono text-[11px] text-stone-600 dark:text-slate-400 mt-1">
                Separación: {plantSpacingCm} cm ({plantingPattern === 'triangle' ? 'tresbolillo d² × 0,866' : 'grilla ortogonal'})
              </p>
            </div>
          </div>
        )}

        {activeCalc === 'cercos' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">6. Cálculo de Cercos Vivos</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Longitud lineal del cerco (m)</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={hedgeLenM}
                  onChange={(e) => setHedgeLenM(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Distancia entre arbustos (cm)</span>
                <input
                  type="number"
                  min={20}
                  step={5}
                  value={hedgeSpacingCm}
                  onChange={(e) => setHedgeSpacingCm(Math.max(20, Number(e.target.value) || 50))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Cantidad de hileras</span>
                <select
                  value={hedgeRows}
                  onChange={(e) => setHedgeRows(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value={1}>1 hilera simple</option>
                  <option value={2}>2 hileras (cerco denso)</option>
                </select>
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                {hedgePlants} plantas para {hedgeLenM} m lineales ({hedgeRows} hilera{hedgeRows > 1 ? 's' : ''})
              </p>
            </div>
          </div>
        )}

        {activeCalc === 'riego' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">7. Cálculo de Agua Necesaria para Riego</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Superficie a regar (m²)</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={irrAreaM2}
                  onChange={(e) => setIrrAreaM2(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Lámina aplicada (mm = L/m²)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={irrDepthMm}
                  onChange={(e) => setIrrDepthMm(Math.max(1, Number(e.target.value) || 5))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Caudal de canilla / sistema (L/min)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={hoseFlowLMin}
                  onChange={(e) => setHoseFlowLMin(Math.max(1, Number(e.target.value) || 10))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900">
              <p className="font-mono text-[11px] text-stone-600 dark:text-slate-400">
                1 mm de lámina equivale exactamente a 1 litro por m².
              </p>
              <p className="text-xl font-bold text-sky-900 dark:text-sky-300 tabular-nums mt-1">
                {irrTotalLiters.toFixed(1)} litros necesarios · Tiempo estimado a {hoseFlowLMin} L/min:{' '}
                {irrMinutesNeeded.toFixed(1)} minutos
              </p>
            </div>
          </div>
        )}

        {activeCalc === 'fertilizacion' && (
          <div className="space-y-4">
            <h4 className="text-base font-bold text-stone-900 dark:text-white">
              8. Cálculo de Dosis de Fertilización (según etiqueta del producto)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Tipo de aplicación</span>
                <select
                  value={fertMode}
                  onChange={(e) => setFertMode(e.target.value as 'area' | 'water')}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="area">Granulado al suelo (g / m²)</option>
                  <option value="water">Líquido en agua de riego (ml / L)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">
                  {fertMode === 'area' ? 'Superficie a cubrir (m²)' : 'Agua en regadera / tanque (Litros)'}
                </span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={fertTargetQty}
                  onChange={(e) => setFertTargetQty(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">
                  {fertMode === 'area' ? 'Dosis del envase (g/m²)' : 'Dosis del envase (ml/L)'}
                </span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={fertLabelDose}
                  onChange={(e) => setFertLabelDose(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <p className="text-xl font-bold text-emerald-900 dark:text-emerald-300 tabular-nums">
                Total a dosificar: {fertTotal.toFixed(1)} {fertMode === 'area' ? 'gramos' : 'ml'}
                {fertTotal >= 1000 ? ` (${(fertTotal / 1000).toFixed(2)} ${fertMode === 'area' ? 'kg' : 'L'})` : ''}
              </p>
              <p className="text-[11px] text-stone-600 dark:text-slate-400 mt-1">
                Utiliza siempre la dosis indicada en el marbete del fabricante para la especie tratada.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
