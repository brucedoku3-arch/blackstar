export type PedestrianThreatKind = 'gunshot' | 'assault' | 'carjack' | 'aimedAt';
export type PedestrianReactionState = 'fleePanic' | 'cower' | 'fightBack' | 'idleChat';
export type PedestrianReactionRole = 'civilian' | 'vendor' | 'gang' | 'cop';

export interface PedestrianThreatResponse {
  state: PedestrianReactionState;
  duration: number;
}

export interface AimVector3 {
  x: number;
  y: number;
  z: number;
}

function finiteSeed(seed: number): number {
  return Number.isFinite(seed) ? Math.abs(Math.trunc(seed * 1000)) : 0;
}

/**
 * A small deterministic decision layer inspired by SanAndreasUnity's PedAI
 * state machine. The caller owns movement, animation and physics; this module
 * only decides which behaviour state should become active.
 */
export function getPedestrianThreatResponse(
  role: PedestrianReactionRole,
  threat: PedestrianThreatKind,
  seed: number,
): PedestrianThreatResponse {
  if (role === 'cop') return { state: 'idleChat', duration: threat === 'carjack' ? 2.8 : 3.2 };

  if (role === 'gang' && threat !== 'carjack') {
    return { state: 'fightBack', duration: 9.5 + (finiteSeed(seed) % 250) / 100 };
  }

  if (threat === 'aimedAt') {
    return { state: role === 'gang' ? 'fightBack' : 'cower', duration: 5.5 + (finiteSeed(seed) % 200) / 100 };
  }

  if (role === 'vendor' && threat !== 'carjack' && finiteSeed(seed) % 100 < 62) {
    return { state: 'cower', duration: 4.8 + (finiteSeed(seed) % 220) / 100 };
  }

  return { state: 'fleePanic', duration: 5.5 + (finiteSeed(seed) % 300) / 100 };
}

/** True when a target falls inside the player's forward aiming cone. */
export function isPedestrianAimedAt(
  origin: AimVector3,
  target: AimVector3,
  direction: AimVector3,
  maxDistance = 30,
  minimumDot = 0.992,
): boolean {
  if (
    !Number.isFinite(origin.x) || !Number.isFinite(origin.y) || !Number.isFinite(origin.z) ||
    !Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z) ||
    !Number.isFinite(direction.x) || !Number.isFinite(direction.y) || !Number.isFinite(direction.z) ||
    !Number.isFinite(maxDistance) || maxDistance < 0 ||
    !Number.isFinite(minimumDot) || minimumDot < -1 || minimumDot > 1
  ) return false;

  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const distance = Math.hypot(dx, dy, dz);
  const directionLength = Math.hypot(direction.x, direction.y, direction.z);
  if (distance <= 0.001 || distance > maxDistance || directionLength <= 0.001) return false;

  const dot = (dx * direction.x + dy * direction.y + dz * direction.z) / (distance * directionLength);
  return dot >= minimumDot;
}
