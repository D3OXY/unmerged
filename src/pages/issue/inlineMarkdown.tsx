import type { ReactNode } from 'react';

// Links, code and bold, the inline Markdown that issue forms put in labels and descriptions.
const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__/g;

/**
 * `text` with its inline links, code and bold as elements; everything else stays text. Built from elements, not
 * HTML, so nothing in the form can inject markup. Only http(s), relative and `#` links become links.
 */
export function inlineMarkdown(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [whole, label, href, code, strong = match[5]] = match;
    if (match.index > last) out.push(text.slice(last, match.index));
    const key = match.index;
    if (label !== undefined && href !== undefined) {
      out.push(
        /^(?:https?:\/\/|\/|#)/.test(href) ? (
          <a key={key} href={href} className="text-accent hover:underline">
            {label}
          </a>
        ) : (
          whole
        ),
      );
    } else if (code !== undefined) {
      out.push(
        <code key={key} className="rounded bg-elevated px-1 font-mono text-[0.92em]">
          {code}
        </code>,
      );
    } else {
      out.push(<strong key={key}>{strong}</strong>);
    }
    last = match.index + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
