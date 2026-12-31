import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts } from '../Facts';

type Role = {
  /** With its article, such as "an editor". */
  role: string;
  /** What the others call the admin who did it. */
  by: string;
  when: string;
};

export const subject = ({ role }: Pick<Role, 'role'>) => `You’re no longer ${role} of Gandrius`;

/** For someone who may no longer use the admin panel. */
export function RoleTaken({ role, by, when }: Role) {
  return (
    <EmailLayout
      subject={subject({ role })}
      preview="Your lessons stay as they are."
      title={`You’re no longer ${role}`}
      intro="You can’t open the admin panel any more. Your account and your lessons stay as they are."
      reason="You got this email because your Gandrius account no longer has a role."
    >
      <Facts facts={{ By: by, When: when }} />
      <Paragraph>
        <strong>A mistake?</strong> Another admin can give it back.
      </Paragraph>
    </EmailLayout>
  );
}
