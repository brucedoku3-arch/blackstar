export interface SavedPlayerPosition { x: number; z: number; }

/** Validate and clamp persisted world coordinates before applying them to physics. */
export function sanitizeSavedPlayerPosition(value: unknown, worldLimit = 860): SavedPlayerPosition | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!Number.isFinite(worldLimit) || worldLimit <= 0) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.x !== 'number' || typeof candidate.z !== 'number') return null;
  if (!Number.isFinite(candidate.x) || !Number.isFinite(candidate.z)) return null;
  return {
    x: Math.max(-worldLimit, Math.min(worldLimit, candidate.x)),
    z: Math.max(-worldLimit, Math.min(worldLimit, candidate.z)),
  };
}
