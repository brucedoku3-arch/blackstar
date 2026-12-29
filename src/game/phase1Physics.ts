import * as THREE from 'three';

export type SurfaceType = 'asphalt' | 'concrete' | 'dirt' | 'grass' | 'sand' | 'water';

export interface SurfaceDef {
  type: SurfaceType;
  label: string;
  grip: number; // Forward & player traction multiplier (1.0 = dry asphalt)
  lateralGrip: number; // Vehicle lateral/drift grip multiplier
  rollingResistance: number; // Extra velocity damping per second
  speedMult: number; // Player foot speed multiplier
  dustColor: number; // Particle color on hard stop / drift
}

export const SURFACE_DEFS: Record<SurfaceType, SurfaceDef> = {
  asphalt: {
    type: 'asphalt',
    label: 'Asphalt',
    grip: 1.0,
    lateralGrip: 1.0,
    rollingResistance: 0.04,
    speedMult: 1.0,
    dustColor: 0xcbd5e1,
  },
  concrete: {
    type: 'concrete',
    label: 'Concrete',
    grip: 0.96,
    lateralGrip: 0.96,
    rollingResistance: 0.05,
    speedMult: 1.0,
    dustColor: 0xd6cfc2,
  },
  dirt: {
    type: 'dirt',
    label: 'Dirt',
    grip: 0.72,
    lateralGrip: 0.68,
    rollingResistance: 0.18,
    speedMult: 0.93,
    dustColor: 0xb08963,
  },
  grass: {
    type: 'grass',
    label: 'Grass',
    grip: 0.6,
    lateralGrip: 0.56,
    rollingResistance: 0.28,
    speedMult: 0.89,
    dustColor: 0x6b9450,
  },
  sand: {
    type: 'sand',
    label: 'Sand',
    grip: 0.44,
    lateralGrip: 0.42,
    rollingResistance: 0.46,
    speedMult: 0.8,
    dustColor: 0xe6cb99,
  },
  water: {
    type: 'water',
    label: 'Water',
    grip: 0.35,
    lateralGrip: 0.3,
    rollingResistance: 2.2,
    speedMult: 0.58,
    dustColor: 0x7dd3fc,
  },
};

export interface SurfaceZone {
  type: SurfaceType;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Surface Friction Manager matching the Accra city layout:
 * rings & gateways (asphalt), Makola terrace & block sidewalks (concrete),
 * lush park lawns (grass), Jamestown coastal shoreline (sand), harbor/ocean (water),
 * and unpaved urban alleys (dirt).
 */
export function querySurfaceAt(x: number, z: number, extraZones?: SurfaceZone[]): SurfaceDef {
  // 1. Atlantic Ocean / Harbor basin south of coastal seawall
  if (z >= 119.0) {
    return SURFACE_DEFS.water;
  }

  // 2. Jamestown sandy coastal beach strip between road and seawall
  if (z >= 103.0 && z < 119.0) {
    return SURFACE_DEFS.sand;
  }

  // 3. Explicit custom zones (park lawns, dirt test strips, etc.)
  if (extraZones) {
    for (let i = extraZones.length - 1; i >= 0; i--) {
      const zn = extraZones[i];
      if (x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
        return SURFACE_DEFS[zn.type];
      }
    }
  }

  // 4. Inner (±38) & Outer (±96) Asphalt Ring Roads (width 13 -> half-width 6.5)
  const onInnerH = Math.abs(Math.abs(z) - 38) <= 6.6 && Math.abs(x) <= 112;
  const onInnerV = Math.abs(Math.abs(x) - 38) <= 6.6 && Math.abs(z) <= 112;
  const onOuterH = Math.abs(Math.abs(z) - 96) <= 6.6 && Math.abs(x) <= 112;
  const onOuterV = Math.abs(Math.abs(x) - 96) <= 6.6 && Math.abs(z) <= 112;
  const onGateZ = Math.abs(x) <= 6.2 && Math.abs(z) >= 24 && Math.abs(z) <= 35;
  const onGateX = Math.abs(z) <= 6.2 && Math.abs(x) >= 24 && Math.abs(x) <= 35;
  const onHelipad = Math.hypot(x, z + 67) <= 11.2;
  if (onInnerH || onInnerV || onOuterH || onOuterV || onGateZ || onGateX || onHelipad) {
    return SURFACE_DEFS.asphalt;
  }

  // 5. Makola Market central concrete plaza
  if (Math.abs(x) <= 27 && Math.abs(z) <= 27) {
    return SURFACE_DEFS.concrete;
  }

  // 6. District concrete sidewalk pads
  if (
    (Math.abs(x) >= 44 && Math.abs(x) <= 90 && Math.abs(z) >= 44 && Math.abs(z) <= 90) ||
    (Math.abs(x) >= 44 && Math.abs(x) <= 90 && Math.abs(z) <= 30)
  ) {
    return SURFACE_DEFS.concrete;
  }

  // 7. Unpaved Accra urban alleys / shoulders
  return SURFACE_DEFS.dirt;
}

// =============================================================================
// WATER VOLUME & ARCHIMEDES VOLUME-BASED BUOYANCY SYSTEM
// =============================================================================

export interface WaterVolumeConfig {
  baseY: number;
  minZ: number;
  density: number; // kg/m^3 (seawater = 1025)
  waveAmplitude: number;
  waveFrequency: number;
  waveSpeed: number;
}

export const ATLANTIC_WATER: WaterVolumeConfig = {
  baseY: -0.45,
  minZ: 118.5,
  density: 1025,
  waveAmplitude: 0.24,
  waveFrequency: 0.22,
  waveSpeed: 1.55,
};

export function sampleWaterHeight(x: number, z: number, time: number, cfg: WaterVolumeConfig = ATLANTIC_WATER): number {
  const t = time * cfg.waveSpeed;
  const wave =
    Math.sin(x * cfg.waveFrequency + t) * 0.58 +
    Math.cos(z * cfg.waveFrequency * 0.88 + t * 1.24) * 0.42;
  return cfg.baseY + wave * cfg.waveAmplitude;
}

export interface BuoyancyBody {
  id: number;
  kind: 'wood_crate' | 'buoy_barrel' | 'steel_drum';
  root: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  angVel: THREE.Vector3;
  halfSize: THREE.Vector3;
  mass: number; // kg
  volume: number; // m^3
  buoyancyScale: number;
  submergedFraction: number;
  sampleOffsets: THREE.Vector3[];
  seabedY: number;
}

export function createBuoyancyDemoBodies(scene: THREE.Scene): BuoyancyBody[] {
  const bodies: BuoyancyBody[] = [];

  const specs: Array<{
    kind: BuoyancyBody['kind'];
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    mass: number;
    scale: number;
    color: number;
  }> = [
    // Floating wooden crates right south of the Jamestown seawall
    { kind: 'wood_crate', x: -8, y: 0.4, z: 124.5, sx: 1.35, sy: 1.05, sz: 1.35, mass: 360, scale: 1.08, color: 0x9c6c3b },
    { kind: 'wood_crate', x: 2, y: 0.2, z: 126.2, sx: 1.6, sy: 1.1, sz: 1.2, mass: 480, scale: 1.05, color: 0xb07c45 },
    { kind: 'wood_crate', x: 14, y: 0.5, z: 125.0, sx: 1.2, sy: 1.2, sz: 1.2, mass: 320, scale: 1.1, color: 0x8f5f32 },
    // Bright floating harbor buoys / barrels
    { kind: 'buoy_barrel', x: -16, y: 0.1, z: 127.0, sx: 0.9, sy: 1.35, sz: 0.9, mass: 240, scale: 1.12, color: 0xea580c },
    { kind: 'buoy_barrel', x: 8, y: 0.2, z: 128.8, sx: 0.9, sy: 1.35, sz: 0.9, mass: 280, scale: 1.1, color: 0xf59e0b },
    // Heavy steel cargo drum (density > seawater -> sinks steadily to seabed!)
    { kind: 'steel_drum', x: -2, y: 0.6, z: 123.5, sx: 0.95, sy: 1.2, sz: 0.95, mass: 1850, scale: 0.9, color: 0x475569 },
  ];

  const makeOffsets = (hx: number, hy: number, hz: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    for (const sx of [-0.55, 0.55]) {
      for (const sy of [-0.55, 0.55]) {
        for (const sz of [-0.55, 0.55]) {
          pts.push(new THREE.Vector3(sx * hx, sy * hy, sz * hz));
        }
      }
    }
    return pts;
  };

  specs.forEach((sp, i) => {
    const group = new THREE.Group();
    let mesh: THREE.Mesh;
    if (sp.kind === 'wood_crate') {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sp.sx, sp.sy, sp.sz),
        new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.86 })
      );
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(sp.sx + 0.04, 0.16, sp.sz + 0.04),
        new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.72 })
      );
      group.add(band);
    } else {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(sp.sx * 0.5, sp.sx * 0.5, sp.sy, 12),
        new THREE.MeshStandardMaterial({
          color: sp.color,
          roughness: sp.kind === 'steel_drum' ? 0.38 : 0.65,
          metalness: sp.kind === 'steel_drum' ? 0.72 : 0.15,
        })
      );
      if (sp.kind === 'buoy_barrel') {
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.sx * 0.52, sp.sx * 0.52, 0.22, 12),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        group.add(stripe);
      }
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    group.position.set(sp.x, sp.y, sp.z);
    scene.add(group);

    bodies.push({
      id: i + 1,
      kind: sp.kind,
      root: group,
      pos: new THREE.Vector3(sp.x, sp.y, sp.z),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(0, i * 0.6, 0),
      angVel: new THREE.Vector3(),
      halfSize: new THREE.Vector3(sp.sx * 0.5, sp.sy * 0.5, sp.sz * 0.5),
      mass: sp.mass,
      volume: Math.max(0.1, sp.sx * sp.sy * sp.sz),
      buoyancyScale: sp.scale,
      submergedFraction: 0,
      sampleOffsets: makeOffsets(sp.sx * 0.5, sp.sy * 0.5, sp.sz * 0.5),
      seabedY: -3.2 + sp.sy * 0.5,
    });
  });

  return bodies;
}

const _bTempPt = new THREE.Vector3();
const _bQuat = new THREE.Quaternion();
const _bUp = new THREE.Vector3(0, 1, 0);
const _bTorque = new THREE.Vector3();
const _bRelPt = new THREE.Vector3();

/**
 * Multi-point Archimedes buoyancy solver (zero allocations per frame).
 */
export function updateBuoyancyBodies(bodies: BuoyancyBody[], dt: number, time: number): void {
  const g = 9.81;
  for (const b of bodies) {
    _bQuat.setFromEuler(b.rot);
    const cellVol = b.volume / b.sampleOffsets.length;
    const cellRadius = Math.max(0.1, b.halfSize.y * 0.55);

    let forceY = -b.mass * g;
    let torqueX = 0;
    let torqueZ = 0;
    let subSum = 0;

    for (let i = 0; i < b.sampleOffsets.length; i++) {
      _bRelPt.copy(b.sampleOffsets[i]).applyQuaternion(_bQuat);
      _bTempPt.copy(b.pos).add(_bRelPt);
      const waterY = sampleWaterHeight(_bTempPt.x, _bTempPt.z, time);
      const depth = waterY - _bTempPt.y;
      const subRatio = THREE.MathUtils.clamp((depth + cellRadius) / (2 * cellRadius), 0, 1);
      if (subRatio <= 0) continue;

      subSum += subRatio;
      const upForce = ATLANTIC_WATER.density * (cellVol * subRatio) * g * b.buoyancyScale;
      forceY += upForce;

      // Torque = r x F_upward -> naturally pitches & rolls crates on passing waves
      _bTorque.copy(_bRelPt).cross(_bUp).multiplyScalar(upForce);
      torqueX += _bTorque.x;
      torqueZ += _bTorque.z;
    }

    b.submergedFraction = subSum / b.sampleOffsets.length;

    const invMass = 1 / b.mass;
    const inertia = Math.max(60, b.mass * (b.halfSize.x * b.halfSize.x + b.halfSize.z * b.halfSize.z) * 0.65);

    b.vel.y += forceY * invMass * dt;

    // Gentle harbor current drift
    if (b.submergedFraction > 0.02) {
      b.vel.x += Math.sin(time * 0.4 + b.id) * 0.14 * b.submergedFraction * dt;
      b.vel.z += Math.cos(time * 0.35 + b.id) * 0.08 * b.submergedFraction * dt;
    }

    const linDrag = THREE.MathUtils.lerp(0.15, 2.9, b.submergedFraction);
    const angDrag = THREE.MathUtils.lerp(0.25, 3.2, b.submergedFraction);
    const dampLin = Math.exp(-linDrag * dt);
    const dampAng = Math.exp(-angDrag * dt);

    b.vel.multiplyScalar(dampLin);
    b.angVel.x = (b.angVel.x + (torqueX / inertia) * dt) * dampAng;
    b.angVel.y *= dampAng;
    b.angVel.z = (b.angVel.z + (torqueZ / inertia) * dt) * dampAng;

    b.pos.addScaledVector(b.vel, dt);
    b.rot.x += b.angVel.x * dt;
    b.rot.y += b.angVel.y * dt;
    b.rot.z += b.angVel.z * dt;

    // Clamp softly to seabed (dense steel drum rests on ocean floor)
    if (b.pos.y < b.seabedY) {
      b.pos.y = b.seabedY;
      b.vel.y = Math.max(0, b.vel.y * -0.15);
      b.vel.x *= 0.85;
      b.vel.z *= 0.85;
    }

    // Keep floating props in visible harbor zone
    b.pos.x = THREE.MathUtils.clamp(b.pos.x, -26, 26);
    b.pos.z = THREE.MathUtils.clamp(b.pos.z, 121.5, 134);

    b.root.position.copy(b.pos);
    b.root.rotation.copy(b.rot);
  }
}

// =============================================================================
// DESTRUCTIBLE STREET PROPS (STREETLIGHTS, HYDRANTS, WOODEN FENCES, BOLLARDS)
// =============================================================================

export type DestructibleKind = 'streetlight' | 'hydrant' | 'fence' | 'barrel';

export interface DestructibleProp {
  id: number;
  kind: DestructibleKind;
  root: THREE.Group;
  stumpMesh?: THREE.Object3D;
  light?: THREE.PointLight;
  lampMat?: THREE.MeshBasicMaterial;
  originPos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  angVel: THREE.Vector3;
  radius: number;
  height: number;
  mass: number;
  hp: number;
  maxHp: number;
  detached: boolean;
  broken: boolean;
  geyserTimer: number;
}

export interface DestructibleDebris {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function spawnDestructibleStreetProps(scene: THREE.Scene): {
  props: DestructibleProp[];
  group: THREE.Group;
} {
  const group = new THREE.Group();
  const props: DestructibleProp[] = [];
  let idSeq = 1;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.48, metalness: 0.72 });
  const redHydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.35 });
  const flangeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f6236, roughness: 0.9 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.55, metalness: 0.3 });

  // 1. Destructible Streetlights along Kwame Nkrumah Ave & Inner Ring
  const lampSpots: Array<[number, number, number]> = [
    [-10.5, 31.2, 0],
    [10.5, 31.2, 0],
    [-22, 44.8, Math.PI],
    [22, 44.8, Math.PI],
    [-31.2, 22, Math.PI / 2],
    [31.2, 22, -Math.PI / 2],
  ];
  for (const [x, z, rotY] of lampSpots) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 5.8, 8), poleMat);
    pole.position.y = 2.9;
    pole.castShadow = true;
    root.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.45), poleMat);
    arm.position.set(0, 5.75, 0.68);
    root.add(arm);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd88c });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.46), lampMat);
    bulb.position.set(0, 5.65, 1.28);
    root.add(bulb);

    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.14, 8), flangeMat);
    stump.position.set(x, 0.07, z);
    stump.visible = false;
    group.add(stump);
    group.add(root);

    props.push({
      id: idSeq++,
      kind: 'streetlight',
      root,
      stumpMesh: stump,
      light: undefined,
      lampMat,
      originPos: new THREE.Vector3(x, 0, z),
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(0, rotY, 0),
      angVel: new THREE.Vector3(),
      radius: 0.48,
      height: 5.8,
      mass: 95,
      hp: 3,
      maxHp: 3,
      detached: false,
      broken: false,
      geyserTimer: 0,
    });
  }

  // 2. Destructible Fire Hydrants (erupt with water geyser when sheared off!)
  const hydrantSpots: Array<[number, number]> = [
    [-6.5, 31.4],
    [6.5, 31.4],
    [-19, 44.4],
    [19, 44.4],
    [-31.4, 8.5],
    [31.4, -8.5],
    [10, 89.2],
  ];
  for (const [x, z] of hydrantSpots) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.88, 10), redHydrantMat);
    body.position.y = 0.44;
    body.castShadow = true;
    root.add(body);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), redHydrantMat);
    cap.position.y = 0.86;
    root.add(cap);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 8), flangeMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.y = 0.58;
    root.add(nozzle);

    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.26, 0.14, 10), flangeMat);
    stump.position.set(x, 0.07, z);
    stump.visible = false;
    group.add(stump);
    group.add(root);

    props.push({
      id: idSeq++,
      kind: 'hydrant',
      root,
      stumpMesh: stump,
      originPos: new THREE.Vector3(x, 0, z),
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      angVel: new THREE.Vector3(),
      radius: 0.45,
      height: 0.95,
      mass: 48,
      hp: 2,
      maxHp: 2,
      detached: false,
      broken: false,
      geyserTimer: 0,
    });
  }

  // 3. Destructible Wooden Fences bordering the park lawn & dirt strip
  const fenceSpots: Array<[number, number, number]> = [
    [-20, 46.2, 0],
    [-16.4, 46.2, 0],
    [-12.8, 46.2, 0],
    [12.8, 46.2, 0],
    [16.4, 46.2, 0],
    [20, 46.2, 0],
    [-24, 102.6, 0],
    [-20.4, 102.6, 0],
  ];
  for (const [x, z, rotY] of fenceSpots) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotY;
    for (const px of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), woodMat);
      post.position.set(px, 0.62, 0);
      post.castShadow = true;
      root.add(post);
    }
    for (const ry of [0.42, 0.92]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.08), woodMat);
      rail.position.set(0, ry, 0);
      rail.castShadow = true;
      root.add(rail);
    }
    group.add(root);

    props.push({
      id: idSeq++,
      kind: 'fence',
      root,
      originPos: new THREE.Vector3(x, 0, z),
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(0, rotY, 0),
      angVel: new THREE.Vector3(),
      radius: 1.55,
      height: 1.25,
      mass: 28,
      hp: 1.5,
      maxHp: 1.5,
      detached: false,
      broken: false,
      geyserTimer: 0,
    });
  }

  // 4. Roadside Industrial Barrels
  const barrelSpots: Array<[number, number]> = [
    [-14.5, 31.2],
    [-13.4, 31.6],
    [14.5, 31.2],
    [13.4, 31.5],
    [-8, 104.2],
    [6, 104.4],
  ];
  for (const [x, z] of barrelSpots) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.02, 10), barrelMat);
    mesh.position.y = 0.51;
    mesh.castShadow = true;
    root.add(mesh);
    group.add(root);

    props.push({
      id: idSeq++,
      kind: 'barrel',
      root,
      originPos: new THREE.Vector3(x, 0, z),
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      angVel: new THREE.Vector3(),
      radius: 0.45,
      height: 1.02,
      mass: 32,
      hp: 2,
      maxHp: 2,
      detached: false,
      broken: false,
      geyserTimer: 0,
    });
  }

  scene.add(group);
  return { props, group };
}

export function resetDestructibleProps(props: DestructibleProp[]): void {
  for (const p of props) {
    p.pos.copy(p.originPos);
    p.vel.set(0, 0, 0);
    p.rot.set(0, p.kind === 'streetlight' ? p.root.rotation.y : 0, 0);
    p.angVel.set(0, 0, 0);
    p.hp = p.maxHp;
    p.detached = false;
    p.broken = false;
    p.geyserTimer = 0;
    p.root.visible = true;
    p.root.position.copy(p.pos);
    p.root.rotation.set(0, p.rot.y, 0);
    if (p.stumpMesh) p.stumpMesh.visible = false;
  }
}

export function detachDestructibleProp(
  prop: DestructibleProp,
  impactDir: THREE.Vector3,
  impactSpeed: number,
  spawnBurst: (pos: THREE.Vector3, count: number, color: number, speed: number) => void
): void {
  if (prop.detached || prop.broken) return;
  prop.detached = true;

  if (prop.stumpMesh) {
    prop.stumpMesh.visible = true;
  }

  const pushMag = THREE.MathUtils.clamp(impactSpeed * 0.85, 4.5, 16);
  prop.vel.set(
    impactDir.x * pushMag,
    prop.kind === 'streetlight' ? 2.4 : Math.max(2.8, pushMag * 0.42),
    impactDir.z * pushMag
  );
  // Tumble axis perpendicular to impact
  prop.angVel.set(
    impactDir.z * (prop.kind === 'streetlight' ? 3.2 : 7.5),
    (Math.random() - 0.5) * 4.5,
    -impactDir.x * (prop.kind === 'streetlight' ? 3.2 : 7.5)
  );

  if (prop.kind === 'streetlight') {
    if (prop.light) prop.light.intensity = 0;
    if (prop.lampMat) prop.lampMat.color.setHex(0x374151);
    spawnBurst(new THREE.Vector3(prop.pos.x, 2.2, prop.pos.z), 12, 0xfbbf24, 6.2);
  } else if (prop.kind === 'hydrant') {
    prop.geyserTimer = 14.0;
    spawnBurst(new THREE.Vector3(prop.originPos.x, 0.35, prop.originPos.z), 16, 0x7dd3fc, 7.0);
  } else if (prop.kind === 'fence') {
    spawnBurst(new THREE.Vector3(prop.pos.x, 0.7, prop.pos.z), 14, 0xa87644, 5.8);
  } else {
    spawnBurst(new THREE.Vector3(prop.pos.x, 0.6, prop.pos.z), 8, 0xeab308, 4.5);
  }
}

export function updateDestructibleProps(
  props: DestructibleProp[],
  dt: number,
  spawnBurst: (pos: THREE.Vector3, count: number, color: number, speed: number) => void
): void {
  for (const p of props) {
    // Active ruptured fire hydrant water geyser spray!
    if (p.kind === 'hydrant' && p.detached && p.geyserTimer > 0) {
      p.geyserTimer -= dt;
      if (Math.random() < Math.min(1, dt * 18)) {
        spawnBurst(new THREE.Vector3(p.originPos.x, 0.3, p.originPos.z), 2, 0xbae6fd, 6.4);
      }
    }

    if (!p.detached || p.broken) continue;

    p.vel.y -= 22.0 * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.rot.x += p.angVel.x * dt;
    p.rot.y += p.angVel.y * dt;
    p.rot.z += p.angVel.z * dt;

    const restY = p.kind === 'streetlight' ? 0.22 : 0.26;
    if (p.pos.y < restY) {
      p.pos.y = restY;
      p.vel.y = Math.abs(p.vel.y) > 1.2 ? -p.vel.y * 0.28 : 0;
      p.vel.x *= Math.exp(-4.2 * dt);
      p.vel.z *= Math.exp(-4.2 * dt);
      p.angVel.multiplyScalar(Math.exp(-4.8 * dt));
    }

    // Clamp streetlights near horizontal once toppled
    if (p.kind === 'streetlight') {
      p.rot.x = THREE.MathUtils.clamp(p.rot.x, -Math.PI * 0.49, Math.PI * 0.49);
      p.rot.z = THREE.MathUtils.clamp(p.rot.z, -Math.PI * 0.49, Math.PI * 0.49);
    }

    p.root.position.copy(p.pos);
    p.root.rotation.copy(p.rot);
  }
}

export function formatClockTime(hours: number): string {
  const h = Math.floor(((hours % 24) + 24) % 24);
  const m = Math.floor(((((hours % 24) + 24) % 24) - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
