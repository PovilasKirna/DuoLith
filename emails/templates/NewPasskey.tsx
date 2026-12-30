import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

export const subject = () => 'You have a new passkey';

/** Warns the owner of an account when someone else adds a passkey to it. */
export function NewPasskey({ when, where }: WhenAndWhere) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Wasn’t you? Remove it in your settings."
      title="You have a new passkey"
      intro="It can now sign in to your account. If you added it, all is well."
      reason="You got this email because a passkey was added to your Gandrius account."
    >
      <Facts facts={{ When: when, Where: where }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Open Gandrius, go to your settings and remove the passkey. That signs out
        every other browser.
      </Paragraph>
    </EmailLayout>
  );
}
