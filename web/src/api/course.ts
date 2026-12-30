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

/** Gets lessons whole, so that one that has started doesn't need a connection, and the notes of a topic. */
const loaderFor = (version: number): CourseLoader => ({
  async lesson(lessonId) {
    const params = { path: { version, lessonId } };
    return found(`Lesson ${lessonId}`, await api.GET('/api/course/{version}/lessons/{lessonId}', { params }));
  },
  async topic(topicId) {
    const params = { path: { version, topicId } };
    return found(`Topic ${topicId}`, await api.GET('/api/course/{version}/topics/{topicId}', { params }));
  },
});

/** The live version of the course. Everything comes from that version until the site is opened again. */
export async function loadCourse(): Promise<{ course: Course; load: CourseLoader }> {
  const { version, levels } = needed('The course', await api.GET('/api/course'));
  const params = { path: { version } };
  const { items } = needed('The lines', await api.GET('/api/course/{version}/items', { params }));
  return { course: createCourse({ levels, items }), load: loaderFor(version) };
}
