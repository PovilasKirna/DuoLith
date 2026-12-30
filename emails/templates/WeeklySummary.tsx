import { Fragment } from 'react';
import { Column, Img, Row, Section, Text } from 'react-email';
import { EmailLayout, Paragraph } from '../EmailLayout';
import { type CanSwitchOff, MainButton, QuietLink } from '../links';
import { picture } from '../theme';

const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

/** "done" or "missed" for each day. */
export type Week = Record<(typeof weekdays)[number], string>;

type Props = CanSwitchOff & {
  /** Such as "21 to 27 December". */
  dates: string;
  days: string;
  xp: string;
  newLines: string;
  /** In words, such as "6 lines", "1 line" or "no lines". */
  ready: string;
  week: Week;
};

export const subject = ({ xp }: Pick<Props, 'xp'>) => `Your week in Lithuanian: ${xp} XP`;

/** For people who switched on the weekly summary and finished a lesson in that week. */
export function WeeklySummary({ dates, days, xp, newLines, ready, week, switchOff }: Props) {
  return (
    <EmailLayout
      subject={subject({ xp })}
      preview={`Ready to review: ${ready}.`}
      largeStork="happy"
      title="Your week in Lithuanian"
      intro={`${dates}. Well done!`}
      reason={
        <>
          You switched on the weekly summary. <QuietLink href={switchOff}>Switch it off</QuietLink>
        </>
      }
    >
      <Totals totals={{ Days: days, XP: xp, 'New lines': newLines }} />
      <Days week={week} />
      <Paragraph>
        <strong>Ready to review: {ready}.</strong> Lines stick best when you practise them just before you’d
        forget them.
      </Paragraph>
      <MainButton to="/practise">Practise now</MainButton>
    </EmailLayout>
  );
}

function Totals({ totals }: { totals: Record<string, string> }) {
  return (
    <Row className="mt-5 table-fixed">
      {Object.entries(totals).map(([name, value], place) => (
        <Fragment key={name}>
          {place > 0 && <Column className="w-2" />}
          <Column className="on-soft rounded-[18px] bg-soft px-1 py-4 text-center">
            <Text className="in-ink m-0 font-extrabold text-[28px] text-ink leading-[1.1]">{value}</Text>
            <Text className="in-muted m-0 mt-1 text-[14px] text-muted leading-[1.3]">{name}</Text>
          </Column>
        </Fragment>
      ))}
    </Row>
  );
}

/** The value picks the picture. The text version leaves the days out, because it has their number. */
function Days({ week }: { week: Week }) {
  return (
    <Section className="on-soft mt-2 rounded-[22px] bg-soft px-2 py-4" data-skip-in-text="true">
      <Row className="table-fixed">
        {weekdays.map((day) => (
          <Column key={day} className="text-center">
            <Text className="in-ink m-0 mb-1.5 font-semibold text-[14px] text-ink leading-[1.3]">
              {day.charAt(0).toUpperCase()}
            </Text>
            <Img
              src={picture(`day-${week[day]}`)}
              alt={week[day]}
              width="34"
              height="34"
              className="in-muted mx-auto block text-[11px] text-muted"
            />
          </Column>
        ))}
      </Row>
    </Section>
  );
}
