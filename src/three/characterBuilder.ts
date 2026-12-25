import * as THREE from 'three';
import { ACCESSORIES, OUTFITS } from '../data/worldMeta';
import { CharacterAppearance, GenderOption, HairStyleId } from '../types/game';

export interface ArticulatedCharacter {
  group: THREE.Group;
  bodyGroup: THREE.Group; // Hips root bone
  spineGroup: THREE.Group; // Waist/Torso bone (counter-twist & breathing)
  headGroup: THREE.Group; // Head bone
  leftLeg: THREE.Group; // Left hip/thigh pivot
  rightLeg: THREE.Group; // Right hip/thigh pivot
  leftKnee: THREE.Group; // Left knee/shin pivot
  rightKnee: THREE.Group; // Right knee/shin pivot
  leftArm: THREE.Group; // Left shoulder/upper-arm pivot
  rightArm: THREE.Group; // Right shoulder/upper-arm pivot
  leftElbow: THREE.Group; // Left elbow/forearm pivot
  rightElbow: THREE.Group; // Right elbow/forearm pivot
  shirtMeshes: THREE.Mesh[];
  pantsMeshes: THREE.Mesh[];
  trimMeshes: THREE.Mesh[];
  skinMeshes: THREE.Mesh[];
  hairMeshes: THREE.Mesh[];
  hairStyleGroups: Record<HairStyleId, THREE.Group>;
  lashesGroup: THREE.Group;
  accessoryGroup: THREE.Group;
  phoneProp: THREE.Group;
  // Smooth biomechanical gait state (eliminates abrupt snapping & feet clipping into floor)
  gaitPhase: number;
  gaitWeight: number;
  holdingPhone: boolean;
  playerMarker?: THREE.Group;
  playerRing?: THREE.Mesh;
}

const THIGH_LEN = 0.39;
const SHIN_LEN = 0.38;
const SOLE_OFFSET = 0.036; // distance from knee bone bottom to bottom of shoe sole
const HIP_OFFSET_Y = 0.03; // vertical drop from bodyGroup origin to hip bone origin
const GROUND_PAD = 0.048; // keeps shoe soles gliding cleanly on top of grass/roads/pavers

const fabricTexCache: { tex: THREE.CanvasTexture | null } = { tex: null };
const hairTexCache: { tex: THREE.CanvasTexture | null } = { tex: null };

function getFabricTexture(): THREE.CanvasTexture {
  if (fabricTexCache.tex) return fabricTexCache.tex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(0,0,0,0.045)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 64; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(64, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  fabricTexCache.tex = tex;
  return tex;
}

function getHairStrandTexture(): THREE.CanvasTexture {
  if (hairTexCache.tex) return hairTexCache.tex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 3) {
    ctx.fillStyle = i % 6 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.1)';
    ctx.fillRect(i, 0, 1.5, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  hairTexCache.tex = tex;
  return tex;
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
  opacity = 0.22
) {
  const geo = new THREE.CircleGeometry(1, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0f2a30,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.scale.set(rx, rz, 1);
  parent.add(m);
}

function buildSculptedTorsoGeometry(gender: GenderOption): THREE.LatheGeometry {
  const shoulder = gender === 'male' ? 0.21 : gender === 'female' ? 0.172 : 0.188;
  const chest = gender === 'male' ? 0.192 : gender === 'female' ? 0.184 : 0.18;
  const waist = gender === 'male' ? 0.15 : gender === 'female' ? 0.122 : 0.14;
  const hip = gender === 'male' ? 0.162 : gender === 'female' ? 0.182 : 0.168;
  const pts = [
    new THREE.Vector2(0.01, -0.02),
    new THREE.Vector2(hip * 0.92, 0.0),
    new THREE.Vector2(hip, 0.08),
    new THREE.Vector2(waist, 0.21),
    new THREE.Vector2(chest, 0.36),
    new THREE.Vector2(shoulder, 0.48),
    new THREE.Vector2(shoulder * 0.7, 0.54),
    new THREE.Vector2(0.064, 0.56),
    new THREE.Vector2(0.01, 0.56),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.scale(1.06, 1.0, 0.74);
  geo.computeVertexNormals();
  return geo;
}

function defaultHairForGender(gender: GenderOption): HairStyleId {
  return gender === 'male' ? 'short_crop' : gender === 'female' ? 'long_wave' : 'bob';
}

/** Builds 6 distinct sculpted hairstyles that NEVER cover the forehead, eyebrows, or eyes */
function buildHairStyles(
  hairMat: THREE.MeshStandardMaterial
): {
  groups: Record<HairStyleId, THREE.Group>;
  allMeshes: THREE.Mesh[];
} {
  const allMeshes: THREE.Mesh[] = [];
  const register = (m: THREE.Mesh) => {
    m.castShadow = true;
    allMeshes.push(m);
    return m;
  };
  const tieMat = makeMat('#0B6E69', 0.45, 0.18);

  // Shared clean crown cap tilted BACK slightly so the entire face & forehead are 100% open
  const makeCrown = (y = 0.055, z = -0.025, scaleY = 1.05, thetaLen = Math.PI * 0.5) => {
    const cap = register(
      new THREE.Mesh(new THREE.SphereGeometry(0.168, 22, 16, 0, Math.PI * 2, 0, thetaLen), hairMat)
    );
    cap.scale.set(0.99, scaleY, 1.02);
    cap.position.set(0, y, z);
    cap.rotation.x = -0.34; // Tilts hairline cleanly above brow line!
    return cap;
  };

  // Back nape volume tucked nicely behind the ears
  const makeBackFill = (y = 0.0, z = -0.088, sy = 1.05) => {
    const back = register(new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 14), hairMat));
    back.scale.set(1.02, sy, 0.76);
    back.position.set(0, y, z);
    return back;
  };

  // Soft side temple strands swept BEHIND ears
  const makeSideSweep = (len = 0.12, y = 0.095, z = 0.03) => {
    const sL = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.032, len, 6, 10), hairMat));
    sL.position.set(-0.14, y, z);
    sL.rotation.z = -0.36;
    sL.rotation.x = -0.25;
    const sR = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.032, len, 6, 10), hairMat));
    sR.position.set(0.14, y, z);
    sR.rotation.z = 0.36;
    sR.rotation.x = -0.25;
    return [sL, sR];
  };

  // 1) Bob liso (chin-length sleek bob framing jaw BEHIND the cheeks)
  const bob = new THREE.Group();
  const bobBack = register(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.162, 0.24, 18, 1, false, Math.PI * 0.65, Math.PI * 1.7), hairMat));
  bobBack.rotation.y = Math.PI;
  bobBack.position.set(0, -0.055, -0.032);
  bob.add(makeCrown(0.052, -0.024), makeBackFill(-0.015, -0.085), bobBack, ...makeSideSweep(0.11, 0.088, 0.018));

  // 2) Melena larga ondulada (flowing wavy cascades tucked behind shoulders)
  const longWave = new THREE.Group();
  const cascadeC = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.112, 0.28, 8, 14), hairMat));
  cascadeC.scale.set(1.22, 1.0, 0.5);
  cascadeC.position.set(0, -0.13, -0.118);
  const waveL = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.26, 6, 10), hairMat));
  waveL.position.set(-0.132, -0.11, -0.068);
  waveL.rotation.z = -0.1;
  const waveR = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.26, 6, 10), hairMat));
  waveR.position.set(0.132, -0.11, -0.068);
  waveR.rotation.z = 0.1;
  // Pretty side-part crest cleanly above forehead
  const partCrest = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.11, 6, 10), hairMat));
  partCrest.rotation.z = Math.PI / 2.2;
  partCrest.position.set(0.052, 0.162, 0.072);
  longWave.add(makeCrown(0.055, -0.026), makeBackFill(0.0, -0.092), cascadeC, waveL, waveR, partCrest, ...makeSideSweep(0.1, 0.095, 0.01));

  // 3) Coleta alta moderna (high bouncy ponytail + teal scrunchie)
  const ponytail = new THREE.Group();
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.016, 8, 16), tieMat);
  tie.position.set(0, 0.115, -0.165);
  tie.rotation.x = Math.PI / 3;
  const tail = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.24, 6, 12), hairMat));
  tail.position.set(0, -0.02, -0.22);
  tail.rotation.x = 0.28;
  ponytail.add(makeCrown(0.052, -0.024, 1.02, Math.PI * 0.52), makeBackFill(0.015, -0.09, 0.96), tie, tail, ...makeSideSweep(0.08, 0.1, 0.01));

  // 4) Moño alto elegante (refined top bun + soft hairline)
  const bun = new THREE.Group();
  const bunSphere = register(new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), hairMat));
  bunSphere.position.set(0, 0.205, -0.125);
  const bunRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.014, 8, 16), makeMat('#D9A033', 0.3, 0.72));
  bunRing.position.set(0, 0.168, -0.105);
  bunRing.rotation.x = Math.PI / 2.4;
  bun.add(makeCrown(0.05, -0.024, 1.0, Math.PI * 0.52), makeBackFill(0.018, -0.09, 0.92), bunSphere, bunRing);

  // 5) Corte moderno masculino texturizado (short clean sides + sculpted airy quiff on top)
  const shortCrop = new THREE.Group();
  const quiff = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.145, 6, 12), hairMat));
  quiff.rotation.z = Math.PI / 2;
  quiff.position.set(0, 0.168, 0.055);
  quiff.scale.set(0.88, 1.0, 0.96);
  const topVol = register(new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 12), hairMat));
  topVol.scale.set(0.98, 0.6, 1.04);
  topVol.position.set(0, 0.145, -0.025);
  shortCrop.add(makeCrown(0.054, -0.026, 0.98, Math.PI * 0.48), makeBackFill(0.02, -0.086, 0.85), quiff, topVol);

  // 6) Clásico degradado con raya lateral (sharp executive side-part)
  const fadePart = new THREE.Group();
  const swoop = register(new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.15, 6, 12), hairMat));
  swoop.rotation.z = Math.PI / 2.35;
  swoop.rotation.y = 0.22;
  swoop.position.set(0.035, 0.165, 0.042);
  const crownLow = register(new THREE.Mesh(new THREE.SphereGeometry(0.142, 18, 12), hairMat));
  crownLow.scale.set(0.96, 0.56, 1.02);
  crownLow.position.set(0, 0.14, -0.03);
  fadePart.add(makeCrown(0.058, -0.028, 0.96, Math.PI * 0.46), makeBackFill(0.022, -0.082, 0.82), swoop, crownLow);

  return {
    groups: {
      bob,
      long_wave: longWave,
      ponytail,
      bun,
      short_crop: shortCrop,
      fade_part: fadePart,
    },
    allMeshes,
  };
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
      new THREE.CylinderGeometry(0.35, 0.39, 0.03, 22),
      makeMat(acc.colorHex, 0.85, 0.02)
    );
    brim.position.y = 0.168;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.21, 0.14, 20),
      makeMat(acc.colorHex, 0.8, 0.02)
    );
    crown.position.y = 0.24;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.205, 0.034, 20),
      makeMat('#0B6E69', 0.6, 0.1)
    );
    band.position.y = 0.195;
    char.accessoryGroup.add(brim, crown, band);
  } else if (acc.kind === 'glasses') {
    const frameMat = makeMat(acc.colorHex, 0.22, 0.78);
    const lLens = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 16), frameMat);
    lLens.position.set(-0.06, 0.018, 0.156);
    const rLens = lLens.clone();
    rLens.position.set(0.06, 0.018, 0.156);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.014), frameMat);
    bridge.position.set(0, 0.022, 0.156);
    char.accessoryGroup.add(lLens, rLens, bridge);
  } else if (acc.kind === 'scarf') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.035, 10, 20),
      makeMat(acc.colorHex, 0.7, 0.12)
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.22;
    const tail = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.19, 6, 8),
      makeMat(acc.colorHex, 0.7, 0.12)
    );
    tail.position.set(0.08, -0.34, 0.125);
    tail.rotation.z = -0.15;
    char.accessoryGroup.add(scarf, tail);
  } else if (acc.kind === 'bag') {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.017, 6, 20),
      makeMat(acc.colorHex, 0.65, 0.15)
    );
    strap.position.set(0, -0.45, 0);
    strap.rotation.y = Math.PI / 4;
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.19, 0.085),
      makeMat(acc.colorHex, 0.52, 0.2)
    );
    pouch.position.set(0.22, -0.62, 0.04);
    char.accessoryGroup.add(strap, pouch);
  } else if (acc.kind === 'garland') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.028, 8, 18),
      makeMat(acc.colorHex, 0.6, 0.1)
    );
    ring.rotation.x = Math.PI / 2.4;
    ring.position.set(0, -0.24, 0.055);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 10),
      makeMat('#DC2626', 0.65, 0.0)
    );
    blossom.position.set(0, -0.3, 0.175);
    char.accessoryGroup.add(ring, blossom);
  }
}

export function buildCompositeCharacter(
  appearance: CharacterAppearance,
  scale = 1
): ArticulatedCharacter {
  const group = new THREE.Group();
  const fabricTex = getFabricTexture();
  const hairTex = getHairStrandTexture();

  const outfit = OUTFITS.find((o) => o.id === appearance.outfitId) ?? OUTFITS[0];
  const skinMat = makeMat(appearance.skinColor, 0.52, 0.02);
  const hairMat = makeMat(appearance.hairColor, 0.58, 0.12, { map: hairTex });
  const shirtMat = makeMat(outfit.shirtHex, 0.72, 0.04, { map: fabricTex });
  const pantsMat = makeMat(outfit.pantsHex, 0.78, 0.03, { map: fabricTex });
  const trimMat = makeMat(outfit.trimHex, 0.42, 0.28);
  const shoeMat = makeMat('#1F2937', 0.52, 0.14);
  const soleMat = makeMat('#F8FAFC', 0.85, 0.0);

  addGroundShadowDisc(group, 0.32, 0.28, 0.22);

  // Calibrated rest hip height so shoe soles ALWAYS sit cleanly on top of the surface
  const restHipY = GROUND_PAD + HIP_OFFSET_Y + THIGH_LEN + SHIN_LEN + SOLE_OFFSET;
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = restHipY;
  group.add(bodyGroup);

  const hipR = appearance.gender === 'female' ? 0.16 : appearance.gender === 'male' ? 0.152 : 0.156;
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(hipR, 16, 12), pantsMat);
  pelvis.scale.set(1.06, 0.66, 0.76);
  pelvis.position.y = -0.02;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const makeLeg = (side: number) => {
    const hipBone = new THREE.Group();
    hipBone.position.set(side * (appearance.gender === 'female' ? 0.092 : 0.102), -HIP_OFFSET_Y, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.27, 6, 12), pantsMat);
    thigh.position.y = -0.195;
    thigh.castShadow = true;
    hipBone.add(thigh);

    const kneeBone = new THREE.Group();
    kneeBone.position.y = -THIGH_LEN;
    hipBone.add(kneeBone);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.25, 6, 12), pantsMat);
    shin.position.y = -0.175;
    shin.castShadow = true;
    kneeBone.add(shin);

    // Sculpted modern sneaker with crisp white sole touching y = -SHIN_LEN - SOLE_OFFSET
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.11, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(0.95, 1.0, 0.7);
    shoe.position.set(0, -0.36, 0.048);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.2), soleMat);
    sole.position.set(0, -SHIN_LEN - 0.024, 0.048);
    kneeBone.add(shoe, sole);

    return { hipBone, kneeBone };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyGroup.add(legL.hipBone, legR.hipBone);

  const spineGroup = new THREE.Group();
  spineGroup.position.y = 0.02;
  bodyGroup.add(spineGroup);

  const torso = new THREE.Mesh(buildSculptedTorsoGeometry(appearance.gender), shirtMat);
  torso.castShadow = true;
  spineGroup.add(torso);

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(appearance.gender === 'female' ? 0.14 : 0.15, 0.019, 8, 20),
    trimMat
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.76, 1.0);
  belt.position.y = 0.08;
  spineGroup.add(belt);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.016, 8, 18), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.535;
  spineGroup.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.14, 14), skinMat);
  neck.position.y = 0.59;
  spineGroup.add(neck);

  const shoulderX = appearance.gender === 'male' ? 0.22 : appearance.gender === 'female' ? 0.18 : 0.198;
  const makeArm = (side: number) => {
    const shBone = new THREE.Group();
    shBone.position.set(side * shoulderX, 0.465, 0);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.185, 6, 10), shirtMat);
    upper.position.y = -0.125;
    upper.castShadow = true;
    shBone.add(upper);

    const elbowBone = new THREE.Group();
    elbowBone.position.y = -0.255;
    shBone.add(elbowBone);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.175, 6, 10), skinMat);
    fore.position.y = -0.115;
    fore.castShadow = true;
    elbowBone.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
    hand.scale.set(0.84, 1.15, 0.7);
    hand.position.y = -0.238;
    elbowBone.add(hand);

    return { shBone, elbowBone, hand };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);
  spineGroup.add(armL.shBone, armR.shBone);

  // Sleek titanium iPhone 18 prop held in the character's right hand when phone is open!
  const phoneProp = new THREE.Group();
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.062, 0.125, 0.012),
    makeMat('#1F2937', 0.2, 0.85)
  );
  const phoneScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.112, 0.004),
    makeMat('#38BDF8', 0.1, 0.2, { emissive: '#0EA5E9', emissiveIntensity: 0.75 })
  );
  phoneScreen.position.z = -0.007;
  phoneProp.add(phoneBody, phoneScreen);
  phoneProp.position.set(0, -0.26, 0.065);
  phoneProp.rotation.x = -Math.PI / 3;
  phoneProp.visible = false;
  armR.elbowBone.add(phoneProp);

  // Sculpted pretty humanoid head & refined expressive face
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.765;
  spineGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.156, 24, 20), skinMat);
  cranium.scale.set(0.95, 1.1, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.032, 10, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.42, 1.0, 0.68);
  earL.position.set(-0.148, -0.005, -0.008);
  const earR = earL.clone();
  earR.position.x = 0.148;
  headGroup.add(earL, earR);

  // Delicate sculpted nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.052, 8), skinMat);
  nose.rotation.x = Math.PI * 0.43;
  nose.position.set(0, -0.014, 0.151);
  headGroup.add(nose);

  // Large warm expressive eyes (clear sclera + rich brown iris + dark pupil + luminous catchlight)
  const scleraMat = makeMat('#FFFFFF', 0.22, 0.0);
  const irisMat = makeMat('#4A2E1B', 0.12, 0.1);
  const pupilMat = makeMat('#111827', 0.1, 0.05);
  const glintMat = makeMat('#FFFFFF', 0.05, 0.0, { emissive: '#FFFFFF', emissiveIntensity: 0.55 });
  const makeEye = (ex: number) => {
    const eg = new THREE.Group();
    eg.position.set(ex, 0.022, 0.132);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), scleraMat);
    sclera.scale.set(1.18, 0.92, 0.5);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 10), irisMat);
    iris.position.set(0, -0.001, 0.008);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), pupilMat);
    pupil.position.set(0, -0.001, 0.016);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 6, 6), glintMat);
    glint.position.set(0.0055, 0.006, 0.022);
    eg.add(sclera, iris, pupil, glint);
    return eg;
  };
  headGroup.add(makeEye(-0.056), makeEye(0.056));

  // Softly arched natural eyebrows
  const browGeo = new THREE.CapsuleGeometry(0.006, 0.042, 4, 8);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.rotation.z = Math.PI / 2 - 0.1;
  browL.position.set(-0.056, 0.066, 0.138);
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.rotation.z = Math.PI / 2 + 0.1;
  browR.position.set(0.056, 0.066, 0.138);
  headGroup.add(browL, browR);

  // Subtle eyelashes for female presentation
  const lashesGroup = new THREE.Group();
  const lashGeo = new THREE.CapsuleGeometry(0.0045, 0.036, 4, 6);
  const lashL = new THREE.Mesh(lashGeo, makeMat('#111827', 0.45, 0.0));
  lashL.rotation.z = Math.PI / 2 - 0.16;
  lashL.position.set(-0.058, 0.044, 0.145);
  const lashR = new THREE.Mesh(lashGeo, makeMat('#111827', 0.45, 0.0));
  lashR.rotation.z = Math.PI / 2 + 0.16;
  lashR.position.set(0.058, 0.044, 0.145);
  lashesGroup.add(lashL, lashR);
  lashesGroup.visible = appearance.gender === 'female';
  headGroup.add(lashesGroup);

  // Pretty gentle smile + warm blush cheeks
  const lips = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.008, 8, 14, Math.PI),
    makeMat('#D47272', 0.48, 0.04)
  );
  lips.rotation.z = Math.PI;
  lips.position.set(0, -0.052, 0.136);
  const cheekMat = makeMat('#F5A3A3', 0.85, 0.0, { transparent: true, opacity: 0.34 });
  const cL = new THREE.Mesh(new THREE.CircleGeometry(0.024, 10), cheekMat);
  cL.position.set(-0.086, -0.014, 0.125);
  cL.rotation.y = -0.46;
  const cR = cL.clone();
  cR.position.x = 0.086;
  cR.rotation.y = 0.46;
  headGroup.add(lips, cL, cR);

  // 6 Distinct sculpted hairstyles (all cleanly above brows & behind cheeks!)
  const { groups: hairStyleGroups, allMeshes: builtHairMeshes } = buildHairStyles(hairMat);
  const activeStyle: HairStyleId = appearance.hairStyle ?? defaultHairForGender(appearance.gender);
  (Object.keys(hairStyleGroups) as HairStyleId[]).forEach((styleKey) => {
    hairStyleGroups[styleKey].visible = styleKey === activeStyle;
    headGroup.add(hairStyleGroups[styleKey]);
  });

  const accessoryGroup = new THREE.Group();
  headGroup.add(accessoryGroup);

  group.scale.setScalar(scale);

  const character: ArticulatedCharacter = {
    group,
    bodyGroup,
    spineGroup,
    headGroup,
    leftLeg: legL.hipBone,
    rightLeg: legR.hipBone,
    leftKnee: legL.kneeBone,
    rightKnee: legR.kneeBone,
    leftArm: armL.shBone,
    rightArm: armR.shBone,
    leftElbow: armL.elbowBone,
    rightElbow: armR.elbowBone,
    shirtMeshes: [torso],
    pantsMeshes: [pelvis],
    trimMeshes: [belt, collar],
    skinMeshes: [cranium, earL, earR, neck, nose, armL.hand, armR.hand],
    hairMeshes: [browL, browR, ...builtHairMeshes],
    hairStyleGroups,
    lashesGroup,
    accessoryGroup,
    phoneProp,
    gaitPhase: 0,
    gaitWeight: 0,
    holdingPhone: false,
  };

  character.shirtMeshes.push(
    armL.shBone.children[0] as THREE.Mesh,
    armR.shBone.children[0] as THREE.Mesh
  );
  character.pantsMeshes.push(
    legL.hipBone.children[0] as THREE.Mesh,
    legR.hipBone.children[0] as THREE.Mesh,
    legL.kneeBone.children[0] as THREE.Mesh,
    legR.kneeBone.children[0] as THREE.Mesh
  );
  character.skinMeshes.push(
    armL.elbowBone.children[0] as THREE.Mesh,
    armR.elbowBone.children[0] as THREE.Mesh
  );

  applyAccessoryToCharacter(character, appearance.accessoryId);
  return character;
}

export function syncCharacterAppearance(char: ArticulatedCharacter, app: CharacterAppearance) {
  const outfit = OUTFITS.find((o) => o.id === app.outfitId) ?? OUTFITS[0];
  char.shirtMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.shirtHex));
  char.pantsMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.pantsHex));
  char.trimMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(outfit.trimHex));
  char.skinMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(app.skinColor));
  char.hairMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(app.hairColor));
  const styleKey: HairStyleId = app.hairStyle ?? defaultHairForGender(app.gender);
  (Object.keys(char.hairStyleGroups) as HairStyleId[]).forEach((k) => {
    char.hairStyleGroups[k].visible = k === styleKey;
  });
  char.lashesGroup.visible = app.gender === 'female';
  applyAccessoryToCharacter(char, app.accessoryId);
}

/** Smooth grounded biomechanical walk cycle — feet NEVER sink into the floor & zero jerky snaps */
export function animateCharacterWalk(
  char: ArticulatedCharacter,
  delta: number,
  speed = 1.6,
  _phaseOffset = 0
) {
  // Natural cadence & stride scaled cleanly across calm strolling, brisk walking, and running
  const runFactor = THREE.MathUtils.clamp((speed - 1.5) / 3.4, 0, 1);
  const cadence = THREE.MathUtils.clamp(speed * 2.45, 3.4, 9.6);
  char.gaitPhase += delta * cadence;
  char.gaitWeight = THREE.MathUtils.damp(char.gaitWeight, 1, 9, delta);

  const w = char.gaitWeight;
  const p = char.gaitPhase;

  // Wider swing and slightly higher knee lift when jogging/running
  const hipAmp = (0.28 + runFactor * 0.28) * w;
  const lHip = Math.sin(p) * hipAmp;
  const rHip = -lHip;

  const kneeAmp = 0.34 + runFactor * 0.36;
  const lKnee = Math.max(0, -Math.sin(p + 0.55)) * kneeAmp * w;
  const rKnee = Math.max(0, Math.sin(p + 0.55)) * kneeAmp * w;

  char.leftLeg.rotation.x = lHip;
  char.rightLeg.rotation.x = rHip;
  char.leftKnee.rotation.x = lKnee;
  char.rightKnee.rotation.x = rKnee;

  // Compute exact vertical reach of both legs so lowest sole ALWAYS clears y = GROUND_PAD
  const reachL = THIGH_LEN * Math.cos(lHip) + SHIN_LEN * Math.cos(lHip + lKnee);
  const reachR = THIGH_LEN * Math.cos(rHip) + SHIN_LEN * Math.cos(rHip + rKnee);
  const lowestFootReach = Math.max(reachL, reachR);
  const bounce = runFactor * Math.max(0, Math.abs(Math.sin(p))) * 0.032 * w;
  const targetHipY = GROUND_PAD + HIP_OFFSET_Y + lowestFootReach + SOLE_OFFSET + bounce;
  char.bodyGroup.position.y = targetHipY;

  // Counter-swing arms (pumping higher when running; right hand holds phone when active)
  const armFactor = 0.7 + runFactor * 0.45;
  const elbowBase = -0.18 - runFactor * 0.52;
  char.leftArm.rotation.x = -lHip * armFactor;
  char.leftElbow.rotation.x = elbowBase - Math.max(0, -Math.sin(p)) * 0.28 * w;
  if (char.holdingPhone) {
    char.phoneProp.visible = true;
    char.rightArm.rotation.x = THREE.MathUtils.damp(char.rightArm.rotation.x, -0.78, 10, delta);
    char.rightElbow.rotation.x = THREE.MathUtils.damp(char.rightElbow.rotation.x, -0.85, 10, delta);
  } else {
    char.phoneProp.visible = false;
    char.rightArm.rotation.x = -rHip * armFactor;
    char.rightElbow.rotation.x = elbowBase - Math.max(0, Math.sin(p)) * 0.28 * w;
  }

  // Subtle torso twist, dynamic forward lean when running & calm head stabilization
  char.spineGroup.rotation.y = Math.sin(p) * (0.06 + runFactor * 0.05) * w;
  char.spineGroup.rotation.x = (0.025 + runFactor * 0.12) * w;
  char.bodyGroup.rotation.z = Math.cos(p) * (0.016 + runFactor * 0.014) * w;
  char.headGroup.rotation.y = -char.spineGroup.rotation.y * 0.55;
}

/** Calm smooth idle breathing & damped landing transition */
export function animateCharacterIdle(
  char: ArticulatedCharacter,
  elapsed: number,
  delta: number
) {
  char.gaitWeight = THREE.MathUtils.damp(char.gaitWeight, 0, 7, delta);
  const restHipY = GROUND_PAD + HIP_OFFSET_Y + THIGH_LEN + SHIN_LEN + SOLE_OFFSET;

  char.leftLeg.rotation.x = THREE.MathUtils.damp(char.leftLeg.rotation.x, 0, 9, delta);
  char.rightLeg.rotation.x = THREE.MathUtils.damp(char.rightLeg.rotation.x, 0, 9, delta);
  char.leftKnee.rotation.x = THREE.MathUtils.damp(char.leftKnee.rotation.x, 0, 9, delta);
  char.rightKnee.rotation.x = THREE.MathUtils.damp(char.rightKnee.rotation.x, 0, 9, delta);

  const reachL =
    THIGH_LEN * Math.cos(char.leftLeg.rotation.x) +
    SHIN_LEN * Math.cos(char.leftLeg.rotation.x + char.leftKnee.rotation.x);
  const reachR =
    THIGH_LEN * Math.cos(char.rightLeg.rotation.x) +
    SHIN_LEN * Math.cos(char.rightLeg.rotation.x + char.rightKnee.rotation.x);
  const floorY = GROUND_PAD + HIP_OFFSET_Y + Math.max(reachL, reachR) + SOLE_OFFSET;
  char.bodyGroup.position.y = Math.max(floorY, restHipY + Math.sin(elapsed * 2.0) * 0.008);

  char.leftArm.rotation.x = THREE.MathUtils.damp(char.leftArm.rotation.x, 0.03, 8, delta);
  char.leftElbow.rotation.x = THREE.MathUtils.damp(char.leftElbow.rotation.x, -0.14, 8, delta);

  if (char.holdingPhone) {
    char.phoneProp.visible = true;
    char.rightArm.rotation.x = THREE.MathUtils.damp(char.rightArm.rotation.x, -0.82, 10, delta);
    char.rightElbow.rotation.x = THREE.MathUtils.damp(char.rightElbow.rotation.x, -0.88, 10, delta);
  } else {
    char.phoneProp.visible = false;
    char.rightArm.rotation.x = THREE.MathUtils.damp(char.rightArm.rotation.x, 0.03, 8, delta);
    char.rightElbow.rotation.x = THREE.MathUtils.damp(char.rightElbow.rotation.x, -0.14, 8, delta);
  }

  char.spineGroup.rotation.y = THREE.MathUtils.damp(char.spineGroup.rotation.y, 0, 7, delta);
  char.spineGroup.rotation.x = THREE.MathUtils.damp(char.spineGroup.rotation.x, 0, 7, delta);
  char.bodyGroup.rotation.z = THREE.MathUtils.damp(char.bodyGroup.rotation.z, 0, 7, delta);
  char.headGroup.rotation.y = THREE.MathUtils.damp(char.headGroup.rotation.y, 0, 7, delta);
}

/** Poses a sculpted character sitting naturally (90° thighs + 90° knees + relaxed elbows) */
export function setCharacterSeated(char: ArticulatedCharacter, seated: boolean) {
  const restHipY = GROUND_PAD + HIP_OFFSET_Y + THIGH_LEN + SHIN_LEN + SOLE_OFFSET;
  if (seated) {
    char.leftLeg.rotation.x = -Math.PI / 2;
    char.rightLeg.rotation.x = -Math.PI / 2;
    char.leftKnee.rotation.x = Math.PI / 2.2;
    char.rightKnee.rotation.x = Math.PI / 2.2;
    char.leftArm.rotation.x = -0.35;
    char.rightArm.rotation.x = -0.35;
    char.leftElbow.rotation.x = -0.55;
    char.rightElbow.rotation.x = -0.55;
    char.bodyGroup.position.y = 0.16;
  } else {
    char.leftLeg.rotation.x = 0;
    char.rightLeg.rotation.x = 0;
    char.leftKnee.rotation.x = 0;
    char.rightKnee.rotation.x = 0;
    char.leftArm.rotation.x = 0;
    char.rightArm.rotation.x = 0;
    char.leftElbow.rotation.x = 0;
    char.rightElbow.rotation.x = 0;
    char.bodyGroup.position.y = restHipY;
  }
}

/** Authentic Royal Police Officer (khaki-olive duty uniform, epaulettes, crimson cord, Sam Browne belt, peaked cap & metallic shield) */
export function buildPoliceOfficer(
  scale = 0.98,
  variant: 'royal' | 'tourist' = 'royal'
): ArticulatedCharacter {
  const isTourist = variant === 'tourist';
  const officer = buildCompositeCharacter(
    {
      gender: 'male',
      skinColor: '#DFAC82',
      hairColor: '#1B1E28',
      hairStyle: 'fade_part',
      outfitId: 'out_business',
      accessoryId: 'acc_none',
    },
    scale
  );

  // Authentic khaki-olive Royal Police duty uniform OR black/gold Tourist Police uniform
  const shirtColor = isTourist ? '#181E27' : '#857754';
  const pantsColor = isTourist ? '#111827' : '#61553B';
  const trimColor = isTourist ? '#EAB308' : '#1E212B';
  officer.shirtMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(shirtColor));
  officer.pantsMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(pantsColor));
  officer.trimMeshes.forEach((m) => (m.material as THREE.MeshStandardMaterial).color.set(trimColor));

  // Silver/Gold rank epaulettes on both shoulders
  const epMat = makeMat(isTourist ? '#FACC15' : '#E2E8F0', 0.25, 0.78);
  const epGeo = new THREE.BoxGeometry(0.11, 0.02, 0.068);
  const epL = new THREE.Mesh(epGeo, epMat);
  epL.position.set(-0.185, 0.515, 0);
  const epR = epL.clone();
  epR.position.x = 0.185;

  // Crimson duty lanyard cord (signature Royal Police detail) OR gold shoulder strap
  const cord = new THREE.Mesh(
    new THREE.TorusGeometry(0.088, 0.0085, 6, 16, Math.PI * 1.1),
    makeMat(isTourist ? '#FACC15' : '#991B1B', 0.55, 0.1)
  );
  cord.position.set(-0.115, 0.415, 0.055);
  cord.rotation.y = Math.PI / 2;

  // Octagonal metallic police chest badge + name bar + pocket flaps
  const silverMat = makeMat('#E2E8F0', 0.18, 0.88);
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 8), silverMat);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(-0.072, 0.36, 0.135);
  const nameBar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.014), makeMat('#111827', 0.4, 0.3));
  nameBar.position.set(0.072, 0.36, 0.135);

  // Radio shoulder mic clipped to left chest
  const radioMic = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.044, 0.024), makeMat('#0F172A', 0.5, 0.25));
  radioMic.position.set(-0.13, 0.43, 0.105);

  // Heavy leather tactical Sam Browne duty belt + brass buckle + side holster & radio pouch
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.046, 0.022), makeMat('#D9A033', 0.22, 0.85));
  beltBuckle.position.set(0, 0.082, 0.132);
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.13, 0.07), makeMat('#111827', 0.45, 0.2));
  holster.position.set(0.175, 0.02, 0.01);
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.065), makeMat('#111827', 0.45, 0.2));
  pouch.position.set(-0.175, 0.05, 0.02);

  // Authentic peaked police service cap with maroon/gold band, glossy visor & star emblem
  const capGroup = new THREE.Group();
  const capTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.162, 0.085, 22),
    makeMat(isTourist ? '#181E27' : '#6F6244', 0.5, 0.18)
  );
  capTop.position.y = 0.195;
  const capBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.168, 0.168, 0.042, 22),
    makeMat(isTourist ? '#EAB308' : '#6E1D2A', 0.42, 0.25)
  );
  capBand.position.y = 0.145;
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.185, 0.018, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
    makeMat('#0B0F17', 0.14, 0.5)
  );
  visor.position.set(0, 0.125, 0.058);
  visor.rotation.x = 0.2;
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 8), silverMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 0.178, 0.172);
  capGroup.add(capTop, capBand, visor, emblem);

  // Subtle dark aviator glasses for authoritative realistic look
  const glassMat = makeMat('#0F172A', 0.12, 0.82);
  const avL = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8), glassMat);
  avL.scale.set(1.25, 0.86, 0.35);
  avL.position.set(-0.056, 0.022, 0.155);
  const avR = avL.clone();
  avR.position.x = 0.056;
  const avBridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.01), makeMat('#CBD5E1', 0.2, 0.85));
  avBridge.position.set(0, 0.028, 0.158);

  officer.accessoryGroup.add(capGroup, avL, avR, avBridge);
  officer.spineGroup.add(epL, epR, cord, badge, nameBar, radioMic, beltBuckle, holster, pouch);
  return officer;
}

/**
 * Adds a sleek floating emerald-and-gold diamond marker above the PLAYER avatar's head
 * plus a soft ground locator ring so the user always instantly knows who and where they are.
 */
export function attachPlayerMarker(char: ArticulatedCharacter) {
  if (char.playerMarker) return;

  const marker = new THREE.Group();
  marker.position.set(0, 2.28, 0);

  // Floating translucent emerald diamond (Octahedron)
  const diamondGeo = new THREE.OctahedronGeometry(0.16, 0);
  diamondGeo.scale(0.85, 1.38, 0.85);
  const diamondMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#059669',
    emissiveIntensity: 0.95,
    roughness: 0.16,
    metalness: 0.35,
  });
  const diamond = new THREE.Mesh(diamondGeo, diamondMat);
  marker.add(diamond);

  // Crisp gold equatorial halo around diamond
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.018, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#FBBF24' })
  );
  ring.rotation.x = Math.PI / 2;
  marker.add(ring);

  // Tiny downward pointer cone right beneath diamond
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.12, 8),
    new THREE.MeshBasicMaterial({ color: '#FDE047' })
  );
  tip.rotation.x = Math.PI;
  tip.position.y = -0.29;
  marker.add(tip);

  // Soft luminous ground ring under player's feet
  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.44, 32),
    new THREE.MeshBasicMaterial({
      color: '#10B981',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.045;

  char.group.add(marker, groundRing);
  char.playerMarker = marker;
  char.playerRing = groundRing;
}

/** Gently floats and rotates the player's identity marker; hides it cleanly in 1st-person view. */
export function animatePlayerMarker(
  char: ArticulatedCharacter,
  elapsed: number,
  hidden = false
) {
  if (!char.playerMarker) {
    attachPlayerMarker(char);
  }
  if (char.playerMarker) {
    char.playerMarker.visible = !hidden;
    if (!hidden) {
      char.playerMarker.position.y = 2.28 + Math.sin(elapsed * 3.1) * 0.09;
      char.playerMarker.rotation.y = elapsed * 1.4;
    }
  }
  if (char.playerRing) {
    char.playerRing.visible = !hidden;
    if (!hidden) {
      const s = 1 + Math.sin(elapsed * 2.6) * 0.06;
      char.playerRing.scale.set(s, s, 1);
    }
  }
}

