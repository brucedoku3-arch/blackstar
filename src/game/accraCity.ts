import * as THREE from 'three';
import type { WorldAssets, WorldAssetKey } from './worldAssets';
import type { SurfaceZone } from './phase1Physics';
import { buildRegionalRoadLoops } from './worldSimulation';

export interface CityCollider {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export interface AccraCityResult {
  group: THREE.Group;
  colliders: CityCollider[];
  lampMats: THREE.MeshBasicMaterial[];
  lampLights: THREE.PointLight[];
  windowMats: THREE.MeshStandardMaterial[];
  beaconBeam: THREE.Object3D;
  heliPadPos: THREE.Vector3;
  oceanMesh: THREE.Mesh;
  roadLoops: Array<Array<[number, number]>>;
  surfaceZones: SurfaceZone[];
  getDistrictName: (x: number, z: number) => string;
}

function makeBuildingFacadeTexture(baseHex: string, windowLitRatio = 0.55): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle weathered plaster streaks
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,248,232,0.035)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 14, 18 + Math.random() * 44);
  }

  // Horizontal concrete slab ledges
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 5);
  }

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const wx = 12 + col * 40;
      const wy = 16 + row * 64;
      // Window frame recess
      ctx.fillStyle = '#212730';
      ctx.fillRect(wx - 2, wy - 2, 26, 36);

      const lit = Math.random() < windowLitRatio;
      const warm = Math.random() < 0.72;
      ctx.fillStyle = lit ? (warm ? '#4a5563' : '#3d4f63') : '#1c232d';
      ctx.fillRect(wx, wy, 22, 32);

      // Mullion divider
      ctx.fillStyle = '#2b313a';
      ctx.fillRect(wx + 10, wy, 2, 32);

      if (lit) {
        ectx.fillStyle = warm ? '#ffca7a' : '#9ad0ff';
        ectx.fillRect(wx, wy, 22, 32);
        ectx.fillStyle = '#111111';
        ectx.fillRect(wx + 10, wy, 2, 32);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function makeRoadTexture(horizontal: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b2e33';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 600; i++) {
    const shade = 36 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Painted edge lines & dashed yellow center line
  if (horizontal) {
    ctx.fillStyle = 'rgba(225,220,205,0.5)';
    ctx.fillRect(0, 12, 256, 4);
    ctx.fillRect(0, 240, 256, 4);
    ctx.fillStyle = '#eab308';
    for (let x = 16; x < 256; x += 64) {
      ctx.fillRect(x, 124, 34, 8);
    }
  } else {
    ctx.fillStyle = 'rgba(225,220,205,0.5)';
    ctx.fillRect(12, 0, 4, 256);
    ctx.fillRect(240, 0, 4, 256);
    ctx.fillStyle = '#eab308';
    for (let y = 16; y < 256; y += 64) {
      ctx.fillRect(124, y, 8, 34);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = fg;
  ctx.font = 'bold 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPalmTree(x: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const height = 7.2 + (seed % 5) * 0.7;
  const lean = ((seed % 7) - 3) * 0.04;

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4e37, roughness: 0.92, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b36, roughness: 0.78, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, height, 6), trunkMat);
  trunk.position.y = height * 0.5;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(-Math.sin(lean) * height * 0.45, height, 0);
  g.add(crown);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seed * 0.4;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.09, 3.2), leafMat);
    frond.position.set(Math.sin(a) * 1.4, -0.15, Math.cos(a) * 1.4);
    frond.rotation.y = a;
    frond.rotation.x = 0.38;
    frond.castShadow = true;
    crown.add(frond);
  }
  return g;
}

function buildStreetLamp(
  x: number,
  z: number,
  rotY: number,
  lampMats: THREE.MeshBasicMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.55, metalness: 0.65 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.2, 6), poleMat);
  pole.position.y = 3.1;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), poleMat);
  arm.position.set(0, 6.1, 0.72);
  g.add(arm);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  lampMats.push(bulbMat);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.48), bulbMat);
  bulb.position.set(0, 5.98, 1.38);
  g.add(bulb);
  return g;
}

export const CITY_HALF_EXTENT = 900;

export function buildAccraCity(worldAssets?: WorldAssets): AccraCityResult {
  const group = new THREE.Group();
  const colliders: CityCollider[] = [];
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];
  const windowMats: THREE.MeshStandardMaterial[] = [];

  // 1. Shared Ghana world terrain. Accra remains the detailed centre; the extended ground supports the regional roads and towns.
  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshStandardMaterial({ color: 0x7e7264, roughness: 0.96, metalness: 0.02 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.y = -0.03;
  cityGround.receiveShadow = true;
  group.add(cityGround);

  // 2. Atlantic Ocean plane south of Jamestown Coastal Boulevard
  const oceanMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 260, 24, 16),
    new THREE.MeshStandardMaterial({
      color: 0x165370,
      roughness: 0.22,
      metalness: 0.42,
    })
  );
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -0.45, 250);
  group.add(oceanMesh);

  // Coastal golden sand beach strip between Jamestown road (z=102.5) and seawall (z=118)
  const sandBeach = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 16.5),
    new THREE.MeshStandardMaterial({ color: 0xd8b982, roughness: 0.96, metalness: 0.0 })
  );
  sandBeach.rotation.x = -Math.PI / 2;
  sandBeach.position.set(0, 0.008, 110.5);
  sandBeach.receiveShadow = true;
  group.add(sandBeach);

  // Lush Grass Park Strips (Phase 1 surface-friction test lawns beside Kwame Nkrumah Ave & Ridge!)
  const surfaceZones: SurfaceZone[] = [
    { type: 'grass', minX: -28, maxX: 28, minZ: 45, maxZ: 54 },
    { type: 'grass', minX: -28, maxX: 28, minZ: -54, maxZ: -45 },
    { type: 'dirt', minX: -18, maxX: -7, minZ: 22, maxZ: 31 },
    { type: 'dirt', minX: 7, maxX: 18, minZ: 22, maxZ: 31 },
  ];
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4f7c3c, roughness: 0.95, metalness: 0.0 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.97, metalness: 0.0 });
  for (const zn of surfaceZones) {
    const zw = zn.maxX - zn.minX;
    const zd = zn.maxZ - zn.minZ;
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(zw, zd),
      zn.type === 'grass' ? grassMat : dirtMat
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set((zn.minX + zn.maxX) * 0.5, zn.type === 'grass' ? 0.01 : 0.012, (zn.minZ + zn.maxZ) * 0.5);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // Timber harbor dock extending out over the Atlantic Ocean buoyancy basin
  const dockMat = new THREE.MeshStandardMaterial({ color: 0x6f4e32, roughness: 0.88 });
  const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 16), dockMat);
  dockDeck.position.set(-2, 0.72, 126);
  dockDeck.castShadow = true;
  dockDeck.receiveShadow = true;
  group.add(dockDeck);
  for (const px of [-5, 1]) {
    for (const pz of [120, 126, 132]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8), dockMat);
      piling.position.set(px, -0.85, pz);
      group.add(piling);
    }
  }

  // Coastal concrete seawall separating Jamestown road from Atlantic Ocean (with center pier gap)
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x9b9284, roughness: 0.88 });
  const seawallL = new THREE.Mesh(new THREE.BoxGeometry(144, 1.6, 2.2), seawallMat);
  seawallL.position.set(-78, 0.35, 118);
  seawallL.receiveShadow = true;
  group.add(seawallL);
  const seawallR = new THREE.Mesh(new THREE.BoxGeometry(144, 1.6, 2.2), seawallMat);
  seawallR.position.set(74, 0.35, 118);
  seawallR.receiveShadow = true;
  group.add(seawallR);
  colliders.push({ x: -78, y: 0.35, z: 118, w: 144, h: 1.8, d: 2.2 });
  colliders.push({ x: 74, y: 0.35, z: 118, w: 144, h: 1.8, d: 2.2 });

  // 3. Asphalt Road Network (inner ring around Makola at ±38, outer ring at ±96, plus 4 wide connectors into Makola!)
  const roadTexH = makeRoadTexture(true);
  const roadTexV = makeRoadTexture(false);

  const addRoad = (x: number, z: number, w: number, d: number, horizontal: boolean) => {
    const tex = (horizontal ? roadTexH : roadTexV).clone();
    tex.needsUpdate = true;
    tex.repeat.set(horizontal ? Math.max(1, w / 14) : 1, horizontal ? 1 : Math.max(1, d / 14));
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.05,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    m.receiveShadow = true;
    group.add(m);
  };

  // Inner Ring Roads around Makola Market
  addRoad(0, 38, 224, 13, true); // Kwame Nkrumah Ave (South)
  addRoad(0, -38, 224, 13, true); // North Ring
  addRoad(-38, 0, 13, 224, false); // West Commercial Ave
  addRoad(38, 0, 13, 224, false); // East Osu Ave

  // Outer Ring Roads
  addRoad(0, 96, 224, 13, true); // Jamestown Coastal Blvd
  addRoad(0, -96, 224, 13, true); // Ridge Parkway
  addRoad(-96, 0, 13, 224, false); // Outer West Rd
  addRoad(96, 0, 13, 224, false); // Outer East Osu Strip

  // 4 Wide Gateways connecting Makola Market directly to the Inner Ring
  addRoad(0, 30, 12, 10, false);
  addRoad(0, -30, 12, 10, false);
  addRoad(-30, 0, 10, 12, true);
  addRoad(30, 0, 10, 12, true);

  // Sidewalk curb aprons
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xb7aa98, roughness: 0.9 });
  const addSidewalk = (x: number, z: number, w: number, d: number) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), sidewalkMat);
    s.position.set(x, 0.03, z);
    s.receiveShadow = true;
    group.add(s);
  };

  // District block pads between inner (±44.5) and outer (±89.5) rings
  const blocks: Array<{ cx: number; cz: number; bw: number; bd: number; district: string }> = [
    // South blocks (Kwame Nkrumah Ave <-> Jamestown Coastal Blvd)
    { cx: -67, cz: 67, bw: 41, bd: 41, district: 'commercial' },
    { cx: 0, cz: 67, bw: 56, bd: 41, district: 'nkrumah' },
    { cx: 67, cz: 67, bw: 41, bd: 41, district: 'osu' },
    // East blocks (Osu Nightlife Strip)
    { cx: 67, cz: 0, bw: 41, bd: 56, district: 'osu' },
    // West blocks (Adabraka Commercial West)
    { cx: -67, cz: 0, bw: 41, bd: 56, district: 'commercial' },
    // North blocks (Ridge & Black Crown Compound)
    { cx: -67, cz: -67, bw: 41, bd: 41, district: 'ridge' },
    { cx: 67, cz: -67, bw: 41, bd: 41, district: 'ridge' },
  ];

  const facadePalette = ['#d4b995', '#c88d68', '#9eb0b5', '#cfc4b2', '#b8967c', '#6e7c85'];
  const awningColors = [0xc83e2b, 0x1e6b58, 0x24567c, 0xd48e24, 0x8f2d41];
  const signSpecs = [
    { text: 'ACCRA MART', bg: '#b91c1c', fg: '#fef3c7' },
    { text: 'WAAKYE SPOT', bg: '#15803d', fg: '#fef08a' },
    { text: 'MOMO AGENT', bg: '#facc15', fg: '#111827' },
    { text: 'GOLD COAST BANK', bg: '#1e3a5f', fg: '#f8fafc' },
    { text: "KOF'S AUTO", bg: '#c2410c', fg: '#ffffff' },
    { text: 'BLACK STAR PHARMA', bg: '#0f766e', fg: '#ffffff' },
    { text: 'OSU LOUNGE', bg: '#581c87', fg: '#f5d0fe' },
    { text: 'ACCRA TELECOM', bg: '#0369a1', fg: '#e0f2fe' },
  ];

  const createFacadeMat = (hex: string, repeatX: number, repeatY: number, isDark = false) => {
    const tex = makeBuildingFacadeTexture(hex, isDark ? 0.35 : 0.62);
    tex.map.repeat.set(repeatX, repeatY);
    tex.emissiveMap.repeat.set(repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.12, // ramps up at sunset/night/dumsor!
      roughness: isDark ? 0.48 : 0.84,
      metalness: isDark ? 0.35 : 0.05,
    });
    windowMats.push(mat);
    return mat;
  };

  const addBuilding = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: string,
    isDark = false,
    signIdx?: number
  ) => {
    const bldgKeys: WorldAssetKey[] = isDark
      ? ['bldg_6story', 'bldg_4story', 'bldg_3story']
      : ['bldg_balcony', 'bldg_wide', 'bldg_shop', 'bldg_3story', 'bldg_4story'];
    const pickKey = bldgKeys[Math.abs(Math.round(x * 7 + z * 13)) % bldgKeys.length];
    const glbBldg = worldAssets
      ? worldAssets.cloneFitted(pickKey, {
          fitBox: { w, h, d },
          disableCastShadow: Math.hypot(x, z) > 108,
        })
      : null;

    if (glbBldg) {
      glbBldg.position.set(x, 0, z);
      glbBldg.rotation.y = z > 0 ? Math.PI : 0;
      group.add(glbBldg);
      const bSize = new THREE.Box3().setFromObject(glbBldg).getSize(new THREE.Vector3());
      colliders.push({ x, y: Math.max(h, bSize.y) * 0.5, z, w: Math.max(4, bSize.x * 0.94), h: Math.max(h, bSize.y), d: Math.max(4, bSize.z * 0.94) });
    } else {
      const rx = Math.max(1, Math.round(w / 10));
      const ry = Math.max(1, Math.round(h / 9));
      const mat = createFacadeMat(hex, rx, ry, isDark);
      const roofMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x20252b : 0x5c534a,
        roughness: 0.9,
      });
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, roofMat, roofMat, mat, mat]);
      bMesh.position.set(x, h * 0.5, z);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);
      colliders.push({ x, y: h * 0.5, z, w, h, d });
    }

    // Authentic Ghanaian rooftop Polytank water storage tank on residential/shop buildings!
    if (!isDark && h < 22 && w > 8 && !glbBldg) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.42 })
      );
      tank.position.set(x + w * 0.25, h + 0.9, z - d * 0.22);
      group.add(tank);
    }

    // Ground-floor shopfront awning + bold Accra sign
    if (signIdx !== undefined) {
      const spec = signSpecs[signIdx % signSpecs.length];
      const awningMat = new THREE.MeshStandardMaterial({
        color: awningColors[signIdx % awningColors.length],
        roughness: 0.8,
      });
      const facingZ = z > 0 ? -1 : 1;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.78, 10), 0.22, 2.2), awningMat);
      awning.position.set(x, 3.6, z + facingZ * (d * 0.5 + 1.0));
      awning.rotation.x = facingZ * -0.18;
      group.add(awning);

      const signMat = new THREE.MeshBasicMaterial({ map: makeSignTexture(spec.text, spec.bg, spec.fg) });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.7, 7.6), 1.45), signMat);
      sign.position.set(x, 4.9, z + facingZ * (d * 0.5 + 0.14));
      sign.rotation.y = facingZ > 0 ? 0 : Math.PI;
      group.add(sign);
    }
  };

  let signCursor = 0;
  blocks.forEach((b, bIdx) => {
    addSidewalk(b.cx, b.cz, b.bw + 3.2, b.bd + 3.2);
    // Split each block into 2-4 varied realistic Accra buildings with narrow alleys
    const subCols = b.bw > 48 ? 3 : 2;
    const subRows = b.bd > 48 ? 2 : 2;
    const gap = 3.6;
    const cellW = (b.bw - gap * (subCols - 1)) / subCols;
    const cellD = (b.bd - gap * (subRows - 1)) / subRows;

    for (let r = 0; r < subRows; r++) {
      for (let c = 0; c < subCols; c++) {
        const bx = b.cx - b.bw * 0.5 + cellW * 0.5 + c * (cellW + gap);
        const bz = b.cz - b.bd * 0.5 + cellD * 0.5 + r * (cellD + gap);
        const seed = bIdx * 17 + r * 7 + c * 3;
        const isRidge = b.district === 'ridge';
        const isOsu = b.district === 'osu';
        const h = isRidge
          ? 18 + (seed % 4) * 5
          : isOsu
            ? 12 + (seed % 4) * 4.5
            : 9 + (seed % 3) * 4;
        const color = isRidge ? '#3a424c' : facadePalette[seed % facadePalette.length];
        const showSign = !isRidge && (r === 0 || c === 0);
        addBuilding(bx, bz, cellW - 1.2, h, cellD - 1.2, color, isRidge, showSign ? signCursor++ : undefined);
      }
    }
  });

  // 4. North Ridge Helipad & Black Crown HQ Compound at (0, 0, -67)
  addSidewalk(0, -67, 54, 41);
  const heliPadPos = new THREE.Vector3(0, 0.14, -67);
  const padSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11, 0.18, 24),
    new THREE.MeshStandardMaterial({ color: 0x35393f, roughness: 0.85 })
  );
  padSlab.position.copy(heliPadPos);
  padSlab.position.y = 0.09;
  padSlab.receiveShadow = true;
  group.add(padSlab);

  const hCanvas = document.createElement('canvas');
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#35393f';
  hctx.fillRect(0, 0, 256, 256);
  hctx.strokeStyle = '#f59e0b';
  hctx.lineWidth = 14;
  hctx.beginPath();
  hctx.arc(128, 128, 106, 0, Math.PI * 2);
  hctx.stroke();
  hctx.fillStyle = '#f59e0b';
  hctx.fillRect(82, 62, 24, 132);
  hctx.fillRect(150, 62, 24, 132);
  hctx.fillRect(82, 116, 92, 24);
  const hTex = new THREE.CanvasTexture(hCanvas);
  hTex.colorSpace = THREE.SRGBColorSpace;
  const hDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ map: hTex })
  );
  hDisc.rotation.x = -Math.PI / 2;
  hDisc.position.set(0, 0.19, -67);
  group.add(hDisc);

  // Black Crown HQ Tower north of outer ring
  addBuilding(0, -124, 34, 42, 22, '#22272f', true);
  // Subtle red rooftop crown beacon trim
  const crownTrim = new THREE.Mesh(
    new THREE.BoxGeometry(34.6, 1.2, 22.6),
    new THREE.MeshBasicMaterial({ color: 0xdc2626 })
  );
  crownTrim.position.set(0, 42.2, -124);
  group.add(crownTrim);

  // 5. Iconic Jamestown Lighthouse Landmark on South Coast!
  const lhGroup = new THREE.Group();
  lhGroup.position.set(-28, 0, 110);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc2332a, roughness: 0.78 });
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1 - i * 0.12, 2.25 - i * 0.12, 3.6, 14),
      i % 2 === 0 ? whiteMat : redMat
    );
    seg.position.y = 1.8 + i * 3.6;
    seg.castShadow = true;
    lhGroup.add(seg);
  }
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 2.4, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe49e })
  );
  lanternRoom.position.y = 22.8;
  lhGroup.add(lanternRoom);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.2, 12), redMat);
  cap.position.y = 25.1;
  lhGroup.add(cap);

  // Rotating lighthouse light beam
  const beaconBeam = new THREE.Group();
  beaconBeam.position.set(0, 22.8, 0);
  const beamGeo = new THREE.ConeGeometry(6.5, 48, 12, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 24);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  beaconBeam.add(new THREE.Mesh(beamGeo, beamMat));
  lhGroup.add(beaconBeam);
  group.add(lhGroup);
  colliders.push({ x: -28, y: 12, z: 110, w: 4.8, h: 24, d: 4.8 });

  // Outer perimeter skyline backdrop buildings framing west/east edges
  for (let i = -3; i <= 3; i++) {
    const zOff = i * 34;
    const hW = 14 + ((i + 7) % 4) * 5;
    const hE = 16 + ((i + 5) % 4) * 6;
    addBuilding(-124, zOff, 22, hW, 24, facadePalette[(i + 9) % facadePalette.length], false);
    addBuilding(124, zOff, 22, hE, 24, i % 2 === 0 ? '#4d5b66' : '#c9b498', i % 2 === 0);
  }

  // 6. Streetlamps along Inner & Outer Avenues + sparse real PointLights for warm night sodium pools
  const lampPositions: Array<[number, number, number]> = [
    [-16, 31.2, 0], [16, 31.2, 0], [-16, 44.8, Math.PI], [16, 44.8, Math.PI],
    [-46, 31.2, 0], [46, 31.2, 0], [-46, -31.2, Math.PI], [46, -31.2, Math.PI],
    [-31.2, -16, Math.PI / 2], [31.2, -16, -Math.PI / 2],
    [-31.2, 16, Math.PI / 2], [31.2, 16, -Math.PI / 2],
    [-16, 89.2, 0], [16, 89.2, 0], [48, 89.2, 0], [-48, 89.2, 0],
    [-16, -89.2, Math.PI], [16, -89.2, Math.PI],
  ];
  lampPositions.forEach(([lx, lz, rot], idx) => {
    const glbLamp = worldAssets?.cloneFitted('streetlamp', { height: 6.4, disableCastShadow: true });
    if (glbLamp) {
      glbLamp.position.set(lx, 0, lz);
      glbLamp.rotation.y = rot;
      group.add(glbLamp);
    } else {
      group.add(buildStreetLamp(lx, lz, rot, lampMats));
    }
    if (idx < 2) {
      const pt = new THREE.PointLight(0xffb45c, 0, 34, 1.4);
      pt.position.set(lx, 5.8, lz);
      group.add(pt);
      lampLights.push(pt);
    }
  });

  // Real CC0 Traffic Lights, Stop Signs, Trashcans, Bushes, Gas Cans & Cones along Accra intersections!
  if (worldAssets) {
    const intersections: Array<[number, number, number]> = [
      [-31, 31, 0], [31, 31, -Math.PI / 2], [-31, -31, Math.PI / 2], [31, -31, Math.PI],
      [-45, 45, 0], [45, 45, Math.PI], [-45, -45, Math.PI / 2], [45, -45, -Math.PI / 2],
    ];
    intersections.forEach(([ix, iz, rot], i) => {
      const tl = worldAssets.cloneFitted('trafficlight', { height: 5.8, disableCastShadow: true });
      if (tl) {
        tl.position.set(ix, 0, iz);
        tl.rotation.y = rot;
        group.add(tl);
      }
      if (i % 2 === 0) {
        const stop = worldAssets.cloneFitted('sign_stop', { height: 2.8, disableCastShadow: true });
        if (stop) {
          stop.position.set(ix + (ix > 0 ? 1.8 : -1.8), 0, iz + 2.2);
          stop.rotation.y = rot;
          group.add(stop);
        }
      }
    });

    const streetProps: Array<{ key: WorldAssetKey; x: number; z: number; h: number }> = [
      { key: 'trashcan', x: -12, z: 30.5, h: 1.05 },
      { key: 'trashcan', x: 12, z: 30.5, h: 1.05 },
      { key: 'trashcan', x: 31.5, z: 8, h: 1.05 },
      { key: 'trashcan', x: -31.5, z: -8, h: 1.05 },
      { key: 'cone', x: -10.5, z: 31, h: 0.72 },
      { key: 'cone', x: 10.5, z: 31, h: 0.72 },
      { key: 'cone', x: -8, z: -31, h: 0.72 },
      { key: 'cone', x: 8, z: -31, h: 0.72 },
      { key: 'gascan', x: -19, z: 29, h: 0.65 },
      { key: 'propane', x: 19, z: 29, h: 0.85 },
      { key: 'bush', x: -24, z: 45, h: 1.5 },
      { key: 'bush', x: 24, z: 45, h: 1.5 },
      { key: 'bush', x: -45, z: 24, h: 1.5 },
      { key: 'bush', x: 45, z: 24, h: 1.5 },
      { key: 'bush', x: -20, z: -46, h: 1.6 },
      { key: 'bush', x: 20, z: -46, h: 1.6 },
    ];
    for (const sp of streetProps) {
      const m = worldAssets.cloneFitted(sp.key, { height: sp.h, disableCastShadow: true });
      if (m) {
        m.position.set(sp.x, 0, sp.z);
        group.add(m);
      }
    }
  }

  // 7. Real CC0 Tropical Accra Palm Trees along Jamestown Coast & Kwame Nkrumah Ave
  const palms: Array<[number, number]> = [
    [-12, 105], [4, 105], [20, 105], [38, 105], [56, 105], [74, 105], [-52, 105], [-72, 105],
    [-22, 46], [22, 46], [-46, 46], [46, 46], [-46, -46], [46, -46],
    [22, -46], [-22, -46],
  ];
  palms.forEach(([px, pz], idx) => {
    const key: WorldAssetKey = idx % 2 === 0 ? 'palm_1' : 'palm_2';
    const glbPalm = worldAssets?.cloneFitted(key, { height: 7.8 + (idx % 4) * 0.9 });
    if (glbPalm) {
      glbPalm.position.set(px, 0, pz);
      glbPalm.rotation.y = (idx * 1.37) % (Math.PI * 2);
      group.add(glbPalm);
    } else {
      group.add(buildPalmTree(px, pz, idx + 3));
    }
  });

  // Ambient traffic road loops (matching the clean inner & outer ring roads!)
  const roadLoops: Array<Array<[number, number]>> = [
    // Inner clockwise ring
    [[-34.5, -34.5], [34.5, -34.5], [34.5, 34.5], [-34.5, 34.5]],
    // Inner counter-clockwise ring
    [[-41.5, 41.5], [41.5, 41.5], [41.5, -41.5], [-41.5, -41.5]],
    // Outer coastal loop
    [[-92.5, -92.5], [92.5, -92.5], [92.5, 92.5], [-92.5, 92.5]],
  ];


  // 8. Expanded Ghana world: regional cities connected by drivable highways.
  // The hubs are deliberately placed outside Accra's original traffic loop so the
  // original Makola/Jamestown gameplay remains intact.
  const regionalHubs = [
    { id: 'KUMASI', name: 'Kumasi', x: -520, z: -250, tint: 0x72855c },
    { id: 'TEMA', name: 'Tema', x: 255, z: 76, tint: 0x8a8662 },
    { id: 'KOFORIDUA', name: 'Koforidua', x: 520, z: -250, tint: 0x7b8b60 },
    { id: 'CAPE_COAST', name: 'Cape Coast', x: -520, z: 460, tint: 0x9a8962 },
    { id: 'TAKORADI', name: 'Takoradi', x: -760, z: 292, tint: 0x6f8a86 },
    { id: 'TAMALE', name: 'Tamale', x: 160, z: 690, tint: 0x9a865e },
  ] as const;

  // Append one independent driving circuit per regional hub. Existing traffic
  // specs already reserve loop indexes 3–8 for Kumasi, Tema, Koforidua,
  // Cape Coast, Takoradi and Tamale respectively.
  roadLoops.push(...buildRegionalRoadLoops(regionalHubs));

  const regionalGroundMat = new THREE.MeshStandardMaterial({
    color: 0x6f7955,
    roughness: 0.98,
    metalness: 0.0,
  });
  const highwayMat = new THREE.MeshStandardMaterial({
    color: 0x30363a,
    roughness: 0.94,
    metalness: 0.02,
  });
  const highwayEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x9a927f,
    roughness: 0.98,
  });
  const highwayLineMat = new THREE.MeshBasicMaterial({ color: 0xe5c65b });

  const addHighwaySegment = (from: [number, number], to: [number, number]) => {
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    const length = Math.hypot(dx, dz);
    if (length < 1) return;
    const angle = Math.atan2(-dz, dx);
    const midX = (from[0] + to[0]) * 0.5;
    const midZ = (from[1] + to[1]) * 0.5;

    const road = new THREE.Mesh(new THREE.BoxGeometry(length, 0.11, 18), highwayMat);
    road.position.set(midX, 0.018, midZ);
    road.rotation.y = angle;
    road.receiveShadow = true;
    group.add(road);

    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 1.2), highwayEdgeMat);
      edge.position.set(midX, 0.025, midZ);
      edge.rotation.y = angle;
      edge.position.x += Math.sin(angle) * side * 9.3;
      edge.position.z += Math.cos(angle) * side * 9.3;
      group.add(edge);
    }

    const dashCount = Math.max(2, Math.floor(length / 24));
    for (let i = 0; i < dashCount; i += 1) {
      const t = (i + 0.5) / dashCount;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(7, 0.025, 0.28), highwayLineMat);
      dash.position.set(from[0] + dx * t, 0.083, from[1] + dz * t);
      dash.rotation.y = angle;
      group.add(dash);
    }
  };

  const highways: Array<Array<[number, number]>> = [
    [[0, -132], [-104, -154], [-228, -188], [-356, -218], [-486, -246]],
    [[132, 76], [170, 76], [220, 76], [255, 76]],
    [[132, -76], [232, -112], [334, -164], [432, -208], [486, -246]],
    [[-46, 132], [-148, 205], [-252, 286], [-366, 370], [-486, 456]],
    [[12, -132], [38, 16], [72, 180], [106, 346], [144, 510], [160, 666]],
    [[-486, -246], [-590, -210], [-690, -156], [-760, -88]],
    [[-486, 456], [-610, 432], [-722, 372], [-760, 292]],
  ];
  highways.forEach((route) => {
    for (let i = 0; i < route.length - 1; i += 1) addHighwaySegment(route[i], route[i + 1]);
  });

  const hubBuildingKeys: WorldAssetKey[] = [
    'bldg_balcony', 'bldg_wide', 'bldg_shop', 'bldg_3story',
    'bldg_4story', 'bldg_6story',
  ];

  const addRegionalHub = (hub: (typeof regionalHubs)[number], hubIndex: number) => {
    const groundMaterial = regionalGroundMat.clone();
    groundMaterial.color.setHex(hub.tint);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300),
      groundMaterial
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(hub.x, -0.012, hub.z);
    ground.receiveShadow = true;
    group.add(ground);

    const localRoadMat = highwayMat.clone();
    const crossRoadA = new THREE.Mesh(new THREE.BoxGeometry(250, 0.12, 17), localRoadMat);
    crossRoadA.position.set(hub.x, 0.035, hub.z);
    crossRoadA.receiveShadow = true;
    group.add(crossRoadA);
    const crossRoadB = new THREE.Mesh(new THREE.BoxGeometry(17, 0.12, 250), localRoadMat);
    crossRoadB.position.set(hub.x, 0.036, hub.z);
    crossRoadB.receiveShadow = true;
    group.add(crossRoadB);

    // Perimeter roads give each regional centre its own local traffic circuit.
    const perimeterA = new THREE.Mesh(new THREE.BoxGeometry(270, 0.12, 18), localRoadMat);
    perimeterA.position.set(hub.x, 0.04, hub.z - 130);
    group.add(perimeterA);
    const perimeterB = new THREE.Mesh(new THREE.BoxGeometry(270, 0.12, 18), localRoadMat);
    perimeterB.position.set(hub.x, 0.04, hub.z + 130);
    group.add(perimeterB);
    const perimeterC = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 270), localRoadMat);
    perimeterC.position.set(hub.x - 130, 0.04, hub.z);
    group.add(perimeterC);
    const perimeterD = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 270), localRoadMat);
    perimeterD.position.set(hub.x + 130, 0.04, hub.z);
    group.add(perimeterD);

    // Realistic street furniture gives each regional junction road-level detail.
    const junctions: Array<[number, number, number]> = [
      [-12, -12, 0], [12, -12, Math.PI / 2], [12, 12, Math.PI], [-12, 12, -Math.PI / 2],
    ];
    junctions.forEach(([ox, oz, rotation]) => {
      const signal = worldAssets?.cloneFitted('trafficlight', { height: 4.6, disableCastShadow: true });
      if (signal) {
        signal.position.set(hub.x + ox, 0, hub.z + oz);
        signal.rotation.y = rotation;
        group.add(signal);
      }
    });
    const lampOffsets: Array<[number, number]> = [
      [-116, -116], [116, -116], [-116, 116], [116, 116],
      [-116, 0], [116, 0], [0, -116], [0, 116],
    ];
    lampOffsets.forEach(([ox, oz], index) => {
      const lamp = worldAssets?.cloneFitted('streetlamp', { height: 7.2, disableCastShadow: true });
      if (!lamp) return;
      lamp.position.set(hub.x + ox, 0, hub.z + oz);
      lamp.rotation.y = (index % 4) * Math.PI / 2;
      group.add(lamp);
    });
    for (const [ox, oz, rotation] of [
      [-104, -104, 0], [104, -104, Math.PI / 2],
      [104, 104, Math.PI], [-104, 104, -Math.PI / 2],
    ] as Array<[number, number, number]>) {
      const stop = worldAssets?.cloneFitted('sign_stop', { height: 2.8, disableCastShadow: true });
      if (!stop) continue;
      stop.position.set(hub.x + ox, 0, hub.z + oz);
      stop.rotation.y = rotation;
      group.add(stop);
    }

    // A modest four-quadrant town centre: realistic imported buildings, open streets,
    // and explicit Rapier blockers so cars and pedestrians cannot pass through them.
    const blocks: Array<[number, number]> = [
      [-72, -72], [-72, 72], [72, -72], [72, 72],
      [-112, 0], [112, 0], [0, -112], [0, 112],
    ];
    blocks.forEach(([ox, oz], index) => {
      const x = hub.x + ox;
      const z = hub.z + oz;
      const height = 12 + ((index * 7 + hubIndex * 5) % 5) * 4.2;
      const key = hubBuildingKeys[(index + hubIndex * 2) % hubBuildingKeys.length];
      const building = worldAssets?.cloneFitted(key, { height, disableCastShadow: true });
      if (building) {
        building.position.set(x, 0, z);
        building.rotation.y = ((index * 0.37) + (hubIndex * 0.61)) % (Math.PI * 2);
        group.add(building);
      } else {
        const fallback = new THREE.Mesh(
          new THREE.BoxGeometry(15, height, 15),
          new THREE.MeshStandardMaterial({ color: 0xb8a38b, roughness: 0.9 })
        );
        fallback.position.set(x, height * 0.5, z);
        group.add(fallback);
      }
      colliders.push({ x, y: height * 0.5, z, w: 17, h: height, d: 17 });
    });

    // Market-side shade trees and streetlights make each town recognisable without
    // repeating Accra's exact skyline.
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + hubIndex * 0.23;
      const x = hub.x + Math.cos(angle) * 132;
      const z = hub.z + Math.sin(angle) * 132;
      const foliage = worldAssets?.cloneFitted(i % 2 === 0 ? 'palm_1' : 'palm_2', {
        height: 7.4 + (i % 3) * 0.8,
        disableCastShadow: true,
      });
      if (foliage) {
        foliage.position.set(x, 0, z);
        foliage.rotation.y = angle;
        group.add(foliage);
      }
    }

    // Regional town signatures: recognizable Ghanaian civic/commercial landmarks
    // keep the hubs visually distinct while sharing the same low-cost mesh materials.
    const themeMetal = new THREE.MeshStandardMaterial({ color: 0x39434a, roughness: 0.72, metalness: 0.58 });
    const themeConcrete = new THREE.MeshStandardMaterial({ color: 0xb6a58b, roughness: 0.94 });
    const themeWhite = new THREE.MeshStandardMaterial({ color: 0xe8e1cf, roughness: 0.9 });
    const themeRoof = new THREE.MeshStandardMaterial({
      color: [0xb85e3b, 0x55746d, 0x8a7657, 0xa58a68, 0x4d6266, 0x9b7b54][hubIndex],
      roughness: 0.84,
    });

    // Small covered market stalls occupy the open corners of each town square.
    const stallOffsets: Array<[number, number]> = [[-42, -42], [42, -42], [-42, 42], [42, 42]];
    const landmarkStallIndex = [2, 1, 2, 2, 1, 0][hubIndex];
    stallOffsets.forEach(([sx, sz], stallIndex) => {
      if (stallIndex === landmarkStallIndex) return;
      const stall = new THREE.Group();
      stall.position.set(hub.x + sx, 0, hub.z + sz);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 5.2), themeRoof);
      roof.position.y = 3.05;
      stall.add(roof);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 1.15), themeConcrete);
      counter.position.set(0, 0.55, 1.45);
      stall.add(counter);
      // Market counters and support posts are solid gameplay geometry too:
      // without these blockers the player and vehicles can pass straight through
      // the busiest stalls despite the visible market dressing.
      colliders.push({
        x: hub.x + sx,
        y: 0.55,
        z: hub.z + sz + 1.45,
        w: 5.6,
        h: 1.05,
        d: 1.15,
      });
      for (const px of [-3.1, 3.1]) {
        for (const pz of [-2.1, 2.1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.9, 0.16), themeMetal);
          post.position.set(px, 1.45, pz);
          stall.add(post);
        }
      }
      group.add(stall);
    });

    const addThemeBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
      colliders.push({ x: hub.x + x, y: y + h * 0.5, z: hub.z + z, w, h, d });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(hub.x + x, y + h * 0.5, hub.z + z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };

    if (hubIndex === 1 || hubIndex === 4) {
      // Tema and Takoradi: container yards and high gantry cranes.
      const containerMats = [0x9d493b, 0x365b68, 0x8c784b].map((color) =>
        new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.22 })
      );
      for (let row = 0; row < 3; row += 1) {
        addThemeBox(38 + row * 8, 0, -38, 7.2, 4.2, 15, containerMats[row]);
        addThemeBox(38 + row * 8, 4.2, -38, 7.2, 4.2, 15, containerMats[(row + 1) % 3]);
      }
      const craneX = hub.x - 48;
      for (const zOff of [-36, 32]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 27, 1.8), themeMetal);
        leg.position.set(craneX, 13.5, hub.z + zOff);
        group.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 72), themeMetal);
      beam.position.set(craneX, 27.2, hub.z - 2);
      group.add(beam);
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), themeRoof);
      trolley.position.set(craneX + 1, 25, hub.z + 5);
      group.add(trolley);
    } else if (hubIndex === 3) {
      // Cape Coast: a low coastal fort with corner watchtowers.
      addThemeBox(-48, 0, 38, 58, 8, 3.5, themeConcrete);
      addThemeBox(-48, 0, 9, 58, 8, 3.5, themeConcrete);
      for (const xOff of [-76, -20]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 14, 8), themeWhite);
        tower.position.set(hub.x + xOff, 7, hub.z + 23.5);
        group.add(tower);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 3.6, 4), themeRoof);
        roof.position.set(hub.x + xOff, 15.4, hub.z + 23.5);
        group.add(roof);
      }
    } else if (hubIndex === 5) {
      // Tamale: a northern civic hall with three pale domes and a slim minaret.
      addThemeBox(-28, 0, -42, 48, 8, 26, themeWhite);
      for (const [xOff, zOff, radius] of [[-42, -42, 5], [-28, -42, 6], [-14, -42, 5]] as Array<[number, number, number]>) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), themeRoof);
        dome.position.set(hub.x + xOff, 8, hub.z + zOff);
        group.add(dome);
      }
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.8, 17, 10), themeWhite);
      minaret.position.set(hub.x + 6, 8.5, hub.z - 42);
      group.add(minaret);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.2, 10), themeRoof);
      cap.position.set(hub.x + 6, 18, hub.z - 42);
      group.add(cap);
    } else if (hubIndex === 2) {
      // Koforidua: a named guest-lodge frontage with a courtyard.
      addThemeBox(-43, 0, 40, 44, 10, 12, themeWhite);
      addThemeBox(-43, 10, 40, 44, 1.2, 12, themeRoof);
      const porch = new THREE.Mesh(new THREE.BoxGeometry(48, 0.22, 3), themeMetal);
      porch.position.set(hub.x - 43, 4.5, hub.z + 31);
      group.add(porch);
    } else {
      // Kumasi: a larger market hall anchors the Kejetia trading district.
      addThemeBox(-45, 0, 40, 46, 7, 13, themeConcrete);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 0.5, 16), themeRoof);
      roof.position.set(hub.x - 45, 7.2, hub.z + 40);
      group.add(roof);
    }

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 112;
    const labelCtx = labelCanvas.getContext('2d');
    if (labelCtx) {
      labelCtx.fillStyle = 'rgba(11,17,24,0.9)';
      labelCtx.fillRect(0, 0, 512, 112);
      labelCtx.strokeStyle = '#e5b34f';
      labelCtx.lineWidth = 5;
      labelCtx.strokeRect(3, 3, 506, 106);
      labelCtx.fillStyle = '#f6f0df';
      labelCtx.font = 'bold 42px sans-serif';
      labelCtx.textAlign = 'center';
      labelCtx.textBaseline = 'middle';
      labelCtx.fillText(hub.name.toUpperCase(), 256, 55);
    }
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 4.8),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(labelCanvas),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    label.position.set(hub.x, 19, hub.z - 118);
    group.add(label);
  };

  regionalHubs.forEach((hub, index) => addRegionalHub(hub, index));

  const getDistrictName = (x: number, z: number): string => {
    if (Math.abs(x) <= 28 && Math.abs(z) <= 28) return 'Makola Market';
    if (x >= -170 && x <= 170 && z >= -170 && z <= 170) {
      if (z > 78) return 'Jamestown Coast';
      if (z < -48) return 'Black Crown Ridge';
      if (x > 46) return 'Osu Strip';
      if (x < -46) return 'Adabraka West';
      return 'Accra Central';
    }
    for (const hub of regionalHubs) {
      if (Math.hypot(x - hub.x, z - hub.z) <= 155) return hub.name;
    }
    if (Math.hypot(x + 760, z - 292) <= 155) return 'Takoradi';
    if (x < -640 && z > 180) return 'Western Coastal Road';
    if (x < -300 && z < -100) return 'Kumasi Highway';
    if (x > 300 && z < -100) return 'Eastern Corridor';
    if (z > 400) return 'Northern Trade Route';
    return 'Ghana Highway';
  };

  return {
    group,
    colliders,
    lampMats,
    lampLights,
    windowMats,
    beaconBeam,
    heliPadPos,
    oceanMesh,
    roadLoops,
    surfaceZones,
    getDistrictName,
  };
}
