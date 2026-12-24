import * as THREE from 'three';
import { ACCESSORIES, OUTFITS } from '../data/worldMeta';
import { CharacterAppearance } from '../types/game';

export interface ArticulatedCharacter {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  shirtMeshes: THREE.Mesh[];
  pantsMeshes: THREE.Mesh[];
  trimMeshes: THREE.Mesh[];
  skinMeshes: THREE.Mesh[];
  hairMeshes: THREE.Mesh[];
  accessoryGroup: THREE.Group;
}

export function makeMat(
  color: string | number,
  roughness = 0.72,
  metalness = 0.04,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

export function addGroundShadowDisc(
  parent: THREE.Object3D,
  rx: number,
  rz: number,
  opacity = 0.18
) {
  const geo = new THREE.CircleGeometry(1, 20);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0f2a30,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  m.scale.set(rx, rz, 1);
  parent.add(m);
}

export function applyAccessoryToCharacter(char: ArticulatedCharacter, accessoryId: string) {
  while (char.accessoryGroup.children.length > 0) {
    const child = char.accessoryGroup.children.pop()!;
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  }
  const acc = ACCESSORIES.find((a) => a.id === accessoryId);
  if (!acc || acc.kind === 'none') return;

  if (acc.kind === 'hat') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.46, 0.04, 18),
      makeMat(acc.colorHex, 0.85, 0.02)
    );
    brim.position.y = 0.24;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.16, 16),
      makeMat(acc.colorHex, 0.8, 0.02)
    );
    crown.position.y = 0.32;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.255, 0.04, 16),
      makeMat('#0B6E69', 0.6, 0.1)
    );
    band.position.y = 0.27;
    char.accessoryGroup.add(brim, crown, band);
  } else if (acc.kind === 'glasses') {
    const frameMat = makeMat(acc.colorHex, 0.22, 0.7);
    const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.03), frameMat);
    lLens.position.set(-0.095, 0.02, 0.22);
    const rLens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.03), frameMat);
    rLens.position.set(0.095, 0.02, 0.22);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.025), frameMat);
    bridge.position.set(0, 0.03, 0.22);
    char.accessoryGroup.add(lLens, rLens, bridge);
  } else if (acc.kind === 'scarf') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.055, 8, 18),
      makeMat(acc.colorHex, 0.7, 0.15)
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.22;
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.3, 0.04),
      makeMat(acc.colorHex, 0.7, 0.15)
    );
    tail.position.set(0.12, -0.35, 0.16);
    char.accessoryGroup.add(scarf, tail);
  } else if (acc.kind === 'bag') {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.025, 6, 16),
      makeMat(acc.colorHex, 0.65, 0.15)
    );
    strap.position.set(0, -0.45, 0);
    strap.rotation.y = Math.PI / 4;
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.12),
      makeMat(acc.colorHex, 0.55, 0.2)
    );
    pouch.position.set(0.29, -0.62, 0.04);
    char.accessoryGroup.add(strap, pouch);
  } else if (acc.kind === 'garland') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.04, 8, 16),
      makeMat(acc.colorHex, 0.6, 0.1)
    );
    ring.rotation.x = Math.PI / 2.3;
    ring.position.set(0, -0.23, 0.06);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 8),
      makeMat('#DC2626', 0.7, 0.0)
    );
    blossom.position.set(0, -0.31, 0.22);
    char.accessoryGroup.add(ring, blossom);
  }
}

export function buildCompositeCharacter(
  appearance: CharacterAppearance,
  scale = 1
): ArticulatedCharacter {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const outfit = OUTFITS.find((o) => o.id === appearance.outfitId) ?? OUTFITS[0];
  const skinMat = makeMat(appearance.skinColor, 0.78, 0.0);
  const hairMat = makeMat(appearance.hairColor, 0.85, 0.05);
  const shirtMat = makeMat(outfit.shirtHex, 0.68, 0.06);
  const pantsMat = makeMat(outfit.pantsHex, 0.8, 0.02);
  const trimMat = makeMat(outfit.trimHex, 0.42, 0.32);
  const shoeMat = makeMat('#242A34', 0.62, 0.1);

  addGroundShadowDisc(group, 0.38, 0.34, 0.22);

  const legGeo = new THREE.BoxGeometry(0.16, 0.44, 0.16);
  const shoeGeo = new THREE.BoxGeometry(0.17, 0.09, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.11, 0.44, 0);
  leftLeg.geometry.translate(0, -0.22, 0);
  leftLeg.castShadow = true;
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.position.set(0, -0.42, 0.04);
  leftLeg.add(lShoe);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo.clone(), pantsMat);
  rightLeg.position.set(0.11, 0.44, 0);
  rightLeg.geometry.translate(0, -0.22, 0);
  rightLeg.castShadow = true;
  const rShoe = new THREE.Mesh(shoeGeo.clone(), shoeMat);
  rShoe.position.set(0, -0.42, 0.04);
  rightLeg.add(rShoe);
  bodyGroup.add(rightLeg);

  const torsoW = appearance.gender === 'male' ? 0.48 : appearance.gender === 'female' ? 0.4 : 0.44;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.52, 0.28), shirtMat);
  torso.position.y = 0.7;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.03, 0.08, 0.3), trimMat);
  trim.position.y = 0.48;
  bodyGroup.add(trim);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.29), trimMat);
  collar.position.y = 0.94;
  bodyGroup.add(collar);

  const armGeo = new THREE.BoxGeometry(0.13, 0.42, 0.13);
  const handGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-(torsoW * 0.5 + 0.08), 0.9, 0);
  leftArm.geometry.translate(0, -0.18, 0);
  leftArm.castShadow = true;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.4, 0);
  leftArm.add(lHand);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo.clone(), shirtMat);
  rightArm.position.set(torsoW * 0.5 + 0.08, 0.9, 0);
  rightArm.geometry.translate(0, -0.18, 0);
  rightArm.castShadow = true;
  const rHand = new THREE.Mesh(handGeo.clone(), skinMat);
  rHand.position.set(0, -0.4, 0);
  rightArm.add(rHand);
  bodyGroup.add(rightArm);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.2;
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.4), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.44), hairMat);
  hairTop.position.set(0, 0.18, -0.01);
  headGroup.add(hairTop);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.34, 0.12), hairMat);
  hairBack.position.set(0, 0.02, -0.18);
  hairBack.visible = appearance.gender !== 'male';
  headGroup.add(hairBack);

  const eyeMat = makeMat('#111827', 0.3, 0.1);
  const eyeGeo = new THREE.BoxGeometry(0.055, 0.065, 0.02);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.09, 0.02, 0.205);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.09, 0.02, 0.205);
  headGroup.add(lEye, rEye);

  const accessoryGroup = new THREE.Group();
  headGroup.add(accessoryGroup);

  group.scale.setScalar(scale);

  const character: ArticulatedCharacter = {
    group,
    bodyGroup,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    shirtMeshes: [torso, leftArm, rightArm],
    pantsMeshes: [leftLeg, rightLeg],
    trimMeshes: [trim, collar],
    skinMeshes: [head, lHand, rHand],
    hairMeshes: [hairTop, hairBack],
    accessoryGroup,
  };

  applyAccessoryToCharacter(character, appearance.accessoryId);
  return character;
}

export function syncCharacterAppearance(char: ArticulatedCharacter, app: CharacterAppearance) {
  const outfit = OUTFITS.find((o) => o.id === app.outfitId) ?? OUTFITS[0];
  char.shirtMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.shirtHex));
  char.pantsMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.pantsHex));
  char.trimMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.trimHex));
  char.skinMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(app.skinColor));
  char.hairMeshes.forEach((m, i) => {
    (m.material as THREE.MeshStandardMaterial).color.set(app.hairColor);
    if (i === 1) m.visible = app.gender !== 'male';
  });
  applyAccessoryToCharacter(char, app.accessoryId);
}

/** Articulated patrolling police officer with navy/khaki uniform, peaked cap & golden badge */
export function buildPoliceOfficer(scale = 0.96): ArticulatedCharacter {
  const officer = buildCompositeCharacter(
    {
      gender: 'male',
      skinColor: '#DFAC82',
      hairColor: '#1E212B',
      outfitId: 'out_business',
      accessoryId: 'acc_none',
    },
    scale
  );
  // Crisp uniform color override (slate-navy jacket, dark trousers, golden badge trim)
  officer.shirtMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set('#1E3A5F'));
  officer.pantsMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set('#0F172A'));
  officer.trimMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set('#D9A033'));

  // Peaked police cap with visor + shiny gold emblem
  const capBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.25, 0.14, 14),
    makeMat('#1E3A5F', 0.55, 0.15)
  );
  capBand.position.y = 0.25;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.04, 0.22),
    makeMat('#0F172A', 0.35, 0.3)
  );
  visor.position.set(0, 0.21, 0.2);
  const emblem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10),
    makeMat('#FBBF24', 0.22, 0.85)
  );
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 0.28, 0.25);

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.09, 0.04),
    makeMat('#FBBF24', 0.22, 0.85)
  );
  badge.position.set(0.11, 0.78, 0.15);

  officer.accessoryGroup.add(capBand, visor, emblem);
  officer.bodyGroup.add(badge);
  return officer;
}
