import { useLocation } from '@tanstack/react-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { type Answers, type CourseChanges, PanelClosed, readAnswers, readChanges } from '@/api/admin';
import { useAdmin } from './useAdmin';

type News = {
  /** What the next release has. Null until it's there. */
  changes: CourseChanges | null;
  answers: Answers | null;
  /** Also when only one of them didn't load. */
  isFailed: boolean;
  /** For after something was done about them. It never fails. */
  read: () => Promise<void>;
};

export const NewsContext = createContext<News | null>(null);

/** What waits for someone, for the menu and the start page. */
export function useNews(): News {
  const news = useContext(NewsContext);
  if (!news) throw new Error('Not in the admin panel');
  return news;
}

/** Asks for it on each page, because someone else can have done something too. */
export function useNewsOfPanel(): News {
  const { me, close } = useAdmin();
  const path = useLocation({ select: (location) => location.pathname });
  const [news, setNews] = useState<Omit<News, 'read'>>({ changes: null, answers: null, isFailed: false });
  const latest = useRef(0);
  const [seesChanges, seesAnswers] = [me.rights.includes('edit-course'), me.rights.includes('see-insights')];

  const read = useCallback(async () => {
    const turn = ++latest.current;
    const [changes, answers] = await Promise.allSettled([
      seesChanges ? readChanges() : null,
      seesAnswers ? readAnswers() : null,
    ]);
    if (turn !== latest.current) return;
    const problems = [changes, answers].flatMap((one) => (one.status === 'rejected' ? [one.reason] : []));
    const closed = problems.find((problem) => problem instanceof PanelClosed);
    if (closed) return close(closed.why);
    // Old numbers are better than none.
    setNews((old) => ({
      changes: changes.status === 'fulfilled' ? changes.value : old.changes,
      answers: answers.status === 'fulfilled' ? answers.value : old.answers,
      isFailed: problems.length > 0,
    }));
  }, [seesChanges, seesAnswers, close]);

  // biome-ignore lint/correctness/useExhaustiveDependencies(path): another page
  useEffect(() => void read(), [read, path]);
  return { ...news, read };
}

/** The lines that go out with the next release. */
export const goingIn = ({ lines }: CourseChanges) => lines.filter(({ waits }) => !waits);
/** The topics that are new in it, or have another text. */
export const topicsGoingIn = ({ topics }: CourseChanges) => topics.filter(({ state }) => state !== 'waiting');
