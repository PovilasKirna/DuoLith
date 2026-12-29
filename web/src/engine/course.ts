import type { Course } from '@/app/services';
import type { CourseData, Drill, Item, ItemId, Lesson, Topic } from '@/types';

/**
 * The generated file cuts "jis, ji and jie form" at its comma, which leaves "ji and jie form" looking like one more
 * ending to pick. Letter drills name none of their options, so an unnamed option after a named one is such a rest.
 */
function mendOptionNames(drill: Drill): Drill {
  const options: Drill['options'] = [];
  for (const option of drill.options) {
    const last = options.at(-1);
    if (last?.name && !option.name) last.name += `, ${option.text}`;
    else options.push({ ...option });
  }
  return { ...drill, options };
}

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
  const items = data.items.map((item) => (item.kind === 'drill' ? mendOptionNames(item) : item));
  const itemById = new Map<ItemId, Item>(items.map((item) => [item.id, item]));
  const byTopic = new Map<string, Lesson[]>();
  for (const level of data.levels)
    for (const topic of level.topics) byTopic.set(topic.id, lessonsIn(topic, level.number));
  const lessonById = new Map([...byTopic.values()].flat().map((lesson) => [lesson.id, lesson]));

  return {
    items,
    levels: data.levels,
    item(id) {
      const item = itemById.get(id);
      if (!item) throw new Error(`No item ${id}`);
      return item;
    },
    lesson: (id) => lessonById.get(id),
    lessonsOf: (topic) => byTopic.get(topic.id) ?? [],
  };
}

export async function loadCourse(): Promise<Course> {
  const { default: data } = await import('@/content/course.json');
  return createCourse(data as CourseData);
}
