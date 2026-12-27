import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { Analytics01Icon, ArrowUpRight01Icon, Book02Icon, Building03Icon, CheckListIcon, CircleDotIcon, ComputerIcon, DashboardSquare01Icon, FilterIcon, GitCommitHorizontalIcon, GitCompareIcon, GitMergeIcon, GitPullRequestIcon, Cancel01Icon, ReloadIcon, Tick02Icon, ViewIcon, Home01Icon, Key01Icon, Mail01Icon, MessageMultiple02Icon, Moon02Icon, Notification03Icon, PaintBoardIcon, PlayIcon, Search01Icon, Settings02Icon, SquareLock02Icon, Sun03Icon, UserIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons';
import { browser } from '#imports';
import { GitHubError, rest } from '@/github/client';
import { cx } from '@/lib/cx';
import { saveToken } from '@/lib/persist';
import { appearanceItem, customThemesItem, DEFAULT_PRIVACY, fontItem, issueSplitItem, isUnpacked, keepFileFiltersItem, nestIssuesItem, NEW_TOKEN_URL, openSettingsPage, privacyItem, repoOverviewItem, repoPulseItem, sidePanelItem, slideToMergeItem, surfacesItem, themeIdItem, TOKEN_HELP_URL, tokenItem, useStorageItem, type Appearance, type Blur, type Font, type KeepFileFilters, type Surface } from '@/lib/settings';
import { findTheme, paletteOf } from '@/lib/theme';
import { Switch } from '@/ui/Switch';
import { viewTransition } from '@/ui/viewTransition';
import { Logo } from './Logo';
import { AppearancePreview, Landscape, ListPreview } from './SettingsPreviews';
import { ThemePicker } from './ThemePicker';

const SURFACES: Record<Surface, { label: string; path: string; icon: ReactNode }> = {
  home: { label: 'Home', path: 'github.com', icon: <HugeiconsIcon icon={Home01Icon} /> },
  profile: { label: 'Profiles & organizations', path: '/:owner', icon: <HugeiconsIcon icon={UserIcon} /> },
  repo: { label: 'Repositories', path: '/:owner/:repo', icon: <HugeiconsIcon icon={Book02Icon} /> },
  work: { label: 'Pull request & issue lists', path: '/pulls, /issues', icon: <HugeiconsIcon icon={CheckListIcon} /> },
  pr: { label: 'Pull requests', path: '…/pull/42', icon: <HugeiconsIcon icon={GitPullRequestIcon} /> },
  issue: { label: 'Issues', path: '…/issues/42', icon: <HugeiconsIcon icon={CircleDotIcon} /> },
  discussion: { label: 'Discussions', path: '…/discussions/42', icon: <HugeiconsIcon icon={MessageMultiple02Icon} /> },
  commit: { label: 'Commits', path: '…/commit/5e7a8f2', icon: <HugeiconsIcon icon={GitCommitHorizontalIcon} /> },
  compare: { label: 'Compare & new pull request', path: '…/compare/main...fix', icon: <HugeiconsIcon icon={GitCompareIcon} /> },
  run: { label: 'Actions', path: '…/actions', icon: <HugeiconsIcon icon={PlayIcon} /> },
  notifications: { label: 'Notifications', path: '/notifications', icon: <HugeiconsIcon icon={Notification03Icon} /> },
  search: { label: 'Search', path: '/search', icon: <HugeiconsIcon icon={Search01Icon} /> },
};

const BLURS: Record<Blur, { label: string; path: string; icon: ReactNode }> = {
  orgs: { label: 'Organizations', path: 'Names and logos in the sidebar and on profiles', icon: <HugeiconsIcon icon={Building03Icon} /> },
  repos: { label: 'Private repository names', path: 'Sidebar, lists, notifications and page headers', icon: <HugeiconsIcon icon={SquareLock02Icon} /> },
  commits: { label: 'Commit messages', path: 'In private repositories', icon: <HugeiconsIcon icon={GitCommitHorizontalIcon} /> },
  titles: { label: 'Pull request & issue titles', path: 'In private repositories', icon: <HugeiconsIcon icon={GitPullRequestIcon} /> },
  emails: { label: 'Email addresses', path: 'On organization profiles', icon: <HugeiconsIcon icon={Mail01Icon} /> },
};

const APPEARANCES: { value: Appearance; label: string; icon: ReactNode }[] = [
  { value: 'auto', label: 'Auto', icon: <HugeiconsIcon icon={ComputerIcon} /> },
  { value: 'light', label: 'Light', icon: <HugeiconsIcon icon={Sun03Icon} /> },
  { value: 'dark', label: 'Dark', icon: <HugeiconsIcon icon={Moon02Icon} /> },
];

const FONTS: { value: Font; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
];

const KEEP_FILE_FILTERS: { value: KeepFileFilters; label: string; detail: string }[] = [
  { value: 'off', label: 'Off', detail: 'Clear filters when the page reloads.' },
  { value: 'url', label: 'URL', detail: "Keep filters in the URL, including shared links." },
  { value: 'all', label: 'Everywhere', detail: 'Use the last filters for all pull requests.' },
];

export type SettingsPage = 'general' | 'appearance' | 'pages' | 'privacy';

const PAGES: { id: SettingsPage; label: string; icon: IconSvgElement }[] = [
  { id: 'general', label: 'General', icon: Settings02Icon },
  { id: 'appearance', label: 'Appearance', icon: PaintBoardIcon },
  { id: 'pages', label: 'Pages', icon: DashboardSquare01Icon },
  { id: 'privacy', label: 'Privacy', icon: ViewOffSlashIcon },
];

/** The dialog, options tab and toolbar popup share the same controls. Only extension pages accept a token. */
export function SettingsPanel({ initialPage = 'general', onClose }: { initialPage?: SettingsPage; onClose?: () => void }) {
  const [page, setPage] = useState(initialPage);
  const token = useStorageItem(tokenItem);
  const account = useAccount(token);
  const [editing, setEditing] = useState(forToken);
  const done = forToken ? closeTab : () => setEditing(false);
  const rejected = account.status === 'rejected';
  const setup = account.status === 'disconnected' || rejected;
  const tokenInput = useRef<HTMLInputElement>(null);
  const showForm = !onGitHub && page === 'general' && (editing || setup);
  const label = PAGES.find((p) => p.id === page)?.label;
  const version = browser.runtime.getManifest().version;

  function manageToken() {
    if (onGitHub) {
      openSettingsPage();
      onClose?.();
    } else if (showForm) {
      tokenInput.current?.focus();
    } else {
      setPage('general');
      setEditing(!setup);
    }
  }

  return (
    <div className="@container h-full bg-panel text-fg">
      <div className="relative flex h-full flex-col @3xl:grid @3xl:grid-cols-[196px_1fr] @3xl:grid-rows-[74px_1fr_auto] @3xl:bg-elevated/60">
        <header className="flex h-[54px] shrink-0 items-center gap-2 px-4 @3xl:h-full @3xl:px-5">
          <Logo size={26} />
          <span className="text-[15px] font-semibold tracking-tight @3xl:hidden">{onClose ? 'Settings' : 'Unmerged'}</span>
          <span className="hidden text-[17px] font-semibold tracking-tight @3xl:block">Settings</span>
          <span className="font-mono text-[11px] text-subtle @3xl:hidden">v{version}</span>
          <div className="ml-auto flex items-center gap-1">
            {isUnpacked() && (
              <button type="button" title="Reload extension" aria-label="Reload extension" onClick={reloadExtension} className="flex size-7 cursor-pointer items-center justify-center rounded-md text-subtle hover:bg-hover hover:text-fg">
                <HugeiconsIcon icon={ReloadIcon} className="size-3.5" />
              </button>
            )}
            {onClose ? (
              <button type="button" aria-label="Close" onClick={onClose} className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg @3xl:absolute @3xl:top-[23px] @3xl:right-7 @3xl:z-10">
                <HugeiconsIcon icon={Cancel01Icon} className="size-4.5" />
              </button>
            ) : location.pathname === '/popup.html' && (
              <button type="button" aria-label="Open settings in a tab" title="Open settings in a tab" onClick={() => browser.runtime.openOptionsPage()} className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg">
                <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-4.5" />
              </button>
            )}
          </div>
        </header>
        <nav role="tablist" aria-label="Settings" className="flex shrink-0 justify-between overflow-x-auto border-b border-line px-3 @3xl:min-h-0 @3xl:flex-col @3xl:justify-start @3xl:gap-1 @3xl:overflow-y-auto @3xl:border-0">
          {PAGES.map(({ id, label, icon }, i) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={page === id}
              tabIndex={page === id ? 0 : -1}
              onClick={(event) => viewTransition(event.detail > 0 && id !== page && 'settings', () => setPage(id))}
              onKeyDown={(event) => {
                const next = event.key === 'ArrowRight' || event.key === 'ArrowDown';
                if (!next && event.key !== 'ArrowLeft' && event.key !== 'ArrowUp') return;
                event.preventDefault();
                const index = (i + (next ? 1 : -1) + PAGES.length) % PAGES.length;
                const tab = event.currentTarget.parentElement?.querySelectorAll('button')[index];
                tab?.focus();
                tab?.click();
              }}
              className={cx(
                'flex h-9 shrink-0 cursor-pointer items-center gap-2.5 border-b-2 px-1 text-[12.5px] font-medium @3xl:rounded-lg @3xl:border-none @3xl:px-3 @3xl:text-[13.5px]',
                page === id ? 'border-accent text-accent dark:text-[color-mix(in_srgb,var(--u-accent-text),white_40%)] @3xl:bg-accent/15' : 'border-transparent text-muted hover:text-fg @3xl:hover:bg-hover',
              )}
            >
              <HugeiconsIcon icon={icon} className="hidden size-[17px] @3xl:block" />
              {label}
            </button>
          ))}
        </nav>
        <div key={page} part="settings-content" role="tabpanel" aria-label={label} className="@container min-h-0 min-w-0 flex-1 scroll-pt-[74px] overflow-y-auto bg-panel px-4 py-4 @3xl:col-start-2 @3xl:row-span-3 @3xl:row-start-1 @3xl:border-l @3xl:border-line @3xl:px-8 @3xl:pt-0">
          <h1 className="sticky top-0 z-1 hidden h-[74px] items-center bg-panel text-[22px] font-semibold tracking-tight @lg:flex">{label}</h1>
          {showForm && (
            <TokenForm
              inputRef={tokenInput}
              problem={rejected ? 'GitHub rejected the saved token.' : undefined}
              onCancel={editing ? done : undefined}
              onDisconnect={token ? () => saveToken('') : undefined}
              onSaved={done}
            />
          )}
          <div>
            {page === 'general' ? <GeneralPage /> : page === 'appearance' ? <AppearancePage /> : page === 'pages' ? <PagesPage /> : <PrivacyPage />}
          </div>
        </div>
        <footer className="shrink-0 bg-elevated/50 @3xl:bg-transparent">
          <Landscape />
          <Account account={account} setup={setup} onClick={manageToken} />
          <div className="hidden h-9 items-center justify-between border-t border-line px-4 text-[11.5px] text-muted @3xl:flex">
            Unmerged <span className="font-mono text-[11px]">v{version}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

function reloadExtension() {
  if (!onGitHub) return browser.runtime.reload();
  browser.runtime.sendMessage('reload');
  // The old script stops when the extension reloads. Give the new one time to start.
  setTimeout(() => location.reload(), 800);
}

function GeneralPage() {
  const slideToMerge = useStorageItem(slideToMergeItem);
  const keepFileFilters = useStorageItem(keepFileFiltersItem);
  const repoOverview = useStorageItem(repoOverviewItem);
  const repoPulse = useStorageItem(repoPulseItem);
  return (
    <>
      <Section title="Lists">
        <div className="grid @lg:grid-cols-3 @lg:gap-3 @lg:pt-1.5">
          <LayoutSwitch item={sidePanelItem} layout="panel" label="Open in side panel" detail="Open pull requests and issues beside the list." />
          <LayoutSwitch item={issueSplitItem} layout="split" label="Split issue lists" detail="Show a compact issue list beside the open issue on wide screens." />
          <LayoutSwitch item={nestIssuesItem} layout="nested" label="Nest sub-issues" detail="Show sub-issues under their parent in GitHub’s order." />
        </div>
      </Section>
      <Section title="Pull requests">
        {slideToMerge !== null && (
          <ToggleRow on={slideToMerge} onClick={() => slideToMergeItem.setValue(!slideToMerge)} icon={<HugeiconsIcon icon={GitMergeIcon} />} label="Slide to merge" path="Merge a ready pull request from any tab." />
        )}
        {keepFileFilters && <FileFilters value={keepFileFilters} />}
      </Section>
      <Section title="Repositories">
        {repoOverview !== null && (
          <ToggleRow on={repoOverview} onClick={() => repoOverviewItem.setValue(!repoOverview)} icon={<HugeiconsIcon icon={Book02Icon} />} label="Overview tab" path="Show the README first and move files to a Files tab." />
        )}
        {repoPulse !== null && (
          <ToggleRow on={repoPulse} onClick={() => repoPulseItem.setValue(!repoPulse)} icon={<HugeiconsIcon icon={Analytics01Icon} />} label="Repo pulse" path="Show the last 12 weeks of activity on the repository page." />
        )}
      </Section>
    </>
  );
}

function LayoutSwitch({ item, layout, label, detail }: { item: typeof sidePanelItem; layout: 'panel' | 'split' | 'nested'; label: string; detail: string }) {
  const on = useStorageItem(item);
  if (on === null) return null;
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-description={detail} title={detail} onClick={() => item.setValue(!on)}
      className={cx(
        'group flex min-h-[45px] cursor-pointer items-center gap-2.5 rounded-lg text-left hover:bg-hover @lg:flex-col @lg:gap-0 @lg:overflow-hidden @lg:rounded-[10px] @lg:border @lg:bg-elevated/50 @lg:hover:bg-elevated',
        on ? 'border-accent/60' : 'border-line hover:border-line-strong',
      )}
    >
      <span className="flex items-center justify-center @lg:h-[102px] @lg:w-full @lg:bg-bg/40">
        <ListPreview layout={layout} />
      </span>
      <span className="flex w-full flex-1 items-center justify-between gap-1 text-[13px] font-medium @lg:min-h-[42px] @lg:border-t @lg:border-line @lg:px-2.5 @lg:text-[12.5px]">
        {label} <Switch on={on} />
      </span>
    </button>
  );
}

function AppearancePage() {
  const appearance = useStorageItem(appearanceItem);
  const themeId = useStorageItem(themeIdItem);
  const custom = useStorageItem(customThemesItem);
  const font = useStorageItem(fontItem);
  if (!appearance || !themeId || !custom || !font) return null;
  const palette = paletteOf(findTheme(themeId, custom));
  return (
    <>
      <Section title={onGitHub ? 'Auto follows GitHub’s appearance setting.' : 'Auto follows GitHub on the site and your system here.'} hint>
        <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-2 @lg:gap-3">
          {APPEARANCES.map(({ value, label, icon }) => (
            <button
              key={value} type="button" role="radio" aria-checked={appearance === value}
              onClick={(event) => viewTransition(event.detail > 0 && appearance !== value && 'theme', () => appearanceItem.setValue(value))}
              className="flex cursor-pointer flex-col overflow-hidden rounded-lg border border-line bg-elevated/60 hover:border-line-strong aria-checked:border-accent"
            >
              <AppearancePreview value={value} palette={palette} />
              <span className="flex h-9 w-full items-center justify-center gap-1.5 text-[12.5px] font-medium @lg:justify-start @lg:px-3 [&>svg]:size-4">
                {icon} {label}
                <Selection selected={appearance === value} />
              </span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Theme">
        <ThemePicker themeId={themeId} custom={custom} />
      </Section>
      <Section title="Font" aside="Code always uses Geist Mono.">
        <div role="radiogroup" aria-label="Font" className="grid grid-cols-3 gap-2 @lg:gap-3">
          {FONTS.map(({ value, label }) => (
            <button
              key={value} type="button" role="radio" aria-checked={font === value}
              onClick={() => fontItem.setValue(value)}
              className="flex min-h-[62px] cursor-pointer flex-col items-center justify-center rounded-lg border border-line bg-elevated/60 text-[13px] font-medium hover:border-line-strong aria-checked:border-accent @lg:flex-row @lg:gap-2.5 @lg:px-3"
            >
              <span data-font={value} className="font-sans text-[22px] leading-tight">Ag</span>
              {label}
              <Selection selected={font === value} />
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

function Selection({ selected }: { selected: boolean }) {
  return (
    <span className={cx('ml-auto hidden size-4 items-center justify-center rounded-full @lg:flex', selected ? 'bg-accent text-accent-fg' : 'border border-line-strong')}>
      {selected && <HugeiconsIcon icon={Tick02Icon} className="size-3" strokeWidth={3} />}
    </span>
  );
}

function PagesPage() {
  const surfaces = useStorageItem(surfacesItem);
  const keys = Object.keys(SURFACES) as Surface[];
  if (!surfaces) return null;
  return (
    <Section title="Choose where to use Unmerged on GitHub." hint aside={`${keys.filter((key) => surfaces[key] !== false).length} of ${keys.length} on`}>
      {keys.map((key) => {
        const on = surfaces[key] !== false;
        return <ToggleRow key={key} on={on} onClick={() => surfacesItem.setValue({ ...surfaces, [key]: !on })} {...SURFACES[key]} surface />;
      })}
    </Section>
  );
}

function PrivacyPage() {
  const privacy = useStorageItem(privacyItem);
  if (!privacy) return null;
  const keys = Object.keys(BLURS) as Blur[];
  const blur = { ...DEFAULT_PRIVACY.blur, ...privacy.blur };
  const hideTitle = privacy.on && blur.titles;
  return (
    <>
      <div className="rounded-xl border border-line bg-elevated/60 px-4 py-2">
        <ToggleRow
          on={privacy.on} onClick={() => privacyItem.setValue({ ...privacy, on: !privacy.on })}
          icon={<HugeiconsIcon icon={ViewOffSlashIcon} />} label="Blur private details" path="Hover over a blurred detail to read it."
        />
      </div>
      <Section title="What to blur" aside={`${keys.filter((key) => blur[key]).length} of ${keys.length} on`}>
        {keys.map((key) => (
          <ToggleRow key={key} on={blur[key]} disabled={!privacy.on} onClick={() => privacyItem.setValue({ ...privacy, blur: { ...blur, [key]: !blur[key] } })} {...BLURS[key]} />
        ))}
      </Section>
      <div className="mt-4 rounded-xl border border-line bg-elevated/60 px-4 py-3 text-[12px] text-muted">
        Private issue preview
        <div className="mt-1 flex items-center gap-2">
          <HugeiconsIcon icon={CircleDotIcon} className="size-4 shrink-0 text-success" />
          <span tabIndex={hideTitle ? 0 : undefined} className={cx('text-[13px] font-medium text-fg', hideTitle && 'blur-[4px] hover:blur-none focus:blur-none')}>Adjust the release schedule</span>
          #126
          {hideTitle && <span className="ml-auto hidden items-center gap-2 @lg:flex"><HugeiconsIcon icon={ViewIcon} className="size-4" /> Hover to reveal</span>}
        </div>
      </div>
    </>
  );
}

function ToggleRow({ on, disabled, onClick, icon, label, path, surface }: {
  on: boolean; disabled?: boolean; onClick: () => void; icon: ReactNode; label: string; path: string; surface?: boolean;
}) {
  return (
    <button
      type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onClick} title={path}
      className={cx(
        'group flex w-full cursor-pointer items-center gap-2.5 text-left hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent @lg:gap-3',
        surface ? 'min-h-[46px]' : 'min-h-10 @lg:min-h-[62px]',
      )}
    >
      <span className="shrink-0 text-muted [&>svg]:size-4 @lg:[&>svg]:size-[18px]">{icon}</span>
      <span className={cx('min-w-0 flex-1 py-1', surface && '@lg:flex @lg:items-center @lg:justify-between @lg:gap-4')}>
        <span className="block shrink-0 text-[13px] font-medium @lg:text-[13.5px]">{label}</span>
        <span className={cx('block text-muted', surface ? 'truncate font-mono text-[11px]' : 'text-[12.5px] @max-lg:sr-only')}>{path}</span>
      </span>
      <Switch on={on} />
    </button>
  );
}

function FileFilters({ value }: { value: KeepFileFilters }) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-2 @lg:min-h-[62px] @lg:gap-3">
      <HugeiconsIcon icon={FilterIcon} className="size-4 text-muted @lg:size-[18px]" />
      <span className="flex-1">
        <span className="block text-[13px] font-medium @lg:text-[13.5px]">Keep file filters</span>
        <span className="block text-[12.5px] text-muted @max-lg:sr-only">{KEEP_FILE_FILTERS.find((o) => o.value === value)?.detail}</span>
      </span>
      <div role="radiogroup" aria-label="Keep file filters" className="flex rounded-lg border border-line bg-bg p-0.5">
        {KEEP_FILE_FILTERS.map((option) => (
          <button
            key={option.value} type="button" role="radio" aria-checked={value === option.value} title={option.detail}
            onClick={() => keepFileFiltersItem.setValue(option.value)}
            className="h-6 cursor-pointer rounded-md px-1.5 text-[12px] text-muted hover:text-fg aria-checked:bg-elevated aria-checked:font-medium aria-checked:text-fg aria-checked:shadow-sm @lg:h-[26px] @lg:px-3"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, aside, children, hint }: { title: string; aside?: string; children: ReactNode; hint?: boolean }) {
  return (
    <section className="mt-3 border-t border-line pt-3 first:mt-0 first:border-0 first:pt-0 @lg:mt-6 @lg:border-0 @lg:pt-0">
      <div className={cx('flex items-center justify-between gap-3 text-muted', hint ? 'mb-3 text-[13px]' : 'mb-1.5 text-[12px] font-medium @lg:text-[15px] @lg:font-semibold @lg:text-fg')}>
        <h2>{title}</h2>
        {aside && <span className="shrink-0 text-[12px] font-normal text-muted tabular-nums">{aside}</span>}
      </div>
      <div className="@lg:divide-y @lg:divide-line">{children}</div>
    </section>
  );
}

type AccountState =
  | { status: 'disconnected' }
  | { status: 'checking' }
  | { status: 'connected'; login: string; avatarUrl: string }
  | { status: 'rejected' }
  | { status: 'offline' };

const STATUS_LINE: Record<AccountState['status'], { text: string; dot: string }> = {
  disconnected: { text: 'Not connected', dot: 'bg-warning' },
  rejected: { text: 'Token rejected', dot: 'bg-danger' },
  checking: { text: 'Checking token…', dot: 'bg-subtle' },
  connected: { text: 'Connected', dot: 'bg-success' },
  offline: { text: 'Unreachable', dot: 'bg-warning' },
};

// The in-page Settings dialog sends token changes to the extension's settings page instead.
const onGitHub = location.hostname === 'github.com';
// The settings page that github.com opened for a token change (see openSettingsPage): it closes once that's done.
const forToken = !onGitHub && location.hash === '#token';

/** Closes the settings page's tab, so the browser shows the GitHub tab that opened it again. */
async function closeTab() {
  const tab = await browser.tabs.getCurrent();
  if (tab?.id !== undefined) await browser.tabs.remove(tab.id);
}

function useAccount(token: string | null): AccountState {
  const [account, setAccount] = useState<AccountState>({ status: 'checking' });
  useEffect(() => {
    if (!token) return;
    let current = true;
    setAccount({ status: 'checking' });
    rest<{ login: string; avatar_url: string }>('/user').then(
      (user) => current && setAccount({ status: 'connected', login: user.login, avatarUrl: user.avatar_url }),
      (error) => current && setAccount({ status: error instanceof GitHubError && error.problem.kind === 'auth' ? 'rejected' : 'offline' }),
    );
    return () => {
      current = false;
    };
  }, [token]);

  return token === '' ? { status: 'disconnected' } : account;
}

function Account({ account, setup, onClick }: { account: AccountState; setup: boolean; onClick: () => void }) {
  const line = STATUS_LINE[account.status];
  const action = setup ? 'Set up token' : 'Manage token';
  return (
    <button type="button" title={action} onClick={onClick} className="flex min-h-[58px] w-full cursor-pointer items-center gap-2.5 border-t border-line px-4 text-left hover:bg-hover @3xl:min-h-[66px]">
      {account.status === 'connected' ? (
        <img src={`${account.avatarUrl}&s=64`} alt="" className="size-8 rounded-full ring-1 ring-line" />
      ) : (
        <HugeiconsIcon icon={UserIcon} className="size-6 shrink-0 text-muted" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{account.status === 'connected' ? account.login : 'GitHub'}</span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
          <span className={cx('size-1.5 rounded-full', line.dot)} />
          {line.text}
        </span>
      </span>
      <HugeiconsIcon icon={Key01Icon} className="size-4 text-muted" />
      <span className="text-[12px] font-medium text-muted @3xl:sr-only">{action}</span>
    </button>
  );
}

/** Saving a token, or disconnecting, also drops everything cached for the previous one (see `saveToken`). */
function TokenForm({ inputRef, problem, onCancel, onDisconnect, onSaved }: { inputRef: Ref<HTMLInputElement>; problem?: string; onCancel?: () => void; onDisconnect?: () => void; onSaved: () => void }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="mb-4 rounded-lg border border-line bg-elevated/50 p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        await saveToken(value.trim());
        onSaved();
      }}
    >
      <p className="mb-2 text-[12.5px] leading-snug text-muted">
        {problem && <span className="text-danger">{problem} </span>}
        Paste a GitHub token. It's kept in the extension's storage and sent only to api.github.com.{' '}
        <a href={TOKEN_HELP_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Why a token?
        </a>
      </p>
      <div className="flex gap-2">
        <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-bg px-2.5 transition-colors focus-within:border-accent/60">
          <HugeiconsIcon icon={Key01Icon} className="size-3.5 shrink-0 text-subtle" />
          <input
            ref={inputRef}
            autoFocus
            type="password"
            aria-label="GitHub token"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
            placeholder="ghp_… or github_pat_…"
            className="h-full min-w-0 flex-1 bg-transparent font-mono text-[12px] outline-none placeholder:text-subtle"
          />
        </label>
        <button
          type="submit"
          disabled={!value.trim()}
          className="h-8 cursor-pointer rounded-lg bg-accent px-3 text-[12.5px] font-medium text-accent-fg transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[12px]">
        <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer" className="flex items-center gap-0.5 text-accent hover:underline">
          Create a token <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3" />
        </a>
        <span className="flex items-center gap-3">
          {onDisconnect && (
            <button type="button" onClick={onDisconnect} className="cursor-pointer text-subtle hover:text-danger">
              Disconnect
            </button>
          )}
          {onCancel && (
            <button type="button" onClick={onCancel} className="cursor-pointer text-subtle hover:text-fg">
              Cancel
            </button>
          )}
        </span>
      </div>
    </form>
  );
}
