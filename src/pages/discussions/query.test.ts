import { describe, expect, it } from 'vitest';
import { categoryOf, type DiscussionCategory } from './query';

const category = (slug: string): DiscussionCategory => ({ id: `C-${slug}`, name: slug, slug, emojiHTML: '', description: null, isAnswerable: false });

describe('categoryOf', () => {
  const all = [category('q-a'), category('ideas')];

  it('finds the category a URL names, ignoring case; none for all discussions', () => {
    expect(categoryOf(all, 'Q-A')?.id).toBe('C-q-a');
    expect(categoryOf(all, undefined)).toBeNull();
  });

  it('is null for a slug the repo doesn’t have, or before the categories load', () => {
    expect(categoryOf(all, 'nope')).toBeNull();
    expect(categoryOf(undefined, 'q-a')).toBeNull();
  });
});
