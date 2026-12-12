import { Layout, Tooltip } from "antd";
import { ClipboardTextIcon, ListChecksIcon, SquaresFourIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";

export const SECTIONS = [
  { key: "overview", label: "Overview", Icon: SquaresFourIcon },
  { key: "submissions", label: "Submissions", Icon: ClipboardTextIcon, count: "submissions" },
  { key: "rubrics", label: "Rubrics", Icon: ListChecksIcon, count: "rubrics" },
];

// Graphite navigation rail. Collapses to icons with tooltips; the top bar owns the toggle.
export default function Sidebar({ section, counts, onNavigate, collapsed }) {
  return (
    <Layout.Sider
      width={216}
      collapsedWidth={72}
      collapsed={collapsed}
      trigger={null}
      className="sidebar"
      aria-label="Main navigation"
    >
      <div className={`sidebar-inner ${collapsed ? "is-collapsed" : ""}`} style={{ color: colors.sidebarText }}>
        <a
          href="#/overview"
          className="brand"
          style={{ color: colors.sidebarText }}
          onClick={(event) => {
            event.preventDefault();
            onNavigate("#/overview");
          }}
          aria-label="Review Desk, go to Overview"
        >
          <span className="brand-mark" style={{ background: colors.primary, color: colors.primaryText }} aria-hidden>
            RD
          </span>
          {!collapsed && (
            <span className="brand-text">
              <span>Review Desk</span>
              <small style={{ color: colors.sidebarMuted }}>Project reviews</small>
            </span>
          )}
        </a>

        <nav className="side-nav" aria-label="Sections">
          {SECTIONS.map(({ key, label, Icon, count }) => {
            const active = section === key;
            const value = count ? counts?.[count] : undefined;
            return (
              <Tooltip key={key} title={collapsed ? label : null} placement="right">
                <a
                  href={`#/${key}`}
                  aria-label={collapsed ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`side-link ${active ? "is-active" : ""}`}
                  data-testid={`nav-${key}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(`#/${key}`);
                  }}
                  style={{
                    background: active ? colors.sidebarActive : undefined,
                    color: active ? colors.sidebarText : colors.sidebarMuted,
                  }}
                >
                  <Icon size={19} weight={active ? "fill" : "regular"} aria-hidden />
                  {!collapsed && <span className="side-label">{label}</span>}
                  {!collapsed && value !== undefined && (
                    <span className="side-count" aria-label={`${value} ${label.toLowerCase()}`}>
                      {value}
                    </span>
                  )}
                </a>
              </Tooltip>
            );
          })}
        </nav>
      </div>
    </Layout.Sider>
  );
}
