import { describe, expect, it } from 'vitest';
import { byDueDate, issuesWith, type Milestone } from './query';

const milestone = (title: string, dueOn: string | null): Milestone => ({ id: title, number: 1, title, description: null, dueOn, closedAt: null, progressPercentage: 0 });

describe('byDueDate', () => {
  it('puts the nearest due date first and milestones without one last, by title (GitHub’s API puts those first)', () => {
    const sorted = byDueDate([milestone('Backlog', null), milestone('1.2', '2026-12-28T00:00:00Z'), milestone('Alpha', null), milestone('1.1', '2026-12-21T00:00:00Z')]);
    expect(sorted.map((m) => m.title)).toEqual(['1.1', '1.2', 'Alpha', 'Backlog']);
  });
});

describe('issuesWith', () => {
  it('opens the repo’s issue list for a label or milestone, quoted so names with spaces work', () => {
    expect(issuesWith('o/r', 'label', 'good first issue')).toBe(`/o/r/issues?q=${encodeURIComponent('is:open label:"good first issue"')}`);
    expect(issuesWith('o/r', 'milestone', 'v1.0', 'closed')).toBe(`/o/r/issues?q=${encodeURIComponent('is:closed milestone:"v1.0"')}`);
  });
});
