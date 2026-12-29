/**
 * What the last part of /practice/... can be: lines that are due, lines missed lately, endings only, or anything
 * learnt so far to win back a heart.
 */
export const practiceKinds = ['review', 'weak', 'endings', 'hearts'] as const;
export type PracticeKind = (typeof practiceKinds)[number];

export const isPracticeKind = (kind: string): kind is PracticeKind =>
  (practiceKinds as readonly string[]).includes(kind);
