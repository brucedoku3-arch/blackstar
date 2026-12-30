import test from 'node:test';
import assert from 'node:assert/strict';
import { getNpcCrimeCallout, getNpcCrimeWantedHeat } from './phase5NpcSystem';

test('pedestrian crime heat scales with victim role', () => {
  assert.equal(getNpcCrimeWantedHeat('civilian', 'gunfire'), 0.85);
  assert.equal(getNpcCrimeWantedHeat('vendor', 'gunfire'), 0.85);
  assert.equal(getNpcCrimeWantedHeat('gang', 'gunfire'), 0.45);
  assert.equal(getNpcCrimeWantedHeat('cop', 'gunfire'), 1.6);
});

test('vehicle and melee crimes have distinct escalation weights', () => {
  assert.equal(getNpcCrimeWantedHeat('civilian', 'melee'), 0.595);
  assert.equal(getNpcCrimeWantedHeat('civilian', 'vehicle'), 1.02);
  assert.ok(getNpcCrimeWantedHeat('cop', 'vehicle') > getNpcCrimeWantedHeat('civilian', 'vehicle'));
});

test('police scanner reports the correct pedestrian crime category', () => {
  assert.equal(getNpcCrimeCallout('gunfire'), 'shots');
  assert.equal(getNpcCrimeCallout('melee'), 'assault');
  assert.equal(getNpcCrimeCallout('vehicle'), 'hit_and_run');
});


import { getVehiclePedestrianImpactDamage } from './phase5NpcSystem';

test('vehicle pedestrian impact damage has a safe low-speed threshold', () => {
  assert.equal(getVehiclePedestrianImpactDamage(0), 0);
  assert.equal(getVehiclePedestrianImpactDamage(4.5), 0);
  assert.equal(getVehiclePedestrianImpactDamage(5), 11);
  assert.equal(getVehiclePedestrianImpactDamage(12), 26.4);
  assert.equal(getVehiclePedestrianImpactDamage(Number.NaN), 0);
  assert.equal(getVehiclePedestrianImpactDamage(Number.POSITIVE_INFINITY), 0);
});
