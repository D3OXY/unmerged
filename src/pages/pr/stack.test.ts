import { describe, expect, it } from 'vitest';
import { asksAbove, STACK_DEPTH, stackBelow, stackOf, type StackBase, type StackPr } from './stack';

/** A chain of PRs below, nearest first: each is based on the next one's head branch; the last on `bottomBase`. */
function chain(numbers: number[], bottomBase: string, cut = false): StackBase {
  const build = (i: number): StackBase => {
    if (i === numbers.length) return { associatedPullRequests: { nodes: [] } };
    const pr: StackPr = { number: numbers[i]!, title: `PR ${numbers[i]}`, url: `u${numbers[i]}`, isDraft: false, baseRefName: i === numbers.length - 1 ? bottomBase : `b${numbers[i + 1]}` };
    // The deepest level asked for comes without `baseRef`.
    if (!(cut && i === numbers.length - 1)) pr.baseRef = build(i + 1);
    return { associatedPullRequests: { nodes: [pr] } };
  };
  return build(0);
}
const above = (...numbers: number[]) => ({ totalCount: numbers.length, nodes: numbers.map((n) => ({ number: n, title: `PR ${n}`, url: `u${n}`, isDraft: false })) });
const numbersOf = (stack: ReturnType<typeof stackOf>) => stack && { below: stack.below.map((pr) => pr.number), more: stack.more, above: stack.above.map((pr) => pr.number) };

describe('stackOf', () => {
  it('lists the PRs below, bottom first, and the PRs above', () => {
    const stack = stackOf({ baseRefName: 'b11', baseRef: chain([11, 10], 'main') }, 'main', above(13));
    expect(numbersOf(stack)).toEqual({ below: [10, 11], more: false, above: [13] });
  });

  it('says more lie below when the chain reaches the deepest level asked for', () => {
    expect(numbersOf(stackOf({ baseRefName: 'b11', baseRef: chain([11, 10], 'b9', true) }, 'main', undefined))).toEqual({ below: [10, 11], more: true, above: [] });
  });

  it('is none for a PR on the default branch with nothing above, even if some PR has the default branch as its head', () => {
    expect(stackOf({ baseRefName: 'main', baseRef: chain([5], 'release') }, 'main', above())).toBeNull();
  });

  it('counts the PRs above that the request left out', () => {
    expect(stackOf({ baseRefName: 'main', baseRef: null }, 'main', { ...above(1, 2), totalCount: 7 })?.hiddenAbove).toBe(5);
  });
});

describe('asksAbove', () => {
  const pr = { state: 'OPEN', isCrossRepository: false, headRefName: 'feature' };

  it('asks for an open PR whose head is a branch of this repository, other than the default branch', () => {
    expect(asksAbove(pr, 'main')).toBe(true);
    expect(asksAbove({ ...pr, state: 'MERGED' }, 'main')).toBe(false);
    expect(asksAbove({ ...pr, isCrossRepository: true }, 'main')).toBe(false);
    expect(asksAbove({ ...pr, headRefName: 'main' }, 'main')).toBe(false);
    expect(asksAbove(pr, undefined)).toBe(false);
  });
});

describe('stackBelow', () => {
  it('nests one open PR per level, as deep as asked', () => {
    expect(stackBelow(STACK_DEPTH).match(/associatedPullRequests\(states: OPEN, first: 1\)/g)).toHaveLength(STACK_DEPTH);
  });
});
