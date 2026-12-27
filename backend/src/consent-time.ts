// A consent record counts from the server time it was received.
export type Decision = { granted: boolean; decidedAt: Date };
const DAY = 86_400_000;
const wall = (ms: number, timeZone: string) => Date.parse(new Date(ms).toLocaleString('sv-SE', { timeZone }).replace(' ', 'T') + 'Z');

export function validZone(timeZone: string) {
  try { new Intl.DateTimeFormat('en', { timeZone }); return true; } catch { return false; }
}
export const today = (timeZone: string) => new Date(wall(Date.now(), timeZone)).toISOString().slice(0, 10);

function dayStart(date: string, timeZone: string) {
  const utc = Date.parse(`${date}T00:00:00Z`);
  const guess = utc - (wall(utc, timeZone) - utc);
  return utc - (wall(guess, timeZone) - guess);
}
/** history must be sorted by decidedAt ascending. */
export function grantedAt(history: Decision[], ms: number) {
  return history.filter((d) => d.decidedAt.getTime() <= ms).pop()?.granted === true;
}
/** A daily total has no inner timestamps, so consent must cover the day from its first moment. */
export function grantedForDay(history: Decision[], date: string, timeZone: string) {
  const start = dayStart(date, timeZone);
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
  const end = Math.min(dayStart(next, timeZone), Date.now());
  return grantedAt(history, start) && history.every((d) => d.granted || d.decidedAt.getTime() < start || d.decidedAt.getTime() >= end);
}
