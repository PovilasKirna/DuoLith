import { Button } from '@/ui/Button';
import { MessagePage } from './MessagePage';

export function ErrorPage({ onRetry }: { onRetry: () => void }) {
  return (
    <MessagePage
      mood="sad"
      title="Something went wrong"
      text="Your progress is safe. Check your connection and try again."
    >
      <Button onClick={onRetry}>Try again</Button>
    </MessagePage>
  );
}
