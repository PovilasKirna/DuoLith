import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { AdminLine, HardLine } from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from '@/ui/Icon';
import { useCheck } from './CheckData';
import type { LineState } from './checkbook';
import { PercentRight } from './insights/PercentRight';
import { percentRightOf } from './insights/useFirstTries';

const LOOKS = {
  red: 'bg-wrong text-wrong-ink',
  yellow: 'bg-sun text-sun-ink',
  blue: 'bg-pick text-pick-ink',
  green: 'bg-right text-right-ink',
  grey: 'bg-soft text-muted',
};

export function Badge({
  look,
  icon,
  children,
}: {
  look: keyof typeof LOOKS;
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-semibold whitespace-nowrap',
        LOOKS[look],
      )}
    >
      {icon && <Icon name={icon} size={16} weight={3} />}
      {children}
    </span>
  );
}

const CHANGES = { new: 'New', changed: 'Changed', 'taken-out': 'Taken out' };

/** What someone has to know about a line, with what stops a release first. */
export function LineBadges({ line, state }: { line: AdminLine; state: LineState }) {
  const { problems, isHeld, isOut, change, recording } = line;
  if (isOut) return <Badge look="grey">Taken out</Badge>;
  const badges = [
    problems.length > 0 && (
      <Badge key="problem" look="red" icon="warning">
        Problem
      </Badge>
    ),
    isHeld && (
      <Badge key="held" look="yellow">
        Not ready yet
      </Badge>
    ),
    state.isWrong && (
      <Badge key="wrong" look="red">
        {state.text?.isRight === false ? 'Text is wrong' : 'Sound is wrong'}
      </Badge>
    ),
    !recording && (
      <Badge key="silent" look="yellow">
        No sound
      </Badge>
    ),
    change !== 'none' && (
      <Badge key="change" look="blue">
        {CHANGES[change]}
      </Badge>
    ),
  ].filter(Boolean);
  if (badges.length) return <span className="flex flex-wrap gap-1.5">{badges}</span>;
  return state.isLeft ? (
    <Badge look="grey">To check</Badge>
  ) : (
    <Badge look="green" icon="check">
      Checked
    </Badge>
  );
}

type Props = {
  name: string;
  lines: AdminLine[];
  detail?: string;
  /** Without them, the column isn't there. */
  tries: HardLine[] | null;
};

/** Some lines with a title, such as a lesson. */
export function LinesTable({ name, lines, detail, tries }: Props) {
  const { said } = useCheck();
  const wide = useIsWide();
  return (
    <section aria-label={name} className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-bold">{name}</h3>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      <table className="w-full border-collapse text-left">
        <thead className="border-b-2 border-line text-sm text-muted max-lg:sr-only">
          <tr>
            <th className="py-2 pr-4 font-semibold lg:w-1/3">{wide ? 'Lithuanian' : 'Line'}</th>
            {wide && <th className="py-2 pr-4 font-semibold">English</th>}
            {wide && tries && <th className="w-44 py-2 pr-4 font-semibold">First try right</th>}
            <th className={cn('py-2 font-semibold', tries ? 'lg:w-1/5' : 'lg:w-1/4')}>State</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-b-2 border-line align-top last:border-0">
              <th scope="row" className="py-3 pr-4 font-normal wrap-anywhere">
                <Link
                  to="/admin/course/line/$lineId"
                  params={{ lineId: line.id }}
                  lang="lt"
                  className="block leading-snug font-semibold text-pick-text"
                >
                  {line.lt}
                </Link>
                {!wide && <span className="block text-muted">{line.en}</span>}
              </th>
              {wide && <td className="py-3 pr-4 wrap-anywhere">{line.en}</td>}
              {wide && tries && (
                <td className="py-3 pr-4">
                  <FirstTry tries={tries.filter(({ id }) => id === line.id)} />
                </td>
              )}
              <td className="py-2.5 max-lg:w-[38%]">
                <LineBadges line={line} state={said.stateOf(line)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function FirstTry({ tries }: { tries: HardLine[] }) {
  const percent = percentRightOf(tries);
  if (percent === null) return <span className="text-sm text-muted">Too few answers</span>;
  return <PercentRight percent={percent} />;
}
