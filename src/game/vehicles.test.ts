import test from 'node:test';
import assert from 'node:assert/strict';
import { claimVehicleForPlayer } from './vehicles';

test('a stolen traffic vehicle becomes a parked personal vehicle after entry', () => {
  const vehicle = { isTraffic: true, isPoliceChaser: false, sirenOn: false };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});

test('commandeered police chasers stop running police AI and sirens', () => {
  const vehicle = { isTraffic: false, isPoliceChaser: true, sirenOn: true };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});

test('claiming an already parked vehicle leaves it parked', () => {
  const vehicle = { isTraffic: false, isPoliceChaser: false, sirenOn: false };
  claimVehicleForPlayer(vehicle);
  assert.deepEqual(vehicle, { isTraffic: false, isPoliceChaser: false, sirenOn: false });
});
