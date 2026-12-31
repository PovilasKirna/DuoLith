import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { AdminLine, AdminTopic, LineToEdit, WrittenLine } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { useCheck } from '../CheckData';
import { LineBadges } from '../CourseLines';
import { capital, KINDS } from '../words';
import { DrillChoices } from './DrillChoices';
import { LineConflict } from './LineConflict';
import { LineFields } from './LineFields';
import { inWords, LineHistory } from './LineHistory';
import { LineProblems } from './LineProblems';
import { LineSound } from './LineSound';
import { TryLine } from './TryLine';
import { type LineEditing, useLine } from './useLine';
import { usePreview } from './usePreview';
import { isFilledIn, replaceWord, whereIn } from './written';

/** One line of the course: correct it, try it, and see who changed it. */
export function LinePage() {
  const { lineId = '' } = useParams({ strict: false });
  return <OneLine key={lineId} id={lineId} />;
}

function OneLine({ id }: { id: string }) {
  const { everyLine, topics } = useCheck();
  const editing = useLine(id);
  const { line, written } = editing;
  const listed = everyLine.find((one) => one.id === id);
  useTitle('Correct a line');

  if (line === 'failed') return <ErrorPage as="div" onRetry={editing.load} />;
  if (line === 'unknown') return <NotFoundPage as="div" />;
  if (!line || !written) return <LoadingPage as="div" />;
  // It was added a moment ago, by someone else.
  if (!listed) return <ErrorPage as="div" onRetry={() => location.reload()} />;
  return <Editor line={line} listed={listed} written={written} topics={topics} editing={editing} />;
}

type Props = {
  line: LineToEdit;
  /** The same line in the list of all of them, which knows its recording. */
  listed: AdminLine;
  written: WrittenLine;
  topics: AdminTopic[];
  editing: LineEditing;
};

function Editor({ line, listed, written, topics, editing }: Props) {
  const wide = useIsWide();
  const { said } = useCheck();
  const [isLooking, setLooking] = useState(false);
  const { finished, problems, isFailed, isOld } = usePreview(line, written, editing.words);
  const { isBusy, isUnsaved, conflict } = editing;
  const isFixed = line.editing === 'off';
  const canSave = !isFixed && !isBusy && isFilledIn(written);
  const topic = topics.find(({ id }) => id === line.topicId);
  const [last] = line.history;

  const badges = <LineBadges line={listed} state={said.stateOf(listed)} />;
  const buttons = (
    <>
      <Button
        variant="secondary"
        size={wide ? 'side' : 'half'}
        disabled={!canSave || (!isUnsaved && line.isHeld)}
        onClick={() => editing.save(true)}
      >
        Not ready yet
      </Button>
      <Button
        size={wide ? 'side' : 'half'}
        disabled={!canSave || (!isUnsaved && !line.isHeld)}
        onClick={() => editing.save(false)}
      >
        Save
      </Button>
    </>
  );
  const messages = (
    <div className="flex flex-col gap-2 text-center empty:hidden lg:text-left">
      {editing.problem && <Problem>{editing.problem}</Problem>}
      <p role="status" className="font-semibold text-right-ink empty:hidden">
        {editing.news}
      </p>
    </div>
  );
  const about = (
    <>
      <Notice line={line} />
      {isFailed && (
        <p className="text-muted">This text couldn’t be checked just now. You can still save it.</p>
      )}
    </>
  );
  const fields = <LineFields line={written} onChange={editing.write} isFixed={isFixed || isBusy} />;
  const found = (
    <LineProblems
      problems={problems}
      isFixed={isFixed || isBusy}
      isHeld={line.isHeld}
      onReplace={(wrong, right) => editing.write(replaceWord(written, wrong, right))}
      onAllow={editing.allow}
    />
  );
  const tried =
    written.kind === 'frame' || written.kind === 'drill' ? (
      <DrillChoices
        drill={finished?.kind === 'drill' ? finished : null}
        written={written}
        isOld={isOld}
        isFixed={isFixed || isBusy}
        onChange={editing.write}
      />
    ) : (
      <TryLine item={finished} />
    );
  const sound = <LineSound line={listed} isUnsaved={isUnsaved} />;
  const links = (
    <div className="-mx-2 flex flex-wrap gap-x-3 gap-y-1">
      <Button variant="link" size="sm" onClick={() => setLooking(true)}>
        <Icon name="clock" size={20} />
        History of this line
      </Button>
      {isUnsaved && (
        <Button variant="link" size="sm" disabled={isBusy} onClick={editing.undo}>
          <Icon name="back" size={20} />
          Go back to the saved text
        </Button>
      )}
      {!isFixed && (
        <Button variant="link" size="sm" disabled={isBusy} onClick={() => editing.takeOut(!line.isOut)}>
          <Icon name={line.isOut ? 'plus' : 'x'} size={20} />
          {line.isOut ? 'Bring it back into the course' : 'Take it out of the course'}
        </Button>
      )}
    </div>
  );
  const dialogs = (
    <>
      {isLooking && (
        <LineHistory
          events={line.history}
          isFixed={isFixed}
          isBusy={isBusy}
          onBringBack={(before) => {
            editing.write(before);
            setLooking(false);
          }}
          onClose={() => setLooking(false)}
        />
      )}
      {conflict && (
        <LineConflict
          mine={written}
          theirs={conflict.line}
          again={
            conflict.action.kind === 'save'
              ? 'Save mine instead'
              : conflict.action.isOut
                ? 'Take it out anyway'
                : 'Bring it back anyway'
          }
          isBusy={isBusy}
          onTheirs={editing.takeTheirs}
          onAgain={editing.insist}
          onClose={editing.leaveConflict}
        />
      )}
    </>
  );

  if (wide)
    return (
      <div className="flex flex-1 flex-col gap-6 px-8 pt-7.5 pb-10">
        <header className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <BackLink topic={topic} isNamed />
            <h1 lang="lt" className="text-3xl leading-tight font-extrabold wrap-anywhere">
              {listed.lt}
            </h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-muted">
              {`${KINDS[listed.kind]} in ${whereIn(line, topics)}.`}
              {last && ` ${capital(inWords(last))}.`}
              {badges}
            </p>
          </div>
          <div className="flex flex-none gap-3">{buttons}</div>
        </header>
        <div className="flex flex-col gap-3 empty:hidden">
          {messages}
          {about}
        </div>
        <div className="flex items-start gap-6">
          <div className="flex min-w-0 flex-[1.8] flex-col gap-6">
            <Card className="gap-4.5">{fields}</Card>
            {sound}
            {links}
          </div>
          <div className="flex min-w-72 flex-1 flex-col gap-6">
            {tried}
            {found}
          </div>
        </div>
        {dialogs}
      </div>
    );

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pt-4">
      <header className="flex min-h-11 items-center gap-1.5">
        <BackLink topic={topic} />
        <h1 className="flex-1 text-xl font-bold">Correct a line</h1>
        {badges}
      </header>
      {about}
      {fields}
      {found}
      {sound}
      {tried}
      {links}
      <div className="sticky bottom-0 -mx-5 mt-auto flex flex-col gap-3 bg-ground px-5 pt-3 pb-6 low:static">
        {messages}
        <div className="flex gap-3">{buttons}</div>
      </div>
      {dialogs}
    </div>
  );
}

function BackLink({ topic, isNamed = false }: { topic?: AdminTopic; isNamed?: boolean }) {
  return (
    <div className="-ml-2.5 flex">
      <Button asChild variant={isNamed ? 'link' : 'ghost'} size={isNamed ? 'sm' : 'icon'}>
        <Link
          to="/admin/course"
          search={topic ? { topic: topic.id } : {}}
          aria-label={`Back to ${topic?.name ?? 'the course'}`}
        >
          <Icon name="back" size={isNamed ? 18 : 24} />
          {isNamed && <span lang="lt">{topic?.name ?? 'Course'}</span>}
        </Link>
      </Button>
    </div>
  );
}

/** What someone has to know before they write anything. */
function Notice({ line }: { line: LineToEdit }) {
  const words = [
    line.isOut && 'This line is out of the course.',
    line.editing === 'off' &&
      'The course still comes from the files of the project, so nothing can be changed here yet.',
    line.editing === 'until-deployment' &&
      'This is only for trying out. The next deployment puts the course back as it is in the files of the project.',
  ].filter(Boolean);
  return words.length ? (
    <p className="rounded-2xl bg-sun px-4 py-3 leading-snug text-sun-ink">{words.join(' ')}</p>
  ) : null;
}
