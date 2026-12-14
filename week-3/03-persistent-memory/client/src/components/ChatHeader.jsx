import { Button, Dropdown, Tooltip } from "antd";
import {
  CheckIcon,
  CloudSlashIcon,
  DatabaseIcon,
  DotsThreeIcon,
  HashIcon,
  ListIcon,
  ListMagnifyingGlassIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { NOT_SAVED_HINT } from "./ChatSidebar.jsx";
import { chatMenuItems } from "./chatMenu.jsx";
import { useCopy } from "../hooks/useCopy.js";
import { colors, tags } from "../theme.js";
import { plural, shortId } from "../utils/format.js";

function IdChip({ id }) {
  const [copied, copy] = useCopy();
  return (
    <Tooltip
      title={
        <span>
          <span className="mono-inline">{id}</span>
          <br />
          {copied ? "Copied" : "Click to copy"}
        </span>
      }
    >
      <button
        type="button"
        className="id-chip"
        style={{ background: colors.page, borderColor: colors.line, color: colors.ink }}
        onClick={() => copy(id)}
        aria-label={`Conversation ID ${id}. Copy to clipboard`}
        data-testid="id-chip"
        data-full-id={id}
      >
        {copied ? <CheckIcon size={13} aria-hidden /> : <HashIcon size={13} aria-hidden />}
        {shortId(id)}
      </button>
    </Tooltip>
  );
}

function StorageTag({ saved }) {
  const tone = saved ? tags.saved : tags.notSaved;
  return (
    <Tooltip
      title={
        saved
          ? "Stored as one Conversation document and one Message document per message. Reopens after a refresh or a server restart."
          : NOT_SAVED_HINT
      }
    >
      <span
        className="pill"
        style={{ background: tone.bg, color: tone.text }}
        tabIndex={0}
        data-testid={saved ? "saved-tag" : "not-saved-tag"}
      >
        {saved ? <DatabaseIcon size={13} weight="bold" aria-hidden /> : <CloudSlashIcon size={13} weight="bold" aria-hidden />}
        {saved ? "Saved in MongoDB" : "Not saved yet"}
      </span>
    </Tooltip>
  );
}

function countLabel(chat) {
  if (chat.history.status === "loading") return "Loading messages…";
  if (chat.history.status !== "loaded") return "Messages not loaded";
  const failed = chat.messages.filter((m) => m.status === "failed").length;
  return `${plural(chat.messages.length, "message")}${failed ? ` · ${failed} not sent` : ""}`;
}

// Title, conversation ID, where the chat is stored and the actions for the open chat.
export default function ChatHeader({ chat, pending, onOpenList, listButtonLabel, onDetails, onMenu }) {
  const ListToggleIcon = listButtonLabel === "Show chat list" ? SidebarSimpleIcon : ListIcon;
  return (
    <header className="chat-head" style={{ borderColor: colors.line, background: colors.surface }}>
      {onOpenList && (
        <Tooltip title={listButtonLabel}>
          <Button type="text" icon={<ListToggleIcon size={18} aria-hidden />} onClick={onOpenList} aria-label={listButtonLabel} />
        </Tooltip>
      )}
      <div className="chat-head-main">
        <h1 className="chat-title" title={chat.title} data-testid="chat-title">
          {chat.title}
        </h1>
        <div className="meta" style={{ color: colors.muted }}>
          <IdChip id={chat.id} />
          <StorageTag saved={chat.saved} />
          <span data-testid="message-count">{countLabel(chat)}</span>
        </div>
      </div>
      <div className="chat-head-actions">
        <Button icon={<ListMagnifyingGlassIcon size={16} aria-hidden />} onClick={onDetails} aria-label="Request details" data-testid="request-details">
          <span className="hide-narrow">Request details</span>
        </Button>
        <Dropdown
          trigger={["click"]}
          disabled={pending}
          placement="bottomRight"
          menu={{ items: chatMenuItems(), onClick: ({ key }) => onMenu(key, chat) }}
        >
          <Button type="text" icon={<DotsThreeIcon size={20} weight="bold" aria-hidden />} aria-label="Chat actions" />
        </Dropdown>
      </div>
    </header>
  );
}
