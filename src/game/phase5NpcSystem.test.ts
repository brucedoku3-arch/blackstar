import test from 'node:test';
import assert from 'node:assert/strict';
import { getNpcAssaultWantedHeat } from './phase5NpcSystem';

test('assaulting pedestrians generates wanted heat scaled by their role', () => {
  assert.equal(getNpcAssaultWantedHeat('civilian'), 0.85);
  assert.equal(getNpcAssaultWantedHeat('vendor'), 0.85);
  assert.equal(getNpcAssaultWantedHeat('gang'), 0.45);
  assert.equal(getNpcAssaultWantedHeat('cop'), 1.6);
});

test('police assault produces more heat than other pedestrian assaults', () => {
  assert.ok(getNpcAssaultWantedHeat('cop') > getNpcAssaultWantedHeat('civilian'));
  assert.ok(getNpcAssaultWantedHeat('civilian') > getNpcAssaultWantedHeat('gang'));
});
