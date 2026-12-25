import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Tv, X } from 'lucide-react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  animateCharacterIdle,
  animateCharacterWalk,
  animatePlayerMarker,
} from '../three/characterBuilder';
import { resolveCollisions } from '../three/collision';
import {
  buildHomeInterior,
  HOME_ROOMS,
  HomeInteriorHandles,
  HomeRoomId,
  INTERIOR_ARTWORKS,
  InteriorArtworkMeta,
  InteriorKind,
} from '../three/homeInteriorBuilder';
import { CharacterAppearance } from '../types/game';
import {
  CameraMode,
  SceneControlsHUD,
  WALK_SPEED_VALUES,
  WalkSpeedMode,
} from './SceneControlsHUD';
import { YouTubeTvModal } from './YouTubeModal';

interface HomeInteriorScene3DProps {
  kind: InteriorKind;
  title: string;
  appearance: CharacterAppearance;
  holdingPhone?: boolean;
  onExitHome: () => void;
}

const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mouse = new THREE.Vector2();

export const HomeInteriorScene3D: React.FC<HomeInteriorScene3DProps> = ({
  kind,
  title,
  appearance,
  holdingPhone = false,
  onExitHome,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<HomeInteriorHandles | null>(null);
  const cameraModeRef = useRef<CameraMode>('orbit');
  const speedModeRef = useRef<WalkSpeedMode>('fast');
  const holdingPhoneRef = useRef(holdingPhone);
  const onExitRef = useRef(onExitHome);
  const joystickRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Record<string, boolean>>({});
  const moveTargetRef = useRef<THREE.Vector3 | null>(null);
  const fpYawRef = useRef(0);
  const fpPitchRef = useRef(0.0);
  const prevIsFPRef = useRef(false);

  const [activeRoom, setActiveRoom] = useState<HomeRoomId>('sala');
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [speedMode, setSpeedMode] = useState<WalkSpeedMode>('fast');
  const [tvOpen, setTvOpen] = useState(false);
  const [activeArt, setActiveArt] = useState<InteriorArtworkMeta | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  cameraModeRef.current = cameraMode;
  speedModeRef.current = speedMode;
  holdingPhoneRef.current = holdingPhone;
  onExitRef.current = onExitHome;

  const currentRoomMeta = HOME_ROOMS.find((r) => r.id === activeRoom) ?? HOME_ROOMS[0];

  useEffect(() => {
    handlesRef.current?.updatePlayerAppearance(appearance);
  }, [appearance]);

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

  // Rebuilds strictly ONE isolated room per switch (previous room is completely disposed!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    moveTargetRef.current = null;
    fpYawRef.current = 0;
    fpPitchRef.current = 0.0;
    prevIsFPRef.current = false;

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
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.dataset.active3d = 'true';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(kind === 'condo' ? '#E2E8F0' : '#F3EDE1');

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const interior = buildHomeInterior(kind, activeRoom, appearance);
    handlesRef.current = interior;
    scene.add(interior.root);

    // Subtle tap ripple ring on floor
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.28, 24),
      new THREE.MeshBasicMaterial({
        color: '#10B981',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.035;
    scene.add(ripple);
    let rippleLife = 0;

    const camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.12,
      40
    );
    camera.position.set(0, 2.75, interior.bounds.maxZ - 0.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.35, -0.6);
    controls.enableDamping = !isSoftwareGl;
    controls.minDistance = 1.8;
    controls.maxDistance = 7.4;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.update();

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#B5A996', 1.35);
    const key = new THREE.DirectionalLight('#FFF6E5', 1.65);
    key.position.set(4, 7, 4);
    key.castShadow = !isSoftwareGl;
    const fill = new THREE.DirectionalLight('#BAE6FD', 0.65);
    fill.position.set(-4, 3.5, 2);
    scene.add(hemi, key, fill);

    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let lookDragging = false;
    let lastLook = { x: 0, y: 0 };

    const clickable: THREE.Object3D[] = [
      ...interior.doorTargets.map((d) => d.mesh),
      ...Array.from(interior.artworkTargets.values()),
    ];
    if (interior.tvHitMesh) clickable.push(interior.tvHitMesh);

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
      fpPitchRef.current = THREE.MathUtils.clamp(fpPitchRef.current - dy * 0.0045, -0.35, 0.58);
    };
    const onPointerUp = (e: PointerEvent) => {
      lookDragging = false;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouse, camera);

      const hits = raycaster.intersectObjects(clickable, true);
      if (hits.length > 0) {
        const obj = hits[0].object;
        if (obj.userData.interact === 'tv') {
          setTvOpen(true);
          return;
        }
        if (obj.userData.doorTarget) {
          const target = obj.userData.doorTarget as HomeRoomId | 'exit';
          if (target === 'exit') onExitRef.current();
          else setActiveRoom(target);
          return;
        }
        if (obj.userData.artId) {
          const found = INTERIOR_ARTWORKS.find((a) => a.id === obj.userData.artId);
          if (found) setActiveArt(found);
          return;
        }
      }

      // Tap ANY floor spot to walk smoothly — WORKS in BOTH 1st-person AND 3rd-person!
      const floorHits = raycaster.intersectObject(interior.groundMesh, false);
      if (floorHits.length > 0) {
        const pt = floorHits[0].point;
        const b = interior.bounds;
        const tx = THREE.MathUtils.clamp(pt.x, b.minX + 0.15, b.maxX - 0.15);
        const tz = THREE.MathUtils.clamp(pt.z, b.minZ + 0.15, b.maxZ - 0.15);
        moveTargetRef.current = new THREE.Vector3(tx, 0, tz);
        ripple.position.set(tx, 0.035, tz);
        rippleLife = 1.0;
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

    function tick() {
      if (!alive) return;
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += delta;

      const pGroup = interior.player.group;
      const isFP = cameraModeRef.current === 'first';
      const moveRate = WALK_SPEED_VALUES[speedModeRef.current];
      interior.player.holdingPhone = holdingPhoneRef.current;

      const keys = keysRef.current;
      const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      const ix = THREE.MathUtils.clamp(kx + joystickRef.current.x, -1, 1);
      const iy = THREE.MathUtils.clamp(ky + joystickRef.current.y, -1, 1);

      if (Math.hypot(ix, iy) > 0.08) {
        moveTargetRef.current = null;
        const step = moveRate * delta;
        if (isFP) {
          _fwd.set(-Math.sin(fpYawRef.current), 0, -Math.cos(fpYawRef.current));
          _right.set(Math.cos(fpYawRef.current), 0, -Math.sin(fpYawRef.current));
        } else {
          camera.getWorldDirection(_fwd);
          _fwd.y = 0;
          _fwd.normalize();
          _right.crossVectors(_fwd, THREE.Object3D.DEFAULT_UP).normalize();
        }
        _dir.set(0, 0, 0).addScaledVector(_fwd, -iy).addScaledVector(_right, ix).normalize();
        const safe = resolveCollisions(
          { x: pGroup.position.x + _dir.x * step, z: pGroup.position.z + _dir.z * step },
          interior.colliders,
          0.46
        );
        pGroup.position.x = safe.x;
        pGroup.position.z = safe.z;
        pGroup.rotation.y = THREE.MathUtils.damp(
          pGroup.rotation.y,
          Math.atan2(_dir.x, _dir.z),
          9,
          delta
        );
        animateCharacterWalk(interior.player, delta, moveRate);
      } else if (moveTargetRef.current) {
        _dir.subVectors(moveTargetRef.current, pGroup.position);
        _dir.y = 0;
        const dist = _dir.length();
        if (dist > 0.14) {
          _dir.normalize();
          const step = Math.min(dist, delta * moveRate);
          const safe = resolveCollisions(
            { x: pGroup.position.x + _dir.x * step, z: pGroup.position.z + _dir.z * step },
            interior.colliders,
            0.46
          );
          pGroup.position.x = safe.x;
          pGroup.position.z = safe.z;
          pGroup.rotation.y = THREE.MathUtils.damp(
            pGroup.rotation.y,
            Math.atan2(_dir.x, _dir.z),
            9,
            delta
          );
          animateCharacterWalk(interior.player, delta, moveRate);
        } else {
          moveTargetRef.current = null;
        }
      } else {
        animateCharacterIdle(interior.player, elapsed, delta);
      }

      // Animate overhead player identity diamond (hidden in 1st-person)
      animatePlayerMarker(interior.player, elapsed, isFP);

      if (rippleLife > 0) {
        rippleLife = Math.max(0, rippleLife - delta * 1.8);
        (ripple.material as THREE.MeshBasicMaterial).opacity = rippleLife * 0.78;
        const sc = 1 + (1 - rippleLife) * 1.4;
        ripple.scale.set(sc, sc, 1);
      }

      // STRICT interior wall/ceiling containment: camera can NEVER see through or outside walls!
      const b = interior.bounds;
      if (isFP && !prevIsFPRef.current) {
        fpYawRef.current = pGroup.rotation.y + Math.PI;
        fpPitchRef.current = 0.0;
        controls.enabled = false;
        interior.player.group.visible = false;
        camera.rotation.order = 'YXZ';
      } else if (!isFP && prevIsFPRef.current) {
        interior.player.group.visible = true;
        interior.player.headGroup.visible = true;
        camera.rotation.order = 'XYZ';
        controls.enabled = true;
        const backX = -Math.sin(pGroup.rotation.y);
        const backZ = -Math.cos(pGroup.rotation.y);
        controls.target.set(
          THREE.MathUtils.clamp(pGroup.position.x, b.minX + 0.4, b.maxX - 0.4),
          1.2,
          THREE.MathUtils.clamp(pGroup.position.z, b.minZ + 0.4, b.maxZ - 0.4)
        );
        camera.position.set(
          THREE.MathUtils.clamp(pGroup.position.x + backX * 3.1, b.minX, b.maxX),
          Math.min(b.wallH - 0.4, 2.45),
          THREE.MathUtils.clamp(pGroup.position.z + backZ * 3.1, b.minZ, b.maxZ)
        );
        controls.update();
      }
      prevIsFPRef.current = isFP;

      if (isFP) {
        controls.enabled = false;
        interior.player.group.visible = false;
        if (!moveTargetRef.current) {
          pGroup.rotation.y = fpYawRef.current + Math.PI;
        }
        const lookX = -Math.sin(fpYawRef.current);
        const lookZ = -Math.cos(fpYawRef.current);
        const eyeX = THREE.MathUtils.clamp(pGroup.position.x + lookX * 0.14, b.minX + 0.12, b.maxX - 0.12);
        const eyeZ = THREE.MathUtils.clamp(pGroup.position.z + lookZ * 0.14, b.minZ + 0.12, b.maxZ - 0.12);
        camera.position.set(eyeX, 1.62, eyeZ);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = fpYawRef.current;
        camera.rotation.x = fpPitchRef.current;
        camera.rotation.z = 0;
      } else {
        controls.enabled = true;
        interior.player.group.visible = true;
        interior.player.headGroup.visible = true;
        controls.update();
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, b.minX, b.maxX);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, b.minZ, b.maxZ);
        camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.15, b.wallH - 0.35);
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, b.minX + 0.4, b.maxX - 0.4);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, b.minZ + 0.4, b.maxZ - 0.4);
        controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.55, 2.5);
      }

      renderer.render(scene, camera);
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
      ripple.geometry.dispose();
      (ripple.material as THREE.Material).dispose();
      controls.dispose();
      interior.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, [kind, activeRoom]);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#F3EDE1] p-6 text-center">
        <p className="text-sm font-semibold text-slate-900">No se pudo abrir el interior 3D.</p>
        <button
          type="button"
          onClick={onExitHome}
          className="mt-4 rounded-full bg-[#0B6E69] px-5 py-2 text-xs font-semibold text-white"
        >
          Salir a la ciudad
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Top-left actions: Exit to City + Smart TV YouTube (when in Sala) + Independent Room Switcher */}
      <div className="fixed top-16 left-4 z-20 flex flex-col items-start gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExitHome}
            className="nav-pill-glass tap-spring inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-slate-900 hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#0B6E69]" />
            <span>Ciudad</span>
          </button>
          {activeRoom === 'sala' && (
            <button
              type="button"
              onClick={() => setTvOpen(true)}
              className="tap-spring inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-xs font-semibold text-white shadow-md hover:bg-red-500"
            >
              <Tv className="h-3.5 w-3.5" />
              <span>Ver TV</span>
            </button>
          )}
        </div>

        {/* Strictly mutually exclusive rooms: Sala, Cuarto, Cocina, Comedor, Baño */}
        <div
          className="nav-pill-glass flex max-w-[calc(100vw-2rem)] items-center gap-0.5 overflow-x-auto rounded-full p-1"
          role="tablist"
          aria-label="Habitaciones de la casa"
        >
          {HOME_ROOMS.map((room) => {
            const active = activeRoom === room.id;
            return (
              <button
                key={room.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveRoom(room.id)}
                className={`tap-spring shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  active ? 'bg-[#0B6E69] text-white shadow-sm' : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                {room.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle room title hint */}
      <div className="pointer-events-none fixed bottom-20 left-4 z-20 hidden rounded-full bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm sm:block">
        {title} · {currentRoomMeta.label} ({currentRoomMeta.subtitle})
      </div>

      <SceneControlsHUD
        cameraMode={cameraMode}
        onToggleCameraMode={() => setCameraMode((m) => (m === 'orbit' ? 'first' : 'orbit'))}
        onJoystickMove={(x, y) => {
          joystickRef.current = { x, y };
        }}
        speedMode={speedMode}
        onChangeSpeedMode={setSpeedMode}
      />

      {/* Artwork detail card */}
      {activeArt && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setActiveArt(null)}
        >
          <div
            className="anim-sheet w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeArt.imageUrl}
              alt={activeArt.title}
              className="h-72 w-full object-cover"
            />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{activeArt.title}</h3>
                  <p className="text-xs font-medium text-[#0B6E69]">{activeArt.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveArt(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-700"
                  aria-label="Cerrar cuadro"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600">{activeArt.subtitle}</p>
            </div>
          </div>
        </div>
      )}

      {/* Working YouTube Smart TV Modal */}
      {tvOpen && <YouTubeTvModal title={`Smart TV · ${title}`} onClose={() => setTvOpen(false)} />}
    </div>
  );
};

export default HomeInteriorScene3D;
