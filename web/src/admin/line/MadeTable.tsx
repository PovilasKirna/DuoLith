import type { LinePreview } from '@/api/admin';
import { PERSONS } from '@/engine/tables';
import { Card, CardTitle } from '@/ui/Card';

type Props = {
  /** Null when the rules can't make it. */
  table: Extract<LinePreview['finished'], { kind: 'table' }> | null;
};

/** The forms that the rules put in a table, and the wrong tiles that come with them. */
export function MadeTable({ table }: Props) {
  return (
    <Card>
      <CardTitle>Made by the grammar rules</CardTitle>
      {table ? (
        <>
          <table className="w-full text-left text-lg leading-snug">
            <caption className="sr-only">Forms</caption>
            <tbody lang="lt">
              {PERSONS.map((who, at) => (
                <tr key={who} className="border-b-2 border-line last:border-0">
                  <th scope="row" className="w-24 py-2.5 font-normal text-muted">
                    {who}
                  </th>
                  <td className="py-2.5 font-bold wrap-anywhere">{table.forms[at]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Wrong tiles: <span lang="lt">{table.decoys.join(', ') || 'none'}</span>
          </p>
        </>
      ) : (
        <p className="text-muted">There’s nothing to show until its problem is solved.</p>
      )}
    </Card>
  );
}
