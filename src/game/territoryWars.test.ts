import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findNearbyTerritoryWarSite,
  getTerritoryWarReward,
  getTerritoryWarWave,
  GHANA_TERRITORY_WAR_SITES,
} from './territoryWars';

test('each campaign territory has one regional gang-war location', () => {
  assert.deepEqual(GHANA_TERRITORY_WAR_SITES.map((site) => site.territory), [
    'Accra', 'Tema Corridor', 'Eastern Region', 'Ashanti Region',
    'Central Coast', 'Western Coast', 'Northern Region',
  ]);
  assert.equal(new Set(GHANA_TERRITORY_WAR_SITES.map((site) => site.territory)).size, 7);
});

test('gang-war staging finds the nearest district and rejects distant or invalid positions', () => {
  assert.equal(findNearbyTerritoryWarSite({ x: -18, z: -18 })?.territory, 'Accra');
  assert.equal(findNearbyTerritoryWarSite({ x: 0, z: 0 }, 30)?.territory, 'Accra');
  assert.equal(findNearbyTerritoryWarSite({ x: 400, z: 400 }, 5), null);
  assert.equal(findNearbyTerritoryWarSite({ x: Number.NaN, z: 0 }), null);
});

test('district wars escalate from a five-person street defence to a six-person captain wave', () => {
  assert.deepEqual(getTerritoryWarWave(1), { wave: 1, enemyCount: 5, enemyHealth: 4 });
  assert.deepEqual(getTerritoryWarWave(2), { wave: 2, enemyCount: 6, enemyHealth: 5, bossName: 'District Captain' });
  assert.equal(getTerritoryWarWave(3), null);
});

test('territory rewards are granted only after both waves are cleared', () => {
  const site = GHANA_TERRITORY_WAR_SITES.find((entry) => entry.territory === 'Western Coast')!;
  assert.equal(getTerritoryWarReward(site, 1), 0);
  assert.equal(getTerritoryWarReward(site, 2), 2500);
  assert.equal(getTerritoryWarReward(site, 99), 2500);
  assert.equal(getTerritoryWarReward(site, Number.NaN), 0);
});
