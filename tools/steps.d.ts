import type { ItemId, Lesson } from '../web/src/types';

type Topic = { id: string; level: number; lessons: ItemId[][]; practice?: ItemId[][] };

type Is = (id: ItemId) => boolean;

declare function stepsOf(topics: Topic[], isDrill: Is, isTalk: Is): Lesson[][];
export = stepsOf;
