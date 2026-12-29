export interface WorldPoint {
  x: number;
  z: number;
}

export interface RegionalHubPoint extends WorldPoint {
  name?: string;
}

export type WorldRoadLoop = ReadonlyArray<readonly [number, number]>;

export interface PursuitSpawnPoint extends WorldPoint {
  yaw: number;
  usedRoadNetwork: boolean;
}

/**
 * Regional hubs have a cross-road and a four-sided perimeter road. These
 * loops are shared by civilian traffic and police dispatch so both systems
 * use the actual regional road network instead of silently reusing Accra's.
 */
export function buildRegionalRoadLoops(
  hubs: readonly RegionalHubPoint[],
  halfExtent = 130,
): Array<Array<[number, number]>> {
  return hubs.map(({ x, z }) => [
    [x - halfExtent, z - halfExtent],
    [x + halfExtent, z - halfExtent],
    [x + halfExtent, z + halfExtent],
    [x - halfExtent, z + halfExtent],
  ]);
}

function clampRoll(random: () => number): number {
  const value = random();
  return Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0;
}

/**
 * Choose a police arrival point on a nearby road segment. Sampling along
 * segments (rather than only corners) keeps arrivals close to the player in
 * Accra and the regional towns. Remote highway incidents use a safe radial
 * fallback inside the playable world bounds.
 */
export function choosePoliceSpawnPosition(
  player: WorldPoint,
  roadLoops: readonly WorldRoadLoop[],
  random: () => number = Math.random,
  worldHalfExtent = 900,
): PursuitSpawnPoint {
  const candidates: Array<WorldPoint & { distance: number; score: number }> = [];
  for (const loop of roadLoops) {
    if (loop.length < 2) continue;
    for (let i = 0; i < loop.length; i += 1) {
      const from = loop[i];
      const to = loop[(i + 1) % loop.length];
      for (const fraction of [0.16, 0.38, 0.62, 0.84]) {
        const x = from[0] + (to[0] - from[0]) * fraction;
        const z = from[1] + (to[1] - from[1]) * fraction;
        const distance = Math.hypot(player.x - x, player.z - z);
        if (distance < 30 || distance > 210) continue;
        candidates.push({ x, z, distance, score: Math.abs(distance - 76) });
      }
    }
  }

  let x: number;
  let z: number;
  let usedRoadNetwork = false;
  if (candidates.length > 0) {
    candidates.sort((a, b) => a.score - b.score);
    const pool = candidates.slice(0, Math.min(5, candidates.length));
    const selected = pool[Math.floor(clampRoll(random) * pool.length)];
    x = selected.x;
    z = selected.z;
    usedRoadNetwork = true;
  } else {
    const angle = clampRoll(random) * Math.PI * 2;
    const radius = 54 + clampRoll(random) * 24;
    x = player.x + Math.cos(angle) * radius;
    z = player.z + Math.sin(angle) * radius;
  }

  const limit = Math.max(32, worldHalfExtent - 20);
  x = Math.max(-limit, Math.min(limit, x));
  z = Math.max(-limit, Math.min(limit, z));
  return {
    x,
    z,
    yaw: Math.atan2(player.x - x, player.z - z),
    usedRoadNetwork,
  };
}

/**
 * Natural Ghana clock lighting bands. Dumsor remains a separate story/event
 * override; normal play follows the advancing 24-hour clock automatically.
 */
export type AmbientTimeBand = 'afternoon' | 'sunset' | 'night';

export function getAmbientTimeBand(clockHours: number): AmbientTimeBand {
  const hour = Number.isFinite(clockHours) ? ((clockHours % 24) + 24) % 24 : 17.5;
  if (hour >= 20 || hour < 6) return 'night';
  if (hour >= 16) return 'sunset';
  return 'afternoon';
}
