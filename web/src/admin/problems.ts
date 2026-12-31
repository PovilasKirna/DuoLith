import { linkOptions } from '@tanstack/react-router';
import type { AdminTopic, CourseChanges } from '@/api/admin';

/** Where a problem can be solved: at a topic, or at a line. */
export function placeOf({ id }: CourseChanges['problems'][number], topics: AdminTopic[]) {
  // Not looked up in the lines, because someone can have added one since they were loaded.
  return topics.some((topic) => topic.id === id)
    ? linkOptions({ to: '/admin/course', search: { topic: id } })
    : linkOptions({ to: '/admin/course/line/$lineId', params: { lineId: id } });
}
