import { Alert } from "antd";
import { CheckCircleIcon, InfoIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";

const ICONS = { success: CheckCircleIcon, info: InfoIcon, warning: WarningIcon, error: XCircleIcon };

// antd Alert with a Phosphor icon; server messages are passed in as the description.
export default function Notice({ type = "info", title, description, action, onClose }) {
  const Icon = ICONS[type];
  return (
    <Alert
      type={type}
      showIcon
      icon={<Icon size={18} weight="bold" />}
      title={title}
      description={description}
      action={action}
      closable={onClose ? { onClose } : false}
    />
  );
}
