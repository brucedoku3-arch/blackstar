export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'loading';

export type HeroAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouch'
  | 'crouchWalk'
  | 'stop'
  | 'jump'
  | 'fall'
  | 'land'
  | 'roll'
  | 'vault'
  | 'shoot'
  | 'swim'
  | 'dive'
  | 'melee1'
  | 'melee2'
  | 'melee3'
  | 'heavy'
  | 'block'
  | 'dodge'
  | 'knockdown'
  | 'death';

export type WeaponId =
  | 'bat'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'carbine'
  | 'sniper'
  | 'rpg'
  | 'grenade';

export type WeaponCategory =
  | 'Melee'
  | 'Handguns'
  | 'SMGs'
  | 'Shotguns'
  | 'Assault Rifles'
  | 'Rifles'
  | 'Heavy'
  | 'Thrown';

export type BallisticKind = 'melee' | 'hitscan' | 'rocket' | 'grenade';

export type WeaponSkillTier = 'Poor' | 'Gangster' | 'Hitman';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  category: WeaponCategory;
  ballisticKind: BallisticKind;
  magSize: number;
  maxReserve: number;
  fireRate: number; // seconds between shots
  damage: number;
  pellets: number;
  spread: number; // radians
  recoilPitch: number;
  reloadTime: number;
  range: number;
  muzzleVelocity: number;
  driveByAllowed: boolean;
  explosionRadius?: number;
  tracerColor: number;
  skillTier: WeaponSkillTier;
}

export const WEAPON_DEFS: WeaponDef[] = [
  {
    id: 'bat',
    name: 'Baseball Bat',
    shortName: 'Bat',
    category: 'Melee',
    ballisticKind: 'melee',
    magSize: 1,
    maxReserve: 0,
    fireRate: 0.42,
    damage: 2.2,
    pellets: 1,
    spread: 0,
    recoilPitch: 0,
    reloadTime: 0,
    range: 3.1,
    muzzleVelocity: 0,
    driveByAllowed: false,
    tracerColor: 0xf59e0b,
    skillTier: 'Gangster',
  },
  {
    id: 'pistol',
    name: '9mm Pistol',
    shortName: '9mm',
    category: 'Handguns',
    ballisticKind: 'hitscan',
    magSize: 15,
    maxReserve: 120,
    fireRate: 0.2,
    damage: 1.25,
    pellets: 1,
    spread: 0.008,
    recoilPitch: 0.015,
    reloadTime: 0.85,
    range: 80,
    muzzleVelocity: 360,
    driveByAllowed: true,
    tracerColor: 0xffd27d,
    skillTier: 'Hitman',
  },
  {
    id: 'smg',
    name: 'Micro-Uzi SMG',
    shortName: 'Uzi',
    category: 'SMGs',
    ballisticKind: 'hitscan',
    magSize: 32,
    maxReserve: 256,
    fireRate: 0.08,
    damage: 0.68,
    pellets: 1,
    spread: 0.024,
    recoilPitch: 0.009,
    reloadTime: 1.05,
    range: 58,
    muzzleVelocity: 320,
    driveByAllowed: true,
    tracerColor: 0xfbbf24,
    skillTier: 'Gangster',
  },
  {
    id: 'shotgun',
    name: 'Pump Shotgun',
    shortName: 'Shotgun',
    category: 'Shotguns',
    ballisticKind: 'hitscan',
    magSize: 6,
    maxReserve: 48,
    fireRate: 0.58,
    damage: 0.78,
    pellets: 6,
    spread: 0.068,
    recoilPitch: 0.042,
    reloadTime: 1.45,
    range: 34,
    muzzleVelocity: 260,
    driveByAllowed: false,
    tracerColor: 0xf97316,
    skillTier: 'Gangster',
  },
  {
    id: 'carbine',
    name: 'AK-47 Carbine',
    shortName: 'AK-47',
    category: 'Assault Rifles',
    ballisticKind: 'hitscan',
    magSize: 28,
    maxReserve: 210,
    fireRate: 0.125,
    damage: 1.05,
    pellets: 1,
    spread: 0.012,
    recoilPitch: 0.012,
    reloadTime: 1.15,
    range: 95,
    muzzleVelocity: 480,
    driveByAllowed: false,
    tracerColor: 0xffd27d,
    skillTier: 'Hitman',
  },
  {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortName: 'Sniper',
    category: 'Rifles',
    ballisticKind: 'hitscan',
    magSize: 5,
    maxReserve: 30,
    fireRate: 0.92,
    damage: 4.5,
    pellets: 1,
    spread: 0.001,
    recoilPitch: 0.055,
    reloadTime: 1.65,
    range: 220,
    muzzleVelocity: 820,
    driveByAllowed: false,
    tracerColor: 0x38bdf8,
    skillTier: 'Hitman',
  },
  {
    id: 'rpg',
    name: 'RPG-7 Launcher',
    shortName: 'RPG-7',
    category: 'Heavy',
    ballisticKind: 'rocket',
    magSize: 1,
    maxReserve: 8,
    fireRate: 1.15,
    damage: 9.0,
    pellets: 1,
    spread: 0.004,
    recoilPitch: 0.065,
    reloadTime: 1.85,
    range: 140,
    muzzleVelocity: 42,
    driveByAllowed: false,
    explosionRadius: 11.5,
    tracerColor: 0xf97316,
    skillTier: 'Poor',
  },
  {
    id: 'grenade',
    name: 'Frag Grenade',
    shortName: 'Frag',
    category: 'Thrown',
    ballisticKind: 'grenade',
    magSize: 1,
    maxReserve: 6,
    fireRate: 0.65,
    damage: 7.5,
    pellets: 1,
    spread: 0,
    recoilPitch: 0.01,
    reloadTime: 0.45,
    range: 45,
    muzzleVelocity: 20,
    driveByAllowed: true,
    explosionRadius: 9.5,
    tracerColor: 0x22c55e,
    skillTier: 'Gangster',
  },
];

export type GlbSlotKey = 'bruce' | 'hero' | 'agovi' | 'kweku' | 'enemy' | 'boss' | 'weapon' | 'cover' | 'pillar' | 'crate';

export type SkinTonePreset = 'deep_ebony' | 'rich_dark' | 'warm_brown' | 'original';

export interface GlbSlotStatus {
  key: GlbSlotKey;
  label: string;
  loaded: boolean;
  fileName: string | null;
  fileNames?: string[];
  clips: string[];
  recommendedFile: string;
  packHint: string;
  error: string | null;
}

export interface MovementConfig {
  gravity: number;
  walkSpeed: number;
  runSpeed: number;
  sprintSpeed: number;
  groundAccel: number;
  airAccel: number;
  heightAccel: number; // Apex hang factor
  jumpVelocity: number;
  doubleJumpVelocity: number;
  coyoteTime: number;
  jumpBufferTime: number;
  rollSpeed: number;
}

export const DEFAULT_MOVEMENT_CONFIG: MovementConfig = {
  gravity: 25,
  walkSpeed: 3.4, // Hold Left Alt
  runSpeed: 7.4, // Base WASD jog
  sprintSpeed: 11.4, // Hold Space
  groundAccel: 42, // GTA SA step-in inertia
  airAccel: 18, // Preserves takeoff momentum into jump arc
  heightAccel: 0.3,
  jumpVelocity: 11.6, // Left Shift jump — clears crates cleanly!
  doubleJumpVelocity: 10.2,
  coyoteTime: 0.16,
  jumpBufferTime: 0.16,
  rollSpeed: 11.2, // Aim + Left Shift combat roll
};

export type HeroId = 'bruce' | 'slimboy' | 'agovi' | 'kweku';

export interface HeroDef {
  id: HeroId;
  name: string;
  role: string;
  specialName: string;
  preferredWeaponIndex: number;
  maxHealth: number;
  speedMult: number;
  specialDuration: number;
  specialCooldown: number;
  accentHex: string;
  jacketHex: number;
  vestHex: number;
  pantsHex: number;
  shoulderScale: number;
  sunglasses: boolean;
}

export const HERO_DEFS: HeroDef[] = [
  {
    id: 'bruce',
    name: 'Bruce',
    role: 'Main Character',
    specialName: 'Black Star Focus',
    preferredWeaponIndex: 4,
    maxHealth: 110,
    speedMult: 1.02,
    specialDuration: 6.5,
    specialCooldown: 19,
    accentHex: '#f6bd45',
    jacketHex: 0x222b32,
    vestHex: 0x182027,
    pantsHex: 0x30363d,
    shoulderScale: 1.0,
    sunglasses: false,
  },
  {
    id: 'slimboy',
    name: 'Slimboy',
    role: 'Second-in-command',
    specialName: 'Ghost Reflex',
    preferredWeaponIndex: 4,
    maxHealth: 100,
    speedMult: 1.06,
    specialDuration: 6,
    specialCooldown: 18,
    accentHex: '#f59e0b',
    jacketHex: 0x181c21,
    vestHex: 0x252a32,
    pantsHex: 0x2b3138,
    shoulderScale: 1.0,
    sunglasses: true,
  },
  {
    id: 'agovi',
    name: 'Agovi',
    role: 'Tactical',
    specialName: 'System Override',
    preferredWeaponIndex: 1,
    maxHealth: 100,
    speedMult: 1.0,
    specialDuration: 5.5,
    specialCooldown: 18,
    accentHex: '#38bdf8',
    jacketHex: 0x253036,
    vestHex: 0x181e24,
    pantsHex: 0x3b4238,
    shoulderScale: 0.98,
    sunglasses: false,
  },
  {
    id: 'kweku',
    name: 'Kweku Storm',
    role: 'Powerhouse',
    specialName: 'Titan Mode',
    preferredWeaponIndex: 3,
    maxHealth: 135,
    speedMult: 0.94,
    specialDuration: 6,
    specialCooldown: 20,
    accentHex: '#ef4444',
    jacketHex: 0x4b2121,
    vestHex: 0x1f2226,
    pantsHex: 0x2d3238,
    shoulderScale: 1.12,
    sunglasses: false,
  },
];

export type MissionStage =
  | 'intro_hangout'
  | 'naa_dede_warning'
  | 'blackout_drop'
  | 'blackout_ambush'
  | 'recover_drive'
  | 'boss_raxen'
  | 'campaign_travel'
  | 'campaign_checkpoint'
  | 'campaign_recover'
  | 'campaign_combat'
  | 'mission_complete'
  | 'endless';

export interface DialogueLine {
  speaker: string;
  text: string;
  color: string;
}

export type VehicleKind = 'taxi' | 'trotro' | 'suv' | 'coupe' | 'bike' | 'bmx' | 'police' | 'delivery' | 'heli' | 'plane';

export type TimeOfDayMode = 'afternoon' | 'sunset' | 'night' | 'dumsor';

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'boss' | 'vehicle' | 'heli' | 'police' | 'drive' | 'landmark' | 'ally' | 'story' | 'property' | 'race' | 'garage' | 'war';
}

export interface HudSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  stamina: number; // 0..100 sprint stamina
  heroId: HeroId;
  heroName: string;
  heroSpecialName: string;
  heroAccent: string;
  specialReady: boolean;
  specialActive: boolean;
  specialCooldownRatio: number; // 0..1 remaining cooldown
  missionStage: MissionStage;
  missionObjective: string;
  campaignMissionNumber: number;
  campaignTotalMissions: number;
  campaignMissionTitle: string;
  campaignActTitle: string;
  campaignLocation: string;
  campaignTimerSeconds: number | null;
  taxiJobActive: boolean;
  courierJobActive: boolean;
  streetRaceActive: boolean;
  streetRacePrompt: string | null;
  garagePrompt: string | null;
  territoryWarPrompt: string | null;
  campaignTargetX: number | null;
  campaignTargetZ: number | null;
  mapOpen: boolean;
  reclaimedTerritories: string[];
  territoryTotal: number;
  blackoutActive: boolean;
  weaponsDrawn: boolean;
  storyPrompt: string | null;
  storySkipVisible: boolean;
  driveNearby: boolean;
  bossName: string | null;
  bossHpRatio: number;
  dialogue: DialogueLine | null;
  weaponId: WeaponId;
  weaponName: string;
  weaponIndex: number;
  isSprinting: boolean;
  isWalking: boolean;
  isCrouching: boolean;
  isAiming: boolean;
  isRolling: boolean;
  isVaulting: boolean;
  cameraMode: 'close' | 'standard' | 'far';
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  weaponCategory: WeaponCategory;
  weaponSkillTier: WeaponSkillTier;
  weaponSkillProgress: number;
  weaponWheelOpen: boolean;
  weaponSlotAmmo: number[];
  weaponSlotReserve: number[];
  sniperScoped: boolean;
  lockTargetScreen: { x: number; y: number } | null;
  vehiclePoppedTires: number;
  reloading: boolean;
  reloadProgress: number;
  score: number;
  cash: number;
  respect: number;
  streetRank: string;
  rankProgress: number;
  rankNextRespect: number | null;
  rankHealthBonus: number;
  bestScore: number;
  wave: number;
  enemiesAlive: number;
  enemiesTotal: number;
  kills: number;
  rollKills: number;
  combo: number;
  grounded: boolean;
  jumpsRemaining: number;
  speed: number;
  pointerLocked: boolean;
  muted: boolean;
  hitMarker: number; // 0..1 decaying opacity
  hitMarkerKill: boolean;
  damageFlash: number; // 0..1
  waveBanner: string | null;
  statusNote: string | null;
  activeAnim: HeroAnimState;
  coyoteActive: boolean;
  bufferActive: boolean;
  crosshairSpread: number; // pixels
  enemyIndicators: Array<{ id: number; x: number; y: number; hpRatio: number; visible: boolean; alerting: boolean; isBoss?: boolean }>;
  // Open-world Accra, vehicle & wanted state
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inVehicle: boolean;
  vehicleName: string | null;
  vehicleKind: VehicleKind | null;
  vehicleSpeedKmh: number;
  vehicleHp: number;
  vehicleMaxHp: number;
  vehicleNitro: number;
  vehicleAltitude: number;
  vehicleGearDown: boolean;
  vehiclePrompt: string | null;
  radioStation: string;
  wantedLevel: number; // 0..6
  wantedCooling: boolean;
  wantedLabel: string | null;
  npcTalkPrompt: string | null;
  safehousePrompt: string | null;
  propertyPrompt: string | null;
  ownedBusinessCount: number;
  dailyBusinessIncome: number;
  activeNpcDialogue: { speaker: string; color: string; text: string; awaitingChoice: boolean } | null;
  timeOfDay: TimeOfDayMode;
  clockTime: string;
  surfaceLabel: string;
  surfaceGrip: number;
  fightingStyle: 'street' | 'boxing' | 'kungfu';
  fightingStyleName: string;
  isBlocking: boolean;
  isSwimming: boolean;
  isDiving: boolean;
  oxygen: number;
  activeMoveName: string | null;
  districtName: string;
  radarBlips: RadarBlip[];
  webglError: string | null;
  rapierReady: boolean;
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  kind: 'ground' | 'deck' | 'ramp' | 'catwalk' | 'step';
  color?: number;
  trimColor?: number;
}

export interface PropDef {
  id: string;
  kind: 'cover' | 'pillar' | 'crate';
  x: number;
  y: number; // bottom surface Y
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
}

export interface JumpPadDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  impulseY: number;
  impulseX: number;
  impulseZ: number;
}

export interface EnemySpawnDef {
  id: number;
  x: number;
  y: number;
  z: number;
  patrol: Array<[number, number]>;
}
