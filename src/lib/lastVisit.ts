import { createContext, useEffect, useRef, useState } from 'react';
import { storage } from '#imports';
import { accountItem } from './settings';
import { createStore } from './store';

/**
 * The user's Last visit to a pull request or issue in Unmerged: when the activity they saw was loaded (not when
 * they left, so activity that came in while the page was open still shows as new), and a pull request's head
 * commit then. Kept on this device only, for each account.
 */
export type LastVisit = { at: number; head?: string };
type Visits = Record<string, LastVisit>;

/** The most visits kept, newest first, and the oldest kept. */
const MAX_VISITS = 2000;
const MAX_AGE = 90 * 86_400_000;

/** A pull request's or issue's key in Last visits. A repo numbers both in one sequence. */
export const visitKey = (owner: string, repo: string, number: number) => `${owner}/${repo}#${number}`.toLowerCase();

/** The key of a pull request's or issue's URL (…/owner/repo/pull/12 or …/issues/12), or null for any other URL. */
export function visitKeyOf(url: string) {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:pull|issues)\/(\d+)$/.exec(url);
  return match ? visitKey(match[1]!, match[2]!, Number(match[3])) : null;
}

/** When a timeline item happened, and the login of who did it. */
export type Moment = { at: string | null | undefined; by: string | null | undefined };

/**
 * The first item (oldest first) that someone other than `viewer` added after the Last visit: where "New since your
 * last visit" goes. None without a Last visit: there is nothing to compare with.
 */
export function firstNewItem<T>(items: readonly T[], momentOf: (item: T) => Moment, visit: LastVisit | null | undefined, viewer: string | undefined) {
  if (!visit || !viewer) return;
  const me = viewer.toLowerCase();
  return items.find((item) => {
    const { at, by } = momentOf(item);
    return !!at && Date.parse(at) > visit.at && by?.toLowerCase() !== me;
  });
}

/** Whether a list row's pull request or issue changed after its Last visit. Never for one without a Last visit. */
export const hasNewActivity = (updatedAt: string, visit: LastVisit | undefined) => !!visit && Date.parse(updatedAt) > visit.at;

/** `visits` with `visit` for `key`, trimmed to the newest MAX_VISITS within MAX_AGE. A newer visit (another tab's) stays. */
export function withVisit(visits: Visits, key: string, visit: LastVisit, now: number): Visits {
  if ((visits[key]?.at ?? 0) >= visit.at) return visits;
  const entries = Object.entries({ ...visits, [key]: visit })
    .filter(([, { at }]) => now - at < MAX_AGE)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX_VISITS);
  return Object.fromEntries(entries);
}

// Every Last visit of the account, loaded once per page and kept in sync with other tabs' visits.
const store = createStore<Visits | undefined>(undefined);
const itemOf = (account: string) => `local:last-visits:${account}` as const;
let loaded: Promise<string> | undefined;
let unwatch: (() => void) | undefined;

function load() {
  return (loaded ??= accountItem.getValue().then(async (account) => {
    const item = itemOf(account);
    unwatch = storage.watch<Visits>(item, (next) => store.set(next ?? {}));
    store.set((await storage.getItem<Visits>(item)) ?? {});
    return account;
  }));
}
accountItem.watch(() => {
  unwatch?.();
  loaded = undefined;
  store.set(undefined);
});

/** Records a visit. It writes from memory, with no read first, so that it can still finish as the tab closes. */
async function recordVisit(key: string, visit: LastVisit) {
  const account = await load();
  const visits = store.get() ?? {};
  const next = withVisit(visits, key, visit, Date.now());
  if (next === visits) return;
  store.set(next);
  await storage.setItem(itemOf(account), next);
}

/** Every Last visit, for list rows; undefined while they load. */
export function useLastVisits() {
  const visits = store.use();
  useEffect(() => void load().catch(() => {}), []);
  return visits;
}

/**
 * For a pull request's or issue's page: its Last visit as it was when the page opened (undefined while it loads,
 * null for none), and it records this visit when the user leaves: the tab hides or closes, or the page goes away
 * (navigation, or the side panel closes or shows another row). `seen` is what the page shows: when its activity
 * was loaded and a pull request's head commit. Nothing is recorded until the activity has loaded.
 */
export function useLastVisit(key: string, seen: LastVisit | undefined) {
  const visits = useLastVisits();
  // Taken once per page: the page's own records (a hidden tab) don't move it.
  const [opened, setOpened] = useState<{ key: string; visit: LastVisit | null }>();
  if (visits && opened?.key !== key) setOpened({ key, visit: visits[key] ?? null });

  const latest = useRef(seen);
  useEffect(() => {
    latest.current = seen;
  });
  useEffect(() => {
    const save = () => void (latest.current && recordVisit(key, latest.current).catch(() => {}));
    const onHide = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [key]);
  return opened?.key === key ? opened.visit : undefined;
}

/** A page's Last visit (from `useLastVisit`) for the parts of the page that compare with it. */
export const LastVisitContext = createContext<LastVisit | null | undefined>(undefined);
