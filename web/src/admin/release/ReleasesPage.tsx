import { useState } from 'react';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { Card, CardHeader, CardTitle } from '@/ui/Card';
import { AdminHeader } from '../AdminFrame';
import { Messages, Notice } from '../line/LineLayout';
import { useAdmin } from '../useAdmin';
import { goingIn, topicsGoingIn } from '../useNews';
import { dayOf } from '../words';
import { ChangeList } from './ChangeList';
import { EarlierVersions } from './EarlierVersions';
import { ReleaseCard } from './ReleaseCard';
import { TopicChanges } from './TopicChanges';
import { useReleases } from './useReleases';
import { WaitingLines } from './WaitingLines';

/** What learners get next, and the versions that they had before. */
export function ReleasesPage() {
  const { me } = useAdmin();
  const { loaded, load, isBusy, problem, news, ...can } = useReleases();
  const [note, setNote] = useState('');
  useTitle('Releases');
  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => void load()} />;

  const { changes, releases } = loaded;
  const { live, editing, newWords } = changes;
  const next = (releases[0]?.number ?? 0) + 1;
  const going = goingIn(changes);
  const newTopics = topicsGoingIn(changes);
  const topicsWaiting = changes.topics.filter((topic) => !newTopics.includes(topic));
  // A new topic that waits is one row, not one for each of its lines.
  const waiting = changes.lines.filter(
    ({ waits, line }) => waits && !topicsWaiting.some(({ id }) => id === line.topicId),
  );
  const [goes, stays] = [going.length + newTopics.length, waiting.length + topicsWaiting.length];
  const isOff = editing === 'off';
  return (
    <div className="flex flex-1 flex-col gap-6 px-5 pt-4 pb-10 lg:px-8 lg:pt-7.5">
      <AdminHeader
        title="Releases"
        detail={live ? `Version ${live.number}, live since ${dayOf(live.since)}.` : 'Nothing is live yet.'}
      />
      <Notice editing={editing} />
      <Messages problem={problem} news={news} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-6 lg:flex-[2]">
          <Card className="gap-1">
            <CardHeader className="flex-wrap items-baseline">
              <CardTitle>What changes with version {next}</CardTitle>
              <p className="text-sm text-muted">{inNumbers(goes, stays)}</p>
            </CardHeader>
            <TopicChanges topics={newTopics} />
            {going.length > 0 ? (
              <ChangeList
                changes={going}
                isBusy={isBusy}
                action={
                  isOff
                    ? null
                    : ({ line, isGone }) =>
                        line.change !== 'taken-out'
                          ? { name: 'Wait', run: () => can.hold(line, true) }
                          : isGone
                            ? null
                            : { name: 'Bring it back', run: () => can.bringBack(line) }
                }
              />
            ) : (
              !newTopics.length && (
                <p className="text-muted">
                  {changes.isSame
                    ? 'Nothing. Learners have all of it already.'
                    : 'No line that learners see.'}
                </p>
              )
            )}
            {newWords.length > 0 && (
              <p className="pt-3 wrap-anywhere">
                {newWords.length === 1 ? 'A word' : 'Words'} for the dictionary:{' '}
                <b lang="lt">{newWords.join(', ')}</b>
              </p>
            )}
          </Card>
          {stays > 0 && (
            <Card className="gap-1">
              <CardTitle>Waits for a later one</CardTitle>
              <TopicChanges topics={topicsWaiting} />
              <WaitingLines
                changes={waiting}
                isBusy={isBusy}
                action={
                  isOff ? null : ({ line }) => ({ name: 'Take it along', run: () => can.hold(line, false) })
                }
              />
            </Card>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:min-w-72 lg:flex-1">
          <ReleaseCard
            number={next}
            changes={changes}
            going={going}
            isBusy={isBusy}
            note={note}
            setNote={setNote}
            release={can.release}
          />
          <EarlierVersions
            releases={releases}
            live={live?.number}
            isBusy={isBusy}
            goBack={me.rights.includes('release') && !isOff ? can.goBack : null}
          />
        </div>
      </div>
    </div>
  );
}

function inNumbers(going: number, waiting: number) {
  const changes = going === 1 ? 'One change' : `${going} changes`;
  return waiting ? `${changes}, ${waiting} ${waiting === 1 ? 'waits' : 'wait'}` : changes;
}
