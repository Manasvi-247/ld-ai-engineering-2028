import { useEffect, useReducer, useRef, useState } from "react";
import { Alert, App, Drawer, Grid } from "antd";
import { DatabaseIcon, WarningIcon } from "@phosphor-icons/react";
import ChatHeader from "../components/ChatHeader.jsx";
import ChatSidebar from "../components/ChatSidebar.jsx";
import Composer from "../components/Composer.jsx";
import { NoChats } from "../components/EmptyStates.jsx";
import { FAILED_HEADLINE, failedHeadline } from "../components/Message.jsx";
import RequestDetailsDrawer from "../components/RequestDetailsDrawer.jsx";
import Transcript from "../components/Transcript.jsx";
import { api } from "../services/api.js";
import { chatReducer, createChat, initialState, newestFirst } from "../state/chats.js";
import { colors } from "../theme.js";

function errorOf(err) {
  return { status: err?.status ?? 0, message: err?.message || FAILED_HEADLINE };
}

// Why the composer is locked for a saved chat whose messages aren't on screen yet, if it is.
function composerLock(chat) {
  if (chat.history.status === "loaded") return null;
  if (chat.history.status === "error") return "Load this chat's messages before sending.";
  return "Loading this chat's messages…";
}

export default function ChatPage() {
  const { message, modal } = App.useApp();
  const screens = Grid.useBreakpoint();
  const narrow = screens.md === false;

  // The first chat (and its ID) is created once by the lazy initializer.
  const [state, dispatch] = useReducer(chatReducer, undefined, initialState);
  const [health, setHealth] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [bannerOpen, setBannerOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [listHidden, setListHidden] = useState(false);
  const [listDrawerOpen, setListDrawerOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const composer = useRef(null);
  const started = useRef(false);
  const historyLoads = useRef(new Set());

  const { chats, activeId, pending, list } = state;
  const active = activeId ? chats[activeId] : null;
  const ordered = newestFirst(chats);
  const isPending = pending !== null;

  async function loadList() {
    dispatch({ type: "list_start" });
    try {
      const { conversations } = await api.listConversations();
      dispatch({ type: "list_success", conversations });
    } catch (err) {
      dispatch({ type: "list_failure", error: errorOf(err) });
    }
  }

  // Messages are fetched the first time a saved chat is opened and then kept for this tab.
  // The ref stops a second fetch for the same chat while one is already running.
  async function loadHistory(chatId) {
    if (historyLoads.current.has(chatId)) return;
    historyLoads.current.add(chatId);
    dispatch({ type: "history_start", chatId });
    try {
      const { messages, trace } = await api.getMessages(chatId);
      dispatch({ type: "history_success", chatId, messages, trace });
    } catch (err) {
      dispatch({ type: "history_failure", chatId, error: errorOf(err), trace: err.trace });
      setAnnouncement(`This chat's messages couldn't load. ${err?.message ?? ""}`.trim());
    } finally {
      historyLoads.current.delete(chatId);
    }
  }

  // React's development mode runs mount effects twice; the ref keeps it to one list request.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    loadList();
    api.health().then(setHealth, () => setHealth(null));
  }, []);

  const activeHistory = active?.history.status;
  useEffect(() => {
    if (activeId && activeHistory === "idle") loadHistory(activeId);
  }, [activeId, activeHistory]);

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
      dispatch({ type: "send_success", chatId, prompt, reply, trace });
      setAnnouncement(`The tutor replied${chatTitle ? ` in ${chatTitle}` : ""}.`);
    } catch (err) {
      const error = errorOf(err);
      dispatch({ type: "send_failure", chatId, messageId, error, trace: err.trace });
      setAnnouncement(`${failedHeadline(error)} ${error.message}`.trim());
    }
  }

  function send(text) {
    if (isPending || !active || active.history.status !== "loaded") return;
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

  function forget(chatId) {
    dispatch({ type: "remove", chatId });
    setDrafts(({ [chatId]: _gone, ...rest }) => rest);
  }

  // DELETE runs for unsaved chats too: it is idempotent, and it clears a partial record the
  // server may have kept if saving a reply failed halfway.
  async function deleteChat(chat) {
    try {
      await api.deleteConversation(chat.id);
      forget(chat.id);
      message.success(chat.saved ? "Chat deleted from MongoDB." : "Chat removed.");
    } catch (err) {
      dispatch({ type: "log_request", chatId: chat.id, trace: err.trace, outcome: "failed", error: errorOf(err) });
      message.error(`Couldn't delete the chat, so it is still in the list. ${err.message}`);
    }
  }

  function onMenu(key, chat) {
    if (isPending) return;
    if (key === "copy-id") {
      navigator.clipboard.writeText(chat.id).then(
        () => message.success("Conversation ID copied."),
        () => message.error("Couldn't copy. Open Request details to select the ID."),
      );
    } else if (key === "delete") {
      modal.confirm({
        title: `Delete "${chat.title}"?`,
        content: chat.saved
          ? "This deletes the conversation and all of its messages from MongoDB. It can't be undone, and the chat won't come back after a refresh."
          : "This chat hasn't been saved yet, so it is only removed from this tab.",
        okText: "Delete chat",
        okButtonProps: { danger: true, "data-testid": "confirm-delete" },
        cancelText: "Cancel",
        onOk: () => deleteChat(chat),
      });
    }
  }

  const sidebar = (
    <ChatSidebar
      chats={ordered}
      list={list}
      onRetryList={loadList}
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
            {health?.db === "down" ? (
              <Alert
                type="warning"
                banner
                showIcon
                icon={<WarningIcon size={16} weight="bold" aria-hidden />}
                title="The database is unreachable. Saved chats can't load and new replies can't be saved until it's back."
                className="notice-banner"
                data-testid="db-down-banner"
              />
            ) : (
              bannerOpen && (
                <Alert
                  type="info"
                  banner
                  showIcon
                  icon={<DatabaseIcon size={16} weight="bold" aria-hidden />}
                  title="Chats are saved. Refresh or restart the server and reopen any chat from the list."
                  closable={{ onClose: () => setBannerOpen(false), "aria-label": "Dismiss notice" }}
                  className="notice-banner"
                  data-testid="saved-banner"
                />
              )
            )}
            <Transcript
              chat={active}
              pending={pending?.chatId === active.id}
              onReloadHistory={() => loadHistory(active.id)}
              onRemoveMissing={() => {
                forget(active.id);
                message.success("Removed from the list.");
              }}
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
              unavailable={composerLock(active)}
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

      <RequestDetailsDrawer
        open={detailsOpen && Boolean(active)}
        onClose={() => setDetailsOpen(false)}
        chat={active}
        health={health}
      />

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
