// @vitest-environment-options {"url":"https://github.com/pulls"}
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { followLink } from './linkNavigation';

// The browser runs the update after capturing the old page, even if the transition was skipped.
const startViewTransition = vi.fn((update: () => void) => ({
  skipTransition: vi.fn(),
  finished: Promise.resolve().then(update),
}));

beforeEach(() => {
  history.replaceState(null, '', '/pulls');
  vi.stubGlobal('document', { startViewTransition });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('commits only the latest link if another click arrives before capture', async () => {
  const before = history.length;
  const first = followLink('https://github.com/issues', true);
  const second = followLink('https://github.com/notifications', true);
  expect(location.pathname).toBe('/pulls');
  await Promise.all([first, second]);
  expect(history.length).toBe(before + 1);
  expect(location.pathname).toBe('/notifications');
});

it('does not override a history change during capture', async () => {
  const pending = followLink('https://github.com/issues', true);
  history.replaceState(null, '', '/notifications');
  await pending;
  expect(location.pathname).toBe('/notifications');
});

it('keeps side panels, hash changes and keyboard navigation synchronous', () => {
  followLink('https://github.com/pulls?peek=demo/repo/pull/1', true);
  expect(location.search).toContain('peek=');
  followLink('https://github.com/pulls#top', true);
  expect(location.hash).toBe('#top');
  followLink('https://github.com/issues', false);
  expect(location.pathname).toBe('/issues');
  expect(startViewTransition).not.toHaveBeenCalled();
});

it('navigates immediately with reduced motion or without browser support', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  followLink('https://github.com/issues', true);
  expect(location.pathname).toBe('/issues');
  expect(startViewTransition).not.toHaveBeenCalled();

  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', {});
  followLink('https://github.com/notifications', true);
  expect(location.pathname).toBe('/notifications');
});
