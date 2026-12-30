import { Column, Img, Row, Section, Text } from 'react-email';
import { EmailLayout } from '../EmailLayout';
import { type CanSwitchOff, MainButton, QuietLink } from '../links';
import { picture } from '../theme';

type Props = CanSwitchOff & {
  /** Days in a row, two or more. */
  days: string;
};

export const subject = ({ days }: Pick<Props, 'days'>) => `Your ${days}-day streak ends tonight`;

/** For people who switched on streak reminders and haven't finished a lesson today. */
export function StreakEnds({ days, switchOff }: Props) {
  return (
    <EmailLayout
      subject={subject({ days })}
      preview="One short lesson keeps it going."
      largeStork="standing"
      above={<Days days={days} />}
      title="Your streak ends tonight"
      intro="One short lesson keeps it going."
      reason={
        <>
          You switched on streak reminders. <QuietLink href={switchOff}>Switch them off</QuietLink>
        </>
      }
    >
      <MainButton to="/">Do a lesson</MainButton>
    </EmailLayout>
  );
}

function Days({ days }: Pick<Props, 'days'>) {
  return (
    <Section className="on-sun mb-5 rounded-[22px] bg-sun py-[18px]">
      <Row align="center" className="w-auto">
        <Column className="pr-3.5 align-middle">
          <Img src={picture('streak')} alt="" width="59" height="72" className="block" />
        </Column>
        <Column className="align-middle">
          <Text className="in-ink m-0 font-extrabold text-[52px] text-ink leading-none">{days}</Text>
          <Text className="in-sun m-0 mt-1 font-medium text-[16px] text-sun-ink leading-[1.3]">
            days in a row
          </Text>
        </Column>
      </Row>
    </Section>
  );
}
