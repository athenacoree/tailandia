import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Coins, Sparkles, X } from 'lucide-react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PARK_SPOTS } from '../data/parkMeta';
import { formatBaht } from '../hooks/useGameStore';
import { buildParkScene, ParkHandles } from '../three/parkBuilder';
import { CharacterAppearance, ParkSpotId, ParkSpotMeta } from '../types/game';

interface ParkScene3DProps {
  appearance: CharacterAppearance;
  lightingMood: 'day' | 'dusk' | 'night';
  baht: number;
  onPerformSpot: (spot: ParkSpotMeta) => void;
  onExitPark: () => void;
}

const _vec3 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mouse = new THREE.Vector2();

export const ParkScene3D: React.FC<ParkScene3DProps> = ({
  appearance,
  lightingMood,
  baht,
  onPerformSpot,
  onExitPark,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<ParkHandles | null>(null);
  const lightingMoodRef = useRef<'day' | 'dusk' | 'night'>(lightingMood);
  const onExitRef = useRef(onExitPark);
  const moveTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 9.2));
  const pendingSpotRef = useRef<ParkSpotMeta | null>(null);
  const rippleLifeRef = useRef(0);
  const labelElsRef = useRef<Map<ParkSpotId, HTMLButtonElement>>(new Map());
  const [selectedSpot, setSelectedSpot] = useState<ParkSpotMeta | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  lightingMoodRef.current = lightingMood;
  onExitRef.current = onExitPark;

  useEffect(() => {
    handlesRef.current?.updatePlayerAppearance(appearance);
  }, [appearance]);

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
    const skyDay = new THREE.Color('#DDF3EC');
    const skyDusk = new THREE.Color('#E8CBB4');
    const skyNight = new THREE.Color('#192B36');
    const startSky =
      lightingMoodRef.current === 'night'
        ? skyNight
        : lightingMoodRef.current === 'dusk'
          ? skyDusk
          : skyDay;
    scene.background = startSky.clone();
    scene.fog = new THREE.Fog(scene.background.getHex(), 32, 74);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      150
    );
    camera.position.set(0, 22, 32);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.2, 0.2);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 52;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.update();

    const hemi = new THREE.HemisphereLight('#EBFBF5', '#7EA386', 1.15);
    scene.add(hemi);

    const keySun = new THREE.DirectionalLight('#FFF3DC', 2.0);
    keySun.position.set(18, 30, 16);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.set(1024, 1024);
    keySun.shadow.camera.left = -22;
    keySun.shadow.camera.right = 22;
    keySun.shadow.camera.top = 22;
    keySun.shadow.camera.bottom = -22;
    keySun.shadow.bias = -0.0005;
    keySun.shadow.normalBias = 0.025;
    scene.add(keySun);

    const rim = new THREE.DirectionalLight('#A6E8D8', 0.65);
    rim.position.set(-18, 14, -20);
    scene.add(rim);

    const park = buildParkScene(appearance);
    handlesRef.current = park;
    scene.add(park.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    const clickableSpots = Array.from(park.spotTargets.values());

    const focusSpot = (meta: ParkSpotMeta, openImmediately = false) => {
      const standZ =
        meta.id === 'fountain'
          ? 3.8
          : meta.id === 'exit_gate'
            ? 10.2
            : Math.min(11.6, meta.position.z + meta.footprint.d * 0.5 + 1.0);
      moveTargetRef.current.set(meta.position.x, 0, standZ);
      rippleLifeRef.current = 1.0;
      park.ripple.position.set(moveTargetRef.current.x, 0.09, moveTargetRef.current.z);
      if (openImmediately) {
        if (meta.id === 'exit_gate') onExitRef.current();
        else setSelectedSpot(meta);
        pendingSpotRef.current = null;
      } else {
        pendingSpotRef.current = meta;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouse, camera);

      const hits = raycaster.intersectObjects(clickableSpots, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.spotId) obj = obj.parent;
        const sId = obj?.userData.spotId as ParkSpotId | undefined;
        if (sId) {
          const meta = PARK_SPOTS.find((s) => s.id === sId);
          if (meta) {
            focusSpot(meta, false);
            return;
          }
        }
      }

      const groundHits = raycaster.intersectObject(park.groundMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const cx = THREE.MathUtils.clamp(pt.x, -12.6, 12.6);
        const cz = THREE.MathUtils.clamp(pt.z, -12.0, 12.2);
        moveTargetRef.current.set(cx, 0, cz);
        pendingSpotRef.current = null;
        setSelectedSpot(null);
        rippleLifeRef.current = 1.0;
        park.ripple.position.set(cx, 0.09, cz);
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
      for (const meta of PARK_SPOTS) {
        const el = labelElsRef.current.get(meta.id);
        if (!el) continue;
        _vec3.set(meta.position.x, meta.footprint.h + 0.75, meta.position.z);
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
      const targetHemi = mood === 'night' ? 0.5 : mood === 'dusk' ? 0.88 : 1.15;
      keySun.intensity = THREE.MathUtils.damp(keySun.intensity, targetSun, 3, delta);
      hemi.intensity = THREE.MathUtils.damp(hemi.intensity, targetHemi, 3, delta);

      // Player walking kinematics
      const pGroup = park.player.group;
      _dir.subVectors(moveTargetRef.current, pGroup.position);
      _dir.y = 0;
      const dist = _dir.length();
      if (dist > 0.14) {
        _dir.normalize();
        const step = Math.min(dist, delta * 5.2);
        pGroup.position.addScaledVector(_dir, step);
        pGroup.rotation.y = THREE.MathUtils.damp(
          pGroup.rotation.y,
          Math.atan2(_dir.x, _dir.z),
          12,
          delta
        );
        const swing = Math.sin(elapsed * 13) * 0.55;
        park.player.leftLeg.rotation.x = swing;
        park.player.rightLeg.rotation.x = -swing;
        park.player.leftArm.rotation.x = -swing * 0.7;
        park.player.rightArm.rotation.x = swing * 0.7;
        park.player.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 13)) * 0.06;
      } else {
        park.player.leftLeg.rotation.x = THREE.MathUtils.damp(park.player.leftLeg.rotation.x, 0, 10, delta);
        park.player.rightLeg.rotation.x = THREE.MathUtils.damp(park.player.rightLeg.rotation.x, 0, 10, delta);
        park.player.leftArm.rotation.x = THREE.MathUtils.damp(park.player.leftArm.rotation.x, 0, 10, delta);
        park.player.rightArm.rotation.x = THREE.MathUtils.damp(park.player.rightArm.rotation.x, 0, 10, delta);
        park.player.bodyGroup.position.y = Math.sin(elapsed * 2.5) * 0.018;
        if (pendingSpotRef.current) {
          const s = pendingSpotRef.current;
          pendingSpotRef.current = null;
          if (s.id === 'exit_gate') onExitRef.current();
          else setSelectedSpot(s);
        }
      }

      if (rippleLifeRef.current > 0) {
        rippleLifeRef.current = Math.max(0, rippleLifeRef.current - delta * 1.6);
        (park.ripple.material as THREE.MeshBasicMaterial).opacity = rippleLifeRef.current * 0.75;
        const sc = 1 + (1 - rippleLifeRef.current) * 1.5;
        park.ripple.scale.set(sc, sc, 1);
      }

      // Animate Ferris wheel & keep gondolas upright
      park.ferrisWheelRotor.rotation.z += delta * 0.34;
      for (const pod of park.ferrisGondolas) {
        pod.rotation.z = -park.ferrisWheelRotor.rotation.z;
      }

      // Animate Carousel & bobbing horses
      park.carouselPlatform.rotation.y += delta * 0.68;
      park.carouselHorses.forEach((h, i) => {
        h.position.y = 1.05 + Math.sin(elapsed * 3.4 + i * 1.1) * 0.22;
      });

      // Animate Swan boats gliding in gentle oval loop around lake
      park.swanBoats.forEach((boat, i) => {
        const angle = elapsed * 0.48 + i * Math.PI;
        const rx = 2.05;
        const rz = 1.65;
        boat.position.set(Math.cos(angle) * rx, 0.12, Math.sin(angle) * rz);
        boat.rotation.y = Math.atan2(-Math.sin(angle) * rx, Math.cos(angle) * rz);
      });

      // Animate Lotus fountain jets pulsing gently
      park.fountainJets.forEach((jet, i) => {
        const wave = 0.84 + Math.sin(elapsed * 4.5 + i * 0.8) * 0.18;
        jet.scale.y = wave;
      });

      // Animate glowing butterflies fluttering gracefully around the central fountain
      park.butterflies.forEach((bf, i) => {
        const a = elapsed * (0.9 + (i % 3) * 0.22) + i * 1.05;
        const r = 1.9 + (i % 2) * 1.15;
        bf.position.set(
          Math.cos(a) * r,
          1.65 + Math.sin(elapsed * 3.8 + i) * 0.35,
          Math.sin(a) * r
        );
        bf.rotation.y = -a;
        bf.rotation.z = Math.sin(elapsed * 14 + i) * 0.45;
      });

      // Strolling park visitors
      for (const npc of park.npcs) {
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
      park.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#DDF3EC] p-6 text-center">
        <p className="text-base font-semibold text-slate-900">
          No se pudo abrir la sala 3D del parque.
        </p>
        <button
          type="button"
          onClick={onExitPark}
          className="mt-4 rounded-full bg-[#0B6E69] px-5 py-2 text-xs font-semibold text-white"
        >
          Volver a la ciudad
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Crisp exit-park button at top-left (no backdrop-filter over WebGL) */}
      <div className="fixed top-16 left-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={onExitPark}
          className="nav-pill-glass tap-spring inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-slate-900 hover:bg-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#0B6E69]" />
          <span>Volver a la ciudad</span>
        </button>
      </div>

      {/* Projected attraction & stall labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {PARK_SPOTS.map((meta) => (
          <button
            key={meta.id}
            ref={(el) => {
              if (el) labelElsRef.current.set(meta.id, el);
              else labelElsRef.current.delete(meta.id);
            }}
            type="button"
            onClick={() => {
              if (meta.id === 'exit_gate') {
                onExitPark();
                return;
              }
              const standZ =
                meta.id === 'fountain'
                  ? 3.8
                  : Math.min(11.6, meta.position.z + meta.footprint.d * 0.5 + 1.0);
              moveTargetRef.current.set(meta.position.x, 0, standZ);
              rippleLifeRef.current = 1.0;
              handlesRef.current?.ripple.position.set(
                moveTargetRef.current.x,
                0.09,
                moveTargetRef.current.z
              );
              setSelectedSpot(meta);
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className={`pointer-events-auto absolute top-0 left-0 rounded-full px-2.5 py-1 text-[10.5px] font-semibold shadow-[0_3px_10px_rgba(15,42,52,0.16)] ring-1 transition-colors whitespace-nowrap ${
              meta.id === 'exit_gate'
                ? 'bg-[#C88A1E] text-white ring-white/80'
                : 'bg-white/92 text-slate-800 ring-slate-900/8 hover:bg-[#0B6E69] hover:text-white'
            }`}
          >
            {meta.shortLabel}
          </button>
        ))}
      </div>

      {/* Compact translucent action card when tapping a park ride, fountain, or stall */}
      {selectedSpot && (
        <div className="fixed bottom-20 left-1/2 z-30 w-[min(92vw,340px)] -translate-x-1/2">
          <div className="anim-sheet nav-pill-glass rounded-3xl p-4 text-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#0B6E69] uppercase tracking-wide">
                  Parque Lumpini · Sala 3D
                </div>
                <h3 className="truncate text-sm font-bold text-slate-900">{selectedSpot.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpot(null)}
                aria-label="Cerrar tarjeta"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/75 text-slate-600 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {selectedSpot.description}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-700">
              {selectedSpot.sanuk ? (
                <span className="rounded-full bg-white/75 px-2 py-0.5">
                  +{selectedSpot.sanuk} ánimo
                </span>
              ) : null}
              {selectedSpot.energy ? (
                <span className="rounded-full bg-white/75 px-2 py-0.5">
                  {selectedSpot.energy > 0 ? `+${selectedSpot.energy}` : selectedSpot.energy} energía
                </span>
              ) : null}
              {selectedSpot.health ? (
                <span className="rounded-full bg-white/75 px-2 py-0.5">
                  +{selectedSpot.health} salud
                </span>
              ) : null}
              {selectedSpot.karma ? (
                <span className="rounded-full bg-white/75 px-2 py-0.5">
                  +{selectedSpot.karma} karma
                </span>
              ) : null}
              {selectedSpot.reputation ? (
                <span className="rounded-full bg-white/75 px-2 py-0.5">
                  +{selectedSpot.reputation} rep
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                onPerformSpot(selectedSpot);
              }}
              disabled={selectedSpot.cost > baht}
              className="tap-spring mt-3.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0B6E69] px-4 text-xs font-semibold text-white hover:bg-[#085753] disabled:bg-slate-300 disabled:text-slate-600"
            >
              {selectedSpot.cost > 0 ? (
                <Coins className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {selectedSpot.actionLabel}
                {selectedSpot.cost > 0 ? ` · ${formatBaht(selectedSpot.cost)}` : ' · Gratis'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ParkScene3D;
