import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

/** A card as wide as the page, with an icon, a title and something at the end. */
export const rowClass =
  'flex min-h-[84px] items-center gap-[14px] rounded-[20px] border-2 border-line py-3 pr-[16px] pl-[12px] text-left leading-snug wrap-anywhere';

export function RowIcon({ colour, children }: { colour: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-[56px] flex-none place-items-center rounded-2xl text-white shadow-[inset_0_-5px_0_rgb(0_0_0/.28)]',
        colour,
      )}
    >
      {children}
    </span>
  );
}

export function RowText({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <b className="block text-[1.1875rem]">{title}</b>
      <span className="text-muted">{detail}</span>
    </span>
  );
}
