import type { Course, CourseLoader } from '@/app/services';
import { createCourse } from '@/engine/course';
import type { Item, Level } from '@/types';
import { api, type Schema } from './client';

/* A page that is open while a new version comes online can get kinds of lines that only that one can show. */
const KINDS: readonly string[] = [
  'word',
  'phrase',
  'drill',
  'table',
  'pair',
  'number',
  'talk',
] satisfies Item['kind'][];
const knownIn = (items: Schema<'Item'>[]) => items.filter((item): item is Item => KINDS.includes(item.kind));

/** The levels without other lines than these, and without steps that have none left. */
function levelsWith(items: Item[], levels: Level[]): Level[] {
  const known = new Set(items.map(({ id }) => id));
  const topicsOf = (level: Level) =>
    level.topics.map((topic) => ({
      ...topic,
      lessons: topic.lessons
        .map((lesson) => ({ ...lesson, itemIds: lesson.itemIds.filter((id) => known.has(id)) }))
        .filter(({ itemIds }) => itemIds.length),
    }));
  return levels.map((level) => ({ ...level, topics: topicsOf(level) }));
}

/** What the API sent, or null when it has no such thing. Throws when it failed. */
function found<T>(what: string, { data, response }: { data?: T; response: Response }): T | null {
  if (response.status === 404) return null;
  if (!data) throw new Error(`${what}: ${response.status}`);
  return data;
}

function needed<T>(what: string, answer: { data?: T; response: Response }): T {
  if (!answer.data) throw new Error(`${what}: ${answer.response.status}`);
  return answer.data;
}

/**
 * Gets lessons whole, so that one that has started doesn't need a connection, and the notes of a topic or a word. A browser keeps
 * these forever, so they can be from before steps had parts and all their kinds. The course itself is always from now.
 */
const loaderFor = (version: number, course: Course): CourseLoader => ({
  async lesson(lessonId) {
    const params = { path: { version, lessonId } };
    const answer = await api.GET('/api/course/{version}/lessons/{lessonId}', { params });
    const content = found(`Lesson ${lessonId}`, answer);
    return (
      content && {
        ...content,
        items: knownIn(content.items),
        wrongOptions: knownIn(content.wrongOptions),
        lesson: course.lesson(lessonId) ?? content.lesson,
      }
    );
  },
  async topic(topicId) {
    const params = { path: { version, topicId } };
    const answer = await api.GET('/api/course/{version}/topics/{topicId}', { params });
    const notes = found(`Topic ${topicId}`, answer);
    const topics = course.levels.flatMap((level) => level.topics);
    return (
      notes && {
        ...notes,
        items: knownIn(notes.items),
        topic: topics.find(({ id }) => id === topicId) ?? notes.topic,
      }
    );
  },
  async word(wordId) {
    const params = { path: { version, wordId } };
    const answer = await api.GET('/api/course/{version}/words/{wordId}', { params });
    const notes = found(`Word ${wordId}`, answer);
    const known = new Set(course.items.map(({ id }) => id));
    return notes && { forms: notes.forms, uses: notes.uses.filter(({ itemId }) => known.has(itemId)) };
  },
});

/** The live version of the course. Everything comes from that version until the site is opened again. */
export async function loadCourse(): Promise<{ version: number; course: Course; load: CourseLoader }> {
  const { version, levels } = needed('The course', await api.GET('/api/course'));
  const params = { path: { version } };
  const lines = needed('The lines', await api.GET('/api/course/{version}/items', { params }));
  const items = knownIn(lines.items);
  const course = createCourse({ levels: levelsWith(items, levels), items });
  return { version, course, load: loaderFor(version, course) };
}
