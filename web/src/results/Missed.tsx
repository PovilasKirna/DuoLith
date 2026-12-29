import type { ReactNode } from 'react';
import { MainButton, Screen } from '@/onboarding/Screen';
import { Stork } from '@/ui/Stork';

type Props = {
  count: number;
  /** The lesson's own top bar. */
  header?: ReactNode;
  onContinue: () => void;
};

/** Shown before the lines that were missed come round again. */
export function Missed({ count, header, onContinue }: Props) {
  return (
    <Screen
      ruled
      place="bottom"
      header={header}
      footer={
        <MainButton aria-describedby="missed-message" onClick={onContinue}>
          Continue
        </MainButton>
      }
    >
      <div className="flex flex-col gap-[clamp(1rem,8vh,4.5rem)]">
        <h1
          id="missed-message"
          className="mx-1 rounded-3xl border-2 border-line px-6 py-5.5 font-semibold text-2xl leading-[1.35]"
        >
          Nearly done. Let’s go over the {count === 1 ? 'one' : count} you missed.
        </h1>
        <div className="ml-2.5 w-[clamp(150px,100dvh-530px,300px)] max-w-full pb-1.5 [&>svg]:h-auto [&>svg]:w-full">
          <Stork label="The stork" />
        </div>
      </div>
    </Screen>
  );
}
