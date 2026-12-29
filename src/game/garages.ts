import type { VehicleKind } from './vehicles';
export interface GarageLocation { id:string; name:string; city:string; x:number; z:number; }
export const GHANA_GARAGES:readonly GarageLocation[]=[
{id:'accra-motor-works',name:'Accra Motor Works',city:'Accra',x:82,z:-100},
{id:'tema-port-garage',name:'Tema Port Garage',city:'Tema',x:385,z:76},
{id:'kumasi-kejetia-garage',name:'Kejetia Auto Works',city:'Kumasi',x:-520,z:-380},
{id:'koforidua-eastern-garage',name:'Eastern Hills Garage',city:'Koforidua',x:520,z:-380},
{id:'cape-coast-coastal-garage',name:'Castle Road Garage',city:'Cape Coast',x:-520,z:590},
{id:'takoradi-western-garage',name:'Western Port Garage',city:'Takoradi',x:-760,z:422},
{id:'tamale-northern-garage',name:'Northern Motor Works',city:'Tamale',x:160,z:820},
] as const;
export const TUNABLE_VEHICLE_KINDS:readonly VehicleKind[]=['coupe','suv','taxi','trotro','bike'];
export const MAX_GARAGE_TUNING_LEVEL=3;
const UPGRADE_COSTS=[1600,2800,4500] as const;
export interface GarageTuningStats {level:number;powerMultiplier:number;gripBonus:number;armourMultiplier:number;}
export function findNearbyGarage(position:{x:number;z:number},radius=18):GarageLocation|null{
if(!Number.isFinite(position.x)||!Number.isFinite(position.z)||!Number.isFinite(radius)||radius<0)return null;
let nearest:GarageLocation|null=null,nearestDistance=Infinity;
for(const garage of GHANA_GARAGES){const distance=Math.hypot(position.x-garage.x,position.z-garage.z);if(distance<=radius&&distance<nearestDistance){nearest=garage;nearestDistance=distance;}}
return nearest;
}
export function getGarageUpgradeCost(level:number):number|null{
if(!Number.isFinite(level)||level<0||level>=MAX_GARAGE_TUNING_LEVEL)return null;
return UPGRADE_COSTS[Math.floor(level)]??null;
}
export function getGarageTuningStats(level:number):GarageTuningStats{
const safe=Number.isFinite(level)?Math.max(0,Math.min(MAX_GARAGE_TUNING_LEVEL,Math.floor(level))):0;
return {level:safe,powerMultiplier:1+safe*0.06,gripBonus:safe*0.045,armourMultiplier:1+safe*0.15};
}
export function getGarageRepairCost(currentHp:number,maximumHp:number):number{
const hp=Number.isFinite(currentHp)?Math.max(0,currentHp):0,maxHp=Number.isFinite(maximumHp)?Math.max(0,maximumHp):0;
return Math.ceil(Math.max(0,maxHp-hp)*18);
}
export function sanitizeGarageTuning(value:unknown):Partial<Record<VehicleKind,number>>{
if(!value||typeof value!=='object'||Array.isArray(value))return {};
const source=value as Record<string,unknown>,result:Partial<Record<VehicleKind,number>>={};
for(const kind of TUNABLE_VEHICLE_KINDS){const raw=source[kind];if(typeof raw==='number'&&Number.isFinite(raw))result[kind]=Math.max(0,Math.min(MAX_GARAGE_TUNING_LEVEL,Math.floor(raw)));}
return result;
}
