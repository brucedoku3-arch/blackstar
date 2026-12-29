import test from 'node:test';
import assert from 'node:assert/strict';
import { findNearestBusiness, getBusinessPayout, getDailyBusinessIncome, GHANA_BUSINESSES, sanitizeOwnedBusinesses } from './properties';
test('business lookup finds the closest marked property',()=>{assert.equal(findNearestBusiness({x:20,z:18},10)?.business.id,'makola-provisions');assert.equal(findNearestBusiness({x:80,z:80},5),null);});
test('saved ownership is allow-listed and de-duplicated',()=>{assert.deepEqual([...sanitizeOwnedBusinesses(['makola-provisions','makola-provisions','fake',42,'tema-haulage-yard'])],['makola-provisions','tema-haulage-yard']);});
test('daily income includes only owned properties',()=>{assert.equal(getDailyBusinessIncome(new Set(['makola-provisions','tamale-grain-depot'])),660);assert.equal(getDailyBusinessIncome([]),0);});
test('payouts occur once per completed in-game day',()=>{assert.deepEqual(getBusinessPayout(23.99,0,900),{currentDay:0,daysDue:0,amount:0});assert.deepEqual(getBusinessPayout(24,0,900),{currentDay:1,daysDue:1,amount:900});assert.deepEqual(getBusinessPayout(72.5,1,900),{currentDay:3,daysDue:2,amount:1800});assert.deepEqual(getBusinessPayout(72.5,3,900),{currentDay:3,daysDue:0,amount:0});});
test('invalid save values cannot create non-finite payouts',()=>{assert.deepEqual(getBusinessPayout(NaN,-4,-10),{currentDay:0,daysDue:0,amount:0});assert.equal(GHANA_BUSINESSES.length,7);});
