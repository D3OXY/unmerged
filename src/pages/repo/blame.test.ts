import { describe, expect, it } from 'vitest';
import { blameByLine } from './blame';
import type { BlameRange } from './query';

const range = (startingLine: number, endingLine: number, oid: string): BlameRange => ({
  startingLine,
  endingLine,
  age: 1,
  commit: { oid, abbreviatedOid: oid, messageHeadline: oid, committedDate: '2026-12-01T00:00:00Z', author: null },
});
/** Each run as [start, rows, commit or '-'], in line order. */
const runs = (ranges: BlameRange[], shown: number) => [...blameByLine(ranges, shown)].map(([start, run]) => [start, run.rows, run.range?.commit.oid ?? '-']);

describe('blameByLine', () => {
  it('gives each range a run, and merges neighbouring ranges of one commit', () => {
    expect(runs([range(4, 5, 'b'), range(1, 2, 'a'), range(3, 3, 'a')], 5)).toEqual([
      [1, 3, 'a'],
      [4, 2, 'b'],
    ]);
  });

  it('puts lines no range covers in runs without a commit, so every line has a cell', () => {
    expect(runs([range(3, 4, 'a')], 6)).toEqual([
      [1, 2, '-'],
      [3, 2, 'a'],
      [5, 2, '-'],
    ]);
    expect(runs([], 3)).toEqual([[1, 3, '-']]);
  });

  it('stops at the lines shown, and lets no ranges overlap', () => {
    expect(runs([range(1, 4, 'a'), range(3, 9, 'b')], 6)).toEqual([
      [1, 4, 'a'],
      [5, 2, 'b'],
    ]);
  });
});
