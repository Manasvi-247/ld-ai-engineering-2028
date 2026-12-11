import { Flex, Switch } from "antd";
import { useId } from "react";

// Switches AI feedback between the structured rows and the raw text the model returned.
export default function PlainTextSwitch({ checked, onChange }) {
  const id = useId();
  return (
    <Flex align="center" gap={8}>
      <Switch id={id} size="small" checked={checked} onChange={onChange} />
      <label htmlFor={id} className="switch-label">
        Plain text
      </label>
    </Flex>
  );
}
