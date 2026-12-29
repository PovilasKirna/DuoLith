import { Link } from '@tanstack/react-router';
import { Switch } from 'radix-ui';
import type { ReactNode } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { MAX_HEARTS } from '@/engine/progress';
import { count } from '@/layout/count';
import { useTitle } from '@/layout/useTitle';
import { cx } from '@/lib/cx';
import { hasHaptics } from '@/lib/haptics';
import { buttonClass } from '@/ui/Button';
import { Heart, Icon, type IconName } from '@/ui/Icon';
import { Stork } from '@/ui/Stork';
import { type PracticeKind, practiceItems } from './practiceKinds';

export function PractisePage() {
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const linesFor = (kind: PracticeKind) => practiceItems(kind, { course, sound, store }).length;
  useTitle('Practise');

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-[18px] px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-[2.1rem] leading-[1.1] font-extrabold wrap-anywhere">Practise</h1>
      <Review />
      <Kind
        kind="weak"
        title="Weak spots"
        detail="Lines you missed lately"
        lines={linesFor('weak')}
        icon={<Icon name="x" size={30} weight={3.6} />}
        colour="bg-level-3"
      />
      <Kind
        kind="endings"
        title="Endings only"
        detail="Cases and verb forms"
        lines={linesFor('endings')}
        icon={
          <b lang="lt" className="text-[23px]">
            -ą
          </b>
        }
        colour="bg-level-1"
      />
      <Kind
        kind="listening"
        title="Listening"
        detail="Type what you hear"
        lines={linesFor('listening')}
        icon={<Icon name="vol" size={30} />}
        colour="bg-baltic"
      />
      <p className="flex items-center justify-center gap-2 text-center text-muted">
        <Heart size={22} />
        {store.progress.hearts < MAX_HEARTS
          ? 'Practice is free and wins one back'
          : 'Practice never costs hearts'}
      </p>
      <Setting
        title="Sound effects"
        detail="Taps, right and wrong"
        icon="vol"
        colour="bg-level-2"
        on={store.progress.soundEffects}
        onChange={store.setSoundEffects}
      />
      {hasHaptics() && (
        <Setting
          title="Vibration"
          detail="Feel your taps"
          icon="phone"
          colour="bg-level-3"
          on={store.progress.haptics}
          onChange={store.setHaptics}
        />
      )}
    </div>
  );
}

function Review() {
  const { progress, dueItems } = useProgress();
  const due = dueItems.length;
  const isNew = Object.keys(progress.items).length === 0;
  const [title, detail] = due
    ? [`${count(due, 'line')} to review`, 'Just before you’d forget them.']
    : isNew
      ? ['Nothing to review yet', 'What you learn in lessons comes back here.']
      : ['All reviewed', 'Nothing is due right now. Well done!'];
  return (
    <section className="relative flex min-h-[252px] flex-none flex-col overflow-hidden rounded-[26px] bg-amber p-[22px] text-on-amber">
      <div
        aria-hidden="true"
        className="absolute -top-[30px] -right-[52px] size-[230px] rounded-full bg-amber-shine"
      />
      <div className="absolute top-[18px] right-3.5 max-[359px]:-right-4">
        <Stork size={126} mood={due || isNew ? 'idle' : 'happy'} />
      </div>
      <div className="relative w-[150px] max-w-[55%] pb-4">
        <h2 className="text-2xl leading-tight font-bold">{title}</h2>
        <p className="mt-2 leading-snug">{detail}</p>
      </div>
      {(due > 0 || isNew) && (
        <Link
          {...(isNew ? { to: '/' } : { to: '/practice/$kind', params: { kind: 'review' } })}
          className={buttonClass('dark', 'relative mt-auto')}
        >
          {isNew ? 'Go to lessons' : 'Review now'}
        </Link>
      )}
    </section>
  );
}

const row =
  'flex min-h-[84px] items-center gap-[14px] rounded-[20px] border-2 border-line py-3 pr-[16px] pl-[12px] text-left leading-snug wrap-anywhere';

type KindProps = {
  kind: PracticeKind;
  title: string;
  detail: string;
  lines: number;
  icon: ReactNode;
  colour: string;
};

function Kind({ kind, title, detail, lines, icon, colour }: KindProps) {
  const inside = (
    <>
      <RowIcon colour={colour}>{icon}</RowIcon>
      <span className="min-w-0 flex-1">
        <b className="block text-[1.1875rem]">{title}</b>
        <span className="text-muted">{detail}</span>
      </span>
      <b className="text-xl">
        {lines} <span className="sr-only">{lines === 1 ? 'line' : 'lines'}</span>
      </b>
    </>
  );
  if (!lines) return <div className={cx(row, 'bg-soft')}>{inside}</div>;
  return (
    <Link
      to="/practice/$kind"
      params={{ kind }}
      className={cx(row, 'key bg-panel [--key-edge:var(--color-edge)]')}
    >
      {inside}
    </Link>
  );
}

function RowIcon({ colour, children }: { colour: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-[56px] flex-none place-items-center rounded-2xl text-white shadow-[inset_0_-5px_0_rgb(0_0_0/.28)]',
        colour,
      )}
    >
      {children}
    </span>
  );
}

type SettingProps = {
  title: string;
  detail: string;
  icon: IconName;
  colour: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

function Setting({ title, detail, icon, colour, on, onChange }: SettingProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can name
    <label className={cx(row, 'cursor-pointer bg-panel')}>
      <RowIcon colour={colour}>
        <Icon name={icon} size={30} />
      </RowIcon>
      <span className="min-w-0 flex-1">
        <b className="block text-[1.1875rem]">{title}</b>
        <span className="text-muted">{detail}</span>
      </span>
      <Switch.Root
        checked={on}
        onCheckedChange={onChange}
        className="h-[32px] w-[56px] flex-none rounded-full border-2 border-muted bg-used p-[2px] transition-colors data-[state=checked]:border-baltic data-[state=checked]:bg-baltic"
      >
        <Switch.Thumb className="block size-[24px] rounded-full bg-muted transition-transform data-[state=checked]:translate-x-[24px] data-[state=checked]:bg-white motion-reduce:transition-none" />
      </Switch.Root>
    </label>
  );
}
