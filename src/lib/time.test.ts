import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { age } from './time';

describe('age', () => {
  beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2026-12-18T12:00:00Z') }));
  afterEach(() => void vi.useRealTimers());

  it.each([
    ['2026-12-18T11:59:30Z', 'now'],
    ['2026-12-18T11:15:00Z', '45m'],
    ['2026-12-18T07:00:00Z', '5h'],
    ['2026-12-15T12:00:00Z', '3d'],
    ['2026-12-01T12:00:00Z', '2w'],
    ['2026-09-01T12:00:00Z', '3mo'],
    ['2024-12-01T12:00:00Z', '2y'],
  ])('%s is %s', (iso, expected) => {
    expect(age(iso)).toBe(expected);
  });
});
