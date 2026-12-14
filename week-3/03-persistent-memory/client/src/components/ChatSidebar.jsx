import { useRef } from "react";
import { Alert, Button, ConfigProvider, Dropdown, Skeleton, Tooltip, theme as antdThemes } from "antd";
import {
  ArrowClockwiseIcon,
  ChatCircleIcon,
  ChatCircleTextIcon,
  DatabaseIcon,
  DotsThreeIcon,
  PlusIcon,
  SidebarSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { chatMenuItems } from "./chatMenu.jsx";
import { colors, sidebarNoticeTheme, sidebarTheme } from "../theme.js";
import { groupByDay } from "../utils/format.js";

const WAIT = "Wait for the reply to finish";
const NAV_KEYS = ["ArrowDown", "ArrowUp", "Home", "End"];
export const NOT_SAVED_HINT =
  "Saved after the tutor's first reply. Until then this chat lives only in this tab and disappears if you refresh.";

function ListLoading() {
  return (
    <div className="side-loading" data-testid="list-loading" aria-busy="true" aria-label="Loading saved chats">
      {[0, 1, 2].map((row) => (
        <Skeleton.Input key={row} size="small" block />
      ))}
    </div>
  );
}

// Light, like the other error alerts, so it reads the same on the dark list.
function ListError({ error, onRetry }) {
  return (
    <ConfigProvider theme={sidebarNoticeTheme(antdThemes)}>
      <Alert
        type="error"
        showIcon
        icon={<WarningCircleIcon size={16} weight="bold" aria-hidden />}
        className="side-alert"
        title="Saved chats couldn't load."
        description={
          <div className="side-alert-body">
            <span>
              {error?.message}
              {error?.status ? <span className="mono-inline"> HTTP {error.status}</span> : null}
            </span>
            <Button size="small" icon={<ArrowClockwiseIcon size={14} aria-hidden />} onClick={onRetry}>
              Retry
            </Button>
          </div>
        }
        data-testid="list-error"
      />
    </ConfigProvider>
  );
}

// Dark chat list: brand, New chat, chats grouped by the day of their latest activity, and a note
// on where chats are stored. Arrow keys, Home and End move between chats.
export default function ChatSidebar({ chats, list, activeId, pending, onNewChat, onSelect, onMenu, onCollapse, onRetryList }) {
  const groups = groupByDay(chats);
  const buttons = useRef(new Map());
  const ordered = groups.flatMap((g) => g.chats);
  const focusId = ordered.some((c) => c.id === activeId) ? activeId : ordered[0]?.id;

  function onListKeyDown(event) {
    if (!NAV_KEYS.includes(event.key)) return;
    const index = ordered.findIndex((c) => buttons.current.get(c.id) === document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const last = ordered.length - 1;
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? last : event.key === "ArrowDown" ? Math.min(index + 1, last) : Math.max(index - 1, 0);
    buttons.current.get(ordered[next].id)?.focus();
  }

  return (
    <ConfigProvider theme={sidebarTheme(antdThemes)}>
      <aside className="side" style={{ background: colors.sidebar, color: colors.sidebarText }} aria-label="Chats">
        <div className="side-head">
          <div className="brand" style={{ color: colors.sidebarBrand }}>
            <span>Coding Tutor</span>
            {onCollapse && (
              <Tooltip title="Hide chat list" placement="right">
                <Button
                  type="text"
                  size="small"
                  icon={<SidebarSimpleIcon size={18} aria-hidden />}
                  onClick={onCollapse}
                  aria-label="Hide chat list"
                  style={{ color: colors.sidebarMuted }}
                />
              </Tooltip>
            )}
          </div>
          <Tooltip title={pending ? WAIT : null}>
            <Button
              type="primary"
              shape="round"
              block
              icon={<PlusIcon size={16} weight="bold" aria-hidden />}
              onClick={onNewChat}
              disabled={pending}
              data-testid="new-chat"
            >
              New chat
            </Button>
          </Tooltip>
        </div>

        <nav className="side-list" aria-label="Your chats" onKeyDown={onListKeyDown}>
          {list.status === "error" && <ListError error={list.error} onRetry={onRetryList} />}
          {groups.length === 0 && list.status !== "loading" && (
            <p className="side-empty" style={{ color: colors.sidebarMuted }}>
              No chats yet.
            </p>
          )}
          {groups.map((group) => (
            <div key={group.label} role="group" aria-labelledby={`grp-${group.label}`}>
              <div className="group-label" id={`grp-${group.label}`} style={{ color: colors.sidebarMuted }}>
                {group.label}
              </div>
              <ul className="items">
                {group.chats.map((chat) => {
                  const active = chat.id === activeId;
                  const blocked = pending && !active;
                  const Icon = active ? ChatCircleTextIcon : ChatCircleIcon;
                  return (
                    <li
                      key={chat.id}
                      className={`item ${active ? "is-active" : ""} ${blocked ? "is-blocked" : ""}`}
                      style={active ? { background: colors.sidebarActive, color: colors.sidebarActiveText } : { color: colors.sidebarText }}
                    >
                      <Tooltip title={blocked ? WAIT : null} placement="right">
                        <button
                          type="button"
                          ref={(el) => (el ? buttons.current.set(chat.id, el) : buttons.current.delete(chat.id))}
                          className="item-main"
                          tabIndex={chat.id === focusId ? 0 : -1}
                          aria-current={active ? "true" : undefined}
                          aria-disabled={blocked ? "true" : undefined}
                          onClick={() => !blocked && onSelect(chat.id)}
                          data-testid="chat-item"
                          data-chat-id={chat.id}
                          data-saved={chat.saved ? "true" : "false"}
                        >
                          <Icon size={16} weight={active ? "fill" : "regular"} aria-hidden />
                          <span className="item-text">
                            <span className="item-title">{chat.title}</span>
                            {!chat.saved && (
                              <span
                                className="item-note"
                                style={{ color: active ? colors.sidebarActiveText : colors.sidebarNote }}
                                title={NOT_SAVED_HINT}
                                data-testid="chat-item-unsaved"
                              >
                                Not saved yet
                              </span>
                            )}
                          </span>
                        </button>
                      </Tooltip>
                      <Dropdown
                        trigger={["click"]}
                        disabled={pending}
                        menu={{ items: chatMenuItems(), onClick: ({ key }) => onMenu(key, chat) }}
                      >
                        <Button
                          type="text"
                          size="small"
                          className="item-menu"
                          icon={<DotsThreeIcon size={18} weight="bold" aria-hidden />}
                          aria-label={`Actions for ${chat.title}`}
                          tabIndex={chat.id === focusId ? 0 : -1}
                          style={{ color: active ? colors.sidebarActiveText : colors.sidebarText }}
                          data-testid="chat-item-menu"
                        />
                      </Dropdown>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {list.status === "loading" && <ListLoading />}
        </nav>

        <div className="side-foot" style={{ color: colors.sidebarMuted, borderColor: colors.sidebarLine }}>
          <DatabaseIcon size={16} aria-hidden className="side-foot-icon" />
          <span>
            Saved in MongoDB by conversation ID. An ID is not an account: there is no sign-in, so anyone using
            this server sees every chat.
          </span>
        </div>
      </aside>
    </ConfigProvider>
  );
}
