import { Link } from '@tanstack/react-router';
import { AccountSettings } from '@/account/AccountSettings';
import { useProgress } from '@/app/services';
import { GoalDialog, goalName } from '@/layout/GoalDialog';
import { useTitle } from '@/layout/useTitle';
import { hasHaptics } from '@/lib/haptics';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Row, RowButton, RowIcon, RowText } from '@/ui/Row';
import { Switch } from '@/ui/Switch';

export function SettingsPage() {
  const { progress, setSoundEffects, setHaptics } = useProgress();
  const { dailyGoal, soundEffects, haptics } = progress;
  const name = goalName(dailyGoal);
  useTitle('Settings');
  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-[18px] px-[20px] pt-[26px] pb-8 lg:px-0">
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
      <Button asChild variant="link" size="sm" className="self-center">
        <Link to="/privacy">What we save</Link>
      </Button>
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
    <Row asChild variant="label">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can name */}
      <label>
        <RowIcon colour={colour}>
          <Icon name={icon} size={30} />
        </RowIcon>
        <RowText title={title} detail={detail} />
        <Switch checked={on} onCheckedChange={onChange} />
      </label>
    </Row>
  );
}
