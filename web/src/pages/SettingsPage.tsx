import { Link } from '@tanstack/react-router';
import { Switch } from 'radix-ui';
import { AccountSettings } from '@/account/AccountSettings';
import { useProgress } from '@/app/services';
import { GoalDialog, goalName } from '@/layout/GoalDialog';
import { useTitle } from '@/layout/useTitle';
import { cx } from '@/lib/cx';
import { hasHaptics } from '@/lib/haptics';
import { Icon, type IconName } from '@/ui/Icon';
import { RowIcon, RowText, rowClass } from '@/ui/Row';

export function SettingsPage() {
  const { progress, setSoundEffects, setHaptics } = useProgress();
  const { dailyGoal, soundEffects, haptics } = progress;
  const name = goalName(dailyGoal);
  useTitle('Settings');
  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-[18px] px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-[2.1rem] leading-[1.1] font-extrabold wrap-anywhere">Settings</h1>
      <GoalDialog
        trigger={
          <button type="button" className={cx(rowClass, 'key bg-panel [--key-edge:var(--color-edge)]')}>
            <RowIcon colour="bg-level-1">
              <Icon name="star" size={30} />
            </RowIcon>
            <RowText title="Daily goal" detail={name ? `${name}, ${dailyGoal} XP` : `${dailyGoal} XP`} />
          </button>
        }
      />
      <SwitchRow
        title="Sound effects"
        detail="Taps, right and wrong"
        icon="vol"
        colour="bg-level-2"
        on={soundEffects}
        onChange={setSoundEffects}
      />
      {hasHaptics() && (
        <SwitchRow
          title="Vibration"
          detail="Feel your taps"
          icon="phone"
          colour="bg-level-3"
          on={haptics}
          onChange={setHaptics}
        />
      )}
      <AccountSettings />
      <Link
        to="/privacy"
        className="grid min-h-11 place-items-center self-center px-3 font-semibold text-pick-text"
      >
        What we save
      </Link>
    </div>
  );
}

type SwitchRowProps = {
  title: string;
  detail: string;
  icon: IconName;
  colour: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

function SwitchRow({ title, detail, icon, colour, on, onChange }: SwitchRowProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can name
    <label className={cx(rowClass, 'cursor-pointer bg-panel')}>
      <RowIcon colour={colour}>
        <Icon name={icon} size={30} />
      </RowIcon>
      <RowText title={title} detail={detail} />
      <Switch.Root
        checked={on}
        onCheckedChange={onChange}
        className="h-[32px] w-[56px] flex-none rounded-full border-2 border-muted bg-used p-[2px] transition-colors data-[state=checked]:border-baltic data-[state=checked]:bg-baltic"
      >
        <Switch.Thumb className="block size-[24px] rounded-full bg-muted transition-transform data-[state=checked]:translate-x-[24px] data-[state=checked]:bg-white motion-reduce:transition-none" />
      </Switch.Root>
    </label>
  );
}
