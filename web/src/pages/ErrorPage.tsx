import { Link } from '@tanstack/react-router';
import { Button, buttonClass } from '@/ui/Button';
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
      <Link to="/" className={buttonClass('plain')}>
        Go to Learn
      </Link>
    </MessagePage>
  );
}
