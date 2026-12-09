import * as THREE from 'three';
import type { Vehicle } from '../../types';
import type { VehicleMaterialSet } from './materials';
import { createCarWheel } from './wheelBuilder';

export interface BuiltVehicleResult {
  group: THREE.Group;
  variantLabel: string;
}

function detectCarSubstyle(
  vehicleType: Vehicle['vehicleType'],
  make = '',
  model = ''
): 'hatchback' | 'sedan' | 'suv' | 'pickup' | 'van' | 'truck' {
  if (vehicleType === 'suv' || vehicleType === 'pickup' || vehicleType === 'van' || vehicleType === 'truck') {
    return vehicleType;
  }
  const text = `${make} ${model}`.toLowerCase();
  const hatchKeywords = [
    'swift',
    'gol',
    '208',
    '207',
    '206',
    'clio',
    'fiesta',
    'up',
    'mobi',
    'argo',
    'yaris',
    'etios',
    'uno',
    'palio',
    'corsa',
    'ka',
    'mini',
    'cooper',
    'kwid',
    'fit',
    'polo',
    'fox',
    'sandero',
    'onix',
    'march',
    'c3',
    'ds3',
    '500',
    'punto',
    'megane',
    'ibiza',
    'leon',
    'golf',
    'a1',
    'a3',
    'spark',
    'celerio',
    'baleno',
  ];
  if (hatchKeywords.some((k) => text.includes(k))) {
    return 'hatchback';
  }
  return 'sedan';
}

function makeRoundedShape(points: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  return shape;
}

function createExtrudedCenterX(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.055,
  bevelSize = 0.045,
  bevelSegments = 4
): THREE.BufferGeometry {
  const depth = Math.max(0.05, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 16,
  });
  // Extrude is in XY plane extruded along +Z. Rotate +PI/2 around Y so +X(shape) -> -Z(world), +Y(shape) -> +Y(world), +Z(extrude) -> +X(world)
  geo.rotateY(Math.PI / 2);
  // Center along X
  geo.translate(-depth * 0.5, 0, 0);
  // Flip Z so positive shape X = +Z front! Let's rotateY(-PI/2) instead:
  // If rotateY(-PI/2): shape +X -> +Z (front!), shape +Y -> +Y (up!), extrude +Z -> -X (centered around 0)
  return geo;
}

function createSideBodyGeometry(
  points: [number, number][],
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.045
): THREE.BufferGeometry {
  const shape = makeRoundedShape(points);
  const depth = Math.max(0.05, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(depth * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildFourWheelerGroup(
  vehicleType: Vehicle['vehicleType'],
  mats: VehicleMaterialSet,
  castShadow: boolean,
  meta?: { make?: string; model?: string; year?: number; plate?: string }
): BuiltVehicleResult {
  const style = detectCarSubstyle(vehicleType, meta?.make, meta?.model);
  const root = new THREE.Group();

  const variantLabels: Record<typeof style, string> = {
    hatchback: 'Hatchback compacto',
    sedan: 'Sedán 4 puertas',
    suv: 'SUV / Crossover 4x4',
    pickup: 'Pick-up Doble Cabina',
    van: 'Utilitario / Van',
    truck: 'Camión de carga',
  };

  if (style === 'truck') {
    buildTruck(root, mats, castShadow);
    return { group: root, variantLabel: variantLabels.truck };
  }

  // Shared dimensional presets (units ~ meters, +Z = Front, -Z = Rear, +Y = Up)
  const dims = {
    hatchback: {
      length: 3.85,
      width: 1.74,
      wheelR: 0.34,
      wheelW: 0.22,
      frontAxleZ: 1.24,
      rearAxleZ: -1.16,
      trackX: 0.81,
      floorY: 0.24,
      beltY: 0.86,
      roofY: 1.46,
      hoodFrontZ: 1.88,
      hoodTopZ: 1.02,
      windshieldTopZ: 0.34,
      roofRearZ: -1.02,
      rearBottomZ: -1.78,
      contrastRoof: true,
    },
    sedan: {
      length: 4.46,
      width: 1.8,
      wheelR: 0.34,
      wheelW: 0.23,
      frontAxleZ: 1.42,
      rearAxleZ: -1.32,
      trackX: 0.84,
      floorY: 0.23,
      beltY: 0.87,
      roofY: 1.42,
      hoodFrontZ: 2.18,
      hoodTopZ: 1.12,
      windshieldTopZ: 0.42,
      roofRearZ: -0.78,
      rearBottomZ: -2.14,
      contrastRoof: false,
    },
    suv: {
      length: 4.52,
      width: 1.9,
      wheelR: 0.39,
      wheelW: 0.26,
      frontAxleZ: 1.44,
      rearAxleZ: -1.34,
      trackX: 0.89,
      floorY: 0.32,
      beltY: 1.02,
      roofY: 1.68,
      hoodFrontZ: 2.18,
      hoodTopZ: 1.15,
      windshieldTopZ: 0.48,
      roofRearZ: -1.36,
      rearBottomZ: -2.12,
      contrastRoof: false,
    },
    pickup: {
      length: 5.08,
      width: 1.94,
      wheelR: 0.41,
      wheelW: 0.27,
      frontAxleZ: 1.62,
      rearAxleZ: -1.42,
      trackX: 0.91,
      floorY: 0.35,
      beltY: 1.08,
      roofY: 1.76,
      hoodFrontZ: 2.46,
      hoodTopZ: 1.38,
      windshieldTopZ: 0.72,
      roofRearZ: -0.26,
      rearBottomZ: -2.42,
      contrastRoof: false,
    },
    van: {
      length: 4.66,
      width: 1.92,
      wheelR: 0.36,
      wheelW: 0.24,
      frontAxleZ: 1.5,
      rearAxleZ: -1.42,
      trackX: 0.89,
      floorY: 0.28,
      beltY: 0.98,
      roofY: 1.94,
      hoodFrontZ: 2.26,
      hoodTopZ: 1.68,
      windshieldTopZ: 1.02,
      roofRearZ: -1.96,
      rearBottomZ: -2.22,
      contrastRoof: false,
    },
  }[style];

  const halfW = dims.width * 0.5;

  // 1. Lower sculpted chassis body (up to beltline)
  const lowerProfile: [number, number][] =
    style === 'pickup'
      ? [
          [dims.rearBottomZ, dims.floorY + 0.08],
          [dims.rearBottomZ + 0.08, dims.floorY],
          [dims.rearAxleZ - 0.5, dims.floorY],
          [dims.rearAxleZ - 0.36, dims.floorY + dims.wheelR * 0.95],
          [dims.rearAxleZ + 0.36, dims.floorY + dims.wheelR * 0.95],
          [dims.rearAxleZ + 0.5, dims.floorY],
          [dims.frontAxleZ - 0.5, dims.floorY],
          [dims.frontAxleZ - 0.36, dims.floorY + dims.wheelR * 0.95],
          [dims.frontAxleZ + 0.36, dims.floorY + dims.wheelR * 0.95],
          [dims.frontAxleZ + 0.5, dims.floorY + 0.03],
          [dims.hoodFrontZ - 0.08, dims.floorY + 0.12],
          [dims.hoodFrontZ, dims.floorY + 0.34],
          [dims.hoodFrontZ - 0.08, dims.beltY - 0.06],
          [dims.hoodTopZ, dims.beltY + 0.03],
          [dims.rearBottomZ + 0.06, dims.beltY + 0.04],
          [dims.rearBottomZ, dims.beltY - 0.08],
        ]
      : [
          [dims.rearBottomZ, dims.floorY + 0.08],
          [dims.rearBottomZ + 0.08, dims.floorY],
          [dims.rearAxleZ - 0.46, dims.floorY],
          [dims.rearAxleZ - 0.34, dims.floorY + dims.wheelR * 0.92],
          [dims.rearAxleZ + 0.34, dims.floorY + dims.wheelR * 0.92],
          [dims.rearAxleZ + 0.46, dims.floorY],
          [dims.frontAxleZ - 0.46, dims.floorY],
          [dims.frontAxleZ - 0.34, dims.floorY + dims.wheelR * 0.92],
          [dims.frontAxleZ + 0.34, dims.floorY + dims.wheelR * 0.92],
          [dims.frontAxleZ + 0.46, dims.floorY + 0.02],
          [dims.hoodFrontZ - 0.09, dims.floorY + 0.09],
          [dims.hoodFrontZ, dims.floorY + 0.32],
          [dims.hoodFrontZ - 0.09, dims.beltY - 0.09],
          [dims.hoodTopZ, dims.beltY + 0.02],
          [dims.rearBottomZ + 0.2, dims.beltY + 0.03],
          [dims.rearBottomZ + 0.02, dims.beltY - 0.08],
        ];

  const lowerBodyGeo = createSideBodyGeometry(lowerProfile, dims.width, 0.075, 0.06);
  const lowerBody = new THREE.Mesh(lowerBodyGeo, mats.paint);
  lowerBody.castShadow = castShadow;
  lowerBody.receiveShadow = castShadow;
  root.add(lowerBody);

  // Hood bulge / sculpted power dome
  const hoodLen = Math.max(0.55, dims.hoodFrontZ - dims.hoodTopZ - 0.14);
  const hoodBulgeGeo = new THREE.BoxGeometry(dims.width * 0.72, 0.055, hoodLen);
  const hoodBulge = new THREE.Mesh(hoodBulgeGeo, mats.paint);
  hoodBulge.position.set(0, dims.beltY - 0.015, (dims.hoodFrontZ + dims.hoodTopZ) * 0.5 - 0.04);
  hoodBulge.rotation.x = 0.095;
  hoodBulge.castShadow = castShadow;
  root.add(hoodBulge);

  // Dark underbody floor pan & wheel well liners
  const underbodyGeo = new THREE.BoxGeometry(dims.width * 0.88, 0.08, dims.length * 0.86);
  const underbody = new THREE.Mesh(underbodyGeo, mats.trimBlack);
  underbody.position.set(0, dims.floorY + 0.05, (dims.frontAxleZ + dims.rearAxleZ) * 0.5);
  root.add(underbody);

  // Rocker skirts & bumper lower valance
  for (const side of [-1, 1]) {
    const skirtGeo = new THREE.BoxGeometry(0.08, 0.1, dims.frontAxleZ - dims.rearAxleZ - 0.82);
    const skirt = new THREE.Mesh(skirtGeo, style === 'suv' || style === 'pickup' ? mats.mattePlastic : mats.paint);
    skirt.position.set(side * (halfW - 0.03), dims.floorY + 0.05, (dims.frontAxleZ + dims.rearAxleZ) * 0.5);
    root.add(skirt);
  }

  // Sculpted Wheel Arch Flares (tactile curved fenders)
  const archMat = style === 'suv' || style === 'pickup' ? mats.mattePlastic : mats.paint;
  const archArcGeo = new THREE.TorusGeometry(dims.wheelR + 0.07, 0.045, 10, 22, Math.PI * 1.06);
  archArcGeo.rotateY(Math.PI / 2);
  for (const axZ of [dims.frontAxleZ, dims.rearAxleZ]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archArcGeo, archMat);
      arch.position.set(side * (halfW - 0.015), dims.wheelR + 0.01, axZ);
      arch.rotation.x = -0.05;
      arch.castShadow = castShadow;
      root.add(arch);
    }
  }

  // 2. Cabin structure + Real Glass Greenhouse + Visible Interior
  const cabinRoofZ1 = dims.windshieldTopZ;
  const cabinRoofZ2 = dims.roofRearZ;
  const cabinBaseZ1 = dims.hoodTopZ + 0.04;
  const cabinBaseZ2 = style === 'pickup' ? cabinRoofZ2 - 0.08 : dims.rearBottomZ + (style === 'sedan' ? 0.42 : 0.14);

  // Dark inner glasshouse core (transparent physical glass over interior!)
  const glassProfile: [number, number][] = [
    [cabinBaseZ2, dims.beltY],
    [cabinBaseZ1, dims.beltY],
    [cabinRoofZ1, dims.roofY - 0.03],
    [cabinRoofZ2, dims.roofY - 0.03],
  ];
  const glassGeo = createSideBodyGeometry(glassProfile, dims.width * 0.83, 0.04, 0.035);
  const glassShell = new THREE.Mesh(glassGeo, mats.glass);
  root.add(glassShell);

  // Roof cap (contrast dark roof for hatchback or matching paint)
  const roofLen = Math.max(0.7, cabinRoofZ1 - cabinRoofZ2 + 0.06);
  const roofGeo = new THREE.BoxGeometry(dims.width * 0.8, 0.055, roofLen);
  const roofMesh = new THREE.Mesh(roofGeo, dims.contrastRoof ? mats.roofPaint : mats.paint);
  roofMesh.position.set(0, dims.roofY - 0.01, (cabinRoofZ1 + cabinRoofZ2) * 0.5);
  roofMesh.castShadow = castShadow;
  root.add(roofMesh);

  // Roof rack rails for SUV / Van
  if (style === 'suv' || style === 'van') {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.045, roofLen * 0.86), mats.alloy);
      rail.position.set(side * (dims.width * 0.34), dims.roofY + 0.035, (cabinRoofZ1 + cabinRoofZ2) * 0.5);
      root.add(rail);
    }
  }

  // Painted or dark A-pillars, B-pillars, C-pillars
  const pillarMat = dims.contrastRoof ? mats.trimBlack : mats.paint;
  const pillarMidX = dims.width * 0.415;
  const aPillarLen = Math.hypot(cabinBaseZ1 - cabinRoofZ1, dims.roofY - dims.beltY);
  const aPillarAngle = Math.atan2(cabinBaseZ1 - cabinRoofZ1, dims.roofY - dims.beltY);
  const cPillarLen = Math.hypot(cabinRoofZ2 - cabinBaseZ2, dims.roofY - dims.beltY);
  const cPillarAngle = -Math.atan2(cabinRoofZ2 - cabinBaseZ2, dims.roofY - dims.beltY);

  for (const side of [-1, 1]) {
    // A-pillar
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, aPillarLen, 0.065), pillarMat);
    aPillar.position.set(
      side * pillarMidX,
      (dims.beltY + dims.roofY) * 0.5 - 0.01,
      (cabinBaseZ1 + cabinRoofZ1) * 0.5
    );
    aPillar.rotation.x = aPillarAngle;
    root.add(aPillar);

    // B-pillar
    const bPillarZ = style === 'pickup' ? (cabinRoofZ1 + cabinRoofZ2) * 0.45 : (cabinRoofZ1 + cabinRoofZ2) * 0.55;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, dims.roofY - dims.beltY, 0.085), mats.trimBlack);
    bPillar.position.set(side * (pillarMidX + 0.005), (dims.beltY + dims.roofY) * 0.5, bPillarZ);
    root.add(bPillar);

    // C-pillar
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, cPillarLen, 0.11), pillarMat);
    cPillar.position.set(
      side * pillarMidX,
      (dims.beltY + dims.roofY) * 0.5 - 0.01,
      (cabinBaseZ2 + cabinRoofZ2) * 0.5
    );
    cPillar.rotation.x = cPillarAngle;
    root.add(cPillar);
  }

  // 3. Visible Cabin Interior (Seats, Headrests, Dashboard, Steering Wheel, Console)
  const interiorCenterZ = (cabinRoofZ1 + cabinRoofZ2) * 0.5;
  const dashGeo = new THREE.BoxGeometry(dims.width * 0.72, 0.2, 0.36);
  const dash = new THREE.Mesh(dashGeo, mats.interior);
  dash.position.set(0, dims.beltY - 0.04, cabinBaseZ1 - 0.22);
  root.add(dash);

  // Steering wheel (driver left side +X)
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.02, 10, 20), mats.trimBlack);
  steeringWheel.position.set(0.32, dims.beltY + 0.05, cabinBaseZ1 - 0.42);
  steeringWheel.rotation.x = -0.35;
  root.add(steeringWheel);

  // Front bucket seats + headrests
  for (const sx of [-0.32, 0.32]) {
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.12), mats.interior);
    backrest.position.set(sx, dims.beltY + 0.04, interiorCenterZ - 0.1);
    backrest.rotation.x = -0.18;
    root.add(backrest);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.09), mats.interior);
    headrest.position.set(sx, dims.beltY + 0.32, interiorCenterZ - 0.16);
    root.add(headrest);
  }

  // Rear bench headrest (visible through rear glass)
  if (style !== 'van') {
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.68, 0.36, 0.14), mats.interior);
    rearBench.position.set(0, dims.beltY + 0.02, cabinRoofZ2 + 0.14);
    rearBench.rotation.x = -0.15;
    root.add(rearBench);
  }

  // Pickup cargo bed walls + black bed liner
  if (style === 'pickup') {
    const bedZ = (cabinBaseZ2 + dims.rearBottomZ) * 0.5;
    const bedLen = Math.max(0.8, cabinBaseZ2 - dims.rearBottomZ - 0.12);
    const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.78, 0.06, bedLen), mats.trimBlack);
    bedLiner.position.set(0, dims.beltY - 0.18, bedZ);
    root.add(bedLiner);

    // Sports roll bar in pickup bed
    const barGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.44, 10);
    for (const sx of [-0.66, 0.66]) {
      const post = new THREE.Mesh(barGeo, mats.chrome);
      post.position.set(sx, dims.beltY + 0.22, cabinBaseZ2 - 0.18);
      root.add(post);
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.36, 12), mats.chrome);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, dims.beltY + 0.42, cabinBaseZ2 - 0.18);
    root.add(topBar);
  }

  // 4. Detailed Front Fascia (Grille + Chrome Slats + Lower Intake + Fog Lamps + Headlights + Plate)
  const frontZ = dims.hoodFrontZ;
  const grilleY = dims.floorY + (dims.beltY - dims.floorY) * 0.55;
  const grilleW = dims.width * 0.52;
  const grilleH = style === 'suv' || style === 'pickup' ? 0.26 : 0.19;

  // Main upper grille backing + chrome surround + horizontal slats
  const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(grilleW, grilleH, 0.05), mats.grille);
  grilleBack.position.set(0, grilleY, frontZ - 0.015);
  root.add(grilleBack);

  const grilleBezel = new THREE.Mesh(new THREE.BoxGeometry(grilleW + 0.05, grilleH + 0.035, 0.03), mats.chrome);
  grilleBezel.position.set(0, grilleY, frontZ - 0.028);
  root.add(grilleBezel);

  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(grilleW * 0.96, 0.014, 0.04), mats.chrome);
    slat.position.set(0, grilleY + i * (grilleH * 0.25), frontZ + 0.008);
    root.add(slat);
  }

  // Center badge emblem
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 16), mats.chrome);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, grilleY + 0.01, frontZ + 0.018);
  root.add(emblem);

  // Lower bumper honeycomb intake
  const intakeY = dims.floorY + 0.17;
  const intake = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.54, 0.15, 0.05), mats.grille);
  intake.position.set(0, intakeY, frontZ - 0.01);
  root.add(intake);

  // Front License Plate
  const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.125, 0.02), mats.plateMat);
  fPlate.position.set(0, intakeY + 0.02, frontZ + 0.02);
  root.add(fPlate);

  // Multi-element Headlights (angled reflector bowl, LED projector, clear outer lens)
  const headX = halfW * 0.68;
  const headY = grilleY + 0.08;
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * headX, headY, frontZ - 0.06);
    hlGroup.rotation.y = side * 0.24;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.12), mats.reflector);
    hlGroup.add(housing);

    const projector = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 16), mats.ledBeam);
    projector.rotation.x = Math.PI / 2;
    projector.position.set(-side * 0.03, 0.01, 0.04);
    hlGroup.add(projector);

    const drlBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.02), mats.ledBeam);
    drlBar.position.set(0, -0.055, 0.055);
    hlGroup.add(drlBar);

    const outerLens = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.17, 0.025), mats.headlightLens);
    outerLens.position.set(0, 0, 0.065);
    hlGroup.add(outerLens);

    root.add(hlGroup);

    // Lower bumper fog lamps
    const fogBez = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.04), mats.trimBlack);
    fogBez.position.set(side * (halfW * 0.72), intakeY, frontZ - 0.015);
    fogBez.rotation.y = side * 0.18;
    root.add(fogBez);

    const fogBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12), mats.ledBeam);
    fogBulb.rotation.x = Math.PI / 2;
    fogBulb.position.set(side * (halfW * 0.72), intakeY, frontZ + 0.004);
    root.add(fogBulb);
  }

  // 5. Rear Fascia (Taillights, Reflectors, Diffuser, Exhausts, Rear Plate)
  const rearZ = dims.rearBottomZ;
  const tailY = dims.beltY - 0.08;
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.07), mats.taillight);
    tail.position.set(side * (halfW * 0.7), tailY, rearZ + 0.02);
    tail.rotation.y = -side * 0.18;
    root.add(tail);

    const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.02), mats.ledBeam);
    revStrip.position.set(side * (halfW * 0.64), tailY - 0.04, rearZ - 0.012);
    root.add(revStrip);

    // Chrome exhaust tips
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 14), mats.chrome);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * (halfW * 0.56), dims.floorY + 0.03, rearZ + 0.02);
    root.add(pipe);
  }

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.68, 0.11, 0.06), mats.trimBlack);
  diffuser.position.set(0, dims.floorY + 0.05, rearZ + 0.015);
  root.add(diffuser);

  const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.125, 0.02), mats.plateMat);
  rPlate.position.set(0, dims.floorY + 0.36, rearZ - 0.012);
  rPlate.rotation.y = Math.PI;
  root.add(rPlate);

  // 6. Side Mirrors, Door Handles & Wipers
  for (const side of [-1, 1]) {
    // Mirror stalk + sculpted housing
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.04), mats.trimBlack);
    stalk.position.set(side * (halfW + 0.02), dims.beltY + 0.04, cabinBaseZ1 - 0.16);
    root.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.1), mats.paint);
    mirrorHousing.position.set(side * (halfW + 0.085), dims.beltY + 0.065, cabinBaseZ1 - 0.18);
    mirrorHousing.rotation.y = side * 0.16;
    mirrorHousing.castShadow = castShadow;
    root.add(mirrorHousing);

    // Front & rear door handles
    const frontHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.15), style === 'sedan' ? mats.chrome : mats.paint);
    frontHandle.position.set(side * (halfW + 0.005), dims.beltY - 0.09, 0.15);
    root.add(frontHandle);

    if (style !== 'hatchback') {
      const rearHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.15), style === 'sedan' ? mats.chrome : mats.paint);
      rearHandle.position.set(side * (halfW + 0.005), dims.beltY - 0.09, -0.58);
      root.add(rearHandle);
    }
  }

  // Windshield wipers
  for (const wx of [-0.26, 0.22]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.015, 0.02), mats.trimBlack);
    wiper.position.set(wx, dims.beltY + 0.03, cabinBaseZ1 - 0.02);
    wiper.rotation.z = 0.06;
    root.add(wiper);
  }

  // 7. 4 Precision Wheels (Y = wheelR so bottom tire contact rests cleanly on y = 0)
  const wheelPositions: [number, number, boolean][] = [
    [-dims.trackX, dims.frontAxleZ, true],
    [dims.trackX, dims.frontAxleZ, false],
    [-dims.trackX, dims.rearAxleZ, true],
    [dims.trackX, dims.rearAxleZ, false],
  ];
  for (const [wx, wz, isLeft] of wheelPositions) {
    const wheel = createCarWheel(dims.wheelR, dims.wheelW, mats, castShadow, isLeft);
    wheel.position.set(wx, dims.wheelR, wz);
    // Slight realistic turn on front wheels for studio hero stance
    if (wz === dims.frontAxleZ) {
      wheel.rotation.y = 0.12;
    }
    root.add(wheel);
  }

  return { group: root, variantLabel: variantLabels[style] };
}

function buildTruck(root: THREE.Group, mats: VehicleMaterialSet, castShadow: boolean) {
  const wheelR = 0.45;
  const wheelW = 0.3;

  // Heavy ladder steel frame rails
  for (const side of [-0.46, 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 5.2), mats.darkSteel);
    rail.position.set(side, 0.56, -0.08);
    rail.castShadow = castShadow;
    root.add(rail);
  }

  // Front cab-over chassis
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.38, 1.62), mats.paint);
  cabBody.position.set(0, 1.38, 1.66);
  cabBody.castShadow = castShadow;
  cabBody.receiveShadow = castShadow;
  root.add(cabBody);

  // Cab roof fairing
  const fairingPoints: [number, number][] = [
    [0.85, 2.07],
    [2.32, 2.07],
    [2.12, 2.48],
    [0.85, 2.52],
  ];
  const fairing = new THREE.Mesh(createSideBodyGeometry(fairingPoints, 1.9, 0.04, 0.03), mats.paint);
  fairing.castShadow = castShadow;
  root.add(fairing);

  // Wide panoramic windshield + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.72, 0.08), mats.glass);
  windshield.position.set(0, 1.66, 2.46);
  windshield.rotation.x = -0.08;
  root.add(windshield);

  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.88), mats.glass);
    sideWin.position.set(side * 1.01, 1.66, 1.72);
    root.add(sideWin);

    // Tall vertical truck mirrors
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.04), mats.darkSteel);
    arm.position.set(side * 1.12, 1.78, 2.28);
    root.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.14), mats.trimBlack);
    mirror.position.set(side * 1.22, 1.66, 2.28);
    root.add(mirror);
  }

  // Cab interior seats & steering wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.25, 0.35), mats.interior);
  dash.position.set(0, 1.32, 2.26);
  root.add(dash);

  // Heavy grille & headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 0.06), mats.grille);
  grille.position.set(0, 1.08, 2.46);
  root.add(grille);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.03), mats.plateMat);
  plate.position.set(0, 0.66, 2.52);
  root.add(plate);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.26, 0.22), mats.trimBlack);
  bumper.position.set(0, 0.64, 2.42);
  root.add(bumper);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), mats.ledBeam);
    hl.position.set(side * 0.78, 0.82, 2.49);
    root.add(hl);
  }

  // Cargo box body
  const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.88, 3.44), mats.accentPaint);
  cargoBox.position.set(0, 1.68, -0.94);
  cargoBox.castShadow = castShadow;
  cargoBox.receiveShadow = castShadow;
  root.add(cargoBox);

  // Aluminum trim rails along cargo box
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 3.46), mats.alloy);
    strip.position.set(side * 1.06, 0.82, -0.94);
    root.add(strip);
  }

  // Fuel tank & under-ride bar
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.84, 16), mats.alloy);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(-0.78, 0.56, 0.25);
  root.add(fuelTank);

  // Rear taillights
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), mats.taillight);
    tail.position.set(side * 0.78, 0.66, -2.66);
    root.add(tail);
  }

  // 6 Wheels (Front steer + dual rear axle)
  const axles: [number, number, boolean][] = [
    [-0.95, 1.64, true],
    [0.95, 1.64, false],
    [-0.95, -1.32, true],
    [0.95, -1.32, false],
    [-0.95, -2.28, true],
    [0.95, -2.28, false],
  ];
  for (const [wx, wz, isLeft] of axles) {
    const w = createCarWheel(wheelR, wheelW, mats, castShadow, isLeft);
    w.position.set(wx, wheelR, wz);
    root.add(w);
  }
}
