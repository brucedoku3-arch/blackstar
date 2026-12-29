export interface StreetRank {
  name: string;
  minimumRespect: number;
  nextRespect: number | null;
  healthBonus: number;
  progress: number;
}

const STREET_RANKS = [
  { name: 'New Face', minimumRespect: 0, healthBonus: 0 },
  { name: 'Known Name', minimumRespect: 25, healthBonus: 5 },
  { name: 'Street Figure', minimumRespect: 70, healthBonus: 10 },
  { name: 'Crew Leader', minimumRespect: 140, healthBonus: 15 },
  { name: 'Black Star', minimumRespect: 240, healthBonus: 20 },
] as const;

/** Reputation progression shared by the campaign save and live HUD. */
export function getStreetRank(respect: number): StreetRank {
  const safeRespect = Number.isFinite(respect) ? Math.max(0, Math.floor(respect)) : 0;
  let index = 0;
  for (let i = 1; i < STREET_RANKS.length; i += 1) {
    if (safeRespect >= STREET_RANKS[i].minimumRespect) index = i;
    else break;
  }
  const current = STREET_RANKS[index];
  const next = STREET_RANKS[index + 1];
  const nextRespect = next?.minimumRespect ?? null;
  const progress = next
    ? Math.max(0, Math.min(100, ((safeRespect - current.minimumRespect) / (next.minimumRespect - current.minimumRespect)) * 100))
    : 100;
  return {
    name: current.name,
    minimumRespect: current.minimumRespect,
    nextRespect,
    healthBonus: current.healthBonus,
    progress,
  };
}
