import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { CourseData, Item, VoiceClip } from '../../web/src/types';

/* A learner who knows every answer. It reads the screen and listens, and never looks inside the app. */

const read = (name: string) => JSON.parse(readFileSync(`web/src/content/${name}.json`, 'utf8'));
const { items } = read('course') as CourseData;
const voice = Object.entries(read('voice') as Record<string, VoiceClip>);

const plain = (text: string) => text.replace(/[[\]]/g, '');
const wordsOf = (text: string) => plain(text).match(/[\p{L}\p{N}’'-]+/gu) ?? [];
const gapOf = (item: Item) => /\[(.*?)\]/.exec(item.lt)?.[1] ?? '';

function find(what: string, test: (item: Item) => boolean): Item {
  const item = items.find(test);
  if (!item) throw new Error(`No line for “${what}”`);
  return item;
}

/** Notes which clip the page plays, by its size. Call it before the first page is opened. */
export async function listen(page: Page) {
  await page.addInitScript(() => {
    const sizes = new WeakMap<AudioBuffer, number>();
    const { decodeAudioData } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.decodeAudioData = async function (bytes: ArrayBuffer) {
      const size = bytes.byteLength; // Decoding empties the bytes.
      const buffer: AudioBuffer = await decodeAudioData.call(this, bytes);
      sizes.set(buffer, size);
      return buffer;
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...when) {
      const size = this.buffer && sizes.get(this.buffer);
      if (size) document.documentElement.dataset.heard = String(size);
      start.apply(this, when);
    };
  });
}

async function hear(page: Page): Promise<string> {
  // The line may have been said a moment ago, in the exercise before, so ask for it again.
  await page.evaluate(() => delete document.documentElement.dataset.heard);
  await page.getByRole('button', { name: 'Listen', exact: true }).click();
  const size = await page.waitForFunction(() => Number(document.documentElement.dataset.heard));
  const length = await size.jsonValue();
  const clip = voice.find(([, each]) => each.length === length);
  if (!clip) throw new Error(`No clip of ${length} bytes`);
  return clip[0];
}

const main = (page: Page) => page.getByRole('main');
const titleOf = (page: Page) => main(page).getByRole('heading', { level: 1 }).innerText();
const prompt = async (page: Page, lang: 'lt' | 'en') =>
  (await main(page).locator(`p[lang=${lang}]`).first().innerText()).trim();
const options = (page: Page) => main(page).locator('button[aria-pressed]');
const option = (page: Page, text: string) =>
  options(page).filter({ has: page.getByText(text, { exact: true }) });
/** An option without its number key. */
const optionTexts = (page: Page) => options(page).locator('span:not([aria-hidden]):not(:has(span))').allInnerTexts();
const tiles = (page: Page) => main(page).getByRole('group', { name: 'Words to use' }).getByRole('button');

async function build(page: Page, words: string[]) {
  for (const word of words) {
    const texts = await tiles(page).evaluateAll((all) => all.map((tile) => tile.firstChild?.textContent ?? ''));
    const index = texts.findIndex((text) => text.toLowerCase() === word.toLowerCase());
    if (index < 0) throw new Error(`No tile “${word}” in ${texts.join(', ')}`);
    await tiles(page).nth(index).click();
  }
}

/** Finds the drill from its line with the gap. */
async function drillOnScreen(page: Page): Promise<Item> {
  const line = main(page).locator('p[lang=lt]').last();
  const shown = await line.evaluate((p) => {
    const copy = p.cloneNode(true) as HTMLElement;
    for (const hidden of copy.querySelectorAll('.sr-only')) hidden.remove();
    return (copy.textContent ?? '').replace('\u00a0', '_');
  });
  return find(shown, (item) => item.kind === 'drill' && item.lt.replace(/\[.*?\]/, '_') === shown);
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
  return gapOf(await drillOnScreen(page));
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
      await option(page, find(lt, (i) => i.kind === 'word' && i.lt === lt && meanings.includes(i.en)).en).click();
    }
    return title; // It checks itself.
  }
  const phraseMeaning = (en: string) => find(en, (i) => i.kind === 'phrase' && i.en === en).lt;
  if (title === 'Type what you hear') await page.getByLabel('Your answer').fill(await hear(page));
  else if (title === 'Type it in Lithuanian')
    await page.getByLabel('Your answer').fill(phraseMeaning(await prompt(page, 'en')));
  else if (title === 'Tap what you hear') await build(page, wordsOf(await hear(page)));
  else if (title === 'Say it in Lithuanian') await build(page, wordsOf(phraseMeaning(await prompt(page, 'en'))));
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

export const inLesson = async (page: Page) => (await page.getByRole('button', { name: 'Quit lesson' }).count()) > 0;

/** Plays the open lesson to its results with only right answers, and returns the exercises it met. */
export async function playLesson(page: Page): Promise<string[]> {
  const met: string[] = [];
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
  while (await inLesson(page)) {
    if (met.length > 40) throw new Error('The lesson does not end');
    met.push(await answer(page));
    await expect(next).toBeVisible();
    await expect(page.getByText('Not quite')).toHaveCount(0);
    await next.click();
  }
  return met;
}
