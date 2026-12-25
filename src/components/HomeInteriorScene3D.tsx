import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Tv, X } from 'lucide-react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { animateCharacterIdle, animateCharacterWalk } from '../three/characterBuilder';
import { resolveCollisions } from '../three/collision';
import {
  buildHomeInterior,
  HomeInteriorHandles,
  INTERIOR_ARTWORKS,
  InteriorArtworkMeta,
  InteriorKind,
} from '../three/homeInteriorBuilder';
import { CharacterAppearance } from '../types/game';
import { CameraMode, SceneControlsHUD } from './SceneControlsHUD';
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
  const holdingPhoneRef = useRef(holdingPhone);
  const onExitRef = useRef(onExitHome);
  const joystickRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Record<string, boolean>>({});
  const fpYawRef = useRef(0);
  const fpPitchRef = useRef(0.02);

  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [tvOpen, setTvOpen] = useState(false);
  const [activeArt, setActiveArt] = useState<InteriorArtworkMeta | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  cameraModeRef.current = cameraMode;
  holdingPhoneRef.current = holdingPhone;
  onExitRef.current = onExitHome;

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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(kind === 'condo' ? '#D6E4EE' : '#F3EDE1');

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.15,
      60
    );
    camera.position.set(0, 5.2, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.35, -1.2);
    controls.enableDamping = !isSoftwareGl;
    controls.minDistance = 2.6;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.update();

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#B5A996', 1.25);
    const key = new THREE.DirectionalLight('#FFF6E5', 1.75);
    key.position.set(6, 9, 5);
    key.castShadow = !isSoftwareGl;
    const fill = new THREE.DirectionalLight('#BAE6FD', 0.55);
    fill.position.set(-5, 4, 2);
    scene.add(hemi, key, fill);

    const interior = buildHomeInterior(kind, appearance);
    handlesRef.current = interior;
    scene.add(interior.root);

    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let lookDragging = false;
    let lastLook = { x: 0, y: 0 };
    const clickable = [
      interior.tvHitMesh,
      interior.doorHitMesh,
      ...Array.from(interior.artworkTargets.values()),
    ];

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
        } else if (obj.userData.interact === 'door') {
          onExitRef.current();
        } else if (obj.userData.artId) {
          const found = INTERIOR_ARTWORKS.find((a) => a.id === obj.userData.artId);
          if (found) setActiveArt(found);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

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
      interior.player.holdingPhone = holdingPhoneRef.current;

      const keys = keysRef.current;
      const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      const ix = THREE.MathUtils.clamp(kx + joystickRef.current.x, -1, 1);
      const iy = THREE.MathUtils.clamp(ky + joystickRef.current.y, -1, 1);

      if (Math.hypot(ix, iy) > 0.08) {
        const moveRate = 2.8;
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
          0.45
        );
        pGroup.position.x = safe.x;
        pGroup.position.z = safe.z;
        pGroup.rotation.y = THREE.MathUtils.damp(pGroup.rotation.y, Math.atan2(_dir.x, _dir.z), 9, delta);
        animateCharacterWalk(interior.player, delta, moveRate);
      } else {
        animateCharacterIdle(interior.player, elapsed, delta);
      }

      if (isFP) {
        controls.enabled = false;
        interior.player.headGroup.visible = false;
        camera.position.set(pGroup.position.x, 1.56, pGroup.position.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = fpYawRef.current;
        camera.rotation.x = fpPitchRef.current;
        camera.rotation.z = 0;
      } else {
        controls.enabled = true;
        interior.player.headGroup.visible = true;
        controls.update();
        if (camera.position.y < 1.2) camera.position.y = 1.2;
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
      controls.dispose();
      interior.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, [kind]);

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

      {/* Top-left actions: Exit to City + Open Smart TV YouTube */}
      <div className="fixed top-16 left-4 z-20 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onExitHome}
          className="nav-pill-glass tap-spring inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-slate-900 hover:bg-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#0B6E69]" />
          <span>Salir a la ciudad</span>
        </button>
        <button
          type="button"
          onClick={() => setTvOpen(true)}
          className="tap-spring inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-xs font-semibold text-white shadow-md hover:bg-red-500"
        >
          <Tv className="h-3.5 w-3.5" />
          <span>Ver TV (YouTube)</span>
        </button>
      </div>

      {/* Subtle room title hint */}
      <div className="pointer-events-none fixed bottom-20 left-4 z-20 hidden rounded-full bg-white/88 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm sm:block">
        {title} · Toca la TV o los cuadros
      </div>

      <SceneControlsHUD
        cameraMode={cameraMode}
        onToggleCameraMode={() => setCameraMode((m) => (m === 'orbit' ? 'first' : 'orbit'))}
        onJoystickMove={(x, y) => {
          joystickRef.current = { x, y };
        }}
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
            <img src={activeArt.imageUrl} alt={activeArt.title} className="h-72 w-full object-cover" />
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
