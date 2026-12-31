import { useId } from 'react';
import type { WordForms } from '@/app/services';
import { type Ending, formRows } from '@/engine/word-forms';
import { cn } from '@/lib/cn';
import { formNames } from './endingNames';
import { Form } from './WordParts';

/** Every form of a word, with the part that changes in blue. */
export function FormTable({ forms, caption = null }: { forms: WordForms; caption?: string | null }) {
  const heading = 'bg-soft px-3 py-[11px] text-left text-sm font-bold text-muted max-[359px]:px-2';
  const cell = 'border-t-2 border-line px-3 py-[11px] text-left max-[359px]:px-2';
  const captionId = useId();
  return (
    <div>
      {caption && (
        <h3 id={captionId} className="mb-2 font-semibold">
          {caption}
        </h3>
      )}
      <div className="overflow-hidden rounded-2xl border-2 border-line">
        <table aria-labelledby={caption ? captionId : undefined} className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className={heading}>
                Case
              </th>
              {forms.one && (
                <th scope="col" className={heading}>
                  One
                </th>
              )}
              {forms.many && (
                <th scope="col" className={heading}>
                  Many
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {formRows(forms).map(({ of, one, many }) => (
              <tr key={of}>
                <th scope="row" className={cn(cell, 'whitespace-nowrap font-normal text-muted')}>
                  {formNames[of].name}
                </th>
                {forms.one && <FormCell form={one} className={cell} />}
                {forms.many && <FormCell form={many} className={cell} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FormCell({ form, className }: { form: Ending | null; className: string }) {
  return (
    <td lang="lt" className={cn(className, 'font-medium wrap-break-word hyphens-auto')}>
      {form && <Form {...form} canBreak />}
    </td>
  );
}
