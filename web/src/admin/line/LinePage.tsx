import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { AdminLine, AdminTopic, LineToEdit, WrittenLine } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { useCheck } from '../CheckData';
import { LineBadges } from '../CourseLines';
import { entriesOf } from '../entries';
import { capital, KINDS } from '../words';
import { Finished } from './Finished';
import { LineConflict } from './LineConflict';
import { LineFields } from './LineFields';
import { inWords, LineHistory } from './LineHistory';
import { LineLayout, Messages, Notice, Unchecked } from './LineLayout';
import { LineProblems } from './LineProblems';
import { LineSound } from './LineSound';
import { LineTries } from './LineTries';
import { TalkSounds } from './TalkSounds';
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
  const messages = <Messages problem={editing.problem} news={editing.news} />;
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

  return (
    <LineLayout
      title="Correct a line"
      heading={<span lang="lt">{listed.lt}</span>}
      detail={`${KINDS[listed.kind]} in ${whereIn(line, topics)}.${last ? ` ${capital(inWords(last))}.` : ''}`}
      topic={topic}
      badges={<LineBadges line={listed} state={said.stateOfLine(listed)} />}
      messages={messages}
      about={
        <>
          <Notice editing={line.editing} isOut={line.isOut} />
          {isFailed && <Unchecked />}
        </>
      }
      buttons={buttons}
      fields={
        // A field can hold on to something that couldn't go into the text. That goes when the saved text comes back.
        <LineFields
          key={editing.replaced}
          line={written}
          onChange={editing.write}
          isFixed={isFixed || isBusy}
        />
      }
      found={
        <LineProblems
          problems={problems}
          isFixed={isFixed || isBusy}
          isHeld={line.isHeld}
          onReplace={(wrong, right) => editing.write(replaceWord(written, wrong, right))}
          onAllow={editing.allow}
        />
      }
      tried={
        <Finished
          finished={finished}
          written={written}
          isOld={isOld}
          isFixed={isFixed || isBusy}
          onChange={editing.write}
        />
      }
      sound={
        listed.talk ? (
          <TalkSounds line={listed} isUnsaved={isUnsaved} />
        ) : (
          entriesOf(listed).map((entry) => <LineSound key={entry.id} entry={entry} isUnsaved={isUnsaved} />)
        )
      }
      tries={<LineTries id={line.id} />}
      links={links}
    >
      {dialogs}
    </LineLayout>
  );
}
