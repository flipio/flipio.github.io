import { describe, expect, it } from 'vitest';
import { formatDay, formatYearMonth, monthsBetween } from './dates';

describe('formatYearMonth', () => {
  it('formats a date as YYYY-MM', () => {
    expect(formatYearMonth(new Date('2024-03-15T12:00:00Z'))).toBe('2024-03');
  });

  it('reads the date in UTC', () => {
    expect(formatYearMonth(new Date('2024-03-31T23:30:00Z'))).toBe('2024-03');
    expect(formatYearMonth(new Date('2024-04-01T00:30:00+02:00'))).toBe('2024-03');
  });
});

describe('formatDay', () => {
  it('formats a date as YYYY-MM-DD', () => {
    expect(formatDay(new Date('2016-05-23'))).toBe('2016-05-23');
  });

  it('pads single-digit months and days', () => {
    expect(formatDay(new Date('2014-01-03T00:00:00Z'))).toBe('2014-01-03');
  });
});

describe('monthsBetween', () => {
  it('counts whole months between two YYYY-MM months', () => {
    expect(monthsBetween('2011-04', '2013-05')).toBe(25);
    expect(monthsBetween('2014-05', '2018-09')).toBe(52);
    expect(monthsBetween('2024-03', '2024-03')).toBe(0);
  });

  it('accepts dates, read in UTC', () => {
    expect(monthsBetween('2024-03', new Date('2026-12-06T10:00:00Z'))).toBe(33);
    expect(monthsBetween(new Date('2020-01-31T00:00:00Z'), new Date('2020-02-01T00:00:00Z'))).toBe(1);
  });

  it('is negative when the second month is earlier', () => {
    expect(monthsBetween('2020-03', '2019-12')).toBe(-3);
  });

  it('rejects malformed months', () => {
    expect(() => monthsBetween('2020-3', '2020-04')).toThrow(/YYYY-MM/);
    expect(() => monthsBetween('2020-13', '2020-04')).toThrow(/out of range/);
  });
});
