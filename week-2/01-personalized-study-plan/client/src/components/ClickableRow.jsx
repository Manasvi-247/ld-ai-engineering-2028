import { colors } from "../theme.js";

// A whole row that behaves like a button: pointer, hover tint, focus ring, Enter / Space.
export default function ClickableRow({ onActivate, label, divider = false, children }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      className="clickable-row"
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onActivate();
        }
      }}
      style={{
        "--row-hover": colors.highlight,
        "--focus-ring": colors.focusRing,
        padding: "10px 8px",
        borderTop: divider ? `1px solid ${colors.border}` : "none",
      }}
    >
      {children}
    </div>
  );
}
