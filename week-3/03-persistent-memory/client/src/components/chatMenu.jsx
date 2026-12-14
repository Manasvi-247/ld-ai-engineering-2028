import { CopyIcon, TrashIcon } from "@phosphor-icons/react";

// Shared by the chat list "…" menu and the header actions menu.
export function chatMenuItems() {
  return [
    { key: "copy-id", label: "Copy conversation ID", icon: <CopyIcon size={16} aria-hidden /> },
    { type: "divider" },
    {
      key: "delete",
      label: <span data-testid="delete-chat">Delete chat</span>,
      icon: <TrashIcon size={16} aria-hidden />,
      danger: true,
    },
  ];
}
