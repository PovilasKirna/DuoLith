import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

type Props = WhenAndWhere & {
  /** "Google", or the email address that can get codes from now on. */
  way: string;
};

export const subject = () => 'A new way to sign in was added';

/** Warns the owner of an account when someone else adds their own Google account or email address to it. */
export function NewSignInWay({ way, when, where }: Props) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Wasn’t you? Switch on two-step sign-in."
      title="A new way to sign in was added"
      intro="It can now sign in to your account. If you added it, all is well."
      reason="You got this email because a way to sign in was added to your Gandrius account."
    >
      <Facts facts={{ Added: way, When: when, Where: where }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Open Gandrius, go to your settings and switch on two-step sign-in. If
        it’s on already, switch it off and on again. That signs out every other browser, and the new way then
        needs a code from your authenticator app.
      </Paragraph>
    </EmailLayout>
  );
}
