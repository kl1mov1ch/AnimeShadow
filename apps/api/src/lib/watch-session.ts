const MSK_OFFSET = 3 * 3_600_000;
const DAY_MS = 86_400_000;

/** The start of today in Moscow (no daylight saving there) — the admin's day everywhere. */
export function moscowDayStart(now = new Date()): Date {
  return new Date(Math.floor((now.getTime() + MSK_OFFSET) / DAY_MS) * DAY_MS - MSK_OFFSET);
}

// Daily boundaries also cover every Monday and the first of every month.
// Round cumulative seconds so sub-second offsets never lose a second.
export function splitWatchDays(start: Date, end: Date) {
  const parts: Array<{ start: Date; end: Date; seconds: number }> = [];
  let taken = 0;
  let cursor = start;
  while (cursor < end) {
    const next = new Date(Math.min(moscowDayStart(cursor).getTime() + DAY_MS, end.getTime()));
    const elapsed = Math.round((next.getTime() - start.getTime()) / 1000);
    if (elapsed > taken) parts.push({ start: cursor, end: next, seconds: elapsed - taken });
    taken = elapsed;
    cursor = next;
  }
  return parts;
}

/** Replays, parallel tabs and a forged start cannot add more than elapsed wall time. */
export function boundedWatchSession(
  input: { startedAt: string; seconds: number },
  previousEnd: Date | null,
  now = new Date(),
) {
  const client = Date.parse(input.startedAt);
  if (!Number.isFinite(client)) return null;
  const start = Math.max(
    client,
    previousEnd?.getTime() ?? 0,
    now.getTime() - 86_400_000,
  );
  // The player reports every minute. Allow timer jitter without crediting
  // a day of viewing from a single delayed heartbeat.
  const seconds = Math.min(75, input.seconds, Math.floor((now.getTime() - start) / 1000));
  return seconds >= 15
    ? { seconds, startedAt: new Date(now.getTime() - seconds * 1000), endedAt: now }
    : null;
}
