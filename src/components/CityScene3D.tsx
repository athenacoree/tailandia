import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CITY_BUILDINGS } from '../data/worldMeta';
import { buildMiniCity, CityHandles } from '../three/cityBuilder';
import {
  animateCharacterIdle,
  animateCharacterWalk,
  animatePlayerMarker,
  attachPlayerMarker,
} from '../three/characterBuilder';
import { clampCameraOutsideColliders, resolveCollisions } from '../three/collision';
import { buildSkyRig, LightingMood, updateSkyRig } from '../three/worldAtmosphere';
import { CharacterAppearance, CityBuildingId, CityBuildingMeta } from '../types/game';
import {
  CameraMode,
  SceneControlsHUD,
  WALK_SPEED_VALUES,
  WalkSpeedMode,
} from './SceneControlsHUD';

interface CityScene3DProps {
  appearance: CharacterAppearance;
  lightingMood: LightingMood;
  onSelectBuilding: (building: CityBuildingMeta) => void;
  focusBuildingId?: CityBuildingId | null;
  holdingPhone?: boolean;
  policeDispatchId?: number;
  policeDismissId?: number;
}

const _vec3 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mouse = new THREE.Vector2();

export const CityScene3D: React.FC<CityScene3DProps> = ({
  appearance,
  lightingMood,
  onSelectBuilding,
  focusBuildingId,
  holdingPhone = false,
  policeDispatchId = 0,
  policeDismissId = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<CityHandles | null>(null);
  const onSelectRef = useRef(onSelectBuilding);
  const lightingMoodRef = useRef<LightingMood>(lightingMood);
  const holdingPhoneRef = useRef(holdingPhone);
  const policePhaseRef = useRef<'hidden' | 'approaching' | 'assisting' | 'retiring'>('hidden');
  const policeTimerRef = useRef(0);
  const policeSpawnRef = useRef(new THREE.Vector3(-12, 0, 14.8));
  const cameraModeRef = useRef<CameraMode>('orbit');
  const speedModeRef = useRef<WalkSpeedMode>('fast');
  const joystickRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Record<string, boolean>>({});
  const fpYawRef = useRef(-Math.PI / 2);
  const fpPitchRef = useRef(0.0);
  const prevIsFPRef = useRef(false);
  const moveTargetRef = useRef<THREE.Vector3 | null>(new THREE.Vector3(-8.6, 0, 2.2));
  const pendingBuildingRef = useRef<CityBuildingMeta | null>(null);
  const rippleLifeRef = useRef(0);
  const labelElsRef = useRef<Map<CityBuildingId, HTMLButtonElement>>(new Map());
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [speedMode, setSpeedMode] = useState<WalkSpeedMode>('fast');
  const [webglFailed, setWebglFailed] = useState(false);

  onSelectRef.current = onSelectBuilding;
  lightingMoodRef.current = lightingMood;
  cameraModeRef.current = cameraMode;
  speedModeRef.current = speedMode;
  holdingPhoneRef.current = holdingPhone;

  useEffect(() => {
    handlesRef.current?.updatePlayerAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    if (!policeDispatchId || !handlesRef.current) return;
    const h = handlesRef.current;
    policePhaseRef.current = 'approaching';
    policeTimerRef.current = 0;
    h.dispatchedPolice.group.visible = true;
    // Spawn on nearest open boulevard side offset from player
    const px = h.player.group.position.x;
    const pz = h.player.group.position.z;
    const sx = THREE.MathUtils.clamp(px + (px > 0 ? -5.5 : 5.5), -14, 15);
    const sz = THREE.MathUtils.clamp(pz + 4.0, -6.8, 14.8);
    policeSpawnRef.current.set(sx, 0, sz);
    h.dispatchedPolice.group.position.set(sx, 0, sz);
  }, [policeDispatchId]);

  useEffect(() => {
    if (!policeDismissId || policePhaseRef.current === 'hidden') return;
    policePhaseRef.current = 'retiring';
  }, [policeDismissId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!focusBuildingId || !handlesRef.current) return;
    const meta = CITY_BUILDINGS.find((b) => b.id === focusBuildingId);
    if (!meta) return;
    moveTargetRef.current = new THREE.Vector3(
      meta.position.x,
      0,
      meta.position.z + meta.footprint.d * 0.5 + 1.0
    );
    rippleLifeRef.current = 1.0;
    handlesRef.current.ripple.position.set(moveTargetRef.current.x, 0.11, moveTargetRef.current.z);
  }, [focusBuildingId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.dataset.active3d = 'true';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const skyDay = new THREE.Color('#DCEFF2');
    const skyDusk = new THREE.Color('#E8CBB4');
    const skyNight = new THREE.Color('#0E1B2B');
    const startSky =
      lightingMoodRef.current === 'night'
        ? skyNight
        : lightingMoodRef.current === 'dusk'
          ? skyDusk
          : skyDay;
    scene.background = startSky.clone();
    scene.fog = new THREE.Fog(scene.background.getHex(), 40, 108);

    const skyRig = buildSkyRig(86);
    scene.add(skyRig.group);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      230
    );
    camera.position.set(2.5, 30, 44);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(2.2, 1.0, 1.4);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 68;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2.28;
    controls.update();

    const hemi = new THREE.HemisphereLight('#E6F5FF', '#8FA89B', 1.1);
    scene.add(hemi);

    const keySun = new THREE.DirectionalLight('#FFF3DC', 2.0);
    keySun.position.set(26, 38, 22);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.set(1024, 1024);
    keySun.shadow.camera.left = -30;
    keySun.shadow.camera.right = 32;
    keySun.shadow.camera.top = 28;
    keySun.shadow.camera.bottom = -28;
    keySun.shadow.camera.near = 6;
    keySun.shadow.camera.far = 92;
    keySun.shadow.bias = -0.0005;
    keySun.shadow.normalBias = 0.025;
    scene.add(keySun);

    const rim = new THREE.DirectionalLight('#A6D8E8', 0.65);
    rim.position.set(-22, 16, -24);
    scene.add(rim);

    const city = buildMiniCity(appearance);
    attachPlayerMarker(city.player);
    handlesRef.current = city;
    scene.add(city.root);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let lookDragging = false;
    let lastLook = { x: 0, y: 0 };
    const clickableBuildings = Array.from(city.buildingTargets.values());

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      lastLook = { x: e.clientX, y: e.clientY };
      if (cameraModeRef.current === 'first') lookDragging = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!lookDragging || cameraModeRef.current !== 'first') return;
      const dx = e.clientX - lastLook.x;
      const dy = e.clientY - lastLook.y;
      lastLook = { x: e.clientX, y: e.clientY };
      fpYawRef.current -= dx * 0.0055;
      fpPitchRef.current = THREE.MathUtils.clamp(fpPitchRef.current - dy * 0.0045, -0.42, 0.72);
    };

    const onPointerUp = (e: PointerEvent) => {
      lookDragging = false;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouse, camera);

      const buildingHits = raycaster.intersectObjects(clickableBuildings, true);
      if (buildingHits.length > 0) {
        let obj: THREE.Object3D | null = buildingHits[0].object;
        while (obj && !obj.userData.buildingId) obj = obj.parent;
        const bId = obj?.userData.buildingId as CityBuildingId | undefined;
        if (bId) {
          const meta = CITY_BUILDINGS.find((b) => b.id === bId);
          if (meta) {
            if (cameraModeRef.current === 'first') {
              onSelectRef.current(meta);
              return;
            }
            moveTargetRef.current = new THREE.Vector3(
              meta.position.x,
              0,
              Math.min(11.5, meta.position.z + meta.footprint.d * 0.5 + 1.05)
            );
            pendingBuildingRef.current = meta;
            rippleLifeRef.current = 1.0;
            city.ripple.position.set(moveTargetRef.current.x, 0.11, moveTargetRef.current.z);
            return;
          }
        }
      }

      const groundHits = raycaster.intersectObject(city.groundMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const clampedX = THREE.MathUtils.clamp(pt.x, -15.4, 19.2);
        const clampedZ = THREE.MathUtils.clamp(pt.z, -13.4, 16.8);
        moveTargetRef.current = new THREE.Vector3(clampedX, 0, clampedZ);
        pendingBuildingRef.current = null;
        rippleLifeRef.current = 1.0;
        city.ripple.position.set(clampedX, 0.11, clampedZ);
      }
    };

    const onPointerCancel = () => {
      lookDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let alive = true;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!alive) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateLabelPositions() {
      const w = container!.clientWidth;
      const h = container!.clientHeight;
      for (const meta of CITY_BUILDINGS) {
        const el = labelElsRef.current.get(meta.id);
        if (!el) continue;
        _vec3.set(meta.position.x, meta.footprint.h + 0.9, meta.position.z);
        _vec3.project(camera);
        const visible =
          _vec3.z > -1 && _vec3.z < 1 && Math.abs(_vec3.x) < 1.05 && Math.abs(_vec3.y) < 1.05;
        if (visible) {
          const sx = (_vec3.x * 0.5 + 0.5) * w;
          const sy = (-_vec3.y * 0.5 + 0.5) * h;
          el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
          el.style.opacity = '1';
        } else {
          el.style.opacity = '0';
        }
      }
    }

    function tick() {
      if (!alive) return;
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += delta;

      const mood = lightingMoodRef.current;
      const desiredSky = mood === 'night' ? skyNight : mood === 'dusk' ? skyDusk : skyDay;
      (scene.background as THREE.Color).lerp(desiredSky, Math.min(1, delta * 2.5));
      (scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
      const targetSun = mood === 'night' ? 0.45 : mood === 'dusk' ? 1.35 : 2.0;
      const targetHemi = mood === 'night' ? 0.5 : mood === 'dusk' ? 0.85 : 1.1;
      keySun.intensity = THREE.MathUtils.damp(keySun.intensity, targetSun, 3, delta);
      hemi.intensity = THREE.MathUtils.damp(hemi.intensity, targetHemi, 3, delta);
      updateSkyRig(skyRig, mood, elapsed, delta, 86);

      // Gentle linear river current (zero spinning!)
      city.waterTexture.offset.y = -elapsed * 0.08;

      const pGroup = city.player.group;
      const isFP = cameraModeRef.current === 'first';
      const keys = keysRef.current;
      const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      const jx = joystickRef.current.x;
      const jy = joystickRef.current.y;
      const ix = THREE.MathUtils.clamp(kx + jx, -1, 1);
      const iy = THREE.MathUtils.clamp(ky + jy, -1, 1);

      city.player.holdingPhone = holdingPhoneRef.current;

      if (Math.hypot(ix, iy) > 0.08) {
        moveTargetRef.current = null;
        pendingBuildingRef.current = null;
        const moveRate = WALK_SPEED_VALUES[speedModeRef.current];
        const speed = moveRate * delta;
        if (isFP) {
          _fwd.set(-Math.sin(fpYawRef.current), 0, -Math.cos(fpYawRef.current));
          _right.set(Math.cos(fpYawRef.current), 0, -Math.sin(fpYawRef.current));
          _dir.set(0, 0, 0).addScaledVector(_fwd, -iy).addScaledVector(_right, ix).normalize();
        } else {
          camera.getWorldDirection(_fwd);
          _fwd.y = 0;
          _fwd.normalize();
          _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();
          _dir.set(0, 0, 0).addScaledVector(_fwd, -iy).addScaledVector(_right, ix).normalize();
        }
        const nextPos = resolveCollisions(
          {
            x: THREE.MathUtils.clamp(pGroup.position.x + _dir.x * speed, -15.4, 19.2),
            z: THREE.MathUtils.clamp(pGroup.position.z + _dir.z * speed, -13.4, 16.8),
          },
          city.colliders,
          0.54
        );
        pGroup.position.x = nextPos.x;
        pGroup.position.z = nextPos.z;
        pGroup.rotation.y = THREE.MathUtils.damp(pGroup.rotation.y, Math.atan2(_dir.x, _dir.z), 9, delta);
        animateCharacterWalk(city.player, delta, moveRate);
      } else if (moveTargetRef.current) {
        _dir.subVectors(moveTargetRef.current, pGroup.position);
        _dir.y = 0;
        const dist = _dir.length();
        if (dist > 0.14) {
          _dir.normalize();
          const moveRate = WALK_SPEED_VALUES[speedModeRef.current];
          const step = Math.min(dist, delta * moveRate);
          const nextPos = resolveCollisions(
            {
              x: pGroup.position.x + _dir.x * step,
              z: pGroup.position.z + _dir.z * step,
            },
            city.colliders,
            0.54
          );
          pGroup.position.x = nextPos.x;
          pGroup.position.z = nextPos.z;
          pGroup.rotation.y = THREE.MathUtils.damp(pGroup.rotation.y, Math.atan2(_dir.x, _dir.z), 9, delta);
          animateCharacterWalk(city.player, delta, moveRate);
        } else {
          moveTargetRef.current = null;
          if (pendingBuildingRef.current) {
            const b = pendingBuildingRef.current;
            pendingBuildingRef.current = null;
            onSelectRef.current(b);
          }
        }
      } else {
        animateCharacterIdle(city.player, elapsed, delta);
      }

      animatePlayerMarker(city.player, elapsed, isFP);

      if (rippleLifeRef.current > 0) {
        rippleLifeRef.current = Math.max(0, rippleLifeRef.current - delta * 1.6);
        const mat = city.ripple.material as THREE.MeshBasicMaterial;
        mat.opacity = rippleLifeRef.current * 0.75;
        const sc = 1 + (1 - rippleLifeRef.current) * 1.6;
        city.ripple.scale.set(sc, sc, 1);
      }

      // Strolling NPCs & Police with solid collision resolution so nobody EVER walks through houses!
      for (const npc of city.npcs) {
        const a = npc.path[npc.seg];
        const b = npc.path[(npc.seg + 1) % npc.path.length];
        const segLen = Math.max(0.5, a.distanceTo(b));
        npc.t += (npc.speed * delta) / segLen;
        if (npc.t >= 1) {
          npc.t = 0;
          npc.seg = (npc.seg + 1) % npc.path.length;
        }
        _target.lerpVectors(a, b, npc.t);
        const safe = resolveCollisions({ x: _target.x, z: _target.z }, city.colliders, 0.52);
        npc.char.group.position.set(safe.x, 0, safe.z);
        npc.char.group.rotation.y = THREE.MathUtils.damp(
          npc.char.group.rotation.y,
          Math.atan2(b.x - a.x, b.z - a.z),
          8,
          delta
        );
        animateCharacterWalk(npc.char, delta, npc.speed);
      }

      // Dispatched Royal Police Officer approaches player, assists ~9s, then retires cleanly back to station!
      if (policePhaseRef.current !== 'hidden') {
        const pol = city.dispatchedPolice;
        if (policePhaseRef.current === 'retiring') {
          _dir.subVectors(policeSpawnRef.current, pol.group.position);
          _dir.y = 0;
          const rDist = _dir.length();
          if (rDist > 0.45) {
            _dir.normalize();
            const step = Math.min(rDist, delta * 2.8);
            const safeR = resolveCollisions(
              { x: pol.group.position.x + _dir.x * step, z: pol.group.position.z + _dir.z * step },
              city.colliders,
              0.52
            );
            pol.group.position.set(safeR.x, 0, safeR.z);
            pol.group.rotation.y = THREE.MathUtils.damp(
              pol.group.rotation.y,
              Math.atan2(_dir.x, _dir.z),
              10,
              delta
            );
            animateCharacterWalk(pol, delta, 2.8);
          } else {
            pol.group.visible = false;
            policePhaseRef.current = 'hidden';
          }
        } else {
          _dir.subVectors(pGroup.position, pol.group.position);
          _dir.y = 0;
          const pDist = _dir.length();
          if (policePhaseRef.current === 'approaching' && pDist > 1.7) {
            _dir.normalize();
            const step = Math.min(pDist - 1.4, delta * 2.9);
            const safeP = resolveCollisions(
              { x: pol.group.position.x + _dir.x * step, z: pol.group.position.z + _dir.z * step },
              city.colliders,
              0.52
            );
            pol.group.position.set(safeP.x, 0, safeP.z);
            pol.group.rotation.y = THREE.MathUtils.damp(
              pol.group.rotation.y,
              Math.atan2(_dir.x, _dir.z),
              10,
              delta
            );
            animateCharacterWalk(pol, delta, 2.9);
          } else {
            policePhaseRef.current = 'assisting';
            policeTimerRef.current += delta;
            pol.group.rotation.y = THREE.MathUtils.damp(
              pol.group.rotation.y,
              Math.atan2(pGroup.position.x - pol.group.position.x, pGroup.position.z - pol.group.position.z),
              8,
              delta
            );
            animateCharacterIdle(pol, elapsed, delta);
            if (policeTimerRef.current >= 9.0) {
              policePhaseRef.current = 'retiring';
            }
          }
        }
      }

      // Helper keeping every car strictly inside its clear asphalt lane (ping-pong with clean 180° turns)
      const driveLane = (t: number, minX: number, maxX: number, speed: number) => {
        const span = maxX - minX;
        const cycle = (t * speed) % (span * 2);
        return cycle <= span
          ? { x: minX + cycle, dir: 0 }
          : { x: maxX - (cycle - span), dir: Math.PI };
      };

      // Ultra-modern vehicles strictly confined to open avenues (zero clipping through Park island or buildings!)
      city.skytrain.position.x = -14 + ((elapsed * 4.5) % 33);

      const tuk = driveLane(elapsed, -13.5, 17.5, 3.0);
      city.tuktuk.group.position.x = tuk.x;
      city.tuktuk.group.position.z = -6.8;
      city.tuktuk.group.rotation.y = tuk.dir;
      city.tuktuk.wheels.forEach((w) => (w.rotation.z -= delta * 12));

      const sed = driveLane(elapsed + 4.5, -13.5, 17.5, 3.4);
      city.sportsSedan.group.position.x = sed.x;
      city.sportsSedan.group.position.z = 9.2;
      city.sportsSedan.group.rotation.y = sed.dir;
      city.sportsSedan.wheels.forEach((w) => (w.rotation.z -= delta * 14));

      // Luxury SUV stays strictly east of the central Park island (asphalt starts at x = 3.4)
      const suv = driveLane(elapsed + 1.2, 5.4, 17.6, 2.5);
      city.luxurySuv.group.position.x = suv.x;
      city.luxurySuv.group.position.z = 2.2;
      city.luxurySuv.group.rotation.y = suv.dir;
      city.luxurySuv.wheels.forEach((w) => (w.rotation.z -= delta * 10));

      const polCar = driveLane(elapsed + 2.4, -11.5, 16.2, 3.6);
      city.policeSuv.group.position.x = polCar.x;
      city.policeSuv.group.position.z = 14.8;
      city.policeSuv.group.rotation.y = polCar.dir;
      city.policeSuv.wheels.forEach((w) => (w.rotation.z -= delta * 14));
      // Strobe Royal Police red/blue LED roof lightbar (faster while actively responding!)
      const strobeFreq =
        policePhaseRef.current === 'approaching' || policePhaseRef.current === 'assisting' ? 16 : 6;
      const strobeOn = Math.sin(elapsed * strobeFreq) > 0;
      city.policeSuv.lightBlueMat.emissiveIntensity = strobeOn ? 2.4 : 0.2;
      city.policeSuv.lightRedMat.emissiveIntensity = strobeOn ? 0.2 : 2.4;

      city.boat.position.z = -16 + ((elapsed * 1.8) % 32);

      // Clean camera mode transitions (1ª vista eye-level <-> 3ª vista following player, never snapping to park!)
      if (isFP && !prevIsFPRef.current) {
        fpYawRef.current = pGroup.rotation.y + Math.PI;
        fpPitchRef.current = 0.0;
        controls.enabled = false;
        city.player.group.visible = false;
        camera.rotation.order = 'YXZ';
      } else if (!isFP && prevIsFPRef.current) {
        city.player.group.visible = true;
        city.player.headGroup.visible = true;
        camera.rotation.order = 'XYZ';
        controls.enabled = true;
        const backX = -Math.sin(pGroup.rotation.y);
        const backZ = -Math.cos(pGroup.rotation.y);
        controls.target.set(pGroup.position.x, 1.05, pGroup.position.z);
        camera.position.set(
          THREE.MathUtils.clamp(pGroup.position.x + backX * 15, -24, 28),
          10.5,
          THREE.MathUtils.clamp(pGroup.position.z + backZ * 15, -22, 28)
        );
        controls.update();
      }
      prevIsFPRef.current = isFP;

      if (isFP) {
        controls.enabled = false;
        city.player.group.visible = false;
        if (!moveTargetRef.current) {
          pGroup.rotation.y = fpYawRef.current + Math.PI;
        }
        const lookX = -Math.sin(fpYawRef.current);
        const lookZ = -Math.cos(fpYawRef.current);
        camera.position.set(
          pGroup.position.x + lookX * 0.16,
          1.64,
          pGroup.position.z + lookZ * 0.16
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.y = fpYawRef.current;
        camera.rotation.x = fpPitchRef.current;
        camera.rotation.z = 0;
      } else {
        controls.enabled = true;
        city.player.group.visible = true;
        city.player.headGroup.visible = true;
        controls.update();
        if (camera.position.y < 1.35) camera.position.y = 1.35;
        if (controls.target.y < 0.4) controls.target.y = 0.4;
        const safeCam = clampCameraOutsideColliders(camera.position, controls.target, city.colliders, 0.45);
        camera.position.set(safeCam.x, safeCam.y, safeCam.z);
      }

      renderer.render(scene, camera);
      updateLabelPositions();

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      alive = false;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      skyRig.dispose();
      city.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#E4F0F2] p-6 text-center">
        <p className="text-base font-semibold text-slate-900">
          Tu navegador no pudo iniciar el modo 3D.
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Puedes acceder a todas las secciones desde la barra inferior.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="h-full w-full touch-none" />

      <SceneControlsHUD
        cameraMode={cameraMode}
        onToggleCameraMode={() => setCameraMode((m) => (m === 'orbit' ? 'first' : 'orbit'))}
        onJoystickMove={(x, y) => {
          joystickRef.current = { x, y };
        }}
        speedMode={speedMode}
        onChangeSpeedMode={setSpeedMode}
      />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {CITY_BUILDINGS.map((meta) => (
          <button
            key={meta.id}
            ref={(el) => {
              if (el) labelElsRef.current.set(meta.id, el);
              else labelElsRef.current.delete(meta.id);
            }}
            type="button"
            onClick={() => {
              moveTargetRef.current = new THREE.Vector3(
                meta.position.x,
                0,
                Math.min(11.5, meta.position.z + meta.footprint.d * 0.5 + 1.05)
              );
              pendingBuildingRef.current = null;
              rippleLifeRef.current = 1.0;
              handlesRef.current?.ripple.position.set(
                moveTargetRef.current.x,
                0.11,
                moveTargetRef.current.z
              );
              onSelectBuilding(meta);
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className={`pointer-events-auto absolute top-0 left-0 rounded-full px-2.5 py-1 text-[10.5px] font-semibold shadow-[0_3px_10px_rgba(15,42,52,0.16)] ring-1 transition-colors whitespace-nowrap ${
              meta.id === 'park'
                ? 'bg-[#0B6E69] text-white ring-white/80 hover:bg-[#085753]'
                : meta.id === 'police'
                  ? 'bg-[#1E3A5F] text-white ring-white/80 hover:bg-[#152B47]'
                  : 'bg-white/92 text-slate-800 ring-slate-900/8 hover:bg-[#0B6E69] hover:text-white'
            }`}
          >
            {meta.shortLabel}
          </button>
        ))}
      </div>
    </div>
  );
};
