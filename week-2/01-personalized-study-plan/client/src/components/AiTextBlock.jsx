import { colors, fonts } from "../theme.js";

// Every piece of model-written text is shown in this lavender, monospaced block.
export default function AiTextBlock({ text, dimmed = false, maxHeight = 320, label = "AI-generated text" }) {
  return (
    <pre
      aria-label={label}
      tabIndex={0}
      style={{
        fontFamily: fonts.mono,
        fontSize: 13,
        lineHeight: 1.65,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        background: colors.aiFill,
        border: `1px solid ${colors.aiBorder}`,
        color: colors.text,
        borderRadius: 6,
        padding: "14px 16px",
        margin: 0,
        maxHeight,
        overflow: "auto",
        opacity: dimmed ? 0.45 : 1,
      }}
    >
      {text}
    </pre>
  );
}
