import type { Course, CourseLoader } from '@/app/services';
import { api } from './client';

async function fetchLiveVersion(): Promise<number> {
  const { data, response } = await api.GET('/api/course');
  if (!data) throw new Error(`The course: ${response.status}`);
  return data.version;
}

/** What the API sent, or null when it has no such thing. Throws when it failed. */
function found<T>(what: string, { data, response }: { data?: T; response: Response }): T | null {
  if (response.status === 404) return null;
  if (!data) throw new Error(`${what}: ${response.status}`);
  return data;
}

/**
 * Gets lessons whole, so that one that has started doesn't need a connection, and the notes of a topic. Everything
 * comes from the version of the course that was live when the page was opened.
 */
export function createCourseLoader(course: Course): CourseLoader {
  let version: Promise<number> | undefined;
  const liveVersion = () => {
    version ??= fetchLiveVersion().catch((error: unknown) => {
      version = undefined;
      throw error;
    });
    return version;
  };
  // Asked early, because the API may have to wake up. If it fails, the first page that needs it asks again.
  liveVersion().catch(() => {});

  return {
    async lesson(lessonId) {
      const path = { version: await liveVersion(), lessonId };
      const answer = await api.GET('/api/course/{version}/lessons/{lessonId}', { params: { path } });
      const content = found(`Lesson ${lessonId}`, answer);
      if (content) course.addItems([...content.items, ...content.wrongOptions]);
      return content;
    },
    async topic(topicId) {
      const path = { version: await liveVersion(), topicId };
      const answer = await api.GET('/api/course/{version}/topics/{topicId}', { params: { path } });
      const notes = found(`Topic ${topicId}`, answer);
      if (notes) course.addItems(notes.items);
      return notes;
    },
  };
}
