import { Section, Text } from 'react-email';
import { EmailLayout, Paragraph } from '../EmailLayout';

type Props = { code: string };

export const subject = ({ code }: Props) => `${code} is your Gandrius code`;

/** No links: the code is typed in the browser that asked for it, and Resend rewrites links to count clicks. */
export function SignInCode({ code }: Props) {
  return (
    <EmailLayout
      subject={subject({ code })}
      preview="Works once, for 10 minutes"
      title="Your sign-in code"
      intro="Type it in the browser where you asked for it."
      reason="You got this email because someone typed your address on the Gandrius sign-in page."
    >
      <Section className="on-sun mt-5 rounded-[22px] bg-sun px-2 pt-[22px] pb-5 text-center">
        {/* One piece of text, so that it can be copied. The padding makes up for the space after the last digit. */}
        <Text className="in-ink m-0 pl-1 font-extrabold text-[52px] text-ink leading-[1.1] tracking-[4px]">
          {code}
        </Text>
        <Text className="in-sun mt-2 mb-0 font-medium text-[16px] text-sun-ink leading-[1.4]">
          Works once, for 10 minutes
        </Text>
      </Section>
      <Paragraph>
        <strong>Never share this code.</strong> We’ll never ask you for it.
      </Paragraph>
      <Paragraph quiet>Didn’t ask for it? Ignore this email. Nobody can sign in without the code.</Paragraph>
    </EmailLayout>
  );
}
