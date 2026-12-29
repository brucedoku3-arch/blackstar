import type { EnemySpawnDef, JumpPadDef, PlatformDef, PropDef } from './types';

// Single source of truth for both Three.js visual geometry and Rapier static colliders.
export const ARENA_HALF_SIZE = 27;

export interface MarketStallDef {
  id: string;
  x: number;
  y: number; // bottom Y on floor
  z: number;
  w: number;
  d: number;
  h: number; // counter-to-roof height
  rotY: number;
  roofStyle: 'zinc' | 'stripeA' | 'stripeB' | 'stripeC';
  accentColor: number;
}

export interface MarketUmbrellaDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  tiltX: number;
  tiltZ: number;
  colorA: number;
  colorB: number;
}

// Compute exact ramp tilt angle so bottom meets y=0 and top meets elevated terrace cleanly
function makeRamp(
  id: string,
  centerX: number,
  centerZ: number,
  width: number,
  runLength: number,
  height: number,
  facing: 'north' | 'south' | 'east' | 'west'
): PlatformDef {
  const slopeLen = Math.hypot(runLength, height);
  const angle = Math.atan2(height, runLength);
  const thick = 0.55;
  const ny = Math.cos(angle);
  const nz = Math.sin(angle);
  const y = height * 0.5 - thick * 0.5 * ny;
  let rotX = 0;
  let rotZ = 0;
  let w = width;
  let d = slopeLen;
  let x = centerX;
  let z = centerZ;

  if (facing === 'north') {
    rotX = angle;
    z += thick * 0.5 * nz;
  } else if (facing === 'south') {
    rotX = -angle;
    z -= thick * 0.5 * nz;
  } else if (facing === 'east') {
    w = slopeLen;
    d = width;
    rotZ = angle;
    x += thick * 0.5 * nz;
  } else {
    w = slopeLen;
    d = width;
    rotZ = -angle;
    x -= thick * 0.5 * nz;
  }

  return {
    id,
    x,
    y,
    z,
    w,
    h: thick,
    d,
    rotX,
    rotZ,
    kind: 'ramp',
    color: 0xa4927c,
    trimColor: 0xc87433,
  };
}

// Accra Market layout — narrow lively lanes leading through stalls, rooftop walkways & cover crates
export const LEVEL_PLATFORMS: PlatformDef[] = [
  // Sun-baked packed market road ground (top surface at y = 0)
  { id: 'ground', x: 0, y: -1, z: 0, w: ARENA_HALF_SIZE * 2, h: 2, d: ARENA_HALF_SIZE * 2, kind: 'ground', color: 0x9b8672 },

  // Central raised concrete loading deck / market stall spine (y = 2.4)
  { id: 'center_deck', x: 0, y: 1.2, z: -2, w: 9.6, h: 2.4, d: 8.6, kind: 'deck', color: 0xc6ae8e, trimColor: 0xb96839 },

  // Smooth concrete ramps on north & south of central platform for high-speed lane transitions
  makeRamp('ramp_south', 0, 5.5, 4.6, 6.4, 2.4, 'north'),
  makeRamp('ramp_north', 0, -9.5, 4.6, 6.4, 2.4, 'south'),

  // North Upper Balcony & Shopfront Overlook (y = 4.8) framing the market lane
  { id: 'north_catwalk', x: 0, y: 2.4, z: -20.5, w: 24, h: 4.8, d: 6.2, kind: 'catwalk', color: 0xd0b896, trimColor: 0x3f6e68 },

  // Flanking step ledges connecting upper shop balcony to side market lanes
  { id: 'north_step_w', x: -13.6, y: 1.85, z: -15.2, w: 4.6, h: 3.7, d: 4.8, kind: 'step', color: 0xc5aa86, trimColor: 0xc87d32 },
  { id: 'north_step_e', x: 13.6, y: 1.85, z: -15.2, w: 4.6, h: 3.7, d: 4.8, kind: 'step', color: 0xc5aa86, trimColor: 0xc87d32 },

  // West Market Stall Row terrace (narrower lanes between center deck & west stalls)
  { id: 'west_low', x: -13.8, y: 0.7, z: 3.8, w: 5.8, h: 1.4, d: 8.2, kind: 'deck', color: 0xc9b08e, trimColor: 0xc84b31 },
  { id: 'west_high', x: -15.2, y: 1.55, z: -6.2, w: 5.6, h: 3.1, d: 6.8, kind: 'deck', color: 0xbca483, trimColor: 0x2b6b88 },

  // East Market Stall Row terrace (creates tight flanking alleys!)
  { id: 'east_low', x: 13.8, y: 0.7, z: 3.8, w: 5.8, h: 1.4, d: 8.2, kind: 'deck', color: 0xc9b08e, trimColor: 0x2f6b56 },
  { id: 'east_high', x: 15.2, y: 1.55, z: -6.2, w: 5.6, h: 3.1, d: 6.8, kind: 'deck', color: 0xbca483, trimColor: 0xc84b31 },

  // South flanking stall plinths forming narrow entry alley
  { id: 'island_sw', x: -8.6, y: 1.0, z: 12.2, w: 3.8, h: 2.0, d: 4.2, kind: 'step', color: 0xcab18e, trimColor: 0xd0892a },
  { id: 'island_se', x: 8.6, y: 1.0, z: 12.2, w: 3.8, h: 2.0, d: 4.2, kind: 'step', color: 0xcab18e, trimColor: 0x2b6b88 },

  // South entry sidewalk curb framing player start
  { id: 'south_terrace', x: 0, y: 0.22, z: 19.6, w: 13, h: 0.44, d: 7.2, kind: 'step', color: 0xbda788, trimColor: 0xa6623a },

  // Perimeter plaster market walls with 4 wide 12m avenue gateways opening straight into Accra!
  { id: 'wall_n_l', x: -17.3, y: 2.8, z: -ARENA_HALF_SIZE - 0.8, w: 22.6, h: 5.6, d: 1.6, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_n_r', x: 17.3, y: 2.8, z: -ARENA_HALF_SIZE - 0.8, w: 22.6, h: 5.6, d: 1.6, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_s_l', x: -17.3, y: 2.2, z: ARENA_HALF_SIZE + 0.8, w: 22.6, h: 4.4, d: 1.6, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_s_r', x: 17.3, y: 2.2, z: ARENA_HALF_SIZE + 0.8, w: 22.6, h: 4.4, d: 1.6, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_w_n', x: -ARENA_HALF_SIZE - 0.8, y: 2.6, z: -16.5, w: 1.6, h: 5.2, d: 21, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_w_s', x: -ARENA_HALF_SIZE - 0.8, y: 2.6, z: 16.5, w: 1.6, h: 5.2, d: 21, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_e_n', x: ARENA_HALF_SIZE + 0.8, y: 2.6, z: -16.5, w: 1.6, h: 5.2, d: 21, kind: 'ground', color: 0xb48a64 },
  { id: 'wall_e_s', x: ARENA_HALF_SIZE + 0.8, y: 2.6, z: 16.5, w: 1.6, h: 5.2, d: 21, kind: 'ground', color: 0xb48a64 },
];

// Tactical cover crates, concrete barriers & support columns (still wired to GLB upload slots!)
export const LEVEL_PROPS: PropDef[] = [
  // Low concrete / wooden cover barricades lining narrow market lanes
  { id: 'cover_c1', kind: 'cover', x: -2.6, y: 2.4, z: -4.8, w: 2.5, h: 1.15, d: 0.72, rotY: 0 },
  { id: 'cover_c2', kind: 'cover', x: 2.6, y: 2.4, z: -4.8, w: 2.5, h: 1.15, d: 0.72, rotY: 0 },
  { id: 'cover_c3', kind: 'cover', x: 0, y: 2.4, z: 1.2, w: 2.7, h: 1.1, d: 0.72, rotY: 0 },
  { id: 'cover_s1', kind: 'cover', x: -4.4, y: 0, z: 11.4, w: 2.5, h: 1.12, d: 0.72, rotY: 0.12 },
  { id: 'cover_s2', kind: 'cover', x: 4.4, y: 0, z: 11.4, w: 2.5, h: 1.12, d: 0.72, rotY: -0.12 },
  { id: 'cover_n1', kind: 'cover', x: -4.2, y: 4.8, z: -18.0, w: 2.7, h: 1.12, d: 0.72, rotY: 0 },
  { id: 'cover_n2', kind: 'cover', x: 4.2, y: 4.8, z: -18.0, w: 2.7, h: 1.12, d: 0.72, rotY: 0 },
  { id: 'cover_w1', kind: 'cover', x: -11.4, y: 1.4, z: 3.8, w: 2.4, h: 1.1, d: 0.68, rotY: Math.PI / 2 },
  { id: 'cover_e1', kind: 'cover', x: 11.4, y: 1.4, z: 3.8, w: 2.4, h: 1.1, d: 0.68, rotY: Math.PI / 2 },

  // Veranda / market arcade pillars framing the narrow sightlines
  { id: 'pillar_nw', kind: 'pillar', x: -8.6, y: 0, z: -10.8, w: 1.2, h: 5.8, d: 1.2 },
  { id: 'pillar_ne', kind: 'pillar', x: 8.6, y: 0, z: -10.8, w: 1.2, h: 5.8, d: 1.2 },
  { id: 'pillar_sw', kind: 'pillar', x: -8.6, y: 0, z: 6.2, w: 1.15, h: 4.9, d: 1.15 },
  { id: 'pillar_se', kind: 'pillar', x: 8.6, y: 0, z: 6.2, w: 1.15, h: 4.9, d: 1.15 },
  { id: 'pillar_cat_w', kind: 'pillar', x: -10.2, y: 4.8, z: -22.6, w: 1.1, h: 4.6, d: 1.1 },
  { id: 'pillar_cat_e', kind: 'pillar', x: 10.2, y: 4.8, z: -22.6, w: 1.1, h: 4.6, d: 1.1 },

  // Wooden market crates stacked along lanes & corners for crisp gunplay cover!
  { id: 'crate_1', kind: 'crate', x: -3.7, y: 2.4, z: -1.4, w: 1.15, h: 1.05, d: 1.15, rotY: 0.14 },
  { id: 'crate_2', kind: 'crate', x: 3.8, y: 2.4, z: -0.7, w: 1.15, h: 1.05, d: 1.15, rotY: -0.22 },
  { id: 'crate_3', kind: 'crate', x: -6.2, y: 0, z: 2.4, w: 1.2, h: 1.1, d: 1.2, rotY: 0.08 },
  { id: 'crate_4', kind: 'crate', x: -6.4, y: 0, z: 1.1, w: 0.95, h: 0.85, d: 0.95, rotY: -0.18 },
  { id: 'crate_5', kind: 'crate', x: 6.2, y: 0, z: 2.4, w: 1.2, h: 1.1, d: 1.2, rotY: -0.12 },
  { id: 'crate_6', kind: 'crate', x: 6.4, y: 0, z: 1.1, w: 0.95, h: 0.85, d: 0.95, rotY: 0.25 },
  { id: 'crate_7', kind: 'crate', x: -6.1, y: 0, z: -5.8, w: 1.18, h: 1.08, d: 1.18, rotY: 0.28 },
  { id: 'crate_8', kind: 'crate', x: 6.1, y: 0, z: -5.8, w: 1.18, h: 1.08, d: 1.18, rotY: -0.24 },
  { id: 'crate_9', kind: 'crate', x: -3.2, y: 0, z: 15.2, w: 1.1, h: 1.0, d: 1.1, rotY: 0.06 },
  { id: 'crate_10', kind: 'crate', x: 3.3, y: 0, z: 15.6, w: 1.1, h: 1.0, d: 1.1, rotY: -0.22 },
  { id: 'crate_11', kind: 'crate', x: -14.8, y: 3.1, z: -4.8, w: 1.15, h: 1.05, d: 1.15, rotY: 0.3 },
  { id: 'crate_12', kind: 'crate', x: 14.8, y: 3.1, z: -4.8, w: 1.15, h: 1.05, d: 1.15, rotY: -0.28 },
  { id: 'crate_13', kind: 'crate', x: 0, y: 4.8, z: -21.4, w: 1.3, h: 1.15, d: 1.3, rotY: 0.05 },
  { id: 'crate_14', kind: 'crate', x: -8.6, y: 2.0, z: 12.2, w: 1.05, h: 0.95, d: 1.05, rotY: 0.32 },
  { id: 'crate_15', kind: 'crate', x: 8.6, y: 2.0, z: 12.2, w: 1.05, h: 0.95, d: 1.05, rotY: -0.35 },
];

// Vibrant Accra market stalls lining the narrow lanes (with solid counters & corrugated/awning roofs)
export const MARKET_STALLS: MarketStallDef[] = [
  // West lane stalls (creating tight vibrant alley!)
  { id: 'stall_w1', x: -20.8, y: 0, z: 13.0, w: 5.2, d: 3.4, h: 2.9, rotY: Math.PI / 2, roofStyle: 'stripeA', accentColor: 0xc8462f },
  { id: 'stall_w2', x: -20.8, y: 0, z: 6.2, w: 5.2, d: 3.4, h: 3.1, rotY: Math.PI / 2, roofStyle: 'zinc', accentColor: 0xd88c22 },
  { id: 'stall_w3', x: -20.8, y: 0, z: -0.8, w: 5.2, d: 3.4, h: 2.95, rotY: Math.PI / 2, roofStyle: 'stripeB', accentColor: 0x1d5e8a },
  { id: 'stall_w4', x: -20.8, y: 0, z: -8.4, w: 5.4, d: 3.4, h: 3.15, rotY: Math.PI / 2, roofStyle: 'stripeC', accentColor: 0x265c4b },
  { id: 'stall_w5', x: -20.8, y: 0, z: -15.8, w: 5.0, d: 3.4, h: 3.0, rotY: Math.PI / 2, roofStyle: 'zinc', accentColor: 0xb96839 },

  // East lane stalls
  { id: 'stall_e1', x: 20.8, y: 0, z: 13.0, w: 5.2, d: 3.4, h: 2.95, rotY: -Math.PI / 2, roofStyle: 'stripeB', accentColor: 0x1d5e8a },
  { id: 'stall_e2', x: 20.8, y: 0, z: 6.2, w: 5.2, d: 3.4, h: 3.15, rotY: -Math.PI / 2, roofStyle: 'stripeC', accentColor: 0x265c4b },
  { id: 'stall_e3', x: 20.8, y: 0, z: -0.8, w: 5.2, d: 3.4, h: 2.9, rotY: -Math.PI / 2, roofStyle: 'zinc', accentColor: 0xd88c22 },
  { id: 'stall_e4', x: 20.8, y: 0, z: -8.4, w: 5.4, d: 3.4, h: 3.1, rotY: -Math.PI / 2, roofStyle: 'stripeA', accentColor: 0xc8462f },
  { id: 'stall_e5', x: 20.8, y: 0, z: -15.8, w: 5.0, d: 3.4, h: 3.0, rotY: -Math.PI / 2, roofStyle: 'stripeB', accentColor: 0x1d5e8a },

  // Inner courtyard side kiosks narrowing the central entry lane
  { id: 'stall_sw', x: -12.8, y: 0, z: 18.8, w: 4.8, d: 2.8, h: 2.8, rotY: 0, roofStyle: 'zinc', accentColor: 0xc8462f },
  { id: 'stall_se', x: 12.8, y: 0, z: 18.8, w: 4.8, d: 2.8, h: 2.8, rotY: 0, roofStyle: 'stripeA', accentColor: 0xd88c22 },

  // Upper north balcony market awnings
  { id: 'stall_n1', x: -6.2, y: 4.8, z: -22.2, w: 5.6, d: 2.6, h: 2.75, rotY: 0, roofStyle: 'stripeC', accentColor: 0xd88c22 },
  { id: 'stall_n2', x: 6.2, y: 4.8, z: -22.2, w: 5.6, d: 2.6, h: 2.75, rotY: 0, roofStyle: 'stripeB', accentColor: 0x1d5e8a },
];

// Large tilted colorful market umbrellas shading the narrow alleys & central lanes
export const MARKET_UMBRELLAS: MarketUmbrellaDef[] = [
  { id: 'umb_1', x: -5.4, y: 0, z: 8.2, radius: 2.15, height: 3.3, tiltX: 0.08, tiltZ: -0.06, colorA: 0xc8462f, colorB: 0xf4e3c1 },
  { id: 'umb_2', x: 5.4, y: 0, z: 8.2, radius: 2.15, height: 3.35, tiltX: -0.05, tiltZ: 0.09, colorA: 0x1d5e8a, colorB: 0xf4e3c1 },
  { id: 'umb_3', x: -6.8, y: 0, z: -2.2, radius: 2.3, height: 3.6, tiltX: 0.07, tiltZ: 0.05, colorA: 0xd88c22, colorB: 0x265c4b },
  { id: 'umb_4', x: 6.8, y: 0, z: -2.2, radius: 2.3, height: 3.55, tiltX: -0.06, tiltZ: -0.07, colorA: 0xc8462f, colorB: 0xe6b43c },
  { id: 'umb_5', x: -12.6, y: 1.4, z: 7.0, radius: 1.9, height: 3.05, tiltX: 0.09, tiltZ: -0.05, colorA: 0x265c4b, colorB: 0xf2e6cf },
  { id: 'umb_6', x: 12.6, y: 1.4, z: 7.0, radius: 1.9, height: 3.05, tiltX: -0.08, tiltZ: 0.06, colorA: 0xc8462f, colorB: 0xf4e3c1 },
  { id: 'umb_7', x: -10.5, y: 0, z: -12.4, radius: 2.05, height: 3.4, tiltX: 0.05, tiltZ: 0.08, colorA: 0x1d5e8a, colorB: 0xe8a42c },
  { id: 'umb_8', x: 10.5, y: 0, z: -12.4, radius: 2.05, height: 3.4, tiltX: -0.06, tiltZ: -0.06, colorA: 0xd88c22, colorB: 0xf4e3c1 },
  { id: 'umb_9', x: -3.2, y: 2.4, z: -1.6, radius: 1.85, height: 3.2, tiltX: 0.04, tiltZ: 0.07, colorA: 0x2b6b88, colorB: 0xf4e3c1 },
  { id: 'umb_10', x: 4.1, y: 2.4, z: 1.4, radius: 1.8, height: 3.15, tiltX: -0.05, tiltZ: -0.05, colorA: 0xc8462f, colorB: 0xf4e3c1 },
  { id: 'umb_11', x: -6.2, y: 0, z: 16.0, radius: 2.0, height: 3.25, tiltX: 0.07, tiltZ: -0.04, colorA: 0xe09624, colorB: 0x265c4b },
  { id: 'umb_12', x: 6.2, y: 0, z: 16.0, radius: 2.0, height: 3.25, tiltX: -0.06, tiltZ: 0.05, colorA: 0x1d5e8a, colorB: 0xf4e3c1 },
];

// Same physics boost vents kept unchanged for awesome aerial flips across the market stalls!
export const JUMP_PADS: JumpPadDef[] = [
  { id: 'pad_west', x: -13.0, y: 1.4, z: 0.6, radius: 1.35, impulseY: 16.5, impulseX: 5.2, impulseZ: -3.2 },
  { id: 'pad_east', x: 13.0, y: 1.4, z: 0.6, radius: 1.35, impulseY: 16.5, impulseX: -5.2, impulseZ: -3.2 },
];

export const PLAYER_SPAWN = { x: 0, y: 1.8, z: 18.6 };

export const ENEMY_SPAWNS: EnemySpawnDef[] = [
  {
    id: 1,
    x: 0,
    y: 3.8,
    z: -3.2,
    patrol: [
      [-3.1, -3.2],
      [3.1, -3.2],
    ],
  },
  {
    id: 2,
    x: -14.8,
    y: 4.6,
    z: -7.2,
    patrol: [
      [-16.4, -8.2],
      [-13.8, -4.4],
    ],
  },
  {
    id: 3,
    x: 14.8,
    y: 4.6,
    z: -7.2,
    patrol: [
      [16.4, -8.2],
      [13.8, -4.4],
    ],
  },
  {
    id: 4,
    x: -6.5,
    y: 6.2,
    z: -19.6,
    patrol: [
      [-8.5, -19.6],
      [-2.0, -19.6],
    ],
  },
  {
    id: 5,
    x: 6.5,
    y: 6.2,
    z: -19.6,
    patrol: [
      [8.5, -19.6],
      [2.0, -19.6],
    ],
  },
  {
    id: 6,
    x: -13.8,
    y: 2.8,
    z: 5.5,
    patrol: [
      [-13.8, 6.2],
      [-13.8, 1.8],
    ],
  },
  {
    id: 7,
    x: 13.8,
    y: 2.8,
    z: 5.5,
    patrol: [
      [13.8, 6.2],
      [13.8, 1.8],
    ],
  },
];
