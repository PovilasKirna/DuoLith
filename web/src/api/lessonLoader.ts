import type { Course, LoadLesson } from '@/app/services';
import { api } from './client';

async function fetchLiveVersion(): Promise<number> {
  const { data, response } = await api.GET('/api/course');
  if (!data) throw new Error(`The course: ${response.status}`);
  return data.version;
}

/**
 * Gets lessons whole, so that one that has started doesn't need a connection. Every lesson comes from the version of
 * the course that was live when the page was opened.
 */
export function createLessonLoader(course: Course): LoadLesson {
  let version: Promise<number> | undefined;
  const liveVersion = () => {
    version ??= fetchLiveVersion().catch((error: unknown) => {
      version = undefined;
      throw error;
    });
    return version;
  };
  // Asked early, because the API may have to wake up. If it fails, the first lesson asks again.
  liveVersion().catch(() => {});

  return async (lessonId) => {
    const path = { version: await liveVersion(), lessonId };
    const { data, response } = await api.GET('/api/course/{version}/lessons/{lessonId}', {
      params: { path },
    });
    if (response.status === 404) return null;
    if (!data) throw new Error(`Lesson ${lessonId}: ${response.status}`);
    course.addItems([...data.items, ...data.wrongOptions]);
    return data;
  };
}
