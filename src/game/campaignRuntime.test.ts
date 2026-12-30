import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelActivitiesForCampaignAdvance, shouldPauseGameOnFocusLoss, shouldPersistCampaignProfile, tickCampaignRouteTimer } from './campaignRuntime';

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
    campaignMissionIndex: 4,
  });
});


test('endless mode never writes over a saved story campaign', () => {
  assert.equal(shouldPersistCampaignProfile('playing', 'endless'), false);
  assert.equal(shouldPersistCampaignProfile('paused', 'endless'), false);
  assert.equal(shouldPersistCampaignProfile('gameover', 'endless'), false);
});

test('story campaign saves remain enabled during active and paused story play', () => {
  assert.equal(shouldPersistCampaignProfile('playing', 'campaign_travel'), true);
  assert.equal(shouldPersistCampaignProfile('paused', 'campaign_combat'), true);
  assert.equal(shouldPersistCampaignProfile('gameover', 'campaign_checkpoint'), true);
  assert.equal(shouldPersistCampaignProfile('title', 'campaign_travel'), false);
  assert.equal(shouldPersistCampaignProfile('loading', 'campaign_travel'), false);
});


test('window focus loss auto-pauses only active gameplay', () => {
  assert.equal(shouldPauseGameOnFocusLoss('playing'), true);
  assert.equal(shouldPauseGameOnFocusLoss('title'), false);
  assert.equal(shouldPauseGameOnFocusLoss('loading'), false);
  assert.equal(shouldPauseGameOnFocusLoss('paused'), false);
  assert.equal(shouldPauseGameOnFocusLoss('gameover'), false);
});
