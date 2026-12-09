import * as THREE from 'three';
import type { Vehicle } from '../../types';
import type { VehicleMaterialSet } from './materials';
import { createMotoWheel } from './wheelBuilder';
import type { BuiltVehicleResult } from './carBuilder';

type MotoSubstyle = 'enduro' | 'naked' | 'sport' | 'cruiser' | 'scooter' | 'bicycle';

function detectTwoWheelerStyle(
  vehicleType: Vehicle['vehicleType'],
  make = '',
  model = ''
): MotoSubstyle {
  if (vehicleType === 'bicycle') return 'bicycle';
  if (vehicleType === 'scooter') return 'scooter';
  const text = `${make} ${model}`.toLowerCase();

  if (
    ['ninja', 'cbr', 'gsx', 'r1', 'r3', 'r6', 'r15', 'rs', 'rr', 'rc', 'panigale', 'daytona', 's1000', 'yzf'].some(
      (k) => text.includes(k)
    )
  ) {
    return 'sport';
  }
  if (
    ['harley', 'patagonian', 'rebel', 'vulcan', 'intruder', 'meteor', 'iron', 'shadow', 'cruiser', 'gn125', 'gn 125'].some(
      (k) => text.includes(k)
    )
  ) {
    return 'cruiser';
  }
  if (
    ['skua', 'xr', 'tornado', 'xtz', 'crf', 'klx', 'triax', 'tenere', 'himalayan', 'dr', 'xre', 'bros', 'enduro', 'cross', 'motard', 'l300', 'kove', 'voge', 'africa', 'gs'].some(
      (k) => text.includes(k)
    )
  ) {
    return 'enduro';
  }
  if (
    ['duke', 'fz', 'twister', 'titan', 'ybr', 'rouser', 'ns', 'mt', 'cb', 'tnt', 'benelli', 'dominar', 'wave', '110', 'glh', 'cg'].some(
      (k) => text.includes(k)
    )
  ) {
    return 'naked';
  }
  return 'enduro';
}

function makeTube(points: THREE.Vector3[], radius: number, radialSegs = 10, tubularSegs = 28): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

function makeHelixSpring(
  length: number,
  coilRadius: number,
  wireRadius: number,
  turns: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = turns * 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(angle) * coilRadius,
        (t - 0.5) * length,
        Math.sin(angle) * coilRadius
      )
    );
  }
  return makeTube(pts, wireRadius, 8, steps * 2);
}

function makeSideExtrude(
  points: [number, number][],
  width: number,
  bevel = 0.025
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const depth = Math.max(0.03, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(depth * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildTwoWheelerGroup(
  vehicleType: Vehicle['vehicleType'],
  mats: VehicleMaterialSet,
  castShadow: boolean,
  meta?: { make?: string; model?: string; year?: number; plate?: string }
): BuiltVehicleResult {
  const style = detectTwoWheelerStyle(vehicleType, meta?.make, meta?.model);
  const root = new THREE.Group();

  const labels: Record<MotoSubstyle, string> = {
    enduro: 'Moto Doble Propósito / Enduro',
    naked: 'Moto Urbana / Naked',
    sport: 'Moto Deportiva / Pista',
    cruiser: 'Moto Custom / Cruiser',
    scooter: 'Scooter / Moto Urbana',
    bicycle: 'Bicicleta / MTB',
  };

  if (style === 'scooter') {
    buildScooter(root, mats, castShadow);
    return { group: root, variantLabel: labels.scooter };
  }
  if (style === 'bicycle') {
    buildBicycle(root, mats, castShadow);
    return { group: root, variantLabel: labels.bicycle };
  }

  const isEnduro = style === 'enduro';
  const isSport = style === 'sport';
  const isCruiser = style === 'cruiser';

  const frontWheelR = isEnduro ? 0.36 : isCruiser ? 0.33 : 0.315;
  const rearWheelR = isEnduro ? 0.34 : 0.315;
  const frontWheelW = isEnduro ? 0.095 : 0.125;
  const rearWheelW = isEnduro ? 0.13 : isCruiser ? 0.175 : 0.165;

  const frontZ = isCruiser ? 0.86 : isEnduro ? 0.78 : 0.72;
  const rearZ = isCruiser ? -0.78 : isEnduro ? -0.74 : -0.7;

  // 1. Wheels (spoked knobby for enduro, sport alloy street for sport/naked)
  const frontWheel = createMotoWheel(frontWheelR, frontWheelW, mats, castShadow, {
    knobby: isEnduro,
    spoked: isEnduro || isCruiser,
    frontDisc: true,
  });
  frontWheel.position.set(0, frontWheelR, frontZ);
  root.add(frontWheel);

  const rearWheel = createMotoWheel(rearWheelR, rearWheelW, mats, castShadow, {
    knobby: isEnduro,
    spoked: isEnduro || isCruiser,
    rearDisc: true,
    rearSprocket: true,
  });
  rearWheel.position.set(0, rearWheelR, rearZ);
  root.add(rearWheel);

  // 2. Tubular Steel Cradle Chassis & Subframe
  const steeringHeadPos = new THREE.Vector3(0, isEnduro ? 0.96 : isCruiser ? 0.84 : 0.86, isEnduro ? 0.44 : 0.43);
  const frameMidPos = new THREE.Vector3(0, isEnduro ? 0.82 : 0.72, -0.06);
  const swingPivotPos = new THREE.Vector3(0, isEnduro ? 0.39 : 0.35, -0.22);

  // Main spine + twin cradle tubes
  const spineGeo = makeTube([steeringHeadPos, frameMidPos, new THREE.Vector3(0, 0.78, -0.46)], 0.024);
  const spine = new THREE.Mesh(spineGeo, mats.darkSteel);
  spine.castShadow = castShadow;
  root.add(spine);

  for (const side of [-1, 1]) {
    const cradle = new THREE.Mesh(
      makeTube([
        new THREE.Vector3(side * 0.03, steeringHeadPos.y - 0.08, steeringHeadPos.z - 0.02),
        new THREE.Vector3(side * 0.08, 0.58, 0.32),
        new THREE.Vector3(side * 0.09, 0.32, 0.14),
        new THREE.Vector3(side * 0.09, 0.31, -0.18),
        new THREE.Vector3(side * 0.08, swingPivotPos.y + 0.14, swingPivotPos.z),
      ], 0.017),
      mats.darkSteel
    );
    root.add(cradle);

    // Rear subframe rails + passenger peg stays
    const subframe = new THREE.Mesh(
      makeTube([
        new THREE.Vector3(side * 0.075, 0.79, -0.14),
        new THREE.Vector3(side * 0.09, 0.84, -0.78),
      ], 0.014),
      mats.darkSteel
    );
    root.add(subframe);
  }

  // Head tube cylinder
  const rakeAngle = isCruiser ? 0.56 : isEnduro ? 0.42 : 0.38;
  const headTube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 12), mats.darkSteel);
  headTube.position.copy(steeringHeadPos);
  headTube.rotation.x = -rakeAngle;
  root.add(headTube);

  // 3. Detailed Air/Liquid-Cooled Engine Block + Cylinder Cooling Fins + Crankcases
  const engineGroup = new THREE.Group();
  engineGroup.position.set(0, 0.46, 0.05);

  // Lower gearbox crankcase
  const crankcase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.32), mats.engineMetal);
  crankcase.position.set(0, -0.06, -0.04);
  crankcase.castShadow = castShadow;
  engineGroup.add(crankcase);

  // Left & Right rounded engine side covers (stator + clutch)
  for (const side of [-1, 1]) {
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 18), mats.engineMetal);
    cover.rotation.z = Math.PI / 2;
    cover.position.set(side * 0.135, -0.06, side > 0 ? 0.01 : -0.06);
    engineGroup.add(cover);

    const boltRing = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 12), mats.chrome);
    boltRing.rotation.z = Math.PI / 2;
    boltRing.position.set(side * 0.14, -0.06, side > 0 ? 0.01 : -0.06);
    engineGroup.add(boltRing);
  }

  // Tilted ribbed cylinder barrel (8 cooling fins!)
  const cylBlock = new THREE.Group();
  cylBlock.position.set(0, 0.12, 0.03);
  cylBlock.rotation.x = 0.22;

  const barrelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.078, 0.19, 14), mats.darkSteel);
  cylBlock.add(barrelCore);

  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.009, 0.19), mats.darkSteel);
    fin.position.y = i * 0.023;
    cylBlock.add(fin);
  }

  const cylHead = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.075, 0.19), mats.engineMetal);
  cylHead.position.y = 0.12;
  cylBlock.add(cylHead);

  engineGroup.add(cylBlock);

  // Carburetor / throttle body behind cylinder
  const carb = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 12), mats.engineMetal);
  carb.rotation.x = Math.PI / 2;
  carb.position.set(0, 0.12, -0.1);
  engineGroup.add(carb);

  // Footpegs & brake/shift levers
  for (const side of [-1, 1]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), mats.trimBlack);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(side * 0.18, -0.12, -0.08);
    engineGroup.add(peg);
  }
  root.add(engineGroup);

  // 4. Exhaust Header + Heat-Wrapped Pipe + Upswept Muffler
  const exhaustPts = isCruiser
    ? [
        new THREE.Vector3(0.07, 0.61, 0.14),
        new THREE.Vector3(0.14, 0.45, 0.24),
        new THREE.Vector3(0.15, 0.28, 0.04),
        new THREE.Vector3(0.16, 0.28, -0.68),
      ]
    : [
        new THREE.Vector3(0.06, 0.62, 0.15),
        new THREE.Vector3(0.14, 0.48, 0.24),
        new THREE.Vector3(0.15, 0.36, 0.06),
        new THREE.Vector3(0.14, 0.56, -0.28),
        new THREE.Vector3(0.15, isEnduro ? 0.77 : 0.52, -0.66),
      ];
  const headerMesh = new THREE.Mesh(makeTube(exhaustPts, 0.022, 10, 32), isCruiser ? mats.chrome : mats.exhaustMetal);
  headerMesh.castShadow = castShadow;
  root.add(headerMesh);

  // Upswept silencer canister
  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.044, 0.38, 16),
    isEnduro ? mats.trimBlack : mats.chrome
  );
  muffler.position.set(0.16, isEnduro ? 0.78 : isCruiser ? 0.29 : 0.55, -0.68);
  muffler.rotation.x = isEnduro ? Math.PI * 0.4 : isCruiser ? Math.PI * 0.5 : Math.PI * 0.42;
  muffler.castShadow = castShadow;
  root.add(muffler);

  // Silver heat shield on enduro muffler
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.22, 12, 1, false, -0.8, 1.8), mats.alloy);
  shield.position.copy(muffler.position);
  shield.rotation.copy(muffler.rotation);
  root.add(shield);

  // 5. Rear Swingarm + Monoshock Helical Spring + Drive Chain
  const swingLen = Math.hypot(swingPivotPos.z - rearZ, swingPivotPos.y - rearWheelR);
  const swingAngle = Math.atan2(swingPivotPos.y - rearWheelR, swingPivotPos.z - rearZ);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, swingLen), mats.alloy);
    arm.position.set(side * (rearWheelW * 0.78), (swingPivotPos.y + rearWheelR) * 0.5, (swingPivotPos.z + rearZ) * 0.5);
    arm.rotation.x = -swingAngle;
    arm.castShadow = castShadow;
    root.add(arm);
  }

  // Monoshock damper + coiled helical spring
  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.56, -0.32);
  shockGroup.rotation.x = 0.52;
  const damperRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 10), mats.chrome);
  shockGroup.add(damperRod);
  const springCoil = new THREE.Mesh(makeHelixSpring(0.19, 0.036, 0.0085, 7), mats.accentPaint);
  shockGroup.add(springCoil);
  root.add(shockGroup);

  // Upper/Lower Drive Chain runs on left side (-X)
  const chainX = -rearWheelW * 0.62;
  for (const cy of [0.39, 0.26]) {
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.52), mats.darkSteel);
    chain.position.set(chainX, cy, -0.46);
    chain.rotation.x = cy > 0.3 ? -0.08 : 0.09;
    root.add(chain);
  }

  // 6. Sculpted Fuel Tank, Shrouds, Saddle, Tail Rack & Rear Fender
  const tankPts: [number, number][] = isCruiser
    ? [
        [-0.08, 0.78],
        [0.02, 0.92],
        [0.24, 0.94],
        [0.36, 0.84],
        [0.32, 0.74],
        [-0.06, 0.72],
      ]
    : [
        [-0.08, 0.81],
        [0.06, 0.95],
        [0.28, 0.98],
        [0.42, 0.9],
        [0.38, 0.75],
        [0.04, 0.74],
      ];
  const tank = new THREE.Mesh(makeSideExtrude(tankPts, 0.29, 0.045), isEnduro ? mats.trimBlack : mats.paint);
  tank.castShadow = castShadow;
  root.add(tank);

  // Radiator / tank shrouds & side number panels (signature dual-sport look!)
  for (const side of [-1, 1]) {
    const shroud = new THREE.Mesh(
      makeSideExtrude(
        [
          [0.08, 0.76],
          [0.34, 0.91],
          [0.47, 0.81],
          [0.39, 0.63],
          [0.14, 0.65],
        ],
        0.04,
        0.012
      ),
      mats.paint
    );
    shroud.position.x = side * 0.145;
    shroud.rotation.y = side * -0.09;
    shroud.castShadow = castShadow;
    root.add(shroud);

    // Side cowl / airbox cover below seat
    const sideCowl = new THREE.Mesh(
      makeSideExtrude(
        [
          [-0.58, 0.78],
          [-0.14, 0.78],
          [-0.08, 0.64],
          [-0.46, 0.66],
        ],
        0.035,
        0.01
      ),
      isEnduro ? mats.paint : mats.trimBlack
    );
    sideCowl.position.x = side * 0.115;
    root.add(sideCowl);
  }

  // Sport fairing lower belly & windscreen if style === 'sport'
  if (isSport) {
    const fFairing = new THREE.Mesh(
      makeSideExtrude(
        [
          [0.14, 0.42],
          [0.48, 0.48],
          [0.64, 0.86],
          [0.4, 0.96],
          [0.16, 0.72],
        ],
        0.34,
        0.03
      ),
      mats.paint
    );
    fFairing.castShadow = castShadow;
    root.add(fFairing);

    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.025), mats.glass);
    screen.position.set(0, 1.04, 0.56);
    screen.rotation.x = -0.68;
    root.add(screen);
  }

  // Sculpted Dual-Sport / Street Saddle
  const seatPts: [number, number][] = isCruiser
    ? [
        [-0.56, 0.73],
        [-0.36, 0.68],
        [-0.06, 0.74],
        [-0.08, 0.64],
        [-0.56, 0.64],
      ]
    : [
        [-0.68, 0.86],
        [-0.38, 0.81],
        [-0.06, 0.82],
        [-0.04, 0.73],
        [-0.68, 0.76],
      ];
  const seat = new THREE.Mesh(makeSideExtrude(seatPts, 0.22, 0.03), mats.saddle);
  seat.castShadow = castShadow;
  root.add(seat);

  // Rear luggage rack (signature enduro detail) + Rear fender + Taillight + Plate
  if (isEnduro) {
    for (const side of [-1, 1]) {
      const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 8), mats.trimBlack);
      rackBar.rotation.x = Math.PI / 2;
      rackBar.position.set(side * 0.1, 0.87, -0.77);
      root.add(rackBar);
    }
    const rackCross = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.16), mats.trimBlack);
    rackCross.position.set(0, 0.87, -0.84);
    root.add(rackCross);
  }

  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.34), mats.paint);
  rearFender.position.set(0, 0.81, -0.85);
  rearFender.rotation.x = 0.25;
  root.add(rearFender);

  const tailDrop = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.03), mats.trimBlack);
  tailDrop.position.set(0, 0.69, -0.96);
  tailDrop.rotation.x = 0.42;
  root.add(tailDrop);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.03), mats.taillight);
  tailLight.position.set(0, 0.78, -0.98);
  root.add(tailLight);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.095, 0.015), mats.plateMat);
  plate.position.set(0, 0.64, -0.99);
  plate.rotation.y = Math.PI;
  plate.rotation.x = -0.4;
  root.add(plate);

  // 7. Front Fork Assembly (Steered Group: Forks, Rubber Gaiters, Triple Clamps, High Fender, Handlebars, Headlight Cowl)
  const frontAssembly = new THREE.Group();
  frontAssembly.position.set(0, frontWheelR, frontZ);

  const forkLen = Math.hypot(steeringHeadPos.z - frontZ, steeringHeadPos.y - frontWheelR) + 0.12;
  const forkGroup = new THREE.Group();
  forkGroup.position.set(0, 0.32, -0.15);
  forkGroup.rotation.x = -rakeAngle;

  for (const side of [-1, 1]) {
    // Upper chrome / gold stanchion tube
    const stanchion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, forkLen * 0.64, 14),
      isSport ? mats.accentPaint : mats.chrome
    );
    stanchion.position.set(side * 0.11, 0.14, 0);
    stanchion.castShadow = castShadow;
    forkGroup.add(stanchion);

    // Lower alloy fork slider leg
    const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, forkLen * 0.46, 14), mats.alloy);
    slider.position.set(side * 0.11, -0.18, 0);
    slider.castShadow = castShadow;
    forkGroup.add(slider);

    // Accordion rubber fork gaiters (iconic enduro look!)
    if (isEnduro) {
      for (let g = 0; g < 6; g++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 8, 16), mats.trimBlack);
        rib.rotation.x = Math.PI / 2;
        rib.position.set(side * 0.11, 0.02 + g * 0.026, 0);
        forkGroup.add(rib);
      }
    }
  }

  // Upper & lower triple clamps
  for (const cy of [0.24, 0.41]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.07), mats.darkSteel);
    clamp.position.set(0, cy, 0);
    forkGroup.add(clamp);
  }

  // High Enduro Beak Fender vs Low Hugger Fender
  if (isEnduro) {
    const beak = new THREE.Mesh(
      makeSideExtrude(
        [
          [-0.08, 0.24],
          [0.06, 0.26],
          [0.34, 0.16],
          [0.42, 0.09],
          [0.14, 0.18],
        ],
        0.14,
        0.015
      ),
      mats.paint
    );
    beak.position.set(0, 0.06, 0.08);
    beak.castShadow = castShadow;
    forkGroup.add(beak);
  } else {
    const lowFender = new THREE.Mesh(
      new THREE.CylinderGeometry(frontWheelR + 0.03, frontWheelR + 0.03, 0.13, 18, 1, true, -0.8, 1.5),
      mats.paint
    );
    lowFender.rotation.z = Math.PI / 2;
    lowFender.position.set(0, -0.32, 0.01);
    forkGroup.add(lowFender);
  }

  // Handlebars, Grips, Brake/Clutch Levers, Digital Cluster, Mirrors
  const barY = isSport ? 0.36 : 0.49;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.72, 12), mats.trimBlack);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, barY, -0.02);
  forkGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.125, 12), mats.saddle);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.32, barY, -0.02);
    forkGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.022), mats.alloy);
    lever.position.set(side * 0.26, barY - 0.01, 0.035);
    lever.rotation.y = side * -0.18;
    forkGroup.add(lever);

    // Mirror stalks & mirrors
    const mStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 8), mats.trimBlack);
    mStalk.position.set(side * 0.22, barY + 0.07, -0.01);
    mStalk.rotation.z = side * -0.35;
    forkGroup.add(mStalk);

    const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.02), mats.trimBlack);
    mHead.position.set(side * 0.26, barY + 0.14, -0.01);
    mHead.rotation.y = side * -0.22;
    forkGroup.add(mHead);
  }

  // Digital speedometer dash
  const dashPod = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.07), mats.trimBlack);
  dashPod.position.set(0, barY - 0.01, 0.05);
  dashPod.rotation.x = 0.5;
  forkGroup.add(dashPod);

  // Headlight Cowl + Multi-reflector Headlight + Amber Turn Signals
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.11), mats.paint);
  cowl.position.set(0, 0.36, 0.09);
  cowl.rotation.x = 0.2;
  cowl.castShadow = castShadow;
  forkGroup.add(cowl);

  const hlReflector = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.04), mats.reflector);
  hlReflector.position.set(0, 0.34, 0.138);
  hlReflector.rotation.x = 0.2;
  forkGroup.add(hlReflector);

  const hlBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 14), mats.ledBeam);
  hlBulb.rotation.x = Math.PI / 2 + 0.2;
  hlBulb.position.set(0, 0.34, 0.148);
  forkGroup.add(hlBulb);

  const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.02), mats.headlightLens);
  hlLens.position.set(0, 0.34, 0.158);
  hlLens.rotation.x = 0.2;
  forkGroup.add(hlLens);

  // Amber front & rear turn signals
  for (const side of [-1, 1]) {
    const fSig = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.03), mats.amberSignal);
    fSig.position.set(side * 0.15, 0.38, 0.1);
    forkGroup.add(fSig);

    const rSig = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.028), mats.amberSignal);
    rSig.position.set(side * 0.11, 0.77, -0.96);
    root.add(rSig);
  }

  // Slight realistic steering turn on front fork for dynamic studio stance
  frontAssembly.rotation.y = 0.14;
  frontAssembly.add(forkGroup);
  root.add(frontAssembly);

  // 8. Kickstand angled toward floor (y = 0)
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.34, 8), mats.darkSteel);
  stand.position.set(-0.15, 0.16, -0.05);
  stand.rotation.z = 0.42;
  stand.rotation.x = 0.14;
  root.add(stand);

  return { group: root, variantLabel: labels[style] };
}

function buildScooter(root: THREE.Group, mats: VehicleMaterialSet, castShadow: boolean) {
  const wheelR = 0.23;
  const frontZ = 0.64;
  const rearZ = -0.62;

  const frontWheel = createMotoWheel(wheelR, 0.11, mats, castShadow, {
    knobby: false,
    spoked: false,
    frontDisc: true,
  });
  frontWheel.position.set(0, wheelR, frontZ);
  root.add(frontWheel);

  const rearWheel = createMotoWheel(wheelR, 0.125, mats, castShadow, {
    knobby: false,
    spoked: false,
  });
  rearWheel.position.set(0, wheelR, rearZ);
  root.add(rearWheel);

  // Floorboard deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.68), mats.trimBlack);
  deck.position.set(0, 0.24, 0.06);
  deck.castShadow = castShadow;
  root.add(deck);

  // Rear body cowling
  const rearBody = new THREE.Mesh(
    makeSideExtrude(
      [
        [-0.78, 0.42],
        [-0.18, 0.34],
        [-0.12, 0.7],
        [-0.74, 0.72],
      ],
      0.38,
      0.045
    ),
    mats.paint
  );
  rearBody.castShadow = castShadow;
  root.add(rearBody);

  // Front shield apron
  const apron = new THREE.Mesh(
    makeSideExtrude(
      [
        [0.26, 0.32],
        [0.52, 0.38],
        [0.44, 0.94],
        [0.24, 0.92],
      ],
      0.36,
      0.04
    ),
    mats.paint
  );
  apron.castShadow = castShadow;
  root.add(apron);

  // Wide comfort scooter saddle
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.62), mats.saddle);
  seat.position.set(0, 0.74, -0.44);
  seat.castShadow = castShadow;
  root.add(seat);

  // CVT drive cover + muffler
  const cvt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.46), mats.engineMetal);
  cvt.position.set(-0.14, 0.25, -0.42);
  root.add(cvt);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.36, 14), mats.darkSteel);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0.15, 0.26, -0.46);
  root.add(pipe);

  // Fork & handlebar fairing + windshield
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 12), mats.alloy);
  fork.position.set(0, 0.46, 0.54);
  fork.rotation.x = -0.3;
  root.add(fork);

  const barHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.16), mats.paint);
  barHead.position.set(0, 1.0, 0.36);
  root.add(barHead);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 10), mats.trimBlack);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.01, 0.34);
  root.add(bar);

  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.025), mats.glass);
  shield.position.set(0, 1.15, 0.44);
  shield.rotation.x = -0.32;
  root.add(shield);

  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.03), mats.ledBeam);
  hl.position.set(0, 0.68, 0.49);
  root.add(hl);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), mats.taillight);
  tail.position.set(0, 0.64, -0.78);
  root.add(tail);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.015), mats.plateMat);
  plate.position.set(0, 0.48, -0.79);
  plate.rotation.y = Math.PI;
  root.add(plate);
}

function buildBicycle(root: THREE.Group, mats: VehicleMaterialSet, castShadow: boolean) {
  const wheelR = 0.34;
  const frontZ = 0.6;
  const rearZ = -0.56;

  for (const [wz, front] of [
    [frontZ, true],
    [rearZ, false],
  ] as [number, boolean][]) {
    const w = createMotoWheel(wheelR, 0.06, mats, castShadow, {
      knobby: true,
      spoked: true,
      frontDisc: front,
      rearDisc: !front,
      rearSprocket: !front,
    });
    w.position.set(0, wheelR, wz);
    root.add(w);
  }

  const bb = new THREE.Vector3(0, 0.31, -0.1);
  const headTop = new THREE.Vector3(0, 0.85, 0.37);
  const headBot = new THREE.Vector3(0, 0.72, 0.42);
  const seatTop = new THREE.Vector3(0, 0.74, -0.2);

  const tubes = [
    [headTop, seatTop],
    [headBot, bb],
    [bb, seatTop],
    [seatTop, new THREE.Vector3(0, wheelR, rearZ)],
    [bb, new THREE.Vector3(0, wheelR, rearZ)],
  ];
  for (const [p1, p2] of tubes) {
    const t = new THREE.Mesh(makeTube([p1, p2], 0.018), mats.paint);
    t.castShadow = castShadow;
    root.add(t);
  }

  // Front fork
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(
      makeTube([new THREE.Vector3(side * 0.045, 0.74, 0.41), new THREE.Vector3(side * 0.05, wheelR, frontZ)], 0.015),
      mats.darkSteel
    );
    root.add(leg);
  }

  // Saddle & seatpost
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 10), mats.alloy);
  post.position.set(0, 0.83, -0.23);
  post.rotation.x = 0.26;
  root.add(post);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.26), mats.saddle);
  saddle.position.set(0, 0.94, -0.25);
  root.add(saddle);

  // Stem & MTB handlebar
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), mats.darkSteel);
  stem.position.set(0, 0.91, 0.36);
  root.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.66, 10), mats.darkSteel);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.96, 0.38);
  root.add(bar);

  // Chainring & crankset
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 20), mats.darkSteel);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.set(0.04, 0.31, -0.1);
  root.add(chainring);
}
