// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { course } from '@test/helpers/engine';
import { expect, test } from 'vitest';
import { judge, splitDrill } from '@/engine/judge';
import { fold, normalise, plain } from '@/engine/text';
import type { Item } from '@/types';

/* Runs the first version of the app next to this one. Delete this test together with app/. */

type Original = {
  judge(
    text: string,
    line: { lt: string; alt?: string },
    strict: boolean,
    heard: boolean,
  ): { ok: boolean; note?: string };
  norm(text: string): string;
  fold(text: string): string;
  gapOf(line: { lt: string }): { pre: string; stem: string; end: string; post: string };
};

function loadOriginal(): Original {
  const nothing = () => {};
  const page = vm.createContext({
    navigator: { userAgent: '', platform: '' },
    Audio: class {},
    Blob,
    URL: { createObjectURL: nothing },
    addEventListener: nothing,
  });
  const code = readFileSync(resolve(import.meta.dirname, '../../../app/core.js'), 'utf8');
  return vm.runInContext(`${code}\n;({ judge, norm, fold, gapOf })`, page);
}
const original = loadOriginal();

const swap = (text: string, from: string, to: string) =>
  text.replace(/\p{L}/gu, (letter) => [...to][[...from].indexOf(letter)] ?? letter);

/** Right answers, and the ways people get them wrong. */
function attempts(item: Item, other: Item): string[] {
  const right = [plain(item.lt), ...(item.kind === 'phrase' ? item.alternatives : [])];
  const typed = right.flatMap((line) => [
    line,
    line.toUpperCase(),
    ` ${normalise(line).replaceAll(' ', '   ')} `,
    line.normalize('NFD'),
    fold(line),
    line.replace(/[ąčęėįšųūž]/, (letter) => fold(letter)),
    swap(line, 'ąčęėįšųūž', 'ačėęyšūųz'),
    swap(line, 'aeiuys', 'ąęįųįš'),
    line.replace(/\p{L}(?=\P{L}*$)/u, 'ą'),
    line.replace(/\p{L}{2}(?=\P{L}*$)/u, 'ams'),
    line.replace(/\p{L}(?=\P{L})/gu, 'o'),
    line.replace(/^\S+\s*/, ''),
    [...line].reverse().join(''),
    line.split(' ').reverse().join(' '),
    `${line} ${line}`,
  ]);
  return [...typed, item.en, plain(other.lt), '', ' ', '?!', '123'];
}

test('marks a broad set of answers to every line as the first version did', { timeout: 30_000 }, () => {
  let compared = 0;
  const differences: string[] = [];
  course.items.forEach((item, i) => {
    const other = course.items[(i * 7 + 1) % course.items.length] as Item;
    const line = { lt: item.lt, alt: item.kind === 'phrase' ? item.alternatives.join(';') : undefined };
    for (const text of attempts(item, other))
      for (const strict of [false, true])
        for (const heard of [false, true]) {
          const before = original.judge(text, line, strict, heard);
          // It said “Right.” here too, which now only stands above the note.
          if (before.note) before.note = before.note.replace(/^Right\. /, '');
          const { ok, note, noteLt } = judge.lithuanian(text, item, { strict, heard });
          const now = { ok, ...(note && { note: noteLt ? `${note} ${noteLt}` : note }) };
          compared++;
          if (JSON.stringify(now) !== JSON.stringify(before))
            differences.push(`${item.id} ${JSON.stringify({ text, strict, heard, before, now })}`);
        }
  });
  expect(differences).toEqual([]);
  expect(compared).toBeGreaterThan(80_000);
});

test('reads text and gaps as the first version did', () => {
  for (const item of course.items) {
    for (const text of [item.lt, item.en]) {
      expect(normalise(text)).toBe(original.norm(text));
      expect(fold(text)).toBe(original.fold(text));
    }
    if (item.kind !== 'drill') continue;
    const { pre, stem, end, post } = original.gapOf(item);
    expect(splitDrill(item)).toEqual({ before: pre, stem, answer: end, after: post });
  }
});
