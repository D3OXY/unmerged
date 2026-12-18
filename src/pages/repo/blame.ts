import type { BlameRange } from './query';

/** A run of lines beside one commit cell: `rows` lines from where it starts. No `range` for lines blame didn't cover. */
export type BlameRun = { range?: BlameRange; rows: number };

/**
 * Where each run starts, for the first `shown` lines: neighbouring ranges of one commit merged into one run, and
 * lines that no range covers (the file moved on between the two requests) in runs of their own. Every line belongs
 * to exactly one run, so the table's columns always line up.
 */
export function blameByLine(ranges: readonly BlameRange[], shown: number) {
  const runs = new Map<number, BlameRun>();
  let next = 1; // the first line not in a run yet
  let last: BlameRun | undefined;
  for (const range of [...ranges].sort((a, b) => a.startingLine - b.startingLine)) {
    const from = Math.max(range.startingLine, next);
    const to = Math.min(range.endingLine, shown);
    if (from > to) continue;
    if (from > next) {
      runs.set(next, { rows: from - next });
      last = undefined;
    }
    if (last?.range?.commit.oid === range.commit.oid) last.rows += to - from + 1;
    else runs.set(from, (last = { range, rows: to - from + 1 }));
    next = to + 1;
  }
  if (next <= shown) runs.set(next, { rows: shown - next + 1 });
  return runs;
}
