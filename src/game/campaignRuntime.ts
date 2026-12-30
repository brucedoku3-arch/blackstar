export interface CampaignRouteTimerTick {
  remainingSeconds: number;
  started: boolean;
  expired: boolean;
}

/**
 * A campaign checkpoint timer stays dormant until the driver first takes a
 * vehicle. Once started it keeps running even if the player gets out.
 */
export function tickCampaignRouteTimer(
  remainingSeconds: number,
  deltaSeconds: number,
  started: boolean,
  playerInVehicle: boolean,
): CampaignRouteTimerTick {
  const safeRemaining = Number.isFinite(remainingSeconds)
    ? Math.max(0, remainingSeconds)
    : 0;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return { remainingSeconds: safeRemaining, started, expired: safeRemaining <= 0 && started };
  }
  const nextStarted = started || playerInVehicle;
  if (!nextStarted) {
    return { remainingSeconds: safeRemaining, started: false, expired: false };
  }
  const remaining = Math.max(0, safeRemaining - deltaSeconds);
  return { remainingSeconds: remaining, started: nextStarted, expired: remaining <= 0 };
}

export interface CampaignActivityState {
  taxiJobActive: boolean;
  courierJobActive: boolean;
  streetRaceActive: boolean;
  territoryWarActive: boolean;
}

/**
 * Starting the next story mission supersedes optional driving and district
 * activities. Clear their active flags together so they cannot keep awarding
 * rewards or spawning combat during the next campaign chapter.
 */
export function cancelActivitiesForCampaignAdvance(
  state: CampaignActivityState,
): CampaignActivityState {
  return {
    ...state,
    taxiJobActive: false,
    courierJobActive: false,
    streetRaceActive: false,
    territoryWarActive: false,
  };
}


/** Endless mode is a separate run and must never overwrite the story campaign save. */
export function shouldPersistCampaignProfile(phase: string, missionStage: string): boolean {
  return phase !== 'loading' && phase !== 'title' && missionStage !== 'endless';
}


/** Active gameplay should pause when the desktop window loses focus. */
export function shouldPauseGameOnFocusLoss(phase: string): boolean {
  return phase === 'playing';
}
