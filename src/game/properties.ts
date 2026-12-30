export interface GhanaBusiness {
  id: string; name: string; city: string; x: number; z: number; purchasePrice: number; dailyIncome: number;
}
export const GHANA_BUSINESSES: readonly GhanaBusiness[] = [
  { id: 'makola-provisions', name: 'Makola Provisions', city: 'Accra', x: 19, z: 18, purchasePrice: 4500, dailyIncome: 260 },
  { id: 'tema-haulage-yard', name: 'Tema Haulage Yard', city: 'Tema', x: 276, z: 102, purchasePrice: 9000, dailyIncome: 520 },
  { id: 'kumasi-kejetia-outlet', name: 'Kejetia Trading Outlet', city: 'Kumasi', x: -498, z: -226, purchasePrice: 7500, dailyIncome: 430 },
  { id: 'koforidua-guest-house', name: 'Eastern Guest House', city: 'Koforidua', x: 542, z: -226, purchasePrice: 6500, dailyIncome: 370 },
  { id: 'cape-coast-fish-market', name: 'Cape Coast Fish Market', city: 'Cape Coast', x: -498, z: 484, purchasePrice: 8000, dailyIncome: 460 },
  { id: 'takoradi-freight-yard', name: 'Takoradi Freight Yard', city: 'Takoradi', x: -738, z: 316, purchasePrice: 12000, dailyIncome: 700 },
  { id: 'tamale-grain-depot', name: 'Tamale Grain Depot', city: 'Tamale', x: 182, z: 714, purchasePrice: 7000, dailyIncome: 400 },
] as const;
export const MAX_BUSINESS_LEVEL = 3;
/** Economy time is capped at a generous 100 in-game years to keep corrupted saves finite. */
export const MAX_BUSINESS_WORLD_HOURS = 24 * 365 * 100;
export interface BusinessPayout { currentDay: number; daysDue: number; amount: number; }
export function getBusinessIncomeAtLevel(business: GhanaBusiness, level: number): number {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.min(MAX_BUSINESS_LEVEL, Math.floor(level))) : 1;
  return Math.round(business.dailyIncome * (1 + (safeLevel - 1) * 0.5));
}
export function getBusinessUpgradeCost(business: GhanaBusiness, currentLevel: number): number | null {
  if (!Number.isFinite(currentLevel) || currentLevel < 1 || currentLevel >= MAX_BUSINESS_LEVEL) return null;
  return Math.round(business.purchasePrice * (currentLevel === 1 ? 0.55 : 0.9));
}
export function sanitizeBusinessLevels(value: unknown, ownedIds: ReadonlySet<string>): Map<string, number> {
  const result = new Map<string, number>();
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  for (const id of ownedIds) {
    const raw = source[id];
    const level = Number.isFinite(raw) ? Math.floor(raw as number) : 1;
    result.set(id, Math.max(1, Math.min(MAX_BUSINESS_LEVEL, level)));
  }
  return result;
}
export function findNearestBusiness(position: {x:number;z:number}, radius=10, businesses: readonly GhanaBusiness[]=GHANA_BUSINESSES) {
  if (!Number.isFinite(position.x)||!Number.isFinite(position.z)||!Number.isFinite(radius)||radius<0) return null;
  let nearest: {business:GhanaBusiness;distance:number}|null=null;
  for (const business of businesses) {
    const distance=Math.hypot(position.x-business.x,position.z-business.z);
    if(distance<=radius&&(!nearest||distance<nearest.distance)) nearest={business,distance};
  }
  return nearest;
}
export function sanitizeOwnedBusinesses(value: unknown): Set<string> {
  if(!Array.isArray(value)) return new Set();
  const valid=new Set(GHANA_BUSINESSES.map(b=>b.id));
  return new Set(value.filter((id):id is string=>typeof id==='string'&&valid.has(id)));
}
export function getDailyBusinessIncome(
  ownedIds: ReadonlySet<string>|readonly string[],
  levels: ReadonlyMap<string, number> = new Map(),
): number {
  const owned=ownedIds instanceof Set?ownedIds:new Set(ownedIds);
  return GHANA_BUSINESSES.reduce((sum,b)=>sum+(owned.has(b.id)?getBusinessIncomeAtLevel(b,levels.get(b.id)??1):0),0);
}
/** Clamp persisted economy time before it can overflow payout calculations. */
export function sanitizeBusinessWorldHours(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_BUSINESS_WORLD_HOURS, value))
    : 0;
}

export function getBusinessPayout(totalGameHours:number,paidThroughDay:number,dailyIncome:number):BusinessPayout {
  const hours=sanitizeBusinessWorldHours(totalGameHours);
  const currentDay=Math.floor(hours/24);
  const paid=Number.isFinite(paidThroughDay)
    ? Math.max(0, Math.min(currentDay, Math.floor(paidThroughDay)))
    : 0;
  // No valid ownership/upgrade combination can exceed this game's full-fleet income.
  const maxDailyIncome=getDailyBusinessIncome(GHANA_BUSINESSES.map((business)=>business.id),
    new Map(GHANA_BUSINESSES.map((business)=>[business.id,MAX_BUSINESS_LEVEL])));
  const income=Number.isFinite(dailyIncome)
    ? Math.max(0, Math.min(maxDailyIncome, Math.floor(dailyIncome)))
    : 0;
  const daysDue=Math.max(0,currentDay-paid);
  return {currentDay,daysDue,amount:daysDue*income};
}
