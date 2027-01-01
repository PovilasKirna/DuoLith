import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts } from '../Facts';

type Role = {
  /** With its article, such as "an editor". */
  role: string;
  /** What the others call the admin who did it. */
  by: string;
  when: string;
};

export const subject = ({ role }: Pick<Role, 'role'>) => `You’re ${role} of Gandrius now`;

/** For someone who may now use the admin panel. */
export function RoleGiven({ role, by, when }: Role) {
  return (
    <EmailLayout
      subject={subject({ role })}
      preview="You can open the admin panel."
      title={`You’re ${role} now`}
      intro="You can open the admin panel of Gandrius, and help with the course."
      reason="You got this email because your Gandrius account was given a role."
    >
      <Facts facts={{ By: by, When: when }} />
      <Paragraph>
        Open Gandrius on a computer and choose Admin in the menu. On a phone, it’s in your settings. It asks
        for your passkey or your authenticator app.
      </Paragraph>
    </EmailLayout>
  );
}
