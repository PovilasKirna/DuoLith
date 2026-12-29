import { type ReactNode, useId } from 'react';
import type { LearningReason } from '@/types';
import { Bubble } from '@/ui/Bubble';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { StepHeader } from './StepHeader';

const reasons = [
  { value: 'family', text: 'Family or partner' },
  { value: 'living', text: 'I live in Lithuania' },
  { value: 'work', text: 'Work or study' },
  { value: 'travel', text: 'Travel' },
  { value: 'curious', text: 'Just curious' },
] as const satisfies readonly { value: LearningReason; text: string }[];

const goals = [
  { value: 10, text: 'Easy', detail: '10 XP' },
  { value: 20, text: 'Regular', detail: '20 XP' },
  { value: 30, text: 'Serious', detail: '30 XP' },
  { value: 50, text: 'Intense', detail: '50 XP' },
];

type Answering<T> = {
  value: T;
  onChange: (value: NonNullable<T>) => void;
  onBack: () => void;
  onContinue: () => void;
};

export function ReasonQuestion(props: Answering<LearningReason | null>) {
  return (
    <Question
      title="Why are you learning?"
      says={
        <>
          <b lang="lt">Labas!</b> I’m Gandrius.
        </>
      }
      progress={35}
      options={reasons}
      {...props}
    />
  );
}

export function GoalQuestion(props: Answering<number>) {
  return (
    <Question
      title="Pick a daily goal"
      says="You can change this any time."
      progress={70}
      options={goals}
      {...props}
    />
  );
}

type QuestionProps<T> = Answering<T> & {
  title: string;
  says: ReactNode;
  progress: number;
  options: readonly { value: NonNullable<T>; text: string; detail?: string }[];
};

function Question<T extends string | number | null>(props: QuestionProps<T>) {
  const { title, says, progress, options, value, onChange, onBack, onContinue } = props;
  const titleId = useId();
  return (
    <Screen
      place="top"
      header={<StepHeader progress={progress} onBack={onBack} />}
      footer={
        <Button disabled={value === null} onClick={onContinue}>
          Continue
        </Button>
      }
    >
      <Bubble>
        <p>{says}</p>
      </Bubble>
      <h1
        id={titleId}
        tabIndex={-1}
        className="mt-3 mb-4.5 font-bold text-[1.5625rem] leading-tight outline-none"
      >
        {title}
      </h1>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend, and the heading names the group */}
      <div role="group" aria-labelledby={titleId} className="flex flex-col gap-3.5">
        {options.map((option) => (
          <Choice
            key={option.value}
            state={option.value === value ? 'picked' : 'open'}
            onClick={() => onChange(option.value)}
            className="flex min-h-[66px] items-center justify-between gap-3 px-[18px] py-2 text-left text-lg leading-tight"
          >
            {option.text}
            {option.detail && <span className="flex-none font-medium text-base">{option.detail}</span>}
          </Choice>
        ))}
      </div>
    </Screen>
  );
}
