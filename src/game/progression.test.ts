import test from 'node:test';
import assert from 'node:assert/strict';
import { getStreetRank } from './progression';

test('street ranks advance at their exact respect thresholds', () => {
  assert.equal(getStreetRank(0).name, 'New Face');
  assert.equal(getStreetRank(24).name, 'New Face');
  assert.equal(getStreetRank(25).name, 'Known Name');
  assert.equal(getStreetRank(70).name, 'Street Figure');
  assert.equal(getStreetRank(140).name, 'Crew Leader');
  assert.equal(getStreetRank(240).name, 'Black Star');
});

test('rank progress is bounded and points to the next rank', () => {
  const early = getStreetRank(12);
  assert.equal(early.nextRespect, 25);
  assert.equal(early.progress, 48);

  const maxed = getStreetRank(999);
  assert.equal(maxed.nextRespect, null);
  assert.equal(maxed.progress, 100);
});

test('rank health bonuses grow with reputation and invalid values are safe', () => {
  assert.equal(getStreetRank(69).healthBonus, 5);
  assert.equal(getStreetRank(70).healthBonus, 10);
  assert.equal(getStreetRank(-100).name, 'New Face');
  assert.equal(getStreetRank(Number.NaN).minimumRespect, 0);
});
