import * as THREE from 'three';

export interface VehicleMaterialSet {
  paint: THREE.MeshPhysicalMaterial;
  accentPaint: THREE.MeshPhysicalMaterial;
  roofPaint: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  headlightLens: THREE.MeshPhysicalMaterial;
  reflector: THREE.MeshStandardMaterial;
  ledBeam: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  amberSignal: THREE.MeshStandardMaterial;
  trimBlack: THREE.MeshStandardMaterial;
  mattePlastic: THREE.MeshStandardMaterial;
  grille: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  engineMetal: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  exhaustMetal: THREE.MeshStandardMaterial;
  caliper: THREE.MeshStandardMaterial;
  saddle: THREE.MeshStandardMaterial;
  interior: THREE.MeshStandardMaterial;
  tireStreet: THREE.MeshStandardMaterial;
  tireKnobby: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

function createTreadTexture(knobby: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#555555';
    ctx.fillRect(0, 0, 256, 256);

    if (knobby) {
      // Aggressive dual-sport / enduro knobby lugs
      ctx.fillStyle = '#ffffff';
      const rows = 8;
      const cols = 4;
      const cellW = 256 / cols;
      const cellH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const stagger = r % 2 === 0 ? 0 : cellW * 0.45;
          const x = ((c * cellW + stagger) % 256) - 6;
          const y = r * cellH + 4;
          ctx.fillRect(x, y, cellW * 0.56, cellH * 0.62);
        }
      }
      ctx.fillStyle = '#181818';
      for (let r = 0; r < rows; r++) {
        ctx.fillRect(0, r * cellH, 256, 4);
      }
    } else {
      // Directional street tire tread grooves
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 7;
      // Center circumferential ribs
      for (const gx of [96, 160]) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, 256);
        ctx.stroke();
      }
      // Angled shoulder sipes
      ctx.lineWidth = 6;
      for (let y = -32; y < 288; y += 28) {
        ctx.beginPath();
        ctx.moveTo(10, y);
        ctx.lineTo(92, y + 20);
        ctx.moveTo(246, y);
        ctx.lineTo(164, y + 20);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

function createGrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    const step = 16;
    for (let y = 0; y <= 128; y += step) {
      for (let x = 0; x <= 128; x += step) {
        const ox = ((y / step) % 2) * (step / 2);
        ctx.strokeRect(x + ox - step / 2, y, step * 0.75, step * 0.75);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createPlateTexture(plateText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 96);
    // Mercosur-inspired top blue bar
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 256, 22);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VEHÍCULO', 128, 15);
    // Border
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 92);
    // Plate chars
    const label = (plateText || 'GARAGE 3D').toUpperCase().slice(0, 11);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVehicleMaterialSet(colorHex: string, plate?: string): VehicleMaterialSet {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#2563eb';
  const baseColor = new THREE.Color(safeHex);
  const accentColor = baseColor.clone().offsetHSL(0.06, 0.12, 0.04);
  const roofDark = new THREE.Color(0x181c24);

  const streetTex = createTreadTexture(false);
  const knobbyTex = createTreadTexture(true);
  const grilleTex = createGrilleTexture();
  const plateTex = createPlateTexture(plate || '');

  const paint = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: 0.2,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });

  const accentPaint = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.4,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const roofPaint = new THREE.MeshPhysicalMaterial({
    color: baseColor.getHex() === 0x1e293b ? 0x0f172a : roofDark,
    roughness: 0.26,
    metalness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x111827,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.42,
    reflectivity: 0.92,
    ior: 1.5,
  });

  const headlightLens = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.48,
  });

  const reflector = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.12,
    metalness: 0.96,
  });

  const ledBeam = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.45,
    roughness: 0.15,
  });

  const taillight = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.2,
  });

  const amberSignal = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    roughness: 0.22,
  });

  const trimBlack = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.62,
    metalness: 0.18,
  });

  const mattePlastic = new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.78,
    metalness: 0.06,
  });

  const grille = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.55,
    metalness: 0.35,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.12,
    metalness: 0.96,
  });

  const alloy = new THREE.MeshStandardMaterial({
    color: 0xd4dae3,
    roughness: 0.22,
    metalness: 0.86,
  });

  const engineMetal = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.36,
    metalness: 0.78,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x2d333d,
    roughness: 0.42,
    metalness: 0.68,
  });

  const exhaustMetal = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    roughness: 0.34,
    metalness: 0.82,
  });

  const caliper = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.3,
    metalness: 0.5,
  });

  const saddle = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.82,
    metalness: 0.04,
  });

  const interior = new THREE.MeshStandardMaterial({
    color: 0x1f242d,
    roughness: 0.85,
    metalness: 0.05,
  });

  const tireStreet = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.78,
    metalness: 0.06,
    bumpMap: streetTex,
    bumpScale: 0.015,
  });

  const tireKnobby = new THREE.MeshStandardMaterial({
    color: 0x161618,
    roughness: 0.84,
    metalness: 0.05,
    bumpMap: knobbyTex,
    bumpScale: 0.036,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.35,
    metalness: 0.1,
  });

  return {
    paint,
    accentPaint,
    roofPaint,
    glass,
    headlightLens,
    reflector,
    ledBeam,
    taillight,
    amberSignal,
    trimBlack,
    mattePlastic,
    grille,
    chrome,
    alloy,
    engineMetal,
    darkSteel,
    exhaustMetal,
    caliper,
    saddle,
    interior,
    tireStreet,
    tireKnobby,
    plateMat,
    textures: [streetTex, knobbyTex, grilleTex, plateTex],
  };
}
