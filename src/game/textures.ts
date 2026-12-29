import * as THREE from 'three';

export interface ProceduralTextures {
  deckAlbedo: THREE.CanvasTexture;
  deckBump: THREE.CanvasTexture;
  sandAlbedo: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  hazardAlbedo: THREE.CanvasTexture;
  panelAlbedo: THREE.CanvasTexture;
  zincRoofAlbedo: THREE.CanvasTexture;
  zincRoofBump: THREE.CanvasTexture;
  crateWoodAlbedo: THREE.CanvasTexture;
  stuccoAlbedo: THREE.CanvasTexture;
  awningStripeA: THREE.CanvasTexture;
  awningStripeB: THREE.CanvasTexture;
  awningStripeC: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const deckAlbedo = makeMarketRoadAlbedo();
  deckAlbedo.colorSpace = THREE.SRGBColorSpace;
  deckAlbedo.wrapS = THREE.RepeatWrapping;
  deckAlbedo.wrapT = THREE.RepeatWrapping;
  deckAlbedo.anisotropy = maxAniso;

  const deckBump = makeNoiseBump(256, 28, 4);
  deckBump.wrapS = THREE.RepeatWrapping;
  deckBump.wrapT = THREE.RepeatWrapping;
  deckBump.anisotropy = maxAniso;

  const sandAlbedo = makeLateriteAlbedo();
  sandAlbedo.colorSpace = THREE.SRGBColorSpace;
  sandAlbedo.wrapS = THREE.RepeatWrapping;
  sandAlbedo.wrapT = THREE.RepeatWrapping;
  sandAlbedo.repeat.set(22, 22);
  sandAlbedo.anisotropy = maxAniso;

  const sandBump = makeNoiseBump(256, 36, 4);
  sandBump.wrapS = THREE.RepeatWrapping;
  sandBump.wrapT = THREE.RepeatWrapping;
  sandBump.repeat.set(22, 22);

  const hazardAlbedo = makeHazardStripe();
  hazardAlbedo.colorSpace = THREE.SRGBColorSpace;
  hazardAlbedo.wrapS = THREE.RepeatWrapping;
  hazardAlbedo.wrapT = THREE.RepeatWrapping;
  hazardAlbedo.anisotropy = maxAniso;

  const panelAlbedo = makeStuccoAlbedo('#d8c4a5', '#bfa682');
  panelAlbedo.colorSpace = THREE.SRGBColorSpace;
  panelAlbedo.wrapS = THREE.RepeatWrapping;
  panelAlbedo.wrapT = THREE.RepeatWrapping;
  panelAlbedo.anisotropy = maxAniso;

  const zincRoofAlbedo = makeZincRoofAlbedo();
  zincRoofAlbedo.colorSpace = THREE.SRGBColorSpace;
  zincRoofAlbedo.wrapS = THREE.RepeatWrapping;
  zincRoofAlbedo.wrapT = THREE.RepeatWrapping;
  zincRoofAlbedo.anisotropy = maxAniso;

  const zincRoofBump = makeZincRoofBump();
  zincRoofBump.wrapS = THREE.RepeatWrapping;
  zincRoofBump.wrapT = THREE.RepeatWrapping;
  zincRoofBump.anisotropy = maxAniso;

  const crateWoodAlbedo = makeCrateWoodAlbedo();
  crateWoodAlbedo.colorSpace = THREE.SRGBColorSpace;
  crateWoodAlbedo.anisotropy = maxAniso;

  const stuccoAlbedo = makeStuccoAlbedo('#e3cba6', '#c6a57c');
  stuccoAlbedo.colorSpace = THREE.SRGBColorSpace;
  stuccoAlbedo.wrapS = THREE.RepeatWrapping;
  stuccoAlbedo.wrapT = THREE.RepeatWrapping;
  stuccoAlbedo.anisotropy = maxAniso;

  const awningStripeA = makeAwningStripes('#c8462f', '#f4e3c1');
  awningStripeA.colorSpace = THREE.SRGBColorSpace;
  awningStripeA.anisotropy = maxAniso;

  const awningStripeB = makeAwningStripes('#1d5e8a', '#f2e6cf');
  awningStripeB.colorSpace = THREE.SRGBColorSpace;
  awningStripeB.anisotropy = maxAniso;

  const awningStripeC = makeAwningStripes('#d88c22', '#265c4b');
  awningStripeC.colorSpace = THREE.SRGBColorSpace;
  awningStripeC.anisotropy = maxAniso;

  const contactShadow = makeContactShadow();

  return {
    deckAlbedo,
    deckBump,
    sandAlbedo,
    sandBump,
    hazardAlbedo,
    panelAlbedo,
    zincRoofAlbedo,
    zincRoofBump,
    crateWoodAlbedo,
    stuccoAlbedo,
    awningStripeA,
    awningStripeB,
    awningStripeC,
    contactShadow,
    dispose: () => {
      deckAlbedo.dispose();
      deckBump.dispose();
      sandAlbedo.dispose();
      sandBump.dispose();
      hazardAlbedo.dispose();
      panelAlbedo.dispose();
      zincRoofAlbedo.dispose();
      zincRoofBump.dispose();
      crateWoodAlbedo.dispose();
      stuccoAlbedo.dispose();
      awningStripeA.dispose();
      awningStripeB.dispose();
      awningStripeC.dispose();
      contactShadow.dispose();
    },
  };
}

function makeMarketRoadAlbedo(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Warm sun-baked dusty asphalt / packed concrete lane
  ctx.fillStyle = '#8b7b6a';
  ctx.fillRect(0, 0, size, size);

  // Subtle dusty patches of red-ochre laterite earth tracked into lanes
  for (let i = 0; i < 28; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const r = 32 + Math.random() * 88;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    const warm = i % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(182, 128, 86, 0.24)' : 'rgba(92, 82, 74, 0.2)');
    g.addColorStop(1, 'rgba(139, 123, 106, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  // Faint concrete paving cracks/seams
  ctx.strokeStyle = 'rgba(58, 48, 40, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p + (Math.random() - 0.5) * 8, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p + (Math.random() - 0.5) * 8);
    ctx.stroke();
  }

  // Fine aggregate grit
  for (let i = 0; i < 4500; i++) {
    const a = 0.04 + Math.random() * 0.07;
    ctx.fillStyle = Math.random() > 0.45 ? `rgba(235,208,175,${a})` : `rgba(52,44,38,${a})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  return new THREE.CanvasTexture(c);
}

function makeLateriteAlbedo(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b47c54';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 22; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const r = 18 + Math.random() * 44;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(208,154,108,0.22)' : 'rgba(130,78,48,0.18)');
    g.addColorStop(1, 'rgba(180,124,84,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(242,202,158,0.09)' : 'rgba(92,52,28,0.1)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  return new THREE.CanvasTexture(c);
}

function makeZincRoofAlbedo(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#8d9296';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 6, size);
    ctx.fillStyle = 'rgba(30,34,38,0.22)';
    ctx.fillRect(x + 8, 0, 6, size);
  }

  // Subtle warm rust weathering patches
  for (let i = 0; i < 16; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const r = 12 + Math.random() * 28;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(148, 76, 38, 0.28)');
    g.addColorStop(1, 'rgba(148, 76, 38, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }

  return new THREE.CanvasTexture(c);
}

function makeZincRoofBump(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  for (let x = 0; x < size; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#505050');
    grad.addColorStop(0.5, '#e8e8e8');
    grad.addColorStop(1, '#505050');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 16, size);
  }
  return new THREE.CanvasTexture(c);
}

function makeCrateWoodAlbedo(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#a47449';
  ctx.fillRect(0, 0, size, size);

  // Horizontal wooden slats
  const slats = 6;
  const sh = size / slats;
  for (let i = 0; i < slats; i++) {
    const tint = (i % 3) * 10 - 10;
    ctx.fillStyle = `rgb(${168 + tint}, ${118 + tint}, ${72 + Math.round(tint * 0.6)})`;
    ctx.fillRect(0, i * sh + 2, size, sh - 4);
    ctx.fillStyle = 'rgba(48, 30, 16, 0.45)';
    ctx.fillRect(0, i * sh, size, 3);
  }

  // Timber frame border
  ctx.strokeStyle = '#714c2b';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  // Subtle diagonal brace
  ctx.strokeStyle = 'rgba(92, 62, 34, 0.6)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(size - 22, size - 22);
  ctx.stroke();

  return new THREE.CanvasTexture(c);
}

function makeStuccoAlbedo(baseHex: string, shadeHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle plaster wear gradient near base
  const g = ctx.createLinearGradient(0, size * 0.5, 0, size);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(96,62,34,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = shadeHex;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    ctx.strokeRect(Math.random() * size, Math.random() * size, 24 + Math.random() * 50, 12 + Math.random() * 24);
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,246,232,0.06)' : 'rgba(84,54,32,0.08)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  return new THREE.CanvasTexture(c);
}

function makeAwningStripes(colA: string, colB: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const stripeW = 32;
  for (let x = 0; x < size; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? colA : colB;
    ctx.fillRect(x, 0, stripeW, size);
  }
  // Subtle canvas weave shading
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 0; y < size; y += 6) {
    ctx.fillRect(0, y, size, 2);
  }
  return new THREE.CanvasTexture(c);
}

function makeHazardStripe(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#332e2b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#d98f24';
  const stripeW = 24;
  for (let i = -size; i < size * 2; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  return new THREE.CanvasTexture(c);
}

function makeNoiseBump(size: number, contrast: number, block: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += block) {
    for (let x = 0; x < size; x += block) {
      const v = 128 + Math.round((Math.random() - 0.5) * contrast * 2);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, block, block);
    }
  }
  return new THREE.CanvasTexture(c);
}

function makeContactShadow(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(28, 18, 10, 0.58)');
  grad.addColorStop(0.55, 'rgba(28, 18, 10, 0.24)');
  grad.addColorStop(1, 'rgba(28, 18, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
