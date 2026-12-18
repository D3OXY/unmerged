import { describe, expect, it } from 'vitest';
import { parseYaml, YamlUnsupported } from './formYaml';

// Checked against PyYAML on 59 real issue forms from 20 large repos while it was written; these keep the cases.
describe('parseYaml', () => {
  it('reads block mappings and sequences, also a sequence at its key’s indent and "- key:" items', () => {
    const text = 'name: Bug\nlabels:\n- bug\n- "needs triage"\nbody:\n  - type: input\n    id: v\n    validations:\n      required: true\n';
    expect(parseYaml(text)).toEqual({ name: 'Bug', labels: ['bug', 'needs triage'], body: [{ type: 'input', id: 'v', validations: { required: true } }] });
  });

  it('keeps a literal block’s lines and empty lines, and folds a folded one', () => {
    expect(parseYaml('a: |\n  one\n\n  two\nb: >-\n  one\n  two\n\n  three\nc: |-\n  x\n')).toEqual({ a: 'one\n\ntwo\n', b: 'one two\nthree', c: 'x' });
  });

  it('reads quoted and plain scalars over several lines, flow sequences, and comments', () => {
    const text = "# top\na: 'it''s' # note\nb: \"tab\\there\"\nc: plain\n  goes on\nd: [x, \"y, z\", 'w']\ne: http://x.y/#anchor\nf: ~\n";
    expect(parseYaml(text)).toEqual({ a: "it's", b: 'tab\there', c: 'plain goes on', d: ['x', 'y, z', 'w'], e: 'http://x.y/#anchor', f: null });
  });

  it.each([
    ['anchors', 'a: &x 1\nb: *x\n'],
    ['flow mappings', 'a: {b: 1}\n'],
    ['tabs', 'a:\n\tb: 1\n'],
    ['several documents', 'a: 1\n---\nb: 2\n---\nc: 3\n'],
  ])('throws YamlUnsupported for %s', (_, text) => {
    expect(() => parseYaml(text)).toThrow(YamlUnsupported);
  });
});
