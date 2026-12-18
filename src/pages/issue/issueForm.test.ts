import { describe, expect, it } from 'vitest';
import { formBody, initialAnswers, missingAnswers, readIssueForm, type IssueFormSpec } from './issueForm';

const FORM = `
name: Bug report
title: "[Bug]: "
labels: bug, triage
body:
  - type: markdown
    attributes:
      value: Thanks!
  - type: input
    id: version
    attributes:
      label: Version
    validations:
      required: true
  - type: textarea
    id: logs
    attributes:
      label: Logs
      render: shell
  - type: dropdown
    id: os
    attributes:
      label: OS
      options: [macOS, Linux, Windows]
      default: 1
  - type: dropdown
    attributes:
      label: Browsers
      multiple: true
      options:
        - Chrome
        - Firefox
  - type: checkboxes
    attributes:
      label: Checks
      options:
        - label: I searched
          required: true
        - label: I can help
`;
const form = readIssueForm(FORM)!;

describe('readIssueForm', () => {
  it('reads the title, labels (also comma-separated) and each field', () => {
    expect(form).toMatchObject({ name: 'Bug report', title: '[Bug]: ', labels: ['bug', 'triage'] });
    expect(form.fields.map((field) => field.kind)).toEqual(['markdown', 'text', 'text', 'dropdown', 'dropdown', 'checkboxes']);
  });

  it('is null for a field type it doesn’t know, or YAML it can’t read: GitHub’s page shows those', () => {
    expect(readIssueForm('name: X\nbody:\n  - type: upload\n    attributes:\n      label: File\n')).toBeNull();
    expect(readIssueForm('name: X\nbody: &b []\n')).toBeNull();
  });
});

describe('initialAnswers', () => {
  it('starts from the URL’s ?<id>=, a field’s value, and a dropdown’s default or the option the URL names', () => {
    expect(initialAnswers(form, '?version=1.2&os=windows')).toEqual([null, '1.2', '', [2], [], [false, false]]);
    expect(initialAnswers(form, '')[3]).toEqual([1]);
  });
});

describe('missingAnswers and formBody', () => {
  const answers = (overrides: Record<number, unknown>) => Object.assign(initialAnswers(form, ''), overrides) as ReturnType<typeof initialAnswers>;

  it('lists required fields and checkboxes without an answer', () => {
    expect(missingAnswers(form, answers({}))).toEqual(['Version', 'Checks']);
    expect(missingAnswers(form, answers({ 1: '1.2', 5: [true, false] }))).toEqual([]);
  });

  it('writes the body as GitHub does', () => {
    expect(formBody(form, answers({ 1: '1.2', 2: 'boom', 4: [0, 1], 5: [true, false] }))).toBe(
      [
        '### Version\n\n1.2',
        '### Logs\n\n```shell\nboom\n```',
        '### OS\n\nLinux',
        '### Browsers\n\nChrome, Firefox',
        '### Checks\n\n- [x] I searched\n- [ ] I can help',
      ].join('\n\n'),
    );
    expect(formBody({ ...form, fields: [form.fields[1]!] } satisfies IssueFormSpec, [null, '']).startsWith('### Version\n\n_No response_')).toBe(true);
  });
});
