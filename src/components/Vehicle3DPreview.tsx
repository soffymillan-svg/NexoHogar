import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import { VEHICLE_COLOR_SWATCHES, VEHICLE_TYPE_LABELS, type Vehicle } from '../types';

interface Vehicle3DPreviewProps {
  vehicleType: Vehicle['vehicleType'];
  colorHex?: string;
  title?: string;
  subtitle?: string;
  onColorChange?: (hex: string) => void;
  compact?: boolean;
}

type CameraPreset = '3/4' | 'front' | 'side' | 'top';

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) m.dispose();
      }
    }
  });
}

function createWheel(
  radius: number,
  width: number,
  castShadow: boolean,
  isSpoked = false
): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.78,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.25,
    metalness: 0.85,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x3f3f46,
    roughness: 0.4,
    metalness: 0.7,
  });

  if (isSpoked) {
    const tireGeo = new THREE.TorusGeometry(radius * 0.88, radius * 0.12, 14, 28);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = castShadow;
    wheel.add(tire);

    const rimGeo = new THREE.TorusGeometry(radius * 0.78, radius * 0.035, 10, 28);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.12, radius * 0.12, width * 1.4, 14),
      hubMat
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    const spokeGeo = new THREE.CylinderGeometry(0.012, 0.012, radius * 1.5, 6);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (i * Math.PI) / 6;
      wheel.add(sp);
    }
  } else {
    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = castShadow;
    wheel.add(tire);

    const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 20);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);

    const capGeo = new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.04, 14);
    const cap = new THREE.Mesh(capGeo, hubMat);
    cap.rotation.z = Math.PI / 2;
    wheel.add(cap);
  }
  return wheel;
}

function buildVehicleGroup(
  vehicleType: Vehicle['vehicleType'],
  colorHex: string,
  castShadow: boolean
): THREE.Group {
  const group = new THREE.Group();
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#2563eb';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(safeColor),
    roughness: 0.26,
    metalness: 0.42,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const saddleMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.72,
    metalness: 0.05,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    group.add(mesh);
    return mesh;
  };

  if (vehicleType === 'car') {
    // Lower sedan body
    addBox(1.76, 0.52, 4.15, paintMat, 0, 0.58, 0);
    // Hood slope
    addBox(1.7, 0.22, 1.35, paintMat, 0, 0.8, 1.32, 0.08, 0, 0);
    // Cabin roof
    addBox(1.52, 0.48, 2.0, paintMat, 0, 1.07, -0.15);
    // Windshields front & rear + side glass
    addBox(1.44, 0.42, 0.85, glassMat, 0, 1.04, 0.68, -0.55, 0, 0);
    addBox(1.42, 0.4, 0.75, glassMat, 0, 1.04, -1.0, 0.55, 0, 0);
    addBox(1.55, 0.34, 1.55, glassMat, 0, 1.06, -0.15);
    // Front & rear bumpers + grille
    addBox(1.8, 0.22, 0.18, trimMat, 0, 0.42, 2.08);
    addBox(1.8, 0.22, 0.18, trimMat, 0, 0.42, -2.08);
    addBox(0.9, 0.2, 0.06, chromeMat, 0, 0.62, 2.09);
    // Headlights & taillights
    addBox(0.32, 0.14, 0.06, headlightMat, -0.62, 0.64, 2.08);
    addBox(0.32, 0.14, 0.06, headlightMat, 0.62, 0.64, 2.08);
    addBox(0.34, 0.13, 0.06, taillightMat, -0.62, 0.66, -2.08);
    addBox(0.34, 0.13, 0.06, taillightMat, 0.62, 0.66, -2.08);
    // Side mirrors
    addBox(0.18, 0.1, 0.12, paintMat, -0.94, 0.94, 0.58);
    addBox(0.18, 0.1, 0.12, paintMat, 0.94, 0.94, 0.58);
    // 4 wheels
    [
      [-0.86, 0.34, 1.32],
      [0.86, 0.34, 1.32],
      [-0.86, 0.34, -1.32],
      [0.86, 0.34, -1.32],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.34, 0.22, castShadow);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (vehicleType === 'suv') {
    addBox(1.88, 0.62, 4.35, paintMat, 0, 0.72, 0);
    addBox(1.74, 0.62, 2.65, paintMat, 0, 1.32, -0.35);
    addBox(1.66, 0.52, 0.72, glassMat, 0, 1.28, 1.05, -0.45, 0, 0);
    addBox(1.77, 0.44, 2.25, glassMat, 0, 1.32, -0.42);
    // Roof rails
    addBox(0.06, 0.07, 2.3, chromeMat, -0.68, 1.66, -0.4);
    addBox(0.06, 0.07, 2.3, chromeMat, 0.68, 1.66, -0.4);
    // Bumpers & skid plates
    addBox(1.92, 0.24, 0.22, trimMat, 0, 0.46, 2.18);
    addBox(1.92, 0.24, 0.22, trimMat, 0, 0.46, -2.18);
    addBox(1.0, 0.24, 0.08, chromeMat, 0, 0.74, 2.18);
    addBox(0.34, 0.16, 0.06, headlightMat, -0.68, 0.78, 2.18);
    addBox(0.34, 0.16, 0.06, headlightMat, 0.68, 0.78, 2.18);
    addBox(0.3, 0.24, 0.06, taillightMat, -0.72, 0.82, -2.18);
    addBox(0.3, 0.24, 0.06, taillightMat, 0.72, 0.82, -2.18);
    // Rear spare wheel cover
    const spare = createWheel(0.34, 0.2, castShadow);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 0.88, -2.28);
    group.add(spare);
    [
      [-0.92, 0.41, 1.38],
      [0.92, 0.41, 1.38],
      [-0.92, 0.41, -1.35],
      [0.92, 0.41, -1.35],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.41, 0.26, castShadow);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (vehicleType === 'pickup') {
    // Frame chassis
    addBox(1.88, 0.56, 4.75, paintMat, 0, 0.74, 0);
    // Cab
    addBox(1.76, 0.64, 1.75, paintMat, 0, 1.32, 0.52);
    addBox(1.66, 0.5, 0.65, glassMat, 0, 1.28, 1.44, -0.4, 0, 0);
    addBox(1.79, 0.44, 1.35, glassMat, 0, 1.32, 0.48);
    // Open cargo bed walls
    addBox(0.14, 0.42, 1.9, paintMat, -0.87, 1.15, -1.4);
    addBox(0.14, 0.42, 1.9, paintMat, 0.87, 1.15, -1.4);
    addBox(1.88, 0.42, 0.14, paintMat, 0, 1.15, -2.31);
    addBox(1.6, 0.06, 1.85, trimMat, 0, 0.98, -1.4);
    // Rollbar
    addBox(0.08, 0.56, 0.08, chromeMat, -0.78, 1.32, -0.45);
    addBox(0.08, 0.56, 0.08, chromeMat, 0.78, 1.32, -0.45);
    addBox(1.64, 0.08, 0.08, chromeMat, 0, 1.6, -0.45);
    // Front bullbar & lights
    addBox(1.94, 0.24, 0.2, trimMat, 0, 0.5, 2.38);
    addBox(1.06, 0.28, 0.08, chromeMat, 0, 0.78, 2.38);
    addBox(0.32, 0.18, 0.06, headlightMat, -0.68, 0.8, 2.38);
    addBox(0.32, 0.18, 0.06, headlightMat, 0.68, 0.8, 2.38);
    addBox(0.24, 0.28, 0.06, taillightMat, -0.76, 0.85, -2.38);
    addBox(0.24, 0.28, 0.06, taillightMat, 0.76, 0.85, -2.38);
    [
      [-0.92, 0.43, 1.55],
      [0.92, 0.43, 1.55],
      [-0.92, 0.43, -1.42],
      [0.92, 0.43, -1.42],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.43, 0.28, castShadow);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (vehicleType === 'van') {
    addBox(1.9, 1.38, 4.55, paintMat, 0, 1.08, -0.1);
    addBox(1.88, 0.82, 0.85, paintMat, 0, 0.82, 2.02, 0.18, 0, 0);
    addBox(1.78, 0.66, 0.6, glassMat, 0, 1.38, 1.88, -0.45, 0, 0);
    addBox(1.93, 0.52, 3.1, glassMat, 0, 1.36, -0.3);
    addBox(1.94, 0.22, 0.2, trimMat, 0, 0.42, 2.36);
    addBox(1.94, 0.22, 0.2, trimMat, 0, 0.42, -2.36);
    addBox(0.32, 0.16, 0.06, headlightMat, -0.68, 0.68, 2.42);
    addBox(0.32, 0.16, 0.06, headlightMat, 0.68, 0.68, 2.42);
    addBox(0.22, 0.38, 0.06, taillightMat, -0.78, 0.86, -2.38);
    addBox(0.22, 0.38, 0.06, taillightMat, 0.78, 0.86, -2.38);
    [
      [-0.92, 0.37, 1.52],
      [0.92, 0.37, 1.52],
      [-0.92, 0.37, -1.45],
      [0.92, 0.37, -1.45],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.37, 0.24, castShadow);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (vehicleType === 'truck') {
    // Steel frame
    addBox(1.6, 0.26, 6.0, trimMat, 0, 0.62, -0.2);
    // Cab-over front cabin
    addBox(2.12, 1.65, 1.75, paintMat, 0, 1.54, 1.95);
    addBox(1.98, 0.68, 0.1, glassMat, 0, 1.88, 2.83);
    addBox(2.14, 0.62, 1.15, glassMat, 0, 1.88, 1.95);
    // Front bumper & grille
    addBox(2.18, 0.32, 0.22, trimMat, 0, 0.56, 2.85);
    addBox(1.4, 0.52, 0.08, chromeMat, 0, 1.12, 2.83);
    addBox(0.32, 0.16, 0.06, headlightMat, -0.82, 0.74, 2.86);
    addBox(0.32, 0.16, 0.06, headlightMat, 0.82, 0.74, 2.86);
    // Cargo box
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.1 });
    addBox(2.24, 2.05, 4.15, boxMat, 0, 1.78, -1.1);
    addBox(2.26, 0.24, 4.16, paintMat, 0, 1.78, -1.1);
    addBox(0.26, 0.26, 0.06, taillightMat, -0.88, 0.68, -3.18);
    addBox(0.26, 0.26, 0.06, taillightMat, 0.88, 0.68, -3.18);
    // Vertical exhaust stack
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 12), chromeMat);
    stack.position.set(-0.98, 1.8, 0.98);
    stack.castShadow = castShadow;
    group.add(stack);

    [
      [-0.98, 0.46, 2.0],
      [0.98, 0.46, 2.0],
      [-0.98, 0.46, -1.4],
      [0.98, 0.46, -1.4],
      [-0.98, 0.46, -2.35],
      [0.98, 0.46, -2.35],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.46, 0.32, castShadow);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
  } else if (vehicleType === 'motorcycle') {
    const frontWheel = createWheel(0.38, 0.14, castShadow, true);
    frontWheel.position.set(0, 0.38, 0.98);
    group.add(frontWheel);

    const rearWheel = createWheel(0.38, 0.18, castShadow, true);
    rearWheel.position.set(0, 0.38, -0.96);
    group.add(rearWheel);

    // Engine block & crankcase
    addBox(0.38, 0.42, 0.56, chromeMat, 0, 0.56, 0.02);
    addBox(0.42, 0.22, 0.44, trimMat, 0, 0.4, 0.02);
    // Main frame + swingarm
    addBox(0.18, 0.12, 1.35, trimMat, 0, 0.72, -0.18, 0.1, 0, 0);
    // Sculpted fuel tank
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.68), paintMat);
    tank.position.set(0, 0.96, 0.24);
    tank.rotation.x = -0.14;
    tank.castShadow = castShadow;
    group.add(tank);
    // Front fairing / fender
    addBox(0.18, 0.08, 0.42, paintMat, 0, 0.72, 0.98, -0.22, 0, 0);
    addBox(0.34, 0.26, 0.3, paintMat, 0, 1.02, 0.74, 0.25, 0, 0);
    // Seat & tail
    addBox(0.32, 0.14, 0.72, saddleMat, 0, 0.86, -0.38, -0.06, 0, 0);
    addBox(0.28, 0.14, 0.45, paintMat, 0, 0.92, -0.82, 0.18, 0, 0);
    // Front forks (dual angled tubes)
    const forkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.92, 10);
    [-0.11, 0.11].forEach((fx) => {
      const fork = new THREE.Mesh(forkGeo, chromeMat);
      fork.position.set(fx, 0.78, 0.82);
      fork.rotation.x = -0.34;
      fork.castShadow = castShadow;
      group.add(fork);
    });
    // Handlebars & grips
    addBox(0.84, 0.04, 0.04, chromeMat, 0, 1.18, 0.64);
    addBox(0.14, 0.055, 0.055, trimMat, -0.38, 1.18, 0.64);
    addBox(0.14, 0.055, 0.055, trimMat, 0.38, 1.18, 0.64);
    // Round headlight & rear taillight
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 1.0, 0.86);
    group.add(lamp);
    addBox(0.16, 0.07, 0.06, taillightMat, 0, 0.94, -1.06);
    // Exhaust muffler
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.85, 14), chromeMat);
    muffler.rotation.x = Math.PI / 2 - 0.12;
    muffler.position.set(0.22, 0.42, -0.58);
    muffler.castShadow = castShadow;
    group.add(muffler);
  } else if (vehicleType === 'scooter') {
    const fw = createWheel(0.24, 0.12, castShadow);
    fw.position.set(0, 0.24, 0.78);
    group.add(fw);
    const rw = createWheel(0.24, 0.13, castShadow);
    rw.position.set(0, 0.24, -0.76);
    group.add(rw);

    // Step-through floorboard
    addBox(0.42, 0.1, 0.85, trimMat, 0, 0.26, 0.08);
    // Front legshield apron
    addBox(0.44, 0.72, 0.26, paintMat, 0, 0.68, 0.62, -0.18, 0, 0);
    // Rear body fairing
    addBox(0.48, 0.42, 0.92, paintMat, 0, 0.56, -0.56);
    // Seat
    addBox(0.38, 0.14, 0.74, saddleMat, 0, 0.82, -0.46);
    // Handlebar stem & cowl
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 10), chromeMat);
    stem.position.set(0, 0.78, 0.64);
    stem.rotation.x = -0.22;
    group.add(stem);
    addBox(0.68, 0.08, 0.14, paintMat, 0, 1.12, 0.54);
    addBox(0.16, 0.1, 0.06, headlightMat, 0, 1.12, 0.62);
    addBox(0.18, 0.08, 0.06, taillightMat, 0, 0.74, -1.04);
    // Muffler
    const muf = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.52, 12), trimMat);
    muf.rotation.x = Math.PI / 2;
    muf.position.set(0.24, 0.28, -0.62);
    group.add(muf);
  } else {
    // bicycle
    const fw = createWheel(0.42, 0.06, castShadow, true);
    fw.position.set(0, 0.42, 0.78);
    group.add(fw);
    const rw = createWheel(0.42, 0.06, castShadow, true);
    rw.position.set(0, 0.42, -0.78);
    group.add(rw);

    const addTube = (p1: THREE.Vector3, p2: THREE.Vector3, radius: number, mat: THREE.Material) => {
      const dist = p1.distanceTo(p2);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dist, 10), mat);
      mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p2.clone().sub(p1).normalize()
      );
      mesh.castShadow = castShadow;
      group.add(mesh);
    };

    const bb = new THREE.Vector3(0, 0.4, -0.1);
    const seatTop = new THREE.Vector3(0, 0.96, -0.28);
    const headTop = new THREE.Vector3(0, 0.98, 0.52);
    const headBot = new THREE.Vector3(0, 0.8, 0.58);
    const rearAxle = new THREE.Vector3(0, 0.42, -0.78);
    const frontAxle = new THREE.Vector3(0, 0.42, 0.78);

    addTube(bb, seatTop, 0.025, paintMat);
    addTube(bb, headBot, 0.028, paintMat);
    addTube(seatTop, headTop, 0.024, paintMat);
    addTube(headBot, headTop, 0.03, paintMat);
    addTube(bb, rearAxle, 0.018, paintMat);
    addTube(seatTop, rearAxle, 0.016, paintMat);
    addTube(headBot, frontAxle, 0.022, paintMat);

    // Seatpost & saddle
    addTube(seatTop, new THREE.Vector3(0, 1.12, -0.33), 0.016, chromeMat);
    addBox(0.16, 0.06, 0.28, saddleMat, 0, 1.14, -0.33);
    // Stem & handlebars
    addTube(headTop, new THREE.Vector3(0, 1.14, 0.48), 0.018, chromeMat);
    addBox(0.68, 0.03, 0.03, trimMat, 0, 1.14, 0.48);
    // Crank & lamp
    const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), chromeMat);
    crank.rotation.z = Math.PI / 2;
    crank.position.copy(bb);
    group.add(crank);
    addBox(0.08, 0.06, 0.08, headlightMat, 0, 1.02, 0.58);
  }

  // Ensure vehicle touches ground y = 0 cleanly
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y)) {
    group.position.y -= box.min.y;
  }

  return group;
}

export const Vehicle3DPreview: React.FC<Vehicle3DPreviewProps> = ({
  vehicleType,
  colorHex = '#2563eb',
  title,
  subtitle,
  onColorChange,
  compact = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const vehicleHolderRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const moveCameraPresetRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const autoRotateRef = useRef(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [preset, setPreset] = useState<CameraPreset>('3/4');
  const [webglError, setWebglError] = useState(false);
  const softwareGlRef = useRef(false);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    softwareGlRef.current = isSoftwareGl;

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 320);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.Fog(0x0f172a, 10, 26);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 640) / Math.max(container.clientHeight || 320, 1),
      0.1,
      60
    );
    camera.position.set(4.5, 2.25, 4.9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.75, 0);
    controls.minDistance = 2.4;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.update();

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x1e293b, 0.7);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.3);
    keyLight.position.set(5.5, 8.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-5.5, 3.8, -5.5);
    scene.add(rimLight);

    // Showroom floor + radial subtle pedestal ring
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x141d31,
      roughness: 0.78,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const ringGeo = new THREE.RingGeometry(2.65, 2.72, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    scene.add(ring);

    const holder = new THREE.Group();
    scene.add(holder);
    vehicleHolderRef.current = holder;

    let rafId = 0;
    let drawPending = false;
    let swTimer: number | null = null;
    let cameraGoal: THREE.Vector3 | null = null;

    const renderFrame = () => {
      drawPending = false;
      let needsAnother = false;

      if (cameraGoal) {
        camera.position.lerp(cameraGoal, 0.14);
        if (camera.position.distanceTo(cameraGoal) < 0.03) {
          camera.position.copy(cameraGoal);
          cameraGoal = null;
        } else {
          needsAnother = true;
        }
      }

      if (autoRotateRef.current) {
        holder.rotation.y += 0.008;
        needsAnother = true;
      }

      const moved = controls.update();
      if (moved) needsAnother = true;

      renderer.render(scene, camera);

      if (needsAnother) {
        if (isSoftwareGl) {
          if (swTimer === null) {
            swTimer = window.setTimeout(() => {
              swTimer = null;
              requestRender();
            }, 34);
          }
        } else {
          requestRender();
        }
      }
    };

    const requestRender = () => {
      if (drawPending) return;
      drawPending = true;
      rafId = window.requestAnimationFrame(renderFrame);
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    moveCameraPresetRef.current = (nextPreset: CameraPreset) => {
      if (nextPreset === '3/4') cameraGoal = new THREE.Vector3(4.5, 2.25, 4.9);
      else if (nextPreset === 'front') cameraGoal = new THREE.Vector3(0.15, 1.45, 5.8);
      else if (nextPreset === 'side') cameraGoal = new THREE.Vector3(6.2, 1.4, 0.0);
      else if (nextPreset === 'top') cameraGoal = new THREE.Vector3(0.01, 6.8, 1.2);
      requestRender();
    };

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    // Build initial model
    const initialModel = buildVehicleGroup(vehicleType, colorHex, !isSoftwareGl);
    holder.add(initialModel);
    requestRender();

    return () => {
      window.cancelAnimationFrame(rafId);
      if (swTimer !== null) window.clearTimeout(swTimer);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      disposeObject3D(holder);
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pmrem.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      vehicleHolderRef.current = null;
      requestRenderRef.current = null;
      moveCameraPresetRef.current = null;
    };
  }, []);

  // Update 3D model when vehicleType or colorHex changes
  useEffect(() => {
    const holder = vehicleHolderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject3D(child);
    }
    const nextModel = buildVehicleGroup(vehicleType, colorHex, !softwareGlRef.current);
    holder.add(nextModel);
    requestRenderRef.current?.();
  }, [vehicleType, colorHex]);

  const toggleAutoRotate = () => {
    const next = !autoRotate;
    autoRotateRef.current = next;
    setAutoRotate(next);
    if (next) requestRenderRef.current?.();
  };

  const selectPreset = (p: CameraPreset) => {
    setPreset(p);
    moveCameraPresetRef.current?.(p);
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 text-white">
      {/* Compact Top-Left Label (non-blocking) */}
      <div className="pointer-events-none absolute top-3 left-3 z-10">
        <span className="inline-block text-[10px] uppercase tracking-wider font-semibold text-sky-300 bg-slate-900/90 border border-slate-700/80 px-2 py-0.5 rounded-md">
          Vista 3D · {VEHICLE_TYPE_LABELS[vehicleType] || vehicleType}
        </span>
        {title && <p className="text-sm font-bold text-white mt-1 drop-shadow">{title}</p>}
        {subtitle && <p className="text-[11px] text-slate-300">{subtitle}</p>}
      </div>

      {/* Top-Right Auto-Rotate button */}
      <button
        type="button"
        onClick={toggleAutoRotate}
        className={`absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
          autoRotate
            ? 'bg-sky-600 border-sky-500 text-white'
            : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800'
        }`}
        title="Activar o pausar rotación automática"
      >
        <RotateCw className="w-3.5 h-3.5" />
        {autoRotate ? 'Rotando' : 'Rotar'}
      </button>

      {/* Canvas Container */}
      {webglError ? (
        <div
          className={`${
            compact ? 'h-56' : 'h-72 sm:h-80'
          } flex items-center justify-center text-xs text-slate-400 px-4 text-center`}
        >
          Tu navegador no tiene WebGL habilitado para visualizar el modelo 3D.
        </div>
      ) : (
        <div
          ref={hostRef}
          className={`${compact ? 'h-56' : 'h-72 sm:h-80'} w-full cursor-grab active:cursor-grabbing`}
        />
      )}

      {/* Compact Bottom Controls Dock (no backdrop-blur over WebGL) */}
      <div className="bg-slate-900 border-t border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(['3/4', 'front', 'side', 'top'] as CameraPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => selectPreset(p)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                preset === p
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {p === '3/4' ? 'Vista 3/4' : p === 'front' ? 'Frente' : p === 'side' ? 'Lateral' : 'Superior'}
            </button>
          ))}
        </div>

        {onColorChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Color 3D:</span>
            {VEHICLE_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => onColorChange(sw.hex)}
                title={sw.label}
                aria-label={sw.label}
                className={`w-4 h-4 rounded-full border transition-transform ${
                  colorHex.toLowerCase() === sw.hex.toLowerCase()
                    ? 'border-white scale-125'
                    : 'border-slate-600 hover:scale-110'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
