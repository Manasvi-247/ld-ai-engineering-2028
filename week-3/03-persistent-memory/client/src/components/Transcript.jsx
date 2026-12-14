import { useEffect, useLayoutEffect, useRef } from "react";
import { Alert, Button, Skeleton } from "antd";
import { ArrowClockwiseIcon, TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { NewChatHint } from "./EmptyStates.jsx";
import { ThinkingMessage, TutorMessage, UserMessage } from "./Message.jsx";
import { colors } from "../theme.js";

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const SKELETON_ROWS = [
  { role: "user", width: "min(320px, 60%)", height: 44 },
  { role: "tutor", width: "min(560px, 80%)", height: 112 },
  { role: "user", width: "min(240px, 50%)", height: 44 },
  { role: "tutor", width: "min(480px, 75%)", height: 76 },
];

// Placeholder bubbles in the shape of a conversation while a saved chat's messages load.
function HistoryLoading() {
  return (
    <div className="history-loading" data-testid="chat-loading" aria-busy="true" aria-label="Loading messages">
      {SKELETON_ROWS.map(({ role, width, height }, index) => (
        <div key={index} className={`skeleton-row ${role}`}>
          <Skeleton.Avatar size={30} />
          <span className="skeleton-bubble" style={{ width, height, background: colors.skeleton }} />
        </div>
      ))}
    </div>
  );
}

// A 404 means the chat was deleted elsewhere (another tab, or the database was reseeded), so
// retrying can't help; offer to drop it from the list instead.
function HistoryError({ error, onReload, onRemove }) {
  const missing = error?.status === 404;
  return (
    <Alert
      type="error"
      showIcon
      icon={<WarningCircleIcon size={18} weight="bold" aria-hidden />}
      title={missing ? "This chat no longer exists on the server." : "This chat's messages couldn't load."}
      description={
        <>
          {missing ? "It may have been deleted in another tab. " : `${error?.message ?? ""} `}
          {error?.status ? <span className="mono-inline">HTTP {error.status}</span> : null}
        </>
      }
      action={
        missing ? (
          <Button size="small" icon={<TrashIcon size={14} aria-hidden />} onClick={onRemove}>
            Remove from list
          </Button>
        ) : (
          <Button size="small" icon={<ArrowClockwiseIcon size={14} aria-hidden />} onClick={onReload}>
            Retry
          </Button>
        )
      }
      data-testid="history-error"
    />
  );
}

// The visible transcript of the active chat. Scrolls to the newest message; jumps instantly
// when you switch chats and glides when a new message arrives.
export default function Transcript({ chat, pending, onRetry, onPick, onReloadHistory, onRemoveMissing }) {
  const scroller = useRef(null);
  const lastChat = useRef(chat.id);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const switched = lastChat.current !== chat.id;
    lastChat.current = chat.id;
    el.scrollTo({ top: el.scrollHeight, behavior: switched || prefersReducedMotion() ? "auto" : "smooth" });
  }, [chat.id, chat.messages.length, chat.history.status, pending]);

  // Late layout (fonts, code blocks) can grow the last message after the first scroll.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const inner = el.firstElementChild;
    const observer = new ResizeObserver(() => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
    });
    if (inner) observer.observe(inner);
    return () => observer.disconnect();
  }, [chat.id]);

  const lastIndex = chat.messages.length - 1;
  const { status, error } = chat.history;
  const empty = status === "loaded" && chat.messages.length === 0 && !pending;

  return (
    <section className="transcript" ref={scroller} aria-label={`Messages in ${chat.title}`} data-testid="transcript">
      <div className="transcript-inner">
        {status === "loading" || status === "idle" ? (
          <HistoryLoading />
        ) : status === "error" ? (
          <HistoryError error={error} onReload={onReloadHistory} onRemove={onRemoveMissing} />
        ) : empty ? (
          <NewChatHint onPick={onPick} />
        ) : (
          chat.messages.map((message, index) =>
            message.role === "user" ? (
              <UserMessage
                key={message.id}
                message={message}
                canRetry={index === lastIndex}
                retryDisabled={pending}
                onRetry={() => onRetry(message.id)}
              />
            ) : (
              <TutorMessage key={message.id} message={message} />
            ),
          )
        )}
        {pending && <ThinkingMessage />}
      </div>
    </section>
  );
}
