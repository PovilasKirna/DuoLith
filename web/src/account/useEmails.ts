import { useEffect, useRef, useState } from 'react';
import { type EmailChoices, type ReminderEmails, useAccountService } from '@/app/services';
import { NO_CONNECTION } from './FormPage';

/** Which emails this learner wants. Null while it's loading. Each change is saved at once. */
export function useEmails(learner: string) {
  const service = useAccountService();
  const [emails, setEmails] = useState<ReminderEmails | 'failed' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const saved = useRef<ReminderEmails | null>(null);
  const changes = useRef(0);

  useEffect(() => {
    let isCurrent = true;
    async function look() {
      if (!service || document.visibilityState === 'hidden') return;
      const before = changes.current;
      try {
        const found = await service.readEmails(learner);
        // They have changed something meanwhile, so this is old.
        if (!isCurrent || before !== changes.current) return;
        if (found === 'signed-out') return service.open('/settings');
        saved.current = found;
        setEmails(found);
      } catch {
        if (isCurrent) setEmails((shown) => shown ?? 'failed');
      }
    }
    void look();
    // A link in an email can have switched one off in another tab. Saving the old choices would switch it on again.
    document.addEventListener('visibilitychange', look);
    return () => {
      isCurrent = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, [service, learner]);

  async function change(changed: Partial<EmailChoices>) {
    if (!service || !emails || emails === 'failed') return;
    const next = { ...emails, choices: { ...emails.choices, ...changed } };
    const mine = ++changes.current;
    setEmails(next);
    setProblem(null);
    try {
      if ((await service.saveEmails(learner, next.choices)) === 'signed-out')
        return service.open('/settings');
      saved.current = next;
    } catch {
      // A later change contains this one, and says itself whether it worked.
      if (mine !== changes.current) return;
      setEmails(saved.current);
      setProblem(NO_CONNECTION);
    }
  }
  return { emails, problem, change: (changed: Partial<EmailChoices>) => void change(changed) };
}
