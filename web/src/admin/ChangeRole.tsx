import { useId, useState } from 'react';
import type { PersonWithRole } from '@/api/admin';
import { Button, Buttons } from '@/ui/Button';
import { DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { Field } from './Field';
import { MAX_NAME } from './GiveRole';
import { RoleField, WHAT } from './RoleField';
import type { PeopleActions } from './usePeople';

type Props = { person: PersonWithRole; people: PeopleActions; onDone: (news: string) => void };

/** Another role or name for someone, or none. */
export function ChangeRole({ person, people, onDone }: Props) {
  const id = useId();
  const [name, setName] = useState(person.name);
  const [role, setRole] = useState(person.role);
  const [isTaking, setTaking] = useState(false);
  const { isBusy } = people;
  const problem = people.problem && people.problem !== 'sign-in-again' && <Problem>{people.problem}</Problem>;
  const isSame = name.trim() === person.name && role === person.role;

  if (isTaking)
    return (
      <>
        <DialogTitle>Take {person.name}’s role away?</DialogTitle>
        <DialogDescription>
          They can’t open the admin panel any more. Their account and their lessons stay. They get an email,
          and so does every admin.
        </DialogDescription>
        {problem}
        <Buttons>
          <Button
            variant="destructive"
            disabled={isBusy}
            onClick={async () => {
              if (await people.take(person.learner)) onDone(`${person.name} has no role any more.`);
            }}
          >
            Take it away
          </Button>
          <Button disabled={isBusy} onClick={() => setTaking(false)}>
            Keep it
          </Button>
        </Buttons>
      </>
    );

  return (
    <>
      <DialogTitle>{person.name}</DialogTitle>
      <DialogDescription className="wrap-anywhere">{person.addresses.join(', ')}</DialogDescription>
      <form
        className="flex w-full flex-col gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (isSame) return;
          if (await people.give(person.learner, name, role)) onDone('Saved.');
        }}
      >
        <Field id={`${id}-name`} label="Name that the others see">
          <Input
            id={`${id}-name`}
            maxLength={MAX_NAME}
            autoComplete="off"
            value={name}
            onChange={({ target }) => setName(target.value)}
          />
        </Field>
        <div className="flex flex-col gap-1.5 text-left">
          <RoleField role={role} onChange={setRole} describedBy={`${id}-what`} />
          <p id={`${id}-what`} className="text-sm text-muted">
            {WHAT[role]}
          </p>
        </div>
        {problem}
        <Buttons>
          <Button
            variant="link"
            disabled={isBusy}
            onClick={async () => {
              if (await people.signOut(person.learner)) onDone(`${person.name} is signed out everywhere.`);
            }}
          >
            Sign them out everywhere
          </Button>
          <Button variant="secondary" disabled={isBusy} onClick={() => setTaking(true)}>
            Take the role away
          </Button>
          <Button type="submit" disabled={isBusy || isSame || !name.trim()}>
            Save
          </Button>
        </Buttons>
      </form>
    </>
  );
}
