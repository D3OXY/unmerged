import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shell, PageHeader } from '@/app/Shell';
import type { ProfileTab } from '@/lib/routes';
import { useTitle } from '@/lib/useTitle';
import { Avatar, Skeleton } from '@/ui/primitives';
import { ProfileTabs } from './ProfileTabs';
import { profileHeadQuery } from './queries';

const TAB_TITLES: Record<Exclude<ProfileTab, 'overview'>, string> = {
  repositories: 'Repositories',
  achievements: 'Achievements',
  followers: 'Followers',
  following: 'Following',
  stars: 'Stars',
};

/** Frame for a profile's sub-pages (everything but the overview): who it is, and tabs between views. */
export function ProfileFrame({ login, tab, children }: { login: string; tab: keyof typeof TAB_TITLES; children: ReactNode }) {
  const { data: user } = useQuery(profileHeadQuery(login));
  const title = TAB_TITLES[tab];
  const base = `/${user?.login ?? login}`;

  useTitle(`${title} · ${user?.login ?? login}`);

  // Not a user: an organization, whose lists live under /orgs/ (GitHub redirects these tabs for orgs too).
  useEffect(() => {
    if (user === null) location.replace(tab === 'repositories' ? `/orgs/${login}/repositories` : `/${login}`);
  }, [user, login, tab]);

  return (
    <Shell active={user?.isViewer ? 'profile' : undefined}>
      <PageHeader crumbs={[{ label: 'People' }, { label: user?.login ?? login, href: base }, { label: title }]} />
      <div className="mx-auto max-w-[1080px] px-6 pb-8">
        <div className="flex items-center gap-3 pt-8 pb-5">
          {user ? <Avatar src={user.avatarUrl} size={40} /> : <Skeleton className="size-10 rounded-full" />}
          <div className="min-w-0">
            <a href={base} className="block truncate text-[18px] font-semibold tracking-tight hover:underline">
              {user?.name ?? user?.login ?? login}
            </a>
            <div className="text-[12.5px] text-muted">@{user?.login ?? login}</div>
          </div>
        </div>

        <ProfileTabs login={login} user={user} tab={tab} />

        {children}
      </div>
    </Shell>
  );
}
