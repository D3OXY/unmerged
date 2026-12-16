import { useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { Award01Icon, Book02Icon, BookOpen01Icon, StarIcon, UserGroupIcon, UserIcon } from '@hugeicons/core-free-icons';
import { achievementsQuery } from '@/github/achievements';
import type { ProfileTab } from '@/lib/routes';
import { Tab, TabBar } from '@/ui/Tabs';
import type { ProfileHead } from './queries';

export function ProfileTabs({ login, user, tab }: { login: string; user: ProfileHead | null | undefined; tab: ProfileTab }) {
  const achievements = useQuery(achievementsQuery(login));
  const base = `/${user?.login ?? login}`;

  return (
    <TabBar className="@max-[900px]:[&>a]:px-1.5 @max-[900px]:[&>a]:gap-1">
      <Tab href={base} active={tab === 'overview'} icon={<HugeiconsIcon icon={BookOpen01Icon} />} label="Overview" />
      <Tab href={`${base}?tab=repositories`} active={tab === 'repositories'} icon={<HugeiconsIcon icon={Book02Icon} />} label="Repositories" count={user?.repositories?.totalCount} />
      <Tab href={`${base}?tab=achievements`} active={tab === 'achievements'} icon={<HugeiconsIcon icon={Award01Icon} />} label="Achievements" count={achievements.data?.length} />
      <Tab href={`${base}?tab=followers`} active={tab === 'followers'} icon={<HugeiconsIcon icon={UserGroupIcon} />} label="Followers" count={user?.followers.totalCount} />
      <Tab href={`${base}?tab=following`} active={tab === 'following'} icon={<HugeiconsIcon icon={UserIcon} />} label="Following" count={user?.following.totalCount} />
      <Tab href={`${base}?tab=stars`} active={tab === 'stars'} icon={<HugeiconsIcon icon={StarIcon} />} label="Stars" count={user?.starredRepositories.totalCount} />
    </TabBar>
  );
}
