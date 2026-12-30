import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelActivitiesForCampaignAdvance, tickCampaignRouteTimer } from './campaignRuntime';

test('campaign route timer remains dormant until the player enters a vehicle', () => {
  assert.deepEqual(tickCampaignRouteTimer(95, 4, false, false), {
    remainingSeconds: 95, started: false, expired: false,
  });
});

test('campaign route timer starts in a vehicle and continues on foot', () => {
  const started = tickCampaignRouteTimer(95, 4, false, true);
  assert.deepEqual(started, { remainingSeconds: 91, started: true, expired: false });
  const continued = tickCampaignRouteTimer(started.remainingSeconds, 6, started.started, false);
  assert.deepEqual(continued, { remainingSeconds: 85, started: true, expired: false });
});

test('campaign route timer reports expiry once the deadline is reached', () => {
  assert.deepEqual(tickCampaignRouteTimer(0.25, 0.5, true, false), {
    remainingSeconds: 0, started: true, expired: true,
  });
});

test('campaign route timer clamps malformed durations and ignores invalid frame deltas', () => {
  assert.deepEqual(tickCampaignRouteTimer(Number.NaN, 0.5, true, false), {
    remainingSeconds: 0, started: true, expired: true,
  });
  assert.deepEqual(tickCampaignRouteTimer(8, Number.NaN, false, true), {
    remainingSeconds: 8, started: false, expired: false,
  });
});


test('advancing the campaign cancels optional activities while preserving unrelated state', () => {
  const state = {
    taxiJobActive: true,
    courierJobActive: true,
    streetRaceActive: true,
    territoryWarActive: true,
    campaignMissionIndex: 4,
  };
  assert.deepEqual(cancelActivitiesForCampaignAdvance(state), {
    taxiJobActive: false,
    courierJobActive: false,
    streetRaceActive: false,
    territoryWarActive: false,
    clearTerritoryWarEnemies: true,
    campaignMissionIndex: 4,
  });
});

test('advancing without an active district battle does not request enemy cleanup', () => {
  const state = {
    taxiJobActive: false,
    courierJobActive: false,
    streetRaceActive: false,
    territoryWarActive: false,
  };
  assert.equal(cancelActivitiesForCampaignAdvance(state).clearTerritoryWarEnemies, false);
});
