import { Breadcrumb, Button, Layout, Tooltip } from "antd";
import { SidebarSimpleIcon, UserCircleIcon } from "@phosphor-icons/react";
import { useColors } from "../themeMode.jsx";
import { LevelPill } from "./Pill.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

const PAGE_LABEL = { overview: "Overview", profiles: "Profiles", practice: "Practice", history: "History" };

function hashFor(page, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  return `#/${page}${query ? `?${query}` : ""}`;
}

// Breadcrumb items built from the real route: page, profile (switchable), then the selection.
function buildItems({ route, detail, profiles, profile, onNavigate }) {
  const { page, params } = route;
  const items = [{ key: "home", title: "Interview Prep", href: "#/overview" }];
  const deep = (page === "practice" || page === "history") && profile;
  items.push(
    deep
      ? { key: "page", title: PAGE_LABEL[page], href: hashFor(page, { profile: params.profile }) }
      : { key: "page", title: PAGE_LABEL[page] },
  );
  if (deep) {
    const profileItem = {
      key: "profile",
      title: `${profile.role} · ${profile.experienceLevel}`,
      menu: {
        selectable: true,
        selectedKeys: [profile._id],
        items: profiles.map((item) => ({ key: item._id, label: `${item.role} · ${item.experienceLevel}` })),
        onClick: ({ key }) => onNavigate(page, { profile: key }),
      },
    };
    if (detail) profileItem.href = hashFor(page, { profile: profile._id });
    items.push(profileItem);
    if (detail) items.push({ key: "detail", title: detail });
  }
  return items;
}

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

export default function TopBar({ route, detail, profiles, profilesLoading, currentProfile, collapsed, narrow, onToggleSidebar, onNavigate }) {
  const colors = useColors();
  const items = compact(buildItems({ route, detail, profiles, profile: currentProfile, onNavigate }), narrow);
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <Layout.Header className="topbar" style={{ borderBottom: `1px solid ${colors.border}` }}>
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
        <span className="topbar-divider" style={{ background: colors.border }} aria-hidden />
        <nav aria-label="Breadcrumb" className="crumbs">
          <Breadcrumb items={items} />
        </nav>
      </div>
      <div className="topbar-right">
        <ThemeToggle />
        {currentProfile ? (
          <Tooltip title="Current profile · open Profiles">
            <button
              type="button"
              className="profile-chip"
              onClick={() => onNavigate("profiles")}
              aria-label={`Current profile: ${currentProfile.role}, ${currentProfile.experienceLevel}. Open Profiles`}
              style={{ borderColor: colors.border, color: colors.ink, background: colors.surface }}
            >
              <UserCircleIcon size={18} weight="bold" aria-hidden />
              <span className="ellipsis profile-chip-role">{currentProfile.role}</span>
              <LevelPill level={currentProfile.experienceLevel} />
            </button>
          </Tooltip>
        ) : profilesLoading || route.page === "profiles" ? null : (
          <Button size="small" shape="round" icon={<UserCircleIcon size={16} />} onClick={() => onNavigate("profiles")}>
            Create a profile
          </Button>
        )}
      </div>
    </Layout.Header>
  );
}
