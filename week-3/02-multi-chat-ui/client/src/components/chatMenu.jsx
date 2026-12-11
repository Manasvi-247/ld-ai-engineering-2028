import { BroomIcon, CopyIcon, TrashIcon } from "@phosphor-icons/react";

// Shared by the chat list "…" menu and the header actions menu.
export function chatMenuItems(chat) {
  return [
    { key: "copy-id", label: "Copy conversation ID", icon: <CopyIcon size={16} aria-hidden /> },
    { type: "divider" },
    {
      key: "clear",
      label: "Clear messages",
      icon: <BroomIcon size={16} aria-hidden />,
      disabled: chat.messages.length === 0,
    },
    { key: "remove", label: "Remove from list", icon: <TrashIcon size={16} aria-hidden />, danger: true },
  ];
}
