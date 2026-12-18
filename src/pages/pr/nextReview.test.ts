import { describe, expect, it } from 'vitest';
import { nextRow } from './nextReview';

// After a review in a list's side panel, the toast opens the list's next row that the viewer isn't done with.
describe('nextRow', () => {
  const rows = ['a', 'b', 'c', 'd'];

  it('is the row after the one reviewed, skipping rows already done', () => {
    expect(nextRow(rows, 'a', new Set())).toBe('b');
    expect(nextRow(rows, 'a', new Set(['a', 'b']))).toBe('c');
  });

  it('is none after the last row, or for a pull request not in the list', () => {
    expect(nextRow(rows, 'd', new Set())).toBeUndefined();
    expect(nextRow(rows, 'x', new Set())).toBeUndefined();
  });
});
