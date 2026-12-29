import test from 'node:test';
import assert from 'node:assert/strict';
import { getStreetRank, getWeaponSkillModifiers, getWeaponSkillProgress, getWeaponSkillTier } from './progression';
import { CAMPAIGN_ACTS, CAMPAIGN_MISSIONS, CAMPAIGN_TERRITORIES } from './storyCampaign';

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

test('the Ghana campaign keeps all six acts and thirty numbered missions intact', () => {
  assert.equal(CAMPAIGN_ACTS.length, 6);
  assert.equal(CAMPAIGN_MISSIONS.length, 30);
  assert.deepEqual(CAMPAIGN_MISSIONS.map((mission) => mission.number), Array.from({ length: 30 }, (_, index) => index + 1));
  assert.ok(CAMPAIGN_TERRITORIES.includes('Western Coast'));
});

test('every highway checkpoint mission has a route and a positive time limit', () => {
  const drivingMissions = CAMPAIGN_MISSIONS.filter((mission) => mission.missionType === 'checkpoint_run');
  assert.ok(drivingMissions.length >= 3);
  for (const mission of drivingMissions) {
    assert.ok(mission.route && mission.route.length >= 3, mission.title + ' needs at least three checkpoints');
    assert.ok(Number.isFinite(mission.timeLimitSeconds) && mission.timeLimitSeconds! > 0, mission.title + ' needs a time limit');
  }
});

test('weapon proficiency advances from Poor to Gangster to Hitman', () => {
  assert.equal(getWeaponSkillTier(0), 'Poor');
  assert.equal(getWeaponSkillTier(99), 'Poor');
  assert.equal(getWeaponSkillTier(100), 'Gangster');
  assert.equal(getWeaponSkillTier(299), 'Gangster');
  assert.equal(getWeaponSkillTier(300), 'Hitman');
});

test('weapon proficiency improves damage and accuracy without exceeding full progress', () => {
  assert.equal(getWeaponSkillProgress(50), 50);
  assert.equal(getWeaponSkillProgress(200), 50);
  assert.equal(getWeaponSkillProgress(800), 100);
  assert.deepEqual(getWeaponSkillModifiers(0), { damageMultiplier: 1, spreadMultiplier: 1 });
  assert.deepEqual(getWeaponSkillModifiers(150), { damageMultiplier: 1.06, spreadMultiplier: 0.9 });
  assert.deepEqual(getWeaponSkillModifiers(300), { damageMultiplier: 1.12, spreadMultiplier: 0.78 });
});
