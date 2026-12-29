import { Button } from '@/ui/Button';
import { MessagePage } from './MessagePage';

type Props = { as?: 'main' | 'div'; onRetry: () => void };

export function ErrorPage({ as, onRetry }: Props) {
  return (
    <MessagePage
      as={as}
      mood="sad"
      title="Something went wrong"
      text="Your progress is safe. Check your connection and try again."
    >
      <Button onClick={onRetry}>Try again</Button>
    </MessagePage>
  );
}
