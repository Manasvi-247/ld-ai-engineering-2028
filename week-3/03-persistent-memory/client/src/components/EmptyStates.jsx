import { Button } from "antd";
import { ChatsCircleIcon, LightbulbIcon, PlusIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";

const EXAMPLES = [
  "Explain JavaScript closures with a small example.",
  "When should I use useEffect in React?",
  "Ask me one interview question about SQL joins.",
];

const FIRST_QUESTIONS = [
  "I'm a beginner. Explain JavaScript promises step by step.",
  "What is the difference between props and state in React?",
  "Give me a short Python exercise on loops.",
  "Quiz me on Big-O notation, one question at a time.",
];

function PromptList({ prompts, onPick, label }) {
  return (
    <ul className="prompt-list" aria-label={label}>
      {prompts.map((prompt) => (
        <li key={prompt}>
          <button
            type="button"
            className="prompt-chip"
            style={{ borderColor: colors.line, background: colors.surface, color: colors.ink }}
            onClick={() => onPick(prompt)}
          >
            <LightbulbIcon size={16} aria-hidden style={{ color: colors.accent }} />
            <span>{prompt}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// No chats at all (every chat was deleted).
export function NoChats({ onStart }) {
  return (
    <div className="empty" data-testid="no-chats">
      <span className="empty-icon" style={{ background: colors.subtle, color: colors.muted }} aria-hidden>
        <ChatsCircleIcon size={28} />
      </span>
      <h2>Start a new chat</h2>
      <p style={{ color: colors.muted }}>
        Keep each topic in its own chat so the tutor never mixes them. Pick an example or start blank.
      </p>
      <PromptList prompts={EXAMPLES} onPick={(prompt) => onStart(prompt)} label="Example prompts" />
      <Button icon={<PlusIcon size={16} aria-hidden />} onClick={() => onStart("")}>
        Start a blank chat
      </Button>
    </div>
  );
}

// A chat with no messages yet.
export function NewChatHint({ onPick }) {
  return (
    <div className="empty" data-testid="new-chat-empty">
      <h2>What would you like to learn?</h2>
      <p style={{ color: colors.muted }}>
        This chat has its own conversation ID, so the tutor only remembers what you ask here. It is saved
        once the tutor replies.
      </p>
      <PromptList prompts={FIRST_QUESTIONS} onPick={onPick} label="Suggested first questions" />
    </div>
  );
}
