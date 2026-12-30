import { Section, Text } from 'react-email';
import { EmailLayout, Paragraph } from '../EmailLayout';
import { type CanSwitchOff, MainButton, QuietLink } from '../links';

type Props = CanSwitchOff & {
  /** A line that the learner has practised, and what it means. */
  lithuanian: string;
  english: string;
};

export const subject = () => 'Ready for a little Lithuanian?';

/** For people who switched it on and haven't practised for two weeks. Sent once for each break. */
export function BeenAway({ lithuanian, english, switchOff }: Props) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Five minutes are enough to start again."
      largeStork="standing"
      title="Ready for a little Lithuanian?"
      intro="It’s been two weeks. Five minutes are enough to start again."
      reason={
        <>
          You switched on emails for when you’ve been away.{' '}
          <QuietLink href={switchOff}>Switch them off</QuietLink>
        </>
      }
    >
      <Section className="on-soft mt-5 rounded-[22px] bg-soft px-5 py-[18px]">
        <Text className="in-muted m-0 text-[14px] text-muted leading-[1.4]">You learnt this one:</Text>
        <Text lang="lt" className="in-ink m-0 mt-1 font-bold text-[26px] text-ink leading-[1.25]">
          {lithuanian}
        </Text>
        <Text className="in-muted m-0 mt-1 text-[16px] text-muted leading-[1.4]">{english}</Text>
      </Section>
      <MainButton to="/practise">Practise for five minutes</MainButton>
      <Paragraph quiet>
        Your progress is still here. We won’t write about this again unless you come back and take another
        break.
      </Paragraph>
    </EmailLayout>
  );
}
