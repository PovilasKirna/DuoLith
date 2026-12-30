import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

export const subject = () => 'Two-step sign-in was switched off';

/** Warns the owner of an account when someone else makes it easier to sign in to. */
export function TwoStepOff({ when, where }: WhenAndWhere) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Wasn’t you? Switch it on again."
      title="Two-step sign-in was switched off"
      intro="We no longer ask for a second code. If that was you, all is well."
      reason="You got this email because two-step sign-in was switched off for your Gandrius account."
    >
      <Facts facts={{ When: when, Where: where }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Open Gandrius, go to your settings and switch it on again. That signs out
        every other browser.
      </Paragraph>
    </EmailLayout>
  );
}
