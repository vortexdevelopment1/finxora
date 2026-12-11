import * as db from '../services/db';

const OFFSET_KEY = 'clock_offset_ms';

export function getClockOffsetMs() {
  return Number(db.get(OFFSET_KEY, 0)) || 0;
}

export function nowMs() {
  return Date.now() + getClockOffsetMs();
}

export function now() {
  return new Date(nowMs());
}

export function nowIso() {
  return now().toISOString();
}

export function advanceClockHours(hours) {
  const next = getClockOffsetMs() + Number(hours) * 60 * 60 * 1000;
  db.set(OFFSET_KEY, next);
  return next;
}

export function advanceClockDays(days) {
  return advanceClockHours(Number(days) * 24);
}

export function resetClock() {
  db.set(OFFSET_KEY, 0);
  return 0;
}
