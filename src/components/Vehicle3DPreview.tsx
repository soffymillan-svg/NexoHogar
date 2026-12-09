import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Focus, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { VEHICLE_COLOR_SWATCHES, VEHICLE_TYPE_LABELS, type Vehicle } from '../types';
import { createVehicleMaterialSet } from './vehicles3d/materials';
import { buildFourWheelerGroup } from './vehicles3d/carBuilder';
import { buildTwoWheelerGroup } from './vehicles3d/motoBuilder';

interface Vehicle3DPreviewProps {
  vehicleType: Vehicle['vehicleType'];
  colorHex?: string;
  make?: string;
  model?: string;
  year?: number;
  plate?: string;
  title?: string;
  subtitle?: string;
  onColorChange?: (hex: string) => void;
  compact?: boolean;
}

type CameraPreset = '3/4' | 'front' | 'rear' | 'side' | 'top';

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObject3D(root: THREE.Object3D, extraTextures: THREE.Texture[] = []) {
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seenMats.has(m)) continue;
        seenMats.add(m);
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.bumpMap?.dispose();
        std.roughnessMap?.dispose();
        m.dispose();
      }
    }
  });
  for (const t of extraTextures) {
    t.dispose();
  }
}

function getCameraFraming(vehicleType: Vehicle['vehicleType']) {
  const isTwo = vehicleType === 'motorcycle' || vehicleType === 'scooter' || vehicleType === 'bicycle';
  const isTruck = vehicleType === 'truck';
  if (isTwo) {
    return {
      targetY: 0.62,
      minDistance: 1.35,
      maxDistance: 7.5,
      presets: {
        '3/4': new THREE.Vector3(2.25, 1.25, 2.45),
        front: new THREE.Vector3(0.08, 0.92, 3.05),
        rear: new THREE.Vector3(-0.08, 0.95, -3.05),
        side: new THREE.Vector3(3.15, 0.88, 0.0),
        top: new THREE.Vector3(0.01, 3.6, 0.75),
      } satisfies Record<CameraPreset, THREE.Vector3>,
    };
  }
  if (isTruck) {
    return {
      targetY: 1.05,
      minDistance: 2.8,
      maxDistance: 14,
      presets: {
        '3/4': new THREE.Vector3(5.6, 2.45, 6.1),
        front: new THREE.Vector3(0.15, 1.75, 7.2),
        rear: new THREE.Vector3(-0.15, 1.85, -7.2),
        side: new THREE.Vector3(7.4, 1.75, 0.0),
        top: new THREE.Vector3(0.01, 8.2, 1.4),
      } satisfies Record<CameraPreset, THREE.Vector3>,
    };
  }
  return {
    targetY: 0.68,
    minDistance: 2.1,
    maxDistance: 11.5,
    presets: {
      '3/4': new THREE.Vector3(4.25, 1.92, 4.65),
      front: new THREE.Vector3(0.12, 1.25, 5.45),
      rear: new THREE.Vector3(-0.12, 1.32, -5.45),
      side: new THREE.Vector3(5.85, 1.28, 0.0),
      top: new THREE.Vector3(0.01, 6.4, 1.1),
    } satisfies Record<CameraPreset, THREE.Vector3>,
  };
}

function buildStudioVehicle(
  vehicleType: Vehicle['vehicleType'],
  colorHex: string,
  castShadow: boolean,
  meta: { make?: string; model?: string; year?: number; plate?: string }
) {
  const mats = createVehicleMaterialSet(colorHex, meta.plate);
  const isTwo = vehicleType === 'motorcycle' || vehicleType === 'scooter' || vehicleType === 'bicycle';
  const built = isTwo
    ? buildTwoWheelerGroup(vehicleType, mats, castShadow, meta)
    : buildFourWheelerGroup(vehicleType, mats, castShadow, meta);

  return {
    group: built.group,
    variantLabel: built.variantLabel,
    textures: mats.textures,
  };
}

export const Vehicle3DPreview: React.FC<Vehicle3DPreviewProps> = ({
  vehicleType,
  colorHex = '#2563eb',
  make,
  model,
  year,
  plate,
  title,
  subtitle,
  onColorChange,
  compact = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const vehicleHolderRef = useRef<THREE.Group | null>(null);
  const activeTexturesRef = useRef<THREE.Texture[]>([]);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const moveCameraPresetRef = useRef<((preset: CameraPreset, resetHolder?: boolean) => void) | null>(null);
  const zoomCameraRef = useRef<((factor: number) => void) | null>(null);
  const autoRotateRef = useRef(false);
  const softwareGlRef = useRef(false);
  const currentTypeRef = useRef(vehicleType);
  currentTypeRef.current = vehicleType;

  const [autoRotate, setAutoRotate] = useState(false);
  const [preset, setPreset] = useState<CameraPreset>('3/4');
  const [variantLabel, setVariantLabel] = useState<string>(VEHICLE_TYPE_LABELS[vehicleType] || vehicleType);
  const [webglError, setWebglError] = useState(false);

  // Initialize Three.js Studio Scene once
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
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 340);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161920);
    scene.fog = new THREE.Fog(0x161920, 11, 28);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.85;

    const framing = getCameraFraming(currentTypeRef.current);
    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 640) / Math.max(container.clientHeight || 340, 1),
      0.1,
      65
    );
    camera.position.copy(framing.presets['3/4']);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.target.set(0, framing.targetY, 0);
    controls.minDistance = framing.minDistance;
    controls.maxDistance = framing.maxDistance;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    // Studio Lighting (Overhead Softbox + Side Highlight + Directional Key/Rim)
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9ef, 2.15);
    keyLight.position.set(5.2, 8.2, 5.5);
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

    const rimLight = new THREE.DirectionalLight(0xc7d2fe, 0.85);
    rimLight.position.set(-5.8, 3.8, -5.2);
    scene.add(rimLight);

    const softboxes: THREE.RectAreaLight[] = [];
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topBox = new THREE.RectAreaLight(0xffffff, 2.8, 6.2, 3.2);
      topBox.position.set(0, 4.6, 0.4);
      topBox.lookAt(0, 0, 0);
      scene.add(topBox);
      softboxes.push(topBox);

      const frontSideBox = new THREE.RectAreaLight(0xeef2ff, 1.9, 4.6, 1.6);
      frontSideBox.position.set(-4.2, 2.1, 3.6);
      frontSideBox.lookAt(0, 0.6, 0);
      scene.add(frontSideBox);
      softboxes.push(frontSideBox);
    }

    // Matte-satin studio floor + soft contact shadow blob
    const floorGeo = new THREE.CircleGeometry(15, 56);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1d212b,
      roughness: 0.48,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    scene.add(shadowPlane);

    const holder = new THREE.Group();
    scene.add(holder);
    vehicleHolderRef.current = holder;

    let rafId = 0;
    let drawPending = false;
    let swTimer: number | null = null;
    let cameraGoal: THREE.Vector3 | null = null;
    let targetGoal: THREE.Vector3 | null = null;

    const renderFrame = () => {
      drawPending = false;
      let needsAnother = false;

      if (cameraGoal) {
        camera.position.lerp(cameraGoal, 0.15);
        if (camera.position.distanceTo(cameraGoal) < 0.025) {
          camera.position.copy(cameraGoal);
          cameraGoal = null;
        } else {
          needsAnother = true;
        }
      }

      if (targetGoal) {
        controls.target.lerp(targetGoal, 0.15);
        if (controls.target.distanceTo(targetGoal) < 0.015) {
          controls.target.copy(targetGoal);
          targetGoal = null;
        } else {
          needsAnother = true;
        }
      }

      if (autoRotateRef.current) {
        holder.rotation.y += 0.0075;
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

    moveCameraPresetRef.current = (nextPreset: CameraPreset, resetHolder = false) => {
      const f = getCameraFraming(currentTypeRef.current);
      controls.minDistance = f.minDistance;
      controls.maxDistance = f.maxDistance;
      cameraGoal = f.presets[nextPreset].clone();
      targetGoal = new THREE.Vector3(0, f.targetY, 0);
      if (resetHolder) {
        holder.rotation.y = 0;
      }
      requestRender();
    };

    zoomCameraRef.current = (factor: number) => {
      const f = getCameraFraming(currentTypeRef.current);
      const offset = camera.position.clone().sub(controls.target);
      const nextDist = THREE.MathUtils.clamp(offset.length() * factor, f.minDistance, f.maxDistance);
      offset.setLength(nextDist);
      cameraGoal = controls.target.clone().add(offset);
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

    // Initial sculpted vehicle
    const initial = buildStudioVehicle(vehicleType, colorHex, !isSoftwareGl, {
      make,
      model,
      year,
      plate,
    });
    holder.add(initial.group);
    activeTexturesRef.current = initial.textures;
    setVariantLabel(initial.variantLabel);
    requestRender();

    return () => {
      window.cancelAnimationFrame(rafId);
      if (swTimer !== null) window.clearTimeout(swTimer);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      disposeObject3D(holder, activeTexturesRef.current);
      activeTexturesRef.current = [];
      floorGeo.dispose();
      floorMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      shadowTex.dispose();
      for (const box of softboxes) {
        scene.remove(box);
      }
      pmrem.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      vehicleHolderRef.current = null;
      requestRenderRef.current = null;
      moveCameraPresetRef.current = null;
      zoomCameraRef.current = null;
    };
  }, []);

  // Rebuild 3D vehicle whenever category, color, make, model, year, or plate changes
  useEffect(() => {
    const holder = vehicleHolderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject3D(child, activeTexturesRef.current);
      activeTexturesRef.current = [];
    }
    const next = buildStudioVehicle(vehicleType, colorHex, !softwareGlRef.current, {
      make,
      model,
      year,
      plate,
    });
    holder.add(next.group);
    activeTexturesRef.current = next.textures;
    setVariantLabel(next.variantLabel);
    moveCameraPresetRef.current?.(preset, false);
    requestRenderRef.current?.();
  }, [vehicleType, colorHex, make, model, year, plate]);

  const toggleAutoRotate = () => {
    const next = !autoRotate;
    autoRotateRef.current = next;
    setAutoRotate(next);
    if (next) requestRenderRef.current?.();
  };

  const selectPreset = (p: CameraPreset) => {
    setPreset(p);
    moveCameraPresetRef.current?.(p, false);
  };

  const resetAndCenterView = () => {
    setPreset('3/4');
    moveCameraPresetRef.current?.('3/4', true);
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-[#161920] text-white">
      {/* Compact Top-Left Studio Label */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-[68%]">
        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold text-sky-300 bg-slate-900/90 border border-slate-700/80 px-2 py-0.5 rounded-md">
          Estudio 3D · {variantLabel}
        </span>
        {title && <p className="text-sm font-bold text-white mt-1 drop-shadow truncate">{title}</p>}
        {subtitle && <p className="text-[11px] text-slate-300 truncate">{subtitle}</p>}
      </div>

      {/* Top-Right Studio Tools */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={resetAndCenterView}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800"
          title="Centrar y restablecer vista"
        >
          <Focus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Centrar</span>
        </button>
        <button
          type="button"
          onClick={toggleAutoRotate}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            autoRotate
              ? 'bg-sky-600 border-sky-500 text-white'
              : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800'
          }`}
          title="Activar o pausar giro 360°"
        >
          <RotateCw className="w-3.5 h-3.5" />
          {autoRotate ? '360°' : 'Girar'}
        </button>
      </div>

      {/* Canvas Container */}
      {webglError ? (
        <div
          className={`${
            compact ? 'h-56' : 'h-72 sm:h-96'
          } flex items-center justify-center text-xs text-slate-400 px-4 text-center`}
        >
          Tu navegador no tiene WebGL habilitado para visualizar el modelo 3D.
        </div>
      ) : (
        <div
          ref={hostRef}
          className={`${compact ? 'h-56' : 'h-72 sm:h-96'} w-full cursor-grab active:cursor-grabbing`}
        />
      )}

      {/* Compact Bottom Studio Controls Dock */}
      <div className="bg-slate-900 border-t border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(['3/4', 'front', 'rear', 'side', 'top'] as CameraPreset[]).map((p) => (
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
              {p === '3/4'
                ? 'Vista 3/4'
                : p === 'front'
                ? 'Frente'
                : p === 'rear'
                ? 'Atrás'
                : p === 'side'
                ? 'Lateral'
                : 'Superior'}
            </button>
          ))}

          <span className="h-4 w-px bg-slate-700 mx-1 hidden sm:inline-block" />

          <button
            type="button"
            onClick={() => zoomCameraRef.current?.(0.8)}
            className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800"
            title="Acercar"
            aria-label="Acercar cámara"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomCameraRef.current?.(1.22)}
            className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800"
            title="Alejar"
            aria-label="Alejar cámara"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetAndCenterView}
            className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800"
            title="Restablecer cámara"
            aria-label="Restablecer cámara"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {onColorChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Pintura:</span>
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
