import { parseYaml, YamlUnsupported, type Yaml } from './formYaml';

// A YAML issue form (.github/ISSUE_TEMPLATE/*.yml), and the issue body it makes, in GitHub's format: each field
// as "### <label>", then its answer, or "_No response_".

type Common = { id?: string; label: string; description?: string };
export type FormField =
  | { kind: 'markdown'; value: string }
  | (Common & { kind: 'text'; multiline: boolean; placeholder?: string; value: string; render?: string; required: boolean })
  | (Common & { kind: 'dropdown'; options: string[]; multiple: boolean; default?: number; required: boolean })
  | (Common & { kind: 'checkboxes'; options: { label: string; required: boolean }[] });

export type IssueFormSpec = { name: string; title: string; labels: string[]; assignees: string[]; fields: FormField[] };

/** An answer, by field: text, the dropdown's chosen options (indexes), or each checkbox. Markdown has none. */
export type Answer = string | number[] | boolean[] | null;

/** A dropdown's chosen options, as indexes. */
export const chosenOf = (answer: Answer | undefined) => (Array.isArray(answer) ? answer.filter((item) => typeof item === 'number') : []);
/** Whether each checkbox is checked. */
export const checkedOf = (answer: Answer | undefined) => (Array.isArray(answer) ? answer.map((item) => item === true) : []);

/** The form in `text`, or null when it isn't one Unmerged can show (GitHub's page then shows it). */
export function readIssueForm(text: string): IssueFormSpec | null {
  let doc: Yaml;
  try {
    doc = parseYaml(text);
  } catch (error) {
    if (error instanceof YamlUnsupported) return null;
    throw error;
  }
  if (!isMap(doc) || typeof doc.name !== 'string' || !Array.isArray(doc.body)) return null;
  const fields: FormField[] = [];
  for (const raw of doc.body) {
    const field = readField(raw);
    if (!field) return null;
    fields.push(field);
  }
  return { name: doc.name, title: str(doc.title) ?? '', labels: names(doc.labels), assignees: names(doc.assignees), fields };
}

function readField(raw: Yaml): FormField | null {
  if (!isMap(raw) || !isMap(raw.attributes ?? {})) return null;
  const attributes = (raw.attributes ?? {}) as Record<string, Yaml>;
  const validations = isMap(raw.validations) ? raw.validations : {};
  const required = validations.required === true;
  if (raw.type === 'markdown') return typeof attributes.value === 'string' ? { kind: 'markdown', value: attributes.value } : null;
  const label = str(attributes.label);
  if (!label) return null;
  const common = { id: str(raw.id), label, description: str(attributes.description) };
  switch (raw.type) {
    case 'input':
    case 'textarea':
      return { ...common, kind: 'text', multiline: raw.type === 'textarea', placeholder: str(attributes.placeholder), value: str(attributes.value) ?? '', render: raw.type === 'textarea' ? str(attributes.render) : undefined, required };
    case 'dropdown': {
      if (!Array.isArray(attributes.options)) return null;
      const options = attributes.options.map(str).filter((option) => option !== undefined);
      const fallback = Number(str(attributes.default));
      return { ...common, kind: 'dropdown', options, multiple: attributes.multiple === true, default: Number.isInteger(fallback) && options[fallback] !== undefined ? fallback : undefined, required };
    }
    case 'checkboxes': {
      if (!Array.isArray(attributes.options)) return null;
      const options = attributes.options.flatMap((option) => {
        const text = isMap(option) ? str(option.label) : undefined;
        // A checkbox's `required` sits on the option itself, not under `validations`.
        return text === undefined || !isMap(option) ? [] : [{ label: text, required: option.required === true }];
      });
      return { ...common, kind: 'checkboxes', options };
    }
    default:
      return null; // A field type this page doesn't know (file uploads…): GitHub's page shows the form.
  }
}

/**
 * Each field's first answer: its `value`, or the URL's `?<id>=` (GitHub prefills fields by id), a dropdown's
 * `default` (or the option the URL names), and no checkbox checked.
 */
export function initialAnswers(form: IssueFormSpec, search: string): Answer[] {
  const params = new URLSearchParams(search);
  return form.fields.map((field) => {
    const given = 'id' in field && field.id ? params.get(field.id) : null;
    switch (field.kind) {
      case 'markdown':
        return null;
      case 'text':
        return given ?? field.value;
      case 'dropdown': {
        const named = given === null ? -1 : field.options.findIndex((option) => option.toLowerCase() === given.toLowerCase());
        return named >= 0 ? [named] : field.default !== undefined ? [field.default] : [];
      }
      case 'checkboxes':
        return field.options.map(() => false);
    }
  });
}

/** The labels of required fields that have no answer yet, and of checkbox fields with a required box unchecked. */
export function missingAnswers(form: IssueFormSpec, answers: Answer[]) {
  return form.fields.flatMap((field, i) => {
    const answer = answers[i];
    if (field.kind === 'text') return field.required && !(typeof answer === 'string' && answer.trim()) ? [field.label] : [];
    if (field.kind === 'dropdown') return field.required && !chosenOf(answer).length ? [field.label] : [];
    if (field.kind === 'checkboxes') return field.options.some((option, j) => option.required && !checkedOf(answer)[j]) ? [field.label] : [];
    return [];
  });
}

/** The issue body, as GitHub writes it from the form. */
export function formBody(form: IssueFormSpec, answers: Answer[]) {
  return form.fields
    .flatMap((field, i) => {
      const answer = answers[i];
      switch (field.kind) {
        case 'markdown':
          return [];
        case 'text': {
          const text = typeof answer === 'string' ? answer.trim() : '';
          return [section(field.label, text && field.render ? `\`\`\`${field.render}\n${text}\n\`\`\`` : text)];
        }
        case 'dropdown':
          return [section(field.label, chosenOf(answer).map((j) => field.options[j]).join(', '))];
        case 'checkboxes':
          return [section(field.label, field.options.map((option, j) => `- [${checkedOf(answer)[j] ? 'x' : ' '}] ${option.label}`).join('\n'))];
      }
    })
    .join('\n\n');
}

const section = (label: string, text: string) => `### ${label}\n\n${text || '_No response_'}`;

const isMap = (value: Yaml | undefined): value is Record<string, Yaml> => !!value && typeof value === 'object' && !Array.isArray(value);
const str = (value: Yaml | undefined) => (typeof value === 'string' ? value : typeof value === 'boolean' ? String(value) : undefined);

/** `labels:` and `assignees:` as a list, or as one comma-separated string. */
function names(value: Yaml | undefined) {
  const list = Array.isArray(value) ? value.map(str) : typeof value === 'string' ? value.split(',') : [];
  return list.flatMap((name) => (name?.trim() ? [name.trim()] : []));
}
