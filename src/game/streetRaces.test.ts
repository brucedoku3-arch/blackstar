import test from 'node:test';
import assert from 'node:assert/strict';
import { findNearbyStreetRace, getStreetRaceCheckpointProgress, getStreetRacePayout, GHANA_STREET_RACES } from './streetRaces';
test('all seven Ghana regions have six-gate street race circuits',()=>{
 assert.deepEqual(GHANA_STREET_RACES.map(r=>r.city),['Accra','Tema','Kumasi','Koforidua','Cape Coast','Takoradi','Tamale']);
 for(const race of GHANA_STREET_RACES){assert.equal(race.checkpoints.length,6);assert.deepEqual(race.checkpoints[5],race.start);assert.ok(race.reward>race.entryFee&&race.timeLimitSeconds>=120);}
});
test('race staging resolves only the nearest start inside the allowed radius',()=>{
 assert.equal(findNearbyStreetRace({x:8,z:32},10)?.route.id,'accra-market-sprint');
 assert.equal(findNearbyStreetRace({x:0,z:0},8),null);
 assert.equal(findNearbyStreetRace({x:NaN,z:0}),null);
});
test('checkpoint progression ends exactly at the final gate',()=>{
 assert.deepEqual(getStreetRaceCheckpointProgress(0,6),{nextIndex:1,complete:false});
 assert.deepEqual(getStreetRaceCheckpointProgress(5,6),{nextIndex:6,complete:true});
 assert.deepEqual(getStreetRaceCheckpointProgress(99,6),{nextIndex:6,complete:true});
});
test('race prizes include a bounded time bonus',()=>{
 const r=GHANA_STREET_RACES[0];assert.equal(getStreetRacePayout(r,0),r.reward);
 assert.equal(getStreetRacePayout(r,100),r.reward+250);assert.equal(getStreetRacePayout(r,1000),r.reward+500);
 assert.equal(getStreetRacePayout({...r,reward:-40},-5),0);
});
