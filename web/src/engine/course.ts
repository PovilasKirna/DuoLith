import type { Course } from '@/app/services';
import type { CourseData, Item, ItemId, Lesson, Topic } from '@/types';

function lessonsIn(topic: Topic, level: number): Lesson[] {
  const shared = { topicId: topic.id, level };
  return [
    ...topic.lessons.map(
      (itemIds, i): Lesson => ({
        id: `${topic.id}-${i + 1}`,
        name: `Lesson ${i + 1}`,
        kind: 'new',
        itemIds,
        ...shared,
      }),
    ),
    {
      id: `${topic.id}-r`,
      name: 'Review',
      kind: 'review',
      itemIds: [...new Set(topic.lessons.flat())],
      ...shared,
    },
  ];
}

export function createCourse(data: CourseData): Course {
  let { items } = data;
  const itemById = new Map<ItemId, Item>(items.map((item) => [item.id, item]));
  const byTopic = new Map<string, Lesson[]>();
  for (const level of data.levels)
    for (const topic of level.topics) byTopic.set(topic.id, lessonsIn(topic, level.number));
  const lessonById = new Map([...byTopic.values()].flat().map((lesson) => [lesson.id, lesson]));

  return {
    get items() {
      return items;
    },
    levels: data.levels,
    item(id) {
      const item = itemById.get(id);
      if (!item) throw new Error(`No item ${id}`);
      return item;
    },
    lesson: (id) => lessonById.get(id),
    addItems(added) {
      for (const item of added) itemById.set(item.id, item);
      items = [...itemById.values()];
    },
    lessonsOf: (topic) => byTopic.get(topic.id) ?? [],
  };
}

export async function loadCourse(): Promise<Course> {
  const { default: data } = await import('@/content/course.json');
  return createCourse(data as CourseData);
}
