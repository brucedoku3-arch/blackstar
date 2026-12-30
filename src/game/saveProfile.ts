import type { VehicleKind } from './types';

export interface SavedPlayerPosition { x: number; z: number; }
export interface SavedVehicleProfile extends SavedPlayerPosition {
  kind: VehicleKind; yaw: number; hp: number; tuningLevel: number; poppedTires: number;
}
const VEHICLE_KINDS: readonly VehicleKind[] = ['taxi', 'trotro', 'suv', 'coupe', 'bike', 'bmx', 'police', 'delivery', 'heli', 'plane'];

/** Validate and clamp persisted world coordinates before applying them to physics. */
export function sanitizeSavedPlayerPosition(value: unknown, worldLimit = 860): SavedPlayerPosition | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Number.isFinite(worldLimit) || worldLimit <= 0) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.x !== 'number' || typeof candidate.z !== 'number' || !Number.isFinite(candidate.x) || !Number.isFinite(candidate.z)) return null;
  return { x: Math.max(-worldLimit, Math.min(worldLimit, candidate.x)), z: Math.max(-worldLimit, Math.min(worldLimit, candidate.z)) };
}

/** Reject unknown vehicle classes and clamp all persisted damage/tuning values. */
export function sanitizeSavedVehicleProfile(value: unknown, worldLimit = 860): SavedVehicleProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const position = sanitizeSavedPlayerPosition(candidate, worldLimit);
  if (!position || typeof candidate.kind !== 'string' || !VEHICLE_KINDS.includes(candidate.kind as VehicleKind)) return null;
  if (typeof candidate.yaw !== 'number' || !Number.isFinite(candidate.yaw) || typeof candidate.hp !== 'number' || !Number.isFinite(candidate.hp)) return null;
  const integerInRange = (input: unknown, max: number) => typeof input === 'number' && Number.isFinite(input) ? Math.max(0, Math.min(max, Math.floor(input))) : 0;
  return { ...position, kind: candidate.kind as VehicleKind, yaw: Math.max(-Math.PI * 100, Math.min(Math.PI * 100, candidate.yaw)), hp: Math.max(0, Math.min(10000, candidate.hp)), tuningLevel: integerInRange(candidate.tuningLevel, 3), poppedTires: integerInRange(candidate.poppedTires, 4) };
}

/**
 * Restore the character at the saved on-foot position unless the save was
 * captured while driving. Older saves stored the vehicle position in both
 * fields, so a saved vehicle still gets the historical seat-side offset.
 */
export function getSavedPlayerRestorePosition(
  playerPosition: SavedPlayerPosition | null,
  vehicle: SavedVehicleProfile | null,
  wasDriving: boolean,
  worldLimit = 860,
): SavedPlayerPosition | null {
  if (!Number.isFinite(worldLimit) || worldLimit <= 0) return null;
  const besideVehicle = (savedVehicle: SavedVehicleProfile): SavedPlayerPosition => ({
    // A seat-side exit offset must not place the player outside the playable
    // world when a saved vehicle is parked against the map boundary.
    x: Math.max(-worldLimit, Math.min(worldLimit, savedVehicle.x + Math.cos(savedVehicle.yaw) * 2)),
    z: Math.max(-worldLimit, Math.min(worldLimit, savedVehicle.z - Math.sin(savedVehicle.yaw) * 2)),
  });
  if (wasDriving && vehicle) return besideVehicle(vehicle);
  if (playerPosition) {
    return {
      x: Math.max(-worldLimit, Math.min(worldLimit, playerPosition.x)),
      z: Math.max(-worldLimit, Math.min(worldLimit, playerPosition.z)),
    };
  }
  if (vehicle) return besideVehicle(vehicle);
  return null;
}
