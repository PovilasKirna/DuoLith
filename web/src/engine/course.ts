import type { Course } from '@/app/services';
import type { CourseData } from '@/types';

export function createCourse({ levels, items }: CourseData): Course {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const lessons = levels.flatMap((level) => level.topics).flatMap((topic) => topic.lessons);
  const lessonById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  return {
    levels,
    items,
    item(id) {
      const item = itemById.get(id);
      if (!item) throw new Error(`No item ${id}`);
      return item;
    },
    lesson: (id) => lessonById.get(id),
  };
}
