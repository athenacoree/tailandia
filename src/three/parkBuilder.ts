import * as THREE from 'three';
import { PARK_SPOTS } from '../data/parkMeta';
import { CharacterAppearance, ParkSpotId, ParkSpotMeta } from '../types/game';
import {
  ArticulatedCharacter,
  buildCompositeCharacter,
  buildPoliceOfficer,
  makeMat,
  syncCharacterAppearance,
} from './characterBuilder';

export interface ParkHandles {
  root: THREE.Group;
  spotTargets: Map<ParkSpotId, THREE.Object3D>;
  groundMesh: THREE.Mesh;
  player: ArticulatedCharacter;
  npcs: { char: ArticulatedCharacter; path: THREE.Vector3[]; seg: number; t: number; speed: number }[];
  ripple: THREE.Mesh;
  ferrisWheelRotor: THREE.Group;
  ferrisGondolas: THREE.Group[];
  carouselPlatform: THREE.Group;
  carouselHorses: THREE.Mesh[];
  swanBoats: THREE.Group[];
  fountainJets: THREE.Mesh[];
  butterflies: THREE.Mesh[];
  updatePlayerAppearance: (appearance: CharacterAppearance) => void;
  dispose: () => void;
}

function addLampPost(parent: THREE.Group, x: number, z: number, postMat: THREE.Material, bulbMat: THREE.Material) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 10), postMat);
  base.position.set(x, 0.12, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 2.15, 8), postMat);
  pole.position.set(x, 1.2, z);
  pole.castShadow = true;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.06), postMat);
  cross.position.set(x, 2.24, z);
  const bL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), bulbMat);
  bL.position.set(x - 0.3, 2.38, z);
  const bR = bL.clone();
  bR.position.set(x + 0.3, 2.38, z);
  parent.add(base, pole, cross, bL, bR);
}

function addParkBench(parent: THREE.Group, x: number, z: number, rotY: number, woodMat: THREE.Material, ironMat: THREE.Material) {
  const b = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.44), woodMat);
  seat.position.y = 0.36;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.07), woodMat);
  back.position.set(0, 0.56, -0.19);
  back.rotation.x = -0.14;
  const legGeo = new THREE.BoxGeometry(0.08, 0.36, 0.4);
  const lL = new THREE.Mesh(legGeo, ironMat);
  lL.position.set(-0.52, 0.18, 0);
  const lR = lL.clone();
  lR.position.set(0.52, 0.18, 0);
  b.add(seat, back, lL, lR);
  b.position.set(x, 0, z);
  b.rotation.y = rotY;
  parent.add(b);
}

function addFlowerBox(parent: THREE.Group, x: number, z: number, rotY: number, flowerColor: string, stoneMat: THREE.Material) {
  const box = new THREE.Group();
  const planter = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.32, 0.52), stoneMat);
  planter.position.y = 0.16;
  planter.castShadow = true;
  const foliage = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 0.4), makeMat('#3C9E76', 0.88, 0.0));
  foliage.position.y = 0.36;
  const fMat = makeMat(flowerColor, 0.65, 0.0);
  [-0.36, 0, 0.36].forEach((fx, i) => {
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.02, 8, 8), fMat);
    bl.position.set(fx, 0.5, (i % 2 === 0 ? 0.06 : -0.06));
    box.add(bl);
  });
  box.add(planter, foliage);
  box.position.set(x, 0, z);
  box.rotation.y = rotY;
  parent.add(box);
}

function addPicnicTable(parent: THREE.Group, x: number, z: number, umbColor: string, woodMat: THREE.Material) {
  const tbl = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 14), woodMat);
  top.position.y = 0.56;
  top.castShadow = true;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.56, 8), woodMat);
  ped.position.y = 0.28;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.55, 8), makeMat('#475569', 0.45, 0.45));
  pole.position.y = 1.25;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.42, 10), makeMat(umbColor, 0.62, 0.06));
  canopy.position.y = 2.04;
  canopy.castShadow = true;
  tbl.add(top, ped, pole, canopy);
  tbl.position.set(x, 0, z);
  parent.add(tbl);
}

function buildCurbedPath(parent: THREE.Group, x: number, z: number, w: number, d: number, rotY = 0) {
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.34, 0.055, d + 0.34),
    makeMat('#B8B2A6', 0.88, 0.02)
  );
  curb.position.set(x, 0.027, z);
  curb.rotation.y = rotY;
  curb.receiveShadow = true;

  const pave = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.08, d),
    makeMat('#FAF3E6', 0.82, 0.02, {
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  pave.position.set(x, 0.045, z);
  pave.rotation.y = rotY;
  pave.receiveShadow = true;
  parent.add(curb, pave);
}

function buildParkSpotGroup(
  meta: ParkSpotMeta,
  refs: {
    ferrisWheelRotor?: THREE.Group;
    ferrisGondolas: THREE.Group[];
    carouselPlatform?: THREE.Group;
    carouselHorses: THREE.Mesh[];
    swanBoats: THREE.Group[];
    fountainJets: THREE.Mesh[];
  }
): THREE.Group {
  const g = new THREE.Group();
  g.userData.spotId = meta.id;

  const goldMat = makeMat('#D9A033', 0.24, 0.8);
  const tealMat = makeMat('#0B6E69', 0.44, 0.16);
  const whiteMat = makeMat('#FAF9F6', 0.72, 0.04);
  const teakMat = makeMat('#A9764E', 0.78, 0.04);
  const waterMat = makeMat('#38BDD1', 0.12, 0.28, { transparent: true, opacity: 0.92 });
  const warmGlow = makeMat('#FEF08A', 0.25, 0.0, {
    emissive: '#F59E0B',
    emissiveIntensity: 0.75,
  });

  if (meta.id === 'fountain') {
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.55, 0.16, 32), makeMat('#F6F0E4', 0.82, 0.02));
    plaza.position.y = 0.08;
    plaza.receiveShadow = true;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.48, 0.44, 28), whiteMat);
    basin.position.y = 0.34;
    basin.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.1, 8, 28), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.54;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.16, 28), waterMat);
    water.position.y = 0.48;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 0.3, 22), whiteMat);
    tier2.position.y = 0.98;
    const water2 = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.12, 22), waterMat);
    water2.position.y = 1.14;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.45, 14), goldMat);
    stem.position.y = 1.24;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.96, 12), goldMat);
    finial.position.y = 2.34;
    const lotusMat = makeMat('#F472B6', 0.58, 0.0);
    const padMat = makeMat('#2E7D5E', 0.86, 0.0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 10), padMat);
      lp.position.set(Math.cos(a) * 1.52, 0.57, Math.sin(a) * 1.52);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lotusMat);
      fl.position.set(Math.cos(a) * 1.52, 0.65, Math.sin(a) * 1.52);
      g.add(lp, fl);
    }
    const jetMat = makeMat('#BAE6FD', 0.15, 0.1, { transparent: true, opacity: 0.82 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 1.35, 8), jetMat);
      jet.position.set(Math.cos(a) * 0.68, 1.62, Math.sin(a) * 0.68);
      jet.rotation.z = -Math.cos(a) * 0.45;
      jet.rotation.x = Math.sin(a) * 0.45;
      refs.fountainJets.push(jet);
      g.add(jet);
    }
    g.add(plaza, basin, rim, water, tier2, water2, stem, finial);
  } else if (meta.id === 'ferris') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.4), makeMat('#F5EFE3', 0.82, 0.02));
    deck.position.y = 0.11;
    const legGeo = new THREE.BoxGeometry(0.26, 5.2, 0.26);
    [
      [-1.35, 0.9, 0.35],
      [1.35, 0.9, -0.35],
      [-1.35, -0.9, 0.35],
      [1.35, -0.9, -0.35],
    ].forEach(([lx, lz, rz]) => {
      const leg = new THREE.Mesh(legGeo, whiteMat);
      leg.position.set(lx, 2.5, lz);
      leg.rotation.z = rz;
      leg.castShadow = true;
      g.add(leg);
    });
    const rotor = new THREE.Group();
    rotor.position.set(0, 4.7, 0);
    const rim1 = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.11, 10, 32), tealMat);
    rim1.position.z = -0.38;
    const rim2 = rim1.clone();
    rim2.position.z = 0.38;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.38, 16), goldMat);
    hub.rotation.x = Math.PI / 2;
    const hubLight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), warmGlow);
    hubLight.position.z = 0.72;
    rotor.add(rim1, rim2, hub, hubLight);

    const gondolaColors = ['#E07A5F', '#0B6E69', '#FBBF24', '#38BDF8', '#F472B6', '#A78BFA', '#34D399', '#FB923C'];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 6.5, 6), whiteMat);
      spoke.rotation.z = a;
      rotor.add(spoke);

      const podPivot = new THREE.Group();
      podPivot.position.set(Math.cos(a) * 3.25, Math.sin(a) * 3.25, 0);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.68, 0.68),
        makeMat(gondolaColors[i], 0.5, 0.12)
      );
      cabin.position.y = -0.38;
      cabin.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.74), whiteMat);
      cap.position.y = -0.02;
      podPivot.add(cabin, cap);
      refs.ferrisGondolas.push(podPivot);
      rotor.add(podPivot);
    }
    refs.ferrisWheelRotor = rotor;
    g.add(deck, rotor);
  } else if (meta.id === 'carousel') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.55, 0.24, 24), whiteMat);
    base.position.y = 0.12;
    base.castShadow = true;
    const platform = new THREE.Group();
    platform.position.y = 0.28;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.14, 22), makeMat('#FDE68A', 0.58, 0.15));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.8, 16), goldMat);
    core.position.y = 1.4;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.48, 1.35, 12), tealMat);
    roof.position.y = 3.35;
    roof.castShadow = true;
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(2.48, 2.48, 0.24, 16), goldMat);
    trim.position.y = 2.66;
    const topper = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), warmGlow);
    topper.position.y = 4.15;
    platform.add(floor, core, roof, trim, topper);

    const horseColors = ['#FAF9F6', '#F59E0B', '#F472B6', '#38BDF8', '#E07A5F', '#A78BFA'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 8), goldMat);
      pole.position.set(Math.cos(a) * 1.45, 1.3, Math.sin(a) * 1.45);
      const fig = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.26), makeMat(horseColors[i], 0.46, 0.12));
      fig.position.set(Math.cos(a) * 1.45, 1.1, Math.sin(a) * 1.45);
      fig.rotation.y = -a + Math.PI / 2;
      refs.carouselHorses.push(fig);
      platform.add(pole, fig);
    }
    refs.carouselPlatform = platform;
    g.add(base, platform);
  } else if (meta.id === 'boat_lake') {
    const bank = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.4, 0.18, 28), makeMat('#EFE6D5', 0.84, 0.02));
    bank.scale.set(1.05, 1, 0.88);
    bank.position.y = 0.09;
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.12, 28), waterMat);
    pond.scale.set(1.05, 1, 0.88);
    pond.position.y = 0.15;
    const br = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 4.95), teakMat);
    br.position.set(0, 0.56, 0);
    br.castShadow = true;
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 4.8), goldMat);
    railL.position.set(-0.52, 0.78, 0);
    const railR = railL.clone();
    railR.position.set(0.52, 0.78, 0);
    const makeSwan = (tint: string) => {
      const s = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.3, 1.0), makeMat(tint, 0.38, 0.08));
      body.position.y = 0.22;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.55, 8), makeMat(tint, 0.38, 0.08));
      neck.position.set(0, 0.55, 0.38);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), makeMat('#F97316', 0.45, 0.05));
      head.position.set(0, 0.82, 0.44);
      s.add(body, neck, head);
      return s;
    };
    const b1 = makeSwan('#FFFFFF');
    const b2 = makeSwan('#FDE68A');
    refs.swanBoats.push(b1, b2);
    g.add(bank, pond, br, railL, railR, b1, b2);
  } else if (meta.id === 'stage') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 3.2), teakMat);
    deck.position.y = 0.21;
    deck.castShadow = true;
    const backdrop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 0.22), tealMat);
    backdrop.position.set(0, 1.5, -1.25);
    const goldFrame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 0.28), goldMat);
    goldFrame.position.set(0, 2.66, -1.25);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.2, 3.2), makeMat('#FAF9F6', 0.65, 0.05));
    canopy.position.set(0, 3.25, -0.05);
    canopy.castShadow = true;
    [-2.5, 2.5].forEach((px) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 8), goldMat);
      p.position.set(px, 1.8, 1.25);
      g.add(p);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), warmGlow);
      l.position.set(px * 0.72, 2.95, 1.15);
      g.add(l);
    });
    // Colorful hanging bunting flags along stage front
    const buntColors = ['#F472B6', '#FBBF24', '#38BDF8', '#34D399', '#FB923C'];
    for (let i = 0; i < 5; i++) {
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 3), makeMat(buntColors[i], 0.6, 0.04));
      flag.rotation.x = Math.PI;
      flag.position.set(-1.6 + i * 0.8, 2.96, 1.48);
      g.add(flag);
    }
    g.add(deck, backdrop, goldFrame, canopy);
  } else if (meta.id === 'playground') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 3.5), makeMat('#BAE6FD', 0.84, 0.0));
    pad.position.y = 0.08;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.85, 1.2), makeMat('#FBBF24', 0.56, 0.06));
    tower.position.set(-0.75, 1.05, 0);
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.65, 4), makeMat('#E07A5F', 0.55, 0.08));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(-0.75, 2.3, 0);
    const slide = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 0.58), makeMat('#38BDF8', 0.32, 0.14));
    slide.position.set(0.45, 0.82, 0.25);
    slide.rotation.z = -0.52;
    const swBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), tealMat);
    swBar.position.set(0.95, 1.75, -0.85);
    const swL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.75, 0.1), whiteMat);
    swL.position.set(0.1, 0.88, -0.85);
    const swR = swL.clone();
    swR.position.set(1.8, 0.88, -0.85);
    g.add(pad, tower, cap, slide, swBar, swL, swR);
  } else if (meta.id === 'pavilion') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.24, 10), makeMat('#EFE8DC', 0.84, 0.02));
    base.position.y = 0.12;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.75, 8), teakMat);
      p.position.set(Math.cos(a) * 1.25, 1.05, Math.sin(a) * 1.25);
      g.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.15, 6), makeMat('#B4483D', 0.58, 0.1));
    roof.position.y = 2.48;
    roof.castShadow = true;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), goldMat);
    finial.position.y = 3.22;
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.42, 10), teakMat);
    table.position.y = 0.45;
    g.add(base, roof, finial, table);
  } else if (meta.id === 'exit_gate') {
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 2.9, 0.44), teakMat);
    pL.position.set(-1.75, 1.45, 0);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.set(1.75, 1.45, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.46, 0.68), tealMat);
    beam.position.set(0, 2.92, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.24, 1.18), goldMat);
    roof.position.set(0, 3.3, 0);
    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), warmGlow);
    l1.position.set(-1.75, 2.38, 0.36);
    const l2 = l1.clone();
    l2.position.set(1.75, 2.38, 0.36);
    g.add(pL, pR, beam, roof, l1, l2);
  } else {
    const accent =
      meta.id === 'tea_stall'
        ? '#EA580C'
        : meta.id === 'mango_stall'
          ? '#EAB308'
          : meta.id === 'flower_stall'
            ? '#EC4899'
            : '#0B6E69';
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.16, 2.05), teakMat);
    deck.position.y = 0.08;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.96, 1.35), whiteMat);
    counter.position.set(0, 0.64, 0);
    counter.castShadow = true;
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 2.0), makeMat(accent, 0.56, 0.08));
    awning.position.set(0, 1.9, 0.08);
    awning.rotation.x = 0.14;
    awning.castShadow = true;
    const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.15, 8);
    [-0.95, 0.95].forEach((px) => {
      const p = new THREE.Mesh(postGeo, teakMat);
      p.position.set(px, 1.26, 0.58);
      g.add(p);
    });
    const lantern1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), warmGlow);
    lantern1.position.set(-0.62, 1.62, 0.88);
    const lantern2 = lantern1.clone();
    lantern2.position.set(0.62, 1.62, 0.88);
    g.add(deck, counter, awning, lantern1, lantern2);
  }

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(meta.footprint.w + 0.6, Math.max(2.6, meta.footprint.h), meta.footprint.d + 0.6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = Math.max(2.6, meta.footprint.h) * 0.5;
  hitBox.userData.spotId = meta.id;
  g.add(hitBox);

  g.position.set(meta.position.x, 0, meta.position.z);
  return g;
}

export function buildParkScene(initialAppearance: CharacterAppearance): ParkHandles {
  const root = new THREE.Group();
  const spotTargets = new Map<ParkSpotId, THREE.Object3D>();
  const refs: {
    ferrisWheelRotor?: THREE.Group;
    ferrisGondolas: THREE.Group[];
    carouselPlatform?: THREE.Group;
    carouselHorses: THREE.Mesh[];
    swanBoats: THREE.Group[];
    fountainJets: THREE.Mesh[];
  } = {
    ferrisGondolas: [],
    carouselHorses: [],
    swanBoats: [],
    fountainJets: [],
  };

  // Vibrant sunlit green meadow blending cleanly into horizon fog
  const groundMesh = new THREE.Mesh(new THREE.CircleGeometry(72, 56), makeMat('#BCE1B8', 0.94, 0.0));
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Outer stone curb ring + crisp cream cobblestone central plaza around Lotus Fountain
  const outerCurb = new THREE.Mesh(new THREE.RingGeometry(3.2, 5.85, 40), makeMat('#B8B2A6', 0.88, 0.02));
  outerCurb.rotation.x = -Math.PI / 2;
  outerCurb.position.y = 0.025;
  const mainRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 5.55, 40), makeMat('#FAF3E6', 0.82, 0.02));
  mainRing.rotation.x = -Math.PI / 2;
  mainRing.position.y = 0.05;
  mainRing.receiveShadow = true;
  root.add(outerCurb, mainRing);

  // Crisp curbed avenues & walkways connecting every single ride, stall, pavilion, and exit gate
  buildCurbedPath(root, 0, 1.0, 2.3, 24.0); // Main N-S grand promenade (Stage -> Fountain -> Exit)
  buildCurbedPath(root, 0, 3.3, 22.0, 2.0); // South E-W avenue (Playground -> Tea/Mango -> Lake)
  buildCurbedPath(root, 0, -3.2, 18.0, 1.8); // North E-W avenue (Flower -> Souvenir)
  buildCurbedPath(root, -7.8, -5.6, 1.7, 9.2, 0.45); // Diagonal to Ferris Wheel
  buildCurbedPath(root, 7.6, -5.4, 1.7, 8.8, -0.45); // Diagonal to Carousel
  buildCurbedPath(root, -3.6, 7.4, 1.6, 7.8, -0.62); // Path to Makruk Pavilion

  // Decorative park furniture: benches, flower planters, picnic umbrellas
  const woodMat = makeMat('#A9764E', 0.78, 0.04);
  const ironMat = makeMat('#334155', 0.48, 0.55);
  const stoneMat = makeMat('#E5DFD3', 0.85, 0.02);
  const lampBulbMat = makeMat('#FEF9C3', 0.2, 0.0, {
    emissive: '#F59E0B',
    emissiveIntensity: 0.85,
  });

  // 8 ornate double-globe lampposts illuminating all park streets
  [
    [-3.8, 5.2],
    [3.8, 5.2],
    [-3.8, -5.2],
    [3.8, -5.2],
    [-2.0, 9.2],
    [2.0, 9.2],
    [-2.0, -7.8],
    [2.0, -7.8],
  ].forEach(([lx, lz]) => addLampPost(root, lx, lz, ironMat, lampBulbMat));

  // Benches with backrests framing the fountain plaza & promenade
  addParkBench(root, -4.6, 0.0, Math.PI / 2, woodMat, ironMat);
  addParkBench(root, 4.6, 0.0, -Math.PI / 2, woodMat, ironMat);
  addParkBench(root, -2.1, 7.4, Math.PI / 2, woodMat, ironMat);
  addParkBench(root, 2.1, 7.4, -Math.PI / 2, woodMat, ironMat);
  addParkBench(root, -2.1, -6.4, Math.PI / 2, woodMat, ironMat);
  addParkBench(root, 2.1, -6.4, -Math.PI / 2, woodMat, ironMat);

  // Cute blooming floral boxes around fountain plaza & entrance
  addFlowerBox(root, -3.0, 2.3, 0.7, '#F472B6', stoneMat);
  addFlowerBox(root, 3.0, 2.3, -0.7, '#FBBF24', stoneMat);
  addFlowerBox(root, -3.0, -2.3, -0.7, '#FB7185', stoneMat);
  addFlowerBox(root, 3.0, -2.3, 0.7, '#A78BFA', stoneMat);
  addFlowerBox(root, -2.6, 11.4, 0, '#F472B6', stoneMat);
  addFlowerBox(root, 2.6, 11.4, 0, '#FBBF24', stoneMat);

  // Colorful picnic umbrellas near the snack stalls
  addPicnicTable(root, -5.6, 7.0, '#E07A5F', woodMat);
  addPicnicTable(root, 5.4, 7.2, '#0B6E69', woodMat);
  addPicnicTable(root, 3.6, 7.8, '#FBBF24', woodMat);

  // Build all 12 interactive park attractions & stalls
  PARK_SPOTS.forEach((meta) => {
    const grp = buildParkSpotGroup(meta, refs);
    root.add(grp);
    spotTargets.set(meta.id, grp);
  });

  // Lush surrounding park tree groves + blooming pink frangipani trees (InstancedMesh)
  const treePositions: [number, number, number][] = [
    [-14.5, -10, 1.2],
    [-14.2, -3, 1.05],
    [-14.8, 5, 1.15],
    [-12.5, 11, 1.2],
    [-8.5, 13.5, 1.08],
    [8.2, 13.2, 1.15],
    [13.4, 10.2, 1.2],
    [15.4, 2.5, 1.1],
    [15.0, -5.5, 1.18],
    [13.2, -11.8, 1.2],
    [6.5, -14.2, 1.1],
    [-6.5, -14.2, 1.12],
    [-12.2, -13.2, 1.18],
    [0, -15.6, 1.25],
    [-18.5, 0, 1.4],
    [19.0, 0, 1.38],
    [-16.0, 15.5, 1.35],
    [16.5, 15.0, 1.35],
    [-3.2, -7.2, 0.85],
    [3.2, -7.2, 0.85],
    [-8.8, -0.5, 0.8],
    [9.4, -1.6, 0.82],
    [3.6, 9.8, 0.9],
    [-9.2, 8.8, 0.95],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.25, 8);
  const crownGeo = new THREE.SphereGeometry(0.8, 10, 8);
  const trunks = new THREE.InstancedMesh(trunkGeo, makeMat('#8C6239', 0.9, 0.0), treePositions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, makeMat('#FFFFFF', 0.82, 0.0), treePositions.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const palette = ['#3C9E76', '#4EB27E', '#F472B6', '#60BD87', '#35896B', '#F9A8D4'];
  treePositions.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.62 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 1.65 * s, z);
    dummy.scale.set(s * (0.94 + (i % 3) * 0.08), s * 0.88, s);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    cTmp.set(palette[i % palette.length]);
    crowns.setColorAt(i, cTmp);
  });
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  root.add(trunks, crowns);

  // Cute glowing butterflies circling the central lotus fountain
  const butterflies: THREE.Mesh[] = [];
  const bfColors = ['#FDE68A', '#F9A8D4', '#BAE6FD', '#FDBA74'];
  for (let i = 0; i < 6; i++) {
    const bf = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      makeMat(bfColors[i % bfColors.length], 0.35, 0.1, {
        emissive: bfColors[i % bfColors.length],
        emissiveIntensity: 0.35,
      })
    );
    bf.scale.set(1.2, 0.45, 0.9);
    root.add(bf);
    butterflies.push(bf);
  }

  // Tap-to-move ground ripple ring
  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.52, 24),
    new THREE.MeshBasicMaterial({
      color: '#0B6E69',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.1;
  root.add(ripple);

  // Player character starts inside the park promenade facing the lotus fountain
  const player = buildCompositeCharacter(initialAppearance, 1.08);
  player.group.position.set(0, 0, 9.2);
  player.group.rotation.y = Math.PI;
  root.add(player.group);

  // Visitors + 2 patrolling Police Officers keeping the park safe & welcoming
  const visitorConfigs: { char: ArticulatedCharacter; path: THREE.Vector3[]; speed: number }[] = [
    {
      char: buildCompositeCharacter(
        { gender: 'female', skinColor: '#F2C9A8', hairColor: '#1E212B', outfitId: 'out_island', accessoryId: 'acc_hat' },
        0.92
      ),
      path: [new THREE.Vector3(-4.4, 0, 0), new THREE.Vector3(0, 0, -4.4), new THREE.Vector3(4.4, 0, 0), new THREE.Vector3(0, 0, 4.4)],
      speed: 1.25,
    },
    {
      char: buildCompositeCharacter(
        { gender: 'male', skinColor: '#DFAC82', hairColor: '#1E212B', outfitId: 'out_casual', accessoryId: 'acc_glasses' },
        0.92
      ),
      path: [new THREE.Vector3(-6.2, 0, 3.3), new THREE.Vector3(6.2, 0, 3.3)],
      speed: 1.35,
    },
    {
      char: buildPoliceOfficer(0.96),
      path: [new THREE.Vector3(0, 0, 10.6), new THREE.Vector3(0, 0, 4.6), new THREE.Vector3(-5.0, 0, 3.3), new THREE.Vector3(0, 0, 4.6)],
      speed: 1.3,
    },
    {
      char: buildPoliceOfficer(0.96),
      path: [new THREE.Vector3(4.6, 0, -3.2), new THREE.Vector3(-4.6, 0, -3.2), new THREE.Vector3(0, 0, -7.8)],
      speed: 1.25,
    },
  ];
  const npcs = visitorConfigs.map((cfg) => {
    cfg.char.group.position.copy(cfg.path[0]);
    root.add(cfg.char.group);
    return { char: cfg.char, path: cfg.path, seg: 0, t: 0, speed: cfg.speed };
  });

  const updatePlayerAppearance = (app: CharacterAppearance) => {
    syncCharacterAppearance(player, app);
  };

  const dispose = () => {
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
    spotTargets,
    groundMesh,
    player,
    npcs,
    ripple,
    ferrisWheelRotor: refs.ferrisWheelRotor ?? new THREE.Group(),
    ferrisGondolas: refs.ferrisGondolas,
    carouselPlatform: refs.carouselPlatform ?? new THREE.Group(),
    carouselHorses: refs.carouselHorses,
    swanBoats: refs.swanBoats,
    fountainJets: refs.fountainJets,
    butterflies,
    updatePlayerAppearance,
    dispose,
  };
}
