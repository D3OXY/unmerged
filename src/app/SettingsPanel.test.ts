import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { browser } from '#imports';
import * as github from '@/github/client';
import { tokenItem } from '@/lib/settings';
import { SettingsPanel } from './SettingsPanel';

it('keeps the account connected while arrow keys move between Settings tabs', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(browser.runtime, 'getManifest').mockReturnValue({ manifest_version: 3, name: 'Unmerged', version: '1' });
  const user = vi.spyOn(github, 'rest').mockResolvedValue({ login: 'octocat', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' });
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    await tokenItem.setValue('sample');
    await act(() => root.render(createElement(SettingsPanel, { initialPage: 'privacy' })));
    const tab = host.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')!;
    tab.focus();
    await act(() => {
      tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(document.activeElement?.textContent).toBe('General');
    expect(host.querySelector('[role=tabpanel]')?.getAttribute('aria-label')).toBe('General');
    expect(host.querySelector('footer')?.textContent).toContain('octocat');
    expect(user).toHaveBeenCalledTimes(1);
  } finally {
    await act(() => root.unmount());
    host.remove();
    await tokenItem.removeValue();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
