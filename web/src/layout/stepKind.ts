import type { LessonKind } from '@/types';
import type { IconName } from '@/ui/Icon';

/** What learners call each kind of step. */
export const kindName: Record<LessonKind, string> = {
  new: 'New',
  reminder: 'Reminder',
  variations: 'Practice',
  review: 'Test',
  practice: 'Practice',
};

export const kindIcon: Record<LessonKind, IconName> = {
  new: 'star',
  reminder: 'gym',
  variations: 'speech',
  review: 'flag',
  practice: 'gym',
};
