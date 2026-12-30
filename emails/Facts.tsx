import { Column, Row, Section } from 'react-email';

export type WhenAndWhere = {
  /** Such as "30 Dec 2026, 14:05 UTC". With the time zone, because the API doesn't know the learner's. */
  when: string;
  /** The browser and the device, as far as the browser says. */
  where: string;
};

/** What happened, as names with values, so that people can tell whether it was them. */
export function Facts({ facts }: { facts: Record<string, string> }) {
  return (
    <Section className="on-soft mt-5 rounded-[22px] bg-soft px-5 py-3.5">
      {Object.entries(facts).map(([name, value]) => (
        <Row key={name} className="text-[16px] leading-[1.4]">
          <Column className="in-muted w-[76px] py-1 align-top text-muted">{name}</Column>
          {/* A long email address has no spaces to wrap at. */}
          <Column className="in-ink py-1 align-top font-semibold text-ink [word-break:break-word]">
            {value}
          </Column>
        </Row>
      ))}
    </Section>
  );
}
