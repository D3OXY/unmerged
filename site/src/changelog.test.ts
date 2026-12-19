import { expect, it } from 'vitest';
import { parseChangelog } from './changelog';

it('keeps release order, groups changes by area and preserves the first release introduction', () => {
  const releases = parseChangelog(`# unmerged

## 0.1.1 (2026-10-20)

### Patch Changes

- [New][Pull requests] Open a review.
- [Improved][Speed] Load lists sooner.
- [Fixed][Pull requests] Keep the draft.

## 0.1.0 (2026-10-18)

The first release.

- [New][Home] See recent repositories.
`);
  expect(releases.map(({ version, date, intro }) => ({ version, date, intro }))).toEqual([
    { version: '0.1.1', date: '2026-10-20', intro: '' },
    { version: '0.1.0', date: '2026-10-18', intro: 'The first release.' },
  ]);
  expect(releases[0]?.areas.get('Pull requests')).toEqual([
    { kind: 'New', area: 'Pull requests', summary: 'Open a review.' },
    { kind: 'Fixed', area: 'Pull requests', summary: 'Keep the draft.' },
  ]);
});

it('rejects a change that would lose its label', () => {
  expect(() => parseChangelog('## 0.1.1 (2026-10-20)\n- [New] No area.')).toThrow(/Invalid change/);
});
