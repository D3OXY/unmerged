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
  vi.stubGlobal('document', { startViewTransition, documentElement: document.documentElement });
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

it('slides the panel on open and close but switches rows immediately', async () => {
  const open = followLink('https://github.com/pulls?peek=demo/repo/pull/1', true);
  expect(document.documentElement.dataset.uTransition).toBe('panel');
  await open;
  followLink('https://github.com/pulls?peek=demo/repo/pull/2', true);
  expect(location.search).toContain('pull/2');
  const close = followLink('https://github.com/pulls', true);
  expect(document.documentElement.dataset.uTransition).toBe('panel');
  await close;
  expect(location.search).toBe('');
  expect(startViewTransition).toHaveBeenCalledTimes(2);
  expect(document.documentElement.dataset.uTransition).toBeUndefined();
});

it('moves the tab underline for a tab click inside an open panel', async () => {
  history.replaceState(null, '', '/pulls?peek=demo/repo/pull/1');
  const change = followLink('https://github.com/pulls?peek=demo/repo/pull/1/files', true, true);
  expect(document.documentElement.dataset.uTransition).toBe('tab');
  await change;
  expect(location.search).toContain('/files');
});

it('keeps hash changes and keyboard navigation synchronous', () => {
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
  vi.stubGlobal('document', { documentElement: document.documentElement });
  followLink('https://github.com/notifications', true);
  expect(location.pathname).toBe('/notifications');
});
