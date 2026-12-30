import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

export const subject = () => 'Your account is deleted';

/** For after the deletion. Signing in again undoes it, and it says how to keep someone else out. */
export function AccountDeleted({ when, where }: WhenAndWhere) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Sign in again if you want it back."
      title="Your account is deleted"
      intro="We signed you out on every device. Your progress is kept, in case you want it back."
      reason="You got this email because your Gandrius account was deleted."
    >
      <Facts facts={{ When: when, Where: where }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Someone could sign in as you. Change the password of your email account,
        and of Google if you use it here. Then sign in to Gandrius to get your account back.
      </Paragraph>
      <Paragraph quiet>Changed your mind? Sign in again the same way, and everything is back.</Paragraph>
    </EmailLayout>
  );
}
