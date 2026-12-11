// A whole row that behaves like a button: pointer, hover tint, focus ring, Enter / Space.
export default function ClickableRow({ onActivate, label, selected = false, className = "", children }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected || undefined}
      className={`clickable-row ${selected ? "is-selected" : ""} ${className}`}
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onActivate();
        }
      }}
    >
      {children}
    </div>
  );
}
