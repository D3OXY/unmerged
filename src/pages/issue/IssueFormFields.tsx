import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { renderMarkdown } from '@/github/client';
import { Markdown, Skeleton } from '@/ui/primitives';
import { inlineMarkdown } from './inlineMarkdown';
import { checkedOf, chosenOf, type Answer, type FormField, type IssueFormSpec } from './issueForm';

const control = 'w-full rounded-xl border border-line bg-panel px-3.5 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong';

/**
 * A YAML issue form's fields, top to bottom: Markdown as GitHub renders it (in the repo's context), text inputs,
 * dropdowns and checkboxes. `answers` hold one answer per field (see `initialAnswers`); `onChange` gets the next list.
 */
export function IssueFormFields({ form, answers, onChange, repo }: { form: IssueFormSpec; answers: Answer[]; onChange: (answers: Answer[]) => void; repo: string }) {
  const set = (i: number, answer: Answer) => onChange(answers.map((old, j) => (j === i ? answer : old)));
  return (
    <div className="flex flex-col gap-5">
      {form.fields.map((field, i) => (
        // Fields have no stable key but their place: the form doesn't change while it's open.
        <FieldView key={i} field={field} answer={answers[i] ?? null} onChange={(answer) => set(i, answer)} repo={repo} />
      ))}
    </div>
  );
}

function FieldView({ field, answer, onChange, repo }: { field: FormField; answer: Answer; onChange: (answer: Answer) => void; repo: string }) {
  const id = useId();
  if (field.kind === 'markdown') return <MarkdownField text={field.value} repo={repo} />;
  const required = field.kind !== 'checkboxes' && field.required;
  const heading = (
    <>
      <span className="text-[13.5px] font-semibold">
        {field.label}
        {required && (
          <span className="ml-1 text-danger" aria-hidden>
            *
          </span>
        )}
      </span>
      {field.description &&
        // A code block needs full Markdown, from GitHub; links, code and bold render here, with no request.
        (/^\s*```/m.test(field.description) ? (
          <span className="mt-0.5 block text-[12.5px] text-muted">
            <MarkdownField text={field.description} repo={repo} />
          </span>
        ) : (
          <span className="mt-0.5 block text-[12.5px] whitespace-pre-line text-muted">{inlineMarkdown(field.description)}</span>
        ))}
    </>
  );

  if (field.kind === 'text') {
    const props = {
      id,
      value: typeof answer === 'string' ? answer : '',
      required,
      placeholder: field.placeholder,
      onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    };
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id}>{heading}</label>
        {field.multiline ? <textarea {...props} rows={field.render ? 8 : 5} className={`${control} py-2.5 ${field.render ? 'font-mono text-[12.5px]' : ''}`} /> : <input {...props} className={`${control} h-10`} />}
      </div>
    );
  }

  // A dropdown's answer is the options chosen (indexes); checkboxes', whether each is checked.
  const chosen = chosenOf(answer);
  const checked = checkedOf(answer);
  if (field.kind === 'dropdown' && !field.multiple) {
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id}>{heading}</label>
        <select id={id} required={required} value={chosen[0] ?? ''} onChange={(e) => onChange(e.target.value === '' ? [] : [Number(e.target.value)])} className={`${control} h-10 cursor-pointer`}>
          <option value="">Select an option…</option>
          {field.options.map((option, j) => (
            <option key={j} value={j}>
              {option}
            </option>
          ))}
        </select>
      </div>
    );
  }

  // A multiple-choice dropdown, or checkboxes: a list of boxes either way.
  const options = field.kind === 'dropdown' ? field.options.map((label) => ({ label, required: false })) : field.options;
  const isChecked = (j: number) => (field.kind === 'dropdown' ? chosen.includes(j) : !!checked[j]);
  const toggle = (j: number) =>
    onChange(
      field.kind === 'dropdown'
        ? isChecked(j)
          ? chosen.filter((k) => k !== j)
          : [...chosen, j].sort((a, b) => a - b)
        : options.map((_, k) => (k === j ? !isChecked(k) : isChecked(k))),
    );
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2">{heading}</legend>
      {options.map((option, j) => (
        <label key={j} className="flex cursor-pointer items-start gap-2.5 text-[13px]">
          <input type="checkbox" checked={isChecked(j)} required={option.required} onChange={() => toggle(j)} className="mt-0.5 size-4 shrink-0 cursor-pointer accent-accent" />
          <span>
            {inlineMarkdown(option.label)}
            {option.required && (
              <span className="ml-1 text-danger" aria-hidden>
                *
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** A Markdown field, rendered (and sanitized) by GitHub in the repo's context, as GitHub's own form shows it. */
function MarkdownField({ text, repo }: { text: string; repo: string }) {
  const html = useQuery({ queryKey: ['form-markdown', repo, text], queryFn: ({ signal }) => renderMarkdown(text, repo, signal), staleTime: Infinity });
  if (html.data) return <Markdown html={html.data} />;
  if (html.error) return <p className="text-[13px] whitespace-pre-line text-muted">{text}</p>;
  return <Skeleton className="h-12 rounded-lg" />;
}
