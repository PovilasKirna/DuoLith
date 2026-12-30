import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts, type WhenAndWhere } from '../Facts';

type Props = WhenAndWhere & {
  /** Such as "9 recovery codes", "1 recovery code" or "No recovery codes". */
  left: string;
};

export const subject = () => 'A recovery code was used';

/** Warns the owner of an account when someone else has their recovery codes. */
export function RecoveryCodeUsed({ when, where, left }: Props) {
  return (
    <EmailLayout
      subject={subject()}
      preview="Wasn’t you? Get new recovery codes."
      title="A recovery code was used"
      intro="Someone signed in to your account with it. If that was you, all is well."
      reason="You got this email because a recovery code was used for your Gandrius account."
    >
      <Facts facts={{ When: when, Where: where, Left: left }} />
      <Paragraph>
        <strong>Wasn’t you?</strong> Open Gandrius, go to your settings, and switch two-step sign-in off and
        on again. That signs out every other browser and gives you new codes.
      </Paragraph>
    </EmailLayout>
  );
}
