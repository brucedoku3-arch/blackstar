import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_ACTS, CAMPAIGN_MISSIONS, CAMPAIGN_CAST } from './storyCampaign';

test('the Blackstar campaign contains six complete acts and thirty missions', () => {
  assert.equal(CAMPAIGN_ACTS.length, 6);
  assert.equal(CAMPAIGN_MISSIONS.length, 30);
  assert.deepEqual(CAMPAIGN_ACTS.map((act) => act.missions.length), [5, 5, 5, 5, 5, 5]);
  assert.deepEqual(CAMPAIGN_MISSIONS.map((mission) => mission.number), Array.from({ length: 30 }, (_, index) => index + 1));
});

test('every mission has a complete briefing, objective, debrief and playable encounter setup', () => {
  for (const mission of CAMPAIGN_MISSIONS) {
    assert.ok(mission.title.trim(), `Mission ${mission.number} needs a title`);
    assert.ok(mission.location.trim(), `Mission ${mission.number} needs a location`);
    assert.ok(mission.objective.trim(), `Mission ${mission.number} needs an objective`);
    assert.ok(mission.briefing.trim(), `Mission ${mission.number} needs a briefing`);
    assert.ok(mission.debrief.trim(), `Mission ${mission.number} needs a debrief`);
    assert.ok(Number.isFinite(mission.spawn.x) && Number.isFinite(mission.spawn.z));
    assert.ok(Number.isInteger(mission.enemyCount) && mission.enemyCount >= 0);
    assert.ok(Number.isFinite(mission.enemyHealth) && mission.enemyHealth > 0);
    assert.ok(Number.isFinite(mission.reward) && mission.reward >= 0);
  }
});

test('timed checkpoint missions have usable routes and positive time limits', () => {
  const timedMissions = CAMPAIGN_MISSIONS.filter((mission) => mission.missionType === 'checkpoint_run');
  assert.ok(timedMissions.length > 0);
  for (const mission of timedMissions) {
    assert.ok((mission.route?.length ?? 0) >= 2, `${mission.title} needs at least two route checkpoints`);
    assert.ok(Number.isFinite(mission.timeLimitSeconds) && (mission.timeLimitSeconds ?? 0) > 0);
    for (const point of mission.route ?? []) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.z));
    }
  }
});

test('the core crew and witness remain present in the campaign cast', () => {
  const names = new Set<string>(CAMPAIGN_CAST.map((character) => character.name));
  const coreCrew: readonly string[] = ['Bruce', 'Slimboy', 'Agovi', 'Kweku Storm', 'Naa Dede'];
  for (const name of coreCrew) {
    assert.ok(names.has(name), `Missing campaign character: ${name}`);
  }
  assert.match(CAMPAIGN_CAST.find((character) => character.name === 'Bruce')?.role ?? '', /Main character/);
});
