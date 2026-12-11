import { Layout, Tooltip } from "antd";
import { ClockCounterClockwiseIcon, SquaresFourIcon, TargetIcon, UserCircleIcon } from "@phosphor-icons/react";
import { useColors } from "../themeMode.jsx";

export const PAGES = [
  { key: "overview", label: "Overview", Icon: SquaresFourIcon },
  { key: "profiles", label: "Profiles", Icon: UserCircleIcon },
  { key: "practice", label: "Practice", Icon: TargetIcon },
  { key: "history", label: "History", Icon: ClockCounterClockwiseIcon },
];

// Dark navigation rail. Collapses to icons with tooltips; the top bar owns the toggle.
export default function Sidebar({ page, onNavigate, collapsed }) {
  const colors = useColors();
  return (
    <Layout.Sider
      width={212}
      collapsedWidth={76}
      collapsed={collapsed}
      trigger={null}
      className="sidebar"
      aria-label="Main navigation"
    >
      <div className={`sidebar-inner ${collapsed ? "is-collapsed" : ""}`} style={{ color: colors.sidebarText }}>
        <a
          href="#/overview"
          className="brand"
          style={{ color: colors.sidebarBrand }}
          onClick={(event) => {
            event.preventDefault();
            onNavigate("overview");
          }}
          aria-label="Interview Prep, go to Overview"
        >
          {collapsed ? (
            <span className="brand-mark">IP</span>
          ) : (
            <>
              <span>Interview Prep</span>
              <small style={{ color: colors.sidebarMuted }}>Practice workspace</small>
            </>
          )}
        </a>

        <nav className="side-nav" aria-label="Sections">
          {PAGES.map(({ key, label, Icon }) => {
            const active = page === key;
            return (
              <Tooltip key={key} title={collapsed ? label : null} placement="right">
                <a
                  href={`#/${key}`}
                  aria-label={collapsed ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`side-link ${active ? "is-active" : ""}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(key);
                  }}
                  style={
                    active
                      ? { background: colors.sidebarActive, color: colors.sidebarActiveText }
                      : { color: colors.sidebarText }
                  }
                >
                  <Icon size={19} weight={active ? "fill" : "regular"} aria-hidden />
                  {!collapsed && <span>{label}</span>}
                </a>
              </Tooltip>
            );
          })}
        </nav>
      </div>
    </Layout.Sider>
  );
}
