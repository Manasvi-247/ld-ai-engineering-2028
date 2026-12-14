import { forwardRef, useState } from "react";
import { Button, Input, Tooltip } from "antd";
import { PaperPlaneTiltIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";

export const PROMPT_LIMIT = 4000;
const COUNT_FROM = 3600;

// Message box. Enter sends, Shift+Enter adds a line. A blank message is blocked here with a
// hint, before any request is made. `unavailable` (a reason) locks it while a saved chat's
// messages are still loading, so nothing is sent from a half-shown conversation.
const Composer = forwardRef(function Composer({ value, onChange, onSend, pending, unavailable }, ref) {
  const [hint, setHint] = useState("");
  const blank = value.trim() === "";

  const locked = pending || Boolean(unavailable);

  function submit() {
    if (locked) return;
    if (blank) {
      setHint("Type a question before sending.");
      return;
    }
    setHint("");
    onSend(value.trim());
  }

  function onKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const status = pending
    ? "Waiting for the reply. Switching chats is paused until it arrives."
    : unavailable || "Enter to send · Shift + Enter for a new line";

  return (
    <div className="composer" style={{ borderColor: colors.line, background: colors.surface }}>
      <form
        className="composer-row"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Input.TextArea
          ref={ref}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            if (hint) setHint("");
          }}
          onKeyDown={onKeyDown}
          autoSize={{ minRows: 1, maxRows: 6 }}
          maxLength={PROMPT_LIMIT}
          placeholder="Ask the tutor…"
          aria-label="Message the tutor"
          disabled={Boolean(unavailable)}
          aria-describedby="composer-status"
          aria-invalid={hint ? true : undefined}
          status={hint ? "error" : undefined}
          className="composer-input"
          data-testid="composer"
        />
        <Tooltip title={pending ? "Wait for the reply to finish" : unavailable || null}>
          <Button
            type="primary"
            shape="circle"
            size="large"
            htmlType="submit"
            icon={<PaperPlaneTiltIcon size={18} weight="fill" aria-hidden />}
            disabled={locked}
            aria-label="Send message"
            data-testid="send"
          />
        </Tooltip>
      </form>
      <div className="composer-foot">
        <span
          id="composer-status"
          className="hint"
          role={hint ? "alert" : undefined}
          style={{ color: hint ? colors.error : colors.muted }}
        >
          {hint || status}
        </span>
        {value.length >= COUNT_FROM && (
          <span className="hint" style={{ color: colors.muted }}>
            {value.length} / {PROMPT_LIMIT}
          </span>
        )}
      </div>
    </div>
  );
});

export default Composer;
