import { LayoutGroup } from 'motion/react';
import { type MouseEvent, useId, useRef, useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import { markTable, PERSONS, stemOf, whenOf } from '@/engine/tables';
import { cn } from '@/lib/cn';
import type { ExerciseProps, Table } from '@/types';
import { Tile } from '@/ui/Tile';
import { Frame } from './Frame';
import { useNumberKeys } from './keys';
import { Reaction } from './Reaction';
import { Flying, nextFree, TileBank } from './TileBank';

export function FillTable({ step, verdict, onReady }: ExerciseProps<'table'>) {
  const table = useCourse().item(step.itemId) as Table;
  const { gaps, tiles } = step;
  const sound = useSound();
  const id = useId();
  const focusTile = useRef<number | null>(null);
  /** The tile in each gap. */
  const [placed, setPlaced] = useState<(number | null)[]>(() => gaps.map(() => null));
  const stem = stemOf(table.forms);

  const change = (next: (number | null)[]) => {
    sound.effect('tap');
    setPlaced(next);
    const words = next.flatMap((index) => (index === null ? [] : (tiles[index] ?? [])));
    onReady(
      words.length === gaps.length
        ? { given: words.join(', '), mark: () => markTable(table, gaps, words) }
        : null,
    );
  };
  const put = (index: number, event?: MouseEvent) => {
    const gap = placed.indexOf(null);
    if (gap < 0) return;
    const next = placed.with(gap, index);
    if (event?.detail === 0) focusTile.current = nextFree(tiles, next, index);
    change(next);
  };
  const takeOut = (index: number, event?: MouseEvent) => {
    if (event?.detail === 0) focusTile.current = index;
    change(placed.map((each) => (each === index ? null : each)));
  };
  useNumberKeys([...tiles.keys()], (i) => (placed.includes(i) ? takeOut(i) : put(i)), !verdict);

  const head =
    'bg-soft px-3.5 py-2.5 text-left text-sm font-bold text-muted short:py-1.5 tiny:py-1 md:py-1.5';
  const cell =
    'h-15 border-t-2 border-line px-3.5 text-left text-xl short:h-12.5 tiny:h-11.5 tiny:text-lg md:pointer-fine:h-12';
  return (
    <Frame title="Fill in the table">
      <LayoutGroup id={id}>
        <div className="flex flex-1 flex-col gap-5 short:gap-2 md:mx-auto md:-mt-4 md:gap-3 md:w-full md:max-w-xl md:flex-none">
          <p className="text-xl leading-snug">
            <b lang="lt">{table.lt}</b>, {table.en}
          </p>
          <Reaction kind={!verdict ? 'none' : verdict.ok ? 'right' : 'wrong'}>
            <div className="overflow-hidden rounded-2xl border-2 border-line">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th scope="col" className={cn(head, 'w-[30%]')}>
                      Who
                    </th>
                    <th scope="col" className={head}>
                      {whenOf(table)}
                    </th>
                  </tr>
                </thead>
                <tbody lang="lt">
                  {table.forms.map((form, at) => {
                    const gap = gaps.indexOf(at);
                    const index = placed[gap] ?? null;
                    return (
                      <tr key={PERSONS[at]}>
                        <th
                          scope="row"
                          id={`${id}-${at}`}
                          className={cn(cell, 'font-medium whitespace-nowrap text-muted')}
                        >
                          {PERSONS[at]}
                        </th>
                        <td className={cn(cell, 'font-semibold wrap-anywhere')}>
                          {gap < 0 ? (
                            <span className="pl-4">
                              {stem}
                              <span className="text-pick-text">{form.slice(stem.length)}</span>
                            </span>
                          ) : index === null ? (
                            <span className="block h-11.5 rounded-xl border-2 border-dashed border-muted bg-soft tiny:h-10 md:pointer-fine:h-10">
                              <span lang="en" className="sr-only">
                                Empty
                              </span>
                            </span>
                          ) : (
                            <Flying index={index}>
                              <Tile
                                id={`${id}-in-${at}`}
                                aria-labelledby={`${id}-${at} ${id}-in-${at}`}
                                state={!verdict ? 'open' : tiles[index] === form ? 'right' : 'wrong'}
                                disabled={!!verdict}
                                onClick={(event) => takeOut(index, event)}
                                className="min-h-11 tiny:min-h-10 md:pointer-fine:min-h-9.5"
                              >
                                {tiles[index]}
                              </Tile>
                            </Flying>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Reaction>
          <TileBank
            tiles={tiles}
            used={placed}
            lang="lt"
            label="Words to use"
            focus={focusTile}
            isFixed={!!verdict}
            onPut={put}
            className="mt-auto flex flex-wrap justify-center"
          />
        </div>
      </LayoutGroup>
    </Frame>
  );
}
