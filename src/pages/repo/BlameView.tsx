import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { Download01Icon, File02Icon, FileViewIcon, HistoryIcon } from '@hugeicons/core-free-icons';
import { openClassic } from '@/lib/classic';
import { cx } from '@/lib/cx';
import { loadDiffs } from '@/lib/diffs';
import { useIsDark } from '@/lib/settings';
import { formatBytes, fullDate, timeAgo } from '@/lib/time';
import { Avatar, Panel } from '@/ui/primitives';
import { Action, MAX_LINES, parseLines, type Blob } from './BlobView';
import { LoadError } from './LoadError';
import { blameByLine } from './blame';
import { repoBlameQuery, type BlameRange } from './query';
import { blobUrl, commitsUrl, rawUrl } from './urls';

type Props = { owner: string; name: string; nameWithOwner: string; gitRef: string; path: string; blob: Blob };

/**
 * A file's blame (/blame/<ref>/<path>): each run of lines next to the commit that last changed it, with a bar that
 * is stronger the newer the change. The code shows at once, highlighted as in the file view (the same cache); the
 * commits fill in when GitHub has worked them out.
 */
export function BlameView({ owner, name, nameWithOwner, gitRef, path, blob }: Props) {
  const lines = useMemo(() => (blob.text ?? '').replace(/\n$/, '').split('\n'), [blob.text]);
  const shown = lines.slice(0, MAX_LINES);
  const dark = useIsDark();
  const highlighted = useQuery({
    queryKey: ['highlight', blob.oid, path, dark],
    queryFn: async () => (await loadDiffs()).highlightLines(shown.join('\n'), path, dark),
    enabled: blob.text !== null && !blob.isBinary,
    staleTime: Infinity,
  });
  const blame = useQuery({ ...repoBlameQuery(owner, name, gitRef, path), enabled: blob.text !== null && !blob.isBinary });
  const starts = useMemo(() => blameByLine(blame.data ?? [], shown.length), [blame.data, shown.length]);
  const raw = rawUrl(nameWithOwner, gitRef, path);

  // A linked line (#L10) scrolls into view on arrival.
  const tableRef = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const start = parseLines(location.hash)?.[0];
    if (start) tableRef.current?.querySelector(`#L${start}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, []);

  return (
    <Panel className="overflow-hidden">
      <div className="flex h-11 items-center gap-3 border-b border-line px-4 text-[12px] text-muted">
        <span className="font-medium text-fg">Blame</span>
        {blob.text !== null && <span className="tabular-nums">{lines.length.toLocaleString()} lines</span>}
        <span className="tabular-nums">{formatBytes(blob.byteSize)}</span>
        {blame.isPending && blob.text !== null && <span className="text-subtle">Finding who changed each line…</span>}
        <span className="ml-auto flex items-center gap-1">
          <Action href={blobUrl(nameWithOwner, gitRef, path)} icon={<HugeiconsIcon icon={FileViewIcon} />} label="File" />
          <Action href={commitsUrl(nameWithOwner, gitRef, path)} icon={<HugeiconsIcon icon={HistoryIcon} />} label="History" />
          <Action href={raw} icon={<HugeiconsIcon icon={Download01Icon} />} label="Raw" />
        </span>
      </div>

      {blob.isBinary || blob.text === null ? (
        <div className="flex flex-col items-center gap-3 px-4 py-12 text-[13px] text-subtle">
          <HugeiconsIcon icon={File02Icon} className="size-6" />
          {blob.isBinary ? 'Blame isn’t available for binary files.' : 'File too large to display.'}
          <a href={raw} className="text-accent hover:underline">
            View raw
          </a>
        </div>
      ) : (
        <>
          {blame.error && (
            <div className="border-b border-line px-4 py-3">
              <LoadError what="the blame" error={blame.error} retry={blame.refetch} />
              <button type="button" onClick={openClassic} className="mt-1 cursor-pointer text-[12.5px] text-accent hover:underline">
                View it in classic GitHub
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table ref={tableRef} className="w-full border-collapse font-mono text-[12px] leading-5">
              <tbody>
                {shown.map((line, i) => {
                  const n = i + 1;
                  const run = starts.get(n);
                  return (
                    <tr key={n} id={`L${n}`} className={cx(run && n > 1 && 'border-t border-line')}>
                      {run && <CommitCell nameWithOwner={nameWithOwner} range={run.range} rows={run.rows} />}
                      <td className="w-12 px-3 text-right align-top text-[11px] text-subtle tabular-nums select-none">{n}</td>
                      {highlighted.data ? (
                        <td className="px-3 whitespace-pre [tab-size:4]" dangerouslySetInnerHTML={{ __html: highlighted.data[i] || ' ' }} />
                      ) : (
                        <td className="px-3 whitespace-pre [tab-size:4]">{line || ' '}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {lines.length > MAX_LINES && (
              <div className="border-t border-line px-4 py-3 text-center text-[12.5px] text-subtle">
                Showing the first {MAX_LINES.toLocaleString()} lines.{' '}
                <a href={raw} className="text-accent hover:underline">
                  View raw
                </a>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}

/**
 * The commit beside a run of `rows` lines: who, what and when, with the age bar (GitHub's 1 newest to 10 oldest).
 * Empty while the blame loads, and for lines it doesn't cover.
 */
function CommitCell({ nameWithOwner, range, rows }: { nameWithOwner: string; range?: BlameRange; rows: number }) {
  if (!range) return <td rowSpan={rows} className="w-[340px] border-r border-line" />;
  const { commit } = range;
  const who = commit.author?.user?.login ?? commit.author?.name ?? 'Unknown';
  return (
    <td rowSpan={rows} className="relative w-[340px] max-w-[340px] border-r border-line py-0.5 pr-3 pl-4 align-top font-sans">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" style={{ opacity: (11 - range.age) / 10 }} />
      <span className="flex h-4 min-w-0 items-center gap-2 text-[12px]">
        <Avatar src={commit.author?.user?.avatarUrl} size={16} />
        <a href={`/${nameWithOwner}/commit/${commit.oid}`} title={`${who}: ${commit.messageHeadline}`} className="min-w-0 flex-1 truncate text-fg/90 hover:text-accent hover:underline">
          <span data-private="commits">{commit.messageHeadline}</span>
        </a>
        <time dateTime={commit.committedDate} title={fullDate(commit.committedDate)} className="shrink-0 text-[11.5px] text-subtle">
          {timeAgo(commit.committedDate)}
        </time>
      </span>
    </td>
  );
}
