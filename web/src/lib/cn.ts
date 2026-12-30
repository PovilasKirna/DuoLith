import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  // By default a text size drops the line height before it. In Tailwind 4 the line height wins, so keep it.
  override: { conflictingClassGroups: { 'font-size': [] } },
});

/** Joins class names. When two set the same thing, the last one wins, so a component's caller has the final say. */
export const cn = (...classes: ClassValue[]) => merge(clsx(classes));
