import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { type FormStanding, type Standing, standings, type UseStanding } from '@/engine/endings';
import { plain } from '@/engine/text';
import { count } from '@/layout/count';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import type { DrillForm } from '@/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Toggle } from '@/ui/Toggle';
import { caseForms, formNames, useNames, verbForms } from './endingNames';
import { Mistakes } from './Mistakes';
import { Section } from './WordParts';

/** How each case and each time of a verb is doing. A wide screen shows one of them next to the list. */
export function EndingsPage({ form: asked }: { form?: DrillForm }) {
  const course = useCourse();
  const { items } = useProgress().progress;
  const wide = useIsWide();
  const [ofVerbs, setOfVerbs] = useState(isOfVerbs(asked));
  // Another address, also after Back, starts with the list that its form is in.
  const [last, setLast] = useState(asked);
  if (last !== asked) {
    setLast(asked);
    setOfVerbs(isOfVerbs(asked));
  }
  const list = standings(ofVerbs ? verbForms : caseForms, course, items);
  const weakest = list.find(({ met }) => met.length);
  // After a change to the other list, the one that was asked for isn't in it any more.
  const open = list.find(({ form }) => form === asked) ?? weakest;
  useTitle(asked && !wide ? formNames[asked].name : 'Your endings');

  if (asked && !wide)
    return (
      <div className={page}>
        <Back to="/endings" label="Back to your endings" />
        {standings([asked], course, items).map((standing) => (
          <Detail key={asked} standing={standing} isPage />
        ))}
      </div>
    );

  return (
    <div className={cn(page, 'lg:max-w-[1000px] lg:flex-none lg:flex-row lg:items-start lg:gap-10')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <Back to="/practise" label="Back to Practise" />
        <h1 className="pt-1.5 text-3xl leading-[1.1] font-extrabold wrap-anywhere">Your endings</h1>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Toggle pressed={!ofVerbs} onClick={() => setOfVerbs(false)}>
            Cases
          </Toggle>
          <Toggle pressed={ofVerbs} onClick={() => setOfVerbs(true)}>
            Verbs
          </Toggle>
        </div>
        <p className="mt-4 text-muted">
          {weakest
            ? 'How many of the lines you’ve met are strong. Those can wait 16 days or longer.'
            : 'You haven’t met any of these yet. They come in your lessons.'}
        </p>
        <ul className="mt-4 mb-6">
          {list.map((each) => (
            <li key={each.form} className="border-t-2 border-line">
              <FormRow standing={each} isOpen={wide && each === open} />
            </li>
          ))}
        </ul>
        {!wide && weakest && <PractiseButton form={weakest.form} />}
        {!weakest && (
          <div className="mt-auto mb-6">
            <Button asChild>
              <Link to="/">Go to lessons</Link>
            </Button>
          </div>
        )}
      </div>
      {wide && open && open.met.length > 0 && (
        <Card className="min-w-0 flex-1 gap-0 p-7 pb-0">
          <Detail key={open.form} standing={open} />
        </Card>
      )}
    </div>
  );
}

const isOfVerbs = (form?: DrillForm) => !!form && verbForms.includes(form);

const page = 'mx-auto flex w-full max-w-[620px] flex-1 flex-col px-[20px] pt-3.5 lg:px-0 lg:pt-7';

function Back({ to, label }: { to: '/endings' | '/practise'; label: string }) {
  return (
    <Button asChild variant="ghost" size="icon" className="-ml-3">
      <Link to={to} aria-label={label}>
        <Icon name="back" size={28} weight={3} />
      </Link>
    </Button>
  );
}

function FormRow({ standing, isOpen }: { standing: FormStanding; isOpen: boolean }) {
  const { form, met } = standing;
  const { name, ending, hint } = formNames[form];
  const inside = (
    <>
      <EndingTile isMet={met.length > 0}>{ending}</EndingTile>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span>
            <b className="text-lg">{name}</b>{' '}
            {hint && (
              <span lang={hint.lang} className="text-muted">
                {hint.text}
              </span>
            )}
          </span>
          {met.length ? <Score {...standing} /> : <span className="text-muted">Not met yet</span>}
        </span>
        {met.length > 0 && <Bar {...standing} />}
      </span>
    </>
  );
  const look = 'flex min-h-20 items-center gap-3.5 py-2.5';
  if (!met.length) return <div className={look}>{inside}</div>;
  return (
    <Link
      to="/endings/$form"
      params={{ form }}
      aria-current={isOpen ? 'true' : undefined}
      className={cn(look, isOpen && '-mx-2.5 rounded-2xl bg-soft px-2.5')}
    >
      {inside}
    </Link>
  );
}

function EndingTile({ children, isMet, large }: { children: string; isMet: boolean; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      lang="lt"
      className={cn(
        'grid flex-none place-items-center font-extrabold',
        large ? 'h-18 w-21 rounded-[20px] text-2xl' : 'h-14 w-17 rounded-2xl text-xl',
        isMet ? 'bg-level-1 text-white' : 'bg-line text-muted',
        !large && children.length > 4 && 'text-lg',
      )}
    >
      {children}
    </span>
  );
}

function Score({ met, strong }: Standing) {
  return (
    <span className="flex-none text-muted">
      {strong} of {met.length}
      <span className="sr-only"> strong</span>
    </span>
  );
}

/** Says the same as the numbers next to it, so a screen reader passes it by. */
function Bar({ met, strong }: Standing) {
  return (
    <span aria-hidden="true" className="mt-2 block h-2.5 overflow-hidden rounded-full bg-line">
      <span
        className="block h-full rounded-full bg-meadow dark:bg-meadow-shine"
        style={{ width: `${(100 * strong) / met.length}%` }}
      />
    </span>
  );
}

function PractiseButton({ form }: { form: DrillForm }) {
  return (
    <div className="sticky bottom-0 mt-auto bg-ground pt-3 pb-[max(24px,env(safe-area-inset-bottom))] low:static">
      <Button asChild>
        <Link to="/endings/$form/practice" params={{ form }}>
          Practise {formNames[form].practise}
        </Link>
      </Button>
    </div>
  );
}

function Detail({ standing, isPage }: { standing: FormStanding; isPage?: boolean }) {
  const { form, met, strong, uses } = standing;
  const { learner } = useProgress().progress;
  const { name, ending, lt, hint, about } = formNames[form];
  const Title = isPage ? 'h1' : 'h2';
  const named = uses.filter(({ use }) => useNames[use]);
  return (
    <>
      <div className="flex flex-col gap-7 pt-1.5 pb-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <EndingTile isMet={met.length > 0} large>
              {ending}
            </EndingTile>
            <div className="min-w-0 wrap-anywhere">
              <Title className="text-3xl leading-[1.1] font-extrabold">{name}</Title>
              <p lang="lt" className="mt-1 text-muted">
                {lt}
                {hint?.lang === 'lt' && `, ${hint.text}`}
              </p>
            </div>
          </div>
          <p>
            {about}{' '}
            {met.length ? howMany(met.length, strong) : 'You haven’t met it yet. It comes in your lessons.'}
          </p>
        </div>
        {named.length > 0 && (
          <Section title="When you use it">
            <ul>
              {named.map((each) => (
                <Use key={each.use} standing={each} />
              ))}
            </ul>
          </Section>
        )}
        {met.length > 0 && <Mistakes key={learner} title="Missed lately" form={form} />}
      </div>
      {met.length > 0 && <PractiseButton form={form} />}
    </>
  );
}

function howMany(met: number, strong: number): string {
  if (met === 1) return `The one line you’ve met ${strong ? 'is' : 'isn’t'} strong${strong ? '' : ' yet'}.`;
  return `${strong} of your ${count(met, 'line')} ${strong === 1 ? 'is' : 'are'} strong.`;
}

function Use({ standing }: { standing: UseStanding }) {
  const { lt, en } = useNames[standing.use] ?? { en: standing.use };
  return (
    <li className="border-t-2 border-line py-3">
      <div className="flex items-baseline justify-between gap-2.5">
        <b className="font-semibold">
          {lt ? (
            <>
              <span lang="lt">{lt}</span> ({en})
            </>
          ) : (
            en
          )}
        </b>
        <Score {...standing} />
      </div>
      <p lang="lt" className="text-muted">
        {shortest(standing.met)}
      </p>
      <Bar {...standing} />
    </li>
  );
}

/** One of their own lines says best what is meant. */
const shortest = (drills: Standing['met']) =>
  drills.map(({ lt }) => plain(lt)).reduce((a, b) => (b.length < a.length ? b : a));
