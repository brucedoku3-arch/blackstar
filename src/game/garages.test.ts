import test from 'node:test';
import assert from 'node:assert/strict';
import {findNearbyGarage,getGarageRepairCost,getGarageTuningStats,getGarageUpgradeCost,GHANA_GARAGES,sanitizeGarageTuning} from './garages';
test('all seven regions have a nearby vehicle workshop',()=>{assert.deepEqual(GHANA_GARAGES.map(x=>x.city),['Accra','Tema','Kumasi','Koforidua','Cape Coast','Takoradi','Tamale']);assert.equal(findNearbyGarage({x:82,z:-100})?.id,'accra-motor-works');assert.equal(findNearbyGarage({x:0,z:0},10),null);});
test('garage tuning has three levels with power, grip and armour bonuses',()=>{assert.deepEqual([getGarageUpgradeCost(0),getGarageUpgradeCost(1),getGarageUpgradeCost(2),getGarageUpgradeCost(3)],[1600,2800,4500,null]);assert.deepEqual(getGarageTuningStats(3),{level:3,powerMultiplier:1.18,gripBonus:0.135,armourMultiplier:1.45});assert.equal(getGarageTuningStats(99).level,3);});
test('repair prices reflect missing health',()=>{assert.equal(getGarageRepairCost(100,100),0);assert.equal(getGarageRepairCost(50,100),900);assert.equal(getGarageRepairCost(120,100),0);assert.equal(getGarageRepairCost(NaN,100),1800);});
test('garage saves only restore supported vehicle classes and finite levels',()=>{assert.deepEqual(sanitizeGarageTuning({coupe:2.8,suv:-1,taxi:99,police:3,plane:2,bike:1}),{coupe:2,suv:0,taxi:3,bike:1});assert.deepEqual(sanitizeGarageTuning('broken save'),{});});
