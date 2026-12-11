import { Button } from "antd";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import Notice from "./Notice.jsx";

export default function LoadError({ message, onRetry }) {
  return (
    <Notice
      type="error"
      title="Your goals and plans could not be loaded"
      description={message}
      action={
        <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={onRetry}>
          Retry
        </Button>
      }
    />
  );
}
