import type { WorldPoint } from './worldSimulation';

export interface TerritoryWarSite {
  territory: string;
  district: string;
  city: string;
  x: number;
  z: number;
  reward: number;
}

export const GHANA_TERRITORY_WAR_SITES: readonly TerritoryWarSite[] = [
  { territory: 'Accra', district: 'Old Accra', city: 'Accra', x: -18, z: -18, reward: 1800 },
  { territory: 'Tema Corridor', district: 'Harbour Front', city: 'Tema', x: 255, z: 76, reward: 2200 },
  { territory: 'Eastern Region', district: 'Eastern Hills', city: 'Koforidua', x: 520, z: -250, reward: 1900 },
  { territory: 'Ashanti Region', district: 'Kejetia Market', city: 'Kumasi', x: -520, z: -250, reward: 2300 },
  { territory: 'Central Coast', district: 'Castle Road', city: 'Cape Coast', x: -520, z: 460, reward: 2100 },
  { territory: 'Western Coast', district: 'Port Quarter', city: 'Takoradi', x: -760, z: 292, reward: 2500 },
  { territory: 'Northern Region', district: 'Northern Market', city: 'Tamale', x: 160, z: 690, reward: 2200 },
] as const;

export interface TerritoryWarWave {
  wave: number;
  enemyCount: number;
  enemyHealth: number;
  bossName?: string;
}

export function findNearbyTerritoryWarSite(
  position: WorldPoint,
  radius = 24,
  sites: readonly TerritoryWarSite[] = GHANA_TERRITORY_WAR_SITES,
): TerritoryWarSite | null {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.z) || !Number.isFinite(radius) || radius < 0) {
    return null;
  }
  let nearest: TerritoryWarSite | null = null;
  let nearestDistance = Infinity;
  for (const site of sites) {
    const distance = Math.hypot(position.x - site.x, position.z - site.z);
    if (distance <= radius && distance < nearestDistance) {
      nearest = site;
      nearestDistance = distance;
    }
  }
  return nearest;
}

export function getTerritoryWarWave(wave: number): TerritoryWarWave | null {
  if (wave === 1) return { wave: 1, enemyCount: 5, enemyHealth: 4 };
  if (wave === 2) return { wave: 2, enemyCount: 6, enemyHealth: 5, bossName: 'District Captain' };
  return null;
}

export function getTerritoryWarReward(site: TerritoryWarSite, waveCount: number): number {
  const completedWaves = Number.isFinite(waveCount) ? Math.max(0, Math.min(2, Math.floor(waveCount))) : 0;
  return completedWaves === 2 ? site.reward : 0;
}
