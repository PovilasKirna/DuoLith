import { Link } from '@tanstack/react-router';
import { useDeferredValue, useId, useState } from 'react';
import type { AdminLine } from '@/api/admin';
import { useSound } from '@/app/services';
import { PlayButton } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { AdminHeader } from './AdminFrame';
import { useCheck, WaitingNotice } from './CheckData';
import { TopicSelect, useChange, useChoice } from './ChoiceFields';
import { chosen, SHOWN_NAMES, type Shown } from './choice';
import { useAdmin } from './useAdmin';
import { inWords, KINDS, saidBy } from './words';

const AT_ONCE = 100;
const PAGE = '/admin/check/list';

/** All lines, for reading and searching. What it shows can also be listened to one by one. */
export function LinesPage() {
  const { lines, topics, said } = useCheck();
  const choice = useChoice();
  const change = useChange();
  const [many, setMany] = useState(AT_ONCE);
  const id = useId();
  useTitle('Lines');
  // Typing stays quick, also while a thousand lines are drawn again.
  const found = chosen({ lines, topics }, useDeferredValue(choice), said);
  const canListen = found.length > 0;
  const listen = 'Listen to these';

  return (
    <div className="flex flex-1 flex-col gap-4.5 px-5 pt-4 lg:gap-6 lg:px-8 lg:pt-7.5 lg:pb-10">
      <AdminHeader title="Lines" detail="Read them, find them, and listen to what you’ve found." />
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-[2fr_1fr_1.5fr_auto] lg:items-end">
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
        <div className="max-lg:hidden">
          {canListen ? (
            <Button asChild size="side">
              <Link to="/admin/check" search={choice}>
                {listen}
              </Link>
            </Button>
          ) : (
            <Button size="side" disabled>
              {listen}
            </Button>
          )}
        </div>
      </div>
      <WaitingNotice />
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
              <th className="py-2 font-semibold">Checked</th>
            </tr>
          </thead>
          <tbody>
            {found.slice(0, many).map((line) => (
              <LineRow key={line.id} line={line} />
            ))}
          </tbody>
        </table>
      )}
      {found.length > many && (
        <Button variant="secondary" size="fit" className="mx-auto" onClick={() => setMany(many + AT_ONCE)}>
          Show more
        </Button>
      )}
      {canListen && (
        <div className="sticky bottom-0 -mx-5 mt-auto border-t-2 border-line bg-ground px-5 pt-3 pb-5 lg:hidden low:static">
          <Button asChild>
            <Link to="/admin/check" search={choice}>
              {listen}
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

function LineRow({ line }: { line: AdminLine }) {
  const { topics, said } = useCheck();
  const { me } = useAdmin();
  const choice = useChoice();
  const sound = useSound();
  const { recording } = line;
  const state = said.stateOf(line);
  const by = saidBy(state);
  const isChecked = !state.isLeft && !state.isWrong;
  return (
    <tr className="border-b-2 border-line align-top last:border-0">
      <td className="w-16 py-3">
        {recording ? (
          <PlayButton text={line.lt} play={() => sound.playFile(recording.hash)} />
        ) : (
          <span className="text-sm text-muted">None</span>
        )}
      </td>
      <th scope="row" className="py-3 pr-4 font-normal wrap-anywhere">
        <b lang="lt" className="block text-lg leading-snug">
          {line.lt}
        </b>
        {line.en}
        <span className="block text-sm text-muted">{KINDS[line.kind]}</span>
      </th>
      <td lang="lt" className="py-3 pr-4 max-lg:hidden">
        {topics.find(({ id }) => id === line.topicId)?.name}
      </td>
      <td className="w-[34%] py-3 text-sm wrap-anywhere">
        <span
          className={
            state.isWrong ? 'font-semibold text-wrong-ink' : isChecked ? 'text-right-ink' : 'text-muted'
          }
        >
          {isChecked && <Icon name="check" size={16} weight={3} className="mr-1 inline" />}
          {inWords(state, !!recording)}
        </span>
        {by && <span className="block text-muted">{by}</span>}
        {me.rights.includes('make-recordings') && (
          <div className="-ml-2 flex">
            <Button asChild variant="link" size="sm">
              <Link to="/admin/check/sound/$lineId" params={{ lineId: line.id }} search={choice}>
                {line.newRecordings ? `${line.newRecordings} new` : 'Make one'}{' '}
                <span className="sr-only">
                  for <span lang="lt">{line.lt}</span>
                </span>
              </Link>
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
