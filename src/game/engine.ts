import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { GameAudio } from './audio';
import { GlbAssetRegistry, applyCharacterAppearance } from './glbRegistry';
import {
  ARENA_HALF_SIZE,
  ENEMY_SPAWNS,
  JUMP_PADS,
  LEVEL_PLATFORMS,
  LEVEL_PROPS,
  MARKET_STALLS,
  MARKET_UMBRELLAS,
  PLAYER_SPAWN,
} from './levelData';
import { buildAccraCity, CITY_HALF_EXTENT, type AccraCityResult } from './accraCity';
import { choosePoliceSpawnPosition, getPoliceFootPursuit, getPoliceIncidentPosition, getPursuitAvoidanceWaypoint, isPursuitPathBlocked, shouldResolveVehicleCollisionPair } from './worldSimulation';
import { getSavedPlayerRestorePosition, sanitizeSavedPlayerPosition, sanitizeSavedVehicleProfile } from './saveProfile';
import { findNearbyGarage, getGarageRepairCost, getGarageTuningStats, getGarageUpgradeCost, GHANA_GARAGES, sanitizeGarageTuning, TUNABLE_VEHICLE_KINDS } from './garages';
import { findNearbyTerritoryWarSite, getTerritoryWarReward, getTerritoryWarWave, GHANA_TERRITORY_WAR_SITES, type TerritoryWarSite } from './territoryWars';
import { findNearestBusiness, getBusinessPayout, getBusinessUpgradeCost, getDailyBusinessIncome, sanitizeBusinessWorldHours, GHANA_BUSINESSES, MAX_BUSINESS_LEVEL, sanitizeBusinessLevels, sanitizeOwnedBusinesses } from './properties';
import {
  ATLANTIC_WATER,
  SURFACE_DEFS,
  createBuoyancyDemoBodies,
  detachDestructibleProp,
  formatClockTime,
  querySurfaceAt,
  resetDestructibleProps,
  sampleWaterHeight,
  spawnDestructibleStreetProps,
  updateBuoyancyBodies,
  updateDestructibleProps,
  type BuoyancyBody,
  type DestructibleProp,
  type SurfaceDef,
} from './phase1Physics';
import {
  Phase4VfxPool,
  createWorldWeaponPickups,
  type WeaponPickup,
} from './phase4Weapons';
import {
  DIALOGUE_TREES,
  getNpcCrimeCallout,
  getNpcCrimeWantedHeat,
  getVehiclePedestrianImpactDamage,
  getPoliceContactDamage,
  canResolveNpcDialogue,
  NPCVoiceBank,
  PoliceScannerStitcher,
  WANTED_TIERS,
  type DialogueChoiceTree,
  type NpcRole,
  type PedestrianAgent,
} from './phase5NpcSystem';
import {
  FIGHTING_STYLES,
  createCombatState,
  cycleFightingStyle,
  type CombatRuntimeState,
} from './phase2Combat';
import {
  buildJumpPadMesh,
  buildMarketStallMesh,
  buildMarketUmbrellaMesh,
  buildPlatformMesh,
  buildPropMesh,
  createEnemyVisualRig,
  createHeroRig,
  createSkeletonDriver,
  createSkyDome,
  type EnemyVisualRig,
  type HeroRig,
  type SkeletonDriver,
} from './models';
import { RagdollManager } from './ragdoll';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  DEFAULT_MOVEMENT_CONFIG,
  HERO_DEFS,
  WEAPON_DEFS,
  type DialogueLine,
  type EnemySpawnDef,
  type GamePhase,
  type GlbSlotKey,
  type HeroAnimState,
  type HeroDef,
  type HeroId,
  type HudSnapshot,
  type MissionStage,
  type MovementConfig,
  type RadarBlip,
  type TimeOfDayMode,
  type VehicleKind,
  type WeaponDef,
} from './types';
import { claimVehicleForPlayer, createVehicleEntity, disposeVehicleMaterials, RADIO_STATIONS, type VehicleEntity } from './vehicles';
import { WorldAssets, type WorldAssetKey } from './worldAssets';
import { cancelActivitiesForCampaignAdvance, shouldPauseGameOnFocusLoss, shouldPersistCampaignProfile, tickCampaignRouteTimer } from './campaignRuntime';
import { getHoursUntilMorning } from './safehouseRuntime';
import { isPedestrianAimedAt } from './pedestrianBehavior';
import { getAmbientTimeBand, getPedestrianThreatResponse, getTrafficFollowingSpeed, initializeNativeCore, stepNativePlayerMotion, stepNativeVehicleMotion, stepNativeTrafficAgent, stepNativeSimulationLod, stepNativePedestrianNavigation } from './nativeCore';
import { CAMPAIGN_MISSIONS, CAMPAIGN_SAVE_KEY, CAMPAIGN_TERRITORIES } from './storyCampaign';
import { getStreetRank, getWeaponSkillModifiers, getWeaponSkillProgress, getWeaponSkillTier } from './progression';
import { chooseCourierDeliveryDestination, chooseTaxiFareDestination, getCourierDeliveryReward, getCourierDeliveryTimeLimit, getTaxiFareReward, getTaxiFareTimeLimit, isActivityTimerExpired, TAXI_FARE_DESTINATIONS } from './sideActivities';
import { findNearbyStreetRace, formatStreetRaceTime, getStreetRaceCheckpointProgress, getStreetRacePayout, GHANA_STREET_RACES, sanitizeStreetRaceRecords, updateStreetRaceRecord, type StreetRaceRoute } from './streetRaces';

// Collision groups
const WORLD_GROUPS = (0x0001 << 16) | 0xffff;
const WORLD_ONLY_FILTER = (0x0001 << 16) | 0x0001;
const PLAYER_GROUPS = (0x0002 << 16) | 0x0001;
const ENEMY_GROUPS = (0x0008 << 16) | 0x0001;

const FIXED_DT = 1 / 60;
const PLAYER_HALF_H = 0.56;
const PLAYER_RADIUS = 0.36;
const ENEMY_HALF_H = 0.56;
const ENEMY_RADIUS = 0.36;
const PLAYER_FOOT_OFFSET = PLAYER_HALF_H + PLAYER_RADIUS;

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _axisY = new THREE.Vector3(0, 1, 0);
const _sunTargetColor = new THREE.Color();
const _bgTargetColor = new THREE.Color();

interface EnemyEntity {
  id: number;
  spawn: EnemySpawnDef;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  rig: EnemyVisualRig;
  hp: number;
  maxHp: number;
  patrolIdx: number;
  fireCooldown: number;
  windupTimer: number;
  windupDuration: number;
  recoil: number;
  hitFlashTimer: number;
  alerted: boolean;
  alive: boolean;
  bodyRemoved: boolean;
  isBoss?: boolean;
  bossName?: string;
  aimDir: THREE.Vector3;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface EnemyProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  scale0: number;
}

interface DestructibleCrate {
  id: string;
  prop: (typeof LEVEL_PROPS)[number];
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D | null;
  hp: number;
  broken: boolean;
  bodyRemoved: boolean;
  pos: THREE.Vector3;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function detectLowEndGraphics(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 8;
  const memory = nav.deviceMemory;
  // Older integrated GPUs and low-memory PCs benefit from a lighter render path.
  // Unknown memory is not treated as low-end unless the device exposes two cores or fewer.
  return detectSoftwareGl() || (memory !== undefined
    ? memory <= 4 || (memory <= 8 && cores <= 4)
    : cores <= 2);
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;

  public audio = new GameAudio();
  public glbRegistry = new GlbAssetRegistry();
  private config: MovementConfig = { ...DEFAULT_MOVEMENT_CONFIG };

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextures;
  private isSoftwareGl = false;

  private rapier!: typeof RAPIER;
  private world!: RAPIER.World;
  private rapierReady = false;
  private ragdolls!: RagdollManager;

  // Player state (GTA SA-inspired on-foot physics + action state machine)
  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private heroRig!: HeroRig;
  private playerVel = { x: 0, y: 0, z: 0 };
  private lastAppliedVelY = 0;
  private actualSpeed = 0;
  private heroYaw = Math.PI;
  private heroTurnRate = 0;
  private stridePhase = 0;
  private lastStepIndex = 0;
  private grounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpsRemaining = 2;
  private jumpPadCooldown = 0;
  private stamina = 100;
  private isSprinting = false;
  private isWalking = false;
  private isCrouching = false;
  private isAiming = false;
  private stopTimer = 0;
  private landTimer = 0;
  private landIntensity = 0;
  private aimingTimer = 0;
  private squashY = 1.0;
  private shootKick = 0;
  private activeAnim: HeroAnimState = 'idle';

  // Camera & aim
  private camYaw = 0;
  private camPitch = 0.08;
  private cameraMode: 'close' | 'standard' | 'far' = 'standard';
  private cameraZoomOffset = 0;
  private lookBehindHeld = false;
  private currentCamPos = new THREE.Vector3(0, 4.5, 24);
  private currentCamLook = new THREE.Vector3(0, 2.2, 16);
  private shakeIntensity = 0;
  private pointerLocked = false;
  private pointerDown = false;
  private fireKeyHeld = false;
  private aimKeyHeld = false;
  private fireCooldown = 0;
  private muzzleLight!: THREE.PointLight;
  private muzzleLightTimer = 0;
  private muzzleFlashMesh!: THREE.Mesh;

  // Combat Roll & Vault state
  private isRolling = false;
  private rollProgress = 0;
  private rollCooldown = 0;
  private isVaulting = false;
  private vaultProgress = 0;
  private actionDirX = 0;
  private actionDirZ = -1;
  private hitstopTimer = 0;
  private trailTimer = 0;

  // Combat & game state
  private phase: GamePhase = 'loading';
  private mapOpen = false;
  private heroIndex = 0;
  private specialActiveTimer = 0;
  private specialCooldownTimer = 0;
  private overrideJamTimer = 0;
  private missionStage: MissionStage = 'intro_hangout';
  private campaignMissionIndex = 0;
  private campaignCheckpointIndex = 0;
  private campaignTimerRemaining: number | null = null;
  private campaignTimerStarted = false;
  private taxiJobActive = false;
  private taxiJobTarget = new THREE.Vector3();
  private taxiJobTimer = 0;
  private taxiJobReward = 0;
  private taxiJobLabel = '';
  private courierJobActive = false;
  private courierJobTarget = new THREE.Vector3();
  private courierJobTimer = 0;
  private courierJobReward = 0;
  private courierJobLabel = '';
  private streetRaceActive = false;
  private streetRaceRoute: StreetRaceRoute | null = null;
  private streetRaceCheckpointIndex = 0;
  private streetRaceTimer = 0;
  private streetRaceRecords: Record<string, number> = {};
  private garageTuning: Partial<Record<VehicleKind, number>> = {};
  private territoryWarActive = false;
  private territoryWarSite: TerritoryWarSite | null = null;
  private territoryWarWave = 0;
  private territoryWarTimer = 0;
  private territoryWarMarkers = new Map<string, { ring: THREE.MeshBasicMaterial; beacon: THREE.MeshBasicMaterial }>();
  private campaignFinished = false;
  private reclaimedTerritories = new Set<string>();
  private blackoutBlend = 0; // 0 = warm Accra dusk, 1 = Dumsor night blackout
  private weaponsDrawn = false;
  private storyTime = 0;
  private blackoutDropTimer = 0;
  private naaDedeTalkStarted = false;
  private naaDedeFleeing = false;
  private naaDedeFleeDone = false;
  private naaDedePos = new THREE.Vector3(-0.2, 0, 9.0);
  private storyPrompt: string | null = null;
  private dialogueQueue: Array<DialogueLine & { duration: number; onComplete?: () => void }> = [];
  private activeDialogue: DialogueLine | null = null;
  private activeDialogueOnComplete: (() => void) | undefined = undefined;
  private dialogueTimer = 0;
  private flashDriveGroup: THREE.Group | null = null;
  private flashDriveActive = false;
  private flashDrivePos = new THREE.Vector3(0, 0.55, -2.5);
  private driveNearby = false;
  private storyBeaconGroup: THREE.Group | null = null;
  private campaignMarkerGroup: THREE.Group | null = null;
  private readonly safehousePos = new THREE.Vector3(-18, 0, -18);
  private readonly safehouseInteriorPos = new THREE.Vector3(820, 0, -820);
  private readonly safehouseExitPos = new THREE.Vector3(820, 0, -814.1);
  private readonly safehouseSupplyPos = new THREE.Vector3(825.6, 0, -824.6);
  private readonly safehouseRestPos = new THREE.Vector3(822.2, 0, -818.4);
  private safehouseGroup: THREE.Group | null = null;
  private safehouseInteriorGroup: THREE.Group | null = null;
  private insideSafehouse = false;
  private safehouseReturnPosition = new THREE.Vector3(-18, PLAYER_FOOT_OFFSET, -18);
  private safehouseReturnYaw = Math.PI;
  private ownedBusinesses = new Set<string>();
  private businessLevels = new Map<string, number>();
  private businessWorldHours = 0;
  private businessPaidThroughDay = 0;
  private businessMarkers = new Map<string, { primary: THREE.MeshBasicMaterial; accent: THREE.MeshBasicMaterial }>();
  private storyAllies: Array<{
    id: 'slimboy' | 'agovi' | 'kweku';
    root: THREE.Group;
    driver: SkeletonDriver | null;
    homeX: number;
    homeY: number;
    homeZ: number;
    homeYaw: number;
  }> = [];
  private naaDedeActor: {
    root: THREE.Group;
    driver: SkeletonDriver | null;
  } | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private marketLanterns: THREE.PointLight[] = [];
  private health = 100;
  private maxHealth = 100;
  private weaponIndex = 4; // Start with AK-47 Carbine
  private weaponAmmo: number[] = WEAPON_DEFS.map((w) => w.magSize);
  private weaponReserve: number[] = WEAPON_DEFS.map((w) => w.maxReserve);
  private weaponSkillXp: number[] = WEAPON_DEFS.map(() => 0);
  private phase4Vfx!: Phase4VfxPool;
  private weaponPickups: WeaponPickup[] = [];
  private weaponWheelOpen = false;
  private lockedEnemyId: number | null = null;
  private sniperScoped = false;
  private oceanAnimTimer = 0;
  private reloading = false;
  private reloadTimer = 0;
  private score = 0;
  private cash = 2500;
  private respect = 0;
  private bestScore = 0;
  private wave = 1;
  private kills = 0;
  private rollKills = 0;
  private combo = 0;
  private comboTimer = 0;
  private hitMarker = 0;
  private hitMarkerKill = false;
  private damageFlash = 0;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private statusNote: string | null = null;
  private statusNoteTimer = 0;
  private waveClearDelay = 0;
  private crosshairSpread = 0;

  // World entities
  private propsGroup = new THREE.Group();
  private destructibleCrates: DestructibleCrate[] = [];
  private crateMapByCollider = new Map<number, DestructibleCrate>();
  private jumpPadVisuals: Array<{ def: (typeof JUMP_PADS)[number]; ring: THREE.Mesh; core: THREE.Mesh }> = [];
  private enemies: EnemyEntity[] = [];
  private enemyMapByCollider = new Map<number, EnemyEntity>();
  private tracers: BulletTracer[] = [];
  private projectiles: EnemyProjectile[] = [];
  private particles: Particle[] = [];
  // Sparks share one material per colour; transient particle cleanup must not leak one material per impact.
  private sparkMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private sharedTracerGeo!: THREE.CylinderGeometry;
  private sharedParticleGeo!: THREE.OctahedronGeometry;
  private sharedDustGeo = new THREE.SphereGeometry(0.11, 7, 5);
  private sharedProjGeo!: THREE.SphereGeometry;
  private sharedProjMat!: THREE.MeshBasicMaterial;
  private sunLight!: THREE.DirectionalLight;

  // Input state
  private held = new Set<string>();
  private jumpJustPressed = false;
  private rollJustPressed = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;
  private isDraggingLook = false;

  // Loop state
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private simTime = 0;
  private realTime = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private unsubGlb: (() => void) | null = null;
  private webglError: string | null = null;
  private onWebglContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.disposed) return;
    this.webglError = 'WebGL context lost';
    this.emitHud();
  };
  private onWebglContextRestored = (): void => {
    if (this.disposed) return;
    this.webglError = null;
    this.emitHud();
  };

  // Open-world Accra city, vehicles, traffic & Wanted pursuit state
  private accraCity!: AccraCityResult;
  private cityBoxes: Array<{ x: number; z: number; hw: number; hd: number; h: number }> = [];
  private nativeCityObstacleFootprints: Array<{ centerX: number; centerZ: number; halfWidth: number; halfDepth: number }> = [];
  private nativeNpcObstacleScratch: Array<{ centerX: number; centerZ: number; halfWidth: number; halfDepth: number }> = [];
  private vehicles: VehicleEntity[] = [];
  private trafficLodState = new Map<number, { tier: number; elapsed: number }>();
  private activeVehicle: VehicleEntity | null = null;
  private lastDrivenVehicleId: number | null = null;
  private nearestVehicle: VehicleEntity | null = null;
  private vehicleInteraction: {
    vehicle: VehicleEntity;
    mode: 'enter' | 'exit';
    elapsed: number;
    duration: number;
    side: number;
    start: THREE.Vector3;
    door: THREE.Vector3;
    finish: THREE.Vector3;
    bailVelocity: THREE.Vector3;
    bailSpeed: number;
  } | null = null;
  private heroRideDriver: SkeletonDriver | null = null;
  private nextVehicleId = 100;
  private radioIndex = 0;
  private wantedLevel = 0;
  private wantedHeat = 0;
  private policeContactCooldown = 0;
  private wantedCooling = false;
  private policeSpawnTimer = 0;
  private timeOfDay: TimeOfDayMode = 'sunset';
  private clockHours = 17.5;
  private currentSurface: SurfaceDef = SURFACE_DEFS.concrete;
  private destructibleStreetProps: DestructibleProp[] = [];
  private buoyancyBodies: BuoyancyBody[] = [];
  private combat: CombatRuntimeState = createCombatState();
  private tireSoundTimer = 0;
  private vehicleCamYawOffset = 0;
  private worldAssets = new WorldAssets();
  private voiceBank = new NPCVoiceBank();
  private scannerStitcher = new PoliceScannerStitcher();
  private npcs: PedestrianAgent[] = [];
  private npcLodState = new Map<number, { tier: number; elapsed: number }>();
  // Dynamic locked-rotation bodies give pedestrians real world/player collision instead of visual-only movement.
  private npcBodies = new Map<number, RAPIER.RigidBody>();
  private npcMapByCollider = new Map<number, PedestrianAgent>();
  private nearestNpc: PedestrianAgent | null = null;
  private activeNpcTree: DialogueChoiceTree | null = null;
  private activeNpcId: number | null = null;
  private activeNpcReplyText: string | null = null;
  private activeNpcReplyTimer = 0;
  private npcAwaitingChoice = false;
  private trafficPanicTimer = 0;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.voiceBank.setAudioBridge(
      (text, pitch, isRadio) => this.audio.playVoiceCadence(text, pitch, isRadio),
      (active) => this.audio.setVoiceDucking(active)
    );
    this.scannerStitcher.setAudioBridge(
      (text, pitch, isRadio) => this.audio.playVoiceCadence(text, pitch, isRadio),
      (active) => this.audio.setVoiceDucking(active)
    );
    this.onHudUpdate = onHudUpdate;

    try {
      const savedBest = localStorage.getItem('kestrel_best_score');
      if (savedBest) this.bestScore = parseInt(savedBest, 10) || 0;
    } catch {
      // ignore
    }

    this.init().catch((err) => {
      if (this.disposed) return;
      console.error('Failed to initialize engine:', err);
      this.webglError = err instanceof Error ? err.message : 'Unable to initialize 3D engine';
      this.emitHud();
    });
  }

  private async init(): Promise<void> {
    // Bring up the optional C++ gameplay core before the first simulation tick.
    // The bridge resolves to the existing TypeScript implementations when the
    // Emscripten artifact is absent, so preview/dev builds remain playable.
    await initializeNativeCore();
    this.isSoftwareGl = detectLowEndGraphics();

    // 1. Setup Three.js Renderer (with safe fallback if Chromium throttled/blocked the previous context)
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      try {
        this.isSoftwareGl = true;
        this.renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        this.webglError = 'WebGL context was temporarily blocked after a previous GPU reset. Please refresh/reload this preview tab to restore 3D graphics.';
        this.emitHud();
        return;
      }
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    // Softer contact shadows help ground characters and vehicles in the world.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', 'BLACKSTAR game canvas');
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.onWebglContextLost);
    canvas.addEventListener('webglcontextrestored', this.onWebglContextRestored);

    // 2. Scene, Sky, Fog, Studio IBL Environment — Warm Accra Afternoon Light
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6be8c);
    this.scene.fog = new THREE.FogExp2(0xe6be8c, 0.0082);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.15, 560);

    // Warm golden West African afternoon key sun + cool coastal sky fill
    this.hemiLight = new THREE.HemisphereLight(0x9ec4e8, 0xb87e4f, 0.96);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfa8, 2.45);
    this.sunLight.position.set(38, 28, -18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    // Higher-resolution shadows on hardware that passed the software-GL check.
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 512 : 1024, this.isSoftwareGl ? 512 : 1024);
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7fb4de, 0.7);
    this.rimLight.position.set(-28, 16, 28);
    this.scene.add(this.rimLight);

    // Makola Market warm generator/lantern pools (2 lights keeps fragment shader super fast!)
    const lanternPositions: Array<[number, number, number]> = [
      [-6, 3.8, 6],
      [6, 3.8, -8],
    ];
    this.marketLanterns = lanternPositions.map(([lx, ly, lz]) => {
      const l = new THREE.PointLight(0xffb454, 0, 22, 1.5);
      l.position.set(lx, ly, lz);
      this.scene.add(l);
      return l;
    });

    // Encrypted Project Eclipse flash drive pickup prop (revealed in Stage 2)
    this.flashDriveGroup = new THREE.Group();
    const driveBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.6 })
    );
    const driveCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.12, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2 })
    );
    driveCap.position.z = 0.32;
    const driveBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 5.2, 8),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.32, depthWrite: false })
    );
    driveBeacon.position.y = 2.6;
    this.flashDriveGroup.add(driveBody, driveCap, driveBeacon);
    this.flashDriveGroup.position.copy(this.flashDrivePos);
    this.flashDriveGroup.visible = false;
    this.scene.add(this.flashDriveGroup);

    // Subtle amber objective ring/beacon for Naa Dede story rendezvous
    this.storyBeaconGroup = new THREE.Group();
    const sRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.82 })
    );
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = 0.08;
    const sPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.14, 4.6, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })
    );
    sPillar.position.y = 2.35;
    this.storyBeaconGroup.add(sRing, sPillar);
    this.storyBeaconGroup.visible = false;
    this.scene.add(this.storyBeaconGroup);

    // Shared FX geometries/materials
    this.sharedTracerGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 5);
    this.sharedTracerGeo.rotateX(Math.PI / 2);
    this.sharedParticleGeo = new THREE.OctahedronGeometry(0.09, 0);
    this.sharedProjGeo = new THREE.SphereGeometry(0.22, 8, 8);
    this.sharedProjMat = new THREE.MeshBasicMaterial({ color: 0xff4646 });

    // Preload bundled CC0/MIT 3D world assets (vehicles, chopper, buildings, streetlamps, palms, props, NPCs)
    await this.worldAssets.loadAll();
    if (this.disposed) return;

    // Procedural textures & seamless Accra open-world city surrounding Makola Market
    this.textures = createProceduralTextures(this.renderer);
    this.scene.add(createSkyDome());
    this.accraCity = buildAccraCity(this.worldAssets);
    this.scene.add(this.accraCity.group);
    this.safehouseGroup = this.buildSafehouseMarker();
    this.scene.add(this.safehouseGroup);
    this.buildBusinessMarkers();
    this.buildStreetRaceMarkers();
    this.buildGarageMarkers();
    this.buildTerritoryWarMarkers();
    this.campaignMarkerGroup = this.buildCampaignMarker();
    this.campaignMarkerGroup.visible = false;
    this.scene.add(this.campaignMarkerGroup);

    // 3. Initialize Rapier WASM Physics
    await RAPIER.init();
    if (this.disposed) return;
    this.rapier = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -26, z: 0 });
    this.rapierReady = true;

    this.ragdolls = new RagdollManager(this.rapier, this.world, this.scene, (intensity) => {
      this.audio.playRagdollThud(intensity);
    });

    // Restore any uploaded 3D models saved in browser IndexedDB
    await this.glbRegistry.restoreSavedAssets();
    if (this.disposed) return;

    // Load bundled CC0 Quaternius Ghanaian cast & real 3D AR-1 carbine for any slot without a custom upload
    await this.glbRegistry.loadBundledDefaults();
    if (this.disposed) return;

    // 4. Build Test Level Geometry + Matching Rapier Static Colliders
    this.buildLevelGeometry();
    this.buildSafehouseInterior();
    this.scene.add(this.propsGroup);
    this.rebuildProps();

    // Jump pads
    for (const pad of JUMP_PADS) {
      const built = buildJumpPadMesh(pad);
      this.scene.add(built.group);
      this.jumpPadVisuals.push({ def: pad, ring: built.ring, core: built.core });
    }

    // 5. Build Player Hero Rig + Rapier Capsule Controller
    this.heroRig = createHeroRig(this.textures);
    this.heroRig.setGlbOverride(this.glbRegistry, this.getActiveHero().id);
    this.heroRig.applyHeroLook(this.getActiveHero());
    this.scene.add(this.heroRig.root);

    this.muzzleLight = new THREE.PointLight(0xffb85c, 0, 8, 2);
    this.scene.add(this.muzzleLight);
    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.92 })
    );
    this.muzzleFlashMesh.visible = false;
    this.scene.add(this.muzzleFlashMesh);

    const pBodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(PLAYER_SPAWN.x, PLAYER_SPAWN.y, PLAYER_SPAWN.z)
      .lockRotations()
      .setGravityScale(0) // managed explicitly in fixed step for crisp height-accel & apex hang
      .setLinearDamping(0)
      .setCcdEnabled(true);
    this.playerBody = this.world.createRigidBody(pBodyDesc);
    const pColDesc = RAPIER.ColliderDesc.capsule(PLAYER_HALF_H, PLAYER_RADIUS)
      .setFriction(0)
      .setRestitution(0)
      .setCollisionGroups(PLAYER_GROUPS);
    this.playerCollider = this.world.createCollider(pColDesc, this.playerBody);

    // Keep Title Screen calm & authentic: NO gunfight yet — squad + walking Ghanaian NPCs + traffic!
    this.spawnStoryCast();
    this.spawnAccraVehicles();
    this.spawnAccraNpcs();

    // Phase 1 World Physics: destructible street props & Atlantic harbor buoyancy showcase
    const destr = spawnDestructibleStreetProps(this.scene);
    this.destructibleStreetProps = destr.props;
    this.buoyancyBodies = createBuoyancyDemoBodies(this.scene);

    // Phase 4 Weapons: pooled decals, rockets/grenades, shockwaves & tactical world pickups
    this.phase4Vfx = new Phase4VfxPool(this.scene, 48);
    this.weaponPickups = createWorldWeaponPickups(this.scene);

    // Subscribe to live GLB overrides
    this.unsubGlb = this.glbRegistry.subscribe((slot: GlbSlotKey) => {
      if (slot === 'bruce' || slot === 'hero' || slot === 'agovi' || slot === 'kweku') {
        this.heroRig.setGlbOverride(this.glbRegistry, this.getActiveHero().id);
        this.spawnStoryCast();
      } else if (slot === 'weapon') {
        this.heroRig.setGlbOverride(this.glbRegistry, this.getActiveHero().id);
        this.respawnEnemyVisuals();
      } else if (slot === 'enemy' || slot === 'boss') {
        this.respawnEnemyVisuals();
      } else {
        this.rebuildProps();
      }
    });

    // Attach DOM listeners
    this.attachEvents();

    // Let Three.js compile shaders lazily on first draw rather than in one burst after loading 20+ GLBs.

    this.phase = 'title';
    this.emitHud();

    this.lastTime = performance.now();
    this.tick();
  }

  private buildLevelGeometry(): void {
    const R = this.rapier;
    for (const def of LEVEL_PLATFORMS) {
      const meshGroup = buildPlatformMesh(def, this.textures);
      this.scene.add(meshGroup);

      // Exact matching static Rapier rigid body & collider
      _q1.setFromEuler(new THREE.Euler(def.rotX ?? 0, def.rotY ?? 0, def.rotZ ?? 0));
      const rbDesc = R.RigidBodyDesc.fixed()
        .setTranslation(def.x, def.y, def.z)
        .setRotation({ x: _q1.x, y: _q1.y, z: _q1.z, w: _q1.w });
      const body = this.world.createRigidBody(rbDesc);
      const colDesc = R.ColliderDesc.cuboid(def.w * 0.5, def.h * 0.5, def.d * 0.5)
        .setFriction(0.65)
        .setRestitution(0.05)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(colDesc, body);
    }

    // Create static Rapier colliders for props once (meshes rebuild dynamically on GLB upload)
    this.destructibleCrates = [];
    this.crateMapByCollider.clear();
    for (const prop of LEVEL_PROPS) {
      _q1.setFromAxisAngle(_axisY, prop.rotY ?? 0);
      const rbDesc = R.RigidBodyDesc.fixed()
        .setTranslation(prop.x, prop.y + prop.h * 0.5, prop.z)
        .setRotation({ x: _q1.x, y: _q1.y, z: _q1.z, w: _q1.w });
      const body = this.world.createRigidBody(rbDesc);
      const colDesc = R.ColliderDesc.cuboid(prop.w * 0.5, prop.h * 0.5, prop.d * 0.5)
        .setFriction(0.7)
        .setRestitution(0.08)
        .setCollisionGroups(WORLD_GROUPS);
      const collider = this.world.createCollider(colDesc, body);
      if (prop.kind === 'crate') {
        const entry: DestructibleCrate = {
          id: prop.id,
          prop,
          body,
          collider,
          mesh: null,
          hp: 2,
          broken: false,
          bodyRemoved: false,
          pos: new THREE.Vector3(prop.x, prop.y + prop.h * 0.5, prop.z),
        };
        this.destructibleCrates.push(entry);
        this.crateMapByCollider.set(collider.handle, entry);
      }
    }

    // Build Accra market stalls + matching Rapier static counter colliders
    for (const stall of MARKET_STALLS) {
      this.scene.add(buildMarketStallMesh(stall, this.textures));
      _q1.setFromAxisAngle(_axisY, stall.rotY);
      const rbDesc = R.RigidBodyDesc.fixed()
        .setTranslation(stall.x, stall.y + stall.h * 0.5, stall.z)
        .setRotation({ x: _q1.x, y: _q1.y, z: _q1.z, w: _q1.w });
      const body = this.world.createRigidBody(rbDesc);
      const colDesc = R.ColliderDesc.cuboid(stall.w * 0.46, stall.h * 0.5, stall.d * 0.44)
        .setFriction(0.65)
        .setRestitution(0.05)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(colDesc, body);
    }

    // Build colorful tilted Accra market umbrellas (small base pole collider so player moves smoothly beneath canopies)
    for (const umb of MARKET_UMBRELLAS) {
      this.scene.add(buildMarketUmbrellaMesh(umb));
      const rbDesc = R.RigidBodyDesc.fixed().setTranslation(umb.x, umb.y + 1.0, umb.z);
      const body = this.world.createRigidBody(rbDesc);
      const colDesc = R.ColliderDesc.cylinder(1.0, 0.16)
        .setFriction(0.5)
        .setCollisionGroups(WORLD_GROUPS);
      this.world.createCollider(colDesc, body);
    }

    // Outer Accra city ground slab collider (top at y = -0.02 so Makola sits flush at y = 0 with zero gap!)
    const outerGroundBody = this.world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(0, -1.02, 0)
    );
    this.world.createCollider(
      R.ColliderDesc.cuboid(CITY_HALF_EXTENT, 1.0, CITY_HALF_EXTENT)
        .setFriction(0.75)
        .setRestitution(0.05)
        .setCollisionGroups(WORLD_GROUPS),
      outerGroundBody
    );

    // Cache AABB collision boxes for fast vehicle collisions & build matching Rapier static building colliders
    this.cityBoxes = [];
    for (const def of LEVEL_PLATFORMS) {
      if (def.id.startsWith('wall_')) {
        this.cityBoxes.push({ x: def.x, z: def.z, hw: def.w * 0.5, hd: def.d * 0.5, h: def.h });
      }
    }
    for (const c of this.accraCity.colliders) {
      const bBody = this.world.createRigidBody(
        R.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z)
      );
      this.world.createCollider(
        R.ColliderDesc.cuboid(c.w * 0.5, c.h * 0.5, c.d * 0.5)
          .setFriction(0.6)
          .setRestitution(0.08)
          .setCollisionGroups(WORLD_GROUPS),
        bBody
      );
      this.cityBoxes.push({ x: c.x, z: c.z, hw: c.w * 0.5, hd: c.d * 0.5, h: c.h });
    }
    // Cache expanded native footprints once when static city geometry is built.
    this.nativeCityObstacleFootprints = this.cityBoxes.map((box) => ({
      centerX: box.x, centerZ: box.z, halfWidth: box.hw + 0.42, halfDepth: box.hd + 0.42,
    }));
    this.nativeNpcObstacleScratch.length = 0;
  }

  private rebuildProps(): void {
    while (this.propsGroup.children.length > 0) {
      this.propsGroup.remove(this.propsGroup.children[0]);
    }
    const crateById = new Map<string, DestructibleCrate>();
    for (const c of this.destructibleCrates) {
      crateById.set(c.id, c);
    }
    for (const prop of LEVEL_PROPS) {
      const crate = crateById.get(prop.id);
      if (crate && crate.broken) {
        crate.mesh = null;
        continue;
      }
      const mesh = buildPropMesh(prop, this.textures, this.glbRegistry);
      if (crate) crate.mesh = mesh;
      this.propsGroup.add(mesh);
    }
  }

  private restoreBrokenCrates(): void {
    const R = this.rapier;
    let restoredAny = false;
    for (const crate of this.destructibleCrates) {
      if (!crate.broken) continue;
      crate.broken = false;
      crate.hp = 2;
      if (crate.bodyRemoved) {
        const prop = crate.prop;
        _q1.setFromAxisAngle(_axisY, prop.rotY ?? 0);
        const rbDesc = R.RigidBodyDesc.fixed()
          .setTranslation(prop.x, prop.y + prop.h * 0.5, prop.z)
          .setRotation({ x: _q1.x, y: _q1.y, z: _q1.z, w: _q1.w });
        const body = this.world.createRigidBody(rbDesc);
        const colDesc = R.ColliderDesc.cuboid(prop.w * 0.5, prop.h * 0.5, prop.d * 0.5)
          .setFriction(0.7)
          .setRestitution(0.08)
          .setCollisionGroups(WORLD_GROUPS);
        const collider = this.world.createCollider(colDesc, body);
        crate.body = body;
        crate.collider = collider;
        crate.bodyRemoved = false;
        this.crateMapByCollider.set(collider.handle, crate);
      }
      restoredAny = true;
    }
    if (restoredAny) this.rebuildProps();
  }

  private getActiveWeapon(): WeaponDef {
    return WEAPON_DEFS[this.weaponIndex] ?? WEAPON_DEFS[0];
  }

  private setStatusNote(note: string, duration = 1.6): void {
    this.statusNote = note;
    this.statusNoteTimer = duration;
  }

  private cycleWeapon(delta: number): void {
    const len = WEAPON_DEFS.length;
    const next = (this.weaponIndex + delta + len) % len;
    if (next === this.weaponIndex) return;
    this.selectWeapon(next);
  }

  public selectWeapon(index: number): void {
    if (index < 0 || index >= WEAPON_DEFS.length) return;
    if (index === this.weaponIndex) return;
    this.weaponIndex = index;
    this.reloading = false;
    this.reloadTimer = 0;
    this.sniperScoped = false;
    this.fireCooldown = Math.max(this.fireCooldown, 0.14);
    this.audio.playWeaponSwitch();
    this.setStatusNote(`${WEAPON_DEFS[index].name} (${WEAPON_DEFS[index].category})`, 1.2);
  }

  public setWeaponWheelOpen(open: boolean): void {
    if (this.phase !== 'playing') return;
    if (this.weaponWheelOpen === open) return;
    this.weaponWheelOpen = open;
    this.audio.setSlowMo(open);
    if (open) {
      this.pointerDown = false;
      this.fireKeyHeld = false;
      this.exitPointerLockSafe();
    }
    this.emitHud();
  }

  public cycleLockTarget(): void {
    const alive = this.enemies.filter((e) => e.alive);
    if (alive.length === 0) {
      this.lockedEnemyId = null;
      return;
    }
    const curIdx = alive.findIndex((e) => e.id === this.lockedEnemyId);
    const next = alive[(curIdx + 1) % alive.length];
    this.lockedEnemyId = next.id;
    this.setStatusNote('Target switched', 0.8);
  }

  private getActiveHero(): HeroDef {
    return HERO_DEFS[this.heroIndex] ?? HERO_DEFS[0];
  }

  private queueDialogue(
    lines: Array<DialogueLine & { duration?: number; onComplete?: () => void }>,
    replace = false
  ): void {
    if (replace) {
      this.dialogueQueue = [];
      this.activeDialogue = null;
      this.activeDialogueOnComplete = undefined;
      this.dialogueTimer = 0;
    }
    for (const l of lines) {
      this.dialogueQueue.push({
        speaker: l.speaker,
        text: l.text,
        color: l.color,
        duration: l.duration ?? 3.4,
        onComplete: l.onComplete,
      });
    }
    if (!this.activeDialogue && this.dialogueQueue.length > 0) {
      const next = this.dialogueQueue.shift()!;
      this.activeDialogue = { speaker: next.speaker, text: next.text, color: next.color };
      this.activeDialogueOnComplete = next.onComplete;
      this.dialogueTimer = next.duration;
    }
  }

  private spawnStoryCast(): void {
    for (const a of this.storyAllies) this.scene.remove(a.root);
    this.storyAllies = [];
    if (this.naaDedeActor) {
      this.scene.remove(this.naaDedeActor.root);
      this.naaDedeActor = null;
    }

    const allySpecs: Array<{
      id: 'slimboy' | 'agovi' | 'kweku';
      h: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
    }> = [
      { id: 'slimboy', h: 1.85, x: 0.0, y: 0.44, z: 15.6, yaw: Math.PI },
      { id: 'agovi', h: 1.84, x: -3.45, y: 0.44, z: 17.6, yaw: 0.85 },
      { id: 'kweku', h: 1.94, x: 3.35, y: 0.44, z: 17.4, yaw: -0.9 },
    ];

    for (const spec of allySpecs) {
      const characterSlot = spec.id === 'slimboy' ? 'hero' : spec.id;
      const built = this.glbRegistry.instantiateCharacter(characterSlot, spec.h);
      if (!built) continue;
      built.group.position.set(spec.x, spec.y, spec.z);
      built.group.rotation.y = spec.yaw;
      built.group.visible = this.getActiveHero().id !== spec.id;
      this.scene.add(built.group);
      const driver = built.mixer ? null : createSkeletonDriver(built.group);
      this.storyAllies.push({
        id: spec.id,
        root: built.group,
        driver,
        homeX: spec.x,
        homeY: spec.y,
        homeZ: spec.z,
        homeYaw: spec.yaw,
      });
    }

    const naaRoot = this.worldAssets.cloneNpcRigged('woman_casual', 1.72);
    if (naaRoot) {
      applyCharacterAppearance(naaRoot, 'enemy', this.glbRegistry.getSkinTone(), 1);
      naaRoot.position.copy(this.naaDedePos);
      naaRoot.rotation.y = 0;
      naaRoot.visible = this.missionStage === 'intro_hangout' || this.missionStage === 'naa_dede_warning' || this.naaDedeFleeing;
      this.scene.add(naaRoot);
      const driver = createSkeletonDriver(naaRoot);
      this.naaDedeActor = { root: naaRoot, driver };
    }
  }

  private beginNaaDedeWarning(): void {
    if (this.missionStage !== 'intro_hangout') return;
    this.missionStage = 'naa_dede_warning';
    this.naaDedeTalkStarted = false;
    this.naaDedeFleeing = false;
    this.naaDedeFleeDone = false;
    this.naaDedePos.set(-0.2, 0, 9.0);
    if (this.naaDedeActor) {
      this.naaDedeActor.root.visible = true;
      this.naaDedeActor.root.position.copy(this.naaDedePos);
    }
    this.waveBanner = 'Approach Naa Dede';
    this.waveBannerTimer = 2.0;
    this.queueDialogue([
      { speaker: 'Naa Dede', text: 'Hey! Wait — please, stop and listen to me!', color: '#f3f0e8', duration: 2.8 },
    ], true);
    this.emitHud();
  }

  private triggerNaaDedeDialogue(): void {
    if (this.missionStage !== 'naa_dede_warning' || this.naaDedeTalkStarted) return;
    this.naaDedeTalkStarted = true;
    this.storyPrompt = null;
    this.queueDialogue([
      { speaker: 'Naa Dede', text: 'They know I copied everything. Black Crown is right behind me!', color: '#f3f0e8', duration: 3.2 },
      { speaker: 'Bruce', text: 'You’re safe with us. Tell us what they are hiding.', color: '#f6bd45', duration: 2.5 },
      { speaker: 'Slimboy', text: 'And tell us quickly. I don’t like the way those cars are circling.', color: '#f59e0b', duration: 2.6 },
      {
        speaker: 'Naa Dede',
        text: 'Project Eclipse... the blackouts are deliberate. When the lights die—run!',
        color: '#f3f0e8',
        duration: 3.4,
        onComplete: () => this.triggerBlackoutDrop(),
      },
    ], true);
    this.emitHud();
  }

  private triggerBlackoutDrop(): void {
    if (this.missionStage === 'blackout_drop' || this.missionStage === 'blackout_ambush') return;
    this.missionStage = 'blackout_drop';
    this.blackoutDropTimer = 3.2;
    this.naaDedeFleeing = true;
    this.timeOfDay = 'dumsor';
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
    this.audio.playPowerDown();
    this.spawnSparks(new THREE.Vector3(0, 3.8, 10), 14, 0xffd27d, 5.5);
    this.spawnSparks(new THREE.Vector3(-7, 3.8, -1), 10, 0xffb454, 4.5);
    this.waveBanner = 'DUMSOR · Power Cut!';
    this.waveBannerTimer = 2.6;
    if (this.storyBeaconGroup) this.storyBeaconGroup.visible = false;
    this.queueDialogue([
      { speaker: 'Agovi', text: 'Whole district just went dead! That is a jammer, not the grid!', color: '#38bdf8', duration: 2.6 },
      { speaker: 'Kweku Storm', text: 'Black Crown inbound! Draw weapons — cover the lane!', color: '#ef4444', duration: 2.4 },
    ], true);
    this.emitHud();
  }

  private beginBlackoutAmbushCombat(): void {
    this.missionStage = 'blackout_ambush';
    this.weaponsDrawn = true;
    this.timeOfDay = 'dumsor';
    this.storyPrompt = null;
    this.naaDedeFleeing = false;
    this.naaDedeFleeDone = true;
    if (this.naaDedeActor) this.naaDedeActor.root.visible = false;
    if (this.storyBeaconGroup) this.storyBeaconGroup.visible = false;
    this.spawnWave(1, true);
    this.waveBanner = 'Survive the Ambush';
    this.waveBannerTimer = 2.2;
    this.audio.playWeaponSwitch();
    this.emitHud();
  }

  public skipStoryIntro(): void {
    if (
      this.missionStage !== 'intro_hangout' &&
      this.missionStage !== 'naa_dede_warning' &&
      this.missionStage !== 'blackout_drop'
    ) {
      return;
    }
    this.audio.unlock();
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.activeDialogueOnComplete = undefined;
    this.dialogueTimer = 0;
    this.beginBlackoutAmbushCombat();
    this.requestLockSafe();
  }

  private updateStorySequence(dt: number): void {
    this.storyTime += dt;

    // Keep Agovi & Kweku animated smoothly on the Makola Market terrace
    for (const ally of this.storyAllies) {
      ally.root.visible = this.getActiveHero().id !== ally.id;
      if (!ally.root.visible) continue;
      if (this.missionStage === 'intro_hangout' || this.missionStage === 'naa_dede_warning' || this.phase === 'title') {
        const talking =
          this.activeDialogue !== null &&
          ((ally.id === 'slimboy' && this.activeDialogue.speaker === 'Slimboy') ||
            (ally.id === 'agovi' && this.activeDialogue.speaker === 'Agovi') ||
            (ally.id === 'kweku' && this.activeDialogue.speaker === 'Kweku Storm'));
        ally.driver?.poseStory(this.storyTime + (ally.id === 'kweku' ? 1.4 : ally.id === 'slimboy' ? 0.65 : 0), talking ? 'talking' : 'relaxed');
      } else {
        // Alert stance after blackout!
        ally.driver?.poseStory(this.storyTime + (ally.id === 'kweku' ? 1.1 : 0.3), 'relaxed');
      }
    }

    // Update Naa Dede jog-in, panicked warning & flee choreography
    if (this.naaDedeActor) {
      const nRoot = this.naaDedeActor.root;
      if (this.phase === 'title' || this.missionStage === 'intro_hangout') {
        nRoot.visible = this.missionStage === 'intro_hangout';
        nRoot.position.copy(this.naaDedePos);
        nRoot.rotation.y = 0;
        this.naaDedeActor.driver?.poseStory(this.storyTime + 0.8, 'panicked');
        if (this.storyBeaconGroup) {
          this.storyBeaconGroup.visible = false;
        }
      } else if (this.missionStage === 'naa_dede_warning') {
        nRoot.visible = true;
        const targetX = 0.25;
        const targetZ = 14.2;
        const dx = targetX - this.naaDedePos.x;
        const dz = targetZ - this.naaDedePos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const spd = 3.9;
          this.naaDedePos.x += (dx / dist) * spd * dt;
          this.naaDedePos.z += (dz / dist) * spd * dt;
          nRoot.position.copy(this.naaDedePos);
          nRoot.rotation.y = dampAngle(nRoot.rotation.y, Math.atan2(dx, dz), 9, dt);
          this.naaDedeActor.driver?.poseStory(this.storyTime, 'jog');
        } else {
          nRoot.position.copy(this.naaDedePos);
          if (this.playerBody) {
            const p = this.playerBody.translation();
            nRoot.rotation.y = dampAngle(nRoot.rotation.y, Math.atan2(p.x - this.naaDedePos.x, p.z - this.naaDedePos.z), 8, dt);
          }
          this.naaDedeActor.driver?.poseStory(this.storyTime, this.naaDedeTalkStarted ? 'panicked' : 'talking');
        }

        if (this.storyBeaconGroup) {
          this.storyBeaconGroup.visible = !this.naaDedeTalkStarted;
          this.storyBeaconGroup.position.set(this.naaDedePos.x, 0, this.naaDedePos.z);
          this.storyBeaconGroup.rotation.y += dt * 1.4;
        }

        // Check player proximity to trigger Naa Dede's warning automatically or via Tab!
        if (!this.naaDedeTalkStarted && this.playerBody && this.phase === 'playing') {
          const p = this.playerBody.translation();
          const pDist = Math.hypot(p.x - this.naaDedePos.x, p.z - this.naaDedePos.z);
          this.storyPrompt = pDist < 5.5 ? 'Press Tab — Listen to Naa Dede' : null;
          if (pDist < 3.6) {
            this.triggerNaaDedeDialogue();
          }
        }
      } else if (this.naaDedeFleeing && !this.naaDedeFleeDone) {
        nRoot.visible = true;
        const fleeX = -11.5;
        const fleeZ = 15.8;
        const dx = fleeX - this.naaDedePos.x;
        const dz = fleeZ - this.naaDedePos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.6) {
          const spd = 4.6;
          this.naaDedePos.x += (dx / dist) * spd * dt;
          this.naaDedePos.z += (dz / dist) * spd * dt;
          nRoot.position.copy(this.naaDedePos);
          nRoot.rotation.y = dampAngle(nRoot.rotation.y, Math.atan2(dx, dz), 10, dt);
          this.naaDedeActor.driver?.poseStory(this.storyTime * 1.15, 'jog');
        } else {
          this.naaDedeFleeDone = true;
          nRoot.visible = false;
        }
      } else {
        nRoot.visible = false;
      }
    }

    // Advance from calm intro hangout if player walks forward toward the market lane
    if (this.phase === 'playing' && this.missionStage === 'intro_hangout' && this.playerBody) {
      const p = this.playerBody.translation();
      if (p.z < 16.0) {
        this.beginNaaDedeWarning();
      }
    }

    // Finish Dumsor blackout drop -> spawn ambush & draw weapons!
    if (this.phase === 'playing' && this.missionStage === 'blackout_drop') {
      this.blackoutDropTimer -= dt;
      if (this.blackoutDropTimer <= 0) {
        this.beginBlackoutAmbushCombat();
      }
    }

    this.updateCampaignTravelAndCrew(dt);
  }

  private updateTaxiJob(dt: number): void {
    if (!this.taxiJobActive || !this.playerBody) return;
    if (!this.activeVehicle || this.activeVehicle.kind !== 'taxi') {
      this.taxiJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Taxi fare cancelled · Passenger left when you left the taxi', 2.8);
      this.emitHud();
      return;
    }
    this.taxiJobTimer = Math.max(0, this.taxiJobTimer - dt);
    if (isActivityTimerExpired(this.taxiJobTimer)) {
      this.taxiJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Taxi fare missed · The passenger did not reach the destination in time', 3.2);
      this.waveBanner = 'FARE FAILED';
      this.waveBannerTimer = 2.6;
      this.emitHud();
      return;
    }
    // The vehicle is the authoritative position while driving; the hidden on-foot
    // capsule can lag behind during vehicle physics updates.
    const p = this.activeVehicle.pos;
    const distance = Math.hypot(p.x - this.taxiJobTarget.x, p.z - this.taxiJobTarget.z);
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.copy(this.taxiJobTarget);
      this.campaignMarkerGroup.rotation.y += dt * 0.9;
    }
    if (distance <= 18) {
      this.taxiJobActive = false;
      this.cash += this.taxiJobReward;
      const previousRespect = this.respect;
      this.respect += 1;
      this.applyStreetRankUpgrade(previousRespect);
      this.score += this.taxiJobReward;
      this.setStatusNote(`Taxi fare completed · GH₵${this.taxiJobReward.toLocaleString()} earned · Respect +1`, 3.6);
      this.waveBanner = 'FARE COMPLETE · PAYMENT RECEIVED';
      this.waveBannerTimer = 3.2;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.audio.playWaveClear();
      this.saveCampaignProfile();
      this.emitHud();
      return;
    }
  }

  private updateCourierJob(dt: number): void {
    if (!this.courierJobActive || !this.playerBody) return;
    if (!this.activeVehicle || this.activeVehicle.kind !== 'delivery') {
      this.courierJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Delivery cancelled · The cargo run ended when you left the truck', 2.8);
      this.emitHud();
      return;
    }
    this.courierJobTimer = Math.max(0, this.courierJobTimer - dt);
    if (isActivityTimerExpired(this.courierJobTimer)) {
      this.courierJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Delivery missed · The cargo contract expired', 3.2);
      this.waveBanner = 'DELIVERY FAILED';
      this.waveBannerTimer = 2.6;
      this.emitHud();
      return;
    }
    const p = this.activeVehicle.pos;
    const distance = Math.hypot(p.x - this.courierJobTarget.x, p.z - this.courierJobTarget.z);
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.copy(this.courierJobTarget);
      this.campaignMarkerGroup.rotation.y += dt * 0.75;
    }
    if (distance <= 20) {
      this.courierJobActive = false;
      this.cash += this.courierJobReward;
      this.score += this.courierJobReward;
      const previousRespect = this.respect;
      this.respect += 2;
      this.applyStreetRankUpgrade(previousRespect);
      this.setStatusNote(`Cargo delivered · GH₵${this.courierJobReward.toLocaleString()} earned · Respect +2`, 3.6);
      this.waveBanner = 'DELIVERY COMPLETE · CARGO SIGNED';
      this.waveBannerTimer = 3.2;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.audio.playWaveClear();
      this.saveCampaignProfile();
      this.emitHud();
      return;
    }
  }

  private startCourierJob(): void {
    if (this.courierJobActive) {
      this.courierJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Cargo contract cancelled', 1.8);
      this.emitHud();
      return;
    }
    if (this.territoryWarActive) {
      this.setStatusNote('Finish the district battle before accepting a cargo contract', 2.6);
      return;
    }
    if (this.taxiJobActive || this.streetRaceActive) {
      this.setStatusNote('Finish or cancel the current driving event first', 2.4);
      return;
    }
    if (!this.activeVehicle || this.activeVehicle.kind !== 'delivery') {
      this.setStatusNote('Cargo contracts require the Accra Cargo Truck · Press F near the delivery truck', 2.8);
      return;
    }
    if (this.missionStage === 'campaign_travel' || this.missionStage === 'campaign_checkpoint' || this.missionStage === 'campaign_recover' || this.missionStage === 'campaign_combat') {
      this.setStatusNote('Finish the current story objective before accepting a cargo contract', 2.6);
      return;
    }
    const choice = chooseCourierDeliveryDestination(this.activeVehicle.pos);
    if (!choice) {
      this.setStatusNote('No cargo contracts available from this depot', 2.0);
      return;
    }
    this.courierJobTarget.set(choice.x, 0, choice.z);
    this.courierJobLabel = choice.label;
    this.courierJobReward = getCourierDeliveryReward(choice.distance);
    this.courierJobTimer = getCourierDeliveryTimeLimit(choice.distance);
    this.courierJobActive = true;
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.copy(this.courierJobTarget);
    }
    this.setStatusNote(`Cargo loaded · Deliver to ${choice.label} · Press O to cancel`, 3.2);
    this.audio.playWaveClear();
    this.emitHud();
  }

  private startTaxiJob(): void {
    if (this.taxiJobActive) {
      this.taxiJobActive = false;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Taxi fare cancelled', 1.8);
      this.emitHud();
      return;
    }
    if (this.territoryWarActive) {
      this.setStatusNote('Finish the district battle before accepting a taxi fare', 2.6);
      return;
    }
    if (this.courierJobActive || this.streetRaceActive) {
      this.setStatusNote('Finish or cancel the current driving event first', 2.4);
      return;
    }
    if (!this.activeVehicle || this.activeVehicle.kind !== 'taxi') {
      this.setStatusNote('Taxi fares are available when driving a yellow taxi · Press F near one', 2.8);
      return;
    }
    if (this.missionStage === 'campaign_travel' || this.missionStage === 'campaign_checkpoint' || this.missionStage === 'campaign_recover' || this.missionStage === 'campaign_combat') {
      this.setStatusNote('Finish the current story objective before accepting a taxi fare', 2.6);
      return;
    }
    const p = this.activeVehicle.pos;
    const choice = chooseTaxiFareDestination(p, TAXI_FARE_DESTINATIONS);
    if (!choice) {
      this.setStatusNote('No passenger fares available from this stop', 2.0);
      return;
    }
    this.taxiJobTarget.set(choice.x, 0, choice.z);
    this.taxiJobLabel = choice.label;
    this.taxiJobReward = getTaxiFareReward(choice.distance);
    this.taxiJobTimer = getTaxiFareTimeLimit(choice.distance);
    this.taxiJobActive = true;
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.copy(this.taxiJobTarget);
    }
    this.setStatusNote(`Passenger aboard · Drive to ${choice.label} · Press T to cancel`, 3.2);
    this.audio.playWaveClear();
    this.emitHud();
  }

  private buildTerritoryWarMarkers(): void {
    for (const site of GHANA_TERRITORY_WAR_SITES) {
      const root = new THREE.Group();
      const dark = new THREE.MeshStandardMaterial({ color: 0x111820, roughness: 0.78, metalness: 0.18 });
      const ring = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.94 });
      const beacon = new THREE.MeshBasicMaterial({ color: 0xfca5a5 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.18, 24), dark);
      base.position.y = 0.09; root.add(base);
      const circle = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.11, 8, 36), ring);
      circle.rotation.x = -Math.PI / 2; circle.position.y = 0.22; root.add(circle);
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), beacon);
      crest.position.y = 1.65; root.add(crest);
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(10,16,23,0.94)'; ctx.fillRect(0,0,512,128);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 5; ctx.strokeRect(3,3,506,122);
        ctx.fillStyle = '#fca5a5'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(site.city.toUpperCase() + ' TURF',256,38);
        ctx.fillStyle = '#f3f0e8'; ctx.font = 'bold 29px sans-serif'; ctx.fillText(site.district.toUpperCase(),256,86);
      }
      const label = new THREE.Mesh(new THREE.PlaneGeometry(7.8,1.95),
        new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      label.position.y = 3.55; root.add(label);
      root.position.set(site.x,0.03,site.z); this.scene.add(root);
      this.territoryWarMarkers.set(site.territory,{ring,beacon});
      this.updateTerritoryWarMarker(site.territory);
    }
  }

  private updateTerritoryWarMarker(territory: string): void {
    const marker = this.territoryWarMarkers.get(territory);
    if (!marker) return;
    const controlled = this.reclaimedTerritories.has(territory);
    marker.ring.color.setHex(controlled ? 0x22c55e : 0xef4444);
    marker.beacon.color.setHex(controlled ? 0x86efac : 0xfca5a5);
  }

  private tryStartTerritoryWar(): boolean {
    if (!this.playerBody || this.activeVehicle) return false;
    if (this.territoryWarActive) return false;
    const position = this.playerBody.translation();
    const site = findNearbyTerritoryWarSite({x:position.x,z:position.z},26);
    if (!site) return false;
    if (this.missionStage !== 'mission_complete' && this.missionStage !== 'endless' && !this.campaignFinished) {
      this.setStatusNote('District battles unlock after the opening story missions',2.8);
      return true;
    }
    if (this.reclaimedTerritories.has(site.territory)) {
      this.setStatusNote(`${site.district} is already under crew control`,2.5);
      return true;
    }
    if (this.taxiJobActive || this.courierJobActive || this.streetRaceActive) {
      this.setStatusNote('Finish the current driving activity before starting a district battle',2.8);
      return true;
    }
    this.territoryWarSite = site;
    this.territoryWarWave = 1;
    this.territoryWarTimer = 240;
    this.territoryWarActive = true;
    const firstWave = getTerritoryWarWave(1)!;
    this.spawnWave(firstWave.wave,false,{x:site.x,z:site.z},firstWave.enemyCount,firstWave.enemyHealth);
    this.waveBanner = `${site.district.toUpperCase()} · CREW TAKEOVER`;
    this.waveBannerTimer = 3.4;
    this.setStatusNote(`District battle started · Defeat the Black Crown crew and their captain · 4:00`,3.8);
    this.audio.playWaveClear();
    this.emitHud();
    return true;
  }

  private updateTerritoryWar(dt: number): void {
    if (!this.territoryWarActive || !this.territoryWarSite) return;
    this.territoryWarTimer = Math.max(0,this.territoryWarTimer-dt);
    if (this.territoryWarTimer <= 0) {
      this.clearEnemies();
      this.territoryWarActive = false;
      this.territoryWarSite = null;
      this.territoryWarWave = 0;
      this.setStatusNote('District battle failed · The crew could not hold the streets in time',3.4);
      this.waveBanner = 'DISTRICT LOST'; this.waveBannerTimer = 2.8;
      this.emitHud(); return;
    }
    if (this.enemies.some((enemy) => enemy.alive)) return;
    const site = this.territoryWarSite;
    if (this.territoryWarWave === 1) {
      this.territoryWarWave = 2;
      const secondWave = getTerritoryWarWave(2)!;
      this.spawnWave(secondWave.wave,false,{x:site.x,z:site.z},secondWave.enemyCount,secondWave.enemyHealth,secondWave.bossName);
      this.waveBanner = 'DISTRICT BATTLE · CAPTAIN ARRIVES';
      this.waveBannerTimer = 3.5;
      this.setStatusNote(`Second wave · ${secondWave.bossName} has arrived`,3.0);
      this.emitHud(); return;
    }
    const reward = getTerritoryWarReward(site,2);
    this.clearEnemies();
    this.reclaimedTerritories.add(site.territory);
    this.updateTerritoryWarMarker(site.territory);
    this.cash += reward; this.score += reward;
    const previousRespect = this.respect; this.respect += 8; this.applyStreetRankUpgrade(previousRespect);
    this.territoryWarActive = false;
    this.territoryWarSite = null;
    this.territoryWarWave = 0;
    this.saveCampaignProfile();
    this.waveBanner = 'TERRITORY RECLAIMED';
    this.waveBannerTimer = 4.2;
    this.setStatusNote(`${site.city} · ${site.district} reclaimed · GH₵${reward.toLocaleString()} · Respect +8`,4.2);
    this.audio.playWaveClear();
    this.emitHud();
  }

  private buildGarageMarkers(): void {
    for (const garage of GHANA_GARAGES) {
      const root = new THREE.Group();
      const dark = new THREE.MeshStandardMaterial({ color: 0x17212b, roughness: 0.78, metalness: 0.22 });
      const blue = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
      const metal = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, metalness: 0.72, roughness: 0.34 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.85, 0.18, 24), dark);
      base.position.y = 0.09; root.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.09, 8, 32), blue);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.21; root.add(ring);
      const wrench = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.25, 8), metal);
      handle.rotation.z = -0.48; wrench.add(handle);
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 18, Math.PI * 1.35), metal);
      head.position.set(-0.37, 0.53, 0); head.rotation.z = -0.7; wrench.add(head);
      wrench.position.y = 1.45; root.add(wrench);
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(10,16,23,0.92)'; ctx.fillRect(0,0,512,128);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 5; ctx.strokeRect(3,3,506,122);
        ctx.fillStyle = '#7dd3fc'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(garage.city.toUpperCase() + ' GARAGE',256,38);
        ctx.fillStyle = '#f3f0e8'; ctx.font = 'bold 30px sans-serif'; ctx.fillText(garage.name.toUpperCase(),256,86);
      }
      const label = new THREE.Mesh(new THREE.PlaneGeometry(7.5,1.9),
        new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      label.position.y = 3.35; root.add(label);
      root.position.set(garage.x,0.03,garage.z); this.scene.add(root);
    }
  }

  private tryUseGarage(): boolean {
    const vehicle=this.activeVehicle;
    if(!vehicle||!TUNABLE_VEHICLE_KINDS.includes(vehicle.kind))return false;
    const garage=findNearbyGarage(vehicle.pos,24);
    if(!garage){this.setStatusNote('Drive to a blue garage marker before tuning or repairing this vehicle',2.6);return true;}
    const level=this.garageTuning[vehicle.kind]??0;
    const upgradeCost=getGarageUpgradeCost(level);
    if(upgradeCost!==null){
      if(this.cash<upgradeCost){this.setStatusNote(`${garage.name} · Level ${level+1} tuning costs GH₵${upgradeCost.toLocaleString()}`,2.8);return true;}
      this.cash-=upgradeCost;this.garageTuning[vehicle.kind]=level+1;vehicle.tuningLevel=level+1;
      const stats=getGarageTuningStats(vehicle.tuningLevel);
      vehicle.hp=vehicle.handling.maxHp*stats.armourMultiplier;vehicle.poppedTires=0;vehicle.engineFire=false;vehicle.destroyed=false;vehicle.smokeTimer=0;
      this.saveCampaignProfile();this.audio.playWaveClear();this.waveBanner='GARAGE UPGRADE INSTALLED';this.waveBannerTimer=3.2;
      this.setStatusNote(`${garage.name} · ${vehicle.handling.name} Level ${vehicle.tuningLevel} installed · Power +${Math.round((stats.powerMultiplier-1)*100)}% · Grip +${Math.round(stats.gripBonus*100)}%`,3.8);
      this.emitHud();return true;
    }
    const maxHp=vehicle.handling.maxHp*getGarageTuningStats(level).armourMultiplier;
    const repairCost=getGarageRepairCost(vehicle.hp,maxHp);
    if(repairCost===0){this.setStatusNote(`${garage.name} · ${vehicle.handling.name} is fully tuned and undamaged`,2.6);return true;}
    if(this.cash<repairCost){this.setStatusNote(`Repair costs GH₵${repairCost.toLocaleString()} · You need GH₵${(repairCost-this.cash).toLocaleString()} more`,2.8);return true;}
    this.cash-=repairCost;vehicle.hp=maxHp;vehicle.poppedTires=0;vehicle.engineFire=false;vehicle.destroyed=false;vehicle.smokeTimer=0;
    this.saveCampaignProfile();this.audio.playWaveClear();this.waveBanner='VEHICLE REPAIRED';this.waveBannerTimer=2.8;
    this.setStatusNote(`${garage.name} · Vehicle fully repaired · GH₵${repairCost.toLocaleString()} paid`,3.2);this.emitHud();return true;
  }

  private buildStreetRaceMarkers(): void {
    for (const route of GHANA_STREET_RACES) {
      const root = new THREE.Group();
      const dark = new THREE.MeshStandardMaterial({ color: 0x111820, roughness: 0.78, metalness: 0.2 });
      const purple = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.95 });
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xe9d5ff });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.18, 24), dark);
      base.position.y = 0.09; root.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.09, 8, 32), purple);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.22; root.add(ring);
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), beaconMat);
      beacon.position.y = 1.6; root.add(beacon);
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(10,16,23,0.92)'; ctx.fillRect(0,0,512,128);
        ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 5; ctx.strokeRect(3,3,506,122);
        ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(route.city.toUpperCase() + ' STREET RACE',256,38);
        ctx.fillStyle = '#f3f0e8'; ctx.font = 'bold 27px sans-serif'; ctx.fillText(route.name.toUpperCase(),256,86);
      }
      const label = new THREE.Mesh(new THREE.PlaneGeometry(8.4,2.1),
        new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,side:THREE.DoubleSide}));
      label.position.y = 3.5; root.add(label);
      root.position.set(route.start.x,0.03,route.start.z);
      this.scene.add(root);
    }
  }

  private canUseStreetRaceVehicle(kind: VehicleKind): boolean {
    return kind === 'coupe' || kind === 'suv' || kind === 'taxi' || kind === 'trotro' || kind === 'bike';
  }

  private updateStreetRace(dt: number): void {
    if (!this.streetRaceActive || !this.streetRaceRoute) return;
    const route = this.streetRaceRoute;
    if (!this.activeVehicle || !this.canUseStreetRaceVehicle(this.activeVehicle.kind)) {
      this.streetRaceActive = false; this.streetRaceRoute = null;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Street race cancelled · You left the race vehicle',2.8);
      this.emitHud(); return;
    }
    this.streetRaceTimer = Math.max(0,this.streetRaceTimer-dt);
    if (isActivityTimerExpired(this.streetRaceTimer)) {
      this.streetRaceActive = false; this.streetRaceRoute = null;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.waveBanner = 'STREET RACE FAILED'; this.waveBannerTimer = 2.6;
      this.setStatusNote('Street race failed · The time limit expired',3.2);
      this.emitHud();
      return;
    }
    const checkpoint = route.checkpoints[this.streetRaceCheckpointIndex];
    if (checkpoint && this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.set(checkpoint.x,0,checkpoint.z);
      this.campaignMarkerGroup.rotation.y += dt*0.95;
    }
    const position = this.activeVehicle.pos;
    if (checkpoint && Math.hypot(position.x-checkpoint.x,position.z-checkpoint.z)<=18) {
      const progress = getStreetRaceCheckpointProgress(this.streetRaceCheckpointIndex,route.checkpoints.length);
      this.streetRaceCheckpointIndex = progress.nextIndex;
      if (progress.complete) {
        const payout = getStreetRacePayout(route,this.streetRaceTimer);
        const elapsed = Math.max(0.1, route.timeLimitSeconds - this.streetRaceTimer);
        const record = updateStreetRaceRecord(this.streetRaceRecords, route.id, elapsed);
        this.streetRaceRecords = record.records;
        this.streetRaceActive = false; this.streetRaceRoute = null;
        this.cash += payout; this.score += payout;
        const previousRespect = this.respect; this.respect += 4; this.applyStreetRankUpgrade(previousRespect);
        if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
        this.waveBanner = record.isNewRecord ? 'NEW STREET RACE RECORD' : 'STREET RACE WON'; this.waveBannerTimer = 3.6;
        const recordText = record.isNewRecord ? ' · NEW RECORD ' + formatStreetRaceTime(record.newBest) : ' · Best ' + formatStreetRaceTime(record.newBest);
        this.setStatusNote(`Race won · GH₵${payout.toLocaleString()} earned · Respect +4${recordText}`,3.8);
        this.audio.playWaveClear(); this.saveCampaignProfile(); this.emitHud(); return;
      }
      const next = route.checkpoints[this.streetRaceCheckpointIndex];
      if (this.campaignMarkerGroup && next) this.campaignMarkerGroup.position.set(next.x,0,next.z);
      this.waveBanner = `CHECKPOINT ${this.streetRaceCheckpointIndex}/${route.checkpoints.length}`;
      this.waveBannerTimer = 1.1;
      this.setStatusNote(`Race checkpoint ${this.streetRaceCheckpointIndex} of ${route.checkpoints.length}`,1.5);
      this.audio.playWaveClear(); this.emitHud();
    }
  }

  private startStreetRace(): void {
    if (this.streetRaceActive) {
      this.streetRaceActive = false; this.streetRaceRoute = null;
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.setStatusNote('Street race cancelled',1.8); this.emitHud(); return;
    }
    if (this.territoryWarActive) {
      this.setStatusNote('Finish the district battle before entering a street race',2.6); return;
    }
    if (this.taxiJobActive || this.courierJobActive) {
      this.setStatusNote('Finish or cancel the current driving contract first',2.5); return;
    }
    if (!this.activeVehicle || !this.canUseStreetRaceVehicle(this.activeVehicle.kind)) {
      this.setStatusNote('Street races require a road vehicle · Start from a purple race marker',2.8); return;
    }
    if (this.missionStage === 'campaign_travel' || this.missionStage === 'campaign_checkpoint' || this.missionStage === 'campaign_recover' || this.missionStage === 'campaign_combat') {
      this.setStatusNote('Finish the current story objective before entering a street race',2.6); return;
    }
    const nearby = findNearbyStreetRace(this.activeVehicle.pos,26);
    if (!nearby) { this.setStatusNote('Drive to a purple street-race marker to enter a local race',2.8); return; }
    if (this.cash < nearby.route.entryFee) {
      this.setStatusNote(`Race entry costs GH₵${nearby.route.entryFee.toLocaleString()} · You need GH₵${(nearby.route.entryFee-this.cash).toLocaleString()} more`,3.0); return;
    }
    this.cash -= nearby.route.entryFee;
    this.streetRaceRoute = nearby.route;
    this.streetRaceCheckpointIndex = 0;
    this.streetRaceTimer = nearby.route.timeLimitSeconds;
    this.streetRaceActive = true;
    const first = nearby.route.checkpoints[0];
    if (first && this.campaignMarkerGroup) { this.campaignMarkerGroup.visible = true; this.campaignMarkerGroup.position.set(first.x,0,first.z); }
    this.saveCampaignProfile(); this.audio.playWaveClear();
    this.waveBanner = 'STREET RACE STARTED'; this.waveBannerTimer = 2.6;
    this.setStatusNote(`${nearby.route.city} race started · ${nearby.route.checkpoints.length} checkpoints · Press I to cancel`,3.4);
    this.emitHud();
  }

  private updateCampaignTravelAndCrew(dt: number): void {
    if (this.phase !== 'playing' || !this.playerBody) return;
    this.updateTaxiJob(dt);
    this.updateCourierJob(dt);
    this.updateStreetRace(dt);
    const travelling = this.missionStage === 'campaign_travel';
    const checkpointRun = this.missionStage === 'campaign_checkpoint';
    const recovering = this.missionStage === 'campaign_recover';
    const inCampaign = travelling || checkpointRun || recovering || this.missionStage === 'campaign_combat';
    if (!inCampaign) return;

    const p = this.playerBody.translation();
    const forwardX = Math.sin(this.heroYaw);
    const forwardZ = Math.cos(this.heroYaw);
    const rightX = Math.cos(this.heroYaw);
    const rightZ = -Math.sin(this.heroYaw);
    const followSlots = [
      { side: -3.0, back: 4.8 },
      { side: 3.0, back: 5.0 },
      { side: 0.0, back: 7.2 },
    ];

    this.storyAllies.forEach((ally, index) => {
      if (this.getActiveHero().id === ally.id) {
        ally.root.visible = false;
        return;
      }
      const slot = followSlots[index] ?? followSlots[2];
      const targetX = p.x - forwardX * slot.back + rightX * slot.side;
      const targetZ = p.z - forwardZ * slot.back + rightZ * slot.side;
      const dx = targetX - ally.root.position.x;
      const dz = targetZ - ally.root.position.z;
      const distance = Math.hypot(dx, dz);

      // Keep the crew with Bruce during long highway drives. When a companion falls
      // far behind, move them into formation while hidden rather than leaving them
      // stranded hundreds of metres back in the previous region.
      if (distance > 80) {
        ally.root.visible = false;
        ally.root.position.set(targetX, 0.44, targetZ);
        ally.root.rotation.y = this.heroYaw + Math.PI;
        return;
      }
      ally.root.visible = true;

      const vehicleSpeed = this.activeVehicle
        ? Math.hypot(this.activeVehicle.vel.x, this.activeVehicle.vel.z)
        : 0;
      const followSpeed = this.activeVehicle
        ? Math.max(18, Math.min(42, vehicleSpeed + 5))
        : distance > 12 ? 10.5 : 6.0;
      const step = Math.min(distance, followSpeed * dt);
      if (distance > 0.8 && step > 0) {
        ally.root.position.x += (dx / distance) * step;
        ally.root.position.z += (dz / distance) * step;
        ally.root.rotation.y = dampAngle(ally.root.rotation.y, Math.atan2(dx, dz), 7.5, dt);
        ally.driver?.poseStory(this.storyTime, 'jog');
      } else {
        ally.driver?.poseStory(this.storyTime, 'relaxed');
      }
      ally.root.position.y = 0.44;
    });

    const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
    if (!mission) return;

    if (checkpointRun) {
      if (this.campaignTimerRemaining !== null) {
        const timer = tickCampaignRouteTimer(
          this.campaignTimerRemaining,
          dt,
          this.campaignTimerStarted,
          Boolean(this.activeVehicle),
        );
        this.campaignTimerRemaining = timer.remainingSeconds;
        this.campaignTimerStarted = timer.started;
        if (timer.expired) {
          this.campaignCheckpointIndex = 0;
          this.campaignTimerRemaining = mission.timeLimitSeconds ?? null;
          const firstCheckpoint = mission.route?.[0];
          if (firstCheckpoint && this.campaignMarkerGroup) this.campaignMarkerGroup.position.set(firstCheckpoint.x, 0, firstCheckpoint.z);
          this.waveBanner = 'TIME UP · ROUTE RESET';
          this.waveBannerTimer = 3.0;
          this.setStatusNote('Route time expired. The checkpoint route has restarted.', 3.0);
          this.emitHud();
        }
      }
      const checkpoint = mission.route?.[this.campaignCheckpointIndex];
      if (!checkpoint) {
        this.completeCampaignMission();
        return;
      }
      if (this.campaignMarkerGroup) {
        this.campaignMarkerGroup.visible = true;
        this.campaignMarkerGroup.position.set(checkpoint.x, 0, checkpoint.z);
        this.campaignMarkerGroup.rotation.y += dt * 0.9;
      }
      if (!this.activeVehicle) {
        this.storyPrompt = 'Get into a vehicle · Drive through the next gold checkpoint';
        return;
      }
      const distance = Math.hypot(p.x - checkpoint.x, p.z - checkpoint.z);
      this.storyPrompt = distance < 42
        ? 'Checkpoint ' + (this.campaignCheckpointIndex + 1) + '/' + mission.route!.length + ' · Drive through the gold marker'
        : null;
      if (distance < 16) {
        this.campaignCheckpointIndex += 1;
        this.audio.playWaveClear();
        if (this.campaignCheckpointIndex >= mission.route!.length) {
          this.completeCampaignMission();
        } else {
          const next = mission.route![this.campaignCheckpointIndex];
          if (this.campaignMarkerGroup) this.campaignMarkerGroup.position.set(next.x, 0, next.z);
          this.waveBanner = 'CHECKPOINT ' + this.campaignCheckpointIndex + '/' + mission.route!.length;
          this.waveBannerTimer = 1.6;
          this.emitHud();
        }
      }
      return;
    }

    if (recovering) {
      if (this.campaignMarkerGroup) {
        this.campaignMarkerGroup.visible = true;
        this.campaignMarkerGroup.position.set(this.flashDrivePos.x, 0, this.flashDrivePos.z);
        this.campaignMarkerGroup.rotation.y += dt * 0.7;
      }
      const distance = Math.hypot(p.x - this.flashDrivePos.x, p.z - this.flashDrivePos.z);
      this.storyPrompt = distance < 34 ? 'Press [Tab] to recover the evidence case' : null;
      return;
    }

    if (!travelling) {
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      return;
    }

    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.set(mission.spawn.x, 0, mission.spawn.z);
      this.campaignMarkerGroup.rotation.y += dt * 0.7;
    }

    const distance = Math.hypot(p.x - mission.spawn.x, p.z - mission.spawn.z);
    this.storyPrompt = distance < 36 ? 'Approach the gold marker to start: ' + mission.title : null;
    if (distance < 17) this.beginCurrentCampaignMission();
  }

  private beginCurrentCampaignMission(): void {
    if (this.missionStage !== 'campaign_travel' || !this.playerBody) return;
    const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
    if (!mission) return;

    this.storyPrompt = null;
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedCooling = false;
    this.timeOfDay = mission.timeOfDay;
    this.clockHours = mission.timeOfDay === 'afternoon' ? 14 : mission.timeOfDay === 'sunset' ? 18 : 22;
    this.blackoutBlend = mission.timeOfDay === 'dumsor' ? 1 : 0;
    this.campaignCheckpointIndex = 0;
    this.campaignTimerRemaining = mission.missionType === 'checkpoint_run' ? mission.timeLimitSeconds ?? null : null;
    this.campaignTimerStarted = false;
    this.waveBanner = 'MISSION ' + String(mission.number).padStart(2, '0') + ' · ' + mission.title.toUpperCase();
    this.waveBannerTimer = 3.5;

    if (mission.missionType === 'checkpoint_run') {
      this.missionStage = 'campaign_checkpoint';
      this.weaponsDrawn = false;
      const firstCheckpoint = mission.route?.[0];
      if (firstCheckpoint && this.campaignMarkerGroup) {
        this.campaignMarkerGroup.visible = true;
        this.campaignMarkerGroup.position.set(firstCheckpoint.x, 0, firstCheckpoint.z);
      }
      this.queueDialogue([
        { speaker: 'Bruce', text: 'We made it to ' + mission.location + '. Keep the vehicle moving.', color: '#f6bd45', duration: 3.4 },
        { speaker: mission.briefingSpeaker, text: mission.briefing, color: '#f59e0b', duration: 4.2 },
        { speaker: mission.briefingSpeaker, text: mission.companionLine ?? 'Stay close. We move together.', color: '#f59e0b', duration: 3.1 },
      ], true);
      this.requestLockSafe();
      this.emitHud();
      return;
    }

    this.missionStage = 'campaign_combat';
    this.weaponsDrawn = true;
    if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
    this.spawnWave(
      this.campaignMissionIndex + 1,
      true,
      mission.spawn,
      mission.enemyCount,
      mission.enemyHealth,
      mission.bossName
    );
    this.queueDialogue([
      { speaker: 'Bruce', text: 'We made it to ' + mission.location + '. Let’s finish this.', color: '#f6bd45', duration: 3.4 },
      { speaker: mission.briefingSpeaker, text: mission.briefing, color: '#f59e0b', duration: 4.2 },
      { speaker: mission.briefingSpeaker, text: mission.companionLine ?? 'Stay close. We move together.', color: '#f59e0b', duration: 3.1 },
    ], true);
    this.requestLockSafe();
    this.emitHud();
  }

  public selectHero(heroId: HeroId): void {
    const idx = HERO_DEFS.findIndex((h) => h.id === heroId);
    if (idx === -1 || idx === this.heroIndex) return;
    const prevMax = this.maxHealth;
    this.heroIndex = idx;
    const hero = HERO_DEFS[idx];
    this.maxHealth = hero.maxHealth + getStreetRank(this.respect).healthBonus;
    const ratio = prevMax > 0 ? this.health / prevMax : 1;
    this.health = Math.max(1, Math.min(this.maxHealth, Math.round(ratio * this.maxHealth)));
    this.heroRig?.setGlbOverride(this.glbRegistry, hero.id);
    this.heroRig?.applyHeroLook(hero);
    this.selectWeapon(hero.preferredWeaponIndex);
    this.setStatusNote(`${hero.name} (${hero.role})`, 1.5);
    this.emitHud();
  }

  public activateSpecial(): void {
    if (this.phase !== 'playing' || this.specialCooldownTimer > 0 || this.specialActiveTimer > 0) return;
    const hero = this.getActiveHero();
    this.specialActiveTimer = hero.specialDuration;
    this.specialCooldownTimer = hero.specialCooldown;
    this.audio.playWaveClear();

    if (hero.id === 'bruce') {
      this.setStatusNote('Black Star Focus — Precision Boost', 1.8);
      this.queueDialogue([{ speaker: 'Bruce', text: 'I know these streets. Stay sharp and keep moving.', color: '#f6bd45', duration: 2.8 }]);
    } else if (hero.id === 'slimboy') {
      this.setStatusNote('Ghost Reflex Active', 1.6);
      this.queueDialogue([{ speaker: 'Slimboy', text: 'Chale, you brought all these guns for three boys?', color: '#f59e0b', duration: 2.8 }]);
    } else if (hero.id === 'agovi') {
      this.overrideJamTimer = hero.specialDuration;
      for (const e of this.enemies) {
        if (e.alive) e.windupTimer = 0;
      }
      this.setStatusNote('System Override — Hostiles Jammed', 1.8);
      this.queueDialogue([{ speaker: 'Agovi', text: 'Comms jammed. Follow the plan and move in.', color: '#38bdf8', duration: 2.8 }]);
    } else {
      this.health = Math.min(this.maxHealth, this.health + 25);
      this.setStatusNote('Titan Mode Active', 1.6);
      this.queueDialogue([{ speaker: 'Kweku Storm', text: 'After this fight, somebody better buy me waakye!', color: '#ef4444', duration: 2.8 }]);
    }
    this.emitHud();
  }

  private resolveTerritory(location?: string): string | null {
    const value = (location ?? '').toLowerCase();
    if (value.includes('tema')) return 'Tema Corridor';
    if (value.includes('koforidua') || value.includes('eastern corridor')) return 'Eastern Region';
    if (value.includes('kumasi') || value.includes('ashanti') || value.includes('manhyia')) return 'Ashanti Region';
    if (value.includes('takoradi') || value.includes('western')) return 'Western Coast';
    if (value.includes('cape coast') || value.includes('elmina')) return 'Central Coast';
    if (value.includes('tamale') || value.includes('northern')) return 'Northern Region';
    if (value.includes('accra') || value.includes('makola') || value.includes('jamestown') || value.includes('osu') || value.includes('adabraka') || value.includes('ridge')) {
      return 'Accra';
    }
    return null;
  }

  private getMissionObjective(): string {
    switch (this.missionStage) {
      case 'intro_hangout':
        return 'Meet your crew at Makola Market · Walk forward';
      case 'naa_dede_warning':
        return 'Approach Naa Dede in the market lane [Tab]';
      case 'blackout_drop':
        return 'Power cut! Brace for ambush!';
      case 'blackout_ambush':
        return 'Survive the blackout ambush';
      case 'recover_drive':
        return 'Recover the encrypted flash drive [Tab]';
      case 'boss_raxen':
        return 'Defeat Commander Raxen';
      case 'campaign_travel':
        return `Travel to ${CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.location ?? 'the next story marker'} · Follow the gold beam`;
      case 'campaign_checkpoint':
        return 'Road run · Reach checkpoint ' + (this.campaignCheckpointIndex + 1);
      case 'campaign_recover':
        return 'Recover the evidence case [Tab]';
      case 'campaign_combat':
        return CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.objective ?? 'Secure the district';
      case 'mission_complete':
        return this.campaignFinished
          ? 'Campaign complete — Accra is free.'
          : `Mission ${this.campaignMissionIndex + 1} complete · Continue the story`;
      case 'endless':
        return `Hold Makola Market · Wave ${this.wave}`;
    }
  }

  private buildCampaignMarker(): THREE.Group {
    const marker = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: 0xf6bd45, transparent: true, opacity: 0.9 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf6bd45,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 10, 44), gold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    marker.add(ring);

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 1.15, 10, 20, 1, true), beamMat);
    beam.position.y = 5.1;
    marker.add(beam);

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), gold);
    star.position.y = 10.2;
    marker.add(star);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 112;
    const ctx = labelCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10,16,23,0.9)';
      ctx.fillRect(0, 0, 512, 112);
      ctx.strokeStyle = '#f6bd45';
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, 506, 106);
      ctx.fillStyle = '#f6bd45';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEXT STORY', 256, 56);
    }
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 1.9),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(labelCanvas),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    label.position.set(0, 12.2, 0);
    marker.add(label);
    return marker;
  }

  private buildBusinessMarkers(): void {
    for (const business of GHANA_BUSINESSES) {
      const root = new THREE.Group();
      const dark = new THREE.MeshStandardMaterial({ color: 0x111820, roughness: 0.76, metalness: 0.18 });
      const primary = new THREE.MeshBasicMaterial({ color: 0xf6bd45, transparent: true, opacity: 0.92 });
      const accent = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.9 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.16, 24), dark);
      base.position.y = 0.08; root.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.075, 8, 32), primary);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; root.add(ring);
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), accent);
      marker.position.y = 1.45; root.add(marker);
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(10,16,23,0.91)'; ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#f6bd45'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 506, 122);
        ctx.fillStyle = '#f6bd45'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(business.city.toUpperCase() + ' BUSINESS', 256, 38);
        ctx.fillStyle = '#f3f0e8'; ctx.font = 'bold 30px sans-serif'; ctx.fillText(business.name.toUpperCase(), 256, 86);
      }
      const label = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      label.position.y = 3.25; root.add(label);
      root.position.set(business.x, 0.03, business.z);
      this.scene.add(root);
      this.businessMarkers.set(business.id, { primary, accent });
      this.updateBusinessMarker(business.id);
    }
  }

  private updateBusinessMarker(businessId: string): void {
    const marker = this.businessMarkers.get(businessId);
    if (!marker) return;
    const owned = this.ownedBusinesses.has(businessId);
    const level = this.businessLevels.get(businessId) ?? 1;
    const primary = !owned ? 0xf6bd45 : level === 1 ? 0x4ade80 : level === 2 ? 0x38bdf8 : 0xc084fc;
    const accent = !owned ? 0xffe6a0 : level === 1 ? 0x86efac : level === 2 ? 0x7dd3fc : 0xe9d5ff;
    marker.primary.color.setHex(primary);
    marker.accent.color.setHex(accent);
  }

  private tryPurchaseNearestBusiness(): boolean {
    if (!this.playerBody || this.activeVehicle) return false;
    const p = this.playerBody.translation();
    const nearby = findNearestBusiness({ x: p.x, z: p.z }, 12);
    if (!nearby) { this.setStatusNote('Move closer to a marked business to inspect it', 2.0); return true; }
    const { business } = nearby;
    if (this.ownedBusinesses.has(business.id)) {
      const currentLevel = this.businessLevels.get(business.id) ?? 1;
      const upgradeCost = getBusinessUpgradeCost(business, currentLevel);
      if (upgradeCost === null) {
        this.setStatusNote(`${business.name} is fully upgraded · Level ${MAX_BUSINESS_LEVEL}`, 2.8);
        return true;
      }
      if (this.cash < upgradeCost) {
        this.setStatusNote(`${business.name} upgrade costs GH₵${upgradeCost.toLocaleString()} · You need GH₵${(upgradeCost - this.cash).toLocaleString()} more`, 3.0);
        return true;
      }
      this.cash -= upgradeCost;
      this.businessLevels.set(business.id, currentLevel + 1);
      this.updateBusinessMarker(business.id);
      this.saveCampaignProfile();
      this.audio.playWaveClear();
      const upgradedIncome = Math.round(business.dailyIncome * (1 + currentLevel * 0.5));
      this.setStatusNote(`${business.name} upgraded to Level ${currentLevel + 1} · GH₵${upgradedIncome.toLocaleString()} income per business day`, 3.5);
      this.emitHud();
      return true;
    }
    if (this.cash < business.purchasePrice) {
      this.setStatusNote(`${business.name} costs GH₵${business.purchasePrice.toLocaleString()} · You need GH₵${(business.purchasePrice - this.cash).toLocaleString()} more`, 3.0);
      return true;
    }
    this.cash -= business.purchasePrice;
    this.ownedBusinesses.add(business.id);
    this.businessLevels.set(business.id, 1);
    this.businessPaidThroughDay = Math.floor(this.businessWorldHours / 24);
    const previousRespect = this.respect; this.respect += 4;
    this.applyStreetRankUpgrade(previousRespect);
    this.updateBusinessMarker(business.id);
    this.saveCampaignProfile();
    this.audio.playWaveClear();
    this.waveBanner = 'NEW BUSINESS ACQUIRED'; this.waveBannerTimer = 3.5;
    this.setStatusNote(`${business.name} acquired · GH₵${business.dailyIncome.toLocaleString()} income per business day`, 3.5);
    this.emitHud();
    return true;
  }

  private updateBusinessIncome(dt: number): void {
    if (this.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    this.businessWorldHours = sanitizeBusinessWorldHours(this.businessWorldHours + dt / 45);
    if (this.ownedBusinesses.size === 0) return;
    const payout = getBusinessPayout(this.businessWorldHours, this.businessPaidThroughDay, getDailyBusinessIncome(this.ownedBusinesses, this.businessLevels));
    if (payout.daysDue <= 0 || payout.amount <= 0) return;
    this.businessPaidThroughDay = payout.currentDay;
    this.cash += payout.amount; this.score += payout.amount;
    this.saveCampaignProfile();
    this.waveBanner = 'BUSINESS INCOME RECEIVED'; this.waveBannerTimer = 3.0;
    this.setStatusNote(`Business income · GH₵${payout.amount.toLocaleString()} received for ${payout.daysDue} day${payout.daysDue === 1 ? '' : 's'}`, 3.6);
    this.audio.playWaveClear(); this.emitHud();
  }

  private buildSafehouseMarker(): THREE.Group {
    const marker = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: 0xf6bd45, transparent: true, opacity: 0.82 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x101820 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.16, 28), dark);
    base.position.y = 0.08;
    marker.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.075, 8, 36), gold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    marker.add(ring);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), gold);
    star.position.y = 1.7;
    marker.add(star);
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 128;
    const ctx = labelCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10,16,23,0.88)';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#f6bd45';
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, 506, 122);
      ctx.fillStyle = '#f6bd45';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CREW HIDEOUT', 256, 45);
      ctx.fillStyle = '#f3f0e8';
      ctx.font = '24px sans-serif';
      ctx.fillText('MAKOLA  ·  SAFEHOUSE', 256, 88);
    }
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.3),
      new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    label.position.set(0, 3.0, 0);
    marker.add(label);
    marker.position.set(this.safehousePos.x, 0.02, this.safehousePos.z);
    return marker;
  }

  private buildSafehouseInterior(): void {
    const origin = this.safehouseInteriorPos;
    const group = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ color: 0x313e49, roughness: 0.88 });
    const floor = new THREE.MeshStandardMaterial({ color: 0x77746c, roughness: 0.94 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x684b35, roughness: 0.84 });
    const sofa = new THREE.MeshStandardMaterial({ color: 0x263e4b, roughness: 0.92 });
    const fabric = new THREE.MeshStandardMaterial({ color: 0x9a8064, roughness: 1 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x52616d, metalness: 0.48, roughness: 0.5 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x102b3b, emissive: 0x164b62, emissiveIntensity: 0.9, roughness: 0.35 });
    const addSolidBox = (hx: number, hy: number, hz: number, x: number, y: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), material);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
      const body = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed().setTranslation(origin.x + x, y, origin.z + z));
      this.world.createCollider(this.rapier.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.86).setCollisionGroups(WORLD_GROUPS), body);
      return mesh;
    };
    const addVisualBox = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
    };

    // Roof-open safehouse with fixed Rapier colliders and a real doorway.
    addSolidBox(8.6, 0.15, 7.45, 0, -0.15, 0, floor);
    const hh = 2.25;
    addSolidBox(0.22, hh, 7.45, -8.6, hh, 0, wall);
    addSolidBox(0.22, hh, 7.45, 8.6, hh, 0, wall);
    addSolidBox(8.6, hh, 0.22, 0, hh, -7.45, wall);
    addSolidBox(3.55, hh, 0.22, -5.05, hh, 7.45, wall);
    addSolidBox(3.55, hh, 0.22, 5.05, hh, 7.45, wall);
    const frame = new THREE.MeshStandardMaterial({ color: 0x75543a, roughness: 0.72 });
    addSolidBox(0.16, hh, 0.32, -1.62, hh, 7.35, frame);
    addSolidBox(0.16, hh, 0.32, 1.62, hh, 7.35, frame);
    addVisualBox(3.45, 0.18, 0.24, 0, 4.48, 7.38, frame);

    const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.6), new THREE.MeshStandardMaterial({ color: 0x9a5b35, roughness: 1, side: THREE.DoubleSide }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-0.6, 0.012, -0.3); group.add(rug);
    addSolidBox(1.45, 0.34, 0.65, -4.35, 0.39, -1.4, sofa);
    addSolidBox(1.45, 0.52, 0.18, -4.35, 0.95, -1.86, sofa);
    addSolidBox(0.17, 0.5, 0.68, -5.73, 0.53, -1.38, sofa);
    addSolidBox(0.17, 0.5, 0.68, -2.97, 0.53, -1.38, sofa);
    addSolidBox(1.25, 0.1, 0.72, -1.45, 0.95, -1.15, wood);
    for (const [x, z] of [[-2.45, -1.72], [-0.45, -1.72], [-2.45, -0.58], [-0.45, -0.58]] as Array<[number, number]>) {
      addSolidBox(0.07, 0.43, 0.07, x, 0.48, z, frame);
    }
    addSolidBox(1.65, 0.22, 2.05, 4.7, 0.3, 1.6, wood);
    addSolidBox(1.55, 0.16, 1.92, 4.7, 0.66, 1.6, fabric);
    addVisualBox(0.72, 0.14, 0.58, 4.12, 0.83, 0.25, fabric);
    addSolidBox(1.65, 0.46, 0.42, 0, 0.48, -6.45, wood);
    addVisualBox(2.7, 1.55, 0.16, 0, 2.15, -6.95, metal);
    addVisualBox(2.42, 1.28, 0.05, 0, 2.16, -6.84, screen);

    // Resupply locker and the separate EXIT threshold.
    addSolidBox(0.72, 1.05, 0.62, 6.85, 1.05, -4.75, metal);
    addVisualBox(0.08, 1.45, 0.08, 6.2, 1.05, -4.75, frame);
    addVisualBox(0.08, 0.48, 0.42, 6.1, 1.1, -4.75, new THREE.MeshStandardMaterial({ color: 0x1c2c39, emissive: 0xb97728, emissiveIntensity: 0.65, metalness: 0.5 }));
    const ring = (color: number, x: number, z: number, radius: number) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.065, 8, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.08, z); group.add(mesh);
    };
    ring(0xf6bd45, 5.6, -4.25, 0.82);
    ring(0x38bdf8, 0, 5.85, 1.15);

    const signCanvas = document.createElement('canvas'); signCanvas.width = 640; signCanvas.height = 160;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10,16,23,0.94)'; ctx.fillRect(0, 0, 640, 160);
      ctx.strokeStyle = '#f6bd45'; ctx.lineWidth = 7; ctx.strokeRect(4, 4, 632, 152);
      ctx.fillStyle = '#f6bd45'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 40px sans-serif';
      ctx.fillText('MAKOLA CREW HIDEOUT', 320, 57);
      ctx.fillStyle = '#f3f0e8'; ctx.font = '28px sans-serif'; ctx.fillText('REST · RESUPPLY · REGROUP', 320, 111);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.45), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas), side: THREE.DoubleSide }));
    sign.position.set(0, 3.05, 7.67); group.add(sign);
    const warm = new THREE.PointLight(0xffbd78, 1.8, 24, 1.7); warm.position.set(-2.6, 3.65, 0.2); group.add(warm);
    const cool = new THREE.PointLight(0x7ab4cf, 1.15, 18, 1.8); cool.position.set(5.5, 3.1, -3.5); group.add(cool);
    const tvGlow = new THREE.PointLight(0x3c9bc2, 0.45, 8, 2); tvGlow.position.set(0, 2.1, -6.2); group.add(tvGlow);
    group.position.copy(origin);
    this.scene.add(group);
    this.safehouseInteriorGroup = group;
  }

  private getSafehousePrompt(position: { x: number; z: number }): string | null {
    if (!this.insideSafehouse) {
      return Math.hypot(position.x - this.safehousePos.x, position.z - this.safehousePos.z) <= 5.2
        ? '[TAB] Enter the Makola crew hideout' : null;
    }
    if (Math.hypot(position.x - this.safehouseExitPos.x, position.z - this.safehouseExitPos.z) <= 3.0) return '[TAB] Exit the crew hideout';
    if (Math.hypot(position.x - this.safehouseRestPos.x, position.z - this.safehouseRestPos.z) <= 2.0) return '[TAB] Rest until morning · Save progress';
    if (Math.hypot(position.x - this.safehouseSupplyPos.x, position.z - this.safehouseSupplyPos.z) <= 2.8) return '[TAB] Resupply and save · GH₵500';
    return null;
  }

  private applyStreetRankUpgrade(previousRespect: number): void {
    const previousRank = getStreetRank(previousRespect);
    const currentRank = getStreetRank(this.respect);
    if (currentRank.name === previousRank.name) return;
    const healthGain = currentRank.healthBonus - previousRank.healthBonus;
    this.maxHealth += healthGain;
    this.health = Math.min(this.maxHealth, this.health + healthGain);
    this.waveBanner = `RANK UP · ${currentRank.name.toUpperCase()}`;
    this.waveBannerTimer = 4.0;
    this.setStatusNote(`Street reputation increased · ${currentRank.name} · Health capacity +${healthGain}`, 4.0);
  }

  private tryUseSafehouse(): boolean {
    if (!this.playerBody || this.activeVehicle || this.vehicleInteraction) return false;
    const p = this.playerBody.translation();
    if (!this.insideSafehouse) {
      if (Math.hypot(p.x - this.safehousePos.x, p.z - this.safehousePos.z) > 5.2) return false;
      this.safehouseReturnPosition.set(p.x, p.y, p.z);
      this.safehouseReturnYaw = this.heroYaw;
      this.insideSafehouse = true;
      this.playerBody.setTranslation({ x: this.safehouseExitPos.x, y: PLAYER_FOOT_OFFSET + 0.02, z: this.safehouseExitPos.z + 1.0 }, true);
      this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.playerVel = { x: 0, y: 0, z: 0 };
      this.heroYaw = Math.PI; this.camYaw = Math.PI; this.camPitch = 0.08;
      this.wantedLevel = 0; this.wantedHeat = 0; this.wantedCooling = false;
      this.retirePoliceChasers();
      this.saveCampaignProfile(); this.audio.playWaveClear();
      this.setStatusNote('Makola crew hideout · You are off the street. Resupply at the locker or return through EXIT.', 3.6);
      this.queueDialogue([{ speaker: 'Slimboy', text: 'Chale, you made it home. Drop your bag and catch your breath.', color: '#f59e0b', duration: 3.4 }]);
      this.emitHud(); return true;
    }

    const exitDistance = Math.hypot(p.x - this.safehouseExitPos.x, p.z - this.safehouseExitPos.z);
    if (exitDistance <= 3.0) {
      this.insideSafehouse = false;
      this.playerBody.setTranslation({ x: this.safehouseReturnPosition.x, y: Math.max(PLAYER_FOOT_OFFSET, this.safehouseReturnPosition.y), z: this.safehouseReturnPosition.z }, true);
      this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.playerVel = { x: 0, y: 0, z: 0 };
      this.heroYaw = this.safehouseReturnYaw; this.camYaw = this.safehouseReturnYaw + Math.PI;
      this.saveCampaignProfile();
      this.setStatusNote('Back on the streets · Keep your head down, Bruce.', 2.4);
      this.emitHud(); return true;
    }

    const restDistance = Math.hypot(p.x - this.safehouseRestPos.x, p.z - this.safehouseRestPos.z);
    if (restDistance <= 2.0) {
      const hoursSlept = getHoursUntilMorning(this.clockHours);
      this.businessWorldHours = sanitizeBusinessWorldHours(this.businessWorldHours + hoursSlept);
      this.clockHours = 7;
      this.timeOfDay = getAmbientTimeBand(this.clockHours);
      this.blackoutBlend = 0;
      this.health = Math.min(this.maxHealth, this.health + 35);
      this.stamina = 100;
      this.isSprinting = false;
      this.saveCampaignProfile();
      this.audio.playWaveClear();
      this.setStatusNote(`Crew rest · ${hoursSlept.toFixed(1)} hours passed · 07:00 · Health and stamina recovered`, 3.4);
      this.queueDialogue([{ speaker: 'Slimboy', text: 'Morning, Bruce. The city is moving again. We should be too.', color: '#f59e0b', duration: 3.2 }]);
      this.emitHud();
      return true;
    }

    const supplyDistance = Math.hypot(p.x - this.safehouseSupplyPos.x, p.z - this.safehouseSupplyPos.z);
    if (supplyDistance <= 2.8) {
      const serviceCost = 500;
      if (this.cash < serviceCost) { this.setStatusNote('Supply locker · GH₵500 needed for health and ammunition', 2.4); return true; }
      this.cash -= serviceCost; this.health = this.maxHealth; this.stamina = 100;
      this.weaponAmmo = WEAPON_DEFS.map((weapon) => weapon.magSize);
      this.weaponReserve = WEAPON_DEFS.map((weapon) => weapon.maxReserve);
      this.reloading = false; this.reloadTimer = 0;
      const previousRespect = this.respect; this.respect += 2; this.applyStreetRankUpgrade(previousRespect);
      this.saveCampaignProfile(); this.audio.playWaveClear();
      this.setStatusNote('Crew hideout · Health and ammo restored · GH₵500 spent · Respect +2', 2.8);
      this.queueDialogue([{ speaker: 'Slimboy', text: 'Take a breather, Bruce. We kept this corner safe for a reason.', color: '#f59e0b', duration: 3.2 }]);
      this.emitHud(); return true;
    }
    this.setStatusNote('Use the marked EXIT or the supply locker inside the hideout', 2.4);
    return true;
  }

  private tryPickupFlashDrive(): boolean {
    const openingDrive = this.missionStage === 'recover_drive';
    const campaignRecovery = this.missionStage === 'campaign_recover';
    if (!this.flashDriveActive || (!openingDrive && !campaignRecovery) || !this.playerBody) return false;
    const p = this.playerBody.translation();
    const dist = Math.hypot(p.x - this.flashDrivePos.x, p.z - this.flashDrivePos.z);
    if (dist > 3.2) return false;

    this.flashDriveActive = false;
    if (this.flashDriveGroup) this.flashDriveGroup.visible = false;
    if (campaignRecovery) {
      if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
      this.score += 500;
      this.audio.playWaveClear();
      this.completeCampaignMission();
      return true;
    }
    this.missionStage = 'boss_raxen';
    this.health = Math.min(this.maxHealth, this.health + 35);
    this.score += 400;
    this.audio.playWaveClear();
    this.waveBanner = 'Commander Raxen';
    this.waveBannerTimer = 2.4;
    this.queueDialogue([
      { speaker: 'Agovi', text: 'Project Eclipse... Vortan Kade is behind the blackouts.', color: '#38bdf8', duration: 3.6 },
      { speaker: 'Commander Raxen', text: 'Drop the drive! Black Crown owns Accra now.', color: '#ef4444', duration: 3.6 },
    ]);
    this.spawnBossRaxenWave();
    this.emitHud();
    return true;
  }

  private spawnBossRaxenWave(): void {
    this.clearEnemies();
    const R = this.rapier;
    // Spawn Commander Raxen at north market lane + 3 Black Crown guards
    const roster = [
      { id: 99, x: 0, y: 1.5, z: -17, patrol: [[0, -17], [-6, -15], [6, -15]] as Array<[number, number]>, isBoss: true },
      { id: 10, x: -9, y: 1.5, z: -11, patrol: [[-9, -11], [-4, -8]] as Array<[number, number]>, isBoss: false },
      { id: 11, x: 9, y: 1.5, z: -11, patrol: [[9, -11], [4, -8]] as Array<[number, number]>, isBoss: false },
      { id: 12, x: 0, y: 1.5, z: -8, patrol: [[-3, -8], [3, -8]] as Array<[number, number]>, isBoss: false },
    ];

    roster.forEach((sp, i) => {
      const halfH = sp.isBoss ? ENEMY_HALF_H * 1.1 : ENEMY_HALF_H;
      const rad = sp.isBoss ? ENEMY_RADIUS * 1.12 : ENEMY_RADIUS;
      const bodyDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(sp.x, sp.y, sp.z)
        .lockRotations()
        .setLinearDamping(1.5);
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = R.ColliderDesc.capsule(halfH, rad)
        .setFriction(0.6)
        .setRestitution(0)
        .setCollisionGroups(ENEMY_GROUPS);
      const collider = this.world.createCollider(colDesc, body);

      const rig = createEnemyVisualRig(this.glbRegistry, this.textures, i, sp.isBoss);
      rig.root.position.set(sp.x, sp.y - (halfH + rad), sp.z);
      this.scene.add(rig.root);
      this.scene.add(rig.telegraphLine);

      const maxHp = sp.isBoss ? 18 : 3;
      const entity: EnemyEntity = {
        id: sp.id,
        spawn: { id: sp.id, x: sp.x, y: sp.y, z: sp.z, patrol: sp.patrol },
        body,
        collider,
        rig,
        hp: maxHp,
        maxHp,
        patrolIdx: 0,
        fireCooldown: sp.isBoss ? 0.9 : 1.4 + Math.random() * 1.1,
        windupTimer: 0,
        windupDuration: sp.isBoss ? 0.48 : 0.62,
        recoil: 0,
        hitFlashTimer: 0,
        alerted: true,
        alive: true,
        bodyRemoved: false,
        isBoss: sp.isBoss,
        aimDir: new THREE.Vector3(0, 0, 1),
      };
      this.enemies.push(entity);
      this.enemyMapByCollider.set(collider.handle, entity);
    });
  }

  public continueSavedCampaign(): void {
    let unlockedMission = 1;
    let hasSavedProfile = false;
    let savedCash = 2500;
    let savedRespect = 0;
    let savedTerritories: string[] = [];
    let savedHeroId: HeroId | null = null;
    let savedWeaponIndex: number | null = null;
    let savedWeaponAmmo: number[] | null = null;
    let savedWeaponReserve: number[] | null = null;
    let savedWeaponSkillXp: number[] | null = null;
    let savedBusinesses = new Set<string>();
    let savedBusinessLevels = new Map<string, number>();
    let savedBusinessWorldHours = 0;
    let savedBusinessPaidThroughDay = 0;
    let savedStreetRaceRecords: Record<string, number> = {};
    let savedGarageTuning: Partial<Record<VehicleKind, number>> = {};
    let savedPlayerPosition: { x: number; z: number } | null = null;
    let savedWasDriving = false;
    let savedVehicle: ReturnType<typeof sanitizeSavedVehicleProfile> = null;
    try {
      const raw = localStorage.getItem(CAMPAIGN_SAVE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { unlockedMission?: number; cash?: number; respect?: number; territories?: string[]; heroId?: string; weaponIndex?: number; weaponAmmo?: number[]; weaponReserve?: number[]; weaponSkillXp?: number[]; businesses?: unknown; businessLevels?: unknown; businessWorldHours?: number; businessPaidThroughDay?: number; streetRaceRecords?: unknown; vehicleGarageTuning?: unknown; playerPosition?: unknown; playerWasDriving?: boolean; vehicle?: unknown };
        hasSavedProfile = true;
        if (Number.isFinite(saved.unlockedMission)) {
          unlockedMission = Math.max(1, Math.min(CAMPAIGN_MISSIONS.length, Math.floor(saved.unlockedMission!)));
        }
        if (Number.isFinite(saved.cash)) savedCash = Math.max(0, Math.floor(saved.cash!));
        if (Number.isFinite(saved.respect)) savedRespect = Math.max(0, Math.floor(saved.respect!));
        if (Array.isArray(saved.territories)) {
          savedTerritories = saved.territories.filter((value) => CAMPAIGN_TERRITORIES.some((territory) => territory === value));
        }
        if (HERO_DEFS.some((hero) => hero.id === saved.heroId)) savedHeroId = saved.heroId as HeroId;
        if (Number.isInteger(saved.weaponIndex)) savedWeaponIndex = Math.max(0, Math.min(WEAPON_DEFS.length - 1, saved.weaponIndex!));
        if (Array.isArray(saved.weaponAmmo)) savedWeaponAmmo = saved.weaponAmmo;
        if (Array.isArray(saved.weaponReserve)) savedWeaponReserve = saved.weaponReserve;
        if (Array.isArray(saved.weaponSkillXp)) savedWeaponSkillXp = saved.weaponSkillXp;
        savedBusinesses = sanitizeOwnedBusinesses(saved.businesses);
        savedBusinessLevels = sanitizeBusinessLevels(saved.businessLevels, savedBusinesses);
        savedBusinessWorldHours = sanitizeBusinessWorldHours(saved.businessWorldHours);
        if (Number.isFinite(saved.businessPaidThroughDay)) savedBusinessPaidThroughDay = Math.max(0, Math.floor(saved.businessPaidThroughDay!));
        savedStreetRaceRecords = sanitizeStreetRaceRecords(saved.streetRaceRecords);
        savedGarageTuning = sanitizeGarageTuning(saved.vehicleGarageTuning);
        savedPlayerPosition = sanitizeSavedPlayerPosition(saved.playerPosition);
        savedVehicle = sanitizeSavedVehicleProfile(saved.vehicle);
        // Backward compatibility: historical saves stored the car's position as
        // the player's position whenever a vehicle was occupied.
        savedWasDriving = typeof saved.playerWasDriving === 'boolean'
          ? saved.playerWasDriving
          : Boolean(savedVehicle);
      }
    } catch {
      unlockedMission = 1;
    }

    if (unlockedMission === 1 && !hasSavedProfile) {
      this.startGame();
      return;
    }

    this.audio.unlock();
    this.audio.setPaused(false);
    this.resetRunState();
    if (savedVehicle) {
      let vehicle = this.vehicles.find((candidate) => !candidate.isTraffic && candidate.kind === savedVehicle!.kind && !candidate.destroyed);
      if (!vehicle) {
        vehicle = createVehicleEntity(this.nextVehicleId++, savedVehicle.kind, savedVehicle.x, 0, savedVehicle.z, savedVehicle.yaw, this.textures.contactShadow, this.worldAssets);
        this.scene.add(vehicle.root);
        this.vehicles.push(vehicle);
      }
      vehicle.pos.set(savedVehicle.x, vehicle.pos.y, savedVehicle.z);
      vehicle.vel.set(0, 0, 0);
      vehicle.yaw = savedVehicle.yaw;
      vehicle.root.position.copy(vehicle.pos);
      vehicle.root.rotation.y = vehicle.yaw;
      vehicle.hp = Math.min(vehicle.handling.maxHp * getGarageTuningStats(savedVehicle.tuningLevel).armourMultiplier, savedVehicle.hp);
      vehicle.tuningLevel = savedVehicle.tuningLevel;
      vehicle.poppedTires = savedVehicle.poppedTires;
      vehicle.engineFire = false;
      vehicle.destroyed = false;
      vehicle.isTraffic = false;
      vehicle.isPoliceChaser = false;
      this.garageTuning[vehicle.kind] = savedVehicle.tuningLevel;
      this.lastDrivenVehicleId = vehicle.id;
    }
    const restorePosition = getSavedPlayerRestorePosition(savedPlayerPosition, savedVehicle, savedWasDriving);
    if (restorePosition && this.playerBody) {
      const current = this.playerBody.translation();
      this.playerBody.setTranslation({ x: restorePosition.x, y: current.y, z: restorePosition.z }, true);
      this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    if (savedHeroId) this.heroIndex = HERO_DEFS.findIndex((hero) => hero.id === savedHeroId);
    this.cash = savedCash;
    this.respect = savedRespect;
    this.maxHealth = this.getActiveHero().maxHealth + getStreetRank(this.respect).healthBonus;
    this.health = this.maxHealth;
    if (savedWeaponAmmo) this.weaponAmmo = WEAPON_DEFS.map((weapon, index) => Number.isFinite(savedWeaponAmmo?.[index]) ? Math.max(0, Math.min(weapon.magSize, Math.floor(savedWeaponAmmo![index]))) : weapon.magSize);
    if (savedWeaponReserve) this.weaponReserve = WEAPON_DEFS.map((weapon, index) => Number.isFinite(savedWeaponReserve?.[index]) ? Math.max(0, Math.min(weapon.maxReserve, Math.floor(savedWeaponReserve![index]))) : weapon.maxReserve);
    if (savedWeaponIndex !== null) this.weaponIndex = savedWeaponIndex;
    if (savedWeaponSkillXp) this.weaponSkillXp = WEAPON_DEFS.map((_, index) => Number.isFinite(savedWeaponSkillXp?.[index]) ? Math.max(0, Math.min(500, savedWeaponSkillXp![index])) : 0);
    this.heroRig?.applyHeroLook(this.getActiveHero());
    this.reclaimedTerritories.clear();
    savedTerritories.forEach((territory) => this.reclaimedTerritories.add(territory));
    for (const site of GHANA_TERRITORY_WAR_SITES) this.updateTerritoryWarMarker(site.territory);
    this.ownedBusinesses = new Set(savedBusinesses);
    this.businessLevels = new Map(savedBusinessLevels);
    this.businessWorldHours = savedBusinessWorldHours;
    this.businessPaidThroughDay = Math.min(savedBusinessPaidThroughDay, Math.floor(savedBusinessWorldHours / 24));
    this.streetRaceRecords = { ...savedStreetRaceRecords };
    this.garageTuning = { ...savedGarageTuning };
    for (const business of GHANA_BUSINESSES) this.updateBusinessMarker(business.id);
    this.campaignMissionIndex = unlockedMission - 1;
    const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
    if (!mission || !this.playerBody) {
      this.campaignMissionIndex = 0;
      this.startGame();
      return;
    }

    // Resume from the Accra safe start and drive to the saved chapter. Do not teleport
    // the player across the country; the highways are part of the campaign.
    this.missionStage = 'campaign_travel';
    this.weaponsDrawn = false;
    this.naaDedeFleeDone = true;
    if (this.naaDedeActor) this.naaDedeActor.root.visible = false;
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.set(mission.spawn.x, 0, mission.spawn.z);
    }
    this.timeOfDay = 'afternoon';
    this.clockHours = 14;
    this.blackoutBlend = 0;
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.activeDialogueOnComplete = undefined;
    this.dialogueTimer = 0;
    this.queueDialogue([
      { speaker: 'Bruce', text: `We have unfinished business in ${mission.location}. Let’s get there.`, color: '#f6bd45', duration: 3.8 },
    ], true);
    this.waveBanner = `RESUMING · MISSION ${String(unlockedMission).padStart(2, '0')}`;
    this.waveBannerTimer = 3;
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.requestLockSafe();
    this.emitHud();
  }

  public advanceCampaign(): void {
    if (this.missionStage !== 'mission_complete' || this.campaignFinished) return;
    const nextIndex = this.campaignMissionIndex + 1;
    const mission = CAMPAIGN_MISSIONS[nextIndex];
    if (!mission || !this.playerBody) return;

    // Optional activities can be started from the mission-complete screen.
    // They must not leak into the next story chapter or compete for its marker.
    const activityState = cancelActivitiesForCampaignAdvance({
      taxiJobActive: this.taxiJobActive,
      courierJobActive: this.courierJobActive,
      streetRaceActive: this.streetRaceActive,
      territoryWarActive: this.territoryWarActive,
    });
    this.taxiJobActive = activityState.taxiJobActive;
    this.courierJobActive = activityState.courierJobActive;
    this.streetRaceActive = activityState.streetRaceActive;
    this.streetRaceRoute = null;
    this.territoryWarActive = activityState.territoryWarActive;
    this.territoryWarSite = null;
    this.territoryWarWave = 0;
    this.territoryWarTimer = 0;

    this.campaignMissionIndex = nextIndex;
    this.campaignCheckpointIndex = 0;
    this.campaignTimerStarted = false;
    this.missionStage = 'campaign_travel';
    this.weaponsDrawn = false;
    this.storyPrompt = null;
    this.flashDriveActive = false;
    this.driveNearby = false;
    if (this.flashDriveGroup) this.flashDriveGroup.visible = false;
    if (this.storyBeaconGroup) this.storyBeaconGroup.visible = false;
    if (this.naaDedeActor) this.naaDedeActor.root.visible = false;
    if (this.campaignMarkerGroup) {
      this.campaignMarkerGroup.visible = true;
      this.campaignMarkerGroup.position.set(mission.spawn.x, 0, mission.spawn.z);
    }
    this.naaDedeFleeing = false;
    this.naaDedeFleeDone = true;
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.activeDialogueOnComplete = undefined;
    this.dialogueTimer = 0;
    this.clearProjectiles();
    this.clearEnemies();
    this.ragdolls.clearAll();

    this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.playerVel = { x: 0, y: 0, z: 0 };
    this.actualSpeed = 0;
    this.heroYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.08;
    this.health = Math.min(this.maxHealth, this.health + 35);
    this.weaponAmmo = WEAPON_DEFS.map((w, i) => Math.min(w.magSize, this.weaponAmmo[i] + Math.ceil(w.magSize * 0.6)));
    this.reloading = false;
    this.reloadTimer = 0;
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedCooling = false;
    this.timeOfDay = 'afternoon';
    this.clockHours = 14;
    this.blackoutBlend = 0;

    this.waveBanner = `ACT ${mission.actNumber} · ${mission.actTitle.toUpperCase()} — ${mission.title.toUpperCase()}`;
    this.waveBannerTimer = 3.5;
    this.queueDialogue([
      { speaker: 'Bruce', text: `Next stop: ${mission.location}. Let’s move.`, color: '#f6bd45', duration: 3.8 },
    ], true);
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.requestLockSafe();
    this.emitHud();
  }

  public startEndless(): void {
    this.audio.unlock();
    this.missionStage = 'endless';
    this.weaponsDrawn = true;
    this.flashDriveActive = false;
    if (this.flashDriveGroup) this.flashDriveGroup.visible = false;
    if (this.storyBeaconGroup) this.storyBeaconGroup.visible = false;
    if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
    this.phase = 'playing';
    this.spawnWave(2, false);
    this.health = this.maxHealth;
    this.requestLockSafe();
    this.emitHud();
  }

  private respawnEnemyVisuals(): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const oldRoot = e.rig.root;
      const oldLine = e.rig.telegraphLine;
      const pos = oldRoot.position.clone();
      const rotY = oldRoot.rotation.y;
      this.scene.remove(oldRoot);
      this.scene.remove(oldLine);
      e.rig = createEnemyVisualRig(this.glbRegistry, this.textures, e.id, Boolean(e.isBoss));
      e.rig.root.position.copy(pos);
      e.rig.root.rotation.y = rotY;
      this.scene.add(e.rig.root);
      this.scene.add(e.rig.telegraphLine);
    }
  }

  private clearEnemies(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
      this.scene.remove(e.rig.telegraphLine);
      this.enemyMapByCollider.delete(e.collider.handle);
      if (!e.bodyRemoved) {
        e.bodyRemoved = true;
        if (this.world.bodies.contains(e.body.handle)) {
          this.world.removeRigidBody(e.body);
        }
      }
    }
    this.enemies = [];
    this.enemyMapByCollider.clear();
  }

  private spawnWave(
    waveNum: number,
    silent = false,
    anchor?: { x: number; z: number },
    spawnCount?: number,
    healthOverride?: number,
    bossName?: string
  ): void {
    this.clearEnemies();
    this.wave = waveNum;
    const count = Math.min(ENEMY_SPAWNS.length, spawnCount ?? (4 + Math.min(3, waveNum)));
    const R = this.rapier;

    for (let i = 0; i < count; i++) {
      const baseSpawn = ENEMY_SPAWNS[i];
      const sp = anchor
        ? {
            ...baseSpawn,
            x: anchor.x + baseSpawn.x * 0.72,
            z: anchor.z + baseSpawn.z * 0.72,
            patrol: baseSpawn.patrol.map(([x, z]) => [anchor.x + x * 0.72, anchor.z + z * 0.72] as [number, number]),
          }
        : baseSpawn;
      const isBoss = Boolean(bossName) && i === 0;
      const halfH = isBoss ? ENEMY_HALF_H * 1.1 : ENEMY_HALF_H;
      const radius = isBoss ? ENEMY_RADIUS * 1.12 : ENEMY_RADIUS;
      const bodyDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(sp.x, sp.y, sp.z)
        .lockRotations()
        .setLinearDamping(1.5);
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = R.ColliderDesc.capsule(halfH, radius)
        .setFriction(0.6)
        .setRestitution(0)
        .setCollisionGroups(ENEMY_GROUPS);
      const collider = this.world.createCollider(colDesc, body);

      const rig = createEnemyVisualRig(this.glbRegistry, this.textures, i, isBoss);
      rig.root.position.set(sp.x, sp.y - (halfH + radius), sp.z);
      this.scene.add(rig.root);
      this.scene.add(rig.telegraphLine);

      const normalHp = healthOverride ?? (3 + Math.floor((waveNum - 1) / 2));
      const maxHp = isBoss ? Math.max(18, normalHp * 4) : normalHp;
      const entity: EnemyEntity = {
        id: sp.id,
        spawn: sp,
        body,
        collider,
        rig,
        hp: maxHp,
        maxHp,
        patrolIdx: 0,
        fireCooldown: isBoss ? 0.88 : 1.2 + Math.random() * 1.4,
        windupTimer: 0,
        windupDuration: isBoss ? 0.48 : 0.62,
        recoil: 0,
        hitFlashTimer: 0,
        alerted: false,
        alive: true,
        bodyRemoved: false,
        isBoss,
        bossName: isBoss ? bossName : undefined,
        aimDir: new THREE.Vector3(0, 0, 1),
      };
      this.enemies.push(entity);
      this.enemyMapByCollider.set(collider.handle, entity);
    }

    if (!silent) {
      this.waveBanner = `Wave ${waveNum}`;
      this.waveBannerTimer = 2.0;
      this.audio.playWaveClear();
    }
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    try {
      window.speechSynthesis?.getVoices?.();
    } catch {
      // ignore
    }
    this.resetRunState();
    this.lastTime = performance.now();
    this.phase = 'playing';
    this.requestLockSafe();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.mapOpen = false;
      this.audio.unlock();
      this.audio.setPaused(false);
      this.lastTime = performance.now();
      this.phase = 'playing';
      this.requestLockSafe();
      this.emitHud();
    }
  }

  /** Return to the title without discarding the current campaign save. */
  public returnToTitle(): void {
    if (this.phase === 'loading' || this.phase === 'title') return;
    this.saveCampaignProfile();
    this.phase = 'title';
    this.mapOpen = false;
    this.held.clear();
    this.pointerDown = false;
    this.fireKeyHeld = false;
    this.aimKeyHeld = false;
    this.lookBehindHeld = false;
    this.weaponWheelOpen = false;
    this.audio.setSlowMo(false);
    this.audio.setPaused(true);
    this.audio.setEngineLoop(false, 0);
    this.voiceBank.stop();
    this.audio.stopVoiceAudio();
    this.exitPointerLockSafe();
    this.emitHud();
  }

  public unlockPointer(): void {
    this.exitPointerLockSafe();
  }

  public toggleWorldMap(): void {
    if (this.phase === 'title' || this.phase === 'loading' || this.phase === 'gameover') return;
    if (this.mapOpen) {
      this.mapOpen = false;
      if (this.phase === 'paused') this.resumeGame();
      else this.emitHud();
      return;
    }
    this.mapOpen = true;
    if (this.phase === 'playing') this.pauseGame();
    else this.emitHud();
  }

  private saveCampaignProfile(): void {
    if (!shouldPersistCampaignProfile(this.phase, this.missionStage)) return;
    try {
      const unlockedMission = Math.max(1, Math.min(
        CAMPAIGN_MISSIONS.length,
        this.campaignMissionIndex + (this.missionStage === 'mission_complete' ? 2 : 1),
      ));
      const savedVehicleEntity = this.activeVehicle && !this.activeVehicle.destroyed
        ? this.activeVehicle
        : this.vehicles.find((vehicle) => vehicle.id === this.lastDrivenVehicleId && !vehicle.destroyed) ?? null;
      const savePosition = this.activeVehicle?.pos ?? (this.insideSafehouse ? this.safehouseReturnPosition : this.playerBody?.translation());
      localStorage.setItem(CAMPAIGN_SAVE_KEY, JSON.stringify({
        playerPosition: savePosition ? { x: savePosition.x, z: savePosition.z } : null,
        playerWasDriving: Boolean(this.activeVehicle && !this.activeVehicle.destroyed),
        vehicle: savedVehicleEntity ? { kind: savedVehicleEntity.kind, x: savedVehicleEntity.pos.x, z: savedVehicleEntity.pos.z, yaw: savedVehicleEntity.yaw, hp: savedVehicleEntity.hp, tuningLevel: savedVehicleEntity.tuningLevel, poppedTires: savedVehicleEntity.poppedTires } : null,
        unlockedMission,
        completed: this.campaignFinished,
        cash: this.cash,
        respect: this.respect,
        territories: Array.from(this.reclaimedTerritories),
        heroId: this.getActiveHero().id,
        weaponIndex: this.weaponIndex,
        weaponAmmo: [...this.weaponAmmo],
        weaponReserve: [...this.weaponReserve],
        weaponSkillXp: [...this.weaponSkillXp],
        businesses: [...this.ownedBusinesses],
        businessLevels: Object.fromEntries(this.businessLevels),
        businessWorldHours: this.businessWorldHours,
        businessPaidThroughDay: this.businessPaidThroughDay,
        streetRaceRecords: this.streetRaceRecords,
        vehicleGarageTuning: this.garageTuning,
        savedAt: Date.now(),
      }));
    } catch {
      // The current session remains playable when browser storage is unavailable.
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.saveCampaignProfile();
      this.phase = 'paused';
      this.held.clear();
      this.pointerDown = false;
      this.fireKeyHeld = false;
      this.aimKeyHeld = false;
      this.lookBehindHeld = false;
      this.weaponWheelOpen = false;
      this.audio.setSlowMo(false);
      // Speech synthesis and scanner static are not governed by the ambience pause mix.
      this.voiceBank.stop();
      this.audio.stopVoiceAudio();
      this.audio.setPaused(true);
      this.audio.setEngineLoop(false, 0);
      this.exitPointerLockSafe();
      this.emitHud();
    }
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetRunState();
    this.phase = 'playing';
    this.requestLockSafe();
    this.emitHud();
  }

  public respawnWave(): void {
    this.audio.unlock();
    this.ragdolls.clearAll();
    this.clearProjectiles();
    this.spawnWave(this.wave, false);
    this.health = this.maxHealth;
    this.weaponAmmo = WEAPON_DEFS.map((w) => w.magSize);
    this.reloading = false;
    this.emitHud();
  }

  public setConfig(next: MovementConfig): void {
    this.config = { ...next };
  }

  public resetConfig(): MovementConfig {
    this.config = { ...DEFAULT_MOVEMENT_CONFIG };
    return { ...this.config };
  }

  public toggleMute(): boolean {
    const m = this.audio.toggleMute();
    this.emitHud();
    return m;
  }

  private resetRunState(): void {
    this.health = this.maxHealth;
    this.weaponIndex = 4; // AK-47 Carbine default
    this.weaponAmmo = WEAPON_DEFS.map((w) => w.magSize);
    this.weaponReserve = WEAPON_DEFS.map((w) => w.maxReserve);
    this.weaponWheelOpen = false;
    this.sniperScoped = false;
    this.lockedEnemyId = null;
    this.audio.setSlowMo(false);
    this.phase4Vfx?.clearProjectiles();
    this.reloading = false;
    this.reloadTimer = 0;
    this.stamina = 100;
    this.isSprinting = false;
    this.isWalking = false;
    this.isCrouching = false;
    this.isAiming = false;
    this.aimKeyHeld = false;
    this.fireKeyHeld = false;
    this.lookBehindHeld = false;
    this.isRolling = false;
    this.rollProgress = 0;
    this.rollCooldown = 0;
    this.isVaulting = false;
    this.vaultProgress = 0;
    this.stopTimer = 0;
    this.landTimer = 0;
    this.landIntensity = 0;
    this.aimingTimer = 0;
    this.stridePhase = 0;
    this.lastStepIndex = 0;
    this.actualSpeed = 0;
    this.heroYaw = Math.PI;
    this.heroTurnRate = 0;
    this.score = 0;
    this.cash = 2500;
    this.respect = 0;
    this.kills = 0;
    this.rollKills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.damageFlash = 0;
    this.hitMarker = 0;
    this.statusNote = null;
    this.statusNoteTimer = 0;
    this.waveClearDelay = 0;
    this.camYaw = 0;
    this.camPitch = 0.08;
    this.cameraZoomOffset = 0;
    this.activeAnim = 'idle';
    this.playerVel = { x: 0, y: 0, z: 0 };
    this.lastAppliedVelY = 0;
    this.grounded = false;
    this.jumpsRemaining = 2;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    if (this.playerBody) {
      this.playerBody.setTranslation(PLAYER_SPAWN, true);
      this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.specialActiveTimer = 0;
    this.specialCooldownTimer = 0;
    this.overrideJamTimer = 0;
    this.campaignMissionIndex = 0;
    this.campaignCheckpointIndex = 0;
    this.campaignTimerRemaining = null;
    this.campaignTimerStarted = false;
    this.insideSafehouse = false;
    this.safehouseReturnPosition.set(this.safehousePos.x, PLAYER_FOOT_OFFSET, this.safehousePos.z);
    this.safehouseReturnYaw = Math.PI;
    this.taxiJobActive = false;
    this.streetRaceActive = false;
    this.streetRaceRoute = null;
    this.streetRaceCheckpointIndex = 0;
    this.streetRaceTimer = 0;
    this.taxiJobTimer = 0;
    this.courierJobActive = false;
    this.courierJobTimer = 0;
    this.taxiJobReward = 0;
    this.taxiJobLabel = '';
    this.campaignFinished = false;
    this.reclaimedTerritories.clear();
    this.territoryWarActive = false;
    this.territoryWarSite = null;
    this.territoryWarWave = 0;
    this.territoryWarTimer = 0;
    for (const site of GHANA_TERRITORY_WAR_SITES) this.updateTerritoryWarMarker(site.territory);
    this.ownedBusinesses.clear();
    this.businessLevels.clear();
    this.businessWorldHours = 0;
    this.businessPaidThroughDay = 0;
    for (const business of GHANA_BUSINESSES) this.updateBusinessMarker(business.id);
    this.mapOpen = false;
    this.missionStage = 'intro_hangout';
    this.weaponsDrawn = false;
    this.blackoutDropTimer = 0;
    this.naaDedeTalkStarted = false;
    this.naaDedeFleeing = false;
    this.naaDedeFleeDone = false;
    this.naaDedePos.set(-0.2, 0, 9.0);
    this.storyPrompt = null;
    this.flashDriveActive = false;
    this.driveNearby = false;
    if (this.flashDriveGroup) this.flashDriveGroup.visible = false;
    if (this.storyBeaconGroup) this.storyBeaconGroup.visible = false;
    if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.activeDialogueOnComplete = undefined;
    this.dialogueTimer = 0;
    this.maxHealth = this.getActiveHero().maxHealth + getStreetRank(this.respect).healthBonus;
    this.health = this.maxHealth;
    this.heroRig?.applyHeroLook(this.getActiveHero());

    this.ragdolls.clearAll();
    this.clearProjectiles();
    this.clearEnemies();
    this.restoreBrokenCrates();
    resetDestructibleProps(this.destructibleStreetProps);
    this.resetVehicles();
    this.spawnStoryCast();
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedCooling = false;
    this.activeNpcTree = null;
    this.activeNpcReplyText = null;
    this.activeNpcReplyTimer = 0;
    this.npcAwaitingChoice = false;
    this.trafficPanicTimer = 0;
    this.voiceBank.stop();
    this.policeSpawnTimer = 0;
    this.timeOfDay = 'sunset';
    this.clockHours = 17.5;
    this.combat = createCombatState();
    this.waveBanner = 'ACT I · THE RETURN';
    this.waveBannerTimer = 3.2;
    this.queueDialogue([
      { speaker: 'Kweku Storm', text: 'Ei. Bruce actually came back. I was beginning to think Accra had forgotten you.', color: '#ef4444', duration: 3.0 },
      { speaker: 'Agovi', text: 'Accra has changed. Black Crown is buying streets with money nobody can explain.', color: '#38bdf8', duration: 3.2 },
      { speaker: 'Slimboy', text: 'I kept this crew together while you were away. Don’t think that means nothing happened, chale.', color: '#f59e0b', duration: 3.3 },
      {
        speaker: 'Bruce',
        text: 'I came back for my family and my home. Nobody gets to sell this city from under us.',
        color: '#f6bd45',
        duration: 3.4,
        onComplete: () => this.beginNaaDedeWarning(),
      },
    ], true);
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
  }

  private requestLockSafe(): void {
    try {
      const c = this.renderer?.domElement;
      if (c && c.requestPointerLock && document.pointerLockElement !== c) {
        const res = c.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // gracefully ignore in sandboxed iframes
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    // Allow typing/interacting cleanly inside input sliders or textareas
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'Tab' ||
      code === 'AltLeft' ||
      code === 'AltRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (code === 'Escape') {
      if (this.weaponWheelOpen) {
        this.setWeaponWheelOpen(false);
        return;
      }
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (code === 'KeyM') {
      this.toggleWorldMap();
      return;
    }
    if (this.phase !== 'playing') return;
    if (this.vehicleInteraction) return;

    if (!this.held.has(code)) {
      // Enter / Exit Vehicle (works on foot AND while driving/flying!)
      if (code === 'KeyF' || code === 'Enter') {
        if (this.activeVehicle) {
          this.exitVehicle();
        } else if (!this.enterNearestVehicle()) {
          this.setStatusNote('No vehicle nearby', 1.4);
        }
        this.held.add(code);
        return;
      }
      // Phase 5 Negative dialogue reply (N) OR Time-of-day cycle (afternoon / sunset / night / dumsor)
      if (code === 'KeyN') {
        if (this.npcAwaitingChoice) {
          this.respondToNpcDialogue(false);
        } else {
          this.cycleTimeOfDay();
        }
        this.held.add(code);
        return;
      }
      // Horn / Police Siren toggle
      if (code === 'KeyT') {
        this.startTaxiJob();
        this.held.add(code);
        return;
      }
      if (code === 'KeyO') {
        this.startCourierJob();
        this.held.add(code);
        return;
      }
      if (code === 'KeyP') {
        this.tryPurchaseNearestBusiness();
        this.held.add(code);
        return;
      }
      if (code === 'KeyI') {
        this.startStreetRace();
        this.held.add(code);
        return;
      }
      if (code === 'KeyH' || code === 'CapsLock') {
        if (this.activeVehicle) {
          this.audio.playHorn();
          if (this.activeVehicle.kind === 'police') {
            this.activeVehicle.sirenOn = !this.activeVehicle.sirenOn;
            this.setStatusNote(this.activeVehicle.sirenOn ? 'Siren ON' : 'Siren OFF', 1.0);
          }
        } else {
          this.setStatusNote('Squad holding position', 1.4);
        }
        this.held.add(code);
        return;
      }
      // Cycle radio station while in vehicle, otherwise reload on foot
      if (code === 'KeyR') {
        if (this.activeVehicle) {
          this.cycleRadio();
        } else {
          this.startReload();
        }
        this.held.add(code);
        return;
      }
      // Change Camera preset
      if (code === 'KeyV') {
        this.cameraMode =
          this.cameraMode === 'close' ? 'standard' : this.cameraMode === 'standard' ? 'far' : 'close';
        this.setStatusNote(`Camera: ${this.cameraMode}`, 1.1);
      }
      // Fire / Attack (hold Left Ctrl or Left Mouse — works on foot AND drive-by!)
      if (code === 'ControlLeft') {
        this.audio.unlock();
        this.fireKeyHeld = true;
        this.aimingTimer = 0.5;
        this.tryShoot();
      }
      // Switch weapons: hold Q for GTA SA Radial Weapon Wheel, E to quick-cycle, 1-8 direct slots
      if (code === 'KeyQ' && !this.activeVehicle) {
        this.setWeaponWheelOpen(true);
      }
      if (code === 'KeyE' && !this.activeVehicle) this.cycleWeapon(1);
      if (code === 'Digit1') this.selectWeapon(0);
      if (code === 'Digit2') this.selectWeapon(1);
      if (code === 'Digit3') this.selectWeapon(2);
      if (code === 'Digit4') this.selectWeapon(3);
      if (code === 'Digit5') this.selectWeapon(4);
      if (code === 'Digit6') this.selectWeapon(5);
      if (code === 'Digit7') this.selectWeapon(6);
      if (code === 'Digit8') this.selectWeapon(7);
      // Hero Switching (F1 / F2 / F3) & Hero Special Ability (B)
      if (code === 'F1') { e.preventDefault(); this.selectHero('bruce'); }
      if (code === 'F2') { e.preventDefault(); this.selectHero('slimboy'); }
      if (code === 'F3') { e.preventDefault(); this.selectHero('agovi'); }
      if (code === 'F4') { e.preventDefault(); this.selectHero('kweku'); }
      if (code === 'KeyB') this.activateSpecial();
      if (code === 'Tab') {
        const playerPosition = this.playerBody?.translation();
        const safehouseInteraction = this.insideSafehouse ||
          (!this.activeVehicle && playerPosition !== undefined && Boolean(this.getSafehousePrompt(playerPosition)));
        if (safehouseInteraction) {
          this.tryUseSafehouse();
        } else if (this.missionStage === 'intro_hangout') {
          this.beginNaaDedeWarning();
        } else if (this.missionStage === 'naa_dede_warning' && !this.naaDedeTalkStarted) {
          this.triggerNaaDedeDialogue();
        } else if (this.isAiming) {
          this.cycleLockTarget();
        } else if (!this.tryPickupFlashDrive() && !this.tryUseSafehouse() && !this.tryTalkNearestNpc()) {
          this.setStatusNote('Nothing to interact with nearby', 1.2);
        }
      }
      if (code === 'KeyG') {
        if (this.activeVehicle && !this.activeVehicle.handling.isPlane && this.tryUseGarage()) {
          this.held.add(code);
          return;
        }
        if (this.activeVehicle?.handling.isPlane) {
          this.activeVehicle.gearDown = !this.activeVehicle.gearDown;
          if (this.activeVehicle.gearGroup) this.activeVehicle.gearGroup.visible = this.activeVehicle.gearDown;
          this.setStatusNote(this.activeVehicle.gearDown ? 'Landing Gear DOWN' : 'Landing Gear UP', 1.2);
        } else {
          this.setStatusNote('Squad holding position', 1.4);
        }
      }
      if (code === 'KeyY') {
        if (this.npcAwaitingChoice) {
          this.respondToNpcDialogue(true);
        } else {
          this.voiceBank.speak('protagonistTaunt', 0.92, 1.12, true);
          const pp = this.playerBody.translation();
          this.alertNearbyNpcs(pp.x, pp.z, 26, 'panic');
          this.setStatusNote('You shout — nearby pedestrians react', 1.2);
        }
      }
      if (!this.activeVehicle) {
        // Jump / Climb / Vault (or Combat Roll when Aiming + moving)
        if (code === 'ShiftLeft' || code === 'ShiftRight') {
          const moving =
            this.held.has('KeyW') ||
            this.held.has('KeyS') ||
            this.held.has('KeyA') ||
            this.held.has('KeyD');
          if (this.isAiming && moving && !this.isCrouching) {
            this.rollJustPressed = true;
          } else {
            this.jumpJustPressed = true;
          }
        }
        // Crouch toggle
        if (code === 'KeyC') {
          this.isCrouching = !this.isCrouching;
          if (this.isCrouching) this.isSprinting = false;
        }
        // Aim / Lock On (hold Delete or Right Mouse)
        if (code === 'Delete') {
          this.aimKeyHeld = true;
        }
        // Phase 2 Hand-to-Hand Fighting System (J Light Combo, K Heavy/Kick, L Block/Parry, Z Dodge, U Style)
        if (code === 'KeyJ') this.triggerMeleeAttack('light');
        if (code === 'KeyK' && !this.tryStartTerritoryWar()) this.triggerMeleeAttack('heavy');
        if (code === 'KeyL') {
          this.combat.isBlocking = true;
          this.combat.blockJustPressedAt = this.realTime;
        }
        if (code === 'KeyZ') this.triggerDodge();
        if (code === 'KeyU') this.cycleStyle();
      }
    }
    this.held.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    this.held.delete(code);

    // Subtle jump softening only if released very early on launch
    if ((code === 'ShiftLeft' || code === 'ShiftRight') && this.playerVel.y > 9.2 && !this.isVaulting) {
      this.playerVel.y *= 0.86;
    }
    if (code === 'Delete') {
      this.aimKeyHeld = false;
    }
    if (code === 'ControlLeft') {
      this.fireKeyHeld = false;
    }
    if (code === 'KeyQ' && this.weaponWheelOpen) {
      this.setWeaponWheelOpen(false);
    }
    if (code === 'KeyL') {
      this.combat.isBlocking = false;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.kestrel-scroll')) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    if (this.isAiming) {
      this.cameraZoomOffset = THREE.MathUtils.clamp(this.cameraZoomOffset + dir * 0.45, -1.6, 2.8);
    } else {
      this.cycleWeapon(dir);
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    const sens = this.isAiming ? 0.0017 : 0.0024;
    if (this.pointerLocked) {
      if (this.activeVehicle) {
        this.vehicleCamYawOffset -= e.movementX * sens;
      } else {
        this.camYaw -= e.movementX * sens;
      }
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - e.movementY * sens, -0.58, 0.72);
      return;
    }
    // Seamless fallback if pointer lock is unavailable in iframe
    if (this.isDraggingLook) {
      if (this.lastMouseX !== null && this.lastMouseY !== null) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        if (this.activeVehicle) {
          this.vehicleCamYawOffset -= dx * sens * 1.45;
        } else {
          this.camYaw -= dx * sens * 1.45;
        }
        this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * sens * 1.45, -0.58, 0.72);
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    const canvas = this.renderer?.domElement;
    if (e.target !== canvas) return;
    this.audio.unlock();

    if (e.button === 1) {
      e.preventDefault();
      this.lookBehindHeld = true;
      return;
    }

    if (e.button === 2) {
      this.aimKeyHeld = true;
      return;
    }

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestLockSafe();
        this.isDraggingLook = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
      this.pointerDown = true;
      this.aimingTimer = 0.5;
      this.tryShoot();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.pointerDown = false;
      this.isDraggingLook = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
    }
    if (e.button === 1) {
      this.lookBehindHeld = false;
    }
    if (e.button === 2) {
      this.aimKeyHeld = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer?.domElement) {
      e.preventDefault();
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.held.clear();
    this.pointerDown = false;
    this.fireKeyHeld = false;
    this.aimKeyHeld = false;
    this.lookBehindHeld = false;
    this.isDraggingLook = false;
    if (this.weaponWheelOpen) {
      this.weaponWheelOpen = false;
      this.audio.setSlowMo(false);
    }
    // Do not let combat, driving or mission timers continue while the game is unfocused.
    if (shouldPauseGameOnFocusLoss(this.phase)) this.pauseGame();
  };

  private onResize = () => {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private detachEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private startReload(): void {
    const wpn = this.getActiveWeapon();
    if (wpn.ballisticKind === 'melee' || this.reloading) return;
    if (this.weaponAmmo[this.weaponIndex] >= wpn.magSize) return;
    if (this.weaponReserve[this.weaponIndex] <= 0) {
      this.audio.playDryFire();
      this.setStatusNote('Out of ammo — find pickup', 1.2);
      return;
    }
    this.reloading = true;
    this.reloadTimer = 0;
    this.audio.playReload();
  }

  private detonateExplosion(pos: THREE.Vector3, radius: number, maxDmg: number, label: string): void {
    const pNow = this.playerBody?.translation();
    const blastDist = pNow ? Math.hypot(pos.x - pNow.x, pos.z - pNow.z) : 12;
    this.audio.playExplosion(blastDist);
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.85, radius * 0.068));
    this.spawnSparks(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), 36, 0xf97316, 13.5);
    this.spawnSparks(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), 18, 0xfde047, 9.2);
    this.phase4Vfx.spawnShockwave(pos, radius, 0xf97316);
    this.setStatusNote(`${label} Impact!`, 0.9);
    this.alertNearbyNpcs(pos.x, pos.z, radius * 2.6, 'panic');
    this.trafficPanicTimer = 4.5;
    if (this.wantedLevel >= 1 && pNow) {
      const distName = this.accraCity.getDistrictName(pos.x, pos.z);
      this.scannerStitcher.enqueueCrimeCallout(
        'explosion',
        this.activeVehicle?.handling.name ?? null,
        distName,
        (dur) => this.audio.playScannerStaticBed(dur)
      );
    }

    // Damage & launch enemies into Phase 2 ragdolls with distance falloff
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ep = e.body.translation();
      const d = Math.hypot(ep.x - pos.x, ep.z - pos.z);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.68;
        const dir = new THREE.Vector3(ep.x - pos.x, 0.65, ep.z - pos.z).normalize();
        this.damageEnemy(e, maxDmg * falloff, dir, new THREE.Vector3(ep.x, ep.y, ep.z));
      }
    }

    // Shatter Phase 1 wooden crates & detach street props
    for (const crate of this.destructibleCrates) {
      if (crate.broken) continue;
      const d = Math.hypot(crate.pos.x - pos.x, crate.pos.z - pos.z);
      if (d <= radius) {
        this.damageCrate(crate, maxDmg, crate.pos);
      }
    }
    for (const prop of this.destructibleStreetProps) {
      if (prop.detached || prop.broken) continue;
      const d = Math.hypot(prop.pos.x - pos.x, prop.pos.z - pos.z);
      if (d <= radius * 1.15) {
        const dir = new THREE.Vector3(prop.pos.x - pos.x, 0.25, prop.pos.z - pos.z).normalize();
        detachDestructibleProp(prop, dir, 15.0, (p, ct, col, s) => this.spawnSparks(p, ct, col, s));
      }
    }

    // Damage Phase 3 vehicles (chain explosions + popped tires!)
    for (const veh of this.vehicles) {
      if (veh.destroyed) continue;
      const d = Math.hypot(veh.pos.x - pos.x, veh.pos.z - pos.z);
      if (d <= radius * 1.1) {
        const falloff = 1 - (d / (radius * 1.1)) * 0.65;
        veh.hp = Math.max(0, veh.hp - maxDmg * 18 * falloff);
        if (veh.poppedTires < 4 && Math.random() < 0.85) {
          veh.poppedTires = Math.min(4, veh.poppedTires + 2);
        }
        if (veh.hp < veh.handling.maxHp * 0.45) veh.engineFire = true;
        if (veh.hp <= 0) {
          this.triggerVehicleExplosion(veh);
        }
      }
    }

    // Mild splash damage if player is standing right on the blast
    const pPos = this.playerBody.translation();
    const pd = Math.hypot(pPos.x - pos.x, pPos.z - pos.z);
    if (pd < radius * 0.48) {
      this.damagePlayer(Math.round(18 * (1 - pd / (radius * 0.55))));
    }
  }

  private triggerVehicleExplosion(v: VehicleEntity): void {
    if (v.destroyed) return;
    v.destroyed = true;
    v.engineFire = false;
    v.hp = 0;
    v.bodyMat.color.setHex(0x1f242b);
    this.detonateExplosion(new THREE.Vector3(v.pos.x, v.pos.y + 1.0, v.pos.z), 10.5, 9.5, 'Vehicle Blast');
    if (v === this.activeVehicle) {
      this.damagePlayer(22);
      this.exitVehicle();
    }
  }

  private tryShoot(): void {
    if (this.phase !== 'playing' || !this.weaponsDrawn || this.weaponWheelOpen || this.reloading || this.fireCooldown > 0) return;
    const wpn = this.getActiveWeapon();

    // Drive-by rule: only Pistol, Micro-Uzi SMG & Frag Grenades may be fired from vehicles
    if (this.activeVehicle && !wpn.driveByAllowed) {
      this.setStatusNote('Drive-by: press 2 (9mm) or 3 (Uzi)', 1.2);
      this.fireCooldown = 0.25;
      return;
    }

    if (wpn.ballisticKind !== 'melee' && this.weaponAmmo[this.weaponIndex] <= 0) {
      this.startReload();
      return;
    }

    const hero = this.getActiveHero();
    const weaponSkill = getWeaponSkillModifiers(this.weaponSkillXp[this.weaponIndex] ?? 0);
    const ghostActive = this.specialActiveTimer > 0 && hero.id === 'slimboy';
    const titanActive = this.specialActiveTimer > 0 && hero.id === 'kweku';
    const precisionActive = this.specialActiveTimer > 0 && hero.id === 'bruce';
    const effDamage = wpn.damage * weaponSkill.damageMultiplier * (titanActive ? 1.55 : precisionActive ? 1.28 : 1.0);

    // 1) Melee Weapon (Baseball Bat)
    if (wpn.ballisticKind === 'melee') {
      this.fireCooldown = wpn.fireRate;
      this.aimingTimer = 0.35;
      this.shootKick = 1.0;
      this.audio.playBatSwing();
      const pPos = this.playerBody.translation();
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      let connected = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ep = e.body.translation();
        const dx = ep.x - pPos.x;
        const dz = ep.z - pPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= wpn.range) {
          const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
          if (dot > 0.2) {
            this.damageEnemy(e, effDamage, new THREE.Vector3(fwdX, 0.25, fwdZ), new THREE.Vector3(ep.x, ep.y, ep.z));
            connected = true;
          }
        }
      }
      for (const c of this.destructibleCrates) {
        if (c.broken) continue;
        if (Math.hypot(c.pos.x - pPos.x, c.pos.z - pPos.z) <= wpn.range + 0.4) {
          this.damageCrate(c, effDamage, c.pos);
          connected = true;
        }
      }
      if (connected) this.hitstopTimer = 0.04;
      return;
    }

    this.weaponAmmo[this.weaponIndex]--;
    {
      const gp = this.playerBody.translation();
      this.alertNearbyNpcs(gp.x, gp.z, wpn.id === 'sniper' ? 32 : 24, 'panic');
      this.trafficPanicTimer = Math.max(this.trafficPanicTimer, 2.5);
    }
    this.aimingTimer = 0.55;
    this.fireCooldown = ghostActive ? wpn.fireRate * 0.68 : precisionActive ? wpn.fireRate * 0.82 : wpn.fireRate;
    this.shootKick = 1.0;
    this.crosshairSpread = Math.min(26, this.crosshairSpread + (wpn.id === 'shotgun' ? 12 : wpn.id === 'sniper' ? 14 : 4.8));
    this.shakeIntensity = Math.max(this.shakeIntensity, wpn.id === 'rpg' ? 0.34 : wpn.id === 'sniper' ? 0.28 : wpn.id === 'shotgun' ? 0.24 : 0.12);

    this.camera.updateMatrixWorld();
    const camPos = _v1.copy(this.camera.position);
    const baseDir = _v2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    // Soft Lock-On assist when aiming (skips Sniper free-aim scope)
    if (this.isAiming && !this.sniperScoped && this.lockedEnemyId !== null) {
      const target = this.enemies.find((e) => e.id === this.lockedEnemyId && e.alive);
      if (target) {
        const tp = target.body.translation();
        const toTarget = new THREE.Vector3(tp.x - camPos.x, tp.y + 0.25 - camPos.y, tp.z - camPos.z).normalize();
        if (toTarget.dot(baseDir) > 0.78) {
          baseDir.lerp(toTarget, 0.72).normalize();
        }
      }
    }

    // Drive-by muzzle leans out the left driver's window!
    const muzzlePos = this.activeVehicle
      ? new THREE.Vector3(
          this.activeVehicle.pos.x + Math.cos(this.activeVehicle.yaw) * (this.activeVehicle.handling.halfW + 0.35),
          this.activeVehicle.pos.y + this.activeVehicle.handling.seatY + 0.38,
          this.activeVehicle.pos.z - Math.sin(this.activeVehicle.yaw) * (this.activeVehicle.handling.halfW + 0.35)
        )
      : this.heroRig.muzzleWorld();

    // 2) Physics Rocket Projectile (RPG-7)
    if (wpn.ballisticKind === 'rocket') {
      this.audio.playRocketLaunch();
      this.phase4Vfx.spawnRocket(muzzlePos, baseDir, wpn.muzzleVelocity, wpn.explosionRadius ?? 11.5, effDamage);
      this.muzzleFlashMesh.position.copy(muzzlePos);
      this.muzzleFlashMesh.visible = true;
      this.muzzleLight.intensity = 6.5;
      this.muzzleLightTimer = 0.08;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + wpn.recoilPitch, -0.58, 0.72);
      if (this.weaponAmmo[this.weaponIndex] === 0 && this.weaponReserve[this.weaponIndex] > 0) this.startReload();
      return;
    }

    // 3) Thrown Frag Grenade (ballistic arc + bounce + fuse)
    if (wpn.ballisticKind === 'grenade') {
      this.audio.playGrenadePin();
      this.phase4Vfx.spawnGrenade(muzzlePos, baseDir, wpn.muzzleVelocity, wpn.explosionRadius ?? 9.5, effDamage);
      if (this.weaponAmmo[this.weaponIndex] === 0 && this.weaponReserve[this.weaponIndex] > 0) this.startReload();
      return;
    }

    // 4) Hitscan Firearms (Pistol, Micro-Uzi SMG, Shotgun, AK-47 Carbine, Sniper)
    if (wpn.id === 'shotgun') this.audio.playShotgun();
    else if (wpn.id === 'smg') this.audio.playSmg();
    else if (wpn.id === 'sniper') this.audio.playSniper();
    else this.audio.playShot(false);

    // Gunfire is a world event: nearby civilians panic and flee, while patrol officers react.
    const shooterPos = this.playerBody.translation();
    this.alertNearbyNpcs(shooterPos.x, shooterPos.z, 42, 'panic');

    this.camPitch = THREE.MathUtils.clamp(this.camPitch + wpn.recoilPitch * (ghostActive ? 0.5 : 1), -0.58, 0.72);
    this.muzzleFlashMesh.position.copy(muzzlePos);
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.muzzleLight.position.copy(muzzlePos);
    this.muzzleLight.intensity = wpn.id === 'shotgun' || wpn.id === 'sniper' ? 5.8 : 4.2;
    this.muzzleLightTimer = 0.055;

    let spreadMult = 1.0;
    if (this.isAiming) spreadMult *= 0.45;
    if (this.isCrouching) spreadMult *= 0.72;
    if (ghostActive) spreadMult *= 0.55;
    if (precisionActive) spreadMult *= 0.58;
    const effSpread = wpn.spread * spreadMult * weaponSkill.spreadMultiplier;

    for (let i = 0; i < wpn.pellets; i++) {
      const shotDir = new THREE.Vector3(
        baseDir.x + (Math.random() - 0.5) * 2 * effSpread,
        baseDir.y + (Math.random() - 0.5) * 2 * effSpread,
        baseDir.z + (Math.random() - 0.5) * 2 * effSpread
      ).normalize();

      const hitPoint = _v3.copy(camPos).addScaledVector(shotDir, wpn.range);
      let hitEnemy: EnemyEntity | null = null;
      let hitNpc: PedestrianAgent | null = null;
      let hitCrate: DestructibleCrate | null = null;
      let hitVehicle: VehicleEntity | null = null;
      let hitDist = wpn.range;

      const ray = new this.rapier.Ray(
        { x: camPos.x, y: camPos.y, z: camPos.z },
        { x: shotDir.x, y: shotDir.y, z: shotDir.z }
      );
      const hit = this.world.castRayAndGetNormal(
        ray,
        wpn.range,
        true,
        undefined,
        (0x0009 << 16) | 0x0009, // world (1) + enemies (8)
        this.playerCollider
      );

      if (hit) {
        hitDist = hit.timeOfImpact;
        hitPoint.copy(camPos).addScaledVector(shotDir, hit.timeOfImpact);
        const foundEnemy = this.enemyMapByCollider.get(hit.collider.handle);
        if (foundEnemy && foundEnemy.alive) hitEnemy = foundEnemy;
        else {
          const foundNpc = this.npcMapByCollider.get(hit.collider.handle);
          if (foundNpc && foundNpc.state !== 'defeated') hitNpc = foundNpc;
          else {
            const foundCrate = this.crateMapByCollider.get(hit.collider.handle);
            if (foundCrate && !foundCrate.broken) hitCrate = foundCrate;
          }
        }
      }

      // Check Phase 3 Vehicle Weak Points (Tires popping + Engine block 1.8x crit!)
      let vehHitPos: THREE.Vector3 | null = null;
      for (const veh of this.vehicles) {
        if (veh === this.activeVehicle || veh.destroyed) continue;
        const dx = veh.pos.x - camPos.x;
        const dz = veh.pos.z - camPos.z;
        const proj = dx * shotDir.x + dz * shotDir.z;
        if (proj < 0 || proj > hitDist) continue;
        const cx = camPos.x + shotDir.x * proj;
        const cy = camPos.y + shotDir.y * proj;
        const cz = camPos.z + shotDir.z * proj;
        if (cy < veh.pos.y - 0.1 || cy > veh.pos.y + veh.handling.height + 0.25) continue;
        if (Math.hypot(cx - veh.pos.x, cz - veh.pos.z) <= Math.max(veh.handling.halfW, veh.handling.halfL) * 0.92) {
          hitVehicle = veh;
          hitDist = proj;
          vehHitPos = new THREE.Vector3(cx, cy, cz);
          hitPoint.copy(vehHitPos);
          hitEnemy = null;
          hitNpc = null;
          hitCrate = null;
          break;
        }
      }

      this.spawnTracer(muzzlePos, hitPoint, wpn.tracerColor);

      if (hitVehicle && vehHitPos) {
        const localY = vehHitPos.y - hitVehicle.pos.y;
        const fwd = new THREE.Vector3(Math.sin(hitVehicle.yaw), 0, Math.cos(hitVehicle.yaw));
        const toHit = new THREE.Vector3(vehHitPos.x - hitVehicle.pos.x, 0, vehHitPos.z - hitVehicle.pos.z);
        const frontDot = toHit.dot(fwd);
        if (localY < 0.62 && hitVehicle.poppedTires < 4 && !hitVehicle.handling.isHeli && !hitVehicle.handling.isPlane) {
          // Tire shot! Pops tire and ruins grip/top speed
          hitVehicle.poppedTires++;
          this.audio.playTirePop();
          this.spawnSparks(vehHitPos, 6, 0x374151, 4.0);
          this.setStatusNote(`Tire popped (${hitVehicle.poppedTires}/4)`, 1.0);
          this.addWantedHeat(0.25);
        } else if (frontDot > hitVehicle.handling.halfL * 0.22) {
          // Engine block critical hit!
          hitVehicle.hp = Math.max(0, hitVehicle.hp - effDamage * 22);
          if (hitVehicle.hp < hitVehicle.handling.maxHp * 0.55) hitVehicle.engineFire = true;
          this.spawnSparks(vehHitPos, 9, 0xf97316, 6.2);
        } else {
          hitVehicle.hp = Math.max(0, hitVehicle.hp - effDamage * 12);
          this.spawnSparks(vehHitPos, 6, 0xfbbf24, 4.8);
        }
        this.phase4Vfx.spawnDecal(vehHitPos, shotDir.clone().negate(), 'metal');
        this.hitMarker = 0.75;
        this.hitMarkerKill = hitVehicle.hp <= 0;
        if (hitVehicle.hp <= 0) this.triggerVehicleExplosion(hitVehicle);
      } else if (hitEnemy) {
        this.damageEnemy(hitEnemy, effDamage, shotDir, hitPoint);
        this.phase4Vfx.spawnDecal(hitPoint, shotDir.clone().negate(), 'flesh');
      } else if (hitNpc) {
        this.damageNpc(hitNpc, effDamage, shotDir, hitPoint);
        this.phase4Vfx.spawnDecal(hitPoint, shotDir.clone().negate(), 'flesh');
      } else if (hitCrate) {
        this.damageCrate(hitCrate, effDamage, hitPoint);
        this.phase4Vfx.spawnDecal(hitPoint, shotDir.clone().negate(), 'dirt');
      } else {
        // Check Phase 1 destructible street props
        let hitProp = false;
        for (const prop of this.destructibleStreetProps) {
          if (prop.detached || prop.broken) continue;
          const dx = prop.pos.x - camPos.x;
          const dz = prop.pos.z - camPos.z;
          const proj = dx * shotDir.x + dz * shotDir.z;
          if (proj < 0 || proj > wpn.range) continue;
          const cx = camPos.x + shotDir.x * proj;
          const cy = camPos.y + shotDir.y * proj;
          const cz = camPos.z + shotDir.z * proj;
          if (cy < -0.2 || cy > prop.height + 0.3) continue;
          if (Math.hypot(cx - prop.pos.x, cz - prop.pos.z) <= prop.radius + 0.32) {
            prop.hp -= effDamage;
            hitProp = true;
            this.spawnSparks(new THREE.Vector3(cx, cy, cz), 5, prop.kind === 'fence' ? 0xa87644 : 0xfbbf24, 4.5);
            if (prop.hp <= 0) {
              detachDestructibleProp(prop, shotDir, 9.5, (p, c, col, s) => this.spawnSparks(p, c, col, s));
              this.audio.playCrateBreak();
            }
            break;
          }
        }
        if (!hitProp && hit) {
          this.spawnSparks(hitPoint, wpn.pellets > 1 ? 3 : 6, 0xf2c27a, 4.5);
          const n = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
          this.phase4Vfx.spawnDecal(hitPoint, n, hitPoint.y < 0.15 ? 'dirt' : 'concrete');
        }
      }
    }

    if (this.weaponAmmo[this.weaponIndex] === 0 && this.weaponReserve[this.weaponIndex] > 0) {
      this.startReload();
    }
  }

  private damageCrate(crate: DestructibleCrate, dmg: number, hitPoint: THREE.Vector3): void {
    crate.hp -= dmg;
    this.spawnSparks(hitPoint, 5, 0xb8844c, 4.0);
    if (crate.hp <= 0 && !crate.broken) {
      crate.broken = true;
      this.audio.playCrateBreak();
      this.spawnSparks(crate.pos, 16, 0x9c6b3b, 6.2);
      if (crate.mesh) {
        this.propsGroup.remove(crate.mesh);
        crate.mesh = null;
      }
      this.crateMapByCollider.delete(crate.collider.handle);
      if (!crate.bodyRemoved) {
        crate.bodyRemoved = true;
        if (this.world.bodies.contains(crate.body.handle)) {
          this.world.removeRigidBody(crate.body);
        }
      }
    }
  }

  private damageNpc(
    npc: PedestrianAgent,
    dmg: number,
    shotDir: THREE.Vector3,
    hitPoint: THREE.Vector3,
    cause: 'gunfire' | 'melee' | 'vehicle' = 'gunfire',
    reportCrime = true,
  ): void {
    if (npc.state === 'defeated' || npc.state === 'falling') return;
    // Report the first assault on each pedestrian, not every subsequent hit.
    // The dispatch category reflects gunfire, a fistfight or a collision.
    if (reportCrime && !npc.crimeReported) {
      npc.crimeReported = true;
      this.addWantedHeat(getNpcCrimeWantedHeat(npc.role, cause));
      this.alertNearbyNpcs(hitPoint.x, hitPoint.z, 26, 'panic');
      this.scannerStitcher.enqueueCrimeCallout(
        getNpcCrimeCallout(cause),
        this.activeVehicle?.handling.name ?? null,
        this.accraCity.getDistrictName(hitPoint.x, hitPoint.z),
        (duration) => this.audio.playScannerStaticBed(duration),
      );
    }
    npc.hp -= dmg;
    const body = this.npcBodies.get(npc.id);
    if (body) body.applyImpulse({ x: shotDir.x * 1.7, y: 0.45, z: shotDir.z * 1.7 }, true);
    this.spawnBlood(hitPoint, shotDir, 7);
    if (npc.hp > 0) {
      const shooter = this.playerBody.translation();
      const dx = npc.root.position.x - shooter.x;
      const dz = npc.root.position.z - shooter.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const response = getPedestrianThreatResponse(
        npc.role,
        cause === 'vehicle' ? 'carjack' : cause === 'melee' ? 'assault' : 'gunshot',
        npc.seed,
      );
      npc.state = response.state;
      npc.stateTimer = response.duration;
      if (response.state === 'fleePanic') {
        npc.fleeDirX = dx / len;
        npc.fleeDirZ = dz / len;
      }
      if (response.state === 'fightBack') npc.attackCooldown = 0;
      return;
    }

    // Leave a visible, grounded casualty instead of letting a hit NPC keep walking.
    npc.state = 'falling';
    npc.stateTimer = 0;
    npc.root.position.y = 0;
    npc.root.rotation.set(0, npc.root.rotation.y, 0);
    npc.driver = null;
    if (body && this.world.bodies.contains(body.handle)) {
      for (const [handle, mappedNpc] of this.npcMapByCollider) {
        if (mappedNpc === npc) this.npcMapByCollider.delete(handle);
      }
      this.world.removeRigidBody(body);
    }
    this.npcBodies.delete(npc.id);
    this.setStatusNote(`${npc.name} is down`, 1.4);
  }

  private completeCampaignMission(): void {
    const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
    if (!mission || this.missionStage === 'mission_complete') return;

    const reclaimedTerritory = this.resolveTerritory(mission.location);
    if (reclaimedTerritory) {
      this.reclaimedTerritories.add(reclaimedTerritory);
      this.updateTerritoryWarMarker(reclaimedTerritory);
    }
    this.missionStage = 'mission_complete';
    this.campaignTimerRemaining = null;
    this.campaignTimerStarted = false;
    this.campaignFinished = this.campaignMissionIndex === CAMPAIGN_MISSIONS.length - 1;
    this.flashDriveActive = false;
    this.storyPrompt = null;
    if (this.flashDriveGroup) this.flashDriveGroup.visible = false;
    if (this.campaignMarkerGroup) this.campaignMarkerGroup.visible = false;

    const missionReward = mission.reward;
    this.cash += missionReward;
    const previousRank = getStreetRank(this.respect);
    this.respect += 4 + mission.actNumber * 2;
    const currentRank = getStreetRank(this.respect);
    if (currentRank.name !== previousRank.name) {
      this.maxHealth = this.getActiveHero().maxHealth + currentRank.healthBonus;
      this.health = Math.min(this.maxHealth, this.health + currentRank.healthBonus - previousRank.healthBonus);
      this.waveBanner = `RANK UP · ${currentRank.name.toUpperCase()}`;
      this.waveBannerTimer = 4.0;
      this.setStatusNote(`Street reputation increased · ${currentRank.name} · Health capacity +${currentRank.healthBonus - previousRank.healthBonus}`, 4.0);
    }
    this.saveCampaignProfile();
    this.score += missionReward;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('kestrel_best_score', String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }
    this.health = Math.min(this.maxHealth, this.health + 25);
    this.audio.playWaveClear();
    this.exitPointerLockSafe();
    this.waveBanner = currentRank.name !== previousRank.name
      ? `RANK UP · ${currentRank.name.toUpperCase()}`
      : this.campaignFinished ? 'BLACK STAR RISING · CAMPAIGN COMPLETE' : 'MISSION ' + (this.campaignMissionIndex + 1) + ' COMPLETE';
    this.waveBannerTimer = currentRank.name !== previousRank.name ? 4.0 : 3.0;
    this.queueDialogue([{
      speaker: mission.debriefSpeaker,
      text: mission.debrief,
      color: mission.debriefSpeaker === 'Bruce' ? '#f6bd45' : '#f59e0b',
      duration: 4.2,
    }]);
    this.emitHud();
  }

  private damageEnemy(enemy: EnemyEntity, dmg: number, shotDir: THREE.Vector3, hitPoint: THREE.Vector3): void {
    const previousSkillTier = getWeaponSkillTier(this.weaponSkillXp[this.weaponIndex] ?? 0);
    const wasLethal = enemy.hp <= dmg;
    this.weaponSkillXp[this.weaponIndex] = Math.min(500, (this.weaponSkillXp[this.weaponIndex] ?? 0) + (wasLethal ? 14 : 3));
    const nextSkillTier = getWeaponSkillTier(this.weaponSkillXp[this.weaponIndex]);
    if (nextSkillTier !== previousSkillTier) this.setStatusNote(`${this.getActiveWeapon().shortName} skill improved · ${nextSkillTier}`, 2.4);
    enemy.hp -= dmg;
    enemy.hitFlashTimer = 0.09;
    enemy.alerted = true;
    enemy.rig.setHitFlash(true);

    // Knockback stagger on capsule
    const kb = 3.2;
    enemy.body.applyImpulse({ x: shotDir.x * kb, y: 1.2, z: shotDir.z * kb }, true);

    if (enemy.hp <= 0 && enemy.alive) {
      enemy.alive = false;
      const wasRollKill = this.isRolling;
      this.hitMarker = 1.0;
      this.hitMarkerKill = true;
      this.kills++;
      this.combo++;
      this.comboTimer = 4.0;
      const pts = (wasRollKill ? 220 : 120) * Math.min(5, this.combo);
      this.score += pts;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          localStorage.setItem('kestrel_best_score', String(this.bestScore));
        } catch {
          // ignore
        }
      }
      if (wasRollKill) {
        this.rollKills++;
      }

      // Micro hitstop + camera punch
      this.hitstopTimer = wasRollKill ? 0.048 : 0.03;
      this.shakeIntensity = Math.max(this.shakeIntensity, wasRollKill ? 0.3 : 0.22);
      this.audio.playHit(true, wasRollKill);

      this.spawnBlood(hitPoint, shotDir, wasRollKill ? 9 : 6);

      // Convert enemy into live multi-part Rapier ragdoll!
      this.ragdolls.spawnFromEnemy(enemy.rig, shotDir, 9.8, wasRollKill);

      // Clean up animated rig & capsule exactly once
      this.scene.remove(enemy.rig.root);
      this.scene.remove(enemy.rig.telegraphLine);
      this.enemyMapByCollider.delete(enemy.collider.handle);
      if (!enemy.bodyRemoved) {
        enemy.bodyRemoved = true;
        if (this.world.bodies.contains(enemy.body.handle)) {
          this.world.removeRigidBody(enemy.body);
        }
      }

      // Check wave / Mission 1 stage clear
      const aliveCount = this.enemies.filter((e) => e.alive).length;
      if (aliveCount === 0) {
        if (this.missionStage === 'blackout_ambush') {
          this.missionStage = 'recover_drive';
          this.flashDriveActive = true;
          if (this.flashDriveGroup) this.flashDriveGroup.visible = true;
          this.waveBanner = 'Recover the Flash Drive';
          this.waveBannerTimer = 2.4;
          this.health = Math.min(this.maxHealth, this.health + 25);
          this.audio.playWaveClear();
          this.queueDialogue([
            { speaker: 'Agovi', text: 'Area clear! Grab that encrypted drive in the market lane.', color: '#38bdf8', duration: 3.6 },
          ]);
        } else if (this.missionStage === 'boss_raxen') {
          this.missionStage = 'mission_complete';
          this.reclaimedTerritories.add('Accra');
          this.updateTerritoryWarMarker('Accra');
          this.cash += 800;
          const previousRespect = this.respect;
          this.respect += 3;
          this.applyStreetRankUpgrade(previousRespect);
          this.saveCampaignProfile();
          this.score += 1000;
          if (this.score > this.bestScore) {
            this.bestScore = this.score;
            try {
              localStorage.setItem('kestrel_best_score', String(this.bestScore));
            } catch {
              // ignore
            }
          }
          this.audio.playWaveClear();
          this.exitPointerLockSafe();
          this.queueDialogue([
            { speaker: 'Slimboy', text: 'Raxen is down! Next stop: Jamestown.', color: '#f59e0b', duration: 3.8 },
          ]);
        } else if (this.missionStage === 'campaign_combat') {
          const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
          if (mission?.missionType === 'recovery') {
            this.missionStage = 'campaign_recover';
            this.weaponsDrawn = false;
            this.flashDriveActive = true;
            this.flashDrivePos.set(mission.spawn.x + 4.5, 0.55, mission.spawn.z + 2.5);
            if (this.flashDriveGroup) {
              this.flashDriveGroup.position.copy(this.flashDrivePos);
              this.flashDriveGroup.visible = true;
            }
            if (this.campaignMarkerGroup) {
              this.campaignMarkerGroup.position.set(this.flashDrivePos.x, 0, this.flashDrivePos.z);
              this.campaignMarkerGroup.visible = true;
            }
            this.waveBanner = 'RECOVER THE EVIDENCE';
            this.waveBannerTimer = 2.5;
            this.audio.playWaveClear();
            this.queueDialogue([{
              speaker: mission.briefingSpeaker,
              text: 'The guards are down. The evidence case is marked nearby. Bring it back.',
              color: '#f59e0b',
              duration: 3.8,
            }]);
          } else {
            this.completeCampaignMission();
          }
        } else if (this.missionStage === 'endless') {
          this.waveClearDelay = 1.85;
          this.waveBanner = `Wave ${this.wave} Cleared`;
          this.waveBannerTimer = 1.8;
          this.health = Math.min(this.maxHealth, this.health + 25);
          this.audio.playWaveClear();
        }
      }
    } else {
      this.hitMarker = 0.85;
      this.hitMarkerKill = false;
      this.audio.playHit(false, false);
      this.spawnSparks(hitPoint, 7, 0xffd080, 4.8);
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(this.sharedTracerGeo, mat);
    mesh.scale.set(1, 1, len);
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, age: 0, maxAge: 0.085 });
  }

  private spawnSparks(pos: THREE.Vector3, count: number, colorHex: number, speed: number): void {
    let mat = this.sparkMaterials.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.sparkMaterials.set(colorHex, mat);
    }
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.copy(pos);
      const sc = 0.5 + Math.random() * 0.9;
      m.scale.setScalar(sc);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2 * speed,
          (Math.random() * 0.9 + 0.25) * speed,
          (Math.random() - 0.5) * 2 * speed
        ),
        age: 0,
        maxAge: 0.25 + Math.random() * 0.35,
        gravity: 16,
        scale0: sc,
      });
    }
  }
 
  private spawnBlood(pos: THREE.Vector3, direction: THREE.Vector3, count = 6): void {
    const baseDir = direction.clone().normalize();
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x991b1b : 0x7f1d1d,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const scale = 0.42 + Math.random() * 0.35;
      const mesh = new THREE.Mesh(this.sharedDustGeo, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          baseDir.x * (1.0 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.2,
          0.7 + Math.random() * 2.1,
          baseDir.z * (1.0 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.2
        ),
        age: 0,
        maxAge: 0.35 + Math.random() * 0.22,
        gravity: 12.5,
        scale0: scale,
      });
    }
  }

  private spawnDust(pos: THREE.Vector3, count: number, colorHex: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const sc = 0.75 + Math.random() * 1.2;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.2 + Math.random() * 0.08,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedDustGeo, mat);
      mesh.position.copy(pos);
      mesh.position.x += (Math.random() - 0.5) * 0.45;
      mesh.position.z += (Math.random() - 0.5) * 0.45;
      mesh.scale.setScalar(sc);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed * 0.65,
          0.35 + Math.random() * 0.65,
          (Math.random() - 0.5) * speed * 0.65
        ),
        age: 0,
        maxAge: 0.8 + Math.random() * 0.45,
        gravity: 0.75,
        scale0: sc,
      });
    }
  }

  private spawnAccraVehicles(): void {
    this.trafficLodState.clear();
    // Clear any existing vehicles first
    for (const v of this.vehicles) {
      this.scene.remove(v.root);
      disposeVehicleMaterials(v.root);
    }
    this.vehicles = [];
    this.activeVehicle = null;
    this.lastDrivenVehicleId = null;
    this.nearestVehicle = null;
    this.vehicleInteraction = null;
    this.heroRideDriver = null;
    if (this.heroRig) this.heroRig.root.visible = true;

    const add = (kind: VehicleKind, x: number, y: number, z: number, yaw: number, isTraffic = false, loopIdx = 0, wpIdx = 0) => {
      const v = createVehicleEntity(this.nextVehicleId++, kind, x, y, z, yaw, this.textures.contactShadow, this.worldAssets);
      v.isTraffic = isTraffic;
      v.trafficLoopIdx = loopIdx;
      v.trafficWpIdx = wpIdx;
      this.scene.add(v.root);
      this.vehicles.push(v);
      return v;
    };

    // Parked hero-ready Accra fleet right outside Makola Market south gate!
    add('taxi', -6.5, 0, 32, Math.PI * 0.5);
    add('bike', 5.2, 0, 32, -Math.PI * 0.5);
    add('bmx', 1.8, 0, 30.8, 0);
    add('trotro', 15.5, 0, 34, Math.PI * 0.5);

    // District signature vehicles
    add('coupe', 38, 0, 14, 0);
    add('police', -38, 0, 12, Math.PI);
    add('suv', -16, 0, -52, 0);
    add('delivery', 24, 0, 44, -Math.PI * 0.5);

    // Flyable Black Crown Patrol Helicopter on North Ridge Helipad!
    add('heli', this.accraCity.heliPadPos.x, this.accraCity.heliPadPos.y, this.accraCity.heliPadPos.z, 0);
    // Flyable Coastal Light Airplane on Jamestown Coastal Boulevard!
    add('plane', 28, 0, 96, -Math.PI * 0.5);

    // Ambient traffic circulates around Accra and each regional town centre.
    const loops = this.accraCity.roadLoops;
    const trafficSpecs: Array<{ kind: VehicleKind; loopIdx: number; wpIdx: number; lerp: number }> = [
      { kind: 'taxi', loopIdx: 0, wpIdx: 0, lerp: 0.25 },
      { kind: 'trotro', loopIdx: 0, wpIdx: 1, lerp: 0.55 },
      { kind: 'coupe', loopIdx: 0, wpIdx: 2, lerp: 0.4 },
      { kind: 'taxi', loopIdx: 1, wpIdx: 0, lerp: 0.3 },
      { kind: 'delivery', loopIdx: 1, wpIdx: 1, lerp: 0.45 },
      { kind: 'suv', loopIdx: 1, wpIdx: 2, lerp: 0.65 },
      { kind: 'taxi', loopIdx: 2, wpIdx: 0, lerp: 0.2 },
      { kind: 'trotro', loopIdx: 2, wpIdx: 1, lerp: 0.5 },
      { kind: 'coupe', loopIdx: 2, wpIdx: 3, lerp: 0.35 },
      { kind: 'taxi', loopIdx: 3, wpIdx: 0, lerp: 0.28 },
      { kind: 'trotro', loopIdx: 4, wpIdx: 1, lerp: 0.52 },
      { kind: 'delivery', loopIdx: 5, wpIdx: 2, lerp: 0.4 },
      { kind: 'suv', loopIdx: 6, wpIdx: 0, lerp: 0.62 },
      { kind: 'taxi', loopIdx: 7, wpIdx: 2, lerp: 0.36 },
      { kind: 'trotro', loopIdx: 8, wpIdx: 1, lerp: 0.48 },
      { kind: 'taxi', loopIdx: 8, wpIdx: 3, lerp: 0.72 },
      // A second moving vehicle on every regional circuit keeps all six hubs alive.
      { kind: 'coupe', loopIdx: 3, wpIdx: 2, lerp: 0.62 },
      { kind: 'taxi', loopIdx: 4, wpIdx: 3, lerp: 0.58 },
      { kind: 'trotro', loopIdx: 5, wpIdx: 2, lerp: 0.64 },
      { kind: 'delivery', loopIdx: 6, wpIdx: 3, lerp: 0.56 },
      { kind: 'suv', loopIdx: 7, wpIdx: 1, lerp: 0.62 },
      { kind: 'coupe', loopIdx: 8, wpIdx: 2, lerp: 0.60 },
    ];
    for (const ts of trafficSpecs) {
      const loop = loops[ts.loopIdx % loops.length];
      const a = loop[ts.wpIdx % loop.length];
      const b = loop[(ts.wpIdx + 1) % loop.length];
      const sx = THREE.MathUtils.lerp(a[0], b[0], ts.lerp);
      const sz = THREE.MathUtils.lerp(a[1], b[1], ts.lerp);
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      add(ts.kind, sx, 0, sz, yaw, true, ts.loopIdx, (ts.wpIdx + 1) % loop.length);
    }
  }

  private spawnAccraNpcs(): void {
    this.npcLodState.clear();
    for (const n of this.npcs) this.scene.remove(n.root);
    for (const body of this.npcBodies.values()) {
      if (this.world.bodies.contains(body.handle)) this.world.removeRigidBody(body);
    }
    this.npcBodies.clear();
    this.npcMapByCollider.clear();
    this.npcs = [];
    this.nearestNpc = null;

    const npcConfigs: Array<{
      key: WorldAssetKey;
      name: string;
      role: NpcRole;
      dialogueId: string;
      path: Array<[number, number]>;
      speed: number;
    }> = [
      { key: 'woman_casual', name: 'Ama', role: 'vendor', dialogueId: 'makola_vendor', path: [[-18, 28], [18, 28]], speed: 1.45 },
      { key: 'woman_formal', name: 'Akosua', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[22, 45.2], [-22, 45.2]], speed: 1.4 },
      { key: 'woman_worker', name: 'Yaa', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[-30.2, 22], [-30.2, -22]], speed: 1.6 },
      { key: 'woman_casual', name: 'Abena', role: 'civilian', dialogueId: 'makola_vendor', path: [[30.2, -20], [30.2, 22]], speed: 1.45 },
      { key: 'woman_formal', name: 'Efua', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[-45.2, -25], [-45.2, 25]], speed: 1.5 },
      { key: 'woman_worker', name: 'Esi', role: 'gang', dialogueId: 'gang_scout', path: [[45.2, 26], [45.2, -26]], speed: 1.55 },
      { key: 'woman_casual', name: 'Korkor', role: 'vendor', dialogueId: 'jamestown_local', path: [[-18, 103.5], [34, 103.5]], speed: 1.35 },
      { key: 'woman_formal', name: 'Mina', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[24, -45.5], [-24, -45.5]], speed: 1.5 },
      { key: 'woman_worker', name: 'Nana', role: 'vendor', dialogueId: 'makola_vendor', path: [[-8, 30.2], [8, 30.2]], speed: 1.25 },
      { key: 'woman_casual', name: 'Adjoa', role: 'gang', dialogueId: 'gang_scout', path: [[-16, -30.5], [16, -30.5]], speed: 1.62 },
      { key: 'woman_formal', name: 'Dzifa', role: 'civilian', dialogueId: 'jamestown_local', path: [[-36, 98], [0, 98]], speed: 1.42 },
      { key: 'woman_worker', name: 'Serwaa', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[36, 98], [10, 98]], speed: 1.48 },
      { key: 'woman_casual', name: 'Afia', role: 'civilian', dialogueId: 'makola_vendor', path: [[-58, 12], [-58, -18]], speed: 1.5 },
      { key: 'woman_formal', name: 'Bena', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[58, -18], [58, 18]], speed: 1.45 },
      { key: 'woman_worker', name: 'Ofori', role: 'gang', dialogueId: 'gang_scout', path: [[-12, -62], [18, -62]], speed: 1.58 },
      { key: 'woman_casual', name: 'Tetteh', role: 'vendor', dialogueId: 'jamestown_local', path: [[-4, 112], [22, 112]], speed: 1.32 },
      // Visible human patrol officers (not just police vehicles).
      { key: 'police_officer', name: 'Officer Mensah', role: 'cop', dialogueId: 'police_officer', path: [[-10, 18], [-10, 30]], speed: 1.15 },
      { key: 'police_officer', name: 'Officer Owusu', role: 'cop', dialogueId: 'police_officer', path: [[10, 30], [10, 18]], speed: 1.12 },
      { key: 'police_officer', name: 'Officer Agyeman', role: 'cop', dialogueId: 'police_officer', path: [[-42, 12], [-42, -4]], speed: 1.18 },
      { key: 'police_officer', name: 'Officer Boateng', role: 'cop', dialogueId: 'police_officer', path: [[42, -4], [42, 12]], speed: 1.16 },
      // Male residents and workers make the street population feel less repetitive.
      { key: 'man_worker', name: 'Kojo', role: 'vendor', dialogueId: 'makola_vendor', path: [[-22, 34], [-8, 34]], speed: 1.18 },
      { key: 'man_formal', name: 'Yaw', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[28, 50], [8, 50]], speed: 1.32 },
      { key: 'man_casual', name: 'Kwame', role: 'gang', dialogueId: 'gang_scout', path: [[-20, -38], [12, -38]], speed: 1.48 },
      { key: 'man_worker', name: 'Kofi', role: 'civilian', dialogueId: 'jamestown_local', path: [[-34, 106], [-10, 106]], speed: 1.24 },
      { key: 'man_formal', name: 'Nii', role: 'civilian', dialogueId: 'ringroad_commuter', path: [[52, -26], [52, -8]], speed: 1.3 },
      // Regional residents make the new towns feel lived in when Bruce reaches them.
      { key: 'man_worker', name: 'Kwesi (Kumasi)', role: 'vendor', dialogueId: 'kumasi_market', path: [[-650, -262], [-650, -238]], speed: 1.18 },
      { key: 'woman_casual', name: 'Akua (Kumasi)', role: 'civilian', dialogueId: 'kumasi_market', path: [[-540, -250], [-500, -250]], speed: 1.34 },
      { key: 'man_formal', name: 'Nana Kofi (Koforidua)', role: 'civilian', dialogueId: 'koforidua_local', path: [[650, -262], [650, -238]], speed: 1.22 },
      { key: 'woman_worker', name: 'Efe (Koforidua)', role: 'vendor', dialogueId: 'koforidua_local', path: [[520, -290], [520, -270]], speed: 1.3 },
      { key: 'man_casual', name: 'Ekow (Cape Coast)', role: 'vendor', dialogueId: 'cape_coast_fisher', path: [[-540, 590], [-500, 590]], speed: 1.2 },
      { key: 'woman_formal', name: 'Mansa (Cape Coast)', role: 'civilian', dialogueId: 'cape_coast_fisher', path: [[-650, 448], [-650, 472]], speed: 1.28 },
      { key: 'man_worker', name: 'Yakubu (Tamale)', role: 'vendor', dialogueId: 'tamale_trader', path: [[140, 820], [180, 820]], speed: 1.16 },
      { key: 'woman_casual', name: 'Zainab (Tamale)', role: 'civilian', dialogueId: 'tamale_trader', path: [[30, 690], [55, 690]], speed: 1.32 },
      { key: 'man_formal', name: 'Nii Armah (Tema)', role: 'civilian', dialogueId: 'tema_dockworker', path: [[385, 76], [405, 76]], speed: 1.22 },
      { key: 'woman_worker', name: 'Adwoa (Tema)', role: 'vendor', dialogueId: 'tema_dockworker', path: [[255, 206], [255, 184]], speed: 1.3 },
      { key: 'man_worker', name: 'Kobby (Takoradi)', role: 'vendor', dialogueId: 'takoradi_portworker', path: [[-800, 292], [-780, 292]], speed: 1.2 },
      { key: 'woman_casual', name: 'Eunice (Takoradi)', role: 'civilian', dialogueId: 'takoradi_portworker', path: [[-760, 330], [-760, 350]], speed: 1.28 },
      { key: 'woman_worker', name: 'Maame Serwaa (Kumasi)', role: 'vendor', dialogueId: 'kumasi_market', path: [[-628, -238], [-412, -238]], speed: 1.24 },
      { key: 'man_casual', name: 'Kwadwo (Kumasi)', role: 'civilian', dialogueId: 'kumasi_market', path: [[-508, -358], [-508, -142]], speed: 1.34 },
      { key: 'woman_formal', name: 'Abla (Tema)', role: 'civilian', dialogueId: 'tema_dockworker', path: [[147, 88], [363, 88]], speed: 1.3 },
      { key: 'man_worker', name: 'Nii Lante (Tema)', role: 'vendor', dialogueId: 'tema_dockworker', path: [[267, -32], [267, 184]], speed: 1.2 },
      { key: 'woman_casual', name: 'Akos (Koforidua)', role: 'vendor', dialogueId: 'koforidua_local', path: [[412, -238], [628, -238]], speed: 1.26 },
      { key: 'man_formal', name: 'Kwame Frimpong (Koforidua)', role: 'civilian', dialogueId: 'koforidua_local', path: [[532, -358], [532, -142]], speed: 1.32 },
      { key: 'woman_worker', name: 'Esi (Cape Coast)', role: 'vendor', dialogueId: 'cape_coast_fisher', path: [[-628, 472], [-412, 472]], speed: 1.22 },
      { key: 'man_casual', name: 'Kojo Mensah (Cape Coast)', role: 'civilian', dialogueId: 'cape_coast_fisher', path: [[-508, 352], [-508, 568]], speed: 1.3 },
      { key: 'woman_formal', name: 'Akua (Takoradi)', role: 'civilian', dialogueId: 'takoradi_portworker', path: [[-868, 304], [-652, 304]], speed: 1.28 },
      { key: 'man_worker', name: 'Yaw Poku (Takoradi)', role: 'vendor', dialogueId: 'takoradi_portworker', path: [[-748, 184], [-748, 400]], speed: 1.2 },
      { key: 'woman_casual', name: 'Mariam (Tamale)', role: 'vendor', dialogueId: 'tamale_trader', path: [[52, 702], [268, 702]], speed: 1.18 },
      { key: 'man_formal', name: 'Fuseini (Tamale)', role: 'civilian', dialogueId: 'tamale_trader', path: [[172, 582], [172, 798]], speed: 1.28 },
      // Regional patrol officers make wanted encounters feel local outside Accra.
      { key: 'police_officer', name: 'Officer Antwi (Kumasi)', role: 'cop', dialogueId: 'police_officer', path: [[-650, -380], [-390, -380]], speed: 1.14 },
      { key: 'police_officer', name: 'Officer Tettey (Tema)', role: 'cop', dialogueId: 'police_officer', path: [[125, -54], [385, -54]], speed: 1.12 },
      { key: 'police_officer', name: 'Officer Yakubu (Tamale)', role: 'cop', dialogueId: 'police_officer', path: [[30, 820], [290, 820]], speed: 1.16 },
    ];

    const skinTone = this.glbRegistry.getSkinTone();
    npcConfigs.forEach((cfg, idx) => {
      const root = this.worldAssets.cloneNpcRigged(cfg.key, 1.7 + (idx % 3) * 0.04);
      if (!root) return;
      applyCharacterAppearance(root, 'enemy', skinTone, idx + 2);
      const start = cfg.path[0];
      root.position.set(start[0], 0, start[1]);
      this.scene.add(root);
      const driver = createSkeletonDriver(root);
      const npcId = idx + 1;
      const npcBody = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(start[0], 0.78, start[1])
          .setGravityScale(0)
          .setLinearDamping(5.5)
          .setAngularDamping(8)
          .lockRotations()
          .setCcdEnabled(true)
      );
      const npcCollider = RAPIER.ColliderDesc.capsule(0.48, 0.30)
        .setFriction(0.72)
        .setRestitution(0)
        .setCollisionGroups(WORLD_GROUPS);
      const npcColliderBody = this.world.createCollider(npcCollider, npcBody);
      this.npcBodies.set(npcId, npcBody);
      const npc: PedestrianAgent = {
        id: npcId,
        name: cfg.name,
        role: cfg.role,
        root,
        driver,
        path: cfg.path,
        wpIdx: 1,
        speed: cfg.speed,
        seed: idx * 2.17,
        state: 'wander',
        stateTimer: 0,
        fleeDirX: 0,
        fleeDirZ: 1,
        barkCooldown: 4 + (idx % 5),
        dialogueId: cfg.dialogueId,
        hp: 30,
        crimeReported: false,
        attackCooldown: 0,
      };
      this.npcs.push(npc);
      this.npcMapByCollider.set(npcColliderBody.handle, npc);
    });
  }

  private alertNearbyNpcs(ox: number, oz: number, radius: number, kind: 'panic' | 'carjack'): void {
    let barked = false;
    for (const n of this.npcs) {
      const dx = n.root.position.x - ox;
      const dz = n.root.position.z - oz;
      const d = Math.hypot(dx, dz);
      if (d <= radius) {
        const len = Math.max(0.01, d);
        if (n.state === 'defeated' || n.state === 'falling') continue;
        if (n.role === 'cop') {
          // Patrol officers hold position, face the disturbance and issue a clear warning.
          n.state = 'idleChat';
          n.stateTimer = 2.8;
          n.root.rotation.y = Math.atan2(ox - n.root.position.x, oz - n.root.position.z);
          if (!barked && d < 26) {
            barked = true;
            this.voiceBank.speak('megaphoneWarning', 0.9, 1.02, true);
          }
          continue;
        }
        const response = getPedestrianThreatResponse(
          n.role,
          kind === 'panic' ? 'gunshot' : 'carjack',
          n.seed,
        );
        n.state = response.state;
        n.stateTimer = response.duration;
        if (response.state === 'fleePanic') {
          n.fleeDirX = dx / len;
          n.fleeDirZ = dz / len;
        }
        if (response.state === 'fightBack') n.attackCooldown = 0;
        if (!barked && d < 20) {
          barked = true;
          this.voiceBank.speak(kind, 0.95 + Math.random() * 0.25, 1.15);
        }
      }
    }
  }

  private tryTalkNearestNpc(): boolean {
    if (!this.nearestNpc || this.activeVehicle) return false;
    const npc = this.nearestNpc;
    const tree = DIALOGUE_TREES[npc.dialogueId] ?? DIALOGUE_TREES.makola_vendor;
    this.activeNpcTree = tree;
    this.activeNpcId = npc.id;
    this.activeNpcReplyText = tree.prompt;
    this.npcAwaitingChoice = true;
    this.activeNpcReplyTimer = 14.0;
    npc.state = 'idleChat';
    npc.stateTimer = 14.0;
    this.voiceBank.speakText(tree.prompt, npc.role === 'vendor' ? 1.12 : 0.98, 1.03, true);
    return true;
  }

  public respondToNpcDialogue(positive: boolean): void {
    if (!this.activeNpcTree || !this.npcAwaitingChoice) return;
    const npc = this.npcs.find((candidate) => candidate.id === this.activeNpcId);
    const player = this.playerBody?.translation();
    const distance = npc && player
      ? Math.hypot(npc.root.position.x - player.x, npc.root.position.z - player.z)
      : Number.POSITIVE_INFINITY;
    if (!npc || !canResolveNpcDialogue(npc.state, distance)) {
      this.activeNpcTree = null;
      this.activeNpcId = null;
      this.activeNpcReplyText = null;
      this.activeNpcReplyTimer = 0;
      this.npcAwaitingChoice = false;
      this.setStatusNote('Conversation interrupted · Stay close to the speaker', 2.2);
      this.emitHud();
      return;
    }
    const tree = this.activeNpcTree;
    this.npcAwaitingChoice = false;
    this.activeNpcId = null;
    this.activeNpcReplyText = positive ? tree.positiveReply : tree.negativeReply;
    this.activeNpcReplyTimer = 4.2;

    if (positive) {
      this.voiceBank.speakText(tree.positiveReply, 1.06, 1.05, true);
      if (tree.positiveReward === 'health') {
        this.health = Math.min(this.maxHealth, this.health + 18);
        this.setStatusNote('Trader shared water (+18 HP)', 1.5);
      } else if (tree.positiveReward === 'stamina') {
        this.stamina = 100;
        this.setStatusNote('Stamina restored!', 1.3);
      } else {
        this.score += 100;
        const previousRespect = this.respect;
        this.respect += 1;
        this.applyStreetRankUpgrade(previousRespect);
        this.setStatusNote('Street intel (+100) · Respect +1', 1.3);
      }
    } else {
      this.voiceBank.speakText(tree.negativeReply, 0.9, 1.08, true);
      if (tree.negativeEffect === 'wanted') {
        this.addWantedHeat(0.8);
      } else if (tree.negativeEffect === 'scare') {
        const pp = this.playerBody.translation();
        this.alertNearbyNpcs(pp.x, pp.z, 22, 'panic');
      }
    }
    this.emitHud();
  }

  private updateNpcs(dt: number): void {
    this.policeContactCooldown = Math.max(0, this.policeContactCooldown - dt);
    const pPos = this.playerBody ? this.playerBody.translation() : { x: 0, y: 0, z: 0 };
    let closest: PedestrianAgent | null = null;
    let closestDist = 4.0;
    const npcPointBlocked = (x: number, z: number): boolean =>
      this.cityBoxes.some((box) => Math.abs(x - box.x) < box.hw + 0.42 && Math.abs(z - box.z) < box.hd + 0.42);

    // SanAndreasUnity-style aimed-at reactions: resolve only the nearest living
    // pedestrian in the camera cone, and ignore targets hidden behind buildings.
    if (this.isAiming && !this.activeVehicle) {
      const aimDirection = this.camera.getWorldDirection(_v3);
      const aimOrigin = this.camera.position;
      let aimedNpc: PedestrianAgent | null = null;
      let aimedDistance = 42;
      for (const candidate of this.npcs) {
        if (candidate.state === 'defeated' || candidate.state === 'falling') continue;
        const target = this.npcBodies.get(candidate.id)?.translation();
        if (!target) continue;
        const distance = Math.hypot(target.x - aimOrigin.x, target.z - aimOrigin.z);
        if (distance >= aimedDistance) continue;
        if (!isPedestrianAimedAt(
          aimOrigin,
          target,
          aimDirection,
          42,
          0.992,
        )) continue;
        if (isPursuitPathBlocked(aimOrigin, target, this.cityBoxes, 0.35)) continue;
        aimedNpc = candidate;
        aimedDistance = distance;
      }
      if (aimedNpc && aimedNpc.state !== 'cower' && aimedNpc.state !== 'fightBack') {
        const response = getPedestrianThreatResponse(aimedNpc.role, 'aimedAt', aimedNpc.seed);
        aimedNpc.state = response.state;
        aimedNpc.stateTimer = response.duration;
        if (response.state === 'fightBack') aimedNpc.attackCooldown = 0;
      }
    }

    if (this.activeNpcReplyTimer > 0) {
      this.activeNpcReplyTimer -= dt;
      if (this.activeNpcReplyTimer <= 0) {
        this.activeNpcTree = null;
        this.activeNpcId = null;
        this.activeNpcReplyText = null;
        this.npcAwaitingChoice = false;
      }
    }
    if (this.npcAwaitingChoice && this.activeNpcId !== null) {
      const speaker = this.npcs.find((candidate) => candidate.id === this.activeNpcId);
      const distance = speaker
        ? Math.hypot(speaker.root.position.x - pPos.x, speaker.root.position.z - pPos.z)
        : Number.POSITIVE_INFINITY;
      if (!speaker || !canResolveNpcDialogue(speaker.state, distance)) {
        this.activeNpcTree = null;
        this.activeNpcId = null;
        this.activeNpcReplyText = null;
        this.activeNpcReplyTimer = 0;
        this.npcAwaitingChoice = false;
        this.setStatusNote('Conversation interrupted', 1.8);
      }
    }

    for (const n of this.npcs) {
      if (n.state === 'falling') {
        n.stateTimer += dt;
        const fall = THREE.MathUtils.clamp(n.stateTimer / 0.42, 0, 1);
        const easedFall = fall * fall * (3 - 2 * fall);
        n.root.rotation.z = (Math.PI * 0.5) * easedFall;
        n.root.position.y = 0.22 * easedFall;
        if (fall >= 1) n.state = 'defeated';
        continue;
      }
      if (n.state === 'defeated') continue;
      const body = this.npcBodies.get(n.id);
      if (!body || !this.world.bodies.contains(body.handle)) continue;

      // Rapier owns the pedestrian position. Visuals are only synchronized to the solved body,
      // so people collide with buildings, props, the player and other physical actors.
      const bodyPos = body.translation();
      n.root.position.set(bodyPos.x, bodyPos.y - 0.78, bodyPos.z);
      const distPlayer = Math.hypot(bodyPos.x - pPos.x, bodyPos.z - pPos.z);
      let npcDt = dt;
      const npcLodState = this.npcLodState.get(n.id) ?? { tier: 2, elapsed: 0 };
      const npcLod = stepNativeSimulationLod({
        distanceToPlayer: distPlayer,
        previousTier: npcLodState.tier,
        playerFocused: this.activeNpcId === n.id || (this.isAiming && distPlayer < 42),
        missionRelevant: n.role === 'cop' && this.wantedLevel > 0,
      });
      if (npcLod) {
        npcLodState.tier = npcLod.tierId;
        npcLodState.elapsed += dt;
        if (npcLod.tier === 'dormant') {
          npcLodState.elapsed = 0;
          this.npcLodState.set(n.id, npcLodState);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          continue;
        }
        if (npcLod.tier === 'reduced') {
          if (npcLodState.elapsed < npcLod.tickIntervalSeconds) {
            this.npcLodState.set(n.id, npcLodState);
            continue;
          }
          npcDt = npcLodState.elapsed;
          npcLodState.elapsed = 0;
        } else {
          npcLodState.elapsed = 0;
        }
        this.npcLodState.set(n.id, npcLodState);
      }
      if (n.barkCooldown > 0) n.barkCooldown -= npcDt;

      if (distPlayer < closestDist && n.state !== 'fleePanic' && !this.activeVehicle) {
        closestDist = distPlayer;
        closest = n;
      }

      let moveX = 0;
      let moveZ = 0;
      let poseSpeed = 0;
      let nativeNavigationMode: 'seek' | 'flee' | null = null;
      let nativeNavigationTargetX = 0;
      let nativeNavigationTargetZ = 0;

      // Foot patrols actively close in when a wanted incident is nearby. They
      // pursue the live vehicle position when Bruce is driving, not the parked
      // on-foot physics body, and fall back to their beat when the incident clears.
      const pursuitTarget = this.activeVehicle?.pos ?? pPos;
      const pursuit = n.role === 'cop'
        ? getPoliceFootPursuit(bodyPos, pursuitTarget, this.wantedLevel)
        : null;
      if (pursuit) {
        const waypoint = getPursuitAvoidanceWaypoint(bodyPos, pursuitTarget, this.cityBoxes, 0.8);
        const routeBlocked = !waypoint && isPursuitPathBlocked(bodyPos, pursuitTarget, this.cityBoxes, 0.8);
        if (waypoint) {
          const dx = waypoint.x - bodyPos.x;
          const dz = waypoint.z - bodyPos.z;
          const distance = Math.max(0.001, Math.hypot(dx, dz));
          moveX = (dx / distance) * pursuit.speed;
          moveZ = (dz / distance) * pursuit.speed;
        } else if (!routeBlocked) {
          moveX = pursuit.velocityX;
          moveZ = pursuit.velocityZ;
        }
        // If every safe corner is obstructed, hold position instead of
        // reverting to the direct line through a building.
        poseSpeed = routeBlocked ? 0 : pursuit.speed;
        const aim = waypoint ?? (routeBlocked ? bodyPos : pursuitTarget);
        n.root.rotation.y = dampAngle(
          n.root.rotation.y,
          Math.atan2(aim.x - bodyPos.x, aim.z - bodyPos.z),
          9.0,
          npcDt,
        );
        if (n.barkCooldown <= 0) {
          n.barkCooldown = 6.5;
          this.voiceBank.speak('megaphoneWarning', 0.92, 1.08, true);
        }
      } else if (n.role === 'cop' && this.wantedLevel > 0 && Math.hypot(pursuitTarget.x - bodyPos.x, pursuitTarget.z - bodyPos.z) <= 2.8) {
        n.root.rotation.y = dampAngle(
          n.root.rotation.y,
          Math.atan2(pursuitTarget.x - bodyPos.x, pursuitTarget.z - bodyPos.z),
          10,
          npcDt,
        );
        n.driver?.poseStory(this.simTime + n.seed, 'panicked');
        // At higher wanted tiers officers close distance and use a controlled
        // close-range takedown. Dodge and block continue to mitigate the hit.
        if (!this.activeVehicle && this.policeContactCooldown <= 0) {
          const contactDamage = getPoliceContactDamage(this.wantedLevel);
          if (contactDamage > 0) {
            this.policeContactCooldown = 1.45;
            this.damagePlayer(contactDamage);
            this.setStatusNote('Police close in · Break away or defend yourself', 1.25);
          }
        }
      } else if (n.state === 'fightBack') {
        n.stateTimer -= npcDt;
        n.attackCooldown = Math.max(0, (n.attackCooldown ?? 0) - npcDt);
        const target = this.activeVehicle?.pos ?? pPos;
        const dx = target.x - bodyPos.x;
        const dz = target.z - bodyPos.z;
        const distance = Math.max(0.001, Math.hypot(dx, dz));
        const attackRange = this.activeVehicle ? 3.2 : 1.75;
        if (distance > attackRange) {
          const gangSpeed = 4.15;
          moveX = (dx / distance) * gangSpeed;
          moveZ = (dz / distance) * gangSpeed;
          poseSpeed = gangSpeed;
        } else if (!this.activeVehicle && n.attackCooldown <= 0) {
          n.attackCooldown = 1.35;
          this.damagePlayer(6);
          this.setStatusNote(`${n.name} is fighting back · Break away`, 1.1);
        }
        n.root.rotation.y = dampAngle(n.root.rotation.y, Math.atan2(dx, dz), 9, npcDt);
        if (n.stateTimer <= 0) {
          n.state = 'wander';
          n.attackCooldown = 0;
        }
      } else if (n.state === 'fleePanic') {
        n.stateTimer -= npcDt;
        const fleeSpeed = 5.6;
        moveX = n.fleeDirX * fleeSpeed;
        moveZ = n.fleeDirZ * fleeSpeed;
        nativeNavigationMode = 'flee';
        nativeNavigationTargetX = bodyPos.x - n.fleeDirX * 10;
        nativeNavigationTargetZ = bodyPos.z - n.fleeDirZ * 10;
        poseSpeed = fleeSpeed;
        n.root.rotation.y = dampAngle(n.root.rotation.y, Math.atan2(n.fleeDirX, n.fleeDirZ), 10, npcDt);
        if (n.stateTimer <= 0) n.state = 'wander';
      } else if (n.state === 'cower') {
        n.stateTimer -= npcDt;
        if (distPlayer < 55) n.driver?.poseStory(this.simTime + n.seed, 'panicked');
        if (n.stateTimer <= 0) n.state = 'wander';
      } else if (n.state === 'idleChat') {
        n.stateTimer -= npcDt;
        n.root.rotation.y = dampAngle(
          n.root.rotation.y,
          Math.atan2(pPos.x - bodyPos.x, pPos.z - bodyPos.z),
          6.5,
          npcDt
        );
        n.driver?.poseStory(this.simTime + n.seed, 'talking');
        if (n.stateTimer <= 0 || distPlayer > 8.5) n.state = 'wander';
      } else {
        const wp = n.path[n.wpIdx % n.path.length];
        const dx = wp[0] - bodyPos.x;
        const dz = wp[1] - bodyPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.8) {
          n.wpIdx = (n.wpIdx + 1) % n.path.length;
        } else {
          moveX = (dx / d) * n.speed;
          moveZ = (dz / d) * n.speed;
          poseSpeed = n.speed;
          n.root.rotation.y = dampAngle(n.root.rotation.y, Math.atan2(dx, dz), 6.5, npcDt);
        }
        const navigationWaypoint = n.path[n.wpIdx % n.path.length];
        nativeNavigationMode = 'seek';
        nativeNavigationTargetX = navigationWaypoint[0];
        nativeNavigationTargetZ = navigationWaypoint[1];
        if (distPlayer < 60) n.driver?.poseCivilian(this.simTime + n.seed, n.speed);
        if (distPlayer < 5.5 && n.barkCooldown <= 0 && this.phase === 'playing') {
          n.barkCooldown = 9 + Math.random() * 8;
          this.setStatusNote(`${n.name}: "${this.voiceBank.speak('greet', 0.96 + (n.id % 4) * 0.08, 1.06)}"`, 2.0);
        }
      }

      const nativeMaxSpeed = nativeNavigationMode === 'flee' ? 5.6 : n.speed;
      const currentNpcVelocity = body.linvel();
      // Reuse one bounded scratch array; only footprints within the local steering
      // radius are copied into WASM, avoiding a full-city map/allocation per NPC.
      const nativeNpcObstacles = this.nativeNpcObstacleScratch;
      nativeNpcObstacles.length = 0;
      for (const box of this.nativeCityObstacleFootprints) {
        const ox = bodyPos.x - box.centerX;
        const oz = bodyPos.z - box.centerZ;
        const double searchRadius = 28 + Math.hypot(box.halfWidth, box.halfDepth);
        if (ox * ox + oz * oz > searchRadius * searchRadius) continue;
        nativeNpcObstacles.push(box);
        if (nativeNpcObstacles.length === 128) break;
      }
      const nativeNavigation = nativeNavigationMode
        ? stepNativePedestrianNavigation({
            mode: nativeNavigationMode,
            positionX: bodyPos.x, positionZ: bodyPos.z,
            velocityX: currentNpcVelocity.x, velocityZ: currentNpcVelocity.z,
            targetX: nativeNavigationTargetX, targetZ: nativeNavigationTargetZ,
            maxSpeed: nativeMaxSpeed,
            maxAcceleration: 8.0, arrivalRadius: 0.8, deltaSeconds: npcDt,
          }, nativeNpcObstacles)
        : null;
      if (nativeNavigation) {
        // Apply C++ bounded acceleration to Rapier's current velocity.
        // Rapier still resolves movement against world geometry.
        moveX = currentNpcVelocity.x + nativeNavigation.accelerationX * npcDt;
        moveZ = currentNpcVelocity.z + nativeNavigation.accelerationZ * npcDt;
        const nativeSpeed = Math.hypot(moveX, moveZ);
        if (nativeSpeed > nativeMaxSpeed && nativeSpeed > 1e-8) {
          const scale = nativeMaxSpeed / nativeSpeed;
          moveX *= scale;
          moveZ *= scale;
        }
        poseSpeed = Math.hypot(moveX, moveZ);
        if (!nativeNavigation.arrived) {
          n.root.rotation.y = dampAngle(n.root.rotation.y, nativeNavigation.headingRadians, 7.5, npcDt);
        }
      }

      // Keep the TypeScript point-avoidance path as the fallback when WebAssembly is absent.
      const desiredSpeed = Math.hypot(moveX, moveZ);
      if (!nativeNavigation && desiredSpeed > 0.1 && npcPointBlocked(bodyPos.x + moveX * 0.42, bodyPos.z + moveZ * 0.42)) {
        const leftX = -moveZ / desiredSpeed;
        const leftZ = moveX / desiredSpeed;
        const rightX = moveZ / desiredSpeed;
        const rightZ = -moveX / desiredSpeed;
        const leftFree = !npcPointBlocked(bodyPos.x + leftX * 1.1, bodyPos.z + leftZ * 1.1);
        const rightFree = !npcPointBlocked(bodyPos.x + rightX * 1.1, bodyPos.z + rightZ * 1.1);
        if (leftFree || rightFree) {
          const chooseLeft = leftFree && (!rightFree || n.id % 2 === 0);
          moveX = (chooseLeft ? leftX : rightX) * desiredSpeed;
          moveZ = (chooseLeft ? leftZ : rightZ) * desiredSpeed;
          n.root.rotation.y = dampAngle(n.root.rotation.y, Math.atan2(moveX, moveZ), 7.5, npcDt);
        } else {
          moveX = 0;
          moveZ = 0;
        }
      }

      // Let the solver stop pedestrians at solid geometry and resolve body-to-body contacts.
      body.setLinvel({ x: moveX, y: 0, z: moveZ }, true);
      if (poseSpeed > 2.0 && distPlayer < 62) {
        if (n.state === 'fightBack') {
          n.driver?.poseStory(this.simTime * 1.9 + n.seed, 'jog');
        } else {
          n.driver?.poseCivilian(this.simTime * 1.9 + n.seed, poseSpeed);
        }
      }
    }

    this.nearestNpc = closest;
  }

  private resetVehicles(): void {
    this.audio.setEngineLoop(false, 0);
    this.audio.setRadioStation(0);
    this.radioIndex = 0;
    this.spawnAccraVehicles();
  }

  private enterNearestVehicle(): boolean {
    if (!this.nearestVehicle || this.nearestVehicle.destroyed || this.vehicleInteraction) return false;
    const v = this.nearestVehicle;
    v.tuningLevel = this.garageTuning[v.kind] ?? 0;
    v.hp = Math.min(v.hp, v.handling.maxHp * getGarageTuningStats(v.tuningLevel).armourMultiplier);
    this.isRolling = false;
    this.isVaulting = false;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isAiming = false;
    this.aimKeyHeld = false;
    this.vehicleCamYawOffset = 0;

    if (v.isTraffic) {
      v.isTraffic = false;
      this.addWantedHeat(v.kind === 'police' ? 1.8 : 0.85);
      this.voiceBank.speak('protagonistCarjack', 0.92, 1.1);
      this.alertNearbyNpcs(v.pos.x, v.pos.z, 18, 'carjack');
      const distName = this.accraCity.getDistrictName(v.pos.x, v.pos.z);
      this.scannerStitcher.enqueueCrimeCallout(
        'carjack',
        v.handling.name,
        distName,
        (dur) => this.audio.playScannerStaticBed(dur)
      );
    } else if (v.isPoliceChaser || v.kind === 'police' || v.kind === 'heli') {
      v.isPoliceChaser = false;
      if (v.kind === 'police' || v.kind === 'heli') this.addWantedHeat(1.2);
    }

    const current = this.playerBody.translation();
    const sideX = Math.cos(v.yaw);
    const sideZ = -Math.sin(v.yaw);
    const sideDot = (current.x - v.pos.x) * sideX + (current.z - v.pos.z) * sideZ;
    const side = sideDot >= 0 ? 1 : -1;
    const door = new THREE.Vector3(
      v.pos.x + sideX * side * (v.handling.halfW + 0.72),
      v.pos.y + PLAYER_FOOT_OFFSET,
      v.pos.z + sideZ * side * (v.handling.halfW + 0.72)
    );
    const finish = new THREE.Vector3(v.pos.x, v.pos.y + PLAYER_FOOT_OFFSET + 0.3, v.pos.z);
    this.vehicleInteraction = {
      vehicle: v,
      mode: 'enter',
      elapsed: 0,
      duration: v.kind === 'bike' || v.kind === 'bmx' ? 1.05 : 1.2,
      side,
      start: new THREE.Vector3(current.x, current.y, current.z),
      door,
      finish,
      bailVelocity: new THREE.Vector3(),
      bailSpeed: 0,
    };
    v.doorOpen = v.doorPivots.length > 0;
    if (v.doorPivots.length > 0) this.audio.playCarDoor(true);
    this.setStatusNote(v.kind === 'bike' || v.kind === 'bmx' ? 'Mounting bike…' : 'Opening door…', 1.0);
    this.emitHud();
    return true;
  }

  private exitVehicle(): void {
    const v = this.activeVehicle;
    if (!v || this.vehicleInteraction) return;
    this.heroRideDriver = null;

    // Pick a clear side before starting the exit animation.
    const sideDist = v.handling.halfW + 1.25;
    let side = 1;
    let ex = v.pos.x + Math.cos(v.yaw) * sideDist;
    let ez = v.pos.z - Math.sin(v.yaw) * sideDist;
    for (const box of this.cityBoxes) {
      if (Math.abs(ex - box.x) < box.hw + 0.6 && Math.abs(ez - box.z) < box.hd + 0.6) {
        side = -1;
        ex = v.pos.x - Math.cos(v.yaw) * sideDist;
        ez = v.pos.z + Math.sin(v.yaw) * sideDist;
        break;
      }
    }

    const current = this.playerBody.translation();
    const bailSpeed = Math.hypot(v.vel.x, v.vel.z);
    const finish = new THREE.Vector3(
      ex,
      Math.max(PLAYER_FOOT_OFFSET + 0.15, v.pos.y + PLAYER_FOOT_OFFSET + 0.1),
      ez
    );
    this.vehicleInteraction = {
      vehicle: v,
      mode: 'exit',
      elapsed: 0,
      duration: 0.9,
      side,
      start: new THREE.Vector3(current.x, current.y, current.z),
      door: finish.clone(),
      finish,
      bailVelocity: new THREE.Vector3(v.vel.x * 0.32, bailSpeed > 10 ? 2.4 : 0, v.vel.z * 0.32),
      bailSpeed,
    };
    v.doorOpen = v.doorPivots.length > 0;
    if (v.doorPivots.length > 0) this.audio.playCarDoor(true);
    this.setStatusNote('Exiting vehicle…', 0.9);
  }

  private updateVehicleInteraction(dt: number): void {
    const interaction = this.vehicleInteraction;
    if (!interaction) return;
    const { vehicle, mode } = interaction;
    interaction.elapsed = Math.min(interaction.duration, interaction.elapsed + dt);
    const t = interaction.elapsed / interaction.duration;
    const eased = t * t * (3 - 2 * t);

    const point = new THREE.Vector3();
    if (mode === 'enter') {
      if (t < 0.72) {
        point.lerpVectors(interaction.start, interaction.door, eased / 0.72);
      } else {
        point.lerpVectors(interaction.door, interaction.finish, (t - 0.72) / 0.28);
      }
    } else {
      point.lerpVectors(interaction.start, interaction.finish, eased);
    }
    const before = this.playerBody.translation();
    const vx = (point.x - before.x) / Math.max(0.001, dt);
    const vz = (point.z - before.z) / Math.max(0.001, dt);
    this.playerBody.setTranslation({ x: point.x, y: point.y, z: point.z }, true);
    this.playerBody.setLinvel({ x: vx, y: 0, z: vz }, true);
    this.playerVel = { x: vx, y: 0, z: vz };
    this.actualSpeed = Math.min(2.4, Math.hypot(vx, vz));
    this.grounded = true;
    this.heroYaw = vehicle.yaw + (interaction.side > 0 ? Math.PI / 2 : -Math.PI / 2);
    if (this.heroRig) this.heroRig.root.visible = mode === 'exit' || t < 0.98;

    if (interaction.elapsed < interaction.duration) return;

    if (mode === 'enter') {
      this.activeVehicle = vehicle;
      claimVehicleForPlayer(vehicle);
      this.lastDrivenVehicleId = vehicle.id;
      this.playerBody.setTranslation(
        { x: interaction.finish.x, y: interaction.finish.y, z: interaction.finish.z },
        true
      );
      const isBike = vehicle.kind === 'bike' || vehicle.kind === 'bmx';
      this.heroRideDriver = isBike && this.heroRig?.glbWrapper
        ? createSkeletonDriver(this.heroRig.glbWrapper)
        : null;
      if (this.heroRig) this.heroRig.root.visible = isBike;
      vehicle.doorOpen = false;
      if (vehicle.doorPivots.length > 0) this.audio.playCarDoor(false);
      this.audio.setRadioStation(this.radioIndex, false);
      this.setStatusNote(`${vehicle.handling.isHeli || vehicle.handling.isPlane ? 'Piloting' : 'Driving'} ${vehicle.handling.name}`, 1.4);
    } else {
      this.activeVehicle = null;
      vehicle.doorOpen = false;
      if (vehicle.doorPivots.length > 0) this.audio.playCarDoor(false);
      this.audio.setEngineLoop(false, 0);
      this.audio.setRadioStation(0, false);
      this.playerBody.setTranslation(
        { x: interaction.finish.x, y: interaction.finish.y, z: interaction.finish.z },
        true
      );
      this.playerBody.setLinvel(
        { x: interaction.bailVelocity.x, y: interaction.bailVelocity.y, z: interaction.bailVelocity.z },
        true
      );
      this.playerVel = {
        x: interaction.bailVelocity.x,
        y: interaction.bailVelocity.y,
        z: interaction.bailVelocity.z,
      };
      this.heroYaw = vehicle.yaw;
      this.camYaw = vehicle.yaw + Math.PI;
      this.vehicleCamYawOffset = 0;
      if (this.heroRig) this.heroRig.root.visible = true;
      if (interaction.bailSpeed > 10 && !vehicle.handling.isHeli && !vehicle.handling.isPlane) {
        this.isRolling = true;
        this.rollProgress = 0;
        this.actionDirX = Math.sin(vehicle.yaw);
        this.actionDirZ = Math.cos(vehicle.yaw);
        this.setStatusNote('Bailed Out!', 1.2);
        this.audio.playRoll();
      } else {
        this.setStatusNote('On foot', 1.0);
      }
      this.emitHud();
    }

    this.vehicleInteraction = null;
  }

  private cycleRadio(): void {
    this.radioIndex = (this.radioIndex + 1) % RADIO_STATIONS.length;
    this.audio.setRadioStation(this.radioIndex);
    this.setStatusNote(RADIO_STATIONS[this.radioIndex], 1.4);
    this.emitHud();
  }

  private cycleTimeOfDay(): void {
    const order: TimeOfDayMode[] = ['afternoon', 'sunset', 'night', 'dumsor'];
    const idx = order.indexOf(this.timeOfDay);
    this.timeOfDay = order[(idx + 1) % order.length];
    const hourMap: Record<TimeOfDayMode, number> = {
      afternoon: 14.5,
      sunset: 17.5,
      night: 22.5,
      dumsor: 20.2,
    };
    this.clockHours = hourMap[this.timeOfDay];
    const labels: Record<TimeOfDayMode, string> = {
      afternoon: 'Time: Accra Afternoon',
      sunset: 'Time: Golden Sunset',
      night: 'Time: Accra Night',
      dumsor: 'Time: Dumsor Blackout',
    };
    this.setStatusNote(labels[this.timeOfDay], 1.4);
    this.emitHud();
  }

  public cycleStyle(): void {
    this.combat.style = cycleFightingStyle(this.combat.style);
    const def = FIGHTING_STYLES[this.combat.style];
    this.setStatusNote(`Style: ${def.name}`, 1.4);
    this.emitHud();
  }

  private triggerDodge(): void {
    if (this.phase !== 'playing' || this.activeVehicle || this.combat.isSwimming) return;
    if (this.combat.dodgeTimer > 0 || this.combat.dodgeCooldown > 0 || this.stamina < 12) return;
    this.stamina = Math.max(0, this.stamina - 12);
    this.combat.activeMove = null;
    this.combat.dodgeTimer = 0.28;
    this.combat.dodgeCooldown = 0.45;
    let dx = 0;
    let dz = 0;
    const fX = -Math.sin(this.camYaw);
    const fZ = -Math.cos(this.camYaw);
    const rX = Math.cos(this.camYaw);
    const rZ = -Math.sin(this.camYaw);
    if (this.held.has('KeyW')) { dx += fX; dz += fZ; }
    if (this.held.has('KeyS')) { dx -= fX; dz -= fZ; }
    if (this.held.has('KeyD')) { dx += rX; dz += rZ; }
    if (this.held.has('KeyA')) { dx -= rX; dz -= rZ; }
    const len = Math.hypot(dx, dz);
    if (len < 0.05) {
      // Default weave backward-right relative to hero heading
      dx = -Math.sin(this.heroYaw);
      dz = -Math.cos(this.heroYaw);
    } else {
      dx /= len;
      dz /= len;
    }
    this.combat.dodgeDirX = dx;
    this.combat.dodgeDirZ = dz;
    this.audio.playRoll();
  }

  private triggerMeleeAttack(kind: 'light' | 'heavy'): void {
    if (this.phase !== 'playing' || this.activeVehicle || this.combat.isSwimming) return;
    if (this.combat.dodgeTimer > 0) return;
    if (this.combat.activeMove) {
      // Input buffering during last 55% of swing so 3-hit combos feel crisp!
      const prog = this.combat.moveTimer / Math.max(0.05, this.combat.activeMove.duration);
      if (prog >= 0.35) this.combat.bufferedAttack = kind;
      return;
    }

    const style = FIGHTING_STYLES[this.combat.style];
    let moveKey: 'light1' | 'light2' | 'light3' | 'heavy';
    if (kind === 'heavy') {
      moveKey = 'heavy';
      this.combat.comboStep = 0;
    } else {
      if (this.combat.comboStep === 1 && this.combat.comboResetTimer > 0) {
        moveKey = 'light2';
        this.combat.comboStep = 2;
      } else if (this.combat.comboStep === 2 && this.combat.comboResetTimer > 0) {
        moveKey = 'light3';
        this.combat.comboStep = 0;
      } else {
        moveKey = 'light1';
        this.combat.comboStep = 1;
      }
    }

    const move = style.moves[moveKey];
    if (this.stamina < move.staminaCost) {
      this.setStatusNote('Low stamina', 0.8);
      return;
    }
    this.stamina = Math.max(0, this.stamina - move.staminaCost);
    this.combat.activeMove = move;
    this.combat.moveTimer = 0;
    this.combat.comboResetTimer = 0.85;
    this.combat.hitIdsThisSwing.clear();
    this.combat.bufferedAttack = null;
    this.combat.isBlocking = false;

    // Step lunge toward facing direction
    const fwdX = Math.sin(this.heroYaw);
    const fwdZ = Math.cos(this.heroYaw);
    this.playerVel.x = fwdX * move.lungeSpeed;
    this.playerVel.z = fwdZ * move.lungeSpeed;
    this.audio.playRoll();
  }

  private updateMeleeAndSwim(dt: number, pPos: { x: number; y: number; z: number }): void {
    // 1. Decay hit-stop, combo & dodge timers
    this.combat.dodgeCooldown = Math.max(0, this.combat.dodgeCooldown - dt);
    this.combat.comboResetTimer = Math.max(0, this.combat.comboResetTimer - dt);
    if (this.combat.comboResetTimer <= 0 && !this.combat.activeMove) {
      this.combat.comboStep = 0;
    }
    if (this.combat.hitStopTimer > 0) {
      this.combat.hitStopTimer = Math.max(0, this.combat.hitStopTimer - dt);
    }

    // 2. Active directional dodge weave
    if (this.combat.dodgeTimer > 0) {
      this.combat.dodgeTimer = Math.max(0, this.combat.dodgeTimer - dt);
      const weaveSpd = 10.6;
      this.playerVel.x = this.combat.dodgeDirX * weaveSpd;
      this.playerVel.z = this.combat.dodgeDirZ * weaveSpd;
    }

    // 3. Active melee swing hitbox sweep (enemies + destructible props + crates!)
    const move = this.combat.activeMove;
    if (move) {
      const style = FIGHTING_STYLES[this.combat.style];
      const hitStopScale = this.combat.hitStopTimer > 0 ? 0.12 : 1.0;
      this.combat.moveTimer += dt * style.speedMult * hitStopScale;
      const prog = this.combat.moveTimer / Math.max(0.05, move.duration);

      if (prog >= move.hitStart && prog <= move.hitEnd) {
        const fwdX = Math.sin(this.heroYaw);
        const fwdZ = Math.cos(this.heroYaw);
        const effDmg = move.damage * style.damageMult;

        for (const e of this.enemies) {
          if (!e.alive || this.combat.hitIdsThisSwing.has(e.id)) continue;
          const ep = e.body.translation();
          const dx = ep.x - pPos.x;
          const dz = ep.z - pPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > move.range || Math.abs(ep.y - pPos.y) > 2.2) continue;
          const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
          if (dot < move.arcCos) continue;

          this.combat.hitIdsThisSwing.add(e.id);
          const dir = new THREE.Vector3(dx, 0.28, dz).normalize();
          this.damageEnemy(e, effDmg, dir, new THREE.Vector3(ep.x, ep.y + 0.4, ep.z));
          e.body.applyImpulse({ x: dir.x * move.knockback, y: move.triggersHeavyKnockdown ? 3.8 : 1.0, z: dir.z * move.knockback }, true);
          this.combat.hitStopTimer = Math.max(this.combat.hitStopTimer, move.hitStop);
          this.combat.meleeHitCount += 1;
          this.shakeIntensity = Math.max(this.shakeIntensity, move.triggersHeavyKnockdown ? 0.34 : 0.16);
          this.hitMarker = 1.0;
          this.spawnSparks(new THREE.Vector3(ep.x, ep.y + 0.5, ep.z), move.triggersHeavyKnockdown ? 12 : 6, move.sparkColor, 5.4);
          this.audio.playCrateBreak();
        }

        // Pedestrians can be struck by melee attacks too: they react, flee or fall when health is exhausted.
        for (const npc of this.npcs) {
          const hitId = 30000 + npc.id;
          if (npc.state === 'defeated' || npc.state === 'falling' || this.combat.hitIdsThisSwing.has(hitId)) continue;
          const dx = npc.root.position.x - pPos.x;
          const dz = npc.root.position.z - pPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > move.range || dist < 0.01) continue;
          const dot = (dx * fwdX + dz * fwdZ) / dist;
          if (dot < move.arcCos) continue;

          this.combat.hitIdsThisSwing.add(hitId);
          const dir = new THREE.Vector3(dx, 0.3, dz).normalize();
          const npcBody = this.npcBodies.get(npc.id);
          if (npcBody) {
            npcBody.applyImpulse({
              x: dir.x * move.knockback * 0.65,
              y: move.triggersHeavyKnockdown ? 3.0 : 1.0,
              z: dir.z * move.knockback * 0.65,
            }, true);
          }
          this.damageNpc(npc, effDmg, dir, new THREE.Vector3(npc.root.position.x, 1.0, npc.root.position.z), 'melee');
          this.combat.hitStopTimer = Math.max(this.combat.hitStopTimer, move.hitStop * 0.65);
          this.combat.meleeHitCount += 1;
          this.spawnSparks(new THREE.Vector3(npc.root.position.x, 0.85, npc.root.position.z), 5, move.sparkColor, 3.2);
        }

        // Melee strikes can also smash wooden crates & street props!
        for (let cIdx = 0; cIdx < this.destructibleCrates.length; cIdx++) {
          const c = this.destructibleCrates[cIdx];
          if (c.broken || this.combat.hitIdsThisSwing.has(10000 + cIdx)) continue;
          const dx = c.pos.x - pPos.x;
          const dz = c.pos.z - pPos.z;
          if (Math.hypot(dx, dz) <= move.range + 0.5) {
            this.combat.hitIdsThisSwing.add(10000 + cIdx);
            this.damageCrate(c, effDmg, c.pos);
            this.combat.hitStopTimer = Math.max(this.combat.hitStopTimer, move.hitStop * 0.7);
          }
        }
        for (const prop of this.destructibleStreetProps) {
          if (prop.detached || prop.broken || this.combat.hitIdsThisSwing.has(20000 + prop.id)) continue;
          const dx = prop.pos.x - pPos.x;
          const dz = prop.pos.z - pPos.z;
          if (Math.hypot(dx, dz) <= move.range + prop.radius) {
            this.combat.hitIdsThisSwing.add(20000 + prop.id);
            prop.hp -= effDmg;
            this.spawnSparks(new THREE.Vector3(prop.pos.x, prop.pos.y + 0.9, prop.pos.z), 6, move.sparkColor, 4.8);
            if (prop.hp <= 0) {
              detachDestructibleProp(prop, new THREE.Vector3(fwdX, 0, fwdZ), 8.2, (p, ct, col, s) => this.spawnSparks(p, ct, col, s));
              this.audio.playCrateBreak();
            }
          }
        }
      }

      if (prog >= 1.0) {
        const queued = this.combat.bufferedAttack;
        this.combat.activeMove = null;
        this.combat.bufferedAttack = null;
        if (queued) {
          this.triggerMeleeAttack(queued);
        }
      }
    }

    // 4. Atlantic Ocean Swimming & Underwater Diving (integrated with Phase 1 Water Buoyancy!)
    const prevSwimming = this.combat.isSwimming;
    const inWaterZone = pPos.z >= ATLANTIC_WATER.minZ;
    if (inWaterZone) {
      const surfaceY = sampleWaterHeight(pPos.x, pPos.z, this.realTime);
      const footY = pPos.y - PLAYER_FOOT_OFFSET;
      if (footY < surfaceY - 0.15) {
        this.combat.isSwimming = true;
        if (!prevSwimming) {
          this.audio.playWaterSplash(Math.min(1, Math.abs(this.playerVel.y) / 8 + 0.35));
          this.spawnSparks(new THREE.Vector3(pPos.x, surfaceY, pPos.z), 14, 0x7dd3fc, 2.2);
        }
        this.grounded = false;
        this.combat.isDiving = this.held.has('KeyC') || footY < surfaceY - 1.35;

        if (this.held.has('KeyC')) {
          this.playerVel.y = -3.8;
        } else if (this.held.has('ShiftLeft') || this.held.has('ShiftRight')) {
          this.playerVel.y = 4.6;
        } else {
          // Gentle Archimedes buoyancy pulling swimmer toward wave surface
          const targetFootY = surfaceY - 0.92;
          const buoyancyError = targetFootY - footY;
          // Damped spring buoyancy avoids the violent up/down oscillation of a raw proportional velocity.
          this.playerVel.y = THREE.MathUtils.clamp(this.playerVel.y * 0.72 + buoyancyError * 3.1, -3.2, 3.2);
          const swimDrag = Math.exp(-0.55 * dt);
          this.playerVel.x *= swimDrag;
          this.playerVel.z *= swimDrag;
        }

        // Underwater Oxygen depletion & surface recovery
        if (this.combat.isDiving && pPos.y < surfaceY + 0.1) {
          this.combat.oxygen = Math.max(0, this.combat.oxygen - dt * 11.5);
          if (this.combat.oxygen <= 0 && Math.random() < dt * 1.4) {
            this.damagePlayer(6);
          }
        } else {
          this.combat.oxygen = Math.min(100, this.combat.oxygen + dt * 28);
        }
      } else {
        this.combat.isSwimming = false;
        if (prevSwimming) {
          this.audio.playWaterSplash(0.35);
          this.spawnSparks(new THREE.Vector3(pPos.x, surfaceY, pPos.z), 9, 0x7dd3fc, 1.55);
        }
        this.combat.isDiving = false;
        this.combat.oxygen = Math.min(100, this.combat.oxygen + dt * 32);
      }
    } else {
      this.combat.isSwimming = false;
      if (prevSwimming) {
        this.audio.playWaterSplash(0.3);
        this.spawnSparks(new THREE.Vector3(pPos.x, ATLANTIC_WATER.baseY, pPos.z), 7, 0x7dd3fc, 1.2);
      }
      this.combat.isDiving = false;
      this.combat.oxygen = Math.min(100, this.combat.oxygen + dt * 32);
    }
  }

  private addWantedHeat(amount: number): void {
    this.wantedHeat = Math.min(6.0, this.wantedHeat + amount);
    const nextStars = Math.min(6, Math.ceil(this.wantedHeat));
    if (nextStars > this.wantedLevel) {
      this.wantedLevel = nextStars;
      const tier = WANTED_TIERS[this.wantedLevel - 1];
      this.setStatusNote(`Wanted ${'★'.repeat(this.wantedLevel)} — ${tier?.label ?? 'Pursuit'}`, 2.0);
      this.audio.playWantedStar(this.wantedLevel);
      if (this.wantedLevel >= 2) {
        const pPosNow = this.playerBody?.translation();
        const distName = pPosNow ? this.accraCity.getDistrictName(pPosNow.x, pPosNow.z) : 'Makola Market';
        const callout = this.scannerStitcher.enqueueCrimeCallout(
          this.activeVehicle ? 'pursuit' : 'shots',
          this.activeVehicle?.handling.name ?? null,
          distName,
          (dur) => this.audio.playScannerStaticBed(dur)
        );
        if (!callout) {
          this.audio.playPoliceRadioSquelch();
          this.voiceBank.speak('policeDispatch', 0.85, 1.15);
        }
      }
    }
    this.wantedCooling = false;
  }

  private updateVehicleControls(dt: number): void {
    const v = this.activeVehicle;
    if (!v || v.destroyed) return;
    const h = v.handling;

    // Gentle auto-center of manual camera orbit offset when driving
    if (!this.isDraggingLook) {
      this.vehicleCamYawOffset = THREE.MathUtils.damp(this.vehicleCamYawOffset, 0, 2.2, dt);
    }

    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const leftX = Math.cos(v.yaw);
    const leftZ = -Math.sin(v.yaw);

    if (h.isHeli) {
      // Intuitive GTA-style Patrol Chopper flight physics!
      const throttle = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0);
      const yawIn = (this.held.has('KeyA') ? 1 : 0) - (this.held.has('KeyD') ? 1 : 0);
      const strafeIn = (this.held.has('KeyQ') ? 1 : 0) - (this.held.has('KeyE') ? 1 : 0);
      const liftIn = (this.held.has('Space') ? 1 : 0) - (this.held.has('ShiftLeft') || this.held.has('ShiftRight') ? 1 : 0);

      v.yaw += yawIn * h.steerRate * dt;
      const nFwdX = Math.sin(v.yaw);
      const nFwdZ = Math.cos(v.yaw);
      const nLeftX = Math.cos(v.yaw);
      const nLeftZ = -Math.sin(v.yaw);

      const accelAir = h.accel;
      v.vel.x += (nFwdX * throttle + nLeftX * strafeIn * 0.7) * accelAir * dt;
      v.vel.z += (nFwdZ * throttle + nLeftZ * strafeIn * 0.7) * accelAir * dt;

      const hoverDrag = Math.exp(-1.25 * dt);
      v.vel.x *= hoverDrag;
      v.vel.z *= hoverDrag;
      const hSpd = Math.hypot(v.vel.x, v.vel.z);
      if (hSpd > h.maxSpeed) {
        const s = h.maxSpeed / hSpd;
        v.vel.x *= s;
        v.vel.z *= s;
      }

      const targetVy = liftIn * 14.5;
      v.vel.y = moveToward(v.vel.y, targetVy, 22 * dt);

      v.pos.addScaledVector(v.vel, dt);
      if (v.pos.y < 0.14) {
        v.pos.y = 0.14;
        v.vel.y = Math.max(0, v.vel.y);
      } else if (v.pos.y > 72) {
        v.pos.y = 72;
        v.vel.y = Math.min(0, v.vel.y);
      }

      // Dramatic pitch & banking roll response
      v.suspPitch = THREE.MathUtils.damp(v.suspPitch, throttle * 0.22, 5.5, dt);
      v.suspRoll = THREE.MathUtils.damp(v.suspRoll, (-strafeIn * 0.26) - yawIn * 0.18, 5.5, dt);
      v.brakeLightMat.color.setHex(0x551212);
    } else if (h.isPlane) {
      // Fixed-wing Coastal Light Airplane physics (runway throttle, aerodynamic lift, stall & banking!)
      const throttle = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0);
      const rollIn = (this.held.has('KeyA') ? 1 : 0) - (this.held.has('KeyD') ? 1 : 0);
      const pitchIn = (this.held.has('Space') ? 1 : 0) - (this.held.has('ShiftLeft') || this.held.has('ShiftRight') ? 1 : 0);

      let fwdSpd = v.vel.x * fwdX + v.vel.z * fwdZ;
      if (throttle > 0) fwdSpd = Math.min(h.maxSpeed, fwdSpd + h.accel * dt);
      else if (throttle < 0) fwdSpd = Math.max(0, fwdSpd - h.brakeForce * dt);
      else fwdSpd *= Math.exp(-0.22 * dt);

      const airborne = v.pos.y > 0.35;
      const steerAuth = airborne ? 1.0 : Math.min(1, fwdSpd / 8);
      v.yaw += rollIn * h.steerRate * steerAuth * dt;

      // Lift curve kicks in above 16 m/s takeoff speed
      const liftRatio = THREE.MathUtils.clamp((fwdSpd - 14) / 14, 0, 1);
      if (pitchIn > 0 && liftRatio > 0.2) {
        v.vel.y = moveToward(v.vel.y, 13.5 * liftRatio, 18 * dt);
      } else if (pitchIn < 0 && airborne) {
        v.vel.y = moveToward(v.vel.y, -13.5, 18 * dt);
      } else if (airborne) {
        // Gentle stall descent below 14 m/s
        const targetVy = liftRatio < 0.2 ? -6.5 : 0;
        v.vel.y = moveToward(v.vel.y, targetVy, 12 * dt);
      } else {
        v.vel.y = 0;
      }

      const nFwdX = Math.sin(v.yaw);
      const nFwdZ = Math.cos(v.yaw);
      v.vel.x = nFwdX * fwdSpd;
      v.vel.z = nFwdZ * fwdSpd;
      v.pos.addScaledVector(v.vel, dt);
      if (v.pos.y < 0.05) {
        v.pos.y = 0.05;
        v.vel.y = Math.max(0, v.vel.y);
      } else if (v.pos.y > 88) {
        v.pos.y = 88;
        v.vel.y = Math.min(0, v.vel.y);
      }
      v.suspPitch = THREE.MathUtils.damp(v.suspPitch, -v.vel.y * 0.025, 6, dt);
      v.suspRoll = THREE.MathUtils.damp(v.suspRoll, -rollIn * (airborne ? 0.52 : 0.08), 5.5, dt);
      v.brakeLightMat.color.setHex(0x551212);
    } else {
      // Realistic car / trotro / SUV / bike / BMX drift handling + Off-road bonus + Nitrous + Water sink!
      const throttle = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0);
      const steerIn = (this.held.has('KeyA') ? 1 : 0) - (this.held.has('KeyD') ? 1 : 0);
      const handbrake = this.held.has('Space');
      const shiftHeld = this.held.has('ShiftLeft') || this.held.has('ShiftRight');

      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steerIn * (h.isBike ? 0.58 : 0.48), 9.5, dt);

      let vFwd = v.vel.x * fwdX + v.vel.z * fwdZ;
      let vLat = v.vel.x * leftX + v.vel.z * leftZ;

      // Phase 1 Surface Friction Manager + Phase 3 Off-road tire bonus (SUV!)
      const surface = querySurfaceAt(v.pos.x, v.pos.z, this.accraCity.surfaceZones);
      this.currentSurface = surface;
      const offBonus = surface.type !== 'asphalt' && surface.type !== 'concrete' && surface.type !== 'water'
        ? (h.offRoadBonus ?? 0)
        : 0;
      const tune = getGarageTuningStats(v.tuningLevel);
      const effGrip = Math.min(1.0, surface.grip + offBonus + tune.gripBonus);
      const effLatGrip = Math.min(1.0, surface.lateralGrip + offBonus + tune.gripBonus);

      // Phase 3 Nitrous Boost (cars/motorbikes) OR BMX Bunnyhop!
      let boosting = false;
      if (h.isBmx && shiftHeld && v.pos.y <= 0.06) {
        v.bunnyHopVy = 6.8;
        this.audio.playRoll();
      } else if (!h.isBmx && shiftHeld && throttle > 0 && v.nitro > 2) {
        boosting = true;
      }

      const tirePenalty = Math.max(0.45, 1 - v.poppedTires * 0.14);
      const maxSpd = (boosting ? h.maxSpeed * 1.32 : h.maxSpeed * Math.max(0.76, surface.speedMult + offBonus * 0.16)) * tirePenalty * tune.powerMultiplier;
      const nativeMotion = stepNativeVehicleMotion({
        x: v.pos.x,
        z: v.pos.z,
        velocityX: v.vel.x,
        velocityZ: v.vel.z,
        yaw: v.yaw,
        nitro: v.nitro,
        maxSpeed: maxSpd,
        reverseSpeed: h.reverseSpeed,
        acceleration: h.accel * tirePenalty * tune.powerMultiplier * (effGrip / Math.max(0.05, effLatGrip)),
        brakeForce: h.brakeForce * (effGrip / Math.max(0.05, effLatGrip)),
        steerRate: h.steerRate,
        lateralGrip: h.gripLateral,
        handbrakeGrip: h.handbrakeGrip,
        throttle,
        steering: steerIn,
        braking: !handbrake && throttle < 0 && vFwd > 0.5,
        handbrake,
        nitroActive: boosting,
        deltaSeconds: dt,
        surfaceGrip: effLatGrip,
        rollingResistance: surface.rollingResistance,
      });

      if (nativeMotion) {
        v.pos.x = nativeMotion.x;
        v.pos.z = nativeMotion.z;
        v.vel.x = nativeMotion.velocityX;
        v.vel.z = nativeMotion.velocityZ;
        v.yaw = nativeMotion.yaw;
        v.nitro = nativeMotion.nitro;
      } else {
        const accelEff = (boosting ? h.accel * 1.55 : h.accel) * effGrip * tirePenalty * tune.powerMultiplier;
        if (handbrake) {
          vFwd = moveToward(vFwd, 0, h.brakeForce * 0.65 * effGrip * dt);
        } else if (throttle > 0) {
          vFwd = vFwd < 0 ? vFwd + h.brakeForce * effGrip * dt : Math.min(maxSpd, vFwd + accelEff * dt);
        } else if (throttle < 0) {
          vFwd = vFwd > 0.5 ? vFwd - h.brakeForce * effGrip * dt : Math.max(-h.reverseSpeed, vFwd - h.accel * 0.6 * effGrip * dt);
        } else {
          vFwd *= Math.exp(-(1.15 + surface.rollingResistance * 2.2) * dt);
        }

        if (boosting) v.nitro = Math.max(0, v.nitro - dt * 32);
        else v.nitro = Math.min(100, v.nitro + dt * 9);

        const spdFactor = Math.min(1, Math.abs(vFwd) / 6.5);
        const reverseSign = vFwd >= -0.2 ? 1 : -1;
        const driftBoost = handbrake ? 1.38 : 1.0;
        v.yaw += steerIn * h.steerRate * spdFactor * reverseSign * driftBoost * Math.max(0.78, effLatGrip) * dt;

        const grip = (handbrake ? h.handbrakeGrip : h.gripLateral) * effLatGrip;
        vLat *= Math.exp(-grip * dt);

        const nFwdX = Math.sin(v.yaw);
        const nFwdZ = Math.cos(v.yaw);
        const nLeftX = Math.cos(v.yaw);
        const nLeftZ = -Math.sin(v.yaw);

        v.vel.x = nFwdX * vFwd + nLeftX * vLat;
        v.vel.z = nFwdZ * vFwd + nLeftZ * vLat;
        v.pos.x += v.vel.x * dt;
        v.pos.z += v.vel.z * dt;
      }

      // BMX Bunnyhop gravity arc
      if (v.bunnyHopVy !== 0 || v.pos.y > 0.02) {
        if (!v.sinking) {
          v.bunnyHopVy -= 20 * dt;
          v.pos.y += v.bunnyHopVy * dt;
          if (v.pos.y <= 0) {
            v.pos.y = 0;
            v.bunnyHopVy = 0;
          }
        }
      }

      // Phase 1 Water Buoyancy / Nose-first vehicle sinking in the Atlantic Ocean!
      if (v.pos.z >= ATLANTIC_WATER.minZ + 0.5) {
        v.sinking = true;
        v.pos.y = Math.max(-2.6, v.pos.y - 1.35 * dt);
        v.vel.x *= Math.exp(-3.2 * dt);
        v.vel.z *= Math.exp(-3.2 * dt);
        v.suspPitch = THREE.MathUtils.damp(v.suspPitch, 0.34, 2.2, dt); // heavy front engine dives nose-first!
        if (v.pos.y <= -1.9) {
          this.setStatusNote('Vehicle flooded!', 1.5);
          this.exitVehicle();
        }
      } else {
        v.sinking = false;
      }

      // Nitrous exhaust flames OR tire smoke/dust colored by ground surface!
      if (boosting) {
        this.tireSoundTimer -= dt;
        if (this.tireSoundTimer <= 0) {
          this.tireSoundTimer = 0.06;
          this.spawnSparks(
            new THREE.Vector3(v.pos.x - nFwdX * h.halfL * 1.05, 0.38, v.pos.z - nFwdZ * h.halfL * 1.05),
            2,
            0x38bdf8,
            4.2
          );
        }
      } else if ((handbrake && Math.abs(vFwd) > 6) || Math.abs(vLat) > 3.8 || (surface.type !== 'asphalt' && surface.type !== 'concrete' && Math.abs(vFwd) > 9)) {
        this.tireSoundTimer -= dt;
        if (this.tireSoundTimer <= 0) {
          this.tireSoundTimer = 0.14;
          if (surface.type === 'asphalt' || surface.type === 'concrete') this.audio.playTireScreech();
          this.spawnDust(
            new THREE.Vector3(v.pos.x - nFwdX * h.halfL * 0.6, 0.18, v.pos.z - nFwdZ * h.halfL * 0.6),
            4,
            surface.dustColor,
            2.0
          );
        }
      }

      v.brakeLightMat.color.setHex(throttle < 0 || handbrake ? 0xff2222 : 0x551212);

      // Bike wheelie pitch lean (Q pop wheelie, E lean forward / stoppie) + suspension dive/roll!
      const wheelieTarget = h.isBike
        ? (this.held.has('KeyQ') ? -0.34 : this.held.has('KeyE') ? 0.22 : 0)
        : 0;
      v.wheeliePitch = THREE.MathUtils.damp(v.wheeliePitch, wheelieTarget, 6.5, dt);
      const targetPitch = (throttle > 0 ? -0.045 : throttle < 0 ? 0.055 : 0) + v.wheeliePitch;
      const targetRoll = h.isBike
        ? steerIn * Math.min(0.45, Math.abs(vFwd) * 0.025)
        : (-steerIn * Math.min(0.11, Math.abs(vFwd) * 0.0045));
      if (!v.sinking) v.suspPitch = THREE.MathUtils.damp(v.suspPitch, targetPitch, 8, dt);
      v.suspRoll = THREE.MathUtils.damp(v.suspRoll, targetRoll, 8, dt);
    }

    // World boundary & building collisions
    this.resolveVehicleWorldCollisions(v, true);
    this.resolveVehicleNpcContacts(v);

    // Sync player physics body seamlessly with occupied vehicle (so district/mission/radar/enemies all follow!)
    this.playerBody.setTranslation({ x: v.pos.x, y: v.pos.y + PLAYER_FOOT_OFFSET + 0.3, z: v.pos.z }, true);
    this.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.playerVel = { x: v.vel.x, y: v.vel.y, z: v.vel.z };
    this.actualSpeed = Math.hypot(v.vel.x, v.vel.z);
    this.heroYaw = v.yaw;
    this.grounded = v.pos.y < 0.25;
  }

  private resolveVehicleWorldCollisions(v: VehicleEntity, isPlayerVehicle: boolean): void {
    const rad = Math.max(v.handling.halfW, v.handling.halfL * 0.72);
    // Clamp inside Accra open-world extent (with coastal ocean edge south at z=115)
    const maxBound = CITY_HALF_EXTENT - rad - 6;
    if (v.pos.x < -maxBound) { v.pos.x = -maxBound; v.vel.x = Math.abs(v.vel.x) * 0.3; }
    if (v.pos.x > maxBound) { v.pos.x = maxBound; v.vel.x = -Math.abs(v.vel.x) * 0.3; }
    if (v.pos.z < -maxBound) { v.pos.z = -maxBound; v.vel.z = Math.abs(v.vel.z) * 0.3; }
    if (v.pos.z > maxBound) { v.pos.z = maxBound; v.vel.z = -Math.abs(v.vel.z) * 0.3; }

    const isAircraft = Boolean(v.handling.isHeli || v.handling.isPlane);
    // Flying high clears street-level walls/buildings
    if (isAircraft && v.pos.y > 24) return;

    // AABB push-out against Makola walls & all Accra city buildings
    for (const box of this.cityBoxes) {
      if (isAircraft && v.pos.y > box.h + 0.6) continue;
      const dx = v.pos.x - box.x;
      const dz = v.pos.z - box.z;
      const overlapX = box.hw + rad - Math.abs(dx);
      const overlapZ = box.hd + rad - Math.abs(dz);
      if (overlapX > 0 && overlapZ > 0) {
        const impactSpd = Math.hypot(v.vel.x, v.vel.z);
        if (overlapX < overlapZ) {
          v.pos.x += dx >= 0 ? overlapX : -overlapX;
          v.vel.x = -v.vel.x * 0.32;
        } else {
          v.pos.z += dz >= 0 ? overlapZ : -overlapZ;
          v.vel.z = -v.vel.z * 0.32;
        }
        if (isPlayerVehicle && impactSpd > 6.5) {
          this.audio.playCarCrash(Math.min(1, impactSpd / 28));
          this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.42, impactSpd * 0.014));
          v.hp = Math.max(0, v.hp - (impactSpd * 0.9) / getGarageTuningStats(v.tuningLevel).armourMultiplier);
          this.spawnSparks(new THREE.Vector3(v.pos.x, v.pos.y + 0.9, v.pos.z), 8, 0xfbbf24, 6.0);
        }
      }
    }

    // Vehicle-vs-vehicle bounce & collision damage
    for (const other of this.vehicles) {
      if (!shouldResolveVehicleCollisionPair(v.id, other.id, isPlayerVehicle, other === this.activeVehicle, !other.isTraffic && other.vel.lengthSq() <= 0.02) || other.destroyed) continue;
      if (Math.abs(other.pos.y - v.pos.y) > 2.2) continue;
      const dx = v.pos.x - other.pos.x;
      const dz = v.pos.z - other.pos.z;
      const minD = rad + Math.max(other.handling.halfW, other.handling.halfL * 0.72);
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minD * minD) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = (minD - dist) * 0.5;
        v.pos.x += nx * push;
        v.pos.z += nz * push;
        other.pos.x -= nx * push;
        other.pos.z -= nz * push;

        const rvx = v.vel.x - other.vel.x;
        const rvz = v.vel.z - other.vel.z;
        const rel = rvx * nx + rvz * nz;
        if (rel < 0) {
          const imp = -rel * 0.65;
          v.vel.x += nx * imp;
          v.vel.z += nz * imp;
          other.vel.x -= nx * imp;
          other.vel.z -= nz * imp;
          if (Math.abs(rel) > 6 && (isPlayerVehicle || other === this.activeVehicle)) {
            this.audio.playCarCrash(Math.min(1, Math.abs(rel) / 24));
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
            v.hp = Math.max(0, v.hp - (Math.abs(rel) * 0.6) / getGarageTuningStats(v.tuningLevel).armourMultiplier);
            other.hp = Math.max(0, other.hp - Math.abs(rel) * 0.6);
            this.addWantedHeat(other.kind === 'police' ? 0.9 : 0.35);
          }
        }
      }
    }

    // Ram enemies & smash wooden crates cleanly when driving fast!
    if (isPlayerVehicle && !isAircraft) {
      const spd = Math.hypot(v.vel.x, v.vel.z);
      // Player-driven vehicles must share the same pedestrian contact resolver
      // as ambient traffic, otherwise high-speed player impacts pass through NPCs.
      this.resolveVehicleNpcContacts(v, true);
      if (spd > 5.0) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const ep = e.body.translation();
          if (Math.abs(ep.y - 1.0) > 2.2) continue;
          if (Math.hypot(ep.x - v.pos.x, ep.z - v.pos.z) < rad + 0.85) {
            const dir = new THREE.Vector3(v.vel.x, 0.55, v.vel.z).normalize();
            this.damageEnemy(e, 99, dir, new THREE.Vector3(ep.x, ep.y, ep.z));
            this.audio.playCarCrash(0.45);
            this.addWantedHeat(0.6);
          }
        }
        for (const crate of this.destructibleCrates) {
          if (crate.broken) continue;
          if (Math.hypot(crate.pos.x - v.pos.x, crate.pos.z - v.pos.z) < rad + 0.95) {
            this.damageCrate(crate, 10, crate.pos);
          }
        }
        // Knock over Phase 1 destructible streetlights, hydrants, wooden fences & barrels!
        for (const prop of this.destructibleStreetProps) {
          if (prop.detached || prop.broken) continue;
          const dist = Math.hypot(prop.pos.x - v.pos.x, prop.pos.z - v.pos.z);
          if (dist < rad + prop.radius) {
            const impactDir = new THREE.Vector3(v.vel.x, 0, v.vel.z).normalize();
            detachDestructibleProp(prop, impactDir, spd, (p, c, col, s) => this.spawnSparks(p, c, col, s));
            this.audio.playCarCrash(prop.kind === 'streetlight' ? 0.55 : 0.35);
            v.vel.x *= 0.88;
            v.vel.z *= 0.88;
          }
        }
      }
    }

    // Handle critically damaged vehicle -> unified Phase 4 radial explosion!
    if (v.hp <= 0 && !v.destroyed) {
      this.triggerVehicleExplosion(v);
    }
  }

  private resolveVehicleNpcContacts(vehicle: VehicleEntity, playerResponsible = false): void {
    const speed = Math.hypot(vehicle.vel.x, vehicle.vel.z);
    if (speed < 0.8) return;
    const sin = Math.sin(vehicle.yaw);
    const cos = Math.cos(vehicle.yaw);
    for (const npc of this.npcs) {
      if (npc.state === 'defeated' || npc.state === 'falling') continue;
      const dx = npc.root.position.x - vehicle.pos.x;
      const dz = npc.root.position.z - vehicle.pos.z;
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      if (Math.abs(localX) > vehicle.handling.halfW + 0.42 ||
          Math.abs(localZ) > vehicle.handling.halfL + 0.48) continue;

      const length = Math.max(0.01, Math.hypot(dx, dz));
      const nx = dx / length;
      const nz = dz / length;
      const body = this.npcBodies.get(npc.id);
      if (body) {
        body.applyImpulse({ x: nx * Math.min(8, speed * 0.48), y: speed > 8 ? 1.8 : 0.35, z: nz * Math.min(8, speed * 0.48) }, true);
      }
      const impactDamage = getVehiclePedestrianImpactDamage(speed);
      if (impactDamage > 0 && (
        npc.state !== 'fleePanic' || (playerResponsible && !npc.crimeReported)
      )) {
        const contact = new THREE.Vector3(npc.root.position.x, 0.9, npc.root.position.z);
        this.damageNpc(
          npc,
          impactDamage,
          new THREE.Vector3(nx, 0.18, nz),
          contact,
          'vehicle',
          playerResponsible,
        );
      } else if (npc.state !== 'fleePanic') {
        npc.fleeDirX = nx;
        npc.fleeDirZ = nz;
        npc.state = 'fleePanic';
        npc.stateTimer = 5.5;
      }
    }
  }

  private resolvePlayerVehicleContacts(position: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    let x = position.x;
    let z = position.z;
    let moved = false;
    for (const vehicle of this.vehicles) {
      if (vehicle === this.activeVehicle || vehicle.destroyed || vehicle.handling.isHeli || vehicle.handling.isPlane) continue;
      const footY = position.y - PLAYER_FOOT_OFFSET;
      if (footY > vehicle.pos.y + vehicle.handling.height + 0.2 || footY < vehicle.pos.y - 0.5) continue;
      const dx = x - vehicle.pos.x;
      const dz = z - vehicle.pos.z;
      const sin = Math.sin(vehicle.yaw);
      const cos = Math.cos(vehicle.yaw);
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      const overlapX = vehicle.handling.halfW + PLAYER_RADIUS - Math.abs(localX);
      const overlapZ = vehicle.handling.halfL + PLAYER_RADIUS - Math.abs(localZ);
      if (overlapX <= 0 || overlapZ <= 0) continue;
      moved = true;

      let nx = 0;
      let nz = 0;
      if (overlapX < overlapZ) {
        const sign = localX >= 0 ? 1 : -1;
        nx = cos * sign;
        nz = -sin * sign;
        x += nx * (overlapX + 0.06);
        z += nz * (overlapX + 0.06);
      } else {
        const sign = localZ >= 0 ? 1 : -1;
        nx = sin * sign;
        nz = cos * sign;
        x += nx * (overlapZ + 0.06);
        z += nz * (overlapZ + 0.06);
      }
      const into = this.playerVel.x * nx + this.playerVel.z * nz;
      if (into < 0) {
        this.playerVel.x -= nx * into;
        this.playerVel.z -= nz * into;
      }
    }
    if (moved) this.playerBody.setTranslation({ x, y: position.y, z }, true);
    return { x, y: position.y, z };
  }

  private updateTrafficAndPolice(dt: number): void {
    const pPos = this.playerBody.translation();
    let nearest: VehicleEntity | null = null;
    let nearestDist = Infinity;
    if (this.trafficPanicTimer > 0) {
      this.trafficPanicTimer = Math.max(0, this.trafficPanicTimer - dt * 0.25);
    }

    for (const v of this.vehicles) {
      if (v !== this.activeVehicle && !v.destroyed) {
        const d = Math.hypot(v.pos.x - pPos.x, v.pos.z - pPos.z);
        const maxEnter = v.handling.isHeli || v.handling.isPlane ? 6.2 : 4.8;
        if (d < maxEnter && d < nearestDist) {
          nearestDist = d;
          nearest = v;
        }
      }

      if (v === this.activeVehicle) continue;

      let trafficDt = dt;
      if (v.isTraffic && !v.destroyed) {
        const trafficLodState = this.trafficLodState.get(v.id) ?? { tier: 2, elapsed: 0 };
        const trafficLod = stepNativeSimulationLod({
          distanceToPlayer: Math.hypot(v.pos.x - pPos.x, v.pos.z - pPos.z),
          previousTier: trafficLodState.tier,
          playerFocused: false,
          missionRelevant: false,
        });
        if (trafficLod) {
          trafficLodState.tier = trafficLod.tierId;
          trafficLodState.elapsed += trafficDt;
          if (trafficLod.tier === 'dormant') {
            trafficLodState.elapsed = 0;
            this.trafficLodState.set(v.id, trafficLodState);
            continue;
          }
          if (trafficLod.tier === 'reduced') {
            if (trafficLodState.elapsed < trafficLod.tickIntervalSeconds) {
              this.trafficLodState.set(v.id, trafficLodState);
              continue;
            }
            trafficDt = trafficLodState.elapsed;
            trafficLodState.elapsed = 0;
          } else {
            trafficLodState.elapsed = 0;
          }
          this.trafficLodState.set(v.id, trafficLodState);
        }
      }

      if (v.isTraffic && !v.destroyed) {
        // Ambient Ghana road traffic follows the circuit assigned to its city.
        const loop = this.accraCity.roadLoops[v.trafficLoopIdx % this.accraCity.roadLoops.length];
        const wp = loop[v.trafficWpIdx % loop.length];
        const dx = wp[0] - v.pos.x;
        const dz = wp[1] - v.pos.z;
        const dist = Math.hypot(dx, dz);
        // Traffic yields to the player and follows nearby vehicles with a
        // time-headway rule. This avoids bumper-to-bumper pileups and the old
        // binary stop/start behaviour when a parked car occupied the lane.
        const fwdX = Math.sin(v.yaw);
        const fwdZ = Math.cos(v.yaw);
        let leadGap = Infinity;
        let leadSpeed = 0;
        const pdx = pPos.x - v.pos.x;
        const pdz = pPos.z - v.pos.z;
        const pAhead = pdx * fwdX + pdz * fwdZ;
        const pSide = Math.abs(pdx * fwdZ - pdz * fwdX);
        if (pAhead > 1.5 && pAhead < 12 && pSide < 2.2) {
          leadGap = Math.max(0, pAhead - 1.5);
          const playerVelocity = this.activeVehicle?.vel ?? this.playerVel;
          leadSpeed = Math.max(0, playerVelocity.x * fwdX + playerVelocity.z * fwdZ);
          if (pAhead < 7.8 && Math.random() < trafficDt * 0.35) this.audio.playHorn();
        }
        for (const other of this.vehicles) {
          if (other === v || other.destroyed) continue;
          const odx = other.pos.x - v.pos.x;
          const odz = other.pos.z - v.pos.z;
          const oAhead = odx * fwdX + odz * fwdZ;
          const oSide = Math.abs(odx * fwdZ - odz * fwdX);
          const bumperGap = oAhead - v.handling.halfL - other.handling.halfL;
          if (oAhead > 2.2 && oAhead < 15 && oSide < 2.3 && bumperGap < leadGap) {
            leadGap = Math.max(0, bumperGap);
            leadSpeed = Math.max(0, other.vel.x * fwdX + other.vel.z * fwdZ);
          }
        }
        if (dist < 4.5) {
          v.trafficWpIdx = (v.trafficWpIdx + 1) % loop.length;
        } else {
          const targetYaw = Math.atan2(dx, dz);
          const panicMult = this.trafficPanicTimer > 0 ? 1.48 : 1.0;
          const cruise = (v.kind === 'trotro' ? 8.2 : 10.6) * panicMult;
          const currentSpeed = Math.hypot(v.vel.x, v.vel.z);
          const previousWaypoint = loop[(v.trafficWpIdx - 1 + loop.length) % loop.length];
          const laneDx = wp[0] - previousWaypoint[0];
          const laneDz = wp[1] - previousWaypoint[1];
          const laneLength = Math.max(0.001, Math.hypot(laneDx, laneDz));
          const laneCenterOffset = (
            laneDz * (v.pos.x - previousWaypoint[0]) - laneDx * (v.pos.z - previousWaypoint[1])
          ) / laneLength;
          const trafficMotion = stepNativeTrafficAgent({
            speed: currentSpeed,
            cruiseSpeed: cruise,
            laneCenterOffset,
            leaderGap: Number.isFinite(leadGap) ? leadGap : 1000000,
            leaderSpeed: leadSpeed,
            minimumGap: 3.8,
            timeHeadway: 1.15,
            accelerationLimit: 5,
            brakingLimit: 9,
            speedResponse: leadGap < 1000000 && leadSpeed + Math.max(0, leadGap - 3.8) / 1.15 < currentSpeed ? 5.5 : 2.2,
            laneResponse: 0.8,
            hasLeader: Number.isFinite(leadGap),
          });
          v.yaw = dampAngle(v.yaw, targetYaw + (trafficMotion?.steering ?? 0) * 0.2, 3.6, trafficDt);
          const followingSpeed = trafficMotion?.targetSpeed ?? getTrafficFollowingSpeed(cruise, leadGap, leadSpeed);
          const adjustedSpeed = trafficMotion
            ? Math.max(0, currentSpeed + trafficMotion.acceleration * trafficDt)
            : THREE.MathUtils.damp(currentSpeed, followingSpeed, followingSpeed < currentSpeed ? 5.5 : 2.2, trafficDt);
          v.vel.x = Math.sin(v.yaw) * adjustedSpeed;
          v.vel.z = Math.cos(v.yaw) * adjustedSpeed;
          v.pos.x += v.vel.x * trafficDt;
          v.pos.z += v.vel.z * trafficDt;
          this.resolveVehicleWorldCollisions(v, false);
        }
      } else if (v.isPoliceChaser && !v.destroyed && this.phase === 'playing') {
        // 1-to-6 Star escalated Black Crown pursuit chase AI!
        v.sirenOn = true;
        const tier = WANTED_TIERS[Math.max(0, this.wantedLevel - 1)] ?? WANTED_TIERS[0];
        const pursuitTarget = this.activeVehicle?.pos ?? pPos;
        const dx = pursuitTarget.x - v.pos.x;
        const dz = pursuitTarget.z - v.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 3.5) {
          const clearance = v.handling.halfW + 1.15;
          const waypoint = getPursuitAvoidanceWaypoint(v.pos, pursuitTarget, this.cityBoxes, clearance);
          const routeBlocked = !waypoint && isPursuitPathBlocked(v.pos, pursuitTarget, this.cityBoxes, clearance);
          if (routeBlocked) {
            // Do not drive directly through a building when no safe corner
            // waypoint exists; wait for a clear route on a later simulation step.
            v.vel.x = 0;
            v.vel.z = 0;
          } else {
            const aim = waypoint ?? pursuitTarget;
            const targetYaw = Math.atan2(aim.x - v.pos.x, aim.z - v.pos.z);
            v.yaw = dampAngle(v.yaw, targetYaw, 4.6, dt);
            const chaseSpd = tier.chaseSpeed;
            v.vel.x = Math.sin(v.yaw) * chaseSpd;
            v.vel.z = Math.cos(v.yaw) * chaseSpd;
            v.pos.x += v.vel.x * dt;
            v.pos.z += v.vel.z * dt;
            this.resolveVehicleWorldCollisions(v, false);
          }
        }
      } else if (!v.handling.isHeli && !v.handling.isPlane) {
        // Idle rolling friction for parked cars
        v.vel.x *= Math.exp(-3.5 * dt);
        v.vel.z *= Math.exp(-3.5 * dt);
        if (v.vel.lengthSq() > 0.02) {
          v.pos.x += v.vel.x * dt;
          v.pos.z += v.vel.z * dt;
          this.resolveVehicleWorldCollisions(v, false);
        }
      }
      if (v !== this.activeVehicle && !v.destroyed && !v.handling.isHeli && !v.handling.isPlane) {
        this.resolveVehicleNpcContacts(v);
      }
    }

    this.nearestVehicle = this.activeVehicle ? null : nearest;

    // Update vehicle visuals (wheel spin/steer, suspension tilt, police flashing lightbar, helicopter rotors, damage smoke)
    for (const v of this.vehicles) {
      v.root.position.copy(v.pos);
      v.root.rotation.y = v.yaw;
      v.bodyPivot.rotation.x = v.suspPitch;
      v.bodyPivot.rotation.z = v.suspRoll;
      for (let i = 0; i < v.doorPivots.length; i++) {
        v.doorPivots[i].rotation.y = v.doorOpen ? (i === 0 ? -1.12 : 1.12) : 0;
      }

      const fwdSpd = v.vel.x * Math.sin(v.yaw) + v.vel.z * Math.cos(v.yaw);
      for (const w of v.wheels) {
        w.rotation.x += fwdSpd * dt * 2.6;
      }
      for (const p of v.frontSteerPivots) {
        p.rotation.y = v.steerAngle;
      }
      if (v.propeller) {
        const spin = v === this.activeVehicle ? 28 : 0.8;
        v.propeller.rotation.z += spin * dt;
      }
      if (v.mainRotor) {
        const spin = v === this.activeVehicle ? 24 : 1.0;
        if (v.isGlbHeli) {
          v.mainRotor.rotation.z += spin * dt;
          if (v.tailRotor) v.tailRotor.rotation.z += spin * 2.4 * dt;
        } else {
          v.mainRotor.rotation.y += spin * dt;
          if (v.tailRotor) v.tailRotor.rotation.x += spin * 2.2 * dt;
        }
      }
      if (v.sirenRedMat && v.sirenBlueMat) {
        if (v.sirenOn) {
          const flash = Math.sin(this.realTime * 16 + v.id) > 0;
          v.sirenRedMat.color.setHex(flash ? 0xff2222 : 0x3b0a0a);
          v.sirenBlueMat.color.setHex(flash ? 0x0a1c3b : 0x389bff);
        } else {
          v.sirenRedMat.color.setHex(0x3b0a0a);
          v.sirenBlueMat.color.setHex(0x0a1c3b);
        }
      }
      // Subtle night headlights brightness
      const nightOn = this.timeOfDay === 'night' || this.timeOfDay === 'dumsor' || this.timeOfDay === 'sunset';
      v.headLightMat.color.setHex(nightOn ? 0xfff6d1 : 0xe5e0c8);

      // Engine damage smoke & active engine fire ticking down to explosion!
      if ((v.hp < v.handling.maxHp * 0.45 || v.engineFire) && !v.destroyed) {
        if (v.engineFire) {
          v.hp = Math.max(0, v.hp - (dt * 11.5) / getGarageTuningStats(v.tuningLevel).armourMultiplier);
          if (v.hp <= 0) this.triggerVehicleExplosion(v);
        }
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = v.engineFire ? 0.08 : 0.22;
          this.spawnSparks(
            new THREE.Vector3(v.pos.x + Math.sin(v.yaw) * 1.4, v.pos.y + 1.15, v.pos.z + Math.cos(v.yaw) * 1.4),
            v.engineFire ? 2 : 1,
            v.engineFire || v.hp < v.handling.maxHp * 0.22 ? 0xf97316 : 0x4b5563,
            v.engineFire ? 3.8 : 2.2
          );
        }
      }
    }
  }

  private retirePoliceChasers(): void {
    for (let index = this.vehicles.length - 1; index >= 0; index -= 1) {
      const vehicle = this.vehicles[index];
      if (!vehicle.isPoliceChaser) continue;
      this.scene.remove(vehicle.root);
      // Police chasers are created dynamically; release their per-vehicle
      // materials when wanted level clears instead of waiting for engine shutdown.
      disposeVehicleMaterials(vehicle.root);
      this.vehicles.splice(index, 1);
    }
  }

  private updateWantedLevel(dt: number): void {
    if (this.phase !== 'playing') {
      this.wantedCooling = false;
      return;
    }
    if (this.wantedLevel <= 0) {
      this.wantedCooling = false;
      this.policeContactCooldown = 0;
      this.retirePoliceChasers();
      return;
    }

    const pPos = this.playerBody.translation();
    // The on-foot body is parked while driving; dispatch and wanted cooling
    // must track the moving vehicle or police can spawn far from the incident
    // and stars can cool while a chaser is right beside the player's car.
    const incidentPos = getPoliceIncidentPosition(
      { x: pPos.x, z: pPos.z },
      this.activeVehicle?.pos ?? null,
    );
    const activeChasers = this.vehicles.filter((v) => v.isPoliceChaser && !v.destroyed);
    const tier = WANTED_TIERS[Math.max(0, this.wantedLevel - 1)] ?? WANTED_TIERS[0];

    // Spawn escalated police cruisers (1-3★) & tactical SUVs (4-6★) on the ring avenues!
    this.policeSpawnTimer -= dt;
    if (activeChasers.length < tier.maxChasers && this.policeSpawnTimer <= 0) {
      this.policeSpawnTimer = tier.spawnInterval;
      const spawn = choosePoliceSpawnPosition(incidentPos, this.accraCity.roadLoops);
      const pCar = createVehicleEntity(this.nextVehicleId++, tier.vehicleKind, spawn.x, 0, spawn.z, spawn.yaw, this.textures.contactShadow, this.worldAssets);
      pCar.isPoliceChaser = true;
      pCar.sirenOn = true;
      this.scene.add(pCar.root);
      this.vehicles.push(pCar);
    }

    // Cool down stars when out of immediate sight (or flying high in the helicopter/plane!)
    const inAircraftHigh = Boolean(
      (this.activeVehicle?.handling.isHeli || this.activeVehicle?.handling.isPlane) &&
      this.activeVehicle.pos.y > 16
    );
    const chaserClose = !inAircraftHigh && activeChasers.some(
      (c) => Math.hypot(c.pos.x - incidentPos.x, c.pos.z - incidentPos.z) < 30
    );
    this.wantedCooling = !chaserClose;
    if (!chaserClose) {
      this.wantedHeat = Math.max(0, this.wantedHeat - dt * 0.22);
      const newStars = Math.ceil(this.wantedHeat);
      if (newStars < this.wantedLevel) {
        this.wantedLevel = newStars;
        if (this.wantedLevel === 0) {
          this.setStatusNote('Wanted level cleared', 1.5);
          this.audio.playWantedCleared();
          this.retirePoliceChasers();
        }
      }
    }
  }

  private fixedPhysicsStep(dt: number): void {
    // Player or active vehicle step
    if (this.phase === 'playing') {
      if (this.vehicleInteraction) {
        this.updateVehicleInteraction(dt);
      } else if (this.activeVehicle) {
        this.updateVehicleControls(dt);
      } else {
        this.updatePlayerMovement(dt);
      }
    }

    // Step Rapier world with fixed time step (drives capsule collisions + ragdolls!)
    this.world.timestep = dt;
    this.world.step();

    // Update ambient Accra traffic, police pursuit AI & walking Ghanaian sidewalk NPCs
    this.updateTrafficAndPolice(dt);
    this.updateWantedLevel(dt);
    this.updateBusinessIncome(dt);
    this.updateNpcs(dt);

    // Update enemy patrol/telegraph AI
    this.updateEnemies(dt);
    this.updateTerritoryWar(dt);

    // Update enemy plasma projectiles
    this.updateProjectiles(dt);

    // Sync ragdoll meshes from Rapier rigid bodies
    this.ragdolls.syncMeshes(dt);
  }

  private updatePlayerMovement(dt: number): void {
    const cfg = this.config;
    let pPos = this.playerBody.translation();

    // Update timers
    this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    this.stopTimer = Math.max(0, this.stopTimer - dt);
    this.landTimer = Math.max(0, this.landTimer - dt);
    this.aimingTimer = Math.max(0, this.aimingTimer - dt);

    // Keyboard look support (Arrow keys / J / L) as ergonomic backup
    const keyLookSpeed = 2.1;
    if (this.held.has('ArrowLeft') || this.held.has('KeyJ')) this.camYaw += keyLookSpeed * dt;
    if (this.held.has('ArrowRight') || this.held.has('KeyL')) this.camYaw -= keyLookSpeed * dt;
    if (this.held.has('ArrowUp')) this.camPitch = THREE.MathUtils.clamp(this.camPitch + 1.3 * dt, -0.58, 0.72);
    if (this.held.has('ArrowDown')) this.camPitch = THREE.MathUtils.clamp(this.camPitch - 1.3 * dt, -0.58, 0.72);

    // Camera zoom with X / Z (GTA SA sniper / camera zoom keys)
    if (this.held.has('KeyZ')) {
      this.cameraZoomOffset = THREE.MathUtils.clamp(this.cameraZoomOffset + 3.2 * dt, -1.6, 2.8);
    }
    if (this.held.has('KeyX')) {
      this.cameraZoomOffset = THREE.MathUtils.clamp(this.cameraZoomOffset - 3.2 * dt, -1.6, 2.8);
    }

    // Robust ground probe (center + slight margin so crate/platform edges don't drop jump)
    const probeDist = PLAYER_FOOT_OFFSET + 0.18;
    const downRay = new this.rapier.Ray({ x: pPos.x, y: pPos.y, z: pPos.z }, { x: 0, y: -1, z: 0 });
    const gHit = this.world.castRay(downRay, probeDist, true, undefined, WORLD_ONLY_FILTER, this.playerCollider);
    const wasGrounded = this.grounded;
    this.grounded = gHit !== null && this.playerVel.y <= 1.2 && !this.isVaulting;

    if (this.grounded) {
      if (!wasGrounded && this.playerVel.y < -3.8) {
        const impact = Math.min(1, Math.abs(this.playerVel.y) / 14);
        this.squashY = Math.max(0.76, 1 - impact * 0.22);
        this.landIntensity = Math.max(0.35, impact);
        this.landTimer = 0.16;
        this.audio.playLand(impact);
        this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.06, pPos.z), 7, 0xd8bd94, 3.2);
      }
      this.coyoteTimer = cfg.coyoteTime;
      this.jumpsRemaining = 2;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Jump buffering
    if (this.jumpJustPressed) {
      this.jumpBufferTimer = cfg.jumpBufferTime;
      this.jumpJustPressed = false;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Movement input relative to camera yaw
    let inX = 0;
    let inZ = 0;
    if (this.held.has('KeyW')) inZ += 1;
    if (this.held.has('KeyS')) inZ -= 1;
    if (this.held.has('KeyD')) inX += 1;
    if (this.held.has('KeyA')) inX -= 1;
    const inLen = Math.hypot(inX, inZ);
    if (inLen > 0) {
      inX /= inLen;
      inZ /= inLen;
    }

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rgtX = Math.cos(this.camYaw);
    const rgtZ = -Math.sin(this.camYaw);

    const wishX = fwdX * inZ + rgtX * inX;
    const wishZ = fwdZ * inZ + rgtZ * inX;

    this.isAiming = this.aimKeyHeld;
    this.isWalking = (this.held.has('AltLeft') || this.held.has('AltRight')) && !this.isCrouching;

    // Sprint (Hold Space + moving, drains/recharges stamina like GTA SA!)
    const wantsSprint =
      this.held.has('Space') &&
      inLen > 0.1 &&
      !this.isCrouching &&
      !this.isWalking &&
      !this.isAiming &&
      !this.isRolling &&
      !this.isVaulting &&
      this.stamina > 3;
    this.isSprinting = wantsSprint && this.grounded;
    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 16);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (inLen > 0.1 ? 14 : 24));
    }

    // 1. GTA San Andreas Combat Roll (Aim + Left Shift + Move)
    if (this.rollJustPressed) {
      this.rollJustPressed = false;
      if (!this.isRolling && !this.isVaulting && this.rollCooldown <= 0) {
        this.isRolling = true;
        this.rollProgress = 0;
        this.stopTimer = 0;
        this.landTimer = 0;
        if (inLen > 0.1) {
          this.actionDirX = wishX;
          this.actionDirZ = wishZ;
        } else {
          this.actionDirX = fwdX;
          this.actionDirZ = fwdZ;
        }
        this.playerVel.x = this.actionDirX * cfg.rollSpeed;
        this.playerVel.z = this.actionDirZ * cfg.rollSpeed;
        if (this.grounded) {
          this.playerVel.y = 3.2; // crisp little shoulder-tuck hop into the roll
          this.grounded = false;
        }
        this.audio.playRoll();
        this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.12, pPos.z), 8, 0xd8bd94, 4.0);
      }
    }

    // 2. Consume jump buffer: check GTA SA auto-VAULT over low crates/barriers first, then Jump / Double Jump!
    if (this.jumpBufferTimer > 0 && !this.isRolling && !this.isVaulting) {
      let vaulted = false;
      if ((this.grounded || this.coyoteTimer > 0) && inLen > 0.15) {
        // Two-ray vault clearance probe along movement direction
        const footY = pPos.y - PLAYER_FOOT_OFFSET;
        const lowRay = new this.rapier.Ray({ x: pPos.x, y: footY + 0.65, z: pPos.z }, { x: wishX, y: 0, z: wishZ });
        const highRay = new this.rapier.Ray({ x: pPos.x, y: footY + 1.55, z: pPos.z }, { x: wishX, y: 0, z: wishZ });
        const lowHit = this.world.castRay(lowRay, 1.35, true, undefined, WORLD_ONLY_FILTER, this.playerCollider);
        const highHit = this.world.castRay(highRay, 1.55, true, undefined, WORLD_ONLY_FILTER, this.playerCollider);
        if (lowHit && !highHit) {
          vaulted = true;
          this.isCrouching = false;
          this.isVaulting = true;
          this.vaultProgress = 0;
          this.actionDirX = wishX;
          this.actionDirZ = wishZ;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.playerVel.x = wishX * Math.max(6.8, cfg.runSpeed * 0.88);
          this.playerVel.z = wishZ * Math.max(6.8, cfg.runSpeed * 0.88);
          this.playerVel.y = 8.6;
          this.squashY = 1.12;
          this.audio.playVault();
          this.spawnSparks(new THREE.Vector3(pPos.x + wishX * 0.5, footY + 0.9, pPos.z + wishZ * 0.5), 6, 0xd8bd94, 3.0);
        }
      }

      if (!vaulted) {
        if (this.grounded || this.coyoteTimer > 0) {
          this.isCrouching = false;
          this.playerVel.y = cfg.jumpVelocity;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.jumpsRemaining = 1;
          this.stopTimer = 0;
          this.landTimer = 0;
          this.squashY = 1.22;
          this.audio.playJump(false);
          this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.08, pPos.z), 8, 0xd8bd94, 3.6);
        } else if (this.jumpsRemaining > 0) {
          this.playerVel.y = cfg.doubleJumpVelocity;
          if (inLen > 0.1) {
            this.playerVel.x = wishX * cfg.runSpeed * 1.12;
            this.playerVel.z = wishZ * cfg.runSpeed * 1.12;
          }
          this.jumpBufferTimer = 0;
          this.jumpsRemaining = 0;
          this.squashY = 1.2;
          this.audio.playJump(true);
          this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.14, pPos.z), 9, 0xe8d5b5, 4.4);
        }
      }
    }

    // 3. Advance active maneuver states (Roll, Vault)
    if (this.isRolling) {
      this.rollProgress += dt * 1.85;
      this.trailTimer -= dt;
      if (this.trailTimer <= 0 && this.grounded) {
        this.trailTimer = 0.055;
        this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.08, pPos.z), 2, 0xd8bd94, 1.8);
      }
      if (this.rollProgress >= 1.0) {
        this.isRolling = false;
        this.rollProgress = 0;
        this.rollCooldown = 0.18;
        const keepSpeed = inLen > 0.1 ? cfg.runSpeed * 0.72 : 1.5;
        this.playerVel.x = this.actionDirX * keepSpeed;
        this.playerVel.z = this.actionDirZ * keepSpeed;
      }
    }

    if (this.isVaulting) {
      this.vaultProgress += dt * 2.5;
      if (this.vaultProgress >= 1.0) {
        this.isVaulting = false;
        this.vaultProgress = 0;
      }
    }

    // 4. Horizontal velocity with Phase 1 Surface Friction Manager & GTA SA step-in inertia
    const footSurface = querySurfaceAt(pPos.x, pPos.z, this.accraCity.surfaceZones);
    this.currentSurface = footSurface;

    if (!this.isRolling && !this.isVaulting) {
      let targetSpeed = cfg.runSpeed;
      if (this.isCrouching) targetSpeed = cfg.walkSpeed * 0.82;
      else if (this.isWalking) targetSpeed = cfg.walkSpeed;
      else if (this.isAiming) targetSpeed = cfg.walkSpeed * 1.2;
      else if (this.isSprinting) targetSpeed = cfg.sprintSpeed;
      if (this.grounded) {
        targetSpeed *= footSurface.speedMult;
      }

      const targetVx = wishX * targetSpeed;
      const targetVz = wishZ * targetSpeed;
      const curHSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);

      // Detect sudden release from fast sprint -> brief heel-brake skid stop colored by surface
      if (inLen < 0.08 && this.grounded && curHSpeed > 7.4 && this.stopTimer <= 0) {
        this.stopTimer = 0.22;
        this.audio.playSkid();
        this.spawnDust(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.06, pPos.z), 5, footSurface.dustColor, 2.5);
      }

      const accel = this.grounded
        ? (inLen > 0.08 ? cfg.groundAccel : cfg.groundAccel * 0.78) * Math.max(0.5, footSurface.grip)
        : cfg.airAccel;
      const nativeMotion = stepNativePlayerMotion({
        velocityX: this.playerVel.x,
        velocityZ: this.playerVel.z,
        stamina: 100,
        forward: wishZ,
        strafe: wishX,
        moveSpeed: targetSpeed,
        sprintMultiplier: 1,
        acceleration: accel,
        groundFriction: accel * 2.2,
        airControl: 1,
        deltaSeconds: dt,
        grounded: this.grounded,
        sprinting: false,
      });
      if (nativeMotion) {
        this.playerVel.x = nativeMotion.velocityX;
        this.playerVel.z = nativeMotion.velocityZ;
      } else {
        this.playerVel.x = moveToward(this.playerVel.x, targetVx, accel * dt);
        this.playerVel.z = moveToward(this.playerVel.z, targetVz, accel * dt);
      }
    }

    // Phase 2 Hand-to-hand melee, dodge weave & Atlantic ocean swimming/diving update
    this.updateMeleeAndSwim(dt, pPos);

    // 5. Height Acceleration & Apex Hang-Time Gravity Curve (overridden by buoyancy when swimming!)
    if (!this.combat.isSwimming) {
      let effGravity = cfg.gravity;
      if (!this.grounded && !this.isVaulting) {
        if (Math.abs(this.playerVel.y) < 3.4) {
          effGravity *= 1.0 - cfg.heightAccel;
        } else if (this.playerVel.y < 0) {
          effGravity *= 1.18;
        }
      } else if (this.isVaulting) {
        effGravity *= 0.85;
      }
      if (this.grounded && this.playerVel.y < 0) {
        this.playerVel.y = -1.6;
      } else {
        this.playerVel.y = Math.max(-34, this.playerVel.y - effGravity * dt);
      }
    }

    // Check pneumatic Jump Pads
    this.jumpPadCooldown = Math.max(0, this.jumpPadCooldown - dt);
    if (this.jumpPadCooldown <= 0) {
      for (const pad of JUMP_PADS) {
        const dx = pPos.x - pad.x;
        const dz = pPos.z - pad.z;
        const dy = pPos.y - PLAYER_FOOT_OFFSET - pad.y;
        if (dx * dx + dz * dz < pad.radius * pad.radius && Math.abs(dy) < 0.85) {
          this.playerVel.y = pad.impulseY;
          this.playerVel.x = pad.impulseX;
          this.playerVel.z = pad.impulseZ;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpsRemaining = 1;
          this.jumpPadCooldown = 0.45;
          this.squashY = 1.28;
          this.audio.playJumpPad();
          this.spawnSparks(new THREE.Vector3(pad.x, pad.y + 0.35, pad.z), 12, 0xe8d5b5, 6.2);
          break;
        }
      }
    }

    // Vehicles use custom handling rather than Rapier bodies, so resolve their solid body bounds here.
    pPos = this.resolvePlayerVehicleContacts(pPos);

    // Sync with Rapier wall/ceiling collisions using lastAppliedVelY so fresh jump impulses are NEVER erased!
    const curVel = this.playerBody.linvel();
    if (curVel.y < this.lastAppliedVelY - 4 && this.lastAppliedVelY > 1.5) {
      this.playerVel.y = Math.max(0, curVel.y);
    }
    const actualH = Math.hypot(curVel.x, curVel.z);
    const desiredH = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (actualH < desiredH * 0.45 && desiredH > 2.5 && !this.isVaulting) {
      this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, curVel.x, 0.35);
      this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, curVel.z, 0.35);
    }
    this.actualSpeed = actualH;

    this.playerBody.setLinvel({ x: this.playerVel.x, y: this.playerVel.y, z: this.playerVel.z }, true);
    this.lastAppliedVelY = this.playerVel.y;

    // Safety clamp if somehow outside bounds
    if (pPos.y < -12) {
      this.playerBody.setTranslation(PLAYER_SPAWN, true);
      this.playerVel = { x: 0, y: 0, z: 0 };
      this.lastAppliedVelY = 0;
      this.actualSpeed = 0;
    }

    // 6. GTA San Andreas Character Heading & Turning Rate
    const aiming = this.isAiming || this.pointerDown || this.fireKeyHeld || this.aimingTimer > 0;
    let targetYaw = this.heroYaw;
    let turnLambda = 12;
    if (this.isRolling || this.isVaulting) {
      targetYaw = Math.atan2(this.actionDirX, this.actionDirZ);
      turnLambda = 20;
    } else if (aiming) {
      // Combat strafe facing crosshair (model forward is +Z)
      targetYaw = this.camYaw + Math.PI;
      turnLambda = 18;
    } else if (inLen > 0.1) {
      // Free GTA SA movement: hero turns smoothly into direction of travel
      targetYaw = Math.atan2(wishX, wishZ);
      turnLambda = this.isSprinting ? 9.5 : 13.0;
    }
    const prevYaw = this.heroYaw;
    this.heroYaw = dampAngle(this.heroYaw, targetYaw, turnLambda, dt);
    let dyaw = ((this.heroYaw - prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.heroTurnRate = THREE.MathUtils.clamp(dyaw / Math.max(0.001, dt), -9, 9);

    // 7. Distance-Locked Stride Phase → Zero Foot-Sliding & Synced Footstep Audio/Dust
    if (this.grounded && !this.isRolling && !this.isVaulting && this.actualSpeed > 0.35) {
      const strideRate = this.isSprinting ? 1.18 : this.isCrouching ? 1.55 : 1.38;
      this.stridePhase += this.actualSpeed * dt * strideRate;
      const stepIdx = Math.floor(this.stridePhase / Math.PI);
      if (stepIdx !== this.lastStepIndex) {
        this.lastStepIndex = stepIdx;
        this.audio.playFootstep(this.isSprinting, footSurface.type);
        if (this.isSprinting) {
          this.spawnSparks(new THREE.Vector3(pPos.x, pPos.y - PLAYER_FOOT_OFFSET + 0.05, pPos.z), 2, 0xd8bd94, 1.8);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const playerPos = this.playerBody.translation();

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ePos = e.body.translation();
      const dx = playerPos.x - ePos.x;
      const dy = playerPos.y - ePos.y;
      const dz = playerPos.z - ePos.z;
      const dist = Math.hypot(dx, dy, dz);

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) e.rig.setHitFlash(false);
      }
      e.recoil = Math.max(0, e.recoil - dt * 5);

      const canEngage = this.phase === 'playing' && dist < 30;
      let moveX = 0;
      let moveZ = 0;
      let faceX = 0;
      let faceZ = 1;

      if (canEngage) {
        e.alerted = true;
        faceX = dx;
        faceZ = dz;

        // Check unobstructed line of sight to player
        const rayDir = _v1.set(dx, dy, dz).normalize();
        const losRay = new this.rapier.Ray({ x: ePos.x, y: ePos.y + 0.35, z: ePos.z }, { x: rayDir.x, y: rayDir.y, z: rayDir.z });
        const wallBlock = this.world.castRay(losRay, Math.max(0.1, dist - 0.5), true, undefined, WORLD_ONLY_FILTER, e.collider);
        const hasLos = !wallBlock;

        // Tactical pursuit: close distance when the player is visible, strafe at close range,
        // and return to patrol when a building blocks line of sight.
        const flatDist = Math.hypot(dx, dz);
        const hiddenTargetWaypoint = !hasLos && flatDist > 4.0
          ? getPursuitAvoidanceWaypoint(
              ePos,
              { x: playerPos.x, z: playerPos.z },
              this.cityBoxes,
              ENEMY_RADIUS + 0.75,
            )
          : null;
        if (hasLos && flatDist > 5.8) {
          const chaseSpeed = e.windupTimer > 0 ? 1.8 : (e.isBoss ? 3.5 : 4.0);
          moveX = (dx / Math.max(0.01, flatDist)) * chaseSpeed;
          moveZ = (dz / Math.max(0.01, flatDist)) * chaseSpeed;
        } else if (hiddenTargetWaypoint) {
          // Enemies investigate Bruce's last visible position around cover rather
          // than abandoning the encounter and walking back to their spawn patrol.
          const routeX = hiddenTargetWaypoint.x - ePos.x;
          const routeZ = hiddenTargetWaypoint.z - ePos.z;
          const routeLength = Math.max(0.01, Math.hypot(routeX, routeZ));
          const investigateSpeed = e.windupTimer > 0 ? 1.5 : (e.isBoss ? 2.8 : 3.1);
          moveX = (routeX / routeLength) * investigateSpeed;
          moveZ = (routeZ / routeLength) * investigateSpeed;
          faceX = routeX;
          faceZ = routeZ;
        } else if (hasLos && flatDist > 0.1) {
          const strafeSign = e.id % 2 === 0 ? 1 : -1;
          const strafeSpeed = e.windupTimer > 0 ? 0.8 : 1.55;
          moveX = (-dz / flatDist) * strafeSpeed * strafeSign;
          moveZ = (dx / flatDist) * strafeSpeed * strafeSign;
        } else {
          const wp = e.spawn.patrol[e.patrolIdx];
          const wdx = wp[0] - ePos.x;
          const wdz = wp[1] - ePos.z;
          const wdist = Math.hypot(wdx, wdz);
          if (wdist < 0.7) {
            e.patrolIdx = (e.patrolIdx + 1) % e.spawn.patrol.length;
          } else {
            moveX = (wdx / wdist) * 2.1;
            moveZ = (wdz / wdist) * 2.1;
          }
        }

        // Telegraph laser sight windup (jammed when Agovi's System Override is active!)
        const jammed = this.overrideJamTimer > 0;
        if (jammed) {
          e.windupTimer = 0;
          (e.rig.telegraphLine.material as THREE.LineBasicMaterial).opacity = 0;
        } else if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          e.aimDir.set(dx, dy + 0.15, dz).normalize();
          const muzzle = e.rig.muzzleWorld();
          const end = _v2.copy(muzzle).addScaledVector(e.aimDir, Math.min(dist, 28));
          const posAttr = e.rig.telegraphLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
          posAttr.setXYZ(1, end.x, end.y, end.z);
          posAttr.needsUpdate = true;
          const lm = e.rig.telegraphLine.material as THREE.LineBasicMaterial;
          lm.opacity = 0.25 + (1 - e.windupTimer / e.windupDuration) * 0.7;

          if (e.windupTimer <= 0) {
            lm.opacity = 0;
            this.fireEnemyProjectile(e, muzzle, e.aimDir);
            const baseCd = e.isBoss ? 0.95 : Math.max(1.3, 2.5 - this.wave * 0.12);
            e.fireCooldown = baseCd + Math.random() * 0.55;
            e.recoil = 1.0;
          }
        } else {
          (e.rig.telegraphLine.material as THREE.LineBasicMaterial).opacity = 0;
          e.fireCooldown -= dt;
          if (hasLos && e.fireCooldown <= 0) {
            e.windupTimer = e.windupDuration;
            this.audio.playEnemyTelegraph();
          }
        }
      } else {
        // Calm idle patrol visible on Title Screen too!
        const wp = e.spawn.patrol[e.patrolIdx];
        const wdx = wp[0] - ePos.x;
        const wdz = wp[1] - ePos.z;
        const wdist = Math.hypot(wdx, wdz);
        if (wdist < 0.7) {
          e.patrolIdx = (e.patrolIdx + 1) % e.spawn.patrol.length;
        } else {
          moveX = (wdx / wdist) * 2.1;
          moveZ = (wdz / wdist) * 2.1;
          faceX = wdx;
          faceZ = wdz;
        }
        (e.rig.telegraphLine.material as THREE.LineBasicMaterial).opacity = 0;
      }

      // Apply velocity directly on XZ while preserving Rapier gravity on Y
      const curV = e.body.linvel();
      e.body.setLinvel({ x: moveX, y: curV.y, z: moveZ }, true);

      // Sync visual transform
      e.rig.root.position.set(ePos.x, ePos.y - (ENEMY_HALF_H + ENEMY_RADIUS), ePos.z);
      const targetYaw = Math.atan2(faceX, faceZ);
      e.rig.root.rotation.y = dampAngle(e.rig.root.rotation.y, targetYaw, 8, dt);

      const windRatio = e.windupTimer > 0 ? 1 - e.windupTimer / e.windupDuration : 0;
      e.rig.updateAnimation(dt, this.simTime + e.id * 1.7, Math.hypot(moveX, moveZ), windRatio, e.recoil);
    }
  }

  private fireEnemyProjectile(e: EnemyEntity, start: THREE.Vector3, dir: THREE.Vector3): void {
    this.alertNearbyNpcs(start.x, start.z, 34, 'panic');
    const mesh = new THREE.Mesh(this.sharedProjGeo, this.sharedProjMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      pos: start.clone(),
      vel: dir.clone().multiplyScalar(17.5 + this.wave * 0.9),
      age: 0,
      maxAge: 3.2,
    });
    this.audio.playEnemyShot();
    void e;
  }

  private updateProjectiles(dt: number): void {
    const pPos = this.playerBody.translation();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const stepLen = p.vel.length() * dt;
      const dir = _v1.copy(p.vel).normalize();

      // Check world obstacle hit
      const ray = new this.rapier.Ray({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, { x: dir.x, y: dir.y, z: dir.z });
      const wHit = this.world.castRay(ray, stepLen, true, undefined, WORLD_ONLY_FILTER);
      if (wHit) {
        this.spawnSparks(p.pos, 5, 0xff5a5a, 4);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      // Check player hit (invulnerable during peak combat roll; lower profile while crouching)
      if (this.phase === 'playing') {
        const rollIframes = this.isRolling && this.rollProgress < 0.78;
        if (!rollIframes) {
          const dx = p.pos.x - pPos.x;
          const dy = p.pos.y - pPos.y;
          const dz = p.pos.z - pPos.z;
          const hitH = this.isCrouching ? 0.68 : 0.95;
          if (dx * dx + dz * dz < 0.6 * 0.6 && Math.abs(dy) < hitH) {
            this.scene.remove(p.mesh);
            this.projectiles.splice(i, 1);
            this.damagePlayer(14);
          }
        }
      }
    }
  }

  private damagePlayer(amount: number): void {
    // Phase 2 Dodge i-frames & Block / Timed Parry mitigation
    if (this.combat.dodgeTimer > 0.05) {
      this.setStatusNote('Evaded!', 0.7);
      return;
    }
    if (this.combat.isBlocking) {
      const parry = this.realTime - this.combat.blockJustPressedAt < 0.28;
      amount = parry ? amount * 0.1 : amount * 0.32;
      this.stamina = Math.max(0, this.stamina - (parry ? 4 : 10));
      if (parry) {
        this.setStatusNote('PARRY!', 0.75);
        this.combat.hitStopTimer = 0.04;
      }
    }
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 0.85;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
    this.audio.playPlayerHurt();
    if (amount >= 10 && Math.random() < 0.35) {
      this.voiceBank.speak('protagonistHurt', 0.92, 1.12);
    }
    if (this.health <= 0) {
      this.phase = 'gameover';
      this.activeAnim = 'death';
      this.aimKeyHeld = false;
      this.fireKeyHeld = false;
      this.lookBehindHeld = false;
      this.exitPointerLockSafe();
      this.emitHud();
    }
  }

  private updateCamera(realDt: number): void {
    const pPos = this.playerBody.translation();

    if (this.phase === 'title') {
      // Atmospheric orbital hero showcase framing Kestrel in the Accra market lanes
      const t = this.realTime * 0.24;
      const orbitDist = 7.4;
      const cx = pPos.x + Math.sin(t) * orbitDist + 1.1;
      const cz = pPos.z + Math.cos(t) * orbitDist * 0.82;
      const cy = pPos.y + 2.1 + Math.sin(t * 0.7) * 0.28;
      this.camera.position.lerp(_v1.set(cx, cy, cz), 1 - Math.exp(-3.5 * realDt));
      _camLook.set(pPos.x, pPos.y + 0.65, pPos.z - 2.0);
      this.camera.lookAt(_camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, realDt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Smooth GTA-style Vehicle / Patrol Chopper chase camera
    if (this.activeVehicle && this.phase === 'playing') {
      const v = this.activeVehicle;
      const isAircraft = Boolean(v.handling.isHeli || v.handling.isPlane);
      const isLarge = v.kind === 'trotro' || v.kind === 'suv';
      const chaseYaw = v.yaw + this.vehicleCamYawOffset + (this.lookBehindHeld ? Math.PI : 0);
      const dist = isAircraft ? 14.5 : isLarge ? 9.4 : 7.8;
      const height = isAircraft ? 5.2 : isLarge ? 3.8 : 2.95;

      const fx = Math.sin(chaseYaw);
      const fz = Math.cos(chaseYaw);
      _camTarget.set(v.pos.x - fx * dist, v.pos.y + height + Math.max(-1.2, -this.camPitch * 4.0), v.pos.z - fz * dist);

      this.currentCamPos.lerp(_camTarget, 1 - Math.exp(-(isAircraft ? 6.5 : 8.5) * realDt));
      let sx = 0;
      let sy = 0;
      if (this.shakeIntensity > 0.005) {
        sx = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
        sy = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, realDt);
      }
      this.camera.position.set(this.currentCamPos.x + sx, this.currentCamPos.y + sy, this.currentCamPos.z);

      _camLook.set(v.pos.x + fx * 10, v.pos.y + (isAircraft ? 1.8 : 1.45), v.pos.z + fz * 10);
      this.currentCamLook.lerp(_camLook, 1 - Math.exp(-12 * realDt));
      this.camera.lookAt(this.currentCamLook);

      const spd = Math.hypot(v.vel.x, v.vel.z);
      const targetFov = (isAircraft ? 64 : 62) + Math.min(12, spd * 0.36);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, realDt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Over-the-shoulder action shooter camera with mode presets, zoom, crouch offset & look behind
    const effYaw = this.camYaw + (this.lookBehindHeld ? Math.PI : 0);
    const fwdX = -Math.sin(effYaw);
    const fwdZ = -Math.cos(effYaw);
    const rgtX = Math.cos(effYaw);
    const rgtZ = -Math.sin(effYaw);

    const shoulderRight = this.isAiming ? 0.74 : 0.86;
    const baseModeDist = this.cameraMode === 'close' ? 3.8 : this.cameraMode === 'far' ? 7.6 : 5.4;
    const desiredDist =
      this.phase === 'gameover'
        ? 7.0
        : THREE.MathUtils.clamp(
            baseModeDist + this.cameraZoomOffset - (this.isAiming ? 1.45 : 0),
            2.0,
            10.5
          );
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);

    const pivotX = pPos.x + rgtX * shoulderRight;
    const pivotY = pPos.y + 0.78 - (this.isCrouching ? 0.36 : 0);
    const pivotZ = pPos.z + rgtZ * shoulderRight;

    const armX = -fwdX * cosP * desiredDist;
    const armY = -sinP * desiredDist + 0.55;
    const armZ = -fwdZ * cosP * desiredDist;

    // Camera wall-avoidance raycast via Rapier so camera never clips inside pillars/walls
    let safeDist = desiredDist;
    const armLen = Math.hypot(armX, armY, armZ);
    if (armLen > 0.2) {
      const camRay = new this.rapier.Ray(
        { x: pivotX, y: pivotY, z: pivotZ },
        { x: armX / armLen, y: armY / armLen, z: armZ / armLen }
      );
      const hit = this.world.castRay(camRay, armLen, true, undefined, WORLD_ONLY_FILTER, this.playerCollider);
      if (hit) {
        safeDist = Math.max(1.3, hit.timeOfImpact - 0.35);
      }
    }

    const scale = safeDist / Math.max(0.001, armLen);
    _camTarget.set(pivotX + armX * scale, pivotY + armY * scale, pivotZ + armZ * scale);

    const followLambda = 22;
    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _camTarget.x, followLambda, realDt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _camTarget.y, followLambda, realDt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _camTarget.z, followLambda, realDt);

    // Camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
      sy = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, realDt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.currentCamPos.x + sx, this.currentCamPos.y + sy, this.currentCamPos.z);

    // Aim point straight ahead along yaw/pitch
    _camLook.set(
      pivotX + fwdX * cosP * 24,
      pivotY + sinP * 24,
      pivotZ + fwdZ * cosP * 24
    );
    this.currentCamLook.lerp(_camLook, 1 - Math.exp(-32 * realDt));
    this.camera.lookAt(this.currentCamLook);

    // Dynamic FOV cue (Sniper scope 22° zoom, tight aim 52°, subtle widen on sprint)
    const activeWpn = this.getActiveWeapon();
    this.sniperScoped = this.isAiming && activeWpn.id === 'sniper' && this.weaponsDrawn && !this.activeVehicle && !this.weaponWheelOpen;
    const hSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const targetFov = this.sniperScoped ? 22 : this.isAiming ? 52 : 61 + Math.min(7, hSpeed * 0.4);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, this.sniperScoped ? 14 : 9, realDt);
    this.camera.updateProjectionMatrix();
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.12, Math.max(0.0005, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.realTime += rawDt;

    // Hitstop micro-freeze on kills OR GTA SA Radial Weapon Wheel time dilation (0.22x)!
    let simDt = rawDt * (this.weaponWheelOpen ? 0.22 : 1.0);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      simDt = 0;
    }

    // Continuous fire while mouse or Left Ctrl held
    if (this.fireCooldown > 0) this.fireCooldown -= rawDt;
    if (this.phase === 'playing' && !this.weaponWheelOpen && (this.pointerDown || this.fireKeyHeld) && this.fireCooldown <= 0) {
      this.tryShoot();
    }

    // Reload timer using real weapon reserve ammo
    if (this.reloading) {
      const wpn = this.getActiveWeapon();
      this.reloadTimer += rawDt;
      if (this.reloadTimer >= wpn.reloadTime) {
        this.reloading = false;
        const need = wpn.magSize - this.weaponAmmo[this.weaponIndex];
        const take = Math.min(need, this.weaponReserve[this.weaponIndex]);
        this.weaponAmmo[this.weaponIndex] += take;
        this.weaponReserve[this.weaponIndex] -= take;
      }
    }

    // Wave clear progression
    if (this.waveClearDelay > 0 && this.phase === 'playing') {
      this.waveClearDelay -= rawDt;
      if (this.waveClearDelay <= 0) {
        this.spawnWave(this.wave + 1, false);
      }
    }

    // Combo & HUD visual timers
    if (this.comboTimer > 0) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    this.hitMarker = Math.max(0, this.hitMarker - rawDt * 4.5);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.8);
    const targetSpread = this.isAiming ? 0.5 : this.isCrouching ? 1.0 : 2.5;
    this.crosshairSpread = THREE.MathUtils.damp(this.crosshairSpread, targetSpread, 12, rawDt);
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= rawDt;
      if (this.waveBannerTimer <= 0) this.waveBanner = null;
    }
    if (this.statusNoteTimer > 0) {
      this.statusNoteTimer -= rawDt;
      if (this.statusNoteTimer <= 0) this.statusNote = null;
    }
    if (this.specialActiveTimer > 0) this.specialActiveTimer = Math.max(0, this.specialActiveTimer - rawDt);
    if (this.specialCooldownTimer > 0) this.specialCooldownTimer = Math.max(0, this.specialCooldownTimer - rawDt);
    if (this.overrideJamTimer > 0) this.overrideJamTimer = Math.max(0, this.overrideJamTimer - rawDt);

    // Dialogue subtitle queue advancement (with story beat callbacks!)
    if (this.activeDialogue) {
      this.dialogueTimer -= rawDt;
      if (this.dialogueTimer <= 0) {
        const doneCb = this.activeDialogueOnComplete;
        this.activeDialogueOnComplete = undefined;
        if (this.dialogueQueue.length > 0) {
          const next = this.dialogueQueue.shift()!;
          this.activeDialogue = { speaker: next.speaker, text: next.text, color: next.color };
          this.activeDialogueOnComplete = next.onComplete;
          this.dialogueTimer = next.duration;
        } else {
          this.activeDialogue = null;
        }
        if (doneCb) doneCb();
      }
    }

    // Advance Mission 1 story choreography & animated Makola Market crew
    if (this.phase !== 'paused') {
      this.updateStorySequence(simDt > 0 ? simDt : rawDt);
    }

    // Flash drive bobbing & proximity check
    if (this.flashDriveActive && this.flashDriveGroup && this.playerBody) {
      this.flashDriveGroup.rotation.y += rawDt * 2.2;
      this.flashDriveGroup.position.y = this.flashDrivePos.y + Math.sin(this.realTime * 3.5) * 0.14;
      const pp = this.playerBody.translation();
      const d = Math.hypot(pp.x - this.flashDrivePos.x, pp.z - this.flashDrivePos.z);
      this.driveNearby = d <= 3.4;
      if (d <= 1.6) {
        this.tryPickupFlashDrive();
      }
    } else {
      this.driveNearby = false;
    }

    // Phase 1 Continuous Day/Night sun orbit clock (gentle 1 in-game hour per ~45s real time)
    if (this.phase === 'playing') {
      this.clockHours = (this.clockHours + rawDt / 45) % 24;
      // Keep the normal world clock and ambient systems in sync. Dumsor is
      // deliberately preserved as a story/event override until changed by N.
      if (this.timeOfDay !== 'dumsor') this.timeOfDay = getAmbientTimeBand(this.clockHours);
    }

    // Dynamic Accra Time-of-Day lighting (Afternoon / Golden Sunset / Night / Dumsor Blackout)
    const effectiveMode: TimeOfDayMode = this.phase === 'title' ? 'afternoon' : this.timeOfDay;
    const targetBlackout = effectiveMode === 'dumsor' ? 1.0 : effectiveMode === 'night' ? 0.85 : effectiveMode === 'sunset' ? 0.32 : 0.0;
    this.blackoutBlend = THREE.MathUtils.damp(this.blackoutBlend, targetBlackout, 1.5, rawDt);

    if (this.sunLight && this.hemiLight && this.rimLight && this.scene.fog) {
      const sunTargetInt = effectiveMode === 'afternoon' ? 2.45 : effectiveMode === 'sunset' ? 2.1 : effectiveMode === 'night' ? 0.65 : 0.45;
      const sunTargetHex = effectiveMode === 'afternoon' ? 0xffdfa8 : effectiveMode === 'sunset' ? 0xff9a52 : 0x6b82b8;
      const bgHex = effectiveMode === 'afternoon' ? 0x9dc7e8 : effectiveMode === 'sunset' ? 0xd98a5f : effectiveMode === 'night' ? 0x0e1828 : 0x161d2b;
      const fogDen = effectiveMode === 'afternoon' ? 0.0036 : effectiveMode === 'sunset' ? 0.0052 : effectiveMode === 'night' ? 0.0072 : 0.0098;

      this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, sunTargetInt, 2.0, rawDt);
      _sunTargetColor.setHex(sunTargetHex);
      this.sunLight.color.lerp(_sunTargetColor, 1 - Math.exp(-2.2 * rawDt));
      this.hemiLight.intensity = THREE.MathUtils.damp(
        this.hemiLight.intensity,
        effectiveMode === 'afternoon' ? 1.0 : effectiveMode === 'sunset' ? 0.72 : 0.36,
        2.0,
        rawDt
      );
      this.rimLight.intensity = THREE.MathUtils.damp(
        this.rimLight.intensity,
        effectiveMode === 'afternoon' ? 0.7 : 0.38,
        2.0,
        rawDt
      );
      _bgTargetColor.setHex(bgHex);
      const bg = (this.scene.background as THREE.Color) ?? new THREE.Color(bgHex);
      bg.lerp(_bgTargetColor, 1 - Math.exp(-2.0 * rawDt));
      this.scene.background = bg;
      (this.scene.fog as THREE.FogExp2).color.copy(bg);
      (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp((this.scene.fog as THREE.FogExp2).density, fogDen, 2.0, rawDt);

      // Subtle Dumsor blackout flicker on market generators + Accra city streetlamps/windows!
      const flicker = effectiveMode === 'dumsor' && Math.sin(this.realTime * 19) * Math.sin(this.realTime * 7.3) > 0.78 ? 0.35 : 1.0;
      const lampFactor = (effectiveMode === 'night' ? 1.0 : effectiveMode === 'dumsor' ? 0.85 : effectiveMode === 'sunset' ? 0.4 : 0.0) * flicker;
      this.marketLanterns.forEach((l) => {
        l.intensity = lampFactor * 22;
      });
      this.accraCity.lampLights.forEach((l) => {
        l.intensity = lampFactor * 24;
      });
      this.accraCity.lampMats.forEach((m) => {
        m.color.setHex(lampFactor > 0.2 ? 0xffd88c : 0x6b7280);
      });
      // Sync intact Phase 1 destructible streetlights (skip toppled poles!)
      for (const prop of this.destructibleStreetProps) {
        if (prop.kind !== 'streetlight' || prop.detached || prop.broken) continue;
        if (prop.light) prop.light.intensity = lampFactor * 20;
        if (prop.lampMat) prop.lampMat.color.setHex(lampFactor > 0.2 ? 0xffd88c : 0x6b7280);
      }
      this.accraCity.windowMats.forEach((m) => {
        m.emissiveIntensity = effectiveMode === 'night' ? 1.15 : effectiveMode === 'dumsor' ? 0.45 * flicker : effectiveMode === 'sunset' ? 0.55 : 0.1;
      });
    }

    // Rotate iconic Jamestown Lighthouse beam + animate Atlantic ocean waves when near coast
    if (this.accraCity) {
      this.accraCity.beaconBeam.rotation.y += rawDt * 1.15;
      const oMat = this.accraCity.oceanMesh.material as THREE.MeshStandardMaterial;
      oMat.color.setHex(effectiveMode === 'night' || effectiveMode === 'dumsor' ? 0x0b2538 : effectiveMode === 'sunset' ? 0x1e4866 : 0x165370);
      this.oceanAnimTimer -= rawDt;
      const pz = this.playerBody ? this.playerBody.translation().z : 0;
      if (this.oceanAnimTimer <= 0 && pz > 45) {
        this.oceanAnimTimer = 0.05;
        const oPos = this.accraCity.oceanMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < oPos.count; i++) {
          const vx = oPos.getX(i);
          const vy = oPos.getY(i);
          oPos.setZ(i, sampleWaterHeight(vx, 250 - vy, this.realTime) - ATLANTIC_WATER.baseY);
        }
        oPos.needsUpdate = true;
      }
    }

    // Update Phase 1 destructible street props, harbor buoyancy & Phase 4 rockets/grenades/pickups
    if (this.phase !== 'paused') {
      updateDestructibleProps(this.destructibleStreetProps, rawDt, (p, c, col, s) => this.spawnSparks(p, c, col, s));
      updateBuoyancyBodies(this.buoyancyBodies, rawDt, this.realTime);
      this.phase4Vfx.update(
        simDt,
        (p, c, col, s) => this.spawnSparks(p, c, col, s),
        (pos) => {
          for (const box of this.cityBoxes) {
            if (Math.abs(pos.x - box.x) < box.hw + 0.3 && Math.abs(pos.z - box.z) < box.hd + 0.3 && pos.y < box.h) return true;
          }
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const ep = e.body.translation();
            if (Math.hypot(pos.x - ep.x, pos.z - ep.z) < 0.85 && Math.abs(pos.y - ep.y) < 1.3) return true;
          }
          for (const v of this.vehicles) {
            if (v.destroyed || v === this.activeVehicle) continue;
            if (Math.hypot(pos.x - v.pos.x, pos.z - v.pos.z) < Math.max(v.handling.halfW, v.handling.halfL) && pos.y < v.pos.y + v.handling.height) return true;
          }
          return false;
        },
        (pos, radius, dmg, label) => this.detonateExplosion(pos, radius, dmg, label)
      );

      // Floating glowing world weapon pickups
      const pp = this.playerBody.translation();
      for (const pk of this.weaponPickups) {
        if (pk.respawnTimer > 0) {
          pk.respawnTimer -= rawDt;
          pk.mesh.visible = false;
          pk.ring.visible = false;
          continue;
        }
        pk.mesh.visible = true;
        pk.ring.visible = true;
        pk.mesh.rotation.y += rawDt * 1.9;
        pk.mesh.position.y = pk.pos.y + Math.sin(this.realTime * 3.1 + pk.id) * 0.14;
        if (this.phase === 'playing' && Math.hypot(pp.x - pk.pos.x, pp.z - pk.pos.z) < 1.95) {
          const def = WEAPON_DEFS[pk.weaponIndex];
          this.weaponReserve[pk.weaponIndex] = Math.min(def.maxReserve, this.weaponReserve[pk.weaponIndex] + pk.ammoGrant);
          this.audio.playWeaponSwitch();
          this.setStatusNote(`+${pk.ammoGrant} ${pk.label} Ammo`, 1.4);
          pk.respawnTimer = 24;
        }
      }
    }

    // Live San Andreas-style vehicle engine / rotor / prop / NOS + siren + ambience loops
    const isPlaying = this.phase === 'playing';
    const isPaused = this.phase === 'paused';
    if (isPlaying && this.activeVehicle) {
      const av = this.activeVehicle;
      const spdRatio = Math.min(1.15, Math.hypot(av.vel.x, av.vel.z) / Math.max(1, av.handling.maxSpeed));
      const audioKind = av.handling.isHeli
        ? 'heli'
        : av.handling.isPlane
          ? 'plane'
          : av.kind === 'bmx'
            ? 'bmx'
            : 'car';
      const boosting =
        audioKind === 'car' &&
        (this.held.has('ShiftLeft') || this.held.has('ShiftRight')) &&
        av.nitro > 2 &&
        spdRatio > 0.08;
      this.audio.setEngineLoop(true, spdRatio, audioKind, boosting);
    } else {
      this.audio.setEngineLoop(false, 0);
    }

    // Distance-attenuated police siren loop & dynamic coastal/city ambience
    const pAudioPos = this.playerBody?.translation();
    if (pAudioPos && isPlaying) {
      let minSirenDist = Infinity;
      for (const v of this.vehicles) {
        if (!v.sirenOn || v.destroyed) continue;
        const d = Math.hypot(v.pos.x - pAudioPos.x, v.pos.z - pAudioPos.z);
        if (d < minSirenDist) minSirenDist = d;
      }
      this.audio.updatePoliceSiren(minSirenDist, this.wantedLevel, isPaused);
      const beachFactor = THREE.MathUtils.clamp((pAudioPos.z - 15) / 70, 0, 1);
      const isNight = this.timeOfDay === 'night' || this.timeOfDay === 'dumsor';
      this.audio.updateAmbience(beachFactor, isNight, this.combat.isDiving, isPaused);
    } else {
      this.audio.updatePoliceSiren(Infinity, 0, true);
      this.audio.updateAmbience(0, false, false, true);
    }

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= rawDt;
      if (this.muzzleLightTimer <= 0) {
        this.muzzleLight.intensity = 0;
        this.muzzleFlashMesh.visible = false;
      }
    }

    // Fixed-timestep Rapier simulation (paused cleanly when paused)
    if (this.phase !== 'paused' && simDt > 0) {
      this.simTime += simDt;
      this.accumulator += simDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 8) {
        this.fixedPhysicsStep(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
    }

    // Sync hero rig & animations using actual velocity + GTA SA heading + distance-locked stride
    if (this.heroRig && this.playerBody) {
      const pPos = this.playerBody.translation();
      const ridingBike = Boolean(
        this.activeVehicle &&
        !this.vehicleInteraction &&
        (this.activeVehicle.kind === 'bike' || this.activeVehicle.kind === 'bmx')
      );
      if (ridingBike && this.activeVehicle) {
        this.heroRig.root.position.set(
          this.activeVehicle.pos.x,
          this.activeVehicle.pos.y + 0.42,
          this.activeVehicle.pos.z - 0.08
        );
        this.heroRig.root.rotation.y = this.activeVehicle.yaw;
        this.heroRig.root.visible = true;
      } else {
        this.heroRig.root.position.set(pPos.x, pPos.y - PLAYER_FOOT_OFFSET, pPos.z);
        const targetRigYaw = this.phase === 'title' ? 0 : this.heroYaw;
        this.heroRig.root.rotation.y = dampAngle(this.heroRig.root.rotation.y, targetRigYaw, 22, rawDt);
      }

      const hSpeed = this.phase === 'playing' ? this.actualSpeed : 0;
      if (this.phase === 'gameover') this.activeAnim = 'death';
      else if (this.combat.isDiving) this.activeAnim = 'dive';
      else if (this.combat.isSwimming) this.activeAnim = 'swim';
      else if (this.combat.dodgeTimer > 0) this.activeAnim = 'dodge';
      else if (this.combat.activeMove) this.activeAnim = this.combat.activeMove.anim;
      else if (this.combat.isBlocking) this.activeAnim = 'block';
      else if (this.isRolling) this.activeAnim = 'roll';
      else if (this.isVaulting) this.activeAnim = 'vault';
      else if (!this.grounded && this.playerVel.y > 0.6) this.activeAnim = 'jump';
      else if (!this.grounded) this.activeAnim = 'fall';
      else if (this.landTimer > 0) this.activeAnim = 'land';
      else if (this.stopTimer > 0 && hSpeed > 1.2) this.activeAnim = 'stop';
      else if (this.isCrouching && hSpeed > 0.35) this.activeAnim = 'crouchWalk';
      else if (this.isCrouching) this.activeAnim = 'crouch';
      else if (this.isSprinting && hSpeed > 3.5) this.activeAnim = 'sprint';
      else if (hSpeed > 4.2) this.activeAnim = 'run';
      else if (hSpeed > 0.45) this.activeAnim = 'walk';
      else if (this.shootKick > 0.25) this.activeAnim = 'shoot';
      else this.activeAnim = 'idle';

      // Convert world velocity & roll direction into hero's local space (+Z = hero forward)
      const cosH = Math.cos(this.heroYaw);
      const sinH = Math.sin(this.heroYaw);
      const vLocalX = (this.playerVel.x * cosH - this.playerVel.z * sinH) / Math.max(0.5, this.config.runSpeed);
      const vLocalZ = (this.playerVel.x * sinH + this.playerVel.z * cosH) / Math.max(0.5, this.config.runSpeed);
      const actLocalX = this.actionDirX * cosH - this.actionDirZ * sinH;
      const actLocalZ = this.actionDirX * sinH + this.actionDirZ * cosH;

      this.squashY = THREE.MathUtils.damp(this.squashY, 1.0, 14, rawDt);
      this.shootKick = THREE.MathUtils.damp(this.shootKick, 0, 15, rawDt);

      const animDt = this.phase === 'paused' ? 0 : simDt;
      const actionProgress = this.isRolling
        ? this.rollProgress
        : this.isVaulting
          ? this.vaultProgress
          : 0;

      this.heroRig.updateAnimation({
        dt: animDt,
        time: this.simTime,
        state: this.activeAnim,
        horizSpeed: hSpeed,
        stridePhase: this.stridePhase,
        localMoveX: vLocalX,
        localMoveZ: vLocalZ,
        turnRate: this.heroTurnRate,
        vy: this.playerVel.y,
        aimPitch: this.camPitch,
        shootKick: this.shootKick,
        actionProgress,
        rollDirLocalX: actLocalX,
        rollDirLocalZ: actLocalZ,
        squashY: this.squashY,
        landRatio: this.landTimer > 0 ? Math.min(1, this.landTimer / 0.16) * this.landIntensity : 0,
        aiming: this.weaponsDrawn && !this.combat.activeMove && !this.combat.isBlocking && !this.combat.isSwimming && (this.isAiming || this.pointerDown || this.fireKeyHeld || this.aimingTimer > 0),
        unarmed: !this.weaponsDrawn || Boolean(this.combat.activeMove) || this.combat.isBlocking || this.combat.isSwimming || this.combat.dodgeTimer > 0,
      });
      if (ridingBike) this.heroRideDriver?.poseRiding(this.simTime);
    }

    // Animate glowing Jump Pad rings
    for (const jp of this.jumpPadVisuals) {
      jp.ring.position.y = 0.45 + ((this.simTime * 1.4) % 0.9);
      const s = 0.8 + ((this.simTime * 1.4) % 0.9) * 0.45;
      jp.ring.scale.setScalar(s);
      jp.core.rotation.y += simDt * 1.2;
    }

    // Update bullet tracers & debris particles
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.age += rawDt;
      if (t.age >= t.maxAge) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t.age / t.maxAge;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      const pdt = this.phase === 'paused' ? 0 : simDt;
      pt.age += pdt;
      if (pt.age >= pt.maxAge) {
        this.scene.remove(pt.mesh);
        const particleMat = pt.mesh.material as THREE.Material;
        if (particleMat.transparent) particleMat.dispose();
        this.particles.splice(i, 1);
      } else {
        pt.vel.y -= pt.gravity * pdt;
        pt.mesh.position.addScaledVector(pt.vel, pdt);
        pt.mesh.rotation.x += pdt * 2.2;
        pt.mesh.rotation.y += pdt * 1.7;
        const life = 1 - pt.age / pt.maxAge;
        pt.mesh.scale.setScalar(pt.scale0 * life);
        const particleMat = pt.mesh.material as THREE.Material;
        if (particleMat.transparent) (particleMat as THREE.MeshBasicMaterial).opacity = 0.28 * life;
      }
    }

    this.updateCamera(rawDt);

    // Keep shadow frustum smoothly following player/vehicle across the full Accra map
    if (this.sunLight && this.playerBody) {
      const sp = this.playerBody.translation();
      this.sunLight.position.set(sp.x + 38, sp.y + 32, sp.z - 18);
      this.sunLight.target.position.set(sp.x, sp.y, sp.z);
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD updates (~20Hz) so React never runs at 60fps
    this.hudEmitTimer -= rawDt;
    if (this.hudEmitTimer <= 0) {
      this.hudEmitTimer = 0.05;
      this.emitHud();
    }

    // Schedule next frame cleanly (afterDraw fence sync on software WebGL)
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 16);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 16);
      }
    };
    this.frameId = window.setTimeout(poll, 4);
  }

  private emitHud(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const indicators: HudSnapshot['enemyIndicators'] = [];

    let bossName: string | null = null;
    let bossHpRatio = 0;
    if (this.phase === 'playing' && this.camera) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.isBoss) {
          bossName = e.bossName ?? 'Commander Raxen';
          bossHpRatio = Math.max(0, e.hp / e.maxHp);
        }
        const revealAll = this.overrideJamTimer > 0;
        if (!revealAll && !e.isBoss && e.hp >= e.maxHp && e.windupTimer <= 0) continue;
        const ep = e.body.translation();
        _proj.set(ep.x, ep.y + (e.isBoss ? 1.6 : 1.38), ep.z).project(this.camera);
        if (_proj.z < 1 && Math.abs(_proj.x) < 1.05 && Math.abs(_proj.y) < 1.05) {
          indicators.push({
            id: e.id,
            x: (_proj.x * 0.5 + 0.5) * w,
            y: (-_proj.y * 0.5 + 0.5) * h,
            hpRatio: Math.max(0, e.hp / e.maxHp),
            visible: true,
            alerting: e.windupTimer > 0,
            isBoss: Boolean(e.isBoss),
          });
        }
      }
    }

    const alive = this.enemies.filter((e) => e.alive).length;
    const wpn = this.getActiveWeapon();
    const hero = this.getActiveHero();
    const pPos = this.playerBody ? this.playerBody.translation() : { x: 0, y: 0, z: 0 };

    // Populate live radar blips for minimap canvas
    const radarBlips: RadarBlip[] = [
      { x: -28, z: 110, kind: 'landmark' }, // Jamestown Lighthouse
      { x: 0, z: -124, kind: 'landmark' }, // Black Crown HQ
      { x: this.safehousePos.x, z: this.safehousePos.z, kind: 'landmark' }, // Makola crew hideout
      ...GHANA_BUSINESSES.map((business) => ({ x: business.x, z: business.z, kind: 'property' as const })),
      ...GHANA_STREET_RACES.map((route) => ({ x: route.start.x, z: route.start.z, kind: 'race' as const })),
      ...GHANA_GARAGES.map((garage) => ({ x: garage.x, z: garage.z, kind: 'garage' as const })),
      ...GHANA_TERRITORY_WAR_SITES.map((site) => ({ x: site.x, z: site.z, kind: 'war' as const })),
    ];
    if (this.flashDriveActive) {
      radarBlips.push({ x: this.flashDrivePos.x, z: this.flashDrivePos.z, kind: 'drive' });
    }
    if (this.taxiJobActive) radarBlips.push({ x: this.taxiJobTarget.x, z: this.taxiJobTarget.z, kind: 'story' });
    if (this.streetRaceActive && this.streetRaceRoute) {
      const checkpoint = this.streetRaceRoute.checkpoints[this.streetRaceCheckpointIndex];
      if (checkpoint) radarBlips.push({ x: checkpoint.x, z: checkpoint.z, kind: 'story' });
    }
    if (this.missionStage === 'naa_dede_warning' && this.naaDedeActor) {
      radarBlips.push({ x: this.naaDedePos.x, z: this.naaDedePos.z, kind: 'story' });
    }
    if (this.missionStage === 'campaign_travel') {
      const mission = CAMPAIGN_MISSIONS[this.campaignMissionIndex];
      if (mission) radarBlips.push({ x: mission.spawn.x, z: mission.spawn.z, kind: 'story' });
    } else if (this.missionStage === 'campaign_checkpoint') {
      const checkpoint = CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.route?.[this.campaignCheckpointIndex];
      if (checkpoint) radarBlips.push({ x: checkpoint.x, z: checkpoint.z, kind: 'story' });
    }
    for (const ally of this.storyAllies) {
      if (ally.root.visible) {
        radarBlips.push({ x: ally.root.position.x, z: ally.root.position.z, kind: 'ally' });
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ep = e.body.translation();
      radarBlips.push({ x: ep.x, z: ep.z, kind: e.isBoss ? 'boss' : 'enemy' });
    }
    for (const v of this.vehicles) {
      if (v.destroyed || v === this.activeVehicle) continue;
      radarBlips.push({
        x: v.pos.x,
        z: v.pos.z,
        kind: v.handling.isHeli || v.handling.isPlane ? 'heli' : v.isPoliceChaser ? 'police' : 'vehicle',
      });
    }

    const vActive = this.activeVehicle;
    const vehiclePrompt =
      !vActive && this.nearestVehicle
        ? this.nearestVehicle.kind === 'delivery'
          ? `[F] Drive ${this.nearestVehicle.handling.name} · [O] Cargo delivery`
          : this.nearestVehicle.kind === 'taxi'
            ? `[F] Drive ${this.nearestVehicle.handling.name} · [T] Taxi fare`
            : `[F] ${this.nearestVehicle.handling.isHeli || this.nearestVehicle.handling.isPlane ? 'Fly' : 'Drive'} ${this.nearestVehicle.handling.name}`
        : null;

    this.onHudUpdate({
      phase: this.phase,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      heroId: hero.id,
      heroName: hero.name,
      heroSpecialName: hero.specialName,
      heroAccent: hero.accentHex,
      specialReady: this.specialCooldownTimer <= 0 && this.specialActiveTimer <= 0,
      specialActive: this.specialActiveTimer > 0,
      specialCooldownRatio:
        hero.specialCooldown > 0 ? Math.min(1, this.specialCooldownTimer / hero.specialCooldown) : 0,
      missionStage: this.missionStage,
      missionObjective: this.taxiJobActive ? `Taxi fare · Take the passenger to ${this.taxiJobLabel}` : this.courierJobActive ? `Cargo delivery · Take the shipment to ${this.courierJobLabel}` : this.streetRaceActive && this.streetRaceRoute ? `Street race · Checkpoint ${this.streetRaceCheckpointIndex + 1} of ${this.streetRaceRoute.checkpoints.length}` : this.getMissionObjective(),
      campaignMissionNumber: this.campaignMissionIndex + 1,
      campaignTotalMissions: CAMPAIGN_MISSIONS.length,
      campaignMissionTitle: CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.title ?? 'Homecoming',
      campaignActTitle: CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.actTitle ?? 'Home Ground',
      campaignLocation: this.taxiJobActive ? this.taxiJobLabel : this.courierJobActive ? this.courierJobLabel : this.streetRaceActive && this.streetRaceRoute ? `${this.streetRaceRoute.city} · ${this.streetRaceRoute.name}` : CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.location ?? 'Accra, Ghana',
      campaignTimerSeconds: this.taxiJobActive ? Math.ceil(this.taxiJobTimer) : this.courierJobActive ? Math.ceil(this.courierJobTimer) : this.streetRaceActive ? Math.ceil(this.streetRaceTimer) : this.missionStage === 'campaign_checkpoint' && this.campaignTimerRemaining !== null ? Math.ceil(this.campaignTimerRemaining) : null,
      taxiJobActive: this.taxiJobActive,
      courierJobActive: this.courierJobActive,
      streetRaceActive: this.streetRaceActive,
      campaignTargetX: this.streetRaceActive && this.streetRaceRoute ? this.streetRaceRoute.checkpoints[this.streetRaceCheckpointIndex]?.x ?? null : this.taxiJobActive ? this.taxiJobTarget.x : this.courierJobActive ? this.courierJobTarget.x : this.missionStage === 'campaign_travel'
        ? (CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.spawn.x ?? null)
        : this.missionStage === 'campaign_checkpoint'
          ? (CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.route?.[this.campaignCheckpointIndex]?.x ?? null)
          : this.missionStage === 'campaign_recover' ? this.flashDrivePos.x : null,
      campaignTargetZ: this.streetRaceActive && this.streetRaceRoute ? this.streetRaceRoute.checkpoints[this.streetRaceCheckpointIndex]?.z ?? null : this.taxiJobActive ? this.taxiJobTarget.z : this.courierJobActive ? this.courierJobTarget.z : this.missionStage === 'campaign_travel'
        ? (CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.spawn.z ?? null)
        : this.missionStage === 'campaign_checkpoint'
          ? (CAMPAIGN_MISSIONS[this.campaignMissionIndex]?.route?.[this.campaignCheckpointIndex]?.z ?? null)
          : this.missionStage === 'campaign_recover' ? this.flashDrivePos.z : null,
      mapOpen: this.mapOpen,
      reclaimedTerritories: Array.from(this.reclaimedTerritories),
      territoryTotal: CAMPAIGN_TERRITORIES.length,
      blackoutActive: this.blackoutBlend > 0.35,
      weaponsDrawn: this.weaponsDrawn,
      storyPrompt: this.storyPrompt,
      storySkipVisible:
        this.missionStage === 'intro_hangout' ||
        this.missionStage === 'naa_dede_warning' ||
        this.missionStage === 'blackout_drop',
      driveNearby: this.driveNearby,
      bossName,
      bossHpRatio,
      dialogue: this.activeDialogue,
      weaponId: wpn.id,
      weaponName: wpn.name,
      weaponIndex: this.weaponIndex,
      isSprinting: this.isSprinting,
      isWalking: this.isWalking,
      isCrouching: this.isCrouching,
      isAiming: this.isAiming,
      isRolling: this.isRolling,
      isVaulting: this.isVaulting,
      cameraMode: this.cameraMode,
      ammo: this.weaponAmmo[this.weaponIndex],
      maxAmmo: wpn.magSize,
      reserveAmmo: this.weaponReserve[this.weaponIndex],
      weaponCategory: wpn.category,
      weaponSkillTier: getWeaponSkillTier(this.weaponSkillXp[this.weaponIndex] ?? 0),
      weaponSkillProgress: getWeaponSkillProgress(this.weaponSkillXp[this.weaponIndex] ?? 0),
      weaponWheelOpen: this.weaponWheelOpen,
      weaponSlotAmmo: [...this.weaponAmmo],
      weaponSlotReserve: [...this.weaponReserve],
      sniperScoped: this.sniperScoped,
      lockTargetScreen: (() => {
        if (!this.isAiming || this.sniperScoped || this.lockedEnemyId === null) return null;
        const target = this.enemies.find((e) => e.id === this.lockedEnemyId && e.alive);
        if (!target) return null;
        const tp = target.body.translation();
        const proj = new THREE.Vector3(tp.x, tp.y + 0.5, tp.z).project(this.camera);
        if (proj.z > 1) return null;
        return { x: (proj.x * 0.5 + 0.5) * 100, y: (-proj.y * 0.5 + 0.5) * 100 };
      })(),
      vehiclePoppedTires: vActive ? vActive.poppedTires : 0,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.min(1, this.reloadTimer / wpn.reloadTime) : 0,
      score: this.score,
      cash: this.cash,
      respect: this.respect,
      streetRank: getStreetRank(this.respect).name,
      rankProgress: getStreetRank(this.respect).progress,
      rankNextRespect: getStreetRank(this.respect).nextRespect,
      rankHealthBonus: getStreetRank(this.respect).healthBonus,
      bestScore: this.bestScore,
      wave: this.wave,
      enemiesAlive: alive,
      enemiesTotal: this.enemies.length,
      kills: this.kills,
      rollKills: this.rollKills,
      combo: this.combo,
      grounded: this.grounded,
      jumpsRemaining: this.jumpsRemaining,
      speed: this.actualSpeed,
      pointerLocked: this.pointerLocked,
      muted: this.audio.isMuted(),
      hitMarker: this.hitMarker,
      hitMarkerKill: this.hitMarkerKill,
      damageFlash: this.damageFlash,
      waveBanner: this.waveBanner,
      statusNote: this.statusNote,
      activeAnim: this.activeAnim,
      coyoteActive: !this.grounded && this.coyoteTimer > 0,
      bufferActive: this.jumpBufferTimer > 0,
      crosshairSpread: this.crosshairSpread,
      enemyIndicators: indicators,
      playerX: pPos.x,
      playerZ: pPos.z,
      playerYaw: vActive ? vActive.yaw : this.heroYaw,
      inVehicle: Boolean(vActive),
      vehicleName: vActive ? vActive.handling.name : null,
      vehicleKind: vActive ? vActive.kind : null,
      vehicleSpeedKmh: vActive ? Math.round(Math.hypot(vActive.vel.x, vActive.vel.z) * 3.6) : 0,
      vehicleHp: vActive ? Math.round(vActive.hp) : 0,
      vehicleMaxHp: vActive ? vActive.handling.maxHp : 0,
      vehicleNitro: vActive ? Math.round(vActive.nitro) : 0,
      vehicleAltitude: vActive ? Math.max(0, Math.round(vActive.pos.y)) : 0,
      vehicleGearDown: vActive ? vActive.gearDown : true,
      vehiclePrompt,
      radioStation: RADIO_STATIONS[this.radioIndex] ?? 'Radio Off',
      wantedLevel: this.wantedLevel,
      wantedCooling: this.wantedCooling,
      wantedLabel: this.wantedLevel > 0 ? (WANTED_TIERS[this.wantedLevel - 1]?.label ?? null) : null,
      npcTalkPrompt:
        !this.activeNpcTree && !vActive && this.nearestNpc && !this.storyPrompt && !this.driveNearby
          ? `[Tab] Talk to ${this.nearestNpc.name}`
          : null,
      safehousePrompt: !vActive ? this.getSafehousePrompt(pPos) : null,
      streetRacePrompt: (() => {
        if (this.streetRaceActive && this.streetRaceRoute) return `RACE · CHECKPOINT ${this.streetRaceCheckpointIndex + 1}/${this.streetRaceRoute.checkpoints.length} · [I] Cancel`;
        if (!vActive || !this.canUseStreetRaceVehicle(vActive.kind)) return null;
        const nearby = findNearbyStreetRace(vActive.pos,26);
        if (!nearby) return null;
        const best = this.streetRaceRecords[nearby.route.id];
        return `[I] Enter ${nearby.route.name} · GH₵${nearby.route.entryFee.toLocaleString()} entry · GH₵${nearby.route.reward.toLocaleString()} prize${best ? ' · BEST ' + formatStreetRaceTime(best) : ' · NO RECORD'}`;
      })(),
      territoryWarPrompt: (() => {
        if (this.territoryWarActive && this.territoryWarSite) {
          const minutes = Math.floor(this.territoryWarTimer / 60);
          const seconds = Math.floor(this.territoryWarTimer % 60).toString().padStart(2,'0');
          return `DISTRICT BATTLE · WAVE ${this.territoryWarWave}/2 · ${minutes}:${seconds} LEFT`;
        }
        if (vActive) return null;
        const nearby = findNearbyTerritoryWarSite({x:pPos.x,z:pPos.z},26);
        if (!nearby) return null;
        return this.reclaimedTerritories.has(nearby.territory)
          ? `${nearby.district} · CREW CONTROLLED`
          : `[K] Fight for ${nearby.district} · GH₵${nearby.reward.toLocaleString()} REWARD`;
      })(),
      garagePrompt: (() => {
        if (!vActive || !TUNABLE_VEHICLE_KINDS.includes(vActive.kind)) return null;
        const garage=findNearbyGarage(vActive.pos,24);
        if (!garage) return null;
        const level=this.garageTuning[vActive.kind]??0;
        const cost=getGarageUpgradeCost(level);
        if(cost!==null)return `[G] ${garage.name} · Tune ${vActive.handling.name} to Level ${level+1} · GH₵${cost.toLocaleString()}`;
        const repair=getGarageRepairCost(vActive.hp,vActive.handling.maxHp*getGarageTuningStats(level).armourMultiplier);
        return repair>0?`[G] Repair ${vActive.handling.name} · GH₵${repair.toLocaleString()}`:`${garage.name} · ${vActive.handling.name} MAX TUNED`;
      })(),
      propertyPrompt: (() => {
        if (vActive) return null;
        const nearby = findNearestBusiness({ x: pPos.x, z: pPos.z }, 12);
        if (!nearby) return null;
        const { business } = nearby;
        if (!this.ownedBusinesses.has(business.id)) {
          return `[P] Buy ${business.name} · GH₵${business.purchasePrice.toLocaleString()} · GH₵${business.dailyIncome.toLocaleString()} / day`;
        }
        const level = this.businessLevels.get(business.id) ?? 1;
        const income = Math.round(business.dailyIncome * (1 + (level - 1) * 0.5));
        const upgrade = getBusinessUpgradeCost(business, level);
        return upgrade === null
          ? `${business.name} · LEVEL ${level} · MAXED · GH₵${income.toLocaleString()} / day`
          : `[P] Upgrade ${business.name} · LEVEL ${level} · GH₵${upgrade.toLocaleString()} · GH₵${income.toLocaleString()} / day`;
      })(),
      ownedBusinessCount: this.ownedBusinesses.size,
      dailyBusinessIncome: getDailyBusinessIncome(this.ownedBusinesses, this.businessLevels),
      activeNpcDialogue:
        this.activeNpcTree && this.activeNpcReplyText
          ? {
              speaker: this.activeNpcTree.speaker,
              color: this.activeNpcTree.color,
              text: this.activeNpcReplyText,
              awaitingChoice: this.npcAwaitingChoice,
            }
          : null,
      timeOfDay: this.timeOfDay,
      clockTime: formatClockTime(this.clockHours),
      surfaceLabel: this.currentSurface.label,
      surfaceGrip: Math.round(this.currentSurface.grip * 100),
      fightingStyle: this.combat.style,
      fightingStyleName: FIGHTING_STYLES[this.combat.style].shortLabel,
      isBlocking: this.combat.isBlocking,
      isSwimming: this.combat.isSwimming,
      isDiving: this.combat.isDiving,
      oxygen: Math.round(this.combat.oxygen),
      activeMoveName: this.combat.activeMove ? this.combat.activeMove.name : null,
      districtName: this.accraCity ? this.accraCity.getDistrictName(pPos.x, pPos.z) : 'Makola Market',
      radarBlips,
      webglError: this.webglError,
      rapierReady: this.rapierReady,
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.saveCampaignProfile();
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.detachEvents();
    this.unsubGlb?.();
    this.glbRegistry?.dispose();
    this.exitPointerLockSafe();
    this.ragdolls?.clearAll();
    this.phase4Vfx?.dispose();
    if (this.scene) {
      // Remove transient meshes before releasing the shared resources they use.
      this.clearProjectiles();
      for (const particle of this.particles) {
        this.scene.remove(particle.mesh);
        const material = particle.mesh.material as THREE.Material;
        if (material.transparent) material.dispose();
      }
      this.particles = [];
      if (this.muzzleFlashMesh) {
        this.scene.remove(this.muzzleFlashMesh);
        this.muzzleFlashMesh.geometry.dispose();
        const material = this.muzzleFlashMesh.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
      if (this.muzzleLight) this.scene.remove(this.muzzleLight);
    }
    this.sharedTracerGeo?.dispose();
    this.sharedParticleGeo?.dispose();
    this.sharedDustGeo?.dispose();
    this.sharedProjGeo?.dispose();
    this.sharedProjMat?.dispose();
    for (const vehicle of this.vehicles) {
      this.scene.remove(vehicle.root);
      disposeVehicleMaterials(vehicle.root);
    }
    this.vehicles = [];
    // Cached GLB source roots own shared geometry/material/texture resources used
    // by cloned world objects. The renderer is shutting down, so release them now.
    this.worldAssets?.dispose();
    this.voiceBank.stop();
    this.audio.stopVoiceAudio();
    for (const material of this.sparkMaterials.values()) material.dispose();
    this.sparkMaterials.clear();
    this.textures?.dispose();
    this.world?.free();
    this.audio.dispose();
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebglContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onWebglContextRestored);
      this.renderer.dispose();
      const parent = this.renderer.domElement.parentElement;
      if (parent) parent.removeChild(this.renderer.domElement);
    }
    void ARENA_HALF_SIZE;
  }
}

function moveToward(cur: number, target: number, maxDelta: number): number {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * (1 - Math.exp(-lambda * dt));
}
