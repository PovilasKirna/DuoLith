import { Link } from '@tanstack/react-router';
import { Button } from '@/ui/Button';
import { MessagePage } from './MessagePage';

export function NotFoundPage({ as }: { as?: 'main' | 'div' }) {
  return (
    <MessagePage
      as={as}
      mood="sad"
      title="Page not found"
      text="The link may be old, or the address has a mistake in it."
    >
      <Button asChild>
        <Link to="/">Go to Learn</Link>
      </Button>
    </MessagePage>
  );
}
