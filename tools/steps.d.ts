import type { ItemId, Lesson } from '../web/src/types';

type Topic = { id: string; level: number; lessons: ItemId[][]; practice?: ItemId[][] };

declare function stepsOf(topics: Topic[], isDrill: (id: ItemId) => boolean): Lesson[][];
export = stepsOf;
