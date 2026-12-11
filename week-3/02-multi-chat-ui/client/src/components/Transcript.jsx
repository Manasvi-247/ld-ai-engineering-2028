import { useEffect, useLayoutEffect, useRef } from "react";
import { NewChatHint } from "./EmptyStates.jsx";
import { ThinkingMessage, TutorMessage, UserMessage } from "./Message.jsx";

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The visible transcript of the active chat. Scrolls to the newest message; jumps instantly
// when you switch chats and glides when a new message arrives.
export default function Transcript({ chat, pending, onRetry, onPick }) {
  const scroller = useRef(null);
  const lastChat = useRef(chat.id);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const switched = lastChat.current !== chat.id;
    lastChat.current = chat.id;
    el.scrollTo({ top: el.scrollHeight, behavior: switched || prefersReducedMotion() ? "auto" : "smooth" });
  }, [chat.id, chat.messages.length, pending]);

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
  const empty = chat.messages.length === 0 && !pending;

  return (
    <section className="transcript" ref={scroller} aria-label={`Messages in ${chat.title}`} data-testid="transcript">
      <div className="transcript-inner">
        {empty ? (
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
