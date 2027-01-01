import type { ReactNode } from 'react';
import { GroupRow, GroupText } from './Group';
import { Switch } from './Switch';

type Props = {
  icon?: ReactNode;
  title: string;
  detail?: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

/** A setting to switch on and off, in a `Group`. All of it can be tapped. */
export function SwitchRow({ icon, title, detail, on, onChange }: Props) {
  return (
    <GroupRow asChild className="cursor-pointer">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can name */}
      <label>
        {icon}
        <GroupText title={title} detail={detail} />
        <Switch checked={on} onCheckedChange={onChange} />
      </label>
    </GroupRow>
  );
}
