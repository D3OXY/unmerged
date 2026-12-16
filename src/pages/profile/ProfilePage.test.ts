import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { viewerKey } from '@/lib/persist';
import { ProfilePage } from './ProfilePage';
import { profileUserQuery } from './queries';

it('links to the viewed user’s repositories before their repository list loads', () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(viewerKey, { login: 'alex', organizations: { nodes: [] } });
  const user = {
    id: '1', login: 'Mia', name: null, avatarUrl: 'https://avatars.githubusercontent.com/mia',
    bio: null, company: null, location: null, websiteUrl: null, pronouns: null, createdAt: '2020-01-01', status: null,
    repositories: { totalCount: 5 }, followers: { totalCount: 0 }, following: { totalCount: 0 },
    starredRepositories: { totalCount: 0 }, sponsors: { totalCount: 0 },
    isViewer: false, viewerIsFollowing: false, viewerCanFollow: true, isFollowingViewer: false, hasSponsorsListing: false,
    isHireable: false, isEmployee: false, isGitHubStar: false, isDeveloperProgramMember: false, isCampusExpert: false, isBountyHunter: false,
    socialAccounts: { nodes: [] }, organizations: { nodes: [] },
  };
  client.setQueryData(profileUserQuery('mia').queryKey, user);
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ProfilePage, { login: 'mia' })));

  expect(host.querySelector('main nav a[aria-current="page"]')?.textContent).toBe('Overview');
  const repositories = host.querySelector('main nav a[href="/Mia?tab=repositories"]');
  expect(repositories?.textContent).toContain('Repositories');
  expect(repositories?.querySelector('span')?.textContent).toBe('5');
});
