import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  animateCharacterIdle,
  ArticulatedCharacter,
  buildCompositeCharacter,
  syncCharacterAppearance,
} from '../three/characterBuilder';
import avatarStudioBg from '../assets/images/avatar_studio_bg_1798172556824.jpg';
import { CharacterAppearance } from '../types/game';

interface AvatarPreview3DProps {
  appearance: CharacterAppearance;
}

/** Lightweight studio 3D avatar preview turntable for trying on outfits & accessories in real time */
export const AvatarPreview3D: React.FC<AvatarPreview3DProps> = ({ appearance }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const charRef = useRef<ArticulatedCharacter | null>(null);
  const lastGenderRef = useRef(appearance.gender);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const [failed, setFailed] = useState(false);

  // Sync colors, hair & accessory live; rebuild only when gender silhouette changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (lastGenderRef.current !== appearance.gender) {
      lastGenderRef.current = appearance.gender;
      if (charRef.current) {
        scene.remove(charRef.current.group);
        charRef.current.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
      const next = buildCompositeCharacter(appearance, 1.05);
      scene.add(next.group);
      charRef.current = next;
    } else if (charRef.current) {
      syncCharacterAppearance(charRef.current, appearance);
    }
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
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      20
    );
    camera.position.set(0.5, 1.38, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.96, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.minDistance = 2.1;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = 0.95;
    controls.maxPolarAngle = Math.PI / 2.02;
    controls.update();

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#94A3B8', 1.15);
    const key = new THREE.DirectionalLight('#FFF6E5', 1.65);
    key.position.set(2.5, 4.0, 3.0);
    const rim = new THREE.DirectionalLight('#99F6E4', 0.65);
    rim.position.set(-2.5, 2.2, -2.5);
    scene.add(hemi, key, rim);

    // Sleek studio pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: '#E2ECEB', roughness: 0.55, metalness: 0.08 })
    );
    pedestal.position.y = -0.04;
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.69, 0.014, 8, 36),
      new THREE.MeshStandardMaterial({ color: '#0B6E69', roughness: 0.35, metalness: 0.45 })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.002;
    scene.add(pedestal, pedRing);

    const avatar = buildCompositeCharacter(appearance, 1.05);
    charRef.current = avatar;
    scene.add(avatar.group);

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

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    function tick() {
      if (!alive) return;
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += delta;

      if (charRef.current) {
        animateCharacterIdle(charRef.current, elapsed, delta);
        charRef.current.group.rotation.y = Math.sin(elapsed * 0.45) * 0.35;
      }

      controls.update();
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
      controls.dispose();
      renderer.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      charRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  if (failed) {
    return (
      <div className="flex h-64 items-center justify-center rounded-3xl bg-slate-100 text-xs text-slate-600">
        Vista previa 3D no disponible en este navegador.
      </div>
    );
  }

  return (
    <div
      className="relative h-72 w-full overflow-hidden rounded-3xl bg-cover bg-center ring-1 ring-[#0B6E69]/12 sm:h-80"
      style={{ backgroundImage: `url(${avatarStudioBg})` }}
    >
      <div ref={mountRef} className="h-full w-full touch-none" />
      <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-white/85 px-2.5 py-1 text-[10.5px] font-medium text-slate-700 shadow-sm">
        Arrastra para girar 360°
      </div>
    </div>
  );
};
