import { EmailLayout, Paragraph } from '../EmailLayout';
import { Facts } from '../Facts';

type Change = {
  /** Such as "Lina is an editor now". */
  news: string;
  /** What the others call the admin who did it. */
  by: string;
  when: string;
};

export const subject = ({ news }: Pick<Change, 'news'>) => news;

/** For every admin, so that nobody gets into the panel without the others knowing. */
export function RoleChanged({ news, by, when }: Change) {
  return (
    <EmailLayout
      subject={subject({ news })}
      preview="Not what you expected? Look at it in the admin panel."
      title={news}
      intro="Somebody’s role in the admin panel has changed."
      reason="Every admin of Gandrius gets this email when a role is given or taken away."
    >
      <Facts facts={{ By: by, When: when }} />
      <Paragraph>
        <strong>Not what you expected?</strong> Ask them. You can change it back in the admin panel, under
        People.
      </Paragraph>
    </EmailLayout>
  );
}
