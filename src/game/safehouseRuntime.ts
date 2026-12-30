/**
 * Calculate the world hours elapsed when sleeping until the next 07:00.
 * Sleeping always advances at least one full hour and, when already near
 * morning, rolls over to the following day rather than returning zero.
 */
export function getHoursUntilMorning(clockHours: number, wakeHour = 7): number {
  const now = Number.isFinite(clockHours)
    ? ((clockHours % 24) + 24) % 24
    : 17.5;
  const target = Number.isFinite(wakeHour)
    ? ((wakeHour % 24) + 24) % 24
    : 7;
  let elapsed = (target - now + 24) % 24;
  if (elapsed < 1) elapsed += 24;
  return elapsed;
}
