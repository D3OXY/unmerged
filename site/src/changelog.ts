type Change = { kind: 'New' | 'Improved' | 'Fixed'; area: string; summary: string };

/** Read the dated headings and single-line changes written by scripts/release/prepare.ts. */
export function parseChangelog(markdown: string) {
  return markdown.split(/^## /m).slice(1).map((section) => {
    const [heading, ...lines] = section.split(/\r?\n/);
    const [, version, date] = heading?.match(/^(\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/) ?? [];
    if (!version || !date) throw new Error(`Invalid release heading: ${heading}`);

    const changes: Change[] = [];
    const intro: string[] = [];
    for (const line of lines) {
      if (!line || line === '### Patch Changes') continue;
      if (!line.startsWith('- ')) {
        intro.push(line);
        continue;
      }
      const [, kind, area, summary] = line.match(/^- \[(\w+)\]\[([^\]]+)\] (.+)$/) ?? [];
      if ((kind !== 'New' && kind !== 'Improved' && kind !== 'Fixed') || !area || !summary) {
        throw new Error(`Invalid change in ${version}: ${line}`);
      }
      changes.push({ kind, area, summary });
    }
    return { version, date, intro: intro.join(' '), areas: Map.groupBy(changes, (change) => change.area) };
  });
}
