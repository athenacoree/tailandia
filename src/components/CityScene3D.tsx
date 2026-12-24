import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CITY_BUILDINGS } from '../data/worldMeta';
import { buildMiniCity, CityHandles } from '../three/cityBuilder';
import { CharacterAppearance, CityBuildingId, CityBuildingMeta } from '../types/game';

interface CityScene3DProps {
  appearance: CharacterAppearance;
  lightingMood: 'day' | 'dusk' | 'night';
  onSelectBuilding: (building: CityBuildingMeta) => void;
  focusBuildingId?: CityBuildingId | null;
}

const _vec3 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mouse = new THREE.Vector2();

export const CityScene3D: React.FC<CityScene3DProps> = ({
  appearance,
  lightingMood,
  onSelectBuilding,
  focusBuildingId,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<CityHandles | null>(null);
  const onSelectRef = useRef(onSelectBuilding);
  const lightingMoodRef = useRef<'day' | 'dusk' | 'night'>(lightingMood);
  const moveTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(-8.6, 0, 2.2));
  const pendingBuildingRef = useRef<CityBuildingMeta | null>(null);
  const rippleLifeRef = useRef(0);
  const labelElsRef = useRef<Map<CityBuildingId, HTMLButtonElement>>(new Map());
  const [webglFailed, setWebglFailed] = useState(false);

  onSelectRef.current = onSelectBuilding;
  lightingMoodRef.current = lightingMood;

  // Live outfit/gender/accessory update without rebuilding the 3D scene
  useEffect(() => {
    handlesRef.current?.updatePlayerAppearance(appearance);
  }, [appearance]);

  // Move player when external shortcut focuses a building
  useEffect(() => {
    if (!focusBuildingId || !handlesRef.current) return;
    const meta = CITY_BUILDINGS.find((b) => b.id === focusBuildingId);
    if (!meta) return;
    moveTargetRef.current.set(meta.position.x, 0, meta.position.z + meta.footprint.d * 0.5 + 1.0);
    rippleLifeRef.current = 1.0;
    handlesRef.current.ripple.position.set(moveTargetRef.current.x, 0.11, moveTargetRef.current.z);
  }, [focusBuildingId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL strictly for rendering cost (never alters scene content)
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
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const skyDay = new THREE.Color('#DCEFF2');
    const skyDusk = new THREE.Color('#E8CBB4');
    const skyNight = new THREE.Color('#1B2A3E');
    const startSky =
      lightingMoodRef.current === 'night'
        ? skyNight
        : lightingMoodRef.current === 'dusk'
          ? skyDusk
          : skyDay;
    scene.background = startSky.clone();
    scene.fog = new THREE.Fog(scene.background.getHex(), 38, 86);

    // Studio environment map for crisp metallic gold spires & glass windows
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Pulled-back panoramic mini-city camera so the entire town breathes clearly
    const camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      190
    );
    camera.position.set(2.5, 30, 44);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(2.2, 1.0, 1.4);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 14;
    controls.maxDistance = 68;
    controls.minPolarAngle = 0.4;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.update();

    // Balanced warm/cool outdoor studio rig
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

    // Build modular 3D mini-city
    const city = buildMiniCity(appearance);
    handlesRef.current = city;
    scene.add(city.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting tap-to-walk & tap-to-open-building
    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    const clickableBuildings = Array.from(city.buildingTargets.values());

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return; // Dragged camera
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
            moveTargetRef.current.set(
              meta.position.x,
              0,
              Math.min(11.5, meta.position.z + meta.footprint.d * 0.5 + 1.05)
            );
            pendingBuildingRef.current = meta;
            rippleLifeRef.current = 1.0;
            city.ripple.position.set(
              moveTargetRef.current.x,
              0.11,
              moveTargetRef.current.z
            );
            return;
          }
        }
      }

      const groundHits = raycaster.intersectObject(city.groundMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const clampedX = THREE.MathUtils.clamp(pt.x, -15.4, 19.2);
        const clampedZ = THREE.MathUtils.clamp(pt.z, -13.4, 16.8);
        moveTargetRef.current.set(clampedX, 0, clampedZ);
        pendingBuildingRef.current = null;
        rippleLifeRef.current = 1.0;
        city.ripple.position.set(clampedX, 0.11, clampedZ);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Software WebGL safe pacing helper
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
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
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
        const visible = _vec3.z > -1 && _vec3.z < 1 && Math.abs(_vec3.x) < 1.05 && Math.abs(_vec3.y) < 1.05;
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

      // Smooth sky, fog, and sun intensity transitions for day / dusk / night
      const mood = lightingMoodRef.current;
      const desiredSky = mood === 'night' ? skyNight : mood === 'dusk' ? skyDusk : skyDay;
      (scene.background as THREE.Color).lerp(desiredSky, Math.min(1, delta * 2.5));
      (scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
      const targetSun = mood === 'night' ? 0.45 : mood === 'dusk' ? 1.35 : 2.0;
      const targetHemi = mood === 'night' ? 0.48 : mood === 'dusk' ? 0.85 : 1.1;
      keySun.intensity = THREE.MathUtils.damp(keySun.intensity, targetSun, 3, delta);
      hemi.intensity = THREE.MathUtils.damp(hemi.intensity, targetHemi, 3, delta);

      // Move player toward tapped spot with smooth walking kinematics
      const pGroup = city.player.group;
      _dir.subVectors(moveTargetRef.current, pGroup.position);
      _dir.y = 0;
      const dist = _dir.length();
      if (dist > 0.12) {
        _dir.normalize();
        const step = Math.min(dist, delta * 5.2);
        pGroup.position.addScaledVector(_dir, step);
        const targetAngle = Math.atan2(_dir.x, _dir.z);
        pGroup.rotation.y = THREE.MathUtils.damp(pGroup.rotation.y, targetAngle, 12, delta);

        const swing = Math.sin(elapsed * 13) * 0.55;
        city.player.leftLeg.rotation.x = swing;
        city.player.rightLeg.rotation.x = -swing;
        city.player.leftArm.rotation.x = -swing * 0.7;
        city.player.rightArm.rotation.x = swing * 0.7;
        city.player.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 13)) * 0.06;
      } else {
        city.player.leftLeg.rotation.x = THREE.MathUtils.damp(city.player.leftLeg.rotation.x, 0, 10, delta);
        city.player.rightLeg.rotation.x = THREE.MathUtils.damp(city.player.rightLeg.rotation.x, 0, 10, delta);
        city.player.leftArm.rotation.x = THREE.MathUtils.damp(city.player.leftArm.rotation.x, 0, 10, delta);
        city.player.rightArm.rotation.x = THREE.MathUtils.damp(city.player.rightArm.rotation.x, 0, 10, delta);
        city.player.bodyGroup.position.y = Math.sin(elapsed * 2.5) * 0.018;

        if (pendingBuildingRef.current) {
          const b = pendingBuildingRef.current;
          pendingBuildingRef.current = null;
          onSelectRef.current(b);
        }
      }

      // Ground ripple feedback fade
      if (rippleLifeRef.current > 0) {
        rippleLifeRef.current = Math.max(0, rippleLifeRef.current - delta * 1.6);
        const mat = city.ripple.material as THREE.MeshBasicMaterial;
        mat.opacity = rippleLifeRef.current * 0.75;
        const sc = 1 + (1 - rippleLifeRef.current) * 1.6;
        city.ripple.scale.set(sc, sc, 1);
      }

      // Animate strolling NPC citizens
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
        npc.char.group.position.copy(_target);
        npc.char.group.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        const sw = Math.sin(elapsed * 9 + npc.seg) * 0.4;
        npc.char.leftLeg.rotation.x = sw;
        npc.char.rightLeg.rotation.x = -sw;
        npc.char.leftArm.rotation.x = -sw * 0.6;
        npc.char.rightArm.rotation.x = sw * 0.6;
      }

      // Elevated BTS Skytrain glide
      city.skytrain.position.x = -14 + ((elapsed * 4.5) % 33);

      // Cute tuk-tuk cruising along north avenue z = -6.8
      city.tuktuk.position.x = -14 + ((elapsed * 3.1) % 33);
      city.tuktuk.position.z = -6.8;
      city.tuktuk.rotation.y = 0;

      // Local green-and-gold Songthaew cruising along south avenue z = 9.2 (westbound)
      city.songthaew.position.x = 18.5 - ((elapsed * 2.5) % 33);
      city.songthaew.position.z = 9.2;
      city.songthaew.rotation.y = Math.PI;

      // Police patrol car cruising south boulevard z = 14.8
      city.patrolCar.position.x = -12 + ((elapsed * 3.8) % 30);
      city.patrolCar.position.z = 14.8;
      city.patrolCar.rotation.y = 0;

      // Chao Phraya river longtail boat glide
      city.boat.position.z = -16 + ((elapsed * 1.7) % 32);

      controls.update();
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
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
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
      {/* Dedicated isolated WebGL mount div */}
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Crisp minimal projected building tags (no backdrop-filter over WebGL!) */}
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
              moveTargetRef.current.set(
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
