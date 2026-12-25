import * as THREE from 'three';
import posterLatinPop from '../assets/images/poster_latin_pop_1798173295547.jpg';
import posterRiverArt from '../assets/images/poster_river_art_1798173296161.jpg';
import posterSiamIdol from '../assets/images/poster_siam_idol_1798173296879.jpg';
import { CharacterAppearance } from '../types/game';
import {
  ArticulatedCharacter,
  buildCompositeCharacter,
  makeMat,
  syncCharacterAppearance,
} from './characterBuilder';
import { BoxCollider, createBoxCollider } from './collision';

export type InteriorKind = 'house' | 'condo';

export interface InteriorArtworkMeta {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  imageUrl: string;
}

export const INTERIOR_ARTWORKS: InteriorArtworkMeta[] = [
  {
    id: 'art_latin',
    title: 'Noche de Verano Urbana',
    artist: 'Inspirado en pop urbano latino',
    subtitle: 'Edición serigrafía neón · Colección del salón',
    imageUrl: posterLatinPop,
  },
  {
    id: 'art_siam',
    title: 'Estrella de Siam',
    artist: 'Arte pop contemporáneo del sudeste asiático',
    subtitle: 'Retrato editorial de escenario · Orquídeas y neón',
    imageUrl: posterSiamIdol,
  },
  {
    id: 'art_river',
    title: 'Templos al Atardecer',
    artist: 'Galería del Río',
    subtitle: 'Óleo acrílico contemporáneo · Vista dorada',
    imageUrl: posterRiverArt,
  },
];

export interface HomeInteriorHandles {
  root: THREE.Group;
  groundMesh: THREE.Mesh;
  colliders: BoxCollider[];
  player: ArticulatedCharacter;
  tvHitMesh: THREE.Mesh;
  artworkTargets: Map<string, THREE.Object3D>;
  doorHitMesh: THREE.Mesh;
  updatePlayerAppearance: (appearance: CharacterAppearance) => void;
  dispose: () => void;
}

function createFloorTexture(kind: InteriorKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  if (kind === 'condo') {
    // Sleek light marble tiles
    ctx.fillStyle = '#ECEFF3';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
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
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 42, 0);
      ctx.quadraticCurveTo(i * 42 + 24, 128, i * 42 - 18, 256);
      ctx.stroke();
    }
  } else {
    // Warm modern teak hardwood planks
    ctx.fillStyle = '#C6976A';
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
  t.repeat.set(5, 4);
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

  // Subtle music visualizer bars
  for (let i = 0; i < 20; i++) {
    const h = 22 + Math.sin(i * 0.7) * 20 + ((i * 19) % 45);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(56 + i * 20, 240 - h, 10, h);
  }

  // Red YouTube play badge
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

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Smart TV · Toca para abrir YouTube', 256, 192);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildHomeInterior(
  kind: InteriorKind,
  initialAppearance: CharacterAppearance
): HomeInteriorHandles {
  const isCondo = kind === 'condo';
  const root = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const artworkTargets = new Map<string, THREE.Object3D>();
  const textures: THREE.Texture[] = [];

  const roomW = isCondo ? 12.6 : 12.2;
  const roomD = isCondo ? 9.6 : 9.4;
  const wallH = 3.9;

  // Textured floor (teak wood for house, sleek marble for apartment)
  const floorTex = createFloorTexture(kind);
  textures.push(floorTex);
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    makeMat('#FFFFFF', isCondo ? 0.28 : 0.62, isCondo ? 0.12 : 0.04, { map: floorTex })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Walls (soft airy alabaster for house, sleek warm-slate & white for condo)
  const wallMat = makeMat(isCondo ? '#E8ECEF' : '#FAF6EE', 0.88, 0.02);
  const accentWallMat = makeMat(isCondo ? '#1F2937' : '#D9D0C1', 0.8, 0.04);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, wallH, 0.22), accentWallMat);
  backWall.position.set(0, wallH / 2, -roomD / 2);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH, roomD), wallMat);
  leftWall.position.set(-roomW / 2, wallH / 2, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH, roomD), wallMat);
  rightWall.position.set(roomW / 2, wallH / 2, 0);
  root.add(backWall, leftWall, rightWall);

  // Large panoramic window on the right wall overlooking daylight/skyline
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.5),
    makeMat(isCondo ? '#BAE6FD' : '#DDF3EC', 0.2, 0.1, {
      emissive: isCondo ? '#7DD3FC' : '#A7F3D0',
      emissiveIntensity: 0.48,
    })
  );
  winGlow.rotation.y = -Math.PI / 2;
  winGlow.position.set(roomW / 2 - 0.13, 1.95, 0.4);
  const winFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 2.66, 4.56),
    makeMat('#1E293B', 0.35, 0.45)
  );
  winFrame.position.set(roomW / 2 - 0.11, 1.95, 0.4);
  root.add(winFrame, winGlow);

  // Exit front door on the left-front corner (tap to exit back to city!)
  const doorMat = makeMat(isCondo ? '#1E293B' : '#7C4D2B', 0.55, 0.15);
  const doorHitMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 1.25), doorMat);
  doorHitMesh.position.set(-roomW / 2 + 0.16, 1.125, 2.4);
  const handle = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 10),
    makeMat('#D9A033', 0.22, 0.85)
  );
  handle.position.set(-roomW / 2 + 0.28, 1.05, 2.0);
  doorHitMesh.userData.interact = 'door';
  root.add(doorHitMesh, handle);

  // Ceiling light trim strip
  const ceilingLight = new THREE.Mesh(
    new THREE.BoxGeometry(roomW * 0.55, 0.06, 0.18),
    makeMat('#FFFBEB', 0.2, 0.0, { emissive: '#FEF3C7', emissiveIntensity: 0.9 })
  );
  ceilingLight.position.set(0, 3.82, -1.2);
  root.add(ceilingLight);

  // Media console + Wall-mounted 65"/75" Smart TV (clickable to open working YouTube iframe!)
  const tvConsole = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.52, 0.58),
    makeMat(isCondo ? '#111827' : '#8D5F3C', 0.48, 0.18)
  );
  tvConsole.position.set(-1.1, 0.26, -roomD / 2 + 0.52);
  tvConsole.castShadow = true;

  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(isCondo ? 3.2 : 2.8, isCondo ? 1.82 : 1.62, 0.09),
    makeMat('#0B0F17', 0.28, 0.65)
  );
  tvFrame.position.set(-1.1, 1.88, -roomD / 2 + 0.24);
  const tvTex = createTvPreviewTexture();
  textures.push(tvTex);
  const tvHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(isCondo ? 3.04 : 2.66, isCondo ? 1.68 : 1.48),
    new THREE.MeshBasicMaterial({ map: tvTex })
  );
  tvHitMesh.position.set(-1.1, 1.88, -roomD / 2 + 0.295);
  tvHitMesh.userData.interact = 'tv';
  root.add(tvConsole, tvFrame, tvHitMesh);

  // Cozy Living Room Area Rug + Modern Sectional Sofa + Glass Coffee Table
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.025, 2.8),
    makeMat(isCondo ? '#CBD5E1' : '#E7DCC8', 0.96, 0.0)
  );
  rug.position.set(-1.1, 0.015, -0.6);
  rug.receiveShadow = true;
  root.add(rug);

  const sofaMat = makeMat(isCondo ? '#334155' : '#0B6E69', 0.85, 0.02);
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.42, 0.95), sofaMat);
  sofaBase.position.set(-1.1, 0.26, 0.72);
  sofaBase.castShadow = true;
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.56, 0.22), sofaMat);
  sofaBack.position.set(-1.1, 0.68, 1.1);
  const sofaArmL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.95), sofaMat);
  sofaArmL.position.set(-2.45, 0.44, 0.72);
  const sofaArmR = sofaArmL.clone();
  sofaArmR.position.x = 0.25;
  const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.14), makeMat('#FBBF24', 0.8, 0.0));
  pillow1.position.set(-2.05, 0.62, 0.86);
  const pillow2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.14), makeMat('#F472B6', 0.8, 0.0));
  pillow2.position.set(-0.15, 0.62, 0.86);
  root.add(sofaBase, sofaBack, sofaArmL, sofaArmR, pillow1, pillow2);

  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 0.78),
    makeMat(isCondo ? '#93C5FD' : '#A9764E', 0.18, 0.35, { transparent: isCondo, opacity: isCondo ? 0.68 : 1 })
  );
  tableTop.position.set(-1.1, 0.42, -0.62);
  const tableBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.38, 0.46),
    makeMat('#1E293B', 0.4, 0.45)
  );
  tableBase.position.set(-1.1, 0.19, -0.62);
  root.add(tableTop, tableBase);

  // Cozy King Bed Alcove on the right side of the home
  const bedFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.36, 2.35),
    makeMat(isCondo ? '#1E293B' : '#7C4D2B', 0.58, 0.12)
  );
  bedFrame.position.set(3.8, 0.18, -2.8);
  bedFrame.castShadow = true;
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(2.02, 0.24, 2.2),
    makeMat('#F8FAFC', 0.9, 0.0)
  );
  mattress.position.set(3.8, 0.48, -2.8);
  const duvet = new THREE.Mesh(
    new THREE.BoxGeometry(2.06, 0.18, 1.48),
    makeMat(isCondo ? '#0B6E69' : '#E07A5F', 0.88, 0.0)
  );
  duvet.position.set(3.8, 0.54, -2.42);
  const headB = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.05, 0.16),
    makeMat(isCondo ? '#334155' : '#9C6B43', 0.65, 0.08)
  );
  headB.position.set(3.8, 0.72, -3.96);
  root.add(bedFrame, mattress, duvet, headB);

  // Potted indoor tropical plants
  const potMat = makeMat('#E5E7EB', 0.72, 0.04);
  const leafMat = makeMat('#2E8B57', 0.72, 0.02);
  [
    [-4.8, -3.6],
    [1.8, -3.8],
    [5.2, 3.2],
  ].forEach(([px, pz]) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.46, 12), potMat);
    pot.position.set(px, 0.23, pz);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), leafMat);
    bush.position.set(px, 0.72, pz);
    root.add(pot, bush);
  });

  // Helper to mount gorgeous framed gallery posters on the walls!
  const addFramedArt = (
    art: InteriorArtworkMeta,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY = 0
  ) => {
    const tex = loader.load(art.imageUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.push(tex);
    const frameGrp = new THREE.Group();
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.08),
      makeMat('#1E293B', 0.35, 0.45)
    );
    const goldEdge = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.09),
      makeMat('#D9A033', 0.25, 0.78)
    );
    const canvasMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    canvasMesh.position.z = 0.052;
    canvasMesh.userData.artId = art.id;
    border.userData.artId = art.id;
    frameGrp.add(border, goldEdge, canvasMesh);
    frameGrp.position.set(x, y, z);
    frameGrp.rotation.y = rotY;
    root.add(frameGrp);
    artworkTargets.set(art.id, frameGrp);
  };

  // Mount the 3 framed real-art artist posters cleanly around the living space!
  addFramedArt(INTERIOR_ARTWORKS[0], -roomW / 2 + 0.17, 2.05, -0.6, 1.45, 1.9, Math.PI / 2);
  addFramedArt(INTERIOR_ARTWORKS[1], 1.65, 2.05, -roomD / 2 + 0.18, 1.35, 1.78, 0);
  addFramedArt(INTERIOR_ARTWORKS[2], -4.25, 2.05, -roomD / 2 + 0.18, 1.65, 1.24, 0);

  // Solid interior colliders so player never walks through walls or furniture!
  const colliders: BoxCollider[] = [
    createBoxCollider(-1.1, 0.72, 2.9, 1.0, 0.08), // Sofa
    createBoxCollider(-1.1, -0.62, 1.5, 0.78, 0.08), // Coffee table
    createBoxCollider(-1.1, -roomD / 2 + 0.52, 3.4, 0.65, 0.08), // TV console
    createBoxCollider(3.8, -2.8, 2.2, 2.4, 0.1), // Bed
    { minX: -20, maxX: -roomW / 2 + 0.1, minZ: -20, maxZ: 20 },
    { minX: roomW / 2 - 0.1, maxX: 20, minZ: -20, maxZ: 20 },
    { minX: -20, maxX: 20, minZ: -20, maxZ: -roomD / 2 + 0.1 },
    { minX: -20, maxX: 20, minZ: roomD / 2 - 0.1, maxZ: 20 },
  ];

  // Player avatar standing warmly inside the living room
  const player = buildCompositeCharacter(initialAppearance, 1.08);
  player.group.position.set(-1.1, 0, 2.65);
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
    player,
    tvHitMesh,
    artworkTargets,
    doorHitMesh,
    updatePlayerAppearance,
    dispose,
  };
}
