import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CopyButton } from '@/account/CopyButton';
import type { Key } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { ErrorPage } from '@/pages/ErrorPage';
import { LoadingPage } from '@/pages/LoadingPage';
import { Button, Buttons } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { AdminHeader } from './AdminFrame';
import { Field } from './Field';
import { SignInFirst } from './SignInFirst';
import { type KeyActions, useKeys } from './useKeys';
import { capital, dayOf, whenWas } from './words';

/** As many letters as the server takes. */
const MAX_NAME = 40;

/** The keys with which Claude works on the course. */
export function ClaudePage() {
  const keys = useKeys();
  const { loaded, problem } = keys;
  const [ending, setEnding] = useState<Key | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const pressed = useRef<HTMLElement>(null);
  useTitle('Claude');
  if (!loaded) return <LoadingPage as="div" />;
  if (loaded === 'failed') return <ErrorPage as="div" onRetry={() => void keys.load()} />;

  const mustSignIn = problem === 'sign-in-again';
  const close = () => {
    setEnding(null);
    keys.forget();
  };
  return (
    <div className="flex flex-1 flex-col gap-7 px-5 pt-4 pb-10 lg:gap-8 lg:px-8 lg:pt-7.5">
      <AdminHeader title="Claude" detail="Let Claude work on the course." />
      <MakeKey keys={keys} isEnding={!!ending} />
      <section aria-labelledby="keys" className="flex flex-col gap-2">
        <h2 id="keys" className="text-lg font-bold">
          Keys that work now
        </h2>
        {news && (
          <p role="status" className="font-semibold text-right-ink">
            {news}
          </p>
        )}
        {loaded.length ? (
          <KeysTable
            keys={loaded}
            onEnd={(key, button) => {
              pressed.current = button;
              keys.forget();
              setNews(null);
              setEnding(key);
            }}
          />
        ) : (
          <p className="text-muted">There are none, so Claude can’t get in.</p>
        )}
      </section>
      <Dialog open={!!ending || mustSignIn} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent
          uninvited
          returnTo={ending ? pressed : undefined}
          {...(mustSignIn && { 'aria-describedby': undefined })}
        >
          {mustSignIn ? (
            <SignInFirst to="make a key" />
          ) : (
            ending && (
              <>
                <DialogTitle className="wrap-anywhere">End “{ending.name}”?</DialogTitle>
                <DialogDescription>
                  Claude can’t get in with it any more. What it has done stays.
                </DialogDescription>
                {problem && <Problem>{problem}</Problem>}
                <Buttons>
                  <Button
                    variant="destructive"
                    disabled={keys.isBusy}
                    onClick={async () => {
                      if (!(await keys.end(ending))) return;
                      // By now, someone may have closed this and be looking at another key.
                      setEnding((now) => (now === ending ? null : now));
                      setNews(`“${ending.name}” has ended.`);
                    }}
                  >
                    End it
                  </Button>
                  <Button disabled={keys.isBusy} onClick={close}>
                    Keep it
                  </Button>
                </Buttons>
              </>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Asks for a name, and then shows the new key until someone says that they have it. */
function MakeKey({ keys, isEnding }: { keys: KeyActions; isEnding: boolean }) {
  const id = useId();
  const wide = useIsWide();
  const [name, setName] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { isBusy, problem } = keys;

  async function make(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || isBusy) return;
    const made = await keys.make(name);
    if (!made) return;
    setSecret(made);
    setName('');
  }

  function forget() {
    flushSync(() => setSecret(null));
    // The button that was pressed is gone.
    heading.current?.focus();
  }

  if (secret) return <NewKey secret={secret} onDone={forget} />;
  return (
    <Card>
      <CardTitle tabIndex={-1} ref={heading} className="outline-none">
        Make a key
      </CardTitle>
      <p className="text-muted">
        With a key, Claude can make topics, and add and correct lines. It does that in your name. It can’t
        release anything, and it can’t say that a line is right. A key ends after 90 days.
      </p>
      <form className="flex gap-3 max-lg:flex-col max-lg:gap-4 lg:items-end" onSubmit={make}>
        <div className="lg:flex-1">
          <Field id={`${id}-name`} label="What to call it, such as “My Claude”">
            <Input
              id={`${id}-name`}
              maxLength={MAX_NAME}
              autoComplete="off"
              value={name}
              onChange={({ target }) => setName(target.value)}
            />
          </Field>
        </div>
        <Button type="submit" size={wide ? 'side' : undefined} disabled={isBusy || !name.trim()}>
          Make a key
        </Button>
      </form>
      {problem && problem !== 'sign-in-again' && !isEnding && <Problem>{problem}</Problem>}
    </Card>
  );
}

function NewKey({ secret, onDone }: { secret: string; onDone: () => void }) {
  const wide = useIsWide();
  const title = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const value = `Bearer ${secret}`;
  return (
    <Card aria-labelledby={title}>
      <CardTitle id={title} tabIndex={-1} ref={heading} className="outline-none">
        Copy your new key now
      </CardTitle>
      <p>
        <b>Nobody can see it again after this.</b> In Claude’s settings, add a custom connector with this
        address and this header. Don’t send the key to anyone, also not in a chat with Claude.
      </p>
      <dl className="flex flex-col gap-3">
        <Detail name="Address">{`${location.origin}/api/mcp`}</Detail>
        <Detail name="Header">Authorization</Detail>
        <Detail name="Value">{value}</Detail>
      </dl>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CopyButton text={value} copied="Copied. Paste it as the value of the header.">
          Copy the value
        </CopyButton>
      </div>
      <Button size={wide ? 'side' : undefined} className="lg:self-end" onClick={onDone}>
        I have it
      </Button>
    </Card>
  );
}

const Detail = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt className="text-sm font-semibold">{name}</dt>
    <dd className="font-mono select-all wrap-anywhere">{children}</dd>
  </div>
);

type TableProps = { keys: Key[]; onEnd: (key: Key, button: HTMLElement) => void };

function KeysTable({ keys, onEnd }: TableProps) {
  const wide = useIsWide();
  return (
    <table className="w-full border-collapse text-left">
      <thead className="border-b-2 border-line text-sm text-muted max-lg:sr-only">
        <tr>
          <th className="py-2 pr-4 font-semibold">Key</th>
          {wide && <th className="py-2 pr-4 font-semibold">Made by</th>}
          {wide && <th className="py-2 pr-4 font-semibold">Last used</th>}
          {wide && <th className="py-2 pr-4 font-semibold">Ends by itself</th>}
          <th className="py-2">
            <span className="sr-only">End</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {keys.map((key) => {
          const made = `${key.owner}, ${dayOf(key.madeAt)}`;
          const used = key.lastUsedAt ? whenWas(key.lastUsedAt) : null;
          return (
            <tr key={key.id} className="border-b-2 border-line last:border-0">
              <th scope="row" className="py-3.5 pr-4 leading-snug font-normal wrap-anywhere">
                <b className="block">{key.name}</b>
                {!wide && (
                  <span className="block text-sm text-muted">
                    Made by {made}. {used ? `Last used ${used}` : 'Not used yet'}. Ends {dayOf(key.endsAt)}.
                  </span>
                )}
              </th>
              {wide && <td className="py-3.5 pr-4 wrap-anywhere">{made}</td>}
              {wide && <td className="py-3.5 pr-4">{used ? capital(used) : 'Not yet'}</td>}
              {wide && <td className="py-3.5 pr-4">{dayOf(key.endsAt)}</td>}
              <td className="w-px py-3.5 text-right whitespace-nowrap">
                <Button
                  variant={wide ? 'secondary' : 'link'}
                  size={wide ? 'side' : 'sm'}
                  onClick={({ currentTarget }) => onEnd(key, currentTarget)}
                >
                  End <span className="sr-only">{key.name}</span>
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
