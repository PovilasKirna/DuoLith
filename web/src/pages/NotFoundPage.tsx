import { Link } from '@tanstack/react-router';
import { buttonClass } from '@/ui/Button';
import { MessagePage } from './MessagePage';

export function NotFoundPage() {
  return (
    <MessagePage
      mood="sad"
      title="Page not found"
      text="The link may be old, or the address has a mistake in it."
    >
      <Link to="/" className={buttonClass()}>
        Go to Learn
      </Link>
    </MessagePage>
  );
}
