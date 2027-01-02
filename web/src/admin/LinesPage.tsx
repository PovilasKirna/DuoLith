import { Link } from '@tanstack/react-router';
import { useDeferredValue, useId, useState } from 'react';
import { useSound } from '@/app/services';
import { PageFooter } from '@/layout/Frame';
import { PlayButton } from '@/layout/Speaker';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import { Button, Buttons } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { AdminHeader } from './AdminFrame';
import { useCheck, WaitingNotice } from './CheckData';
import { TopicSelect, useChange, useChoice } from './ChoiceFields';
import { chosen, SHOWN_NAMES, type Shown } from './choice';
import { type Entry, isTalk } from './entries';
import { Field } from './Field';
import { useMakeMany } from './MakeMany';
import { useAdmin } from './useAdmin';
import { inWords, kindOf, oldInWords, saidBy, voiceName } from './words';

const AT_ONCE = 100;
const PAGE = '/admin/check/list';

/** All lines, for reading and searching. What it shows can also be listened to one by one. */
export function LinesPage() {
  const {
    entries,
    topics,
    said,
    many: { run: making },
  } = useCheck();
  const choice = useChoice();
  const wide = useIsWide();
  const change = useChange();
  const [shown, setShown] = useState(AT_ONCE);
  const id = useId();
  useTitle('Lines');
  // Typing stays quick, also while a thousand lines are drawn again.
  const settled = useDeferredValue(choice);
  const found = chosen({ entries, topics }, settled, said);
  const canListen = found.length > 0;
  const { me } = useAdmin();
  const isAboutSound = choice.show === 'sound' || choice.show === 'silent';
  const canMake = me.rights.includes('make-recordings');
  const many = useMakeMany({
    entries: found,
    isWanted: isAboutSound && canMake,
    isReady: settled === choice,
  });
  const listen = 'Listen to these';

  return (
    <div className="flex flex-1 flex-col gap-4.5 px-5 pt-4 lg:gap-6 lg:px-8 lg:pt-7.5 lg:pb-10">
      <AdminHeader title="Lines" detail="Read them, find them, and listen to what you’ve found.">
        {wide && (
          <div className="flex gap-3">
            {canListen ? (
              <Button asChild size="side" variant={many.button ? 'secondary' : 'default'}>
                <Link to="/admin/check" search={choice}>
                  {listen}
                </Link>
              </Button>
            ) : (
              <Button size="side" disabled>
                {listen}
              </Button>
            )}
            {many.button}
          </div>
        )}
      </AdminHeader>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-[2fr_1fr_1.5fr]">
        <div className="max-lg:col-span-2">
          <Field id={`${id}-topic`} label="Topic">
            <TopicSelect id={`${id}-topic`} page={PAGE} />
          </Field>
        </div>
        <Field id={`${id}-show`} label="Which">
          <Select
            id={`${id}-show`}
            value={choice.show ?? 'left'}
            onChange={({ target }) => change(PAGE, { show: target.value as Exclude<Shown, 'left'> })}
          >
            {Object.entries(SHOWN_NAMES).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-words`} label="With the words">
          <Input
            id={`${id}-words`}
            type="search"
            value={choice.words ?? ''}
            onChange={({ target }) => change(PAGE, { words: target.value })}
          />
        </Field>
      </div>
      <WaitingNotice />
      {many.state}
      <p role="status" className="font-semibold">
        {found.length === 1 ? 'One line' : `${found.length.toLocaleString('en-GB')} lines`}
      </p>
      {canListen && (
        <table className="w-full border-collapse text-left">
          <thead className="border-b-2 border-line text-sm text-muted max-lg:sr-only">
            <tr>
              <th className="w-16 py-2 font-semibold">Sound</th>
              <th className="py-2 pr-4 font-semibold">Line</th>
              <th className="py-2 pr-4 font-semibold max-lg:hidden">Topic</th>
              <th className="py-2 pr-4 font-semibold">Checked</th>
              {canMake && <th className="py-2 font-semibold max-lg:hidden">New ones</th>}
            </tr>
          </thead>
          <tbody>
            {found.slice(0, shown).map((entry) => (
              <LineRow key={entry.id} entry={entry} isBeingMade={entry.id === making?.current.id} />
            ))}
          </tbody>
        </table>
      )}
      {found.length > shown && (
        <Button variant="secondary" size="fit" className="mx-auto" onClick={() => setShown(shown + AT_ONCE)}>
          Show more
        </Button>
      )}
      {many.used}
      {(canListen || making) && !wide && (
        <PageFooter className="max-w-none border-t-2 border-line pb-5">
          <Buttons>
            {many.button}
            {canListen && (
              <Button asChild>
                <Link to="/admin/check" search={choice}>
                  {listen}
                </Link>
              </Button>
            )}
          </Buttons>
        </PageFooter>
      )}
    </div>
  );
}

function LineRow({ entry, isBeingMade }: { entry: Entry; isBeingMade: boolean }) {
  const { topics, said } = useCheck();
  const { me } = useAdmin();
  const choice = useChoice();
  const wide = useIsWide();
  const sound = useSound();
  const recording = said.heardIn(entry);
  const isNew = !!recording && recording !== entry.recording;
  const old = isNew && entry.recording ? oldInWords(said.soundOf(entry.recording.hash)) : null;
  const state = said.stateOf(entry);
  const by = saidBy(state);
  // A line of a talk without a sound isn't left, but nobody has checked it either.
  const isChecked = !state.isLeft && !state.isWrong && !!(state.text ?? state.sound);
  const canMake = me.rights.includes('make-recordings');
  const hasSound = entry.about !== 'text';
  const name = isTalk(entry) ? entry.en : entry.lt;
  const language = isTalk(entry) ? undefined : 'lt';
  const onPhone = isBeingMade
    ? 'Being made'
    : entry.newRecordings
      ? `${entry.newRecordings} new`
      : 'Make one';
  const open = (
    <Button asChild variant={wide ? 'secondary' : 'link'} size={wide ? 'side' : 'sm'}>
      <Link to="/admin/check/sound/$lineId" params={{ lineId: entry.id }} search={choice}>
        {wide ? 'Open' : onPhone}{' '}
        <span className="sr-only">
          the recordings of <span lang="lt">{name}</span>
        </span>
      </Link>
    </Button>
  );
  return (
    <tr className="border-b-2 border-line align-top last:border-0">
      <td className="w-16 py-3">
        {recording ? (
          <PlayButton text={name} play={() => sound.playFile(recording.hash)} />
        ) : (
          hasSound && <span className="text-sm text-muted">None</span>
        )}
      </td>
      <th scope="row" className="py-3 pr-4 font-normal wrap-anywhere">
        {me.rights.includes('edit-course') ? (
          <Link
            to="/admin/course/line/$lineId"
            params={{ lineId: entry.lineId }}
            lang={language}
            className="block text-lg leading-snug font-bold text-pick-text max-lg:-my-3 max-lg:py-3"
          >
            {name}
          </Link>
        ) : (
          <b lang={language} className="block text-lg leading-snug">
            {name}
          </b>
        )}
        {!isTalk(entry) && entry.en}
        <span className="block text-sm text-muted">
          {kindOf(entry)}
          {entry.inTalksBy && `, by ${voiceName(entry.inTalksBy)}`}
        </span>
      </th>
      <td lang="lt" className="py-3 pr-4 max-lg:hidden">
        {topics.find(({ id }) => id === entry.topicId)?.name}
      </td>
      <td className="w-[34%] py-3 text-sm wrap-anywhere">
        <span
          className={
            state.isWrong ? 'font-semibold text-wrong-ink' : isChecked ? 'text-right-ink' : 'text-muted'
          }
        >
          {isChecked && <Icon name="check" size={16} weight={3} className="mr-1 inline" />}
          {inWords(state, isNew ? 'a new one' : recording ? 'the usual one' : 'nothing', entry.about)}
        </span>
        {old && <span className="block text-wrong-ink">{old}</span>}
        {by && <span className="block text-muted">{by}</span>}
        {canMake && hasSound && !wide && <span className="-ml-2 flex">{open}</span>}
      </td>
      {canMake && wide && (
        <td className="w-px py-3 whitespace-nowrap">
          {hasSound && (
            <div className="flex items-center justify-between gap-4">
              <NewOnes count={entry.newRecordings} isBeingMade={isBeingMade} />
              {open}
            </div>
          )}
        </td>
      )}
    </tr>
  );
}

function NewOnes({ count, isBeingMade }: { count: number; isBeingMade: boolean }) {
  const look = 'rounded-lg px-2.5 py-1 text-sm font-semibold';
  if (isBeingMade)
    return (
      <span role="status" className={cn(look, 'bg-sun text-sun-ink')}>
        Being made
      </span>
    );
  if (!count) return <span className="text-sm text-muted">None</span>;
  return (
    <span className={cn(look, 'bg-pick text-pick-ink')}>
      {count === 1 ? '1 to hear' : `${count} to compare`}
    </span>
  );
}
