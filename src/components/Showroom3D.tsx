import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Bell, ChevronDown, ChevronUp, Info, Plus, RotateCw } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { UI_COPY, formatMoney } from '../data/seedCatalog';
import { Product } from '../types/marketplace';
import { FINISH_PRESETS, FinishId, createMaterialPalette } from '../three/materials';
import { BuiltProductModel, buildProductModel } from '../three/productModels';
import { createProceduralTextures } from '../three/textures';

type CameraPresetId = 'hero' | 'front' | 'top' | 'detail';
type StudioLightingId = 'gallery' | 'atelier' | 'obsidian';

const CAMERA_PRESETS: Record<CameraPresetId, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { label: 'Hero', pos: [2.85, 1.85, 3.15], target: [0, 0.85, 0] },
  front: { label: 'Front', pos: [0, 1.15, 3.6], target: [0, 0.85, 0] },
  top: { label: 'Top', pos: [0.05, 4.1, 0.9], target: [0, 0.65, 0] },
  detail: { label: 'Detail', pos: [1.45, 1.25, 1.65], target: [0, 0.88, 0] },
};

const LIGHTING_PRESETS: Record<
  StudioLightingId,
  { label: string; bg: number; fogDensity: number; keyColor: number; keyIntensity: number; hemiSky: number; hemiGround: number }
> = {
  gallery: {
    label: 'Gallery',
    bg: 0xece9e2,
    fogDensity: 0.045,
    keyColor: 0xfff3e2,
    keyIntensity: 2.35,
    hemiSky: 0xdce8f8,
    hemiGround: 0xbdb6a8,
  },
  atelier: {
    label: 'Atelier',
    bg: 0xe2d9ca,
    fogDensity: 0.05,
    keyColor: 0xffe4c4,
    keyIntensity: 2.6,
    hemiSky: 0xf4e8d8,
    hemiGround: 0x998773,
  },
  obsidian: {
    label: 'Obsidian',
    bg: 0x16171a,
    fogDensity: 0.055,
    keyColor: 0xfff1dc,
    keyIntensity: 2.5,
    hemiSky: 0x9ab3d4,
    hemiGround: 0x24262b,
  },
};

// Pre-allocated scratch helpers (Zero GC inside rAF)
const _scratchVec3 = new THREE.Vector3();
const _scratchTarget = new THREE.Vector3();
const _scratchDummy = new THREE.Object3D();

interface Showroom3DProps {
  initialProductId?: string | null;
  onInspectDetails: (p: Product) => void;
}

export function Showroom3D({ initialProductId, onInspectDetails }: Showroom3DProps) {
  const { products, currency, language, addToCart, toggleBackInStockWatch, notificationPref } = useMarketplace();
  const copy = UI_COPY[language];

  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId || products[0]?.id || 'prod_headphones_s1');
  const [explodeTarget, setExplodeTarget] = useState<number>(0);
  const [finishId, setFinishId] = useState<FinishId>('slate');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [lightingId, setLightingId] = useState<StudioLightingId>('gallery');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [selectedPartLabel, setSelectedPartLabel] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs bridging React controls -> Three.js imperative engine without tearing down WebGL
  const explodeTargetRef = useRef(0);
  const autoRotateRef = useRef(true);
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const applyFinishRef = useRef<((f: FinishId) => void) | null>(null);
  const applyLightingRef = useRef<((l: StudioLightingId) => void) | null>(null);
  const swapProductRef = useRef<((id: string) => void) | null>(null);

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
    }
  }, [initialProductId]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  useEffect(() => {
    explodeTargetRef.current = explodeTarget;
    requestRenderRef.current?.();
  }, [explodeTarget]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    requestRenderRef.current?.();
  }, [autoRotate]);

  useEffect(() => {
    applyFinishRef.current?.(finishId);
    requestRenderRef.current?.();
  }, [finishId]);

  useEffect(() => {
    applyLightingRef.current?.(lightingId);
    requestRenderRef.current?.();
  }, [lightingId]);

  useEffect(() => {
    if (activeProduct) {
      setSelectedPartLabel(null);
      swapProductRef.current?.(activeProduct.id);
      requestRenderRef.current?.();
    }
  }, [activeProduct]);

  // Keyboard shortcut 'H' to toggle Cinema / Zen Mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleCameraPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    const cfg = CAMERA_PRESETS[preset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...cfg.pos),
      target: new THREE.Vector3(...cfg.target),
    };
    requestRenderRef.current?.();
  };

  // --- Mount WebGL Scene Once ---
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      autoRotateRef.current = false;
      setAutoRotate(false);
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL2 hardware context is unavailable on this browser.');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D WebGL context was suspended. Restore or switch to 2D Catalog.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialLight = LIGHTING_PRESETS.gallery;
    scene.background = new THREE.Color(initialLight.bg);
    scene.fog = new THREE.FogExp2(initialLight.bg, initialLight.fogDensity);

    // Mandatory Studio RoomEnvironment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.3;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    // Cancel camera preset animation if user manually interacts
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    // Procedural Textures & Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const materials = createMaterialPalette(textures);
    applyFinishRef.current = (f) => materials.applyFinish(f);

    // 3-Point Studio Lighting + Softboxes
    const keyLight = new THREE.DirectionalLight(initialLight.keyColor, initialLight.keyIntensity);
    keyLight.position.set(3.8, 5.4, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -3.2;
    keyLight.shadow.camera.right = 3.2;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -3.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(initialLight.hemiSky, initialLight.hemiGround, 0.72);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xcfe2ff, 0.95);
    rimLight.position.set(-4.2, 3.5, -4.0);
    scene.add(rimLight);

    let softbox1: THREE.RectAreaLight | null = null;
    let softbox2: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      softbox1 = new THREE.RectAreaLight(0xfff8ee, 2.2, 3.2, 2.0);
      softbox1.position.set(-3.2, 2.8, 2.4);
      softbox1.lookAt(0, 0.8, 0);
      scene.add(softbox1);

      softbox2 = new THREE.RectAreaLight(0xe6effc, 1.6, 2.8, 1.8);
      softbox2.position.set(3.4, 2.4, -2.2);
      softbox2.lookAt(0, 0.8, 0);
      scene.add(softbox2);
    }

    // Ground Stage, Travertine Plinth & Radial Contact Shadow (y = 0)
    const floorGeo = new THREE.CircleGeometry(28, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe3dfd6,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.14;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const plinthGeo = new THREE.CylinderGeometry(1.55, 1.62, 0.14, 64);
    const plinthMesh = new THREE.Mesh(plinthGeo, materials.travertine);
    plinthMesh.position.y = -0.07;
    plinthMesh.receiveShadow = true;
    scene.add(plinthMesh);

    const ringGeo = new THREE.RingGeometry(1.56, 1.59, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa69f92,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -0.135;
    scene.add(ringMesh);

    const shadowPlaneGeo = new THREE.PlaneGeometry(2.7, 2.7);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
    scene.add(shadowPlane);

    // InstancedMesh Ambient Studio Motes (>20 instances with bounding sphere computed)
    const moteCount = 36;
    const moteGeo = new THREE.IcosahedronGeometry(0.015, 0);
    const moteMat = new THREE.MeshStandardMaterial({ color: 0xd2cabd, roughness: 0.6, metalness: 0.1 });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    const moteSeeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const angle = (i / moteCount) * Math.PI * 2;
      const rad = 1.9 + (i % 5) * 0.45;
      moteSeeds[i * 3] = Math.cos(angle) * rad;
      moteSeeds[i * 3 + 1] = 0.25 + (i % 7) * 0.34;
      moteSeeds[i * 3 + 2] = Math.sin(angle) * rad;
      _scratchDummy.position.set(moteSeeds[i * 3], moteSeeds[i * 3 + 1], moteSeeds[i * 3 + 2]);
      _scratchDummy.updateMatrix();
      moteMesh.setMatrixAt(i, _scratchDummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
    moteMesh.computeBoundingSphere();
    scene.add(moteMesh);

    applyLightingRef.current = (lId) => {
      const cfg = LIGHTING_PRESETS[lId];
      (scene.background as THREE.Color).setHex(cfg.bg);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(cfg.bg);
        scene.fog.density = cfg.fogDensity;
      }
      keyLight.color.setHex(cfg.keyColor);
      keyLight.intensity = cfg.keyIntensity;
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      floorMat.color.setHex(lId === 'obsidian' ? 0x1b1c20 : lId === 'atelier' ? 0xd9cfbe : 0xe3dfd6);
    };

    // Active Product Model Holder
    let currentModel: BuiltProductModel | null = null;
    let mountedProductId: string | null = null;
    const mountProduct = (id: string) => {
      if (mountedProductId === id && currentModel) return;
      mountedProductId = id;
      if (currentModel) {
        scene.remove(currentModel.group);
        currentModel.dispose();
      }
      currentModel = buildProductModel(id, materials);
      scene.add(currentModel.group);
    };
    mountProduct(selectedProductId);
    swapProductRef.current = mountProduct;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting on layer 1 for clickable sub-parts
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveCheck = 0;

    const updateNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6 || !currentModel) return;
      updateNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(currentModel.group.children, true);
      if (hits.length > 0) {
        const label = hits[0].object.userData?.partLabel as string | undefined;
        setSelectedPartLabel(label || null);
      } else {
        setSelectedPartLabel(null);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 50 || !currentModel) return;
      lastMoveCheck = now;
      updateNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(currentModel.group.children, true);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Resize Handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // --- Coalesced On-Demand + Damped Render Loop ---
    let rafId = 0;
    let timeoutId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let currentExplode = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    }

    function stepSimulation(dt: number): boolean {
      let needsAnotherFrame = false;

      // 1. Exponentially damped exploded-view separation
      const targetEx = explodeTargetRef.current;
      if (Math.abs(targetEx - currentExplode) > 0.001) {
        currentExplode = THREE.MathUtils.damp(currentExplode, targetEx, 7.5, dt);
        needsAnotherFrame = true;
      } else {
        currentExplode = targetEx;
      }

      if (currentModel) {
        for (const p of currentModel.parts) {
          _scratchVec3.copy(p.explodeDelta).multiplyScalar(currentExplode);
          p.mesh.position.copy(p.basePos).add(_scratchVec3);
        }
      }

      // 2. Smoothly damped camera preset transitions
      if (cameraGoalRef.current) {
        const goal = cameraGoalRef.current;
        const alpha = 1 - Math.exp(-7 * dt);
        camera.position.lerp(goal.pos, alpha);
        controls.target.lerp(goal.target, alpha);
        if (camera.position.distanceTo(goal.pos) < 0.015 && controls.target.distanceTo(goal.target) < 0.015) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          cameraGoalRef.current = null;
        } else {
          needsAnotherFrame = true;
        }
      }

      // 3. Auto-orbit & ambient studio dust motes (GPU continuous subtle motion)
      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      if (controls.autoRotate) {
        elapsed += dt;
        for (let i = 0; i < moteCount; i++) {
          const bx = moteSeeds[i * 3];
          const by = moteSeeds[i * 3 + 1] + Math.sin(elapsed * 0.7 + i) * 0.06;
          const bz = moteSeeds[i * 3 + 2];
          _scratchDummy.position.set(bx, by, bz);
          _scratchDummy.updateMatrix();
          moteMesh.setMatrixAt(i, _scratchDummy.matrix);
        }
        moteMesh.instanceMatrix.needsUpdate = true;
        needsAnotherFrame = true;
      }

      controls.update();
      return needsAnotherFrame;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        const keepGoing = stepSimulation(dt);
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepGoing)) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      if (currentModel) {
        currentModel.dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      plinthGeo.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      envTex.dispose();
      materials.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (!activeProduct) return null;
  const isOutOfStock = activeProduct.totalStock <= 0;
  const isWatched = notificationPref?.watchedProductIds?.includes(activeProduct.id) ?? false;
  const displayTitle = language === 'ur' && activeProduct.titleUr ? activeProduct.titleUr : activeProduct.title;

  return (
    <section className="relative w-full h-full min-h-[460px] overflow-hidden select-none bg-[#ECE9E2]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* WebGL Context Loss / Unavailable Fallback */}
      {webglError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#F8F8F6] p-6">
          <div className="max-w-md bg-white border border-stone-200 rounded-2xl p-6 text-center space-y-3">
            <img
              src={activeProduct.imageUrl}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              className="w-full aspect-[4/3] object-cover rounded-xl mb-2"
            />
            <h2 className="font-display text-lg font-bold text-[#141413]">{displayTitle}</h2>
            <p className="text-xs text-stone-600">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Spec Title Overlay (No side panels, solid rgba, no backdrop-filter) */}
      <div className="pointer-events-none absolute top-4 left-4 sm:top-6 sm:left-6 z-10 max-w-xs sm:max-w-sm">
        <div className="pointer-events-auto bg-[#141413]/88 text-white rounded-xl px-4 py-3 border border-white/15 shadow-lg">
          <div className="text-[11px] uppercase tracking-wider text-stone-300 truncate">
            {activeProduct.vendorName} · {activeProduct.sku}
          </div>
          <h1 className="font-display text-sm sm:text-base font-semibold leading-snug mt-0.5 truncate">
            {displayTitle}
          </h1>
          <div className="mt-1 flex items-center gap-3 text-xs text-stone-300 tabular-nums">
            <span className="font-semibold text-white">{formatMoney(activeProduct.priceUsd, currency)}</span>
            <span>·</span>
            <span>{isOutOfStock ? copy.outOfStock : `${activeProduct.totalStock} in stock`}</span>
          </div>
          {selectedPartLabel && (
            <div className="mt-2 pt-2 border-t border-white/15 text-[11px] text-amber-200 truncate">
              Part: {selectedPartLabel}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock (<= 15% footprint, no backdrop-filter) */}
      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(940px,95vw)] transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#141413]/92 text-white text-[11px] font-medium border border-white/15 hover:bg-[#141413] cursor-pointer shadow-md"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show 3D Controls (H)' : 'Hide Controls (H)'}</span>
          </button>
        </div>

        {/* Main Dock Panel */}
        <div className="bg-[#141413]/94 text-white rounded-2xl border border-white/15 p-3 sm:p-4 shadow-2xl space-y-3">
          {/* Row 1: Product Switcher + Primary Purchase Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {products.map((p) => {
                const active = p.id === activeProduct.id;
                const shortName = p.title.split(' ').slice(0, 2).join(' ');
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProductId(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active ? 'bg-white text-[#141413]' : 'bg-white/10 text-stone-200 hover:bg-white/20'
                    }`}
                  >
                    {shortName}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onInspectDetails(activeProduct)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap cursor-pointer min-h-[36px]"
              >
                <Info className="w-3.5 h-3.5" />
                <span>Specs & Q&A</span>
              </button>

              {isOutOfStock ? (
                <button
                  type="button"
                  onClick={() => toggleBackInStockWatch(activeProduct.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 text-[#141413] text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[36px]"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{isWatched ? 'Alert Active' : copy.notifyBackInStock}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => addToCart(activeProduct, 1, false)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-[#141413] hover:bg-stone-200 text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[36px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{copy.addToBag}</span>
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Explode, Material Finish, Camera Presets, Studio Light, Auto-Orbit */}
          <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Exploded View Slider */}
            <label className="inline-flex items-center gap-2 min-w-[155px]">
              <span className="text-stone-300 whitespace-nowrap">Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeTarget}
                onChange={(e) => setExplodeTarget(Number(e.target.value))}
                className="w-24 accent-white cursor-pointer"
              />
              <span className="tabular-nums text-stone-300 w-8 text-right">{Math.round(explodeTarget * 100)}%</span>
            </label>

            {/* Material Finish Swatches */}
            <div className="inline-flex items-center gap-2">
              <span className="text-stone-300">Finish</span>
              <div className="flex items-center gap-1.5">
                {FINISH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={preset.label}
                    onClick={() => setFinishId(preset.id)}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                      finishId === preset.id ? 'border-white scale-110' : 'border-white/30'
                    }`}
                    style={{ backgroundColor: preset.swatchHex }}
                  />
                ))}
              </div>
            </div>

            {/* Camera Presets */}
            <div className="inline-flex items-center gap-1 bg-white/10 p-0.5 rounded-lg">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleCameraPreset(id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    cameraPreset === id ? 'bg-white text-[#141413]' : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {CAMERA_PRESETS[id].label}
                </button>
              ))}
            </div>

            {/* Lighting Presets & Auto-Rotate */}
            <div className="inline-flex items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-white/10 p-0.5 rounded-lg">
                {(Object.keys(LIGHTING_PRESETS) as StudioLightingId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLightingId(id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                      lightingId === id ? 'bg-white text-[#141413]' : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    {LIGHTING_PRESETS[id].label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  autoRotate
                    ? 'bg-white text-[#141413] border-white'
                    : 'bg-transparent text-stone-300 border-white/20 hover:border-white/50'
                }`}
              >
                <RotateCw className="w-3 h-3" />
                <span>Orbit</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
