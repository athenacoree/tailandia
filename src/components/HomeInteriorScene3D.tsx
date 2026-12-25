import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, BedDouble, Lightbulb, LightbulbOff, Sofa, Store, Tv, X } from 'lucide-react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  animateCharacterIdle,
  animateCharacterWalk,
  animatePlayerMarker,
  setCharacterSeated,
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
  speedMode?: WalkSpeedMode;
  holdingPhone?: boolean;
  onExitHome: () => void;
  onOpenStore?: () => void;
}

const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mouse = new THREE.Vector2();

type HomeDevicePreferences = { tvPowered: boolean; lightsOn: boolean };
function readHomeDevicePreferences(): HomeDevicePreferences {
  try {
    const raw = localStorage.getItem('sawasdee.home.devices.v1');
    if (raw) {
      const saved = JSON.parse(raw) as Partial<HomeDevicePreferences>;
      return {
        tvPowered: typeof saved.tvPowered === 'boolean' ? saved.tvPowered : true,
        lightsOn: typeof saved.lightsOn === 'boolean' ? saved.lightsOn : true,
      };
    }
  } catch { /* Use first-entry defaults when storage is unavailable. */ }
  return { tvPowered: true, lightsOn: true };
}

// Maps the TV's local 16:9 rectangle to its four camera-projected corners.
// A projective homography (not a clipped bounding box) keeps the iframe locked
// to the physical screen, including foreshortening when viewed from the side.
function tvProjectiveTransform(points: Array<{ x: number; y: number }>): string {
  const width = 1000;
  const height = 562.5;
  const source = [[0, 0], [width, 0], [width, height], [0, height]];
  const matrix: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = source[i];
    const { x: u, y: v } = points[i];
    matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let row = col + 1; row < 8; row++) {
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
    }
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    const divisor = matrix[col][col];
    if (Math.abs(divisor) < 1e-9) return 'none';
    for (let j = col; j <= 8; j++) matrix[col][j] /= divisor;
    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const factor = matrix[row][col];
      for (let j = col; j <= 8; j++) matrix[row][j] -= factor * matrix[col][j];
    }
  }
  const [h11, h12, h13, h21, h22, h23, h31, h32] = matrix.map(row => row[8]);
  return `matrix3d(${h11},${h21},0,${h31},${h12},${h22},0,${h32},0,0,1,0,${h13},${h23},0,1)`;
}

export const HomeInteriorScene3D: React.FC<HomeInteriorScene3DProps> = ({
  kind,
  title,
  appearance,
  speedMode = 'fast',
  holdingPhone = false,
  onExitHome,
  onOpenStore,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<HomeInteriorHandles | null>(null);
  const sceneLightsRef = useRef<{
    scene: THREE.Scene;
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
  } | null>(null);
  const cameraModeRef = useRef<CameraMode>('first');
  const speedModeRef = useRef<WalkSpeedMode>(speedMode);
  const holdingPhoneRef = useRef(holdingPhone);
  const onExitRef = useRef(onExitHome);
  const joystickRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef<Record<string, boolean>>({});
  const moveTargetRef = useRef<THREE.Vector3 | null>(null);
  const fpYawRef = useRef(0);
  const fpPitchRef = useRef(0.0);
  const prevIsFPRef = useRef(false);

  const [activeRoom, setActiveRoom] = useState<HomeRoomId>('sala');
  const [cameraMode, setCameraMode] = useState<CameraMode>('first');
  const [lightsOn, setLightsOn] = useState(() => readHomeDevicePreferences().lightsOn);
  const [sofaPosture, setSofaPosture] = useState<'standing' | 'sitting' | 'lying'>('standing');
  const [showSofaMenu, setShowSofaMenu] = useState(false);
  const [tvOpen, setTvOpen] = useState(false);
  const [tvPowered, setTvPowered] = useState(() => readHomeDevicePreferences().tvPowered);
  const [alexaStatus, setAlexaStatus] = useState<'idle' | 'listening' | 'unsupported' | 'error'>('idle');
  const [alexaMessage, setAlexaMessage] = useState('Toca para hablar');
  const tvPoweredRef = useRef(false);
  const tvOverlayRef = useRef<HTMLDivElement | null>(null);
  tvPoweredRef.current = tvPowered;
  const [activeArt, setActiveArt] = useState<InteriorArtworkMeta | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [bathAction, setBathAction] = useState<'shower' | 'tub' | null>(null);
  const bathActionRef = useRef<'shower' | 'tub' | null>(bathAction);
  const [laundryCount, setLaundryCount] = useState(0);
  const [holdingLaundry, setHoldingLaundry] = useState(false);
  const holdingLaundryRef = useRef(holdingLaundry);
  const activeRoomRef = useRef(activeRoom);
  const [showWindowView, setShowWindowView] = useState(false);

  const lightsOnRef = useRef(lightsOn);
  const sofaPostureRef = useRef(sofaPosture);

  cameraModeRef.current = cameraMode;
  speedModeRef.current = speedMode;
  holdingPhoneRef.current = holdingPhone;
  onExitRef.current = onExitHome;
  lightsOnRef.current = lightsOn;
  sofaPostureRef.current = sofaPosture;
  bathActionRef.current = bathAction;
  holdingLaundryRef.current = holdingLaundry;
  activeRoomRef.current = activeRoom;

  const currentRoomMeta = HOME_ROOMS.find((r) => r.id === activeRoom) ?? HOME_ROOMS[0];

  useEffect(() => {
    handlesRef.current?.updatePlayerAppearance(appearance);
  }, [appearance]);

  // Remember the actual device state between exits and future home visits.
  useEffect(() => {
    try {
      localStorage.setItem('sawasdee.home.devices.v1', JSON.stringify({ tvPowered, lightsOn }));
    } catch { /* The controls remain usable if storage is disabled. */ }
  }, [tvPowered, lightsOn]);

  // Alexa is deliberately push-to-talk: the microphone is opened only after a user gesture.
  useEffect(() => {
    const listen = () => {
      if (activeRoomRef.current !== 'sala') {
        setAlexaMessage('Entra en la sala para usar Alexa');
        setAlexaStatus('idle');
        return;
      }
      type SpeechResult = { 0: { transcript: string } };
      type SpeechEvent = { results: ArrayLike<SpeechResult> };
      type SpeechRecognitionLike = {
        lang: string; continuous: boolean; interimResults: boolean;
        onresult: ((event: SpeechEvent) => void) | null;
        onerror: (() => void) | null; onend: (() => void) | null;
        start: () => void;
      };
      type SpeechConstructor = new () => SpeechRecognitionLike;
      const speechWindow = window as Window & { SpeechRecognition?: SpeechConstructor; webkitSpeechRecognition?: SpeechConstructor };
      const Speech = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
      if (!Speech) {
        setAlexaStatus('unsupported');
        setAlexaMessage('El navegador no admite voz. Prueba Chrome.');
        return;
      }
      const recognition = new Speech();
      recognition.lang = 'es-ES';
      recognition.continuous = false;
      recognition.interimResults = false;
      setAlexaStatus('listening');
      setAlexaMessage('Te escucho…');
      recognition.onresult = (event) => {
        const phrase = String(event.results?.[0]?.[0]?.transcript || '').toLocaleLowerCase('es');
        const normalized = phrase.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (/\b(apaga|apagar|apagues)\b.*\b(luz|luces)\b|\b(luz|luces)\b.*\b(apaga|apagar)\b/.test(normalized)) {
          setLightsOn(false); setAlexaMessage('Luces apagadas');
        } else if (/\b(enciende|encender|prende|prender)\b.*\b(luz|luces)\b|\b(luz|luces)\b.*\b(enciende|prende)\b/.test(normalized)) {
          setLightsOn(true); setAlexaMessage('Luces encendidas');
        } else if (/\b(apaga|apagar)\b.*\b(tv|televisor|tele)\b|\b(tv|televisor|tele)\b.*\b(apaga|apagar)\b/.test(normalized)) {
          setTvOpen(false); setTvPowered(false); setAlexaMessage('Televisor apagado');
        } else if (/\b(enciende|encender|prende|prender)\b.*\b(tv|televisor|tele)\b|\b(tv|televisor|tele)\b.*\b(enciende|prende)\b/.test(normalized)) {
          setTvPowered(true); setTvOpen(false); setAlexaMessage('Televisor encendido');
        } else if (/\b(reproduce|reproducir|pon|poner)\b/.test(normalized) && /\b(tv|televisor|video|youtube)\b/.test(normalized)) {
          setTvPowered(true); setTvOpen(true); setAlexaMessage('Abriendo reproductor');
        } else {
          setAlexaMessage('No entendí el comando: ' + phrase);
        }
      };
      recognition.onerror = () => { setAlexaStatus('error'); setAlexaMessage('No pude escuchar. Revisa el permiso del micrófono.'); };
      recognition.onend = () => setAlexaStatus((current) => current === 'listening' ? 'idle' : current);
      try { recognition.start(); } catch { setAlexaStatus('error'); setAlexaMessage('No se pudo iniciar el micrófono.'); }
    };
    window.addEventListener('sawasdee:alexa-listen', listen);
    return () => window.removeEventListener('sawasdee:alexa-listen', listen);
  }, []);

  // A visible 3D laundry bundle follows the avatar's hand in third-person view.
  useEffect(() => {
    const player = handlesRef.current?.player;
    if (!player || activeRoom !== 'bano' || !holdingLaundry) return;

    const carried = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color: '#0B6E69', roughness: 0.92 });
    const trim = new THREE.MeshStandardMaterial({ color: '#E8D6B8', roughness: 0.95 });
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.12), fabric);
    shirt.rotation.z = -0.18;
    const sleeveA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), fabric);
    sleeveA.position.set(-0.2, 0.02, 0);
    sleeveA.rotation.z = 0.35;
    const sleeveB = sleeveA.clone();
    sleeveB.position.x = 0.2;
    sleeveB.rotation.z = -0.35;
    const foldedEdge = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.025, 0.125), trim);
    foldedEdge.position.set(0, -0.08, 0.005);
    carried.add(shirt, sleeveA, sleeveB, foldedEdge);
    carried.position.set(0.34, 1.02, 0.08);
    carried.rotation.set(-0.15, 0.12, -0.2);
    player.group.add(carried);

    return () => {
      player.group.remove(carried);
      carried.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
          else object.material.dispose();
        }
      });
    };
  }, [holdingLaundry, activeRoom]);

  // Apply real lighting change when flipping wall switches or Luz pill
  useEffect(() => {
    handlesRef.current?.setLightsOn(lightsOn);
    const l = sceneLightsRef.current;
    if (l) {
      l.hemi.intensity = lightsOn ? 1.35 : 0.24;
      l.key.intensity = lightsOn ? 1.65 : 0.28;
      l.fill.intensity = lightsOn ? 0.65 : 0.14;
      l.scene.background = new THREE.Color(
        lightsOn ? (kind === 'condo' ? '#E2E8F0' : '#F3EDE1') : '#1E293B'
      );
    }
  }, [lightsOn, kind]);

  // Reset sofa posture when changing rooms
  useEffect(() => {
    setSofaPosture('standing');
    setShowSofaMenu(false);
  }, [activeRoom]);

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
      66,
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

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#B5A996', lightsOnRef.current ? 1.35 : 0.24);
    const key = new THREE.DirectionalLight('#FFF6E5', lightsOnRef.current ? 1.65 : 0.28);
    key.position.set(4, 7, 4);
    key.castShadow = !isSoftwareGl;
    const fill = new THREE.DirectionalLight('#BAE6FD', lightsOnRef.current ? 0.65 : 0.14);
    fill.position.set(-4, 3.5, 2);
    scene.add(hemi, key, fill);
    scene.background = new THREE.Color(
      lightsOnRef.current ? (kind === 'condo' ? '#E2E8F0' : '#F3EDE1') : '#1E293B'
    );
    sceneLightsRef.current = { scene, hemi, key, fill };
    interior.setLightsOn(lightsOnRef.current);

    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let lookDragging = false;
    let lastLook = { x: 0, y: 0 };

    const clickable: THREE.Object3D[] = [
      ...interior.doorTargets.map((d) => d.mesh),
      ...Array.from(interior.artworkTargets.values()),
      ...interior.sofaHitMeshes,
      ...interior.switchHitMeshes,
      ...interior.bathHitMeshes,
      ...interior.laundryHitMeshes,
      ...interior.windowHitMeshes,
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
        if (obj.userData.interact === 'switch') {
          setLightsOn((prev) => !prev);
          return;
        }
        if (obj.userData.interact === 'sofa') {
          setShowSofaMenu(true);
          return;
        }
        if (obj.userData.interact === 'tv') {
          setTvPowered(true);
          setTvOpen(true);
          return;
        }
        if (obj.userData.interact === 'window') {
          setShowWindowView(true);
          return;
        }
        if (obj.userData.bathAction === 'shower' || obj.userData.bathAction === 'tub') {
          setBathAction(obj.userData.bathAction);
          setShowSofaMenu(false);
          moveTargetRef.current = null;
          return;
        }
        if (obj.userData.bathAction === 'basket') {
          setHoldingLaundry((held) => {
            if (held) {
              setLaundryCount((count) => count + 1);
              return false;
            }
            return true;
          });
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

      if (sofaPostureRef.current !== 'standing') return;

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
      const posture = sofaPostureRef.current;
      const bathing = bathActionRef.current;

      if (!bathing && activeRoomRef.current === 'bano' && holdingLaundryRef.current) {
        interior.player.rightArm.rotation.x = THREE.MathUtils.damp(interior.player.rightArm.rotation.x, -0.72, 7, delta);
        interior.player.rightElbow.rotation.x = THREE.MathUtils.damp(interior.player.rightElbow.rotation.x, -0.9, 7, delta);
      }

      if (bathing) {
        moveTargetRef.current = null;
        if (bathing === 'tub') {
          pGroup.position.set(-2.3, 0.52, -interior.bounds.maxZ + 0.78);
          pGroup.rotation.set(0, Math.PI, 0);
          setCharacterSeated(interior.player, true);
          interior.player.leftArm.rotation.x = -0.7 + Math.sin(elapsed * 2.2) * 0.12;
          interior.player.rightArm.rotation.x = -0.7 + Math.sin(elapsed * 2.2 + 0.7) * 0.12;
        } else {
          pGroup.position.set(2.9, 0, -interior.bounds.maxZ + 1.0);
          pGroup.rotation.set(0, Math.PI, 0);
          setCharacterSeated(interior.player, false);
          interior.player.leftArm.rotation.x = -0.9 + Math.sin(elapsed * 2.8) * 0.28;
          interior.player.rightArm.rotation.x = -0.9 + Math.sin(elapsed * 2.8 + 1.2) * 0.28;
          interior.player.leftElbow.rotation.x = -0.45 + Math.sin(elapsed * 2.8 + 0.4) * 0.18;
          interior.player.rightElbow.rotation.x = -0.45 + Math.sin(elapsed * 2.8 + 1.5) * 0.18;
        }
      } else if (posture !== 'standing') {
        moveTargetRef.current = null;
        if (posture === 'sitting') {
          pGroup.position.set(interior.sofaAnchor.x, 0.14, interior.sofaAnchor.z);
          pGroup.rotation.set(0, Math.PI, 0);
          setCharacterSeated(interior.player, true);
        } else {
          pGroup.position.set(interior.sofaAnchor.x - 0.52, 0.44, interior.sofaAnchor.z);
          pGroup.rotation.set(0, Math.PI / 2, -Math.PI / 2.2);
          setCharacterSeated(interior.player, false);
        }
      } else {
        pGroup.rotation.x = 0;
        pGroup.rotation.z = 0;
        pGroup.position.y = 0;
        setCharacterSeated(interior.player, false);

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
        camera.rotation.order = 'YXZ';
        if (posture === 'sitting') {
          camera.position.set(interior.sofaAnchor.x, 1.14, interior.sofaAnchor.z - 0.18);
          camera.rotation.y = fpYawRef.current;
          camera.rotation.x = fpPitchRef.current;
          camera.rotation.z = 0;
        } else if (posture === 'lying') {
          camera.position.set(interior.sofaAnchor.x - 0.55, 0.88, interior.sofaAnchor.z + 0.04);
          camera.rotation.y = fpYawRef.current;
          camera.rotation.x = THREE.MathUtils.clamp(fpPitchRef.current + 0.14, -0.25, 0.72);
          camera.rotation.z = -0.22;
        } else {
          if (!moveTargetRef.current) {
            pGroup.rotation.y = fpYawRef.current + Math.PI;
          }
          const lookX = -Math.sin(fpYawRef.current);
          const lookZ = -Math.cos(fpYawRef.current);
          const eyeX = THREE.MathUtils.clamp(pGroup.position.x + lookX * 0.14, b.minX + 0.12, b.maxX - 0.12);
          const eyeZ = THREE.MathUtils.clamp(pGroup.position.z + lookZ * 0.14, b.minZ + 0.12, b.maxZ - 0.12);
          camera.position.set(eyeX, 1.62, eyeZ);
          camera.rotation.y = fpYawRef.current;
          camera.rotation.x = fpPitchRef.current;
          camera.rotation.z = 0;
        }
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

      const tvOverlay = tvOverlayRef.current;
      if (tvOverlay && tvPoweredRef.current && activeRoomRef.current === 'sala') {
        // Project every rendered frame so camera damping, walking and touch input
        // cannot leave the video lagging behind the 3D television.
        const screenMesh = interior.tvHitMesh;
        if (!screenMesh) {
          tvOverlay.style.display = 'none';
        } else {
          // Use the exact mesh that is physically mounted inside the TV frame,
          // not a second set of guessed dimensions/coordinates.
          screenMesh.updateWorldMatrix(true, false);
          camera.updateMatrixWorld();
          const geometry = screenMesh.geometry;
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          const bounds = geometry.boundingBox!;
          const corners = [
            new THREE.Vector3(bounds.min.x, bounds.max.y, 0.003),
            new THREE.Vector3(bounds.max.x, bounds.max.y, 0.003),
            new THREE.Vector3(bounds.max.x, bounds.min.y, 0.003),
            new THREE.Vector3(bounds.min.x, bounds.min.y, 0.003),
          ].map(point => screenMesh.localToWorld(point));
        // The iframe is a DOM layer, so WebGL depth testing cannot hide it
        // behind 3D props. Raycast five points on the TV face to respect occlusion.
        const localBounds = geometry.boundingBox!;
        const sampleOffsets = [
          [0, 0],
          [localBounds.min.x * 0.55, localBounds.max.y * 0.55],
          [localBounds.max.x * 0.55, localBounds.max.y * 0.55],
          [localBounds.min.x * 0.55, localBounds.min.y * 0.55],
          [localBounds.max.x * 0.55, localBounds.min.y * 0.55],
        ] as const;
        const cameraWorld = camera.getWorldPosition(new THREE.Vector3());
        let clearSamples = 0;
        for (const [sx, sy] of sampleOffsets) {
          const samplePoint = screenMesh.localToWorld(new THREE.Vector3(sx, sy, 0.003));
          const rayDirection = samplePoint.clone().sub(cameraWorld);
          const screenDistance = rayDirection.length();
          rayDirection.normalize();
          raycaster.set(cameraWorld, rayDirection);
          raycaster.far = Math.max(0, screenDistance - 0.025);
          if (raycaster.intersectObjects(scene.children, true).length === 0) clearSamples++;
        }
        raycaster.far = Infinity;
        const isOccluded = clearSamples < 3;

        const rect = container!.getBoundingClientRect();
        const rootRect = container!.parentElement!.getBoundingClientRect();
          const points = corners.map(point => {
            point.project(camera);
            return {
              x: (point.x * 0.5 + 0.5) * rect.width + rect.left - rootRect.left,
              y: (-point.y * 0.5 + 0.5) * rect.height + rect.top - rootRect.top,
              z: point.z,
            };
          });
          const visible = !isOccluded && points.every(p => p.z > -1 && p.z < 1) &&
            points.some(p => p.x >= 0 && p.y >= 0) &&
            points.some(p => p.x <= rootRect.width && p.y <= rootRect.height);
          tvOverlay.style.display = visible ? 'block' : 'none';
          if (visible) tvOverlay.style.transform = tvProjectiveTransform(points);
        }
      } else if (tvOverlay) {
        tvOverlay.style.display = 'none';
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
      sceneLightsRef.current = null;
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

      {/* Top-left actions: Exit to City + Store + Light Switch + Smart TV + Independent Room Switcher */}
      <div className="fixed top-[56px] left-2 z-20 flex max-w-[calc(100vw-5.5rem)] flex-col items-start gap-1 sm:top-[68px] sm:gap-2">
        <div className="flex flex-wrap items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onExitHome}
            className="nav-pill-glass tap-spring inline-flex min-h-[29px] items-center gap-1 rounded-full px-2 text-[10px] font-semibold text-slate-900 hover:bg-white sm:min-h-[38px] sm:px-3.5"
          >
            <ArrowLeft className="h-3 w-3 text-[#0B6E69]" />
            <span>Ciudad</span>
          </button>

          {onOpenStore && (
            <button
              type="button"
              onClick={onOpenStore}
              className="tap-spring inline-flex min-h-[29px] items-center gap-1 rounded-full bg-[#C88A1E] px-2 text-[10px] font-semibold text-white shadow-md hover:bg-[#AE7617] sm:min-h-[38px] sm:px-3.5"
            >
              <Store className="h-3.5 w-3.5" />
              <span>Tienda</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setLightsOn((v) => !v)}
            aria-pressed={lightsOn}
            className={`nav-pill-glass tap-spring inline-flex min-h-[29px] items-center gap-1 rounded-full px-2 text-[10px] font-semibold sm:min-h-[38px] ${
              lightsOn ? 'text-amber-800' : 'text-slate-600'
            }`}
          >
            {lightsOn ? (
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
            ) : (
              <LightbulbOff className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span>{lightsOn ? 'Luz ON' : 'Luz OFF'}</span>
          </button>

          {activeRoom === 'sala' && (
            <button
              type="button"
              onClick={() => setTvOpen(true)}
              className="tap-spring inline-flex min-h-[29px] items-center gap-1 rounded-full bg-red-600 px-2 text-[10px] font-semibold text-white shadow-md hover:bg-red-500 sm:min-h-[38px] sm:px-3.5"
            >
              <Tv className="h-3.5 w-3.5" />
              <span>TV</span>
            </button>
          )}

          {activeRoom === 'sala' && (
            <button
              type="button"
              onClick={() => setShowSofaMenu(true)}
              className="nav-pill-glass tap-spring inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#0B6E69] hover:bg-white sm:min-h-[38px]"
            >
              <Sofa className="h-3.5 w-3.5" />
              <span>Sofá</span>
            </button>
          )}
        </div>

        {/* Strictly mutually exclusive rooms: Sala, Cuarto, Cocina, Comedor, Baño */}
        <div
          className="nav-pill-glass no-scrollbar flex max-w-[calc(100vw-1rem)] items-center gap-0 overflow-x-auto rounded-full p-0.5"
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
                className={`tap-spring shrink-0 rounded-full px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap sm:px-3 ${
                  active ? 'bg-[#0B6E69] text-white shadow-sm' : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                {room.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeRoom === 'sala' && (alexaStatus !== 'idle' || alexaMessage !== 'Toca para hablar') && (
        <div role="status" className="fixed bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full border border-white/35 bg-slate-950/85 px-4 py-2 text-[11px] font-semibold text-white shadow-xl backdrop-blur-xl">
          {alexaStatus === 'listening' ? '🎙️ Alexa está escuchando…' : alexaMessage}
        </div>
      )}

      {/* Subtle room title hint */}
      <div className="pointer-events-none fixed bottom-20 left-4 z-20 hidden rounded-full bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm sm:block">
        {title} · {currentRoomMeta.label} ({currentRoomMeta.subtitle})
      </div>

      {/* Interactive Sofa Posture Picker */}
      {showSofaMenu && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/35 p-4 pb-24 sm:items-center sm:pb-4"
          onClick={() => setShowSofaMenu(false)}
        >
          <div
            className="anim-sheet w-full max-w-xs rounded-[28px] bg-white/95 p-4 shadow-2xl ring-1 ring-slate-900/8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Sofá Siam de Teca y Seda</h3>
                <p className="text-[11px] text-slate-500">Elige cómo descansar en tu sala</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSofaMenu(false)}
                aria-label="Cerrar opciones del sofá"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  fpYawRef.current = 0;
                  fpPitchRef.current = 0.04;
                  setSofaPosture('sitting');
                  setShowSofaMenu(false);
                }}
                className="tap-spring flex flex-col items-center gap-1.5 rounded-2xl bg-[#0B6E69] px-3 py-3 text-xs font-bold text-white shadow-sm hover:bg-[#095955]"
              >
                <Sofa className="h-5 w-5" />
                <span>Sentarse</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  fpYawRef.current = -0.55;
                  fpPitchRef.current = 0.06;
                  setSofaPosture('lying');
                  setShowSofaMenu(false);
                }}
                className="tap-spring flex flex-col items-center gap-1.5 rounded-2xl bg-[#C88A1E] px-3 py-3 text-xs font-bold text-white shadow-sm hover:bg-[#AE7617]"
              >
                <BedDouble className="h-5 w-5" />
                <span>Acostarse</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <SceneControlsHUD
        cameraMode={cameraMode}
        onToggleCameraMode={() => setCameraMode((m) => (m === 'orbit' ? 'first' : 'orbit'))}
        ridingLabel={
          sofaPosture === 'sitting'
            ? 'Sentado en el sofá'
            : sofaPosture === 'lying'
              ? 'Acostado en el sofá'
              : null
        }
        onExitRide={() => {
          setSofaPosture('standing');
          if (handlesRef.current) {
            handlesRef.current.player.group.position.set(0, 0, 2.35);
            handlesRef.current.player.group.rotation.set(0, Math.PI, 0);
          }
          fpYawRef.current = 0;
          fpPitchRef.current = 0;
        }}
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

      {showWindowView && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setShowWindowView(false)}>
          <section className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/30 bg-slate-900/90 text-white shadow-2xl backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative h-64 overflow-hidden bg-gradient-to-b from-sky-400 via-sky-200 to-emerald-700">
              <div className="absolute inset-x-0 bottom-0 flex h-4/5 items-end justify-around">
                {Array.from({length:9},(_,i)=><div key={i} className="relative w-[9%] rounded-t-md bg-slate-600/80" style={{height:`${35+(i*37)%60}%`}}><div className="absolute inset-2 grid grid-cols-2 gap-1 opacity-60">{Array.from({length:8},(_,j)=><i key={j} className="bg-amber-100/70"/>)}</div></div>)}
              </div>
              <div className="absolute bottom-0 h-8 w-full bg-emerald-900/60"/>
              <span className="absolute left-4 top-4 rounded-full bg-slate-950/45 px-3 py-1 text-[10px] font-bold uppercase tracking-widest">Vista desde casa · Tailandia</span>
            </div>
            <div className="flex items-center justify-between p-4">
              <div><b className="block text-sm">Exterior de tu hogar</b><span className="text-xs text-slate-300">Toca fuera para volver a la habitación.</span></div>
              <button onClick={() => setShowWindowView(false)} className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold">Volver</button>
            </div>
          </section>
        </div>
      )}
      {bathAction && activeRoom === 'bano' && (
        <div className="fixed bottom-24 left-1/2 z-40 w-[min(90vw,360px)] -translate-x-1/2 rounded-2xl border border-white/20 bg-slate-950/85 px-4 py-3 text-white shadow-xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div><span className="block text-[10px] font-bold uppercase tracking-widest text-cyan-200">Actividad en curso</span><b className="text-sm">{bathAction === 'shower' ? 'Ducha de lluvia' : 'Baño en tina'}</b><span className="block text-[10px] text-slate-300">El avatar está realizando la actividad.</span></div>
            <button onClick={() => setBathAction(null)} className="shrink-0 rounded-full bg-cyan-600 px-4 py-2 text-xs font-bold">Terminar</button>
          </div>
        </div>
      )}
      {activeRoom === 'bano' && holdingLaundry && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-2xl border border-white/30 bg-slate-900/80 px-4 py-3 text-white shadow-xl backdrop-blur">
          <div className="flex items-center gap-3"><span className="text-3xl">🖐️</span><span><b className="block text-xs">Ropa en la mano</b><small className="text-[10px] text-slate-200">Llévala al cesto y tócala para depositarla</small></span><span className="text-2xl">👕</span></div>
        </div>
      )}
      {activeRoom === 'bano' && laundryCount > 0 && !holdingLaundry && (
        <div className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900/75 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur">Ropa depositada: {laundryCount}</div>
      )}

      {/* Working YouTube Smart TV Modal */}
      {tvPowered && activeRoom === 'sala' && (
        <YouTubeTvModal
          title={`Smart TV · ${title}`}
          open={tvOpen}
          onClose={() => setTvOpen(false)}
          onPowerOff={() => { setTvOpen(false); setTvPowered(false); }}
          screenMode
          screenElementRef={tvOverlayRef}
        />
      )}
    </div>
  );
};

export default HomeInteriorScene3D;
