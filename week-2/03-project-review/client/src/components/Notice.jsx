import { Alert } from "antd";
import { CheckCircleIcon, InfoIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";

const ICONS = { success: CheckCircleIcon, info: InfoIcon, warning: WarningIcon, error: XCircleIcon };

// antd Alert with a Phosphor icon. Server messages go in as the description, unchanged.
export default function Notice({ type = "info", title, description, action, onClose, testId }) {
  const Icon = ICONS[type];
  return (
    <Alert
      type={type}
      showIcon
      icon={<Icon size={18} weight="bold" aria-hidden />}
      title={title}
      description={description}
      action={action}
      closable={onClose ? { onClose } : false}
      role={type === "error" ? "alert" : "status"}
      data-testid={testId}
    />
  );
}
