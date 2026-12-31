import { plain } from '@/engine/text';
import type { Drill } from '@/types';
import { LouderPart, Spoken } from './WordParts';

/** The word with the answer: "kavos" from "Negeriu kav[os]." */
const askedWord = ({ lt }: Drill) => plain(/[\p{L}\p{M}]*\[[^\]]+\][\p{L}\p{M}]*/u.exec(lt)?.[0] ?? '');

/** Forms that look like another one. Only the louder part tells them apart, and the writing doesn't have it. */
export function SameLetters({ drills }: { drills: Drill[] }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-(--level-tint) px-[18px] py-[22px]">
      <div>
        <h3 className="text-xl leading-tight font-bold">Same letters, another stress</h3>
        <p className="mt-1 text-base leading-normal">
          Some forms are written the same, but said differently. The filled part is louder, and tells you
          which one it is.
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {drills.map((drill) => (
          <li
            key={drill.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-(--level-line) not-first:border-t-2 not-first:pt-4"
          >
            <Spoken item={drill}>{plain(drill.lt)}</Spoken>
            <LouderPart word={{ lt: askedWord(drill), syllables: drill.syllables }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
