import type { Experience } from '@/data/cv';
import { monthsBetween } from './dates';

export interface TimelineSegment {
  /** Months from this role's start to the next segment's start (or to `now` for the last). */
  weight: number;
  org: string;
  role: string;
  startYear: number;
  isNow: boolean;
  /** Tooltip, e.g. "Web developer at Orange Studio, 2011-04 to 2013-05". */
  title: string;
}

const byStart = (a: Experience, b: Experience): number => a.start.localeCompare(b.start);

/** The home page's career strip: roles marked `timeline`, oldest first. */
export function buildTimeline(experience: readonly Experience[], now: Date): TimelineSegment[] {
  const entries = experience.filter((entry) => entry.timeline).sort(byStart);
  return entries.map((entry, index) => {
    const next = entries[index + 1];
    return {
      // A segment always gets some width, even when it started this month.
      weight: Math.max(1, monthsBetween(entry.start, next ? next.start : now)),
      org: entry.short?.org ?? entry.org,
      role: entry.short?.role ?? entry.role,
      startYear: Number(entry.start.slice(0, 4)),
      isNow: entry.end === null,
      title: `${entry.role} at ${entry.org}, ${entry.start} to ${entry.end ?? 'now'}`,
    };
  });
}

/** The current role: the newest one without an end date, or else the newest one. */
export function currentRole(experience: readonly Experience[]): Experience {
  const newestFirst = [...experience].sort(byStart).reverse();
  const current = newestFirst.find((entry) => entry.end === null) ?? newestFirst[0];
  if (!current) throw new Error('The CV has no experience entries');
  return current;
}

/** Start of the earliest role in the unbroken run of roles at the current role's org. */
export function orgSince(experience: readonly Experience[]): string {
  const current = currentRole(experience);
  const newestFirst = [...experience].sort(byStart).reverse();
  let since = current.start;
  for (const entry of newestFirst.slice(newestFirst.indexOf(current) + 1)) {
    if (entry.org !== current.org) break;
    since = entry.start;
  }
  return since;
}
