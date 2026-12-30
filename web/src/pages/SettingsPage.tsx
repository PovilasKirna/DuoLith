import { Link } from '@tanstack/react-router';
import { AccountSettings } from '@/account/AccountSettings';
import { useProgress } from '@/app/services';
import { GoalDialog, goalName } from '@/layout/GoalDialog';
import { useTitle } from '@/layout/useTitle';
import { hasHaptics } from '@/lib/haptics';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { RowButton, RowIcon, RowText } from '@/ui/Row';
import { SwitchRow } from '@/ui/SwitchRow';

export function SettingsPage() {
  const { progress, setSoundEffects, setHaptics } = useProgress();
  const { dailyGoal, soundEffects, haptics } = progress;
  const name = goalName(dailyGoal);
  useTitle('Settings');
  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-4 px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-3xl leading-[1.1] font-extrabold wrap-anywhere">Settings</h1>
      <GoalDialog
        trigger={
          <RowButton>
            <RowIcon colour="bg-level-1">
              <Icon name="star" size={30} />
            </RowIcon>
            <RowText title="Daily goal" detail={name ? `${name}, ${dailyGoal} XP` : `${dailyGoal} XP`} />
          </RowButton>
        }
      />
      <SwitchRow
        title="Sound effects"
        detail="Taps, right and wrong"
        icon={<Icon name="vol" size={30} />}
        colour="bg-level-2"
        on={soundEffects}
        onChange={setSoundEffects}
      />
      {hasHaptics() && (
        <SwitchRow
          title="Vibration"
          detail="Feel your taps"
          icon={<Icon name="phone" size={30} />}
          colour="bg-level-3"
          on={haptics}
          onChange={setHaptics}
        />
      )}
      <AccountSettings />
      <Button asChild variant="link">
        <Link to="/privacy">What we save</Link>
      </Button>
    </div>
  );
}
