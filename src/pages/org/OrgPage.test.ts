import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { viewerKey } from '@/lib/persist';
import { profileUserQuery } from '@/pages/profile/queries';
import { OwnerPage } from './OrgPage';
import { orgQuery } from './queries';

function overview(viewerCanAdminister: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(viewerKey, { login: 'alex', organizations: { nodes: [] } });
  const org = {
    login: 'acme', name: null, avatarUrl: 'https://avatars.githubusercontent.com/acme',
    description: null, websiteUrl: null, location: null, email: null, twitterUsername: null,
    isVerified: false, hasSponsorsListing: false, viewerIsAMember: true, viewerCanAdminister,
    repositories: { totalCount: 1 }, membersWithRole: { totalCount: 0, nodes: [] },
  };
  client.setQueryData(profileUserQuery(org.login).queryKey, null);
  client.setQueryData(orgQuery(org.login).queryKey, org);
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(OwnerPage, { login: org.login })));
  return host;
}

it('links to the account lists in the sidebar and the organization repositories in its tabs', () => {
  const page = overview(false);
  expect(page.querySelector('aside a[href="/alex?tab=repositories"]')?.textContent).toBe('Repositories');
  expect(page.querySelector('aside a[href="/settings/organizations"]')?.textContent).toBe('Organizations');
  expect(page.querySelector('header a[href="/settings/organizations"]')?.textContent).toBe('Organizations');
  expect(page.querySelector('main nav a[aria-current="page"]')?.textContent).toBe('Overview');
  expect(page.querySelector('main nav a[href="/orgs/acme/repositories"]')).not.toBeNull();
});

it('only shows organization settings to administrators', () => {
  const settings = 'main nav a[href="/organizations/acme/settings/profile"]';
  expect(overview(false).querySelector(settings)).toBeNull();
  expect(overview(true).querySelector(settings)?.textContent).toBe('Settings');
});
