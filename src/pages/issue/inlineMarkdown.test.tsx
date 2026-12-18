import { isValidElement, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { inlineMarkdown } from './inlineMarkdown';

/** Each part as text, or as [tag, text, href]. */
const parts = (text: string) =>
  inlineMarkdown(text).map((node) => {
    if (!isValidElement(node)) return node;
    const { props, type } = node as ReactElement<{ children: string; href?: string }>;
    return [type, props.children, props.href];
  });

describe('inlineMarkdown', () => {
  it('makes links, code and bold, and keeps the rest as text', () => {
    expect(parts('Use [vite.new](https://vite.new/) or `npm create`, **please**.')).toEqual([
      'Use ',
      ['a', 'vite.new', 'https://vite.new/'],
      ' or ',
      ['code', 'npm create', undefined],
      ', ',
      ['strong', 'please', undefined],
      '.',
    ]);
  });

  it('leaves a link that isn’t http(s), relative or # as its Markdown', () => {
    const result = parts('[x](javascript:alert(1))');
    expect(result.every((part) => typeof part === 'string')).toBe(true);
    expect(result.join('')).toBe('[x](javascript:alert(1))');
  });
});
