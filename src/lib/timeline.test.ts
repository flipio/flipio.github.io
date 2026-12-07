import { describe, expect, it } from 'vitest';
import { cv, type Experience } from '@/data/cv';
import { buildTimeline, currentRole, orgSince } from './timeline';

const now = new Date('2026-12-06T12:00:00Z');

const role = (start: string, end: string | null, org: string, extra: Partial<Experience> = {}): Experience => ({
  role: `Role at ${org}`,
  org,
  start,
  end,
  text: '',
  highlights: [],
  timeline: true,
  ...extra,
});

describe('buildTimeline', () => {
  const segments = buildTimeline(cv.experience, now);

  it('keeps the roles marked for the timeline, oldest first', () => {
    expect(segments.map((s) => s.org)).toEqual([
      'Orange Studio',
      'Deploy',
      'Seven Bridges',
      'Sysdig',
      'Everseen',
      'Everseen',
    ]);
    expect(segments.map((s) => s.role)).toEqual([
      'Web developer',
      'Developer',
      'Data visualization team lead',
      'Developer',
      'Head of frontend',
      'Senior eng. manager',
    ]);
  });

  it('weighs each segment by the months until the next one starts, and the last until now', () => {
    expect(segments.map((s) => s.weight)).toEqual([25, 12, 52, 18, 48, 33]);
  });

  it('gives start years and marks only the current role as now', () => {
    expect(segments.map((s) => s.startYear)).toEqual([2011, 2013, 2014, 2018, 2020, 2024]);
    expect(segments.map((s) => s.isNow)).toEqual([false, false, false, false, false, true]);
  });

  it('writes the tooltip from the full role, org and dates', () => {
    expect(segments[0]?.title).toBe('Web developer at Orange Studio, 2011-04 to 2013-05');
    expect(segments[1]?.title).toBe('Front-end developer at Deploy Inc., 2013-05 to 2014-05');
    expect(segments[3]?.title).toBe('Software developer at Sysdig, 2018-09 to 2020-02');
    expect(segments[5]?.title).toBe('Senior engineering manager at Everseen, 2024-03 to now');
  });

  it('falls back to the full names, and never gives a segment zero width', () => {
    const [segment] = buildTimeline([role('2026-12', null, 'Acme')], now);
    expect(segment).toMatchObject({ org: 'Acme', role: 'Role at Acme', weight: 1, isNow: true });
  });

  it('sorts by start even when the input is not newest first', () => {
    const result = buildTimeline([role('2010-01', '2012-01', 'B'), role('2012-01', null, 'C'), role('2008-01', '2010-01', 'A')], now);
    expect(result.map((s) => s.org)).toEqual(['A', 'B', 'C']);
    expect(result.map((s) => s.weight)).toEqual([24, 24, 179]);
  });
});

describe('currentRole', () => {
  it('is the role without an end date', () => {
    expect(currentRole(cv.experience)).toMatchObject({ role: 'Senior engineering manager', org: 'Everseen', start: '2024-03' });
  });

  it('is the newest role when every role has ended', () => {
    expect(currentRole([role('2010-01', '2012-01', 'A'), role('2012-01', '2014-01', 'B')]).org).toBe('B');
  });

  it('throws on an empty CV', () => {
    expect(() => currentRole([])).toThrow();
  });
});

describe('orgSince', () => {
  it('is the start of the earliest consecutive role at the current org', () => {
    expect(orgSince(cv.experience)).toBe('2020-03');
  });

  it('stops at the first role at another org', () => {
    const experience = [
      role('2022-01', null, 'A'),
      role('2020-01', '2022-01', 'A'),
      role('2018-01', '2020-01', 'B'),
      role('2016-01', '2018-01', 'A'),
    ];
    expect(orgSince(experience)).toBe('2020-01');
  });

  it('is the current role start when it is the only one at that org', () => {
    expect(orgSince([role('2022-01', null, 'A'), role('2020-01', '2022-01', 'B')])).toBe('2022-01');
  });
});
