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
    // A link in an email can have switched one off in another tab.
    document.addEventListener('visibilitychange', look);
    return () => {
      isCurrent = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, [service, learner]);

  async function change(changed: Partial<EmailChoices>) {
    if (!service || !emails || emails === 'failed') return;
    const mine = ++changes.current;
    setEmails({ ...emails, choices: { ...emails.choices, ...changed } });
    setProblem(null);
    try {
      const found = await service.saveEmails(learner, changed);
      if (found === 'signed-out') return service.open('/settings');
      saved.current = found;
    } catch {
      setProblem(NO_CONNECTION);
    }
    // While a later change is on its way, that one says how things are.
    if (mine === changes.current) setEmails(saved.current);
  }
  return { emails, problem, change: (changed: Partial<EmailChoices>) => void change(changed) };
}
