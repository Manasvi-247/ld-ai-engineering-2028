import { tagColors } from "../theme.js";

// Pill-shaped tag in the palette: Preview / AI (lavender), Saved (sage), Draft (butter)…
export default function StatusTag({ kind = "neutral", children }) {
  const [background, color] = tagColors[kind] ?? tagColors.neutral;
  return (
    <span
      style={{
        background,
        color,
        borderRadius: 999,
        padding: "2px 10px",
        fontSize: 12,
        fontWeight: 600,
        lineHeight: "20px",
        whiteSpace: "nowrap",
        display: "inline-block",
      }}
    >
      {children}
    </span>
  );
}
