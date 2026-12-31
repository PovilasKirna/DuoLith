import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import {
  type AdminTopic,
  addTopic,
  changeTopic,
  NotAccepted,
  PanelClosed,
  type TopicPlan,
} from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { useCheck } from '../CheckData';
import { readCourseSearch } from '../courseSearch';
import { LineLayout, Messages, Notice } from '../line/LineLayout';
import { useStayOnPage } from '../line/useStayOnPage';
import { useAdmin } from '../useAdmin';
import { emptyPlan, isFilledIn, isSame, planOf } from './plan';
import { TopicFields } from './TopicFields';

const FAILED = 'That didn’t work. Try again.';
const REFUSED = 'The server can’t save a topic like this. Check that nothing is empty.';
const NOT_POSSIBLE =
  'That isn’t possible. Only an empty lesson at the end can go, and the topic before it has to be in the same level.';
const CHANGED = 'Someone has just changed this topic, so yours wasn’t saved. This is how it is now.';

const DETAIL = {
  new: 'Its lines come after this.',
  waiting: 'Learners don’t have it yet, so all of it can still change.',
  ready: 'Learners don’t have it yet, so all of it can still change.',
  live: 'Learners get the changes with the next release.',
};

/** Makes a topic, after the one that was open. */
export function NewTopicPage() {
  const { topics } = useCheck();
  const search = readCourseSearch(useSearch({ strict: false }));
  const before = topics.find(({ id }) => id === search.topic) ?? topics[0];
  useTitle('New topic');
  return before ? (
    <TopicEditor topic={null} start={emptyPlan(before)} back={before} />
  ) : (
    <NotFoundPage as="div" />
  );
}

/** Changes the name of a topic, and its place while learners don't have it. */
export function EditTopicPage() {
  const { topics } = useCheck();
  const { topicId } = useParams({ strict: false });
  const topic = topics.find(({ id }) => id === topicId);
  useTitle(topic?.name ?? 'Topic');
  if (!topic) return <NotFoundPage as="div" />;
  return <TopicEditor key={topic.id} topic={topic} start={planOf(topic, topics)} back={topic} />;
}

type Props = { topic: AdminTopic | null; start: TopicPlan; back: AdminTopic };

function TopicEditor({ topic, start, back }: Props) {
  const wide = useIsWide();
  const navigate = useNavigate();
  const { close } = useAdmin();
  const { topics, reload, editing } = useCheck();
  const [written, setWritten] = useState<TopicPlan | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const plan = written ?? start;
  const isUnsaved = !isSame(plan, start);
  useStayOnPage(isUnsaved);

  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const answer = topic ? await changeTopic(topic.id, start, plan) : await addTopic(plan);
      if (answer === 'not-possible') setProblem(NOT_POSSIBLE);
      // Also when nobody can change the course here any more, and then the page says so.
      await reload();
      if (answer === 'changed-since') {
        setWritten(null);
        setProblem(CHANGED);
      }
      const id = typeof answer === 'object' ? answer.id : answer === 'saved' && topic?.id;
      if (id) await navigate({ to: '/admin/course', search: { topic: id } });
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(error instanceof NotAccepted ? REFUSED : FAILED);
    } finally {
      setBusy(false);
    }
  }

  const isFixed = editing === 'off' || isBusy;
  const title = topic ? 'Change the topic' : 'New topic';
  return (
    <LineLayout
      title={title}
      heading={title}
      detail={DETAIL[topic?.state ?? 'new']}
      topic={back}
      messages={<Messages problem={problem} />}
      about={<Notice editing={editing} />}
      buttons={
        <Button
          size={wide ? 'side' : 'half'}
          disabled={isFixed || !isUnsaved || !isFilledIn(plan)}
          onClick={save}
        >
          {topic ? 'Save' : 'Make it'}
        </Button>
      }
      fields={
        <TopicFields topic={topic} topics={topics} plan={plan} onChange={setWritten} isFixed={isFixed} />
      }
      found={null}
      tried={topic?.state !== 'live' && <WhenLearnersGetIt />}
    />
  );
}

const WhenLearnersGetIt = () => (
  <Card>
    <CardTitle>When learners get it</CardTitle>
    <p>
      A new topic stays out of every release until each lesson has lines, and all of them are ready. Someone
      who is further along isn’t sent back: it’s open to them, and their path goes on where it was.
    </p>
  </Card>
);
