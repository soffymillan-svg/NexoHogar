import * as THREE from 'three';
import type { VehicleMaterialSet } from './materials';

/**
 * Builds a Lathe-profiled automotive tire + multi-spoke alloy rim + brake rotor + caliper.
 * Outer radius = R, total width = W, axle aligned along X axis.
 */
export function createCarWheel(
  radius: number,
  width: number,
  mats: VehicleMaterialSet,
  castShadow: boolean,
  isLeftSide = true
): THREE.Group {
  const wheel = new THREE.Group();

  // Lathe profile rotates around Y axis -> rotateZ(Math.PI/2) aligns with X axle
  const rimR = radius * 0.64;
  const hw = width * 0.5;
  const bevel = width * 0.14;
  const pts = [
    new THREE.Vector2(rimR * 0.96, -hw * 0.84),
    new THREE.Vector2(radius * 0.94, -hw),
    new THREE.Vector2(radius, -hw + bevel),
    new THREE.Vector2(radius, hw - bevel),
    new THREE.Vector2(radius * 0.94, hw),
    new THREE.Vector2(rimR * 0.96, hw * 0.84),
    new THREE.Vector2(rimR * 0.96, -hw * 0.84),
  ];

  const tireGeo = new THREE.LatheGeometry(pts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.tireStreet);
  tire.castShadow = castShadow;
  tire.receiveShadow = castShadow;
  wheel.add(tire);

  // Outer machined alloy barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.78, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, mats.alloy);
  wheel.add(barrel);

  // Lip ring facing outward
  const sideSign = isLeftSide ? -1 : 1;
  const lipGeo = new THREE.TorusGeometry(rimR * 0.96, width * 0.045, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, mats.chrome);
  lip.position.x = sideSign * (hw * 0.76);
  wheel.add(lip);

  // Center hub + 5 lug nuts
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.3, width * 0.36, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.alloy);
  hub.position.x = sideSign * (hw * 0.52);
  wheel.add(hub);

  const capGeo = new THREE.CylinderGeometry(rimR * 0.13, rimR * 0.13, width * 0.4, 16);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, mats.trimBlack);
  cap.position.x = sideSign * (hw * 0.56);
  wheel.add(cap);

  // 5 sculpted star spokes
  const spokeCount = 5;
  const spokeLen = rimR * 0.68;
  const spokeGeo = new THREE.BoxGeometry(width * 0.14, spokeLen, rimR * 0.16);
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, mats.alloy);
    const dist = rimR * 0.56;
    spoke.position.set(
      sideSign * (hw * 0.58),
      Math.cos(angle) * dist,
      Math.sin(angle) * dist
    );
    spoke.rotation.x = -angle;
    wheel.add(spoke);
  }

  // Lug nuts
  const lugGeo = new THREE.CylinderGeometry(rimR * 0.032, rimR * 0.032, width * 0.14, 8);
  lugGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.31;
    const lug = new THREE.Mesh(lugGeo, mats.chrome);
    lug.position.set(
      sideSign * (hw * 0.7),
      Math.cos(angle) * rimR * 0.19,
      Math.sin(angle) * rimR * 0.19
    );
    wheel.add(lug);
  }

  // Internal brake disc rotor & caliper
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.76, rimR * 0.76, width * 0.08, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, mats.engineMetal);
  rotor.position.x = sideSign * (hw * 0.12);
  wheel.add(rotor);

  const caliperGeo = new THREE.BoxGeometry(width * 0.18, rimR * 0.34, rimR * 0.22);
  const caliper = new THREE.Mesh(caliperGeo, mats.caliper);
  caliper.position.set(sideSign * (hw * 0.15), rimR * 0.42, rimR * 0.42);
  wheel.add(caliper);

  return wheel;
}

/**
 * Builds a detailed spoked or alloy motorcycle / bicycle wheel.
 */
export function createMotoWheel(
  radius: number,
  width: number,
  mats: VehicleMaterialSet,
  castShadow: boolean,
  options: {
    knobby?: boolean;
    spoked?: boolean;
    frontDisc?: boolean;
    rearDisc?: boolean;
    rearSprocket?: boolean;
  } = {}
): THREE.Group {
  const { knobby = true, spoked = true, frontDisc = false, rearDisc = false, rearSprocket = false } = options;
  const wheel = new THREE.Group();

  const rimInnerR = radius * 0.68;
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(rimInnerR * 0.96, -hw * 0.78),
    new THREE.Vector2(radius * 0.88, -hw),
    new THREE.Vector2(radius, -hw * 0.45),
    new THREE.Vector2(radius, hw * 0.45),
    new THREE.Vector2(radius * 0.88, hw),
    new THREE.Vector2(rimInnerR * 0.96, hw * 0.78),
    new THREE.Vector2(rimInnerR * 0.96, -hw * 0.78),
  ];

  const tireGeo = new THREE.LatheGeometry(pts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, knobby ? mats.tireKnobby : mats.tireStreet);
  tire.castShadow = castShadow;
  tire.receiveShadow = castShadow;
  wheel.add(tire);

  // Anodized dark alloy rim hoop
  const rimHoopGeo = new THREE.TorusGeometry(rimInnerR * 0.98, width * 0.14, 12, 32);
  rimHoopGeo.rotateY(Math.PI / 2);
  const rimHoop = new THREE.Mesh(rimHoopGeo, spoked ? mats.darkSteel : mats.alloy);
  wheel.add(rimHoop);

  // Silver machined edge ring
  const lipGeo = new THREE.TorusGeometry(rimInnerR * 0.95, width * 0.04, 8, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, mats.chrome);
  wheel.add(lip);

  // Central machined aluminum hub
  const hubGeo = new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width * 1.15, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.engineMetal);
  wheel.add(hub);

  if (spoked) {
    // 18 crossed wire spokes (9 pairs left/right flange)
    const count = 18;
    const spokeLen = rimInnerR * 0.9;
    const spokeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, spokeLen, 5);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const side = i % 2 === 0 ? 1 : -1;
      const spoke = new THREE.Mesh(spokeGeo, mats.chrome);
      const midR = rimInnerR * 0.52;
      spoke.position.set(side * width * 0.2, Math.cos(a) * midR, Math.sin(a) * midR);
      spoke.rotation.x = -a + side * 0.22;
      spoke.rotation.z = side * 0.09;
      wheel.add(spoke);
    }
  } else {
    // Sport cast 5-Y-spoke wheel
    const spokeGeo = new THREE.BoxGeometry(width * 0.18, rimInnerR * 0.84, radius * 0.065);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, mats.alloy);
      sp.position.set(0, Math.cos(a) * rimInnerR * 0.5, Math.sin(a) * rimInnerR * 0.5);
      sp.rotation.x = -a;
      wheel.add(sp);
    }
  }

  // Perforated brake disc on right or left side
  if (frontDisc || rearDisc) {
    const discR = frontDisc ? radius * 0.44 : radius * 0.34;
    const discX = width * 0.58;
    const discGeo = new THREE.CylinderGeometry(discR, discR, 0.014, 24);
    discGeo.rotateZ(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, mats.chrome);
    disc.position.x = discX;
    wheel.add(disc);

    const carrierGeo = new THREE.CylinderGeometry(discR * 0.56, discR * 0.56, 0.018, 16);
    carrierGeo.rotateZ(Math.PI / 2);
    const carrier = new THREE.Mesh(carrierGeo, mats.darkSteel);
    carrier.position.x = discX;
    wheel.add(carrier);
  }

  // Rear chain sprocket on left side (-X)
  if (rearSprocket) {
    const spR = radius * 0.36;
    const spGeo = new THREE.CylinderGeometry(spR, spR, 0.016, 22);
    spGeo.rotateZ(Math.PI / 2);
    const sprocket = new THREE.Mesh(spGeo, mats.darkSteel);
    sprocket.position.x = -width * 0.6;
    wheel.add(sprocket);
  }

  return wheel;
}
