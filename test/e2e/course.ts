import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

export type Item = { id: string; k: 'w' | 'p' | 'd'; lt: string; en: string };

/** The built course, so tests can look up right answers from what's on screen. */
export const items: Item[] = runInNewContext(`${readFileSync('app/course.js', 'utf8')};ITEMS`);

export const plain = (lt: string) => lt.replace(/[[\]]/g, '');
