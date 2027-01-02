// @vitest-environment node

import { allLessons, contextWith, course, playsOf, seeded } from '@test/helpers/engine';
import { describe, expect, test } from 'vitest';
import {
  judge,
  markDrill,
  markMeaning,
  markNumber,
  markPair,
  markPicture,
  markSpelling,
  markTalk,
  splitDrill,
} from '@/engine/judge';
import { currentStep, progressShare, sessionReducer, startSession } from '@/engine/session';
import { buildSteps, type StepContext } from '@/engine/steps';
import { syllablesOf } from '@/engine/syllables';
import { markTable } from '@/engine/tables';
import { normalise, plain, wordsOf } from '@/engine/text';
import type {
  Drill,
  Item,
  Lesson,
  Pair,
  Play,
  SaidNumber,
  Step,
  StepType,
  Table,
  Talk,
  TalkQuestion,
  Verdict,
  Word,
} from '@/types';

/* Plays every lesson of every step as a learner would, using only what each step puts on the screen. */

const wordOf = (id: string) => course.item(id) as Word;

/** Picks the tiles that spell a line, each at most once. Fails when one is missing. */
function layTiles(tiles: string[], line: string): string {
  const left = [...tiles];
  const laid = wordsOf(line).map((word) => {
    const at = left.findIndex((tile) => normalise(tile) === normalise(word));
    if (at < 0) throw new Error(`No tile “${word}” for “${line}” in ${tiles.join(', ')}`);
    return left.splice(at, 1)[0];
  });
  return laid.join(' ');
}

const pick = <T>(options: T[], wanted: (option: T) => boolean): T => {
  const found = options.filter(wanted);
  if (found.length !== 1) throw new Error(`${found.length} options fit in ${options.join(', ')}`);
  return found[0] as T;
};

function answer(step: Step, right: boolean): Verdict {
  if (step.type === 'match') {
    // Matching checks itself and only ends when all pairs are found, so they have to be tellable apart.
    for (const side of ['lt', 'en'] as const) {
      const labels = step.itemIds.map((id) => course.item(id)[side]);
      expect(new Set(labels).size).toBe(labels.length);
    }
    return { ok: true };
  }
  const item: Item = course.item(step.itemId);
  switch (step.type) {
    case 'picture':
    case 'word': {
      const meanings = step.options.map((id) => course.item(id).en);
      expect(new Set(meanings).size).toBe(step.type === 'picture' ? 4 : 3);
      const picked = pick(
        step.options,
        (id) => right === (id === item.id) && (right || id === firstWrong(step)),
      );
      return (step.type === 'picture' ? markPicture : markMeaning)(wordOf(item.id), wordOf(picked));
    }
    case 'letter':
    case 'ending': {
      const { answer: end } = splitDrill(item as Drill);
      expect(new Set(step.options).size).toBe(step.options.length);
      const picked = right
        ? pick(step.options, (option) => option === end)
        : step.options.find((o) => o !== end);
      return markDrill(item as Drill, picked ?? '');
    }
    case 'syllables': {
      const word = wordOf(item.id);
      return markSpelling(word, right ? syllablesOf(word).join('') : step.tiles.join(''));
    }
    case 'meaning':
      return judge.english(right ? layTiles(step.tiles, item.en) : `${step.tiles[0]} ${step.tiles[0]}`, item);
    case 'sentence':
    case 'tapHear': {
      const text = right ? layTiles(step.tiles, plain(item.lt)) : `${step.tiles[0]} ${step.tiles[0]}`;
      return judge.lithuanian(text, item, { strict: true, heard: step.type === 'tapHear' });
    }
    case 'table': {
      const table = item as Table;
      const forms = step.gaps.map((at) => table.forms[at] ?? '');
      return markTable(table, step.gaps, right ? forms : forms.toReversed());
    }
    case 'pair': {
      const pair = item as Pair;
      return markPair(pair, right ? pair.en : pair.swapped);
    }
    case 'number': {
      const number = item as SaidNumber;
      return markNumber(number, right ? number.shows : (number.decoys[0] ?? ''));
    }
    case 'talk':
    case 'reply': {
      const asked = (item as Talk).questions[step.question] as TalkQuestion;
      return markTalk(asked, right ? asked.answer : (asked.wrong[0] ?? ''));
    }
    case 'card':
      throw new Error('Only a practice has cards');
    case 'typing':
      return judge.lithuanian(right ? plain(item.lt) : 'ne', item, { heard: step.heard });
  }
}
const firstWrong = (step: Extract<Step, { type: 'picture' | 'word' }>) =>
  step.options.find((id) => id !== step.itemId);

function play(lesson: Lesson, now: Play, context: StepContext, missChance: number) {
  const { random } = context;
  const types: StepType[] = [];
  let interludes = 0;
  let session = startSession(lesson, now, buildSteps(lesson, now, context), 5, 0);
  for (let turn = 0; session.phase !== 'finished'; turn++) {
    if (turn > 500) throw new Error(`${lesson.id} never ends`);
    if (session.phase === 'outOfHearts') session = sessionReducer(session, { type: 'hearts', hearts: 5 });
    if (session.phase === 'interlude') {
      interludes++;
      session = sessionReducer(session, { type: 'continue', now: turn });
    }
    const step = currentStep(session)?.step as Step;
    const right = step.type === 'match' || random() >= missChance;
    const verdict = answer(step, right);
    if (verdict.ok !== right)
      throw new Error(`${lesson.id}: ${JSON.stringify(step)} was marked ${verdict.ok}`);
    types.push(step.type);
    session = sessionReducer(session, { type: 'check', verdict });
    session = sessionReducer(session, { type: 'continue', now: turn });
  }
  expect(progressShare(session)).toBe(1);
  expect(interludes).toBe(session.mistakes ? 1 : 0);
  return { types, session };
}

const everything = allLessons.flatMap((lesson) => playsOf(lesson).map((now) => ({ lesson, now })));
const silent = { canHear: () => false, strengthOf: () => 1 };

describe('every lesson of every step', () => {
  test.each([
    ['with sound', contextWith()],
    ['without sound', contextWith(silent)],
  ])('can be finished with only right answers, %s', (_, context) => {
    const seen = new Set<StepType>();
    everything.forEach(({ lesson, now }, i) => {
      const { types, session } = play(lesson, now, { ...context, random: seeded(i) }, 0);
      expect(session.result).toMatchObject({ mistakes: 0, play: now });
      for (const type of types) seen.add(type);
    });
    // Someone new hasn't met a long word yet, so only the second learner builds one from its syllables.
    expect(seen.size).toBe(context.canHear('') ? 9 : 8);
    expect(seen.has('syllables')).toBe(context.strengthOf('') !== null);
  });

  test('can be finished with mistakes', () => {
    everything.forEach(({ lesson, now }, i) => {
      const { session } = play(lesson, now, contextWith({ random: seeded(1000 + i) }), 0.35);
      const missed = session.result?.answers.filter(({ ok }) => !ok).length ?? 0;
      expect(session.result?.mistakes).toBeGreaterThanOrEqual(missed);
      expect(session.queue.length).toBe(session.planned + session.mistakes);
    });
  });

  test.each([
    ['with sound', contextWith()],
    ['without sound', contextWith(silent)],
  ])('has a fair length and never asks for a line twice in a row, %s', (_, context) => {
    everything.forEach(({ lesson, now }, i) => {
      const steps = buildSteps(lesson, now, { ...context, random: seeded(i) });
      const name = `${lesson.id}, ${now.part} of ${now.parts}${now.isHard ? ', hard' : ''}`;
      expect(steps.length, name).toBeGreaterThanOrEqual(now.isHard ? 9 : 4);
      expect(steps.length, name).toBeLessThanOrEqual(now.isHard ? 20 : 10);
      const asked = steps.map((step) => (step.type === 'match' ? null : step.itemId));
      asked.forEach((id, n) => {
        if (id) expect(id, name).not.toBe(asked[n - 1]);
      });
    });
  });
});
