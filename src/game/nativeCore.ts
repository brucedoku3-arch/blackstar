import {
  getPedestrianThreatResponse as getTypeScriptPedestrianThreatResponse,
  type PedestrianReactionRole,
  type PedestrianReactionState,
  type PedestrianThreatKind,
  type PedestrianThreatResponse,
} from './pedestrianBehavior';
import {
  getAmbientTimeBand as getTypeScriptAmbientTimeBand,
  getTrafficFollowingSpeed as getTypeScriptTrafficFollowingSpeed,
  type AmbientTimeBand,
} from './worldSimulation';

interface EmscriptenModule {
  ccall(
    name: string,
    returnType: 'number' | null,
    argumentTypes: Array<'number'>,
    argumentsList: number[],
  ): number;
  stackAlloc(size: number): number;
  stackRestore(pointer: number): void;
  getValue(pointer: number, type: 'double'): number;
  setValue(pointer: number, value: number, type: 'double'): void;
}

type EmscriptenFactory = () => Promise<EmscriptenModule>;

const NUMBER_ARGS_1: Array<'number'> = ['number'];
const NUMBER_ARGS_3: Array<'number'> = ['number', 'number', 'number'];
const NUMBER_ARGS_5: Array<'number'> = ['number', 'number', 'number', 'number', 'number'];
const NUMBER_ARGS_6: Array<'number'> = ['number', 'number', 'number', 'number', 'number', 'number'];
const NUMBER_ARGS_14: Array<'number'> = Array(14).fill('number') as Array<'number'>;
const NUMBER_ARGS_15: Array<'number'> = Array(15).fill('number') as Array<'number'>;
const NUMBER_ARGS_27: Array<'number'> = Array(27).fill('number') as Array<'number'>;

const REACTION_STATES: PedestrianReactionState[] = ['fleePanic', 'cower', 'fightBack', 'idleChat'];
const TRAFFIC_STATES = ['cruise', 'follow', 'brake', 'stopped'] as const;
const SIMULATION_TIERS = ['full', 'reduced', 'dormant'] as const;
const NAVIGATION_MODES = { hold: 0, seek: 1, flee: 2, returnToRoute: 3 } as const;

let nativeModule: EmscriptenModule | null = null;
let initialization: Promise<boolean> | null = null;

/**
 * Loads the generated C++ WebAssembly module once. The browser game remains
 * playable when the optional artifact has not been built or WebAssembly fails
 * to initialize; in that case the equivalent TypeScript implementations stay
 * active.
 */
export function initializeNativeCore(): Promise<boolean> {
  if (nativeModule) return Promise.resolve(true);
  if (initialization) return initialization;

  initialization = (async () => {
    try {
      const moduleUrl = '/native/blackstar.js';
      const generated = await import(/* @vite-ignore */ moduleUrl) as {
        default?: EmscriptenFactory;
      };
      if (typeof generated.default !== 'function') return false;
      const module = await generated.default();
      const version = module.ccall('bs_native_api_version', 'number', [], []);
      if (version !== 1) {
        console.warn('BLACKSTAR native core API version mismatch:', version);
        return false;
      }
      nativeModule = module;
      console.info('BLACKSTAR native C++ gameplay core initialized (WebAssembly).');
      return true;
    } catch (error) {
      console.info('BLACKSTAR native WebAssembly is not available; using the TypeScript gameplay fallback.', error);
      return false;
    }
  })();

  return initialization;
}

const roleIds: Record<PedestrianReactionRole, number> = {
  civilian: 0,
  vendor: 1,
  gang: 2,
  cop: 3,
};

const threatIds: Record<PedestrianThreatKind, number> = {
  gunshot: 0,
  assault: 1,
  carjack: 2,
  aimedAt: 3,
};

const reactionStates = REACTION_STATES;

export function getPedestrianThreatResponse(
  role: PedestrianReactionRole,
  threat: PedestrianThreatKind,
  seed: number,
): PedestrianThreatResponse {
  if (!nativeModule) return getTypeScriptPedestrianThreatResponse(role, threat, seed);
  const args = [roleIds[role], threatIds[threat], seed];
  const state = nativeModule.ccall('bs_pedestrian_response_state', 'number',
    NUMBER_ARGS_3, args);
  const duration = nativeModule.ccall('bs_pedestrian_response_duration', 'number',
    ['number', 'number', 'number'], args);
  if (state < 0 || state >= reactionStates.length || !Number.isFinite(duration)) {
    return getTypeScriptPedestrianThreatResponse(role, threat, seed);
  }
  return { state: reactionStates[state], duration };
}

export function getAmbientTimeBand(clockHours: number): AmbientTimeBand {
  if (!nativeModule) return getTypeScriptAmbientTimeBand(clockHours);
  const band = nativeModule.ccall('bs_ambient_time_band', 'number', NUMBER_ARGS_1, [clockHours]);
  return band === 0 ? 'afternoon' : band === 1 ? 'sunset' : band === 2 ? 'night'
    : getTypeScriptAmbientTimeBand(clockHours);
}

export function getTrafficFollowingSpeed(
  cruiseSpeed: number,
  gap: number,
  leaderSpeed = 0,
  minimumGap = 3.8,
  timeHeadway = 1.15,
): number {
  if (!nativeModule) {
    return getTypeScriptTrafficFollowingSpeed(cruiseSpeed, gap, leaderSpeed, minimumGap, timeHeadway);
  }
  return nativeModule.ccall('bs_traffic_following_speed', 'number',
    NUMBER_ARGS_5,
    [cruiseSpeed, gap, leaderSpeed, minimumGap, timeHeadway]);
}


export interface NativePlayerMotionInput {
  velocityX: number;
  velocityZ: number;
  stamina: number;
  forward: number;
  strafe: number;
  moveSpeed: number;
  sprintMultiplier: number;
  acceleration: number;
  groundFriction: number;
  airControl: number;
  deltaSeconds: number;
  grounded: boolean;
  sprinting: boolean;
}

export function stepNativePlayerMotion(input: NativePlayerMotionInput): {
  velocityX: number;
  velocityZ: number;
  stamina: number;
} | null {
  if (!nativeModule) return null;
  const base = nativeModule.stackAlloc(16);
  try {
    const velocityX = base;
    const velocityZ = base + 8;
    const stamina = nativeModule.ccall('bs_player_motion_step', 'number',
      NUMBER_ARGS_15,
      [input.velocityX, input.velocityZ, input.stamina, input.forward, input.strafe,
        input.moveSpeed, input.sprintMultiplier, input.acceleration, input.groundFriction,
        input.airControl, input.deltaSeconds, input.grounded ? 1 : 0, input.sprinting ? 1 : 0,
        velocityX, velocityZ]);
    return {
      velocityX: nativeModule.getValue(velocityX, 'double'),
      velocityZ: nativeModule.getValue(velocityZ, 'double'),
      stamina,
    };
  } finally {
    nativeModule.stackRestore(base);
  }
}

export interface NativeVehicleMotionInput {
  x: number; z: number; velocityX: number; velocityZ: number; yaw: number; nitro: number;
  maxSpeed: number; reverseSpeed: number; acceleration: number; brakeForce: number;
  steerRate: number; lateralGrip: number; handbrakeGrip: number;
  throttle: number; steering: number; braking: boolean; handbrake: boolean;
  nitroActive: boolean; deltaSeconds: number; surfaceGrip: number; rollingResistance: number;
}

export function stepNativeVehicleMotion(input: NativeVehicleMotionInput): {
  x: number; z: number; velocityX: number; velocityZ: number; yaw: number; nitro: number;
} | null {
  if (!nativeModule) return null;
  const base = nativeModule.stackAlloc(48);
  try {
    const out0 = base;
    const out1 = base + 8;
    const out2 = base + 16;
    const out3 = base + 24;
    const out4 = base + 32;
    const out5 = base + 40;
    nativeModule.ccall('bs_vehicle_motion_step', null, NUMBER_ARGS_27, [
      input.x, input.z, input.velocityX, input.velocityZ, input.yaw, input.nitro,
      input.maxSpeed, input.reverseSpeed, input.acceleration, input.brakeForce,
      input.steerRate, input.lateralGrip, input.handbrakeGrip, input.throttle, input.steering,
      input.braking ? 1 : 0, input.handbrake ? 1 : 0, input.nitroActive ? 1 : 0,
      input.deltaSeconds, input.surfaceGrip, input.rollingResistance, out0, out1, out2, out3, out4, out5,
    ]);
    return {
      x: nativeModule.getValue(out0, 'double'),
      z: nativeModule.getValue(out1, 'double'),
      velocityX: nativeModule.getValue(out2, 'double'),
      velocityZ: nativeModule.getValue(out3, 'double'),
      yaw: nativeModule.getValue(out4, 'double'),
      nitro: nativeModule.getValue(out5, 'double'),
    };
  } finally {
    nativeModule.stackRestore(base);
  }
}


export interface NativeTrafficAgentInput {
  speed: number; cruiseSpeed: number; laneCenterOffset: number; leaderGap: number; leaderSpeed: number;
  minimumGap: number; timeHeadway: number; accelerationLimit: number; brakingLimit: number;
  speedResponse: number; laneResponse: number; hasLeader: boolean;
}

export function stepNativeTrafficAgent(input: NativeTrafficAgentInput): {
  targetSpeed: number; acceleration: number; steering: number; state: 'cruise' | 'follow' | 'brake' | 'stopped';
} | null {
  if (!nativeModule) return null;
  const base = nativeModule.stackAlloc(24);
  try {
    const target = base;
    const acceleration = base + 8;
    const steering = base + 16;
    const state = nativeModule.ccall('bs_traffic_agent_step', 'number',
      NUMBER_ARGS_15, [
        input.speed, input.cruiseSpeed, input.laneCenterOffset, input.leaderGap, input.leaderSpeed,
        input.minimumGap, input.timeHeadway, input.accelerationLimit, input.brakingLimit,
        input.speedResponse, input.laneResponse, input.hasLeader ? 1 : 0, target, acceleration, steering,
      ]);
    const states = TRAFFIC_STATES;
    if (state < 0 || state >= states.length) return null;
    return {
      targetSpeed: nativeModule.getValue(target, 'double'),
      acceleration: nativeModule.getValue(acceleration, 'double'),
      steering: nativeModule.getValue(steering, 'double'),
      state: states[state],
    };
  } finally {
    nativeModule.stackRestore(base);
  }
}

export interface NativeSimulationLodInput {
  distanceToPlayer: number; previousTier: number; playerFocused: boolean; missionRelevant: boolean;
}

export function stepNativeSimulationLod(input: NativeSimulationLodInput): {
  tier: 'full' | 'reduced' | 'dormant'; tierId: number; tickIntervalSeconds: number;
  updateAi: boolean; updatePhysics: boolean; updateAnimation: boolean; updateAudio: boolean;
} | null {
  if (!nativeModule) {
    const distance = input.distanceToPlayer;
    let tierId: number;
    if (input.playerFocused || input.missionRelevant) tierId = 0;
    else if (!Number.isFinite(distance) || distance < 0) tierId = 2;
    else if (input.previousTier === 0) tierId = distance <= 95 ? 0 : distance <= 240 ? 1 : 2;
    else if (input.previousTier === 1) tierId = distance < 70 ? 0 : distance <= 240 ? 1 : 2;
    else tierId = distance < 70 ? 0 : distance < 200 ? 1 : 2;
    const tiers = SIMULATION_TIERS;
    return {
      tier: tiers[tierId], tierId,
      tickIntervalSeconds: tierId === 0 ? (input.playerFocused || input.missionRelevant ? 1 / 60 : 1 / 30) : tierId === 1 ? 0.20 : 1.0,
      updateAi: tierId !== 2, updatePhysics: tierId === 0,
      updateAnimation: tierId === 0, updateAudio: tierId === 0,
    };
  }
  const base = nativeModule.stackAlloc(16);
  try {
    const interval = base;
    const flags = base + 8;
    const tier = nativeModule.ccall('bs_simulation_lod_step', 'number',
      NUMBER_ARGS_6, [
        input.distanceToPlayer, input.previousTier, input.playerFocused ? 1 : 0,
        input.missionRelevant ? 1 : 0, interval, flags,
      ]);
    const tiers = ['full', 'reduced', 'dormant'] as const;
    if (tier < 0 || tier >= tiers.length) return null;
    const bits = nativeModule.getValue(flags, 'double');
    return {
      tier: tiers[tier], tierId: tier, tickIntervalSeconds: nativeModule.getValue(interval, 'double'),
      updateAi: (bits & 1) !== 0, updatePhysics: (bits & 2) !== 0,
      updateAnimation: (bits & 4) !== 0, updateAudio: (bits & 8) !== 0,
    };
  } finally {
    nativeModule.stackRestore(base);
  }
}


export interface NativePedestrianObstacle {
  centerX: number; centerZ: number; halfWidth: number; halfDepth: number;
}

export interface NativePedestrianNavigationInput {
  mode: 'hold' | 'seek' | 'flee' | 'returnToRoute';
  positionX: number; positionZ: number; velocityX: number; velocityZ: number;
  targetX: number; targetZ: number; maxSpeed: number; maxAcceleration: number;
  arrivalRadius: number; deltaSeconds: number;
}

export function stepNativePedestrianNavigation(
  input: NativePedestrianNavigationInput,
  obstacles: NativePedestrianObstacle[] = [],
): {
  desiredVelocityX: number; desiredVelocityZ: number; accelerationX: number; accelerationZ: number;
  headingRadians: number; arrived: boolean; obstacleAvoided: boolean;
} | null {
  if (!nativeModule) return null;
  const selected = obstacles.length > 128 ? obstacles.slice(0, 128) : obstacles;
  const obstacleBase = nativeModule.stackAlloc(Math.max(1, selected.length * 32));
  const outputBase = nativeModule.stackAlloc(56);
  try {
    for (let index = 0; index < selected.length; index += 1) {
      const obstacle = selected[index];
      const pointer = obstacleBase + index * 32;
      nativeModule.setValue(pointer, obstacle.centerX, 'double');
      nativeModule.setValue(pointer + 8, obstacle.centerZ, 'double');
      nativeModule.setValue(pointer + 16, obstacle.halfWidth, 'double');
      nativeModule.setValue(pointer + 24, obstacle.halfDepth, 'double');
    }
    const ok = nativeModule.ccall('bs_pedestrian_navigation_step', 'number',
      NUMBER_ARGS_14, [
        NAVIGATION_MODES[input.mode], input.positionX, input.positionZ, input.velocityX, input.velocityZ,
        input.targetX, input.targetZ, input.maxSpeed, input.maxAcceleration, input.arrivalRadius,
        input.deltaSeconds, selected.length, obstacleBase, outputBase,
      ]);
    if (ok !== 1) return null;
    return {
      desiredVelocityX: nativeModule.getValue(outputBase, 'double'),
      desiredVelocityZ: nativeModule.getValue(outputBase + 8, 'double'),
      accelerationX: nativeModule.getValue(outputBase + 16, 'double'),
      accelerationZ: nativeModule.getValue(outputBase + 24, 'double'),
      headingRadians: nativeModule.getValue(outputBase + 32, 'double'),
      arrived: nativeModule.getValue(outputBase + 40, 'double') !== 0,
      obstacleAvoided: nativeModule.getValue(outputBase + 48, 'double') !== 0,
    };
  } finally {
    // Restore once to the mark before both allocations; this releases the
    // output block and the packed obstacle buffer together.
    nativeModule.stackRestore(obstacleBase);
  }
}
