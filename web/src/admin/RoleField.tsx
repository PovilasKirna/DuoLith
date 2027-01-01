import { useId } from 'react';
import type { Role } from '@/api/admin';
import { Select } from '@/ui/Select';
import { Field } from './Field';
import { capital } from './words';

/** One line for each. Everything they may do is in `docs/design/admin.md`. */
export const WHAT: Record<Role, string> = {
  editor: 'An editor checks lines, changes the course and sees the insights.',
  admin: 'An admin does everything, also recordings, releases and people.',
};

type Props = {
  role: Role;
  onChange: (role: Role) => void;
  /** The id of where the page says what the role does. */
  describedBy: string;
};

export function RoleField({ role, onChange, describedBy }: Props) {
  const id = useId();
  return (
    <Field id={id} label="Role">
      <Select
        id={id}
        aria-describedby={describedBy}
        value={role}
        onChange={({ target }) => onChange(target.value as Role)}
      >
        {(Object.keys(WHAT) as Role[]).map((one) => (
          <option key={one} value={one}>
            {capital(one)}
          </option>
        ))}
      </Select>
    </Field>
  );
}
