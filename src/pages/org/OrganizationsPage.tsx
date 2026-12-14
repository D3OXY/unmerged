import { useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, BrowserIcon, Settings02Icon } from '@hugeicons/core-free-icons';
import { Shell, PageHeader } from '@/app/Shell';
import { openClassic } from '@/lib/classic';
import { useTitle } from '@/lib/useTitle';
import { Avatar, Empty, Panel, Pill, Skeleton } from '@/ui/primitives';
import { viewerOrgsQuery, type Membership } from './queries';

/**
 * Your organizations (/settings/organizations): each with your role, and its settings when you own it. Leaving
 * one and turning the account into an organization need more than the token's scopes, so they stay on GitHub's page.
 */
export function OrganizationsPage() {
  const { data: orgs, error } = useQuery(viewerOrgsQuery());

  useTitle('Organizations');

  return (
    <Shell>
      <PageHeader crumbs={[{ label: 'Settings', href: '/settings/profile' }, { label: 'Organizations' }]} />
      <div className="mx-auto max-w-[880px] px-6 pb-8">
        <div className="flex items-center gap-3 pt-8 pb-5">
          <h1 className="text-[18px] font-semibold tracking-tight">Organizations</h1>
          <a
            href="/account/organizations/new"
            className="ml-auto flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg hover:brightness-110"
          >
            <HugeiconsIcon icon={Add01Icon} className="size-4" />
            New organization
          </a>
        </div>

        {error ? (
          <p className="py-10 text-danger">{error.message}</p>
        ) : !orgs ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : (
          <Panel className="animate-enter overflow-hidden">
            {orgs.length === 0 && <Empty>You are not a member of an organization.</Empty>}
            {orgs.map((org) => (
              <OrgRow key={org.id} org={org} />
            ))}
          </Panel>
        )}

        <div className="mt-4 flex items-center gap-3 text-[12.5px] text-muted">
          <span>To leave an organization or turn your account into one, use GitHub's page.</span>
          <button
            type="button"
            onClick={openClassic}
            className="ml-auto flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-subtle hover:bg-hover hover:text-fg"
          >
            <HugeiconsIcon icon={BrowserIcon} className="size-3.5" />
            Classic
          </button>
        </div>
      </div>
    </Shell>
  );
}

/** One organization: its name links to its profile; an owner also gets its settings. Privacy blurs the name and logo. */
function OrgRow({ org }: { org: Membership }) {
  return (
    <div className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
      <a href={`/${org.login}`} data-row data-private="orgs" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus:outline-none focus-visible:bg-hover">
        <Avatar src={org.avatarUrl} size={32} square />
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium">{org.name ?? org.login}</div>
          {org.name && <div className="truncate text-[12.5px] text-muted">{org.login}</div>}
        </div>
      </a>
      <Pill>{org.viewerCanAdminister ? 'Owner' : 'Member'}</Pill>
      {org.viewerCanAdminister && (
        <a
          href={`/organizations/${org.login}/settings/profile`}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-[12px] font-medium hover:border-line-strong hover:bg-hover"
        >
          <HugeiconsIcon icon={Settings02Icon} className="size-3.5" />
          Settings
        </a>
      )}
    </div>
  );
}
