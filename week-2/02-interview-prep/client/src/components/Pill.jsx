import { BrainIcon, CheckCircleIcon, CodeIcon, WarningCircleIcon, XCircleIcon } from "@phosphor-icons/react";
import { useTags } from "../themeMode.jsx";
import { VERDICT_KIND, capitalise } from "../utils/format.js";

// Solid, high-contrast pill. Every colour pair comes from theme.js and is contrast-checked.
export default function Pill({ kind, icon: Icon, children, title }) {
  const tags = useTags();
  const { bg, text, border } = tags[kind] ?? tags.topic;
  return (
    <span
      className="pill"
      title={title}
      style={{ background: bg, color: text, borderColor: border ?? bg }}
    >
      {Icon && <Icon size={14} weight="bold" aria-hidden />}
      {children}
    </span>
  );
}

const VERDICT_ICON = { correct: CheckCircleIcon, partial: WarningCircleIcon, incorrect: XCircleIcon };

export function VerdictPill({ verdict }) {
  const kind = VERDICT_KIND[verdict];
  if (!kind) return <Pill kind="topic">{verdict || "No verdict"}</Pill>;
  return (
    <Pill kind={kind} icon={VERDICT_ICON[kind]}>
      {verdict}
    </Pill>
  );
}

export function RubricPill({ rubric }) {
  const kind = rubric === "coding" ? "coding" : "conceptual";
  return (
    <Pill kind={kind} icon={kind === "coding" ? CodeIcon : BrainIcon} title="Rubric">
      {capitalise(kind)}
    </Pill>
  );
}

export function LevelPill({ level }) {
  const kind = String(level || "").toLowerCase();
  return <Pill kind={kind}>{level}</Pill>;
}

export function SavedPill() {
  return (
    <Pill kind="saved" icon={CheckCircleIcon}>
      Saved
    </Pill>
  );
}

export function TopicChips({ topics = [] }) {
  return (
    <span className="chip-row">
      {topics.map((topic) => (
        <Pill key={topic} kind="topic">
          {topic}
        </Pill>
      ))}
    </span>
  );
}
