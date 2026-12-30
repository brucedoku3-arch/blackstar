export interface TaxiFareDestination {
  x: number;
  z: number;
  label: string;
}

export interface TaxiFareChoice extends TaxiFareDestination {
  distance: number;
}

export const TAXI_FARE_DESTINATIONS: readonly TaxiFareDestination[] = [
  { x: 68, z: 8, label: 'Osu Oxford Street' },
  { x: -28, z: 103, label: 'Jamestown Lighthouse' },
  { x: 255, z: 76, label: 'Tema Harbour' },
  { x: 520, z: -250, label: 'Koforidua Station' },
  { x: -520, z: -250, label: 'Kumasi Kejetia' },
  { x: -520, z: 460, label: 'Cape Coast Castle Road' },
  { x: -760, z: 292, label: 'Takoradi Harbour' },
  { x: 160, z: 690, label: 'Tamale Market' },
] as const;

export function chooseTaxiFareDestination(
  origin: { x: number; z: number },
  destinations: readonly TaxiFareDestination[] = TAXI_FARE_DESTINATIONS,
  random: () => number = Math.random,
): TaxiFareChoice | null {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.z)) return null;
  const candidates = destinations
    .filter((destination) =>
      destination !== null &&
      Number.isFinite(destination.x) &&
      Number.isFinite(destination.z) &&
      typeof destination.label === 'string' &&
      destination.label.trim().length > 0
    )
    .map((destination) => ({
      ...destination,
      label: destination.label.trim(),
      distance: Math.hypot(origin.x - destination.x, origin.z - destination.z),
    }))
    .filter((destination) => Number.isFinite(destination.distance) && destination.distance > 90)
    .sort((a, b) => a.distance - b.distance);
  if (candidates.length === 0) return null;

  const poolSize = Math.min(3, candidates.length);
  const sampledRoll = random();
  const roll = Number.isFinite(sampledRoll) ? Math.max(0, Math.min(0.999999, sampledRoll)) : 0;
  return candidates[Math.floor(roll * poolSize)];
}

export function getTaxiFareReward(distance: number): number {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  return Math.round(250 + safeDistance * 1.15);
}

export function getTaxiFareTimeLimit(distance: number): number {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  return Math.max(90, Math.min(210, safeDistance / 12 + 55));
}

export const COURIER_DELIVERY_DESTINATIONS: readonly TaxiFareDestination[] = [
  { x: 68, z: 8, label: 'Osu Oxford Street' },
  { x: -28, z: 103, label: 'Jamestown Lighthouse' },
  { x: 255, z: 76, label: 'Tema Harbour' },
  { x: 520, z: -250, label: 'Koforidua Station' },
  { x: -520, z: -250, label: 'Kumasi Kejetia' },
  { x: -520, z: 460, label: 'Cape Coast Castle Road' },
  { x: -760, z: 292, label: 'Takoradi Harbour' },
  { x: 160, z: 690, label: 'Tamale Market' },
] as const;

export function chooseCourierDeliveryDestination(
  origin: { x: number; z: number },
  destinations: readonly TaxiFareDestination[] = COURIER_DELIVERY_DESTINATIONS,
  random: () => number = Math.random,
): TaxiFareChoice | null {
  return chooseTaxiFareDestination(origin, destinations, random);
}

export function getCourierDeliveryReward(distance: number): number {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  return Math.round(400 + safeDistance * 1.45);
}

export function getCourierDeliveryTimeLimit(distance: number): number {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  return Math.max(120, Math.min(300, safeDistance / 9 + 80));
}


/** A timed activity fails at the deadline before any same-frame arrival reward. */
export function isActivityTimerExpired(remainingSeconds: number): boolean {
  return !Number.isFinite(remainingSeconds) || remainingSeconds <= 0;
}
