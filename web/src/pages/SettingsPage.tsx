import { Link } from '@tanstack/react-router';
import { AccountSettings } from '@/account/AccountSettings';
import { useProgress } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { hasHaptics } from '@/lib/haptics';
import { Button } from '@/ui/Button';
import { Group, GroupIcon } from '@/ui/Group';
import { SwitchRow } from '@/ui/SwitchRow';

export function SettingsPage() {
  const { progress, setSoundEffects, setHaptics } = useProgress();
  const { soundEffects, haptics } = progress;
  useTitle('Settings');
  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-6 px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-3xl leading-[1.1] font-extrabold wrap-anywhere">Settings</h1>
      <Group title="App">
        <SwitchRow
          icon={<GroupIcon name="vol" colour="bg-level-2" />}
          title="Sound effects"
          on={soundEffects}
          onChange={setSoundEffects}
        />
        {hasHaptics() && (
          <SwitchRow
            icon={<GroupIcon name="phone" colour="bg-level-3" />}
            title="Vibration"
            on={haptics}
            onChange={setHaptics}
          />
        )}
      </Group>
      <AccountSettings />
      <p className="-mx-2 flex flex-wrap gap-x-7">
        <Button asChild variant="link" size="sm">
          <Link to="/privacy">What we save</Link>
        </Button>
        <Button asChild variant="link" size="sm">
          <Link to="/terms">Terms of use</Link>
        </Button>
      </p>
    </div>
  );
}
