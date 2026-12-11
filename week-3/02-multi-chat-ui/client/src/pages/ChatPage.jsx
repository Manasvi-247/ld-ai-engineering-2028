import { useReducer, useRef, useState } from "react";
import { Alert, App, Drawer, Grid } from "antd";
import { InfoIcon } from "@phosphor-icons/react";
import ChatHeader from "../components/ChatHeader.jsx";
import ChatSidebar from "../components/ChatSidebar.jsx";
import Composer from "../components/Composer.jsx";
import { NoChats } from "../components/EmptyStates.jsx";
import { FAILED_HEADLINE } from "../components/Message.jsx";
import RequestDetailsDrawer from "../components/RequestDetailsDrawer.jsx";
import Transcript from "../components/Transcript.jsx";
import { api } from "../services/api.js";
import { chatReducer, createChat, initialState, newestFirst } from "../state/chats.js";
import { colors } from "../theme.js";

function errorOf(err) {
  return { status: err?.status ?? 0, message: err?.message || FAILED_HEADLINE };
}

export default function ChatPage() {
  const { message, modal } = App.useApp();
  const screens = Grid.useBreakpoint();
  const narrow = screens.md === false;

  // The first chat (and its ID) is created once by the lazy initializer.
  const [state, dispatch] = useReducer(chatReducer, undefined, initialState);
  const [drafts, setDrafts] = useState({});
  const [bannerOpen, setBannerOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [listHidden, setListHidden] = useState(false);
  const [listDrawerOpen, setListDrawerOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const composer = useRef(null);

  const { chats, activeId, pending } = state;
  const active = activeId ? chats[activeId] : null;
  const ordered = newestFirst(chats);
  const isPending = pending !== null;

  const focusComposer = () => requestAnimationFrame(() => composer.current?.focus());

  // New chat handler: the only place (besides the initializer) that creates a conversation ID.
  function startChat(prefill = "") {
    if (isPending) return;
    const chat = createChat();
    dispatch({ type: "new_chat", chat });
    if (prefill) setDrafts((d) => ({ ...d, [chat.id]: prefill }));
    setListDrawerOpen(false);
    focusComposer();
  }

  function selectChat(chatId) {
    if (isPending) return;
    dispatch({ type: "select", chatId });
    setListDrawerOpen(false);
  }

  // The originating chat ID is captured before the request starts, and the reply (or the
  // failure) is written back to that chat, whichever chat is open when it returns.
  async function request(chatId, prompt, messageId) {
    const chatTitle = chats[chatId]?.title;
    setAnnouncement("Waiting for the tutor to reply.");
    try {
      const { reply, trace } = await api.chat({ conversationId: chatId, prompt });
      dispatch({ type: "send_success", chatId, messageId, reply, trace });
      setAnnouncement(`The tutor replied${chatTitle ? ` in ${chatTitle}` : ""}.`);
    } catch (err) {
      dispatch({ type: "send_failure", chatId, messageId, error: errorOf(err), trace: err.trace });
      setAnnouncement(`${FAILED_HEADLINE} ${err?.message ?? ""}`.trim());
    }
  }

  function send(text) {
    if (isPending || !active) return;
    const chatId = active.id;
    const userMessage = { id: crypto.randomUUID(), role: "user", text, status: "sent", at: Date.now() };
    dispatch({ type: "send_start", chatId, message: userMessage });
    setDrafts((d) => ({ ...d, [chatId]: "" }));
    request(chatId, text, userMessage.id);
  }

  function retry(messageId) {
    if (isPending || !active) return;
    const chatId = active.id;
    const original = active.messages.find((m) => m.id === messageId);
    if (!original) return;
    dispatch({ type: "retry_start", chatId, messageId });
    request(chatId, original.text, messageId);
  }

  async function clearMessages(chat) {
    try {
      const { trace } = await api.clearConversation(chat.id);
      dispatch({ type: "clear_messages", chatId: chat.id, trace });
      message.success("Messages cleared in this tab and on the server.");
    } catch (err) {
      dispatch({ type: "log_request", chatId: chat.id, trace: err.trace, outcome: "failed", error: errorOf(err) });
      message.error(`Couldn't clear the server's memory, so nothing was cleared. ${err.message}`);
    }
  }

  function onMenu(key, chat) {
    if (isPending) return;
    if (key === "copy-id") {
      navigator.clipboard.writeText(chat.id).then(
        () => message.success("Conversation ID copied."),
        () => message.error("Couldn't copy. Open Request details to select the ID."),
      );
    } else if (key === "clear") {
      modal.confirm({
        title: `Clear messages in "${chat.title}"?`,
        content:
          "This empties the transcript here and also clears the server's memory of this conversation, so the tutor starts fresh. The chat keeps its conversation ID.",
        okText: "Clear messages",
        okButtonProps: { danger: true },
        cancelText: "Cancel",
        onOk: () => clearMessages(chat),
      });
    } else if (key === "remove") {
      modal.confirm({
        title: `Remove "${chat.title}" from the list?`,
        content:
          "The chat disappears from this tab only. The server keeps its history for this conversation ID until it restarts; use Clear messages first if you want that gone too.",
        okText: "Remove from list",
        okButtonProps: { danger: true },
        cancelText: "Cancel",
        onOk: () => {
          dispatch({ type: "remove", chatId: chat.id });
          setDrafts(({ [chat.id]: _gone, ...rest }) => rest);
          message.success("Removed from the list.");
        },
      });
    }
  }

  const sidebar = (
    <ChatSidebar
      chats={ordered}
      activeId={activeId}
      pending={isPending}
      onNewChat={() => startChat()}
      onSelect={selectChat}
      onMenu={onMenu}
      onCollapse={narrow ? null : () => setListHidden(true)}
    />
  );

  const showSidebarInline = !narrow && !listHidden;
  const listToggle = narrow
    ? { onOpenList: () => setListDrawerOpen(true), listButtonLabel: "Open chat list" }
    : listHidden
      ? { onOpenList: () => setListHidden(false), listButtonLabel: "Show chat list" }
      : {};

  return (
    <div className={`app ${showSidebarInline ? "" : "no-side"}`} style={{ background: colors.page }}>
      {showSidebarInline && sidebar}
      {narrow && (
        <Drawer
          open={listDrawerOpen}
          onClose={() => setListDrawerOpen(false)}
          placement="left"
          size={288}
          closable={false}
          styles={{ body: { padding: 0 } }}
          title={null}
        >
          {sidebar}
        </Drawer>
      )}

      <main className="main" style={{ color: colors.ink }}>
        {active ? (
          <>
            <ChatHeader
              chat={active}
              pending={isPending}
              onDetails={() => setDetailsOpen(true)}
              onMenu={onMenu}
              {...listToggle}
            />
            {bannerOpen && (
              <Alert
                type="info"
                banner
                showIcon
                icon={<InfoIcon size={16} weight="bold" aria-hidden />}
                title="Chats live in this browser tab. Refreshing clears them; no history is saved."
                closable={{ onClose: () => setBannerOpen(false), "aria-label": "Dismiss notice" }}
                className="tab-banner"
                data-testid="tab-banner"
              />
            )}
            <Transcript
              chat={active}
              pending={pending?.chatId === active.id}
              onRetry={retry}
              onPick={(prompt) => {
                setDrafts((d) => ({ ...d, [active.id]: prompt }));
                focusComposer();
              }}
            />
            <Composer
              ref={composer}
              value={drafts[active.id] ?? ""}
              onChange={(value) => setDrafts((d) => ({ ...d, [active.id]: value }))}
              onSend={send}
              pending={isPending}
            />
          </>
        ) : (
          <>
            {!showSidebarInline && listToggle.onOpenList && (
              <ChatHeaderless onOpenList={listToggle.onOpenList} label={listToggle.listButtonLabel} />
            )}
            <NoChats onStart={startChat} />
          </>
        )}
      </main>

      <RequestDetailsDrawer open={detailsOpen && Boolean(active)} onClose={() => setDetailsOpen(false)} chat={active} />

      <div className="visually-hidden" aria-live="polite" role="status" data-testid="live">
        {announcement}
      </div>
    </div>
  );
}

function ChatHeaderless({ onOpenList, label }) {
  return (
    <div className="chat-head bare" style={{ borderColor: colors.line, background: colors.surface }}>
      <button type="button" className="link-button" onClick={onOpenList} style={{ color: colors.accent }}>
        {label}
      </button>
    </div>
  );
}
