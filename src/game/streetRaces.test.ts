import test from 'node:test';
import assert from 'node:assert/strict';
import { findNearbyStreetRace, getStreetRaceCheckpointProgress, getStreetRacePayout, GHANA_STREET_RACES, isValidStreetRaceRoute } from './streetRaces';
test('all seven Ghana regions have six-gate street race circuits',()=>{
 assert.deepEqual(GHANA_STREET_RACES.map(r=>r.city),['Accra','Tema','Kumasi','Koforidua','Cape Coast','Takoradi','Tamale']);
 for(const race of GHANA_STREET_RACES){assert.equal(race.checkpoints.length,6);assert.deepEqual(race.checkpoints[5],race.start);assert.ok(race.reward>race.entryFee&&race.timeLimitSeconds>=120);}
});
test('race staging resolves only the nearest start inside the allowed radius',()=>{
 assert.equal(findNearbyStreetRace({x:8,z:32},10)?.route.id,'accra-market-sprint');
 assert.equal(findNearbyStreetRace({x:0,z:0},8),null);
 assert.equal(findNearbyStreetRace({x:NaN,z:0}),null);
});
test('checkpoint progression ends exactly at the final gate',()=>{
 assert.deepEqual(getStreetRaceCheckpointProgress(0,6),{nextIndex:1,complete:false});
 assert.deepEqual(getStreetRaceCheckpointProgress(5,6),{nextIndex:6,complete:true});
 assert.deepEqual(getStreetRaceCheckpointProgress(99,6),{nextIndex:6,complete:true});
});
test('race prizes include a bounded time bonus',()=>{
 const r=GHANA_STREET_RACES[0];assert.equal(getStreetRacePayout(r,0),r.reward);
 assert.equal(getStreetRacePayout(r,100),r.reward+250);assert.equal(getStreetRacePayout(r,1000),r.reward+500);
 assert.equal(getStreetRacePayout({...r,reward:-40},-5),0);
});

import { formatStreetRaceTime, sanitizeStreetRaceRecords, updateStreetRaceRecord } from './streetRaces';

test('race personal bests persist only for known Ghana routes and improve on faster times', () => {
  const route = GHANA_STREET_RACES[0];
  const first = updateStreetRaceRecord({}, route.id, 88.37);
  assert.equal(first.isNewRecord, true);
  assert.equal(first.records[route.id], 88.4);
  const slower = updateStreetRaceRecord(first.records, route.id, 92);
  assert.equal(slower.isNewRecord, false);
  assert.equal(slower.records[route.id], 88.4);
  const faster = updateStreetRaceRecord(slower.records, route.id, 80);
  assert.equal(faster.isNewRecord, true);
  assert.equal(faster.previousBest, 88.4);
  assert.equal(faster.records[route.id], 80);
});

test('race records reject unknown routes and malformed saved values', () => {
  assert.deepEqual(sanitizeStreetRaceRecords({
    'accra-market-sprint': 85.16,
    'not-a-route': 20,
    'tema-port-run': -4,
    'kumasi-kejetia-circuit': Number.NaN,
    'tamale-northern-dash': 5000,
  }), { 'accra-market-sprint': 85.2 });
  assert.deepEqual(sanitizeStreetRaceRecords('corrupt'), {});
});

test('race time formatting is stable for HUD and results', () => {
  assert.equal(formatStreetRaceTime(88.4), '1:28.4');
  assert.equal(formatStreetRaceTime(12), '0:12.0');
});

test('race staging ignores malformed routes and payout remains finite for corrupt reward data', () => {
  const valid = GHANA_STREET_RACES[0];
  const malformed = [
    { ...valid, start: { x: Number.NaN, z: 0 } },
    { ...valid, checkpoints: [{ x: 1, z: Number.POSITIVE_INFINITY }] },
    { ...valid, entryFee: -1 },
    { ...valid, reward: Number.NaN },
    { ...valid, timeLimitSeconds: 0 },
  ];
  for (const route of malformed) assert.equal(isValidStreetRaceRoute(route), false);
  assert.equal(findNearbyStreetRace(valid.start, 26, malformed), null);
  assert.equal(findNearbyStreetRace(valid.start, 26, [malformed[0], valid])?.route.id, valid.id);
  assert.equal(getStreetRacePayout({ ...valid, reward: Number.NaN }, 50), 125);
});
