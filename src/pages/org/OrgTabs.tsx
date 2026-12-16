import { HugeiconsIcon } from '@hugeicons/react';
import { Book02Icon, BookOpen01Icon, KanbanIcon, PackageIcon, Settings02Icon, UserGroupIcon, UserMultipleIcon } from '@hugeicons/core-free-icons';
import type { OrgTab } from '@/lib/routes';
import { Tab, TabBar } from '@/ui/Tabs';
import type { Org } from './queries';

/** Projects, packages, teams and settings open on GitHub. */
export function OrgTabs({ login, org, tab }: { login: string; org: Org | null | undefined; tab: OrgTab | 'overview' }) {
  return (
    <TabBar className="@max-[840px]:[&>a]:px-1.5">
      <Tab href={`/${login}`} active={tab === 'overview'} icon={<HugeiconsIcon icon={BookOpen01Icon} />} label="Overview" />
      <Tab href={`/orgs/${login}/repositories`} active={tab === 'repositories'} icon={<HugeiconsIcon icon={Book02Icon} />} label="Repositories" count={org?.repositories.totalCount} />
      <Tab href={`/orgs/${login}/projects`} icon={<HugeiconsIcon icon={KanbanIcon} />} label="Projects" />
      <Tab href={`/orgs/${login}/packages`} icon={<HugeiconsIcon icon={PackageIcon} />} label="Packages" />
      {org?.viewerIsAMember && <Tab href={`/orgs/${login}/teams`} icon={<HugeiconsIcon icon={UserMultipleIcon} />} label="Teams" />}
      <Tab href={`/orgs/${login}/people`} active={tab === 'people'} icon={<HugeiconsIcon icon={UserGroupIcon} />} label="People" count={org?.membersWithRole.totalCount} />
      {org?.viewerCanAdminister && <Tab href={`/organizations/${login}/settings/profile`} icon={<HugeiconsIcon icon={Settings02Icon} />} label="Settings" />}
    </TabBar>
  );
}
