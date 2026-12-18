import { describe, expect, it } from 'vitest';
import { firstNewItem, hasNewActivity, visitKeyOf, withVisit } from './lastVisit';

const visit = { at: Date.parse('2026-12-10T12:00:00Z') };
type Item = { id: string; at: string; by: string | null };
const momentOf = ({ at, by }: Item) => ({ at, by });
const item = (id: string, at: string, by: string | null = 'ana') => ({ id, at: `2026-12-${at}Z`, by });

describe('firstNewItem', () => {
  const items = [item('old', '09T00:00:00'), item('mine', '11T00:00:00', 'Me'), item('new', '11T01:00:00'), item('later', '12T00:00:00')];

  it('is the first item someone else added after the Last visit', () => {
    expect(firstNewItem(items, momentOf, visit, 'me')?.id).toBe('new');
  });

  it('is none without a Last visit, or before the viewer is known', () => {
    expect(firstNewItem(items, momentOf, null, 'me')).toBeUndefined();
    expect(firstNewItem(items, momentOf, visit, undefined)).toBeUndefined();
  });

  it('is none when nothing came in since', () => {
    expect(firstNewItem([item('old', '09T00:00:00')], momentOf, visit, 'me')).toBeUndefined();
  });

  it('counts an item by a deleted user (no login) as someone else’s', () => {
    expect(firstNewItem([item('ghost', '11T00:00:00', null)], momentOf, visit, 'me')?.id).toBe('ghost');
  });
});

describe('hasNewActivity', () => {
  it('is true only for a row updated after its Last visit', () => {
    expect(hasNewActivity('2026-12-11T00:00:00Z', visit)).toBe(true);
    expect(hasNewActivity('2026-12-09T00:00:00Z', visit)).toBe(false);
    expect(hasNewActivity('2026-12-11T00:00:00Z', undefined)).toBe(false);
  });
});

describe('visitKeyOf', () => {
  it('gives a pull request and an issue of a repo one key format, in lower case', () => {
    expect(visitKeyOf('https://github.com/D3OXY/Unmerged/pull/12')).toBe('d3oxy/unmerged#12');
    expect(visitKeyOf('https://github.com/d3oxy/unmerged/issues/7')).toBe('d3oxy/unmerged#7');
    expect(visitKeyOf('https://github.com/d3oxy/unmerged/pull/12/files')).toBeNull();
  });
});

describe('withVisit', () => {
  const day = 86_400_000;
  const now = Date.parse('2026-12-18T00:00:00Z');

  it('adds the visit, and drops visits older than 90 days', () => {
    expect(withVisit({ old: { at: now - 91 * day }, kept: { at: now - day } }, 'new', { at: now, head: 'abc' }, now)).toEqual({
      new: { at: now, head: 'abc' },
      kept: { at: now - day },
    });
  });

  it('keeps a newer visit from another tab', () => {
    const visits = { a: { at: now } };
    expect(withVisit(visits, 'a', { at: now - day }, now)).toBe(visits);
  });

  it('keeps the newest 2,000', () => {
    const visits = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`k${i}`, { at: now - day - i }]));
    const next = withVisit(visits, 'new', { at: now }, now);
    expect(Object.keys(next)).toHaveLength(2000);
    expect(next.new).toEqual({ at: now });
    expect(next.k1999).toBeUndefined();
  });
});
