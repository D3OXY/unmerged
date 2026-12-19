import { createFileRoute } from '@tanstack/react-router';
import markdown from '../../../CHANGELOG.md?raw';
import { parseChangelog } from '../changelog';
import { Footer } from '../components/Footer';
import { Nav } from '../components/Nav';

const title = 'Changelog · Unmerged';
const description = 'New features, improvements and fixes in each version of Unmerged.';

export const Route = createFileRoute('/changelog')({
  head: () => ({
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
    ],
  }),
  component: Changelog,
});

const releases = parseChangelog(markdown);
const releaseDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const colors = {
  New: 'bg-success/10 text-success',
  Improved: 'bg-info/10 text-info',
  Fixed: 'bg-warning/10 text-warning',
};

function Changelog() {
  return (
    <div className="relative overflow-x-clip">
      <Nav />
      <main className="mx-auto grid max-w-[1000px] items-start gap-10 px-6 pt-16 sm:pt-24 md:grid-cols-[220px_minmax(0,1fr)] lg:gap-24">
        <header className="min-w-0 md:sticky md:top-24">
          <h1 className="text-[36px] leading-[1.1] font-medium tracking-[-0.035em] lg:text-[40px]">Changelog</h1>
          <nav aria-label="Releases" className="mt-6 flex gap-1 overflow-auto p-1 md:mt-9 md:max-h-[calc(100dvh-13rem)] md:flex-col">
            {releases.map(({ version, date }) => (
              <a
                key={version}
                href={`#v${version}`}
                className="flex shrink-0 items-center justify-between rounded-lg bg-panel px-3 py-2 text-[13px] text-muted transition-colors hover:bg-elevated hover:text-fg md:bg-transparent md:hover:bg-hover"
              >
                <span className="font-mono">v{version}</span>
                <time dateTime={date} className="hidden text-subtle md:block">{shortDate.format(new Date(date))}</time>
              </a>
            ))}
          </nav>
        </header>
        <div className="min-w-0 space-y-20">
          {releases.map(({ version, date, intro, areas }, index) => (
            <article id={`v${version}`} key={version} className="scroll-mt-24">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-strong pb-5">
                <h2 className="text-[28px] font-medium tracking-[-0.03em]">
                  <a href={`#v${version}`} className="hover:underline">v{version}</a>
                </h2>
                {index === 0 && (
                  <span className="rounded-full border border-accent/40 bg-accent/12 px-2 py-0.5 text-[11.5px] font-medium text-[#a9a8ff]">Latest</span>
                )}
                <time dateTime={date} className="ml-auto text-[13px] text-muted">{releaseDate.format(new Date(date))}</time>
              </header>
              {intro && <p className="mt-6 text-[15px] leading-relaxed text-muted">{intro}</p>}
              {Array.from(areas, ([area, changes]) => (
                <section key={area} className="mt-8">
                  <h3 className="text-[18px] font-medium tracking-tight">{area}</h3>
                  <ul className="mt-3 space-y-4 text-[15px] leading-relaxed text-muted">
                    {changes.map(({ kind, summary }) => (
                      <li key={summary}>
                        <span className={`mr-1 inline-block rounded-md px-1.5 align-[1px] text-[12px] font-medium ${colors[kind]}`}>{kind}</span>{' '}
                        {summary.split(/`([^`]+)`/).map((part, i) =>
                          i % 2 ? <code key={i} className="font-mono text-[13px] text-fg">{part}</code> : part,
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </article>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
