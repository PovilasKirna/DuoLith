import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { AdminTopic, LineToEdit } from '@/api/admin';
import { PageFooter } from '@/layout/Frame';
import { useIsWide } from '@/layout/useMedia';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';

type Props = {
  /** What the page is for. A phone only has room for this. */
  title: string;
  /** The title on a computer. */
  heading: ReactNode;
  detail: string;
  topic?: AdminTopic;
  badges?: ReactNode;
  /** Whether it worked. */
  messages: ReactNode;
  /** What someone has to know before they write anything. */
  about: ReactNode;
  /** One or two. */
  buttons: ReactNode;
  fields: ReactNode;
  /** The problems of the text. */
  found: ReactNode;
  /** What learners get. */
  tried: ReactNode;
  sound?: ReactNode;
  /** How learners do with it. */
  tries?: ReactNode;
  links?: ReactNode;
  /** The dialogs. */
  children?: ReactNode;
};

/** A page for one line: two columns on a computer, and everything under each other on a phone. */
export function LineLayout({ title, heading, detail, topic, badges, children, ...parts }: Props) {
  const wide = useIsWide();
  const { messages, about, buttons, fields, found, tried, sound, tries, links } = parts;
  if (wide)
    return (
      <div className="flex flex-1 flex-col gap-6 px-8 pt-7.5 pb-10">
        <header className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <BackLink topic={topic} isNamed />
            <h1 className="text-3xl leading-tight font-extrabold wrap-anywhere">{heading}</h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-muted">
              {detail}
              {badges}
            </p>
          </div>
          <div className="flex flex-none gap-3">{buttons}</div>
        </header>
        <div className="flex flex-col gap-3 empty:hidden">
          {messages}
          {about}
        </div>
        <div className="flex items-start gap-6">
          <div className="flex min-w-0 flex-[1.8] flex-col gap-6">
            <Card className="gap-4.5">{fields}</Card>
            {sound}
            {links}
          </div>
          <div className="flex min-w-72 flex-1 flex-col gap-6">
            {tried}
            {found}
            {tries}
          </div>
        </div>
        {children}
      </div>
    );

  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pt-4">
      <header className="flex min-h-11 items-center gap-1.5">
        <BackLink topic={topic} />
        <h1 className="flex-1 text-xl font-bold">{title}</h1>
        {badges}
      </header>
      {about}
      {fields}
      {found}
      {sound}
      {tried}
      {tries}
      {links}
      <PageFooter className="flex max-w-none flex-col gap-3">
        {messages}
        <div className="flex gap-3">{buttons}</div>
      </PageFooter>
      {children}
    </div>
  );
}

function BackLink({ topic, isNamed = false }: { topic?: AdminTopic; isNamed?: boolean }) {
  return (
    <div className="-ml-2.5 flex">
      <Button asChild variant={isNamed ? 'link' : 'ghost'} size={isNamed ? 'sm' : 'icon'}>
        <Link
          to="/admin/course"
          search={topic ? { topic: topic.id } : {}}
          aria-label={`Back to ${topic?.name ?? 'the course'}`}
        >
          <Icon name="back" size={isNamed ? 18 : 24} />
          {isNamed && <span lang="lt">{topic?.name ?? 'Course'}</span>}
        </Link>
      </Button>
    </div>
  );
}

/** Whether saving worked. */
export function Messages({ problem, news }: { problem: string | null; news?: string }) {
  return (
    <div className="flex flex-col gap-2 text-center empty:hidden lg:text-left">
      {problem && <Problem>{problem}</Problem>}
      <p role="status" className="font-semibold text-right-ink empty:hidden">
        {news}
      </p>
    </div>
  );
}

/** Whether something can be changed here at all. */
export function Notice({ editing, isOut = false }: { editing: LineToEdit['editing']; isOut?: boolean }) {
  const words = [
    isOut && 'This line is out of the course.',
    editing === 'off' &&
      'The course still comes from the files of the project, so nothing can be changed here yet.',
    editing === 'until-deployment' &&
      'This is only for trying out. The next deployment puts the course back as it is in the files of the project.',
  ].filter(Boolean);
  return words.length ? (
    <p className="rounded-2xl bg-sun px-4 py-3 leading-snug text-sun-ink">{words.join(' ')}</p>
  ) : null;
}

export const Unchecked = () => (
  <p className="text-muted">This text couldn’t be checked just now. You can still save it.</p>
);
