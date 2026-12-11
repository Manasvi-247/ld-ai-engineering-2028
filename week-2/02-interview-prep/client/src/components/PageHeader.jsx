import { Flex, Typography } from "antd";

export default function PageHeader({ title, subtitle, extra }) {
  return (
    <Flex justify="space-between" align="flex-end" wrap gap={14}>
      <div style={{ minWidth: 0 }}>
        <Typography.Title level={2} className="page-title">
          {title}
        </Typography.Title>
        {subtitle && (
          <Typography.Text type="secondary" style={{ display: "block", marginTop: 4 }}>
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
