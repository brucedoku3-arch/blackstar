import test from 'node:test';
import assert from 'node:assert/strict';
import { findNearestBusiness, getBusinessPayout, getBusinessIncomeAtLevel, getBusinessUpgradeCost, getDailyBusinessIncome, GHANA_BUSINESSES, MAX_BUSINESS_LEVEL, sanitizeBusinessLevels, sanitizeOwnedBusinesses } from './properties';
test('business lookup finds the closest marked property',()=>{assert.equal(findNearestBusiness({x:20,z:18},10)?.business.id,'makola-provisions');assert.equal(findNearestBusiness({x:80,z:80},5),null);});
test('saved ownership is allow-listed and de-duplicated',()=>{assert.deepEqual([...sanitizeOwnedBusinesses(['makola-provisions','makola-provisions','fake',42,'tema-haulage-yard'])],['makola-provisions','tema-haulage-yard']);});
test('daily income includes only owned properties',()=>{assert.equal(getDailyBusinessIncome(new Set(['makola-provisions','tamale-grain-depot'])),660);assert.equal(getDailyBusinessIncome([]),0);});
test('payouts occur once per completed in-game day',()=>{assert.deepEqual(getBusinessPayout(23.99,0,900),{currentDay:0,daysDue:0,amount:0});assert.deepEqual(getBusinessPayout(24,0,900),{currentDay:1,daysDue:1,amount:900});assert.deepEqual(getBusinessPayout(72.5,1,900),{currentDay:3,daysDue:2,amount:1800});assert.deepEqual(getBusinessPayout(72.5,3,900),{currentDay:3,daysDue:0,amount:0});});
test('invalid save values cannot create non-finite payouts',()=>{assert.deepEqual(getBusinessPayout(NaN,-4,-10),{currentDay:0,daysDue:0,amount:0});assert.equal(GHANA_BUSINESSES.length,7);});

test('extreme finite economy saves are capped to a playable lifetime and valid fleet income', () => {
  const payout = getBusinessPayout(Number.MAX_VALUE, 0, Number.MAX_VALUE);
  assert.equal(payout.currentDay, 36500);
  assert.equal(payout.daysDue, 36500);
  assert.equal(payout.amount, 36500 * 6280);
  assert.ok(Number.isFinite(payout.amount));
});

test('business upgrades improve income and become more expensive at higher levels', () => {
  const business = GHANA_BUSINESSES[0];
  assert.equal(getBusinessIncomeAtLevel(business, 1), business.dailyIncome);
  assert.equal(getBusinessIncomeAtLevel(business, 2), Math.round(business.dailyIncome * 1.5));
  assert.equal(getBusinessIncomeAtLevel(business, 3), business.dailyIncome * 2);
  assert.equal(getBusinessUpgradeCost(business, 1), Math.round(business.purchasePrice * 0.55));
  assert.equal(getBusinessUpgradeCost(business, 2), Math.round(business.purchasePrice * 0.9));
  assert.equal(getBusinessUpgradeCost(business, 3), null);
  assert.equal(getBusinessIncomeAtLevel(business, 99), business.dailyIncome * 2);
});

test('business levels sanitize against owned IDs and the supported maximum', () => {
  const owned = new Set(['makola-provisions', 'tamale-grain-depot']);
  assert.deepEqual([...sanitizeBusinessLevels({ 'makola-provisions': 2, 'tamale-grain-depot': 99, 'fake': 3 }, owned)], [
    ['makola-provisions', 2],
    ['tamale-grain-depot', MAX_BUSINESS_LEVEL],
  ]);
  assert.equal(getDailyBusinessIncome(owned, new Map([['makola-provisions', 2]])), 790);
});
