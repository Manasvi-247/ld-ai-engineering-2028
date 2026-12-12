import { Breadcrumb, Button, Layout, Tooltip } from "antd";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";

// On narrow screens only the last two crumbs stay; the rest fold into an ellipsis menu.
function compact(items, narrow) {
  if (!narrow || items.length <= 2) return items;
  const hidden = items.slice(0, -2);
  return [
    {
      key: "more",
      title: <span aria-label="Earlier pages">…</span>,
      menu: {
        items: hidden.map((item) => ({
          key: item.key,
          label: item.href ? <a href={item.href}>{item.title}</a> : item.title,
        })),
      },
    },
    ...items.slice(-2),
  ];
}

function HealthDot({ health }) {
  if (!health) return null;
  const up = health.db === "up";
  const label = up ? "Database connected" : "Database unavailable";
  return (
    <Tooltip title={up ? "API and MongoDB are reachable" : "The API answered but MongoDB is down"}>
      <span className="health" data-testid="health" style={{ color: up ? colors.success : colors.error }}>
        <span className="health-dot" style={{ background: up ? colors.success : colors.error }} aria-hidden />
        {label}
      </span>
    </Tooltip>
  );
}

export default function TopBar({ crumbs, health, collapsed, narrow, onToggleSidebar }) {
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <Layout.Header className="topbar" style={{ borderBottom: `1px solid ${colors.line}` }}>
      <div className="topbar-left">
        <Tooltip title={toggleLabel}>
          <Button
            type="text"
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            icon={<SidebarSimpleIcon size={20} weight="bold" />}
            onClick={onToggleSidebar}
          />
        </Tooltip>
        <span className="topbar-divider" style={{ background: colors.line }} aria-hidden />
        <nav aria-label="Breadcrumb" className="crumbs" data-testid="breadcrumb">
          <Breadcrumb items={compact(crumbs, narrow)} />
        </nav>
      </div>
      <div className="topbar-right">
        <HealthDot health={health} />
      </div>
    </Layout.Header>
  );
}
