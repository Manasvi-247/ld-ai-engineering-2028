import { colors, fonts } from "../theme.js";

// Text exactly as saved (model draft or submitted code), in the monospace face.
export default function RawText({ children, label, testId, maxHeight }) {
  return (
    <pre
      className="raw-text"
      aria-label={label}
      tabIndex={0}
      data-testid={testId}
      style={{
        background: colors.codeBg,
        color: colors.codeInk,
        borderColor: colors.line,
        fontFamily: fonts.mono,
        maxHeight,
      }}
    >
      {children}
    </pre>
  );
}
