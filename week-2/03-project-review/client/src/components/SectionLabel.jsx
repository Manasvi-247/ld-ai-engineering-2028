import { colors } from "../theme.js";

export default function SectionLabel({ children }) {
  return (
    <p className="section-label" style={{ color: colors.muted }}>
      {children}
    </p>
  );
}
