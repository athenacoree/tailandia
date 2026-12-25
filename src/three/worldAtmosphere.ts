import * as THREE from 'three';

export type LightingMood = 'day' | 'dusk' | 'night';

// Shared lightweight texture cache per session (avoid regenerating canvases needlessly)
const texCache = new Map<string, THREE.CanvasTexture>();

function makeNoiseSeed(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Lush tropical grass texture with subtle organic blade speckles */
export function createGrassTexture(repeat = 14, tint = '#A8D8A3'): THREE.CanvasTexture {
  const key = `grass_${tint}_${repeat}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(1234);

  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit lawn patches
  for (let i = 0; i < 40; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 14 + rand() * 28;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(255,255,220,0.08)' : 'rgba(20,85,48,0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grass blade strokes
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const h = 4 + rand() * 7;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(42,120,66,0.28)' : rand() > 0.3 ? 'rgba(130,200,115,0.3)' : 'rgba(235,248,195,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 3, y - h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  texCache.set(key, tex);
  return tex;
}

/** Dappled foliage texture so tree crowns and bushes look leafy instead of flat plastic */
export function createFoliageTexture(): THREE.CanvasTexture {
  const key = 'foliage';
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(4321);

  ctx.fillStyle = '#D8EBD5';
  ctx.fillRect(0, 0, 256, 256);

  // Overlapping leaf ovals with light/dark shading (multiplied by vertex/instance color)
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 6 + rand() * 11;
    const ry = 4 + rand() * 8;
    const shade = rand();
    ctx.fillStyle =
      shade < 0.33
        ? 'rgba(80,115,82,0.42)'
        : shade < 0.68
          ? 'rgba(205,232,195,0.45)'
          : 'rgba(255,255,240,0.42)';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  texCache.set(key, tex);
  return tex;
}

/** Vertical tropical bark texture */
export function createBarkTexture(): THREE.CanvasTexture {
  const key = 'bark';
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(8811);

  ctx.fillStyle = '#8B6240';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(55,34,18,0.28)' : 'rgba(182,140,102,0.22)';
    ctx.fillRect(x, 0, 2 + rand() * 2, 128);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(42,26,14,0.25)';
    ctx.fillRect(rand() * 128, rand() * 128, 3, 10 + rand() * 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  texCache.set(key, tex);
  return tex;
}

/** Warm cream cobblestone pavers for park avenues & grand plaza */
export function createPaverTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  const key = `paver_${repeatX}_${repeatY}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(7712);

  ctx.fillStyle = '#D9D0BE';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const ch = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const shade = 240 + Math.floor(rand() * 15 - 7);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 22})`;
      ctx.fillRect(c * cw + offset + 2, r * ch + 2, cw - 4, ch - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  texCache.set(key, tex);
  return tex;
}

/** Smooth concrete plaza texture for skatepark decks */
export function createConcreteTexture(repeatX = 3, repeatY = 3): THREE.CanvasTexture {
  const key = `concrete_${repeatX}_${repeatY}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(5521);

  ctx.fillStyle = '#CFD6DC';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(71,85,105,0.1)';
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 3, 2 + rand() * 3);
  }
  ctx.strokeStyle = 'rgba(71,85,105,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  texCache.set(key, tex);
  return tex;
}

/** Calm linear-wave water texture (never spun around — only gently scrolled linearly) */
export function createWaterTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const key = `water_${repeatX}_${repeatY}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3CB7CC';
  ctx.fillRect(0, 0, 256, 256);

  // Soft parallel horizontal wave bands that scroll calmly without swirling
  for (let y = 0; y < 256; y += 16) {
    ctx.strokeStyle = y % 32 === 0 ? 'rgba(224,247,255,0.38)' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2 + y * 0.12) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  // Gentle soft highlights
  for (let i = 0; i < 28; i++) {
    const x = (i * 57) % 256;
    const y = (i * 89) % 256;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  texCache.set(key, tex);
  return tex;
}

/** High-detail procedural Moon texture with visible circular craters, bright rims & maria */
export function createMoonTexture(): THREE.CanvasTexture {
  const key = 'moon_craters';
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeNoiseSeed(202612);

  // Silvery-ivory lunar base
  ctx.fillStyle = '#E6E9EE';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle dark lunar maria (seas)
  const maria = [
    [140, 100, 48, 34],
    [220, 88, 36, 28],
    [320, 128, 52, 36],
    [195, 162, 34, 24],
    [390, 92, 42, 30],
    [95, 152, 30, 22],
  ];
  maria.forEach(([mx, my, rx, ry]) => {
    ctx.fillStyle = 'rgba(130, 138, 154, 0.42)';
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, rand() * 0.6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Prominent layered craters with dark interior shadow + crisp bright ejecta rim
  const craterList: [number, number, number][] = [
    [118, 96, 18],
    [172, 144, 22],
    [248, 112, 16],
    [296, 86, 20],
    [348, 150, 24],
    [412, 122, 17],
    [76, 132, 14],
    [212, 68, 12],
  ];
  for (let i = 0; i < 48; i++) {
    craterList.push([rand() * 512, 26 + rand() * 204, 3 + rand() * 10]);
  }
  craterList.forEach(([cx, cy, r]) => {
    // Bright outer rim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
    ctx.fill();
    // Mid gray ring
    ctx.fillStyle = 'rgba(165, 172, 184, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // Dark inner crater depression (offset slightly for directional relief)
    ctx.fillStyle = 'rgba(92, 99, 115, 0.68)';
    ctx.beginPath();
    ctx.arc(cx + r * 0.14, cy + r * 0.12, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

export interface SkyRig {
  group: THREE.Group;
  sunGroup: THREE.Group;
  moonMesh: THREE.Mesh;
  stars: THREE.Points;
  clouds: THREE.Group;
  dispose: () => void;
}

/** Builds visible Sun with halo, cratered Moon, twinkling Stars & drifting daytime Clouds */
export function buildSkyRig(radius = 78): SkyRig {
  const group = new THREE.Group();

  // Sun with soft golden glow halo
  const sunGroup = new THREE.Group();
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 24, 24),
    new THREE.MeshBasicMaterial({ color: '#FFF7CC' })
  );
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hctx = haloCanvas.getContext('2d')!;
  const grad = hctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
  grad.addColorStop(0.35, 'rgba(253, 186, 116, 0.45)');
  grad.addColorStop(1, 'rgba(253, 186, 116, 0)');
  hctx.fillStyle = grad;
  hctx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  sunHalo.scale.set(22, 22, 1);
  sunGroup.add(sunCore, sunHalo);
  sunGroup.position.set(radius * 0.52, radius * 0.62, -radius * 0.58);
  group.add(sunGroup);

  // Cratered Moon clearly visible at night (with subtle silvery self-illumination so craters pop)
  const moonTex = createMoonTexture();
  const moonMat = new THREE.MeshStandardMaterial({
    map: moonTex,
    emissive: '#CBD5E1',
    emissiveMap: moonTex,
    emissiveIntensity: 0.72,
    roughness: 0.95,
    metalness: 0.0,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(5.8, 32, 32), moonMat);
  moonMesh.position.set(-radius * 0.46, radius * 0.52, -radius * 0.58);
  moonMesh.rotation.y = 0.6;
  group.add(moonMesh);

  // Twinkling starfield arcing across the upper hemisphere
  const starCount = 520;
  const starPos = new Float32Array(starCount * 3);
  const rand = makeNoiseSeed(9910);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * (Math.PI * 0.44);
    const r = radius + 8 + rand() * 8;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r + 8;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#F8FAFC',
    size: 0.95,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // Soft low-poly clouds drifting high overhead during day/dusk
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const cloudCoords: [number, number, number, number][] = [
    [-28, 28, -38, 1.3],
    [16, 30, -44, 1.5],
    [36, 26, -18, 1.1],
    [-38, 27, 8, 1.2],
    [6, 32, -52, 1.4],
  ];
  cloudCoords.forEach(([cx, cy, cz, s]) => {
    const c = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), cloudMat);
    p1.scale.set(1.6, 0.55, 0.9);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 8), cloudMat);
    p2.position.set(2.4, -0.25, 0.2);
    p2.scale.set(1.3, 0.5, 0.8);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.9, 10, 8), cloudMat);
    p3.position.set(-2.2, -0.3, -0.1);
    p3.scale.set(1.2, 0.45, 0.8);
    c.add(p1, p2, p3);
    c.position.set(cx, cy, cz);
    c.scale.setScalar(s);
    clouds.add(c);
  });
  group.add(clouds);

  const dispose = () => {
    haloTex.dispose();
    starGeo.dispose();
    starMat.dispose();
    cloudMat.dispose();
    sunCore.geometry.dispose();
    (sunCore.material as THREE.Material).dispose();
    moonMesh.geometry.dispose();
    moonMat.dispose();
  };

  return { group, sunGroup, moonMesh, stars, clouds, dispose };
}

/** Smoothly updates Sun, cratered Moon, Stars, Clouds, Sky & Sun/Hemi lighting */
export function updateSkyRig(
  sky: SkyRig,
  mood: LightingMood,
  elapsed: number,
  delta: number,
  radius = 78
) {
  // Drift clouds gently across sky
  sky.clouds.rotation.y = elapsed * 0.012;

  const showSun = mood !== 'night';
  const showMoon = mood === 'night';
  sky.sunGroup.visible = showSun;
  sky.moonMesh.visible = showMoon;

  if (showSun) {
    const targetY = mood === 'dusk' ? radius * 0.24 : radius * 0.62;
    const targetX = mood === 'dusk' ? radius * 0.68 : radius * 0.48;
    sky.sunGroup.position.y = THREE.MathUtils.damp(sky.sunGroup.position.y, targetY, 3, delta);
    sky.sunGroup.position.x = THREE.MathUtils.damp(sky.sunGroup.position.x, targetX, 3, delta);
  }
  if (showMoon) {
    // Slow subtle lunar rotation so craters catch the eye
    sky.moonMesh.rotation.y = 0.5 + Math.sin(elapsed * 0.08) * 0.14;
  }

  const starMat = sky.stars.material as THREE.PointsMaterial;
  const targetStarOpacity = mood === 'night' ? 0.92 : mood === 'dusk' ? 0.35 : 0.0;
  starMat.opacity = THREE.MathUtils.damp(starMat.opacity, targetStarOpacity, 3.2, delta);
  starMat.size = 0.92 + Math.sin(elapsed * 2.2) * 0.08;
  sky.stars.visible = starMat.opacity > 0.02;

  sky.clouds.visible = mood !== 'night';
}
