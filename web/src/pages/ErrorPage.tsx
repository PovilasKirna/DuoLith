import type { ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { MessagePage } from './MessagePage';

type Props = {
  as?: 'main' | 'div';
  onRetry: () => void;
  /** Other ways out. The app also shows this page before there is a router, so a link can't be built in. */
  children?: ReactNode;
};

export function ErrorPage({ as, onRetry, children }: Props) {
  return (
    <MessagePage
      as={as}
      mood="sad"
      title="Something went wrong"
      text="Your progress is safe. Check your connection and try again."
    >
      <Button onClick={onRetry}>Try again</Button>
      {children}
    </MessagePage>
  );
}
