import type { Course, CourseLoader } from '@/app/services';
import { createCourse } from '@/engine/course';
import { api } from './client';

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
 * Gets lessons whole, so that one that has started doesn't need a connection, and the notes of a topic. A browser keeps
 * these forever, so they can be from before steps had parts and all their kinds. The course itself is always from now.
 */
const loaderFor = (version: number, course: Course): CourseLoader => ({
  async lesson(lessonId) {
    const params = { path: { version, lessonId } };
    const answer = await api.GET('/api/course/{version}/lessons/{lessonId}', { params });
    const content = found(`Lesson ${lessonId}`, answer);
    return content && { ...content, lesson: course.lesson(lessonId) ?? content.lesson };
  },
  async topic(topicId) {
    const params = { path: { version, topicId } };
    const answer = await api.GET('/api/course/{version}/topics/{topicId}', { params });
    const notes = found(`Topic ${topicId}`, answer);
    const topics = course.levels.flatMap((level) => level.topics);
    return notes && { ...notes, topic: topics.find(({ id }) => id === topicId) ?? notes.topic };
  },
});

/** The live version of the course. Everything comes from that version until the site is opened again. */
export async function loadCourse(): Promise<{ course: Course; load: CourseLoader }> {
  const { version, levels } = needed('The course', await api.GET('/api/course'));
  const params = { path: { version } };
  const { items } = needed('The lines', await api.GET('/api/course/{version}/items', { params }));
  const course = createCourse({ levels, items });
  return { course, load: loaderFor(version, course) };
}
