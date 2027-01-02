import { useNavigate, useSearch } from '@tanstack/react-router';
import { Select } from '@/ui/Select';
import { useCheck } from './CheckData';
import { type Choice, entriesIn, readChoice } from './choice';

/** Which lines, from the address. */
export const useChoice = (): Choice => readChoice(useSearch({ strict: false }));

/** Changes the address of the page that's open. */
export function useChange() {
  const navigate = useNavigate();
  const choice = useChoice();
  return (to: '/admin/check' | '/admin/check/list', change: Partial<Choice>) =>
    void navigate({ to, search: readChoice({ ...choice, ...change }), replace: true });
}

const LEVEL = 'level ';

type Props = { id: string; page: '/admin/check' | '/admin/check/list'; className?: string };

/** All lines, a level or a topic, each with how many are left. */
export function TopicSelect({ id, page, className }: Props) {
  const { entries, topics, said } = useCheck();
  const { level, topic } = useChoice();
  const change = useChange();
  const left = (part: Choice) => {
    const count = entriesIn({ topics, entries }, part).filter((entry) => said.stateOf(entry).isLeft).length;
    return count ? `${count.toLocaleString('en-GB')} left` : 'done';
  };
  return (
    <Select
      id={id}
      className={className}
      value={topic ?? (level ? `${LEVEL}${level}` : '')}
      onChange={({ target: { value } }) =>
        change(
          page,
          value.startsWith(LEVEL)
            ? { level: Number(value.slice(LEVEL.length)), topic: undefined }
            : { level: undefined, topic: value || undefined },
        )
      }
    >
      <option value="">All topics ({left({})})</option>
      {[...new Set(topics.map((one) => one.level))].map((number) => (
        <optgroup key={number} label={`Level ${number}`}>
          <option value={`${LEVEL}${number}`}>
            All of level {number} ({left({ level: number })})
          </option>
          {topics
            .filter((one) => one.level === number)
            .map(({ id, name }) => (
              <option key={id} value={id}>
                {name} ({left({ topic: id })})
              </option>
            ))}
        </optgroup>
      ))}
    </Select>
  );
}
