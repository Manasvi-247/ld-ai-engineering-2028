import { fonts } from "../theme.js";
import { useColors } from "../themeMode.jsx";

// Raw model output, exactly as saved, in the monospace face.
export default function RawText({ children, label = "Raw model output" }) {
  const colors = useColors();
  return (
    <pre
      className="raw-text"
      aria-label={label}
      tabIndex={0}
      style={{ background: colors.rawBg, color: colors.rawText, borderColor: colors.border, fontFamily: fonts.mono }}
    >
      {children}
    </pre>
  );
}
