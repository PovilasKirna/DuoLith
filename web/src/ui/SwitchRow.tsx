import type { ReactNode } from 'react';
import { Row, RowIcon, RowText } from './Row';
import { Switch } from './Switch';

type Props = {
  title: string;
  detail: string;
  icon: ReactNode;
  colour: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

/** A setting to switch on and off. All of it can be tapped. */
export function SwitchRow({ title, detail, icon, colour, on, onChange }: Props) {
  return (
    <Row asChild variant="label">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can name */}
      <label>
        <RowIcon colour={colour}>{icon}</RowIcon>
        <RowText title={title} detail={detail} />
        <Switch checked={on} onCheckedChange={onChange} />
      </label>
    </Row>
  );
}
