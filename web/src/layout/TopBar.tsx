import { Icon } from '@/ui/Icon';
import { LevelMenu } from './LevelMenu';
import { Stats } from './Stats';

/** The bar above the path on phones. */
export function TopBar({ level }: { level: number }) {
  return (
    <header className="z-10 flex flex-wrap items-center justify-between gap-x-1 border-b-2 border-line bg-ground px-3 pt-3.5 pb-3 min-[360px]:px-[20px] [@media(min-height:420px)]:sticky [@media(min-height:420px)]:top-0">
      <LevelMenu
        level={level}
        trigger={
          <button
            type="button"
            className="flex min-h-11 items-center gap-2 rounded-[14px] border-2 border-line bg-panel px-3 text-[1.0625rem] font-bold min-[360px]:px-3.5"
          >
            Level {level} <Icon name="down" size={18} weight={3.6} />
          </button>
        }
      />
      <Stats />
    </header>
  );
}
