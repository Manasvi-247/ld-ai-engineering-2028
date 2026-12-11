import { Flex, Typography } from "antd";

export default function PageHeader({ title, subtitle, extra }) {
  return (
    <Flex justify="space-between" align="center" wrap gap={12}>
      <div style={{ minWidth: 0 }}>
        <Typography.Title level={3} style={{ margin: 0, letterSpacing: "-0.01em" }}>
          {title}
        </Typography.Title>
        {subtitle && (
          <Typography.Text type="secondary" style={{ display: "block", marginTop: 2 }}>
            {subtitle}
          </Typography.Text>
        )}
      </div>
      {extra && (
        <Flex gap={8} wrap>
          {extra}
        </Flex>
      )}
    </Flex>
  );
}
