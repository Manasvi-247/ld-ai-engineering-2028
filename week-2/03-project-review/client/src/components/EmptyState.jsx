import { Empty, Flex, Typography } from "antd";
import { colors } from "../theme.js";

// Empty state that always names the next step.
export default function EmptyState({ icon: Icon, title, description, action, compact = false }) {
  return (
    <Empty
      image={Icon ? <Icon size={compact ? 32 : 44} weight="duotone" color={colors.muted} aria-hidden /> : Empty.PRESENTED_IMAGE_SIMPLE}
      styles={{ image: { height: "auto", marginBottom: 8 } }}
      description={
        <Flex vertical gap={2} align="center">
          <Typography.Text strong>{title}</Typography.Text>
          {description && (
            <Typography.Text type="secondary" style={{ maxWidth: 380 }}>
              {description}
            </Typography.Text>
          )}
        </Flex>
      }
      style={{ padding: compact ? "12px 0" : "28px 0", margin: 0 }}
    >
      {action}
    </Empty>
  );
}
