/**
 * The block YAML that issue forms are written in, read into plain values. Not a full YAML parser (that would put
 * a YAML library in the app, as for workflow files): block mappings and sequences, plain, quoted and block (`|`,
 * `>`) scalars, flow sequences of scalars, and comments. Anchors, aliases, tags, flow mappings and multiple
 * documents throw `YamlUnsupported`; the caller then leaves the form to GitHub. Scalars stay strings, except
 * `true`, `false` and `null`.
 */
export type Yaml = string | boolean | null | Yaml[] | { [key: string]: Yaml };

export class YamlUnsupported extends Error {}

export function parseYaml(source: string): Yaml {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let at = 0;

  const indentOf = (line: string) => {
    const spaces = /^ */.exec(line)![0].length;
    if (line[spaces] === '\t') throw new YamlUnsupported('Tab indentation');
    return spaces;
  };
  const isContent = (line: string) => line.trim() !== '' && !line.trimStart().startsWith('#');
  /** The index of the next line with content, from `at`; lines.length when none. */
  const nextContent = () => {
    let i = at;
    while (i < lines.length && !isContent(lines[i]!)) i++;
    return i;
  };
  const isItem = (text: string) => text === '-' || text.startsWith('- ');
  // A key: plain (up to ": ") or quoted, then a colon at the end or before a space.
  const KEY = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s#'"[\]{}&*!|>%@`-][^:#]*?|-[^\s:][^:#]*?))\s*:(?:\s+(.*))?$/;

  if (lines.some((line) => line === '---' || line.startsWith('--- ') || line === '...')) {
    const starts = lines.filter((line) => line === '---' || line.startsWith('--- ')).length;
    if (starts > 1 || lines.includes('...')) throw new YamlUnsupported('Multiple documents');
    at = lines.findIndex((line) => line === '---' || line.startsWith('--- ')) + 1;
  }

  /** The value of the node whose lines are indented `min` or deeper; null when there are none. */
  function node(min: number): Yaml {
    const i = nextContent();
    if (i === lines.length) return null;
    const indent = indentOf(lines[i]!);
    if (indent < min) return null;
    const text = lines[i]!.slice(indent);
    if (isItem(text)) return sequence(indent);
    if (KEY.test(text)) return mapping(indent);
    throw new YamlUnsupported(`Unexpected line ${i + 1}`);
  }

  function mapping(indent: number) {
    const map: Record<string, Yaml> = {};
    for (;;) {
      const i = nextContent();
      if (i === lines.length || indentOf(lines[i]!) !== indent) return map;
      const text = lines[i]!.slice(indent);
      if (isItem(text)) return map;
      const match = KEY.exec(text);
      if (!match) throw new YamlUnsupported(`Expected a key on line ${i + 1}`);
      const key = match[1] !== undefined ? unescape(match[1]) : match[2] !== undefined ? match[2].replaceAll("''", "'") : match[3]!.trim();
      at = i + 1;
      map[key] = value(match[4] ?? '', indent, true);
    }
  }

  function sequence(indent: number) {
    const list: Yaml[] = [];
    for (;;) {
      const i = nextContent();
      if (i === lines.length || indentOf(lines[i]!) !== indent) return list;
      const line = lines[i]!;
      const text = line.slice(indent);
      if (!isItem(text)) return list;
      const rest = text.slice(1).replace(/^ +/, '');
      const column = line.length - rest.length;
      if (rest && !rest.startsWith('#') && (KEY.test(rest) || isItem(rest))) {
        // "- key: value" opens a mapping (and "- - x" a sequence) at the item's own column.
        lines[i] = ' '.repeat(column) + rest;
        at = i;
        list.push(isItem(rest) ? sequence(column) : mapping(column));
      } else {
        at = i + 1;
        list.push(value(rest, indent, false));
      }
    }
  }

  /**
   * A key's or item's value: `rest` of its line, and the lines after that belong to it (indented deeper than
   * `parent`, or for a key a sequence at its own indent).
   */
  function value(rest: string, parent: number, isKey: boolean): Yaml {
    const inline = stripComment(rest);
    if (!inline) {
      const i = nextContent();
      if (isKey && i < lines.length && indentOf(lines[i]!) === parent && isItem(lines[i]!.slice(parent))) return sequence(parent);
      return node(parent + 1);
    }
    if (/^[|>]/.test(inline)) return block(inline, parent);
    if (/^["']/.test(inline)) return quoted(rest, parent);
    if (/^[&*!%@`]/.test(inline)) throw new YamlUnsupported('Anchors, aliases and tags');
    if (inline.startsWith('[')) return flow(inline);
    if (inline.startsWith('{')) {
      if (/^\{\s*\}$/.test(inline)) return {};
      throw new YamlUnsupported('Flow mappings');
    }
    // A plain scalar goes on over the deeper lines that follow it: a line break folds to a space, and each
    // empty line between them to a line break.
    let text = inline;
    let blank = 0;
    for (let i = at; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.trim() === '') {
        blank++;
        continue;
      }
      if (indentOf(line) <= parent || line.trimStart().startsWith('#')) break;
      text += (blank ? '\n'.repeat(blank) : ' ') + stripComment(line.trim());
      blank = 0;
      at = i + 1;
    }
    return typed(text);
  }

  /** A `|` (literal) or `>` (folded) block, with its chomping (`-` strip, `+` keep) and indentation indicators. */
  function block(header: string, parent: number) {
    const [, style, indicators = ''] = /^([|>])([-+0-9]*)/.exec(header)!;
    const flags = [...indicators];
    const chomp = flags.find((f) => f === '-' || f === '+');
    const explicit = flags.find((f) => /\d/.test(f));
    const body: string[] = [];
    let indent = explicit ? parent + Number(explicit) : -1;
    while (at < lines.length) {
      const line = lines[at]!;
      if (line.trim() === '') {
        body.push('');
        at++;
        continue;
      }
      const own = indentOf(line);
      if (indent === -1) indent = own;
      if (own < indent || own <= parent) break;
      body.push(line.slice(indent));
      at++;
    }
    let end = body.length;
    while (end > 0 && body[end - 1] === '') end--;
    const content = body.slice(0, end);
    const trailing = body.length - end;
    const text = style === '|' ? content.join('\n') : fold(content);
    if (!content.length) return '';
    return chomp === '-' ? text : chomp === '+' ? text + '\n'.repeat(trailing + 1) : `${text}\n`;
  }

  /** A quoted scalar, which may go on over the following lines; folded like a plain one. */
  function quoted(rest: string, parent: number) {
    const quote = rest.trimStart()[0]!;
    let text = rest.trimStart().slice(1);
    const closing = quote === '"' ? /^((?:[^"\\]|\\.)*)"\s*(#.*)?$/ : /^((?:[^']|'')*)'\s*(#.*)?$/;
    while (!closing.test(text)) {
      if (at >= lines.length || (lines[at]!.trim() !== '' && indentOf(lines[at]!) <= parent)) throw new YamlUnsupported('Unclosed quote');
      const next = lines[at++]!.trim();
      text = next === '' ? `${text}\n` : text.endsWith('\n') ? text + next : `${text} ${next}`;
    }
    const inner = closing.exec(text)![1]!;
    return quote === '"' ? unescape(inner) : inner.replaceAll("''", "'");
  }

  return node(0);
}

/** Without a trailing comment: " #" outside quotes. */
function stripComment(text: string) {
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      if (i === 0 || /[\s[,]/.test(text[i - 1]!)) quote = c;
    } else if (c === '#' && (i === 0 || /\s/.test(text[i - 1]!))) return text.slice(0, i).trimEnd();
  }
  return text.trim();
}

/** A flow sequence of scalars: `[a, "b, c", 'd']`. */
function flow(text: string): Yaml[] {
  const inner = /^\[(.*)\]$/s.exec(text.trim())?.[1];
  if (inner === undefined) throw new YamlUnsupported('Flow sequence');
  if (/[[\]{}]/.test(inner.replace(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'/g, ''))) throw new YamlUnsupported('Nested flow collections');
  const items: Yaml[] = [];
  for (const match of inner.matchAll(/\s*("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]*?)\s*(?:,|$)/g)) {
    const item = match[1]!;
    if (!item) continue;
    items.push(item.startsWith('"') ? unescape(item.slice(1, -1)) : item.startsWith("'") ? item.slice(1, -1).replaceAll("''", "'") : typed(item));
  }
  return items;
}

/**
 * Folds a `>` block: a line break between two lines of text becomes a space, each empty line a line break, and
 * more-indented lines keep their breaks.
 */
function fold(lines: string[]) {
  let text = lines[0] ?? '';
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    const previous = lines[i - 1]!;
    if (line === '') text += '\n';
    else if (previous === '') text += line;
    else text += (/^\s/.test(line) || /^\s/.test(previous) ? '\n' : ' ') + line;
  }
  return text;
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '"': '"', '\\': '\\', '/': '/', ' ': ' ', b: '\b', e: '\x1b', f: '\f', v: '\v' };

/** A double-quoted scalar's escapes. */
function unescape(text: string) {
  return text.replace(/\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|U([0-9a-fA-F]{8})|(.))/g, (_, u, x, U, c: string) =>
    u || x || U ? String.fromCodePoint(parseInt(u ?? x ?? U, 16)) : (ESCAPES[c] ?? c),
  );
}

/** A plain scalar: booleans and null as such, everything else (numbers too) as text. */
function typed(text: string): Yaml {
  if (/^(?:true|True|TRUE)$/.test(text)) return true;
  if (/^(?:false|False|FALSE)$/.test(text)) return false;
  if (/^(?:null|Null|NULL|~)$/.test(text) || text === '') return null;
  return text;
}
