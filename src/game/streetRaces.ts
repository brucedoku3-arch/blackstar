import type { WorldPoint } from './worldSimulation';
export interface StreetRaceRoute {
  id: string;
  name: string;
  city: string;
  start: WorldPoint;
  checkpoints: readonly WorldPoint[];
  entryFee: number;
  reward: number;
  timeLimitSeconds: number;
}
export interface NearbyStreetRace { route: StreetRaceRoute; distance: number; }
export const GHANA_STREET_RACES: readonly StreetRaceRoute[] = [
  { id:'accra-market-sprint', name:'Market-to-Jamestown Sprint', city:'Accra', start:{x:5.2,z:32},
    checkpoints:[{x:-28,z:110},{x:68,z:8},{x:58,z:-65},{x:-58,z:-65},{x:-28,z:110},{x:5.2,z:32}], entryFee:100,reward:900,timeLimitSeconds:150 },
  { id:'tema-port-run', name:'Harbour Container Run', city:'Tema', start:{x:255,z:76},
    checkpoints:[{x:385,z:76},{x:385,z:206},{x:125,z:206},{x:125,z:-54},{x:255,z:-54},{x:255,z:76}],entryFee:150,reward:1450,timeLimitSeconds:190 },
  { id:'kumasi-kejetia-circuit', name:'Kejetia Market Circuit', city:'Kumasi', start:{x:-520,z:-250},
    checkpoints:[{x:-390,z:-250},{x:-390,z:-120},{x:-650,z:-120},{x:-650,z:-380},{x:-520,z:-380},{x:-520,z:-250}],entryFee:120,reward:1200,timeLimitSeconds:190 },
  { id:'koforidua-eastern-loop', name:'Eastern Hills Circuit', city:'Koforidua', start:{x:520,z:-250},
    checkpoints:[{x:650,z:-250},{x:650,z:-120},{x:390,z:-120},{x:390,z:-380},{x:520,z:-380},{x:520,z:-250}],entryFee:120,reward:1250,timeLimitSeconds:190 },
  { id:'cape-coast-heritage-loop', name:'Castle Coast Run', city:'Cape Coast', start:{x:-520,z:460},
    checkpoints:[{x:-390,z:460},{x:-390,z:590},{x:-650,z:590},{x:-650,z:330},{x:-520,z:330},{x:-520,z:460}],entryFee:130,reward:1350,timeLimitSeconds:190 },
  { id:'takoradi-coastline-run', name:'Western Port Coastline', city:'Takoradi', start:{x:-760,z:292},
    checkpoints:[{x:-630,z:292},{x:-630,z:422},{x:-890,z:422},{x:-890,z:162},{x:-760,z:162},{x:-760,z:292}],entryFee:160,reward:1650,timeLimitSeconds:205 },
  { id:'tamale-northern-dash', name:'Northern Market Dash', city:'Tamale', start:{x:160,z:690},
    checkpoints:[{x:290,z:690},{x:290,z:820},{x:30,z:820},{x:30,z:560},{x:160,z:560},{x:160,z:690}],entryFee:110,reward:1300,timeLimitSeconds:190 },
] as const;
export function isValidStreetRaceRoute(route: StreetRaceRoute): boolean {
  return Boolean(
    route &&
    typeof route.id === 'string' && route.id.trim() &&
    typeof route.name === 'string' && route.name.trim() &&
    typeof route.city === 'string' && route.city.trim() &&
    Number.isFinite(route.start?.x) && Number.isFinite(route.start?.z) &&
    Array.isArray(route.checkpoints) && route.checkpoints.length > 0 &&
    route.checkpoints.every((point) => Number.isFinite(point?.x) && Number.isFinite(point?.z)) &&
    Number.isFinite(route.entryFee) && route.entryFee >= 0 &&
    Number.isFinite(route.reward) && route.reward >= 0 &&
    Number.isFinite(route.timeLimitSeconds) && route.timeLimitSeconds > 0
  );
}
export function findNearbyStreetRace(position:WorldPoint,radius=26,routes:readonly StreetRaceRoute[]=GHANA_STREET_RACES):NearbyStreetRace|null {
  if(!Number.isFinite(position.x)||!Number.isFinite(position.z)||!Number.isFinite(radius)||radius<0)return null;
  let nearest:NearbyStreetRace|null=null;
  for(const route of routes){if(!isValidStreetRaceRoute(route))continue;const distance=Math.hypot(position.x-route.start.x,position.z-route.start.z);if(Number.isFinite(distance)&&distance<=radius&&(!nearest||distance<nearest.distance))nearest={route,distance};}
  return nearest;
}
export function getStreetRaceCheckpointProgress(index:number,count:number):{nextIndex:number;complete:boolean}{
  const total=Number.isFinite(count)?Math.max(0,Math.floor(count)):0;
  const current=Number.isFinite(index)?Math.max(0,Math.floor(index)):0;
  const nextIndex=Math.min(total,current+1);
  return {nextIndex,complete:total>0&&nextIndex>=total};
}
export function getStreetRacePayout(route:StreetRaceRoute,remainingSeconds:number):number{
  const safeTime=Number.isFinite(remainingSeconds)?Math.max(0,remainingSeconds):0;
  const safeReward=Number.isFinite(route?.reward)?Math.max(0,Math.floor(route.reward)):0;
  return safeReward+Math.min(500,Math.floor(safeTime/10)*25);
}

export type StreetRaceRecordBook = Record<string, number>;

export function sanitizeStreetRaceRecords(value: unknown): StreetRaceRecordBook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const validIds = new Set(GHANA_STREET_RACES.map((route) => route.id));
  const records: StreetRaceRecordBook = {};
  for (const [id, rawTime] of Object.entries(source)) {
    if (!validIds.has(id) || typeof rawTime !== 'number' || !Number.isFinite(rawTime) || rawTime <= 0 || rawTime > 3600) continue;
    records[id] = Math.round(rawTime * 10) / 10;
  }
  return records;
}

export interface StreetRaceRecordUpdate {
  records: StreetRaceRecordBook;
  isNewRecord: boolean;
  previousBest: number | null;
  newBest: number;
}

export function updateStreetRaceRecord(
  previous: unknown,
  routeId: string,
  elapsedSeconds: number,
): StreetRaceRecordUpdate {
  const records = sanitizeStreetRaceRecords(previous);
  const newBest = Number.isFinite(elapsedSeconds)
    ? Math.max(0.1, Math.round(Math.max(0, elapsedSeconds) * 10) / 10)
    : 3600;
  const previousBest = records[routeId] ?? null;
  const isNewRecord = previousBest === null || newBest < previousBest;
  if (GHANA_STREET_RACES.some((route) => route.id === routeId) && isNewRecord) records[routeId] = newBest;
  return { records, isNewRecord, previousBest, newBest };
}

export function formatStreetRaceTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = (safeSeconds - minutes * 60).toFixed(1).padStart(4, '0');
  return minutes + ':' + remainder;
}
