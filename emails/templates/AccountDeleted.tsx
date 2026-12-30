import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

export const subject = () => 'Your account is deleted';

/** For after the deletion. Nothing can be undone by then, so it says how to keep the other person out. */
export function AccountDeleted({ when, where }: WhenAndWhere) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Your progress is gone too."
      title="Your account is deleted"
      intro="Your progress is gone too, and we can’t bring it back."
      reason="You got this email because your Gandrius account was deleted."
    >
      <Facts facts={{ When: when, Where: where }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Someone could sign in as you. Change the password of your email account,
        and of Google if you use it here.
      </Paragraph>
      <Paragraph quiet>You can start again at any time, with the same address.</Paragraph>
    </EmailLayout>
  );
}
