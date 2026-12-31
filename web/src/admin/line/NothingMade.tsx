import { Card, CardTitle } from '@/ui/Card';

/** In place of what learners get, while something is wrong with a line. */
export function NothingMade() {
  return (
    <Card>
      <CardTitle>As learners get it</CardTitle>
      <p className="text-muted">There’s nothing to show until its problem is solved.</p>
    </Card>
  );
}
