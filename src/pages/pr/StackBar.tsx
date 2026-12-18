import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, Layers01Icon } from '@hugeicons/core-free-icons';
import { cx } from '@/lib/cx';
import { repoPath, type PrWithReview } from './query';
import { asksAbove, prStackAboveQuery, stackOf } from './stack';

/**
 * The stack a pull request is in, bottom first: the PRs it builds on, itself, and the PRs that build on it. Each
 * links to its page, or in the side panel (`panel`) to the panel. Nothing when the PR isn't in a stack.
 */
export function StackBar({ pr, panel }: { pr: PrWithReview; panel?: boolean }) {
  const [owner, repo] = repoPath(pr).split('/') as [string, string];
  const defaultBranch = pr.baseRepository?.defaultBranchRef?.name;
  const above = useQuery({ ...prStackAboveQuery(owner, repo, pr.headRefName), enabled: asksAbove(pr, defaultBranch) });
  const stack = stackOf(pr, defaultBranch, above.data);
  if (!stack) return null;
  const link = (item: { number: number; title: string; url: string; isDraft: boolean }) => (
    <a
      href={item.url}
      data-peek={panel || undefined}
      title={`${item.isDraft ? 'Draft: ' : ''}${item.title}`}
      className={cx('rounded-md px-1.5 py-0.5 font-medium tabular-nums hover:bg-hover hover:text-fg', item.isDraft ? 'text-subtle' : 'text-accent')}
    >
      #{item.number}
    </a>
  );
  const arrow = <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden className="size-3 shrink-0 text-subtle" />;
  return (
    <nav aria-label="Stack" className="mt-3 flex flex-wrap items-center gap-1 text-[12.5px] text-muted">
      <HugeiconsIcon icon={Layers01Icon} aria-hidden className="mr-0.5 size-3.5 text-subtle" />
      <span className="mr-1">Stack</span>
      {stack.more && (
        <>
          <span title="More pull requests are below these" className="text-subtle">
            …
          </span>
          {arrow}
        </>
      )}
      {stack.below.map((item) => (
        <Fragment key={item.number}>
          {link(item)}
          {arrow}
        </Fragment>
      ))}
      <span aria-current="page" className="rounded-md bg-elevated px-1.5 py-0.5 font-medium text-fg tabular-nums">
        #{pr.number}
      </span>
      {stack.above.map((item) => (
        <Fragment key={item.number}>
          {arrow}
          {link(item)}
        </Fragment>
      ))}
      {stack.hiddenAbove > 0 && <span className="text-subtle">and {stack.hiddenAbove} more</span>}
    </nav>
  );
}
