import { Card, Flex, Typography } from "antd";
import { useColors } from "../themeMode.jsx";

export default function StatTile({ icon: Icon, label, value, sub, children }) {
  const colors = useColors();
  return (
    <Card size="small" className="stat-tile">
      <Flex vertical gap={6}>
        <Flex align="center" gap={8} style={{ color: colors.muted }}>
          <Icon size={18} weight="bold" aria-hidden />
          <Typography.Text type="secondary" style={{ fontWeight: 600 }}>
            {label}
          </Typography.Text>
        </Flex>
        {value !== undefined && <div className="stat-value">{value}</div>}
        {children}
        {sub && <Typography.Text type="secondary" style={{ fontSize: 13 }}>{sub}</Typography.Text>}
      </Flex>
    </Card>
  );
}
