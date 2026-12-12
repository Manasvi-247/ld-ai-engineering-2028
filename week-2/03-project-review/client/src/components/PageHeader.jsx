import { Flex, Typography } from "antd";

export default function PageHeader({ title, subtitle, tag, extra }) {
  return (
    <Flex justify="space-between" align="flex-end" wrap gap={14}>
      <div style={{ minWidth: 0 }}>
        <Flex align="center" gap={10} wrap>
          <Typography.Title level={2} className="page-title">
            {title}
          </Typography.Title>
          {tag}
        </Flex>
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
