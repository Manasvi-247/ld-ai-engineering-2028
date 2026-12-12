import { colors } from "../theme.js";

// Violet square + label: the one marker that means "the model wrote this".
export default function AiLabel({ children }) {
  return (
    <span className="ai-label" style={{ color: colors.aiMark }}>
      <span className="ai-square" style={{ background: colors.aiMark }} aria-hidden />
      {children}
    </span>
  );
}
