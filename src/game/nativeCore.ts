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
    returnType: 'number',
    argumentTypes: Array<'number'>,
    argumentsList: number[],
  ): number;
}

type EmscriptenFactory = () => Promise<EmscriptenModule>;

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

const reactionStates: PedestrianReactionState[] = [
  'fleePanic',
  'cower',
  'fightBack',
  'idleChat',
];

export function getPedestrianThreatResponse(
  role: PedestrianReactionRole,
  threat: PedestrianThreatKind,
  seed: number,
): PedestrianThreatResponse {
  if (!nativeModule) return getTypeScriptPedestrianThreatResponse(role, threat, seed);
  const args = [roleIds[role], threatIds[threat], seed];
  const state = nativeModule.ccall('bs_pedestrian_response_state', 'number',
    ['number', 'number', 'number'], args);
  const duration = nativeModule.ccall('bs_pedestrian_response_duration', 'number',
    ['number', 'number', 'number'], args);
  if (state < 0 || state >= reactionStates.length || !Number.isFinite(duration)) {
    return getTypeScriptPedestrianThreatResponse(role, threat, seed);
  }
  return { state: reactionStates[state], duration };
}

export function getAmbientTimeBand(clockHours: number): AmbientTimeBand {
  if (!nativeModule) return getTypeScriptAmbientTimeBand(clockHours);
  const band = nativeModule.ccall('bs_ambient_time_band', 'number', ['number'], [clockHours]);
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
    ['number', 'number', 'number', 'number', 'number'],
    [cruiseSpeed, gap, leaderSpeed, minimumGap, timeHeadway]);
}
