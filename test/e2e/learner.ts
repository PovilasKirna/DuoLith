import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { load } from 'js-yaml';
import type { CourseData, Item } from '../../web/src/types';

/* A learner who knows every answer. It reads the screen and listens, and never looks inside the app. */

const read = (name: string) => JSON.parse(readFileSync(`web/src/content/${name}.json`, 'utf8'));
const { items } = read('course') as CourseData;

/** Every recording is the same beep here, with its hash behind it. So the tests need no store, and no real voices. */
const beep = readFileSync('test/e2e/beep.mp3');
const HASH_LENGTH = 64;
const recordings = load(readFileSync('course/recordings.yaml', 'utf8')) as Record<string, { hash: string }>;
const textByHash = new Map(Object.entries(recordings).map(([text, { hash }]) => [hash, text]));

/** Tells the learner about a line that only a test has, and which recording says it. */
export function teach(item: Item, hash?: string) {
  items.push(item);
  if (hash) textByHash.set(hash, item.lt);
}

const plain = (text: string) => text.replace(/[[\]]/g, '');
const wordsOf = (text: string) => plain(text).match(/[\p{L}\p{N}’'-]+/gu) ?? [];
const sameWords = (a: string, b: string) =>
  wordsOf(a).join(' ').toLowerCase() === wordsOf(b).join(' ').toLowerCase();
const gapOf = (item: Item) => /\[(.*?)\]/.exec(item.lt)?.[1] ?? '';

function find(what: string, test: (item: Item) => boolean): Item {
  const item = items.find(test);
  if (!item) throw new Error(`No line for “${what}”`);
  return item;
}

/** Answers for the store, and notes which recording a page plays. Call it before the first page is opened. */
export async function listen(page: Page) {
  const context = page.context();
  await context.route('**/recordings/*.mp3', (route) => {
    const hash = /(\w+)\.mp3$/.exec(route.request().url())?.[1] ?? '';
    return route.fulfill({ contentType: 'audio/mpeg', body: Buffer.concat([beep, Buffer.from(hash)]) });
  });
  await context.addInitScript((hashLength) => {
    const hashes = new WeakMap<AudioBuffer, string>();
    const { decodeAudioData } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.decodeAudioData = async function (bytes: ArrayBuffer) {
      const hash = new TextDecoder().decode(bytes.slice(-hashLength)); // Before decoding, which empties the bytes.
      const buffer: AudioBuffer = await decodeAudioData.call(this, bytes);
      hashes.set(buffer, hash);
      return buffer;
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...when) {
      const hash = this.buffer && hashes.get(this.buffer);
      if (hash) document.documentElement.dataset.heard = hash;
      start.apply(this, when);
    };
  }, HASH_LENGTH);
}

async function hear(page: Page): Promise<string> {
  // The line may have been said a moment ago, in the exercise before, so ask for it again.
  await page.evaluate(() => delete document.documentElement.dataset.heard);
  await page.getByRole('button', { name: 'Listen', exact: true }).click();
  const heard = await page.waitForFunction(() => document.documentElement.dataset.heard);
  const text = textByHash.get((await heard.jsonValue()) ?? '');
  if (!text) throw new Error('A recording that is not on the list');
  return text;
}

const main = (page: Page) => page.getByRole('main');
/** The title of the exercise. A lesson takes a moment to load, and the page before it has a title too. */
async function titleOf(page: Page) {
  await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
  return main(page).getByRole('heading', { level: 1 }).innerText();
}
const prompt = async (page: Page, lang: 'lt' | 'en') =>
  (await main(page).locator(`p[lang=${lang}]`).first().innerText()).trim();
const options = (page: Page) => main(page).locator('button[aria-pressed]');
const option = (page: Page, text: string) =>
  options(page).filter({ has: page.getByText(text, { exact: true }) });
/** The options without their number keys and drawings. */
const optionTexts = async (page: Page) =>
  (await options(page).locator('span:not([aria-hidden]):not(:has(span))').allInnerTexts()).filter(Boolean);
const tiles = (page: Page) => main(page).getByRole('group', { name: 'Words to use' }).getByRole('button');

async function build(page: Page, words: string[]) {
  for (const word of words) {
    const texts = await tiles(page).evaluateAll((all) =>
      all.map((tile) => tile.firstChild?.textContent ?? ''),
    );
    const index = texts.findIndex((text) => text.toLowerCase() === word.toLowerCase());
    if (index < 0) throw new Error(`No tile “${word}” in ${texts.join(', ')}`);
    await tiles(page).nth(index).click();
  }
}

/** The ending for the gap in the line on screen. Two words can share a line, as in kat[ė] and kat[ytė]. */
async function rightEnding(page: Page, offered: string[]): Promise<string> {
  const line = main(page).locator('p[lang=lt]').last();
  const shown = await line.evaluate((p) => {
    const copy = p.cloneNode(true) as HTMLElement;
    for (const hidden of copy.querySelectorAll('.sr-only')) hidden.remove();
    return (copy.textContent ?? '').replace('\u00a0', '_');
  });
  const fits = (i: Item) => i.lt.replace(/\[.*?\]/, '_') === shown && offered.includes(gapOf(i));
  return gapOf(find(shown, (i) => i.kind === 'drill' && fits(i)));
}

/** The option that is right, for exercises with options. */
async function rightOption(page: Page, title: string): Promise<string> {
  const shown = await optionTexts(page);
  const picture = /^Which one is “(.+)”\?$/.exec(title)?.[1];
  if (picture) return find(picture, (i) => i.kind === 'word' && i.en === picture && shown.includes(i.lt)).lt;
  if (title === 'What does it mean?') {
    const lt = await prompt(page, 'lt');
    return find(lt, (i) => i.kind === 'word' && i.lt === lt && shown.includes(i.en)).en;
  }
  const isPair = items.some((i) => i.kind === 'pair' && i.question === title);
  if (isPair) {
    const lt = await prompt(page, 'lt');
    return find(lt, (i) => i.kind === 'pair' && plain(i.lt) === lt).en;
  }
  if (items.some((i) => i.kind === 'number' && i.question === title)) {
    const isWritten = await main(page).locator('p[lang=lt]').count();
    const said = isWritten ? await prompt(page, 'lt') : await hear(page);
    const number = find(said, (i) => i.kind === 'number' && sameWords(i.lt, said));
    return number.kind === 'number' ? number.shows : '';
  }
  const questions = items.flatMap((i) => (i.kind === 'talk' ? i.questions : []));
  const asked = questions.find(({ question, answer }) => question === title && shown.includes(answer));
  return asked ? asked.answer : rightEnding(page, shown);
}

/** The forms that are missing in the table on screen, from top to bottom. */
async function missingForms(page: Page): Promise<string[]> {
  const verb = await main(page).locator('b[lang=lt]').innerText();
  const rows = await main(page).locator('tbody td').allInnerTexts();
  const shown = rows.filter((text) => text !== 'Empty');
  const fits = (i: Item) =>
    i.kind === 'table' && i.lt === verb && shown.every((form) => i.forms.includes(form));
  const table = find(verb, fits);
  return table.kind === 'table' ? table.forms.filter((_, at) => rows[at] === 'Empty') : [];
}

const check = (page: Page) => page.getByRole('button', { name: 'Check', exact: true }).click();

/** Answers the exercise on screen and returns its title. */
export async function answer(page: Page): Promise<string> {
  const title = await titleOf(page);
  if (title === 'Match the pairs') {
    const side = (name: string) =>
      main(page).getByRole('group', { name }).locator('button > [lang]').allInnerTexts();
    const meanings = await side('Meanings');
    for (const lt of await side('Lithuanian words')) {
      await option(page, lt).click();
      await option(
        page,
        find(lt, (i) => i.kind === 'word' && i.lt === lt && meanings.includes(i.en)).en,
      ).click();
    }
    return title; // It checks itself.
  }
  const phraseMeaning = (en: string) => find(en, (i) => i.kind === 'phrase' && i.en === en).lt;
  if (title === 'Type what you hear') await page.getByLabel('Your answer').fill(await hear(page));
  else if (title === 'Type it in Lithuanian')
    await page.getByLabel('Your answer').fill(phraseMeaning(await prompt(page, 'en')));
  else if (title === 'Tap what you hear') await build(page, wordsOf(await hear(page)));
  else if (title === 'Say it in Lithuanian')
    await build(page, wordsOf(phraseMeaning(await prompt(page, 'en'))));
  else if (title === 'Fill in the table') await build(page, await missingForms(page));
  else if (await options(page).count()) await option(page, await rightOption(page, title)).click();
  else {
    const lt = await prompt(page, 'lt');
    await build(page, wordsOf(find(lt, (i) => i.kind === 'phrase' && i.lt === lt).en));
  }
  await check(page);
  return title;
}

/** Gives a wrong answer. Matching pairs can't be failed, so there it answers rightly. */
export async function answerWrongly(page: Page): Promise<string> {
  const title = await titleOf(page);
  if (title === 'Match the pairs') return answer(page);
  if (await tiles(page).count()) await tiles(page).first().click();
  else if (await options(page).count()) {
    const right = await rightOption(page, title);
    const wrong = (await optionTexts(page)).find((text) => text !== right) ?? '';
    await option(page, wrong).click();
  } else await page.getByLabel('Your answer').fill('ne');
  await check(page);
  return title;
}

/** Which moment fills the screen. */
export const momentOn = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('[data-moment]')?.dataset.moment);

/** Ends a moment that fills the screen, if there is one. */
export const skipMoment = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('[data-moment]')?.click());

export const inLesson = async (page: Page) =>
  (await page.getByRole('button', { name: 'Quit lesson' }).count()) > 0;

/**
 * Plays the open lesson to its results with only right answers, and returns the exercises it met. `next` comes after
 * every Continue, where a moment can be.
 */
export async function playLesson(page: Page, next: (page: Page) => Promise<void> = skipMoment) {
  const met: string[] = [];
  const goOn = page.getByRole('button', { name: 'Continue' });
  await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
  while (await inLesson(page)) {
    if (met.length > 40) throw new Error('The lesson does not end');
    met.push(await answer(page));
    await expect(goOn).toBeVisible();
    await expect(page.getByText('Not quite')).toHaveCount(0);
    await goOn.click();
    await next(page);
  }
  return met;
}
