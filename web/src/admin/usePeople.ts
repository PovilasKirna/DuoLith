import { useCallback, useEffect, useRef, useState } from 'react';
import {
  giveRole,
  PanelClosed,
  type People,
  type Role,
  type RoleAnswer,
  type RoleOutcome,
  readPeople,
  signOutPerson,
  takeRole,
} from '@/api/admin';
import { useAccountService } from '@/app/services';
import { useAdmin } from './useAdmin';

const FAILED = 'That didn’t work. Try again.';

const REFUSALS: Partial<Record<RoleOutcome, string>> = {
  'no-account': 'They have deleted their account.',
  'no-key': 'They need a passkey or an authenticator app first.',
  'is-yourself': 'Only another admin can change your role.',
};

/** Everyone with a role, and what an admin can do about it. */
export function usePeople() {
  const { close } = useAdmin();
  const service = useAccountService();
  const [loaded, setLoaded] = useState<People | 'failed' | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | 'sign-in-again' | null>(null);

  const load = useCallback(
    () =>
      readPeople().then(setLoaded, (error) => {
        if (error instanceof PanelClosed) close(error.why);
        // An old list would say that nothing has changed.
        else setLoaded('failed');
      }),
    [close],
  );
  useEffect(() => void load(), [load]);

  // A slow answer must not open a dialog that was closed in the meantime.
  const latestCheck = useRef(0);

  function forget() {
    latestCheck.current++;
    setProblem(null);
  }

  /** Changing a role takes a sign-in from the last ten minutes. Nobody should find out only at the end. */
  async function checkSignIn() {
    const turn = ++latestCheck.current;
    // Without an answer the server still says it at the end.
    const account = await service?.read().catch(() => null);
    if (turn === latestCheck.current && account && !account.hasJustSignedIn) setProblem('sign-in-again');
  }

  /** @returns Whether it's done. If not, the reason is in `problem`. */
  async function run(ask: () => Promise<RoleAnswer>): Promise<boolean> {
    setBusy(true);
    setProblem(null);
    try {
      const answer = await ask();
      if (answer === 'sign-in-again') setProblem(answer);
      else if (answer !== 'done') setProblem(REFUSALS[answer] ?? FAILED);
      if (answer !== 'done') return false;
      await load();
      return true;
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    loaded,
    load,
    isBusy,
    problem,
    checkSignIn,
    forget,
    give: (learner: string, name: string, role: Role) => run(() => giveRole(learner, name.trim(), role)),
    take: (learner: string) => run(() => takeRole(learner)),
    signOut: (learner: string) => run(() => signOutPerson(learner).then(() => 'done')),
  };
}

export type PeopleActions = ReturnType<typeof usePeople>;
