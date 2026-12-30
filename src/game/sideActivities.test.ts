import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseCourierDeliveryDestination,
  chooseTaxiFareDestination,
  getCourierDeliveryReward,
  getCourierDeliveryTimeLimit,
  getTaxiFareReward,
  getTaxiFareTimeLimit,
  TAXI_FARE_DESTINATIONS,
} from './sideActivities';

test('taxi fares choose among the three nearest reachable Ghana destinations', () => {
  const choice = chooseTaxiFareDestination(
    { x: 0, z: 0 },
    [
      { x: 20, z: 0, label: 'Too close' },
      { x: 100, z: 0, label: 'Nearest' },
      { x: 150, z: 0, label: 'Second' },
      { x: 200, z: 0, label: 'Third' },
      { x: 300, z: 0, label: 'Fourth' },
    ],
    () => 0,
  );
  assert.equal(choice?.label, 'Nearest');
  assert.equal(choice?.distance, 100);
});

test('taxi destination selection samples the random source exactly once', () => {
  let calls = 0;
  const choice = chooseTaxiFareDestination(
    { x: 0, z: 0 },
    TAXI_FARE_DESTINATIONS,
    () => { calls += 1; return 0.5; },
  );
  assert.ok(choice);
  assert.equal(calls, 1);
});

test('taxi destination selection is deterministic for a supplied random roll', () => {
  const low = chooseTaxiFareDestination({ x: 0, z: 0 }, TAXI_FARE_DESTINATIONS, () => 0);
  const high = chooseTaxiFareDestination({ x: 0, z: 0 }, TAXI_FARE_DESTINATIONS, () => 0.99);
  assert.ok(low);
  assert.ok(high);
  assert.notEqual(low.label, high.label);
});

test('taxi fare selection safely handles invalid origins and no distant destinations', () => {
  assert.equal(chooseTaxiFareDestination({ x: Number.NaN, z: 0 }), null);
  assert.equal(chooseTaxiFareDestination(
    { x: 0, z: 0 },
    [{ x: 30, z: 40, label: 'Nearby' }],
  ), null);
});

test('taxi destination selection ignores malformed destination records', () => {
  const choice = chooseTaxiFareDestination(
    { x: 0, z: 0 },
    [
      { x: Number.NaN, z: 500, label: 'Bad coordinate' },
      { x: 500, z: Number.POSITIVE_INFINITY, label: 'Infinite coordinate' },
      { x: 300, z: 0, label: '   ' },
      { x: 200, z: 0, label: '  Valid depot  ' },
    ],
    () => 0,
  );
  assert.deepEqual(choice, { x: 200, z: 0, label: 'Valid depot', distance: 200 });
});

test('taxi destination selection returns null when every destination is malformed', () => {
  assert.equal(chooseTaxiFareDestination(
    { x: 0, z: 0 },
    [
      { x: Number.NaN, z: 100, label: 'Bad' },
      { x: 100, z: 100, label: '' },
    ],
  ), null);
});

test('taxi rewards scale with distance and remain whole Ghana cedis', () => {
  assert.equal(getTaxiFareReward(0), 250);
  assert.equal(getTaxiFareReward(100), 365);
  assert.equal(getTaxiFareReward(-10), 250);
  assert.equal(getTaxiFareReward(Number.NaN), 250);
});

test('taxi timers stay inside the playable 90 to 210 second window', () => {
  assert.equal(getTaxiFareTimeLimit(0), 90);
  assert.equal(getTaxiFareTimeLimit(420), 90);
  assert.equal(getTaxiFareTimeLimit(2400), 210);
  assert.equal(getTaxiFareTimeLimit(Number.NaN), 90);
});

test('courier delivery contracts pay more and allow a longer delivery window', () => {
  assert.equal(getCourierDeliveryReward(100), 545);
  assert.equal(getCourierDeliveryReward(-10), 400);
  assert.equal(getCourierDeliveryTimeLimit(0), 120);
  assert.equal(getCourierDeliveryTimeLimit(900), 180);
  assert.equal(getCourierDeliveryTimeLimit(3000), 300);
});

test('courier destinations use the same safe nearest-destination selection rules', () => {
  const choice = chooseCourierDeliveryDestination(
    { x: 0, z: 0 },
    [{ x: 10, z: 10, label: 'Depot' }, { x: 150, z: 0, label: 'Tema Harbour' }],
    () => 0,
  );
  assert.equal(choice?.label, 'Tema Harbour');
});

import { isActivityTimerExpired } from './sideActivities';

test('timed driving activities expire at zero and reject corrupt timers', () => {
  assert.equal(isActivityTimerExpired(0.001), false);
  assert.equal(isActivityTimerExpired(0), true);
  assert.equal(isActivityTimerExpired(-0.01), true);
  assert.equal(isActivityTimerExpired(Number.NaN), true);
  assert.equal(isActivityTimerExpired(Number.POSITIVE_INFINITY), true);
});
