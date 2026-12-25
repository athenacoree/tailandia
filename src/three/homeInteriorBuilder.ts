import * as THREE from 'three';
import artNeonMusic from '../assets/images/art_neon_music_1798173926694.jpg';
import artSunsetRiver from '../assets/images/art_sunset_river_1798173908282.jpg';
import artTropicsBotanical from '../assets/images/art_tropics_botanical_1798173908414.jpg';
import posterSiamIdol from '../assets/images/poster_siam_idol_1798173296879.jpg';
import { CharacterAppearance } from '../types/game';
import {
  ArticulatedCharacter,
  attachPlayerMarker,
  buildCompositeCharacter,
  makeMat,
  syncCharacterAppearance,
} from './characterBuilder';
import { BoxCollider, createBoxCollider } from './collision';

export type InteriorKind = 'house' | 'condo';
export type HomeRoomId = 'sala' | 'cuarto' | 'cocina' | 'comedor' | 'bano';

export interface HomeRoomMeta {
  id: HomeRoomId;
  label: string;
  subtitle: string;
  roomW: number;
  roomD: number;
}

export const HOME_ROOMS: HomeRoomMeta[] = [
  { id: 'sala', label: 'Sala', subtitle: 'Smart TV YouTube · Galería de arte', roomW: 11.4, roomD: 8.8 },
  { id: 'cuarto', label: 'Cuarto', subtitle: 'Cama King · Clóset · Tocador', roomW: 10.2, roomD: 8.4 },
  { id: 'cocina', label: 'Cocina', subtitle: 'Isla central · Barra · Estufa', roomW: 9.8, roomD: 8.0 },
  { id: 'comedor', label: 'Comedor', subtitle: 'Mesa para 6 · Lámpara colgante', roomW: 9.8, roomD: 8.0 },
  { id: 'bano', label: 'Baño', subtitle: 'Ducha lluvia · Tina spa · Espejo LED', roomW: 8.8, roomD: 7.4 },
];

export interface InteriorArtworkMeta {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  imageUrl: string;
}

export const INTERIOR_ARTWORKS: InteriorArtworkMeta[] = [
  {
    id: 'art_neon',
    title: 'Noche de Verano Urbana',
    artist: 'Arte pop urbano latino',
    subtitle: 'Edición serigrafía neón · Colección del salón',
    imageUrl: artNeonMusic,
  },
  {
    id: 'art_siam',
    title: 'Estrella de Siam',
    artist: 'Pop contemporáneo del sudeste asiático',
    subtitle: 'Retrato de escenario · Orquídeas y luces',
    imageUrl: posterSiamIdol,
  },
  {
    id: 'art_river',
    title: 'Templos al Atardecer',
    artist: 'Galería del Río',
    subtitle: 'Óleo impasto sobre lienzo · Vista dorada',
    imageUrl: artSunsetRiver,
  },
  {
    id: 'art_botanical',
    title: 'Loto y Monstera',
    artist: 'Estudio Botánico Tropical',
    subtitle: 'Lámina minimalista · Lino natural y oro',
    imageUrl: artTropicsBotanical,
  },
];

export interface DoorTarget {
  mesh: THREE.Mesh;
  target: HomeRoomId | 'exit';
  label: string;
}

export interface HomeInteriorHandles {
  root: THREE.Group;
  groundMesh: THREE.Mesh;
  colliders: BoxCollider[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; wallH: number };
  player: ArticulatedCharacter;
  tvHitMesh: THREE.Mesh | null;
  artworkTargets: Map<string, THREE.Object3D>;
  doorTargets: DoorTarget[];
  updatePlayerAppearance: (appearance: CharacterAppearance) => void;
  dispose: () => void;
}

function createFloorTexture(room: HomeRoomId, isCondo: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  if (room === 'bano') {
    // Serene travertine / slate spa tiles
    ctx.fillStyle = '#D5DFDE';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(71,85,105,0.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(6, 6, 52, 52);
    ctx.fillRect(134, 134, 52, 52);
  } else if (room === 'cocina' || isCondo) {
    // Sleek honed light marble tile grid
    ctx.fillStyle = '#EDF0F4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(148,163,184,0.34)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(100,116,139,0.12)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 44, 0);
      ctx.bezierCurveTo(i * 44 + 28, 86, i * 44 - 22, 170, i * 44 + 12, 256);
      ctx.stroke();
    }
  } else {
    // Warm modern teak / oak plank floor
    ctx.fillStyle = room === 'cuarto' ? '#B98A5F' : '#C89B6E';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(92,58,33,0.08)';
      ctx.fillRect(0, y, 256, 31);
      ctx.fillStyle = 'rgba(65,38,18,0.22)';
      ctx.fillRect(0, y + 31, 256, 1.5);
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createTvPreviewTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 288);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.5, '#0B6E69');
  grad.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 288);
  for (let i = 0; i < 20; i++) {
    const h = 22 + Math.sin(i * 0.7) * 20 + ((i * 19) % 45);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(56 + i * 20, 240 - h, 10, h);
  }
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(210, 94, 92, 62, 16);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(246, 108);
  ctx.lineTo(276, 125);
  ctx.lineTo(246, 142);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Smart TV · Toca para abrir YouTube', 256, 192);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createDoorSignTexture(label: string, accent = '#0B6E69'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 56, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/**
 * Reliable full-bleed artwork loader drawn into an explicit CanvasTexture.
 * Prevents z-fighting, NPOT WebGL2 issues, and blank frames in software WebGL / PWA offline mode!
 */
function createReliableArtworkTexture(imageUrl: string, title: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Warm gallery linen base while decoding
  ctx.fillStyle = '#EAE2D3';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#0B6E69';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    // Cover-crop cleanly to fill 100% of frame with zero distortion
    const iw = img.naturalWidth || 512;
    const ih = img.naturalHeight || 512;
    const scale = Math.max(512 / iw, 512 / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(img, (512 - dw) / 2, (512 - dh) / 2, dw, dh);
    tex.needsUpdate = true;
  };
  img.src = imageUrl;

  return tex;
}

/** Builds strictly ONE isolated 3D room at a time with solid 4-wall enclosure + ceiling. */
export function buildHomeInterior(
  kind: InteriorKind,
  roomId: HomeRoomId,
  initialAppearance: CharacterAppearance
): HomeInteriorHandles {
  const isCondo = kind === 'condo';
  const meta = HOME_ROOMS.find((r) => r.id === roomId) ?? HOME_ROOMS[0];
  const { roomW, roomD } = meta;
  const wallH = 3.85;

  const root = new THREE.Group();
  const artworkTargets = new Map<string, THREE.Object3D>();
  const doorTargets: DoorTarget[] = [];
  const textures: THREE.Texture[] = [];
  const colliders: BoxCollider[] = [];
  let tvHitMesh: THREE.Mesh | null = null;

  // Floor
  const floorTex = createFloorTexture(roomId, isCondo);
  textures.push(floorTex);
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    makeMat('#FFFFFF', roomId === 'bano' || isCondo ? 0.34 : 0.62, isCondo ? 0.08 : 0.02, {
      map: floorTex,
    })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Full 4 solid enclosing walls + ceiling slab so player can NEVER see through walls or out into void!
  const wallColor =
    roomId === 'cuarto'
      ? isCondo
        ? '#DDE3EA'
        : '#F7EFE4'
      : roomId === 'bano'
        ? '#E3ECEA'
        : roomId === 'cocina'
          ? '#F1F5F9'
          : isCondo
            ? '#E6EBF0'
            : '#FAF6EE';
  const accentColor =
    roomId === 'cuarto'
      ? isCondo
        ? '#1E293B'
        : '#2C4A47'
      : roomId === 'bano'
        ? '#9CB3AE'
        : isCondo
          ? '#1F2937'
          : '#D8CEBD';

  const wallMat = makeMat(wallColor, 0.9, 0.02);
  const accentMat = makeMat(accentColor, 0.84, 0.03);
  const ceilingMat = makeMat('#FDFBF7', 0.95, 0.0);

  const wallT = 0.24;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + wallT, wallH, wallT), accentMat);
  backWall.position.set(0, wallH / 2, -roomD / 2 - wallT / 2);
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + wallT, wallH, wallT), wallMat);
  frontWall.position.set(0, wallH / 2, roomD / 2 + wallT / 2);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, roomD + wallT), wallMat);
  leftWall.position.set(-roomW / 2 - wallT / 2, wallH / 2, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, roomD + wallT), wallMat);
  rightWall.position.set(roomW / 2 + wallT / 2, wallH / 2, 0);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW + 0.5, roomD + 0.5), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = wallH;

  // Baseboard molding trim for polished interior look
  const trimMat = makeMat(isCondo ? '#334155' : '#8D5F3C', 0.55, 0.08);
  const baseB = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.14, 0.05), trimMat);
  baseB.position.set(0, 0.07, -roomD / 2 + 0.025);
  const baseF = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.14, 0.05), trimMat);
  baseF.position.set(0, 0.07, roomD / 2 - 0.025);
  const baseL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, roomD), trimMat);
  baseL.position.set(-roomW / 2 + 0.025, 0.07, 0);
  const baseR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, roomD), trimMat);
  baseR.position.set(roomW / 2 - 0.025, 0.07, 0);

  // Soft warm ceiling cove light panel
  const lightStrip = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(4.6, roomW * 0.45), 0.06, 0.36),
    makeMat('#FFFDF5', 0.2, 0.0, { emissive: '#FEF3C7', emissiveIntensity: 0.9 })
  );
  lightStrip.position.set(0, wallH - 0.04, 0);

  root.add(backWall, frontWall, leftWall, rightWall, ceiling, baseB, baseF, baseL, baseR, lightStrip);

  // Solid perimeter colliders (player stays comfortably inside the walls)
  colliders.push(
    { minX: -25, maxX: -roomW / 2 + 0.12, minZ: -25, maxZ: 25 },
    { minX: roomW / 2 - 0.12, maxX: 25, minZ: -25, maxZ: 25 },
    { minX: -25, maxX: 25, minZ: -25, maxZ: -roomD / 2 + 0.12 },
    { minX: -25, maxX: 25, minZ: roomD / 2 - 0.12, maxZ: 25 }
  );

  // Helper: framed full-bleed art poster with ZERO z-fighting
  const addFramedArt = (
    art: InteriorArtworkMeta,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY = 0
  ) => {
    const tex = createReliableArtworkTexture(art.imageUrl, art.title);
    textures.push(tex);
    const frameGrp = new THREE.Group();
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08),
      makeMat('#1C2532', 0.38, 0.38)
    );
    const goldEdge = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.095),
      makeMat('#D9A033', 0.25, 0.78)
    );
    const artPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    // Placed clearly in front of the goldEdge front face (0.0475) so z-fighting is IMPOSSIBLE
    artPlane.position.z = 0.078;
    artPlane.userData.artId = art.id;
    border.userData.artId = art.id;
    frameGrp.add(border, goldEdge, artPlane);
    frameGrp.position.set(x, y, z);
    frameGrp.rotation.y = rotY;
    root.add(frameGrp);
    artworkTargets.set(art.id, frameGrp);
  };

  // Helper: clickable doorway portal with crisp floating sign plaque
  const addDoorPortal = (
    target: HomeRoomId | 'exit',
    label: string,
    wall: 'left' | 'right' | 'front' | 'back',
    offset: number,
    accent = '#0B6E69'
  ) => {
    const grp = new THREE.Group();
    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 2.34, 0.1),
      makeMat('#1E293B', 0.45, 0.25)
    );
    doorFrame.position.y = 1.17;
    const doorLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 2.2, 0.12),
      makeMat(target === 'exit' ? '#7C4D2B' : isCondo ? '#334155' : '#8D5F3C', 0.55, 0.12)
    );
    doorLeaf.position.set(0, 1.1, 0.02);
    doorLeaf.userData.doorTarget = target;
    doorFrame.userData.doorTarget = target;

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      makeMat('#EAB308', 0.2, 0.88)
    );
    knob.position.set(0.38, 1.05, 0.11);

    const signTex = createDoorSignTexture(label, target === 'exit' ? '#B91C1C' : accent);
    textures.push(signTex);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 0.3),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signMesh.position.set(0, 2.58, 0.1);
    signMesh.userData.doorTarget = target;

    grp.add(doorFrame, doorLeaf, knob, signMesh);
    if (wall === 'left') {
      grp.position.set(-roomW / 2 + 0.08, 0, offset);
      grp.rotation.y = Math.PI / 2;
    } else if (wall === 'right') {
      grp.position.set(roomW / 2 - 0.08, 0, offset);
      grp.rotation.y = -Math.PI / 2;
    } else if (wall === 'front') {
      grp.position.set(offset, 0, roomD / 2 - 0.08);
      grp.rotation.y = Math.PI;
    } else {
      grp.position.set(offset, 0, -roomD / 2 + 0.08);
    }
    root.add(grp);
    doorTargets.push({ mesh: doorLeaf, target, label });
    doorTargets.push({ mesh: signMesh, target, label });
  };

  // Helper: potted indoor monstera/tropical plant
  const addPlant = (px: number, pz: number, scale = 1) => {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 * scale, 0.18 * scale, 0.42 * scale, 12),
      makeMat('#EAE7E1', 0.72, 0.04)
    );
    pot.position.y = 0.21 * scale;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21 * scale, 0.21 * scale, 0.04 * scale, 10),
      makeMat('#4E3629', 0.95, 0.0)
    );
    soil.position.y = 0.41 * scale;
    const leafMat = makeMat('#2E8B57', 0.65, 0.02);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 8, 8), leafMat);
      leaf.scale.set(0.65, 1.35, 0.3);
      leaf.position.set(Math.cos(a) * 0.18 * scale, (0.62 + (i % 2) * 0.12) * scale, Math.sin(a) * 0.18 * scale);
      leaf.rotation.z = Math.cos(a) * 0.45;
      leaf.rotation.x = Math.sin(a) * 0.45;
      g.add(leaf);
    }
    g.add(pot, soil);
    g.position.set(px, 0, pz);
    root.add(g);
  };

  // Helper: daylight window on wall
  const addWindow = (wall: 'left' | 'right' | 'back', offset: number, w = 3.2, h = 2.15) => {
    const winGrp = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08),
      makeMat('#1E293B', 0.35, 0.45)
    );
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      makeMat(isCondo ? '#BAE6FD' : '#DCFCE7', 0.15, 0.1, {
        emissive: isCondo ? '#7DD3FC' : '#A7F3D0',
        emissiveIntensity: 0.45,
      })
    );
    pane.position.z = 0.055;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.09), makeMat('#1E293B', 0.35, 0.4));
    mullion.position.z = 0.04;
    winGrp.add(frame, pane, mullion);
    if (wall === 'right') {
      winGrp.position.set(roomW / 2 - 0.06, 1.98, offset);
      winGrp.rotation.y = -Math.PI / 2;
    } else if (wall === 'left') {
      winGrp.position.set(-roomW / 2 + 0.06, 1.98, offset);
      winGrp.rotation.y = Math.PI / 2;
    } else {
      winGrp.position.set(offset, 1.98, -roomD / 2 + 0.06);
    }
    root.add(winGrp);
  };

  let spawnX = 0;
  let spawnZ = 2.2;

  // =====================================================
  // ROOM 1: SALA (Living Room + Smart TV YouTube + Gallery)
  // =====================================================
  if (roomId === 'sala') {
    const tvConsole = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.52, 0.58),
      makeMat(isCondo ? '#111827' : '#8D5F3C', 0.48, 0.18)
    );
    tvConsole.position.set(0, 0.26, -roomD / 2 + 0.46);
    tvConsole.castShadow = true;

    const tvFrame = new THREE.Mesh(
      new THREE.BoxGeometry(isCondo ? 3.3 : 2.9, isCondo ? 1.88 : 1.66, 0.09),
      makeMat('#0B0F17', 0.26, 0.65)
    );
    tvFrame.position.set(0, 1.92, -roomD / 2 + 0.14);
    const tvTex = createTvPreviewTexture();
    textures.push(tvTex);
    tvHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(isCondo ? 3.12 : 2.74, isCondo ? 1.72 : 1.52),
      new THREE.MeshBasicMaterial({ map: tvTex, side: THREE.DoubleSide })
    );
    tvHitMesh.position.set(0, 1.92, -roomD / 2 + 0.21);
    tvHitMesh.userData.interact = 'tv';
    root.add(tvConsole, tvFrame, tvHitMesh);

    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.025, 3.0),
      makeMat(isCondo ? '#CBD5E1' : '#E9DEC9', 0.96, 0.0)
    );
    rug.position.set(0, 0.015, -0.3);
    root.add(rug);

    const sofaMat = makeMat(isCondo ? '#334155' : '#0B6E69', 0.85, 0.02);
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 0.98), sofaMat);
    sofaBase.position.set(0, 0.25, 1.0);
    sofaBase.castShadow = true;
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 0.22), sofaMat);
    sofaBack.position.set(0, 0.66, 1.38);
    const sofaArmL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.98), sofaMat);
    sofaArmL.position.set(-1.48, 0.43, 1.0);
    const sofaArmR = sofaArmL.clone();
    sofaArmR.position.x = 1.48;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.14), makeMat('#FBBF24', 0.8, 0.0));
    p1.position.set(-1.05, 0.62, 1.15);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.14), makeMat('#F472B6', 0.8, 0.0));
    p2.position.set(1.05, 0.62, 1.15);
    root.add(sofaBase, sofaBack, sofaArmL, sofaArmR, p1, p2);

    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.08, 0.82),
      makeMat(isCondo ? '#93C5FD' : '#A9764E', 0.18, 0.3, { transparent: isCondo, opacity: isCondo ? 0.72 : 1 })
    );
    tableTop.position.set(0, 0.42, -0.5);
    const tableBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.24, 0.38, 0.48),
      makeMat('#1E293B', 0.4, 0.42)
    );
    tableBase.position.set(0, 0.19, -0.5);
    root.add(tableTop, tableBase);

    addFramedArt(INTERIOR_ARTWORKS[0], -3.65, 2.02, -roomD / 2 + 0.1, 1.45, 1.85, 0);
    addFramedArt(INTERIOR_ARTWORKS[1], 3.65, 2.02, -roomD / 2 + 0.1, 1.45, 1.85, 0);
    addPlant(-4.6, -3.2, 1.15);
    addPlant(4.6, -3.2, 1.1);
    addWindow('right', 1.2, 2.6, 2.0);

    // Doors connecting Sala to ALL other independent rooms + city exit
    addDoorPortal('cuarto', 'Cuarto', 'left', -1.8, '#6D28D9');
    addDoorPortal('bano', 'Baño', 'left', 1.8, '#0284C7');
    addDoorPortal('cocina', 'Cocina', 'right', -1.8, '#D97706');
    addDoorPortal('comedor', 'Comedor', 'front', 2.4, '#0B6E69');
    addDoorPortal('exit', 'Salir', 'front', -2.4, '#B91C1C');

    colliders.push(
      createBoxCollider(0, 1.0, 3.2, 1.05, 0.12),
      createBoxCollider(0, -0.5, 1.6, 0.85, 0.12),
      createBoxCollider(0, -roomD / 2 + 0.46, 3.4, 0.65, 0.12)
    );
    spawnX = 0;
    spawnZ = 2.65;
  }

  // =====================================================
  // ROOM 2: CUARTO (Upgraded Luxury Master Bedroom & Bed!)
  // =====================================================
  else if (roomId === 'cuarto') {
    // Plush wide woven bedroom rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.025, 3.4),
      makeMat(isCondo ? '#CBD5E1' : '#EDE4D5', 0.96, 0.0)
    );
    rug.position.set(0, 0.015, -1.35);
    root.add(rug);

    // Sculpted upholstered King Platform Bed with brass legs, tufted velvet headboard & layered bedding!
    const bedGrp = new THREE.Group();
    const frameMat = makeMat(isCondo ? '#1E293B' : '#5C3A21', 0.46, 0.12);
    const velvetMat = makeMat(isCondo ? '#334155' : '#0B6E69', 0.92, 0.0);
    const brassMat = makeMat('#D9A033', 0.24, 0.82);

    const bedBase = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.34, 2.55), frameMat);
    bedBase.position.set(0, 0.22, 0);
    bedBase.castShadow = true;

    // Brass tapered legs
    [
      [-1.2, -1.15],
      [1.2, -1.15],
      [-1.2, 1.15],
      [1.2, 1.15],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.16, 10), brassMat);
      leg.position.set(lx, 0.08, lz);
      bedGrp.add(leg);
    });

    // Deep tufted velvet headboard + brass inlay bars
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.86, 1.38, 0.18), velvetMat);
    headboard.position.set(0, 0.82, -1.26);
    headboard.castShadow = true;
    const hbFrame = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.06, 0.2), brassMat);
    hbFrame.position.set(0, 1.52, -1.26);
    bedGrp.add(headboard, hbFrame);
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.88, 6, 10), velvetMat);
      tuft.scale.set(1.1, 1.0, 0.35);
      tuft.position.set(i * 0.52, 0.82, -1.15);
      bedGrp.add(tuft);
    }

    // Thick hotel mattress
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(2.44, 0.28, 2.34),
      makeMat('#FFFFFF', 0.9, 0.0)
    );
    mattress.position.set(0, 0.52, 0.02);

    // Layered quilted comforter + turned-back crisp sheet + folded terracotta throw blanket
    const sheetFold = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.12, 0.42),
      makeMat('#F8FAFC', 0.92, 0.0)
    );
    sheetFold.position.set(0, 0.65, -0.46);
    const duvet = new THREE.Mesh(
      new THREE.BoxGeometry(2.54, 0.2, 1.62),
      makeMat(isCondo ? '#0B6E69' : '#E07A5F', 0.9, 0.0)
    );
    duvet.position.set(0, 0.6, 0.42);
    duvet.castShadow = true;
    const throwBlanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.56, 0.09, 0.58),
      makeMat(isCondo ? '#D9A033' : '#1E3A5F', 0.92, 0.0)
    );
    throwBlanket.position.set(0, 0.69, 0.86);

    // 4 Plump layered pillows + central gold lumbar cushion
    const pillowWhite = makeMat('#F8FAFC', 0.92, 0.0);
    const pillowAccent = makeMat(isCondo ? '#CBD5E1' : '#F4D35E', 0.88, 0.0);
    [-0.64, 0.64].forEach((px) => {
      const backP = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.48), pillowWhite);
      backP.scale.set(1, 0.85, 1);
      backP.position.set(px, 0.78, -0.86);
      backP.rotation.x = 0.26;
      const frontP = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.36), pillowAccent);
      frontP.position.set(px, 0.74, -0.58);
      frontP.rotation.x = 0.28;
      bedGrp.add(backP, frontP);
    });
    const lumbar = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.48, 6, 12), makeMat('#0B6E69', 0.9, 0.0));
    lumbar.rotation.z = Math.PI / 2;
    lumbar.position.set(0, 0.75, -0.42);
    bedGrp.add(bedBase, mattress, sheetFold, duvet, throwBlanket, lumbar);

    bedGrp.position.set(0, 0, -roomD / 2 + 1.55);
    root.add(bedGrp);

    // Twin modern floating nightstands + warm glowing brass bedside lamps
    [-2.05, 2.05].forEach((nx) => {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.48, 0.56),
        makeMat(isCondo ? '#334155' : '#6F492C', 0.5, 0.1)
      );
      stand.position.set(nx, 0.24, -roomD / 2 + 0.52);
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 12), brassMat);
      lampBase.position.set(nx, 0.59, -roomD / 2 + 0.52);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 0.26, 14),
        makeMat('#FFFBEB', 0.5, 0.0, { emissive: '#FDE68A', emissiveIntensity: 0.9 })
      );
      shade.position.set(nx, 0.84, -roomD / 2 + 0.52);
      root.add(stand, lampBase, shade);
    });

    // Large full-height mirrored Wardrobe Closet on the left wall
    const closetBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 2.7, 2.9),
      makeMat(isCondo ? '#1E293B' : '#7C4D2B', 0.48, 0.12)
    );
    closetBody.position.set(-roomW / 2 + 0.42, 1.35, -0.6);
    const mirrorL = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 2.25),
      makeMat('#E2E8F0', 0.08, 0.88)
    );
    mirrorL.rotation.y = Math.PI / 2;
    mirrorL.position.set(-roomW / 2 + 0.77, 1.36, -1.28);
    const mirrorR = mirrorL.clone();
    mirrorR.position.z = 0.08;
    root.add(closetBody, mirrorL, mirrorR);

    // Stylish Vanity Desk with round glowing backlit mirror & plush stool on the right wall
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.65), makeMat('#F8FAFC', 0.35, 0.1));
    desk.position.set(roomW / 2 - 0.42, 0.76, -0.5);
    const deskLeg = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.14), brassMat);
    deskLeg.position.set(roomW / 2 - 0.42, 0.37, -1.18);
    const deskLeg2 = deskLeg.clone();
    deskLeg2.position.z = 0.18;
    const vMirror = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      makeMat('#E0F2FE', 0.08, 0.85, { emissive: '#FEF3C7', emissiveIntensity: 0.42 })
    );
    vMirror.rotation.y = -Math.PI / 2;
    vMirror.position.set(roomW / 2 - 0.08, 1.56, -0.5);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.46, 14), velvetMat);
    stool.position.set(roomW / 2 - 1.1, 0.23, -0.5);
    root.add(desk, deskLeg, deskLeg2, vMirror, stool);

    // Gorgeous framed artwork right above the tufted headboard + window
    addFramedArt(INTERIOR_ARTWORKS[3], -2.8, 2.08, -roomD / 2 + 0.1, 1.32, 1.72, 0);
    addFramedArt(INTERIOR_ARTWORKS[2], 0, 2.25, -roomD / 2 + 0.1, 1.95, 1.36, 0);
    addWindow('right', 1.8, 2.5, 2.0);
    addPlant(-4.1, 2.8, 1.15);
    addPlant(3.8, 2.9, 0.95);

    addDoorPortal('sala', 'Sala', 'front', -1.8, '#0B6E69');
    addDoorPortal('bano', 'Baño', 'front', 1.8, '#0284C7');

    colliders.push(
      createBoxCollider(0, -roomD / 2 + 1.55, 2.8, 2.6, 0.1),
      createBoxCollider(-2.05, -roomD / 2 + 0.52, 0.78, 0.62, 0.08),
      createBoxCollider(2.05, -roomD / 2 + 0.52, 0.78, 0.62, 0.08),
      createBoxCollider(-roomW / 2 + 0.42, -0.6, 0.75, 2.95, 0.08),
      createBoxCollider(roomW / 2 - 0.42, -0.5, 0.72, 1.68, 0.08)
    );
    spawnX = 0;
    spawnZ = 2.0;
  }

  // =====================================================
  // ROOM 3: COCINA (Modern Marble Kitchen + Island Bar)
  // =====================================================
  else if (roomId === 'cocina') {
    const cabMat = makeMat(isCondo ? '#1E293B' : '#0B6E69', 0.42, 0.12);
    const marbleMat = makeMat('#F8FAFC', 0.22, 0.15);

    // Back counter + upper cabinets + backsplash
    const baseCab = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.88, 0.78), cabMat);
    baseCab.position.set(-0.6, 0.44, -roomD / 2 + 0.45);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(6.72, 0.08, 0.84), marbleMat);
    counterTop.position.set(-0.6, 0.92, -roomD / 2 + 0.45);
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.78, 0.42), makeMat('#F1F5F9', 0.45, 0.08));
    upperCab.position.set(-1.6, 2.28, -roomD / 2 + 0.26);
    root.add(baseCab, counterTop, upperCab);

    // Induction stovetop + glowing rings + steel range hood
    const stove = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.56), makeMat('#0F172A', 0.16, 0.6));
    stove.position.set(0.6, 0.97, -roomD / 2 + 0.45);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.56), makeMat('#CBD5E1', 0.25, 0.78));
    hood.position.set(0.6, 2.35, -roomD / 2 + 0.38);
    root.add(stove, hood);

    // Stainless Steel French-Door Fridge
    const fridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 2.25, 0.88),
      makeMat('#CBD5E1', 0.24, 0.82)
    );
    fridge.position.set(3.45, 1.125, -roomD / 2 + 0.52);
    const fLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.1, 0.9), makeMat('#334155', 0.4, 0.5));
    fLine.position.set(3.45, 1.15, -roomD / 2 + 0.52);
    root.add(fridge, fLine);

    // Central Marble Kitchen Island + 2 Barstools
    const island = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.15), cabMat);
    island.position.set(-0.2, 0.45, 0.0);
    const islandTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 1.32), marbleMat);
    islandTop.position.set(-0.2, 0.94, 0.0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.12, 14), makeMat('#D9A033', 0.3, 0.6));
    bowl.position.set(-0.6, 1.04, 0.0);
    root.add(island, islandTop, bowl);
    [-0.9, 0.5].forEach((bx) => {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.08, 12), makeMat('#E07A5F', 0.7, 0.05));
      seat.position.set(bx, 0.66, 0.92);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.64, 10), makeMat('#1E293B', 0.4, 0.6));
      leg.position.set(bx, 0.32, 0.92);
      root.add(seat, leg);
    });

    addFramedArt(INTERIOR_ARTWORKS[3], -3.6, 1.98, 0.2, 1.1, 1.4, Math.PI / 2);
    addWindow('right', -0.4, 2.6, 1.8);
    addPlant(3.9, 2.6, 0.95);

    addDoorPortal('sala', 'Sala', 'front', -1.8, '#0B6E69');
    addDoorPortal('comedor', 'Comedor', 'front', 1.8, '#C88A1E');

    colliders.push(
      createBoxCollider(-0.6, -roomD / 2 + 0.45, 6.7, 0.85, 0.1),
      createBoxCollider(3.45, -roomD / 2 + 0.52, 1.25, 0.92, 0.1),
      createBoxCollider(-0.2, 0.0, 3.4, 1.38, 0.12)
    );
    spawnX = 0;
    spawnZ = 2.1;
  }

  // =====================================================
  // ROOM 4: COMEDOR (Warm 6-Seat Dining Room)
  // =====================================================
  else if (roomId === 'comedor') {
    const woodMat = makeMat(isCondo ? '#1E293B' : '#7C4D2B', 0.48, 0.12);
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.5), woodMat);
    tableTop.position.set(0, 0.78, -0.2);
    tableTop.castShadow = true;
    const pedL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 0.95), makeMat('#1E293B', 0.4, 0.4));
    pedL.position.set(-1.1, 0.37, -0.2);
    const pedR = pedL.clone();
    pedR.position.x = 1.1;
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 12), makeMat('#F8FAFC', 0.3, 0.1));
    vase.position.set(0, 0.98, -0.2);
    const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), makeMat('#F472B6', 0.7, 0.0));
    flower.position.set(0, 1.22, -0.2);
    root.add(tableTop, pedL, pedR, vase, flower);

    // 6 Sculpted dining chairs
    const chairMat = makeMat(isCondo ? '#475569' : '#0B6E69', 0.75, 0.04);
    [-1.05, 0, 1.05].forEach((cx) => {
      [-1.18, 0.78].forEach((cz) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.48), chairMat);
        seat.position.set(cx, 0.46, cz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.08), chairMat);
        back.position.set(cx, 0.72, cz + (cz > -0.2 ? 0.2 : -0.2));
        root.add(seat, back);
      });
    });

    // Sideboard credenza
    const sideboard = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.8, 0.56), woodMat);
    sideboard.position.set(0, 0.4, -roomD / 2 + 0.38);
    root.add(sideboard);

    // Linear brass pendant light suspended over dining table
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 0.16),
      makeMat('#FEF3C7', 0.2, 0.4, { emissive: '#FDE68A', emissiveIntensity: 1.0 })
    );
    bar.position.set(0, 2.75, -0.2);
    root.add(bar);

    addFramedArt(INTERIOR_ARTWORKS[2], 0, 2.05, -roomD / 2 + 0.1, 2.35, 1.55, 0);
    addWindow('right', -0.2, 2.8, 2.05);
    addPlant(-3.8, -2.9, 1.15);

    addDoorPortal('sala', 'Sala', 'front', -1.8, '#0B6E69');
    addDoorPortal('cocina', 'Cocina', 'front', 1.8, '#D97706');

    colliders.push(
      createBoxCollider(0, -0.2, 3.5, 2.25, 0.1),
      createBoxCollider(0, -roomD / 2 + 0.38, 3.2, 0.65, 0.08)
    );
    spawnX = 0;
    spawnZ = 2.2;
  }

  // =====================================================
  // ROOM 5: BAÑO (Spa Rain Shower + Deep Soaking Tub)
  // =====================================================
  else {
    const stoneMat = makeMat('#F8FAFC', 0.2, 0.1);
    const chromeMat = makeMat('#E2E8F0', 0.14, 0.9);

    // Freestanding soaking tub
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.96), stoneMat);
    tub.position.set(-2.3, 0.31, -roomD / 2 + 0.78);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(1.66, 0.74),
      makeMat('#38BDF8', 0.12, 0.15, { transparent: true, opacity: 0.72 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(-2.3, 0.58, -roomD / 2 + 0.78);
    root.add(tub, water);

    // Walk-in rain shower with glass partition
    const tray = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 1.75), makeMat('#CBD5E1', 0.4, 0.1));
    tray.position.set(2.9, 0.04, -roomD / 2 + 1.0);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.2, 1.75),
      makeMat('#E0F2FE', 0.05, 0.15, { transparent: true, opacity: 0.32 })
    );
    glass.position.set(1.9, 1.1, -roomD / 2 + 1.0);
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 14), chromeMat);
    showerHead.position.set(2.9, 2.38, -roomD / 2 + 0.72);
    root.add(tray, glass, showerHead);

    // Double vanity sink + backlit LED mirror
    const vanity = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.78, 0.64),
      makeMat(isCondo ? '#1E293B' : '#8D5F3C', 0.48, 0.1)
    );
    vanity.position.set(0, 0.39, -roomD / 2 + 0.42);
    const sinkTop = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.08, 0.68), stoneMat);
    sinkTop.position.set(0, 0.81, -roomD / 2 + 0.42);
    const ledMirror = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 1.05, 0.06),
      makeMat('#E0F2FE', 0.08, 0.85, { emissive: '#BAE6FD', emissiveIntensity: 0.45 })
    );
    ledMirror.position.set(0, 1.72, -roomD / 2 + 0.08);
    root.add(vanity, sinkTop, ledMirror);

    // Modern porcelain toilet
    const wcBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.62), stoneMat);
    wcBase.position.set(-roomW / 2 + 0.48, 0.22, 0.45);
    const wcTank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.24), stoneMat);
    wcTank.position.set(-roomW / 2 + 0.28, 0.65, 0.45);
    root.add(wcBase, wcTank);

    addFramedArt(INTERIOR_ARTWORKS[3], roomW / 2 - 0.1, 1.9, 1.15, 0.96, 1.28, -Math.PI / 2);
    addPlant(-3.4, 2.2, 0.95);

    addDoorPortal('sala', 'Sala', 'front', -1.6, '#0B6E69');
    addDoorPortal('cuarto', 'Cuarto', 'front', 1.6, '#6D28D9');

    colliders.push(
      createBoxCollider(-2.3, -roomD / 2 + 0.78, 1.95, 1.02, 0.1),
      createBoxCollider(0, -roomD / 2 + 0.42, 2.4, 0.7, 0.1),
      createBoxCollider(1.9, -roomD / 2 + 1.0, 0.18, 1.8, 0.1)
    );
    spawnX = 0;
    spawnZ = 1.6;
  }

  // Player avatar standing cleanly inside the room WITH bright overhead emerald/gold identity beacon!
  const player = buildCompositeCharacter(initialAppearance, 1.06);
  attachPlayerMarker(player);
  player.group.position.set(spawnX, 0, spawnZ);
  player.group.rotation.y = Math.PI;
  root.add(player.group);

  const updatePlayerAppearance = (app: CharacterAppearance) => {
    syncCharacterAppearance(player, app);
  };

  const dispose = () => {
    textures.forEach((t) => t.dispose());
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    groundMesh,
    colliders,
    bounds: {
      minX: -roomW / 2 + 0.42,
      maxX: roomW / 2 - 0.42,
      minZ: -roomD / 2 + 0.42,
      maxZ: roomD / 2 - 0.42,
      wallH,
    },
    player,
    tvHitMesh,
    artworkTargets,
    doorTargets,
    updatePlayerAppearance,
    dispose,
  };
}
