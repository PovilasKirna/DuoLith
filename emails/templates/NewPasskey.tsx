import { Column, Row, Section } from 'react-email';
import { EmailLayout, Paragraph } from '../EmailLayout';

type Props = {
  /** Such as "30 Dec 2026, 14:05 UTC". With the time zone, because the API doesn't know the learner's. */
  when: string;
  /** The browser and the device, as far as the browser says. */
  where: string;
};

export const subject = () => 'You have a new passkey';

/** Warns the owner of an account when someone else adds a passkey to it. */
export function NewPasskey({ when, where }: Props) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Wasn’t you? Remove it in your settings."
      title="You have a new passkey"
      intro="It can now sign in to your account. If you added it, all is well."
      reason="You got this email because a passkey was added to your Gandrius account."
    >
      <Section className="on-soft mt-5 rounded-[22px] bg-soft px-5 py-3.5">
        <Fact name="When" value={when} />
        <Fact name="Where" value={where} />
      </Section>
      <Paragraph>
        <strong>Wasn’t you?</strong> Open Gandrius, go to your settings and remove the passkey. That signs out
        every other browser.
      </Paragraph>
    </EmailLayout>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <Row className="text-[16px] leading-[1.4]">
      <Column className="in-muted w-[76px] py-1 align-top text-muted">{name}</Column>
      <Column className="in-ink py-1 align-top font-semibold text-ink">{value}</Column>
    </Row>
  );
}
