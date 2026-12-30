import { Column, Img, Row, Section, Text } from 'react-email';
import { EmailLayout } from '../EmailLayout';
import { MainButton, QuietLink } from '../links';
import { picture } from '../theme';

type Props = {
  /** The page where people choose which emails they get. */
  emailSettings: string;
};

const tips = [
  { icon: 'tip-lesson', title: 'One lesson a day', text: 'A few minutes are enough.' },
  {
    icon: 'tip-practise',
    title: 'Practise what you know',
    text: 'Words come back just before you’d forget them.',
  },
  { icon: 'tip-devices', title: 'Carry on anywhere', text: 'Sign in on your phone or computer.' },
];

export const subject = () => 'Labas! Your account is ready';

/** Sent once, when someone makes an account. */
export function Welcome({ emailSettings }: Props) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Three tips to start with."
      largeStork="happy"
      title={<span lang="lt">Labas!</span>}
      intro="That’s “Hi!” in Lithuanian. Your account is ready."
      reason={
        <>
          You get this email once, because you made a Gandrius account.{' '}
          <QuietLink href={emailSettings}>Choose your emails</QuietLink>
        </>
      }
    >
      <Section className="mt-2">
        {tips.map(({ icon, title, text }) => (
          <Row key={icon}>
            <Column className="w-[62px] pt-4 align-middle">
              <Img src={picture(icon)} alt="" width="48" height="51" className="block" />
            </Column>
            <Column className="pt-4 align-middle">
              <Text className="in-ink m-0 font-bold text-[18px] text-ink leading-[1.4]">{title}</Text>
              <Text className="in-muted m-0 text-[16px] text-muted leading-[1.4]">{text}</Text>
            </Column>
          </Row>
        ))}
      </Section>
      <MainButton to="/">Go to your lessons</MainButton>
    </EmailLayout>
  );
}
