import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegionalRoadLoops, choosePoliceSpawnPosition, getPoliceFootPursuit } from './worldSimulation';

test('regional road loops follow each hub perimeter in stable hub order', () => {
  const loops = buildRegionalRoadLoops([
    { name: 'Kumasi', x: -520, z: -250 },
    { name: 'Tema', x: 255, z: 76 },
  ]);
  assert.equal(loops.length, 2);
  assert.deepEqual(loops[0], [
    [-650, -380],
    [-390, -380],
    [-390, -120],
    [-650, -120],
  ]);
  assert.deepEqual(loops[1][0], [125, -54]);
});

test('police dispatch selects a nearby road point and faces the incident', () => {
  const loops = buildRegionalRoadLoops([{ x: 0, z: 0 }], 60);
  const spawn = choosePoliceSpawnPosition({ x: 0, z: 0 }, loops, () => 0);
  assert.equal(spawn.usedRoadNetwork, true);
  assert.ok(Math.hypot(spawn.x, spawn.z) >= 30);
  assert.ok(Math.hypot(spawn.x, spawn.z) <= 210);
  const facingX = Math.sin(spawn.yaw);
  const facingZ = Math.cos(spawn.yaw);
  const toPlayerX = -spawn.x;
  const toPlayerZ = -spawn.z;
  assert.ok(facingX * toPlayerX + facingZ * toPlayerZ > 0);
});

test('remote highway pursuits use a bounded radial fallback', () => {
  const spawn = choosePoliceSpawnPosition({ x: 410, z: 380 }, [], () => 0.25);
  assert.equal(spawn.usedRoadNetwork, false);
  assert.ok(Math.hypot(spawn.x - 410, spawn.z - 380) >= 54);
  assert.ok(spawn.x >= -880 && spawn.x <= 880);
  assert.ok(spawn.z >= -880 && spawn.z <= 880);
});

test('invalid random values cannot produce non-finite pursuit positions', () => {
  const spawn = choosePoliceSpawnPosition({ x: 0, z: 0 }, [], () => Number.NaN);
  assert.ok(Number.isFinite(spawn.x));
  assert.ok(Number.isFinite(spawn.z));
  assert.ok(Number.isFinite(spawn.yaw));
});

import { getAmbientTimeBand } from './worldSimulation';

test('Ghana ambient time bands follow the full 24-hour game clock', () => {
  assert.equal(getAmbientTimeBand(0), 'night');
  assert.equal(getAmbientTimeBand(5.99), 'night');
  assert.equal(getAmbientTimeBand(6), 'afternoon');
  assert.equal(getAmbientTimeBand(15.99), 'afternoon');
  assert.equal(getAmbientTimeBand(16), 'sunset');
  assert.equal(getAmbientTimeBand(19.99), 'sunset');
  assert.equal(getAmbientTimeBand(20), 'night');
  assert.equal(getAmbientTimeBand(24), 'night');
  assert.equal(getAmbientTimeBand(30), 'afternoon');
  assert.equal(getAmbientTimeBand(Number.NaN), 'sunset');
});


test('foot patrol pursuit closes toward the live target and scales with wanted level', () => {
  const low = getPoliceFootPursuit({ x: 0, z: 0 }, { x: 30, z: 40 }, 1);
  const high = getPoliceFootPursuit({ x: 0, z: 0 }, { x: 30, z: 40 }, 6);
  assert.ok(low);
  assert.ok(high);
  assert.equal(low.distance, 50);
  assert.equal(low.speed, 5.8 + 0.38);
  assert.equal(high.speed, 8);
  assert.ok(low.velocityX > 0 && low.velocityZ > 0);
  assert.ok(Math.abs(Math.hypot(low.velocityX, low.velocityZ) - low.speed) < 1e-9);
});

test('foot patrols do not pursue without wanted heat or outside their response radius', () => {
  assert.equal(getPoliceFootPursuit({ x: 0, z: 0 }, { x: 10, z: 0 }, 0), null);
  assert.equal(getPoliceFootPursuit({ x: 0, z: 0 }, { x: 105, z: 0 }, 2), null);
  assert.equal(getPoliceFootPursuit({ x: 0, z: 0 }, { x: 2, z: 0 }, 2), null);
});

test('invalid pursuit coordinates and wanted levels cannot create NaN movement', () => {
  assert.equal(getPoliceFootPursuit({ x: Number.NaN, z: 0 }, { x: 5, z: 5 }, 2), null);
  assert.equal(getPoliceFootPursuit({ x: 0, z: 0 }, { x: 5, z: 5 }, Number.NaN), null);
});


import { getTrafficFollowingSpeed } from './worldSimulation';

test('traffic maintains a safe headway behind moving and stopped vehicles', () => {
  assert.equal(getTrafficFollowingSpeed(10, Number.POSITIVE_INFINITY, 0), 10);
  assert.equal(getTrafficFollowingSpeed(10, 30, 6), 10);
  assert.ok(Math.abs(getTrafficFollowingSpeed(10, 8, 4) - 7.652173913043478) < 1e-9);
  assert.equal(getTrafficFollowingSpeed(10, 3, 0), 0);
  assert.ok(Math.abs(getTrafficFollowingSpeed(10, 8, 0) - 3.652173913043478) < 1e-9);
});

test('traffic following rejects invalid inputs and never exceeds cruise speed', () => {
  assert.equal(getTrafficFollowingSpeed(Number.NaN, 12, 2), 0);
  assert.equal(getTrafficFollowingSpeed(10, Number.NaN, 2), 0);
  assert.equal(getTrafficFollowingSpeed(10, 12, Number.NaN), 0);
  assert.equal(getTrafficFollowingSpeed(7, 100, 40), 7);
  assert.equal(getTrafficFollowingSpeed(7, 0, -5), 0);
});


import { getPursuitAvoidanceWaypoint } from './worldSimulation';

test('police pursuit steers around blocking building footprints instead of driving through them', () => {
  const building = { x: 0, z: 0, hw: 2, hd: 4 };
  const waypoint = getPursuitAvoidanceWaypoint(
    { x: -10, z: 0 },
    { x: 10, z: 0 },
    [building],
    1.2,
  );
  assert.ok(waypoint);
  assert.ok(Math.abs(waypoint.x) > building.hw + 1.2);
  assert.ok(Math.abs(waypoint.z) > building.hd + 1.2);
});

test('pursuit keeps a direct line when no building blocks the target', () => {
  assert.equal(
    getPursuitAvoidanceWaypoint({ x: -10, z: 0 }, { x: 10, z: 0 }, []),
    null,
  );
  assert.equal(
    getPursuitAvoidanceWaypoint(
      { x: -10, z: 10 },
      { x: 10, z: 10 },
      [{ x: 0, z: 0, hw: 2, hd: 4 }],
    ),
    null,
  );
});

test('invalid pursuit geometry never creates a non-finite waypoint', () => {
  assert.equal(
    getPursuitAvoidanceWaypoint({ x: Number.NaN, z: 0 }, { x: 10, z: 0 }, [{ x: 0, z: 0, hw: 2, hd: 4 }]),
    null,
  );
  assert.equal(
    getPursuitAvoidanceWaypoint({ x: 0, z: 0 }, { x: 10, z: 0 }, [{ x: 0, z: 0, hw: Number.NaN, hd: 4 }]),
    null,
  );
});


test('pursuit advances from the first corner to the next instead of stalling on a waypoint', () => {
  const building = { x: 0, z: 0, hw: 2, hd: 4 };
  const first = getPursuitAvoidanceWaypoint({ x: -10, z: 0 }, { x: 10, z: 0 }, [building], 1.2);
  assert.ok(first);
  const second = getPursuitAvoidanceWaypoint(first, { x: 10, z: 0 }, [building], 1.2);
  assert.ok(second);
  assert.ok(Math.hypot(second.x - first.x, second.z - first.z) > 1.25);
  assert.equal(getPursuitAvoidanceWaypoint(second, { x: 10, z: 0 }, [building], 1.2), null);
});


import { shouldResolveVehicleCollisionPair } from './worldSimulation';

test('player-driven vehicles resolve contact with both lower- and higher-id traffic', () => {
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, true), true);
  assert.equal(shouldResolveVehicleCollisionPair(20, 25, true), true);
});

test('ambient vehicle pairs are resolved once by the lower id', () => {
  assert.equal(shouldResolveVehicleCollisionPair(5, 20, false), true);
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, false), false);
  assert.equal(shouldResolveVehicleCollisionPair(5, 5, false), false);
});

test('ambient traffic does not resolve a player vehicle pair already handled by the driver', () => {
  // Player vehicle has the higher id: it owns the pair; ambient must skip it.
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, true, false), true);
  assert.equal(shouldResolveVehicleCollisionPair(5, 20, false, true), false);
  // Player vehicle has the lower id: the ambient higher-id pass skips it too.
  assert.equal(shouldResolveVehicleCollisionPair(5, 20, true, false), true);
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, false, true), false);
});

test('invalid vehicle identifiers are ignored by collision-pair selection', () => {
  assert.equal(shouldResolveVehicleCollisionPair(Number.NaN, 4, true), false);
  assert.equal(shouldResolveVehicleCollisionPair(4, Number.POSITIVE_INFINITY, true), false);
});


test('police dispatch skips malformed road segments and keeps the fallback finite', () => {
  const spawn = choosePoliceSpawnPosition(
    { x: 0, z: 0 },
    [
      [[Number.NaN, 0], [10, 0], [10, 10]],
      [[-100, 0], [100, 0], [100, 100], [-100, 100]],
    ],
    () => 0.25,
  );
  assert.ok(Number.isFinite(spawn.x));
  assert.ok(Number.isFinite(spawn.z));
  assert.ok(Number.isFinite(spawn.yaw));
});

test('police dispatch recovers safely from invalid player coordinates and map extent', () => {
  const spawn = choosePoliceSpawnPosition(
    { x: Number.NaN, z: Number.POSITIVE_INFINITY },
    [],
    () => 0,
    Number.NaN,
  );
  assert.ok(Number.isFinite(spawn.x));
  assert.ok(Number.isFinite(spawn.z));
  assert.ok(Number.isFinite(spawn.yaw));
  assert.ok(Math.abs(spawn.x) <= 880 && Math.abs(spawn.z) <= 880);
});


import { getPoliceIncidentPosition } from './worldSimulation';

test('police incident position follows the active vehicle instead of the parked foot capsule', () => {
  assert.deepEqual(
    getPoliceIncidentPosition({ x: 12, z: 18 }, { x: 420, z: -75 }),
    { x: 420, z: -75 },
  );
});

test('police incident position falls back safely when vehicle coordinates are invalid', () => {
  assert.deepEqual(
    getPoliceIncidentPosition({ x: 12, z: 18 }, { x: Number.NaN, z: 0 }),
    { x: 12, z: 18 },
  );
  assert.deepEqual(
    getPoliceIncidentPosition({ x: Number.NaN, z: Number.POSITIVE_INFINITY }, null),
    { x: 0, z: 0 },
  );
});

test('pursuit does not fall back to a corner blocked by neighbouring buildings', () => {
  const primary = { x: 0, z: 0, hw: 2, hd: 4 };
  const margin = 1.2 + 0.35;
  const halfX = primary.hw + margin;
  const halfZ = primary.hd + margin;
  const cornerBlockers = [
    { x: -halfX, z: -halfZ, hw: 2, hd: 2 },
    { x: halfX, z: -halfZ, hw: 2, hd: 2 },
    { x: halfX, z: halfZ, hw: 2, hd: 2 },
    { x: -halfX, z: halfZ, hw: 2, hd: 2 },
  ];
  assert.equal(
    getPursuitAvoidanceWaypoint(
      { x: -10, z: 0 },
      { x: 10, z: 0 },
      [primary, ...cornerBlockers],
      1.2,
    ),
    null,
  );
});

import { isPursuitPathBlocked } from './worldSimulation';

test('pursuit path blockage distinguishes a clear line from an obstructed line', () => {
  const building = { x: 0, z: 0, hw: 2, hd: 4 };
  assert.equal(isPursuitPathBlocked({ x: -10, z: 0 }, { x: 10, z: 0 }, [building], 1.2), true);
  assert.equal(isPursuitPathBlocked({ x: -10, z: 10 }, { x: 10, z: 10 }, [building], 1.2), false);
  assert.equal(isPursuitPathBlocked({ x: Number.NaN, z: 0 }, { x: 10, z: 0 }, [building]), false);
});


test('pursuit waypoints respect the full clearance margin around neighbouring buildings', () => {
  const start = { x: -10, z: 0 };
  const target = { x: 10, z: 0 };
  const primary = { x: 0, z: 0, hw: 2, hd: 4 };
  // This footprint lies just outside the old clearance-only check but inside
  // the extra safety buffer used by direct pursuit path validation.
  const neighbouring = { x: -9, z: -3.9, hw: 0.1, hd: 0.1 };
  const waypoint = getPursuitAvoidanceWaypoint(start, target, [primary, neighbouring], 1.2);
  assert.ok(waypoint);
  assert.equal(isPursuitPathBlocked(start, waypoint, [neighbouring], 1.2), false);
});


test('moving ambient traffic resolves collisions with stationary lower-id parked vehicles', () => {
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, false, false, true), true);
  assert.equal(shouldResolveVehicleCollisionPair(5, 20, false, false, true), true);
});

test('moving ambient vehicle pairs still resolve only once when both vehicles are moving', () => {
  assert.equal(shouldResolveVehicleCollisionPair(5, 20, false, false, false), true);
  assert.equal(shouldResolveVehicleCollisionPair(20, 5, false, false, false), false);
});
