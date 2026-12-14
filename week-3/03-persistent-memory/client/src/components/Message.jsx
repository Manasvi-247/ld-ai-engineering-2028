import { Button } from "antd";
import { ArrowClockwiseIcon, GraduationCapIcon, UserIcon, WarningCircleIcon } from "@phosphor-icons/react";
import Markdown from "./Markdown.jsx";
import { colors, tags } from "../theme.js";

export const FAILED_HEADLINE = "The tutor couldn't reply. Nothing was saved.";
// A 500 is a database problem, not the tutor's: the server's own message says whether the
// chat couldn't be read (nothing sent) or the reply couldn't be stored (reply withheld).
const DB_FAILED_HEADLINE = "No reply shown. The chat database had a problem.";

export function failedHeadline(error) {
  return error?.status === 500 ? DB_FAILED_HEADLINE : FAILED_HEADLINE;
}

function Avatar({ who }) {
  const style =
    who === "user"
      ? { background: colors.userBg, color: colors.userText }
      : { background: tags.tutor.bg, color: tags.tutor.text };
  return (
    <span className="avatar" style={style} aria-hidden>
      {who === "user" ? <UserIcon size={16} /> : <GraduationCapIcon size={16} />}
    </span>
  );
}

// Shown under a user message whose request failed. Only the latest one offers Retry; an older
// failed message stays visible but is not in the tutor's memory.
function FailedNotice({ error, canRetry, onRetry, disabled }) {
  const headline = failedHeadline(error);
  const detail = error?.message && error.message !== headline ? error.message : null;
  return (
    <div
      className="failed"
      style={{ background: colors.errorBg, borderColor: colors.errorBorder, color: colors.error }}
      data-testid="failed-notice"
    >
      <WarningCircleIcon size={18} weight="bold" aria-hidden className="failed-icon" />
      <div className="failed-text">
        <strong>{headline}</strong>
        <div>
          {detail ? `${detail} ` : ""}
          {error?.status ? <span className="mono-inline">HTTP {error.status}</span> : null}
        </div>
        <div>
          {canRetry
            ? "Your message is still here; try again in a moment."
            : "This message is not part of the tutor's memory."}
        </div>
      </div>
      {canRetry && (
        <Button size="small" icon={<ArrowClockwiseIcon size={14} aria-hidden />} onClick={onRetry} disabled={disabled}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function UserMessage({ message, canRetry, onRetry, retryDisabled }) {
  return (
    <div className="msg user" data-role="user">
      <Avatar who="user" />
      <div className="msg-body">
        <div className="who">You</div>
        <div className="bubble" style={{ background: colors.userBg, color: colors.userText }}>
          <p className="plain">{message.text}</p>
        </div>
        {message.status === "failed" && (
          <FailedNotice error={message.error} canRetry={canRetry} onRetry={onRetry} disabled={retryDisabled} />
        )}
      </div>
    </div>
  );
}

export function TutorMessage({ message }) {
  return (
    <div className="msg tutor" data-role="tutor">
      <Avatar who="tutor" />
      <div className="msg-body">
        <div className="who">Tutor</div>
        <div className="bubble" style={{ background: colors.tutorBg, borderColor: colors.tutorBorder }}>
          <Markdown text={message.text} />
        </div>
      </div>
    </div>
  );
}

export function ThinkingMessage() {
  return (
    <div className="msg tutor" data-testid="thinking">
      <Avatar who="tutor" />
      <div className="msg-body">
        <div className="who">Tutor</div>
        <div className="bubble" style={{ background: colors.tutorBg, borderColor: colors.tutorBorder }}>
          <span className="thinking" style={{ color: colors.muted }}>
            <span className="dots" aria-hidden>
              <i style={{ background: colors.accent }} />
              <i style={{ background: colors.accent }} />
              <i style={{ background: colors.accent }} />
            </span>
            Thinking… replies go to this chat
          </span>
        </div>
      </div>
    </div>
  );
}
