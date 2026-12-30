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
  // Invalid world/road data can enter from generated regional layouts. Keep
  // dispatch deterministic and finite rather than feeding NaNs into Rapier.
  const safePlayer = {
    x: Number.isFinite(player.x) ? player.x : 0,
    z: Number.isFinite(player.z) ? player.z : 0,
  };
  const safeWorldHalfExtent = Number.isFinite(worldHalfExtent) && worldHalfExtent > 0
    ? worldHalfExtent
    : 900;
  const candidates: Array<WorldPoint & { distance: number; score: number }> = [];
  for (const loop of roadLoops) {
    if (loop.length < 2) continue;
    for (let i = 0; i < loop.length; i += 1) {
      const from = loop[i];
      const to = loop[(i + 1) % loop.length];
      if (![from[0], from[1], to[0], to[1]].every(Number.isFinite)) continue;
      for (const fraction of [0.16, 0.38, 0.62, 0.84]) {
        const x = from[0] + (to[0] - from[0]) * fraction;
        const z = from[1] + (to[1] - from[1]) * fraction;
        const distance = Math.hypot(safePlayer.x - x, safePlayer.z - z);
        if (!Number.isFinite(distance) || distance < 30 || distance > 210) continue;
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
    x = safePlayer.x + Math.cos(angle) * radius;
    z = safePlayer.z + Math.sin(angle) * radius;
  }

  const limit = Math.max(32, safeWorldHalfExtent - 20);
  x = Math.max(-limit, Math.min(limit, x));
  z = Math.max(-limit, Math.min(limit, z));
  return {
    x,
    z,
    yaw: Math.atan2(safePlayer.x - x, safePlayer.z - z),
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


export interface PoliceFootPursuit {
  velocityX: number;
  velocityZ: number;
  speed: number;
  distance: number;
}

/** Returns a safe closing velocity for a nearby foot patrol, or null when it
 * should remain on its beat. The same calculation is shared by the live AI
 * and deterministic tests so wanted-level tuning cannot drift. */
export function getPoliceFootPursuit(
  officer: WorldPoint,
  target: WorldPoint,
  wantedLevel: number,
  maxDistance = 105,
  stopDistance = 2.8,
): PoliceFootPursuit | null {
  if (
    !Number.isFinite(officer.x) || !Number.isFinite(officer.z) ||
    !Number.isFinite(target.x) || !Number.isFinite(target.z) ||
    !Number.isFinite(wantedLevel) || wantedLevel <= 0 ||
    !Number.isFinite(maxDistance) || maxDistance <= 0 ||
    !Number.isFinite(stopDistance) || stopDistance < 0
  ) return null;
  const dx = target.x - officer.x;
  const dz = target.z - officer.z;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance <= stopDistance || distance >= maxDistance) return null;
  const level = Math.max(1, Math.min(6, Math.floor(wantedLevel)));
  const speed = Math.min(8, 5.8 + level * 0.38);
  return {
    velocityX: (dx / distance) * speed,
    velocityZ: (dz / distance) * speed,
    speed,
    distance,
  };
}


/**
 * Safe same-lane following speed for ambient traffic. The leader may be another
 * moving vehicle or a stationary obstruction. A time-headway rule lets traffic
 * ease down instead of repeatedly accelerating into the back of a stopped car.
 */
export function getTrafficFollowingSpeed(
  cruiseSpeed: number,
  gap: number,
  leaderSpeed = 0,
  minimumGap = 3.8,
  timeHeadway = 1.15,
): number {
  if (
    !Number.isFinite(cruiseSpeed) || cruiseSpeed <= 0 ||
    Number.isNaN(gap) || gap === -Infinity || !Number.isFinite(leaderSpeed) ||
    !Number.isFinite(minimumGap) || minimumGap < 0 ||
    !Number.isFinite(timeHeadway) || timeHeadway <= 0
  ) return 0;
  const safeLeaderSpeed = Math.max(0, leaderSpeed);
  const availableGap = Math.max(0, gap - minimumGap);
  return Math.max(0, Math.min(cruiseSpeed, safeLeaderSpeed + availableGap / timeHeadway));
}


export interface WorldObstacleFootprint extends WorldPoint {
  /** Half-width and half-depth of an axis-aligned building footprint. */
  hw: number;
  hd: number;
}

function segmentAabbEntryFraction(
  from: WorldPoint,
  to: WorldPoint,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  let entry = 0;
  let exit = 1;

  const clipAxis = (origin: number, delta: number, min: number, max: number): boolean => {
    // A path that only touches an obstacle boundary is safe; this matters when
    // an officer is already travelling along a corner waypoint.
    if (Math.abs(delta) < 1e-8) return origin > min + 1e-7 && origin < max - 1e-7;
    const first = (min - origin) / delta;
    const second = (max - origin) / delta;
    entry = Math.max(entry, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
    return entry <= exit;
  };

  if (!clipAxis(from.x, dx, minX, maxX) || !clipAxis(from.z, dz, minZ, maxZ)) return null;
  if (exit < 0 || entry > 1) return null;
  const clippedEntry = Math.max(0, entry);
  // Ignore a single-point corner touch rather than treating it as a blocked road.
  return exit - clippedEntry <= 1e-8 ? null : clippedEntry;
}

/** Returns whether a direct pursuit segment intersects a valid building footprint. */
export function isPursuitPathBlocked(
  from: WorldPoint,
  target: WorldPoint,
  obstacles: readonly WorldObstacleFootprint[],
  clearance = 1.2,
): boolean {
  if (
    !Number.isFinite(from.x) || !Number.isFinite(from.z) ||
    !Number.isFinite(target.x) || !Number.isFinite(target.z) ||
    !Number.isFinite(clearance) || clearance < 0
  ) return false;

  const margin = clearance + 0.35;
  return obstacles.some((obstacle) =>
    Number.isFinite(obstacle.x) && Number.isFinite(obstacle.z) &&
    Number.isFinite(obstacle.hw) && Number.isFinite(obstacle.hd) &&
    obstacle.hw > 0 && obstacle.hd > 0 &&
    segmentAabbEntryFraction(
      from,
      target,
      obstacle.x - obstacle.hw - margin,
      obstacle.x + obstacle.hw + margin,
      obstacle.z - obstacle.hd - margin,
      obstacle.z + obstacle.hd + margin,
    ) !== null
  );
}

/**
 * Returns the nearest safe corner waypoint when a direct pursuit line crosses
 * a building. Re-evaluating each physics step naturally advances the officer
 * around successive corners without maintaining a fragile path queue.
 */
export function getPursuitAvoidanceWaypoint(
  from: WorldPoint,
  target: WorldPoint,
  obstacles: readonly WorldObstacleFootprint[],
  clearance = 1.2,
): WorldPoint | null {
  if (
    !Number.isFinite(from.x) || !Number.isFinite(from.z) ||
    !Number.isFinite(target.x) || !Number.isFinite(target.z) ||
    !Number.isFinite(clearance) || clearance < 0
  ) return null;

  let blockingIndex = -1;
  let firstEntry = Infinity;
  for (let index = 0; index < obstacles.length; index += 1) {
    const obstacle = obstacles[index];
    if (
      !Number.isFinite(obstacle.x) || !Number.isFinite(obstacle.z) ||
      !Number.isFinite(obstacle.hw) || !Number.isFinite(obstacle.hd) ||
      obstacle.hw <= 0 || obstacle.hd <= 0
    ) continue;
    const margin = clearance + 0.35;
    const entry = segmentAabbEntryFraction(
      from,
      target,
      obstacle.x - obstacle.hw - margin,
      obstacle.x + obstacle.hw + margin,
      obstacle.z - obstacle.hd - margin,
      obstacle.z + obstacle.hd + margin,
    );
    if (entry !== null && entry < firstEntry) {
      firstEntry = entry;
      blockingIndex = index;
    }
  }
  if (blockingIndex < 0) return null;

  const obstacle = obstacles[blockingIndex];
  const margin = clearance + 0.35;
  const halfX = obstacle.hw + margin;
  const halfZ = obstacle.hd + margin;
  const candidates: WorldPoint[] = [
    { x: obstacle.x - halfX, z: obstacle.z - halfZ },
    { x: obstacle.x + halfX, z: obstacle.z - halfZ },
    { x: obstacle.x + halfX, z: obstacle.z + halfZ },
    { x: obstacle.x - halfX, z: obstacle.z + halfZ },
  ];
  const startInside =
    Math.abs(from.x - obstacle.x) <= halfX + 1e-6 &&
    Math.abs(from.z - obstacle.z) <= halfZ + 1e-6;
  let best: WorldPoint | null = null;
  let bestCost = Infinity;

  for (const candidate of candidates) {
    // Do not ask a vehicle already at one corner to steer back to that same
    // point; the next corner becomes the next waypoint in the turn.
    if (Math.hypot(candidate.x - from.x, candidate.z - from.z) < 1.25) continue;
    let blockedByOther = false;
    for (let index = 0; index < obstacles.length; index += 1) {
      if (index === blockingIndex) continue;
      const other = obstacles[index];
      if (
        !Number.isFinite(other.x) || !Number.isFinite(other.z) ||
        !Number.isFinite(other.hw) || !Number.isFinite(other.hd) ||
        other.hw <= 0 || other.hd <= 0
      ) continue;
      // Use the same safety margin as direct-path blockage checks so a
      // waypoint cannot be accepted through the buffer zone of a nearby building.
      const otherHalfX = other.hw + margin;
      const otherHalfZ = other.hd + margin;
      if (
        Math.abs(candidate.x - other.x) < otherHalfX &&
        Math.abs(candidate.z - other.z) < otherHalfZ
      ) {
        blockedByOther = true;
        break;
      }
      if (segmentAabbEntryFraction(
        from,
        candidate,
        other.x - otherHalfX,
        other.x + otherHalfX,
        other.z - otherHalfZ,
        other.z + otherHalfZ,
      ) !== null) {
        blockedByOther = true;
        break;
      }
    }
    if (blockedByOther) continue;

    if (!startInside && segmentAabbEntryFraction(
      from,
      candidate,
      obstacle.x - halfX,
      obstacle.x + halfX,
      obstacle.z - halfZ,
      obstacle.z + halfZ,
    ) !== null) continue;

    const cost = Math.hypot(candidate.x - from.x, candidate.z - from.z) +
      Math.hypot(target.x - candidate.x, target.z - candidate.z);
    if (cost < bestCost) {
      best = candidate;
      bestCost = cost;
    }
  }

  if (best) return best;
  // If every corner is blocked by another footprint, do not return an
  // unchecked waypoint that sends the pursuer through a second building.
  return null;
}


/** Player-driven contacts are checked against every other vehicle; ambient pairs are checked once. */
export function shouldResolveVehicleCollisionPair(
  vehicleId: number,
  otherVehicleId: number,
  isPlayerVehicle: boolean,
  otherIsPlayerVehicle = false,
  otherIsStationary = false,
): boolean {
  if (!Number.isFinite(vehicleId) || !Number.isFinite(otherVehicleId) || vehicleId === otherVehicleId) return false;
  // The player vehicle owns its contact pass. Prevent an ambient vehicle with
  // a lower ID from resolving the same pair again later in the frame.
  if (otherIsPlayerVehicle) return false;
  // A stationary lower-ID vehicle does not run its own collision pass. Let the
  // moving vehicle resolve that pair instead of passing through parked traffic.
  return isPlayerVehicle || otherIsStationary || otherVehicleId > vehicleId;
}


/** Resolve the actual incident position used by police dispatch and wanted cooling.
 * The on-foot capsule is intentionally left behind while driving, so vehicle
 * coordinates must take precedence whenever they are finite. */
export function getPoliceIncidentPosition(
  onFootPosition: WorldPoint,
  vehiclePosition?: WorldPoint | null,
): WorldPoint {
  if (
    vehiclePosition &&
    Number.isFinite(vehiclePosition.x) &&
    Number.isFinite(vehiclePosition.z)
  ) return { x: vehiclePosition.x, z: vehiclePosition.z };
  return {
    x: Number.isFinite(onFootPosition.x) ? onFootPosition.x : 0,
    z: Number.isFinite(onFootPosition.z) ? onFootPosition.z : 0,
  };
}
