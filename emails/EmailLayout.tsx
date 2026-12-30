import type { ReactNode } from 'react';
import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from 'react-email';
import { picture, styles, tailwind } from './theme';

type Props = {
  subject: string;
  /** What the inbox shows after the subject. */
  preview: string;
  title: ReactNode;
  intro: string;
  /** Why this person got the email, and how to stop it if they can. */
  reason: ReactNode;
  /** Emails that aren't about safety have a larger stork, above the title. */
  largeStork?: 'standing' | 'happy';
  /** Shown before the title. */
  above?: ReactNode;
  children: ReactNode;
};

/** The amber band with the stork, a card with a title, and the reason below it. */
export function EmailLayout({ subject, preview, title, intro, reason, largeStork, above, children }: Props) {
  return (
    <Html lang="en">
      <Tailwind config={tailwind}>
        <Head>
          <title>{subject}</title>
          <meta name="color-scheme" content="light dark" />
          <meta name="supported-color-schemes" content="light dark" />
          {/* Otherwise an iPhone turns the code into a phone number, and the time into a calendar link. */}
          <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no" />
          <style>{styles}</style>
        </Head>
        <Body className="on-ground m-0 bg-soft px-3 py-6 font-sans">
          <Preview useTitleTag={false}>{preview}</Preview>
          <Container className="max-w-[480px]">
            <Section className="rounded-t-[26px] border-0 border-amber-edge border-b-8 border-solid bg-amber px-6 pt-[18px]">
              {largeStork ? <LargeStork mood={largeStork} /> : <SmallStork />}
            </Section>
            <Section className="on-panel rounded-b-[26px] bg-panel px-6 pt-7 pb-8">
              {above}
              <Heading className="in-ink m-0 font-extrabold text-[31px] text-ink leading-[1.15]">
                {title}
              </Heading>
              <Paragraph quiet className="mt-2">
                {intro}
              </Paragraph>
              {children}
            </Section>
            <Text className="in-muted m-0 px-6 pt-5 text-[14px] text-muted leading-[1.5]">{reason}</Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

function SmallStork() {
  return (
    <Row>
      <Column className="w-[105px] align-bottom">
        <Img src={picture('stork')} alt="" width="91" height="96" className="block" />
      </Column>
      <Column className="align-middle">
        <Text className="m-0 font-extrabold text-[28px] text-on-amber leading-[1.1]">Gandrius</Text>
      </Column>
    </Row>
  );
}

function LargeStork({ mood }: { mood: 'standing' | 'happy' }) {
  return (
    <>
      <Text className="m-0 font-extrabold text-[20px] text-on-amber leading-[1.1]">Gandrius</Text>
      <Img
        src={picture(mood === 'happy' ? 'stork-happy' : 'stork')}
        alt=""
        width="123"
        height="130"
        className="mx-auto block"
      />
    </>
  );
}

type ParagraphProps = { quiet?: boolean; className?: string; children: ReactNode };

export function Paragraph({ quiet = false, className = 'mt-5', children }: ParagraphProps) {
  const colour = quiet ? 'in-muted text-muted' : 'in-ink text-ink';
  return <Text className={`${colour} mb-0 text-[17px] leading-[1.5] ${className}`}>{children}</Text>;
}
