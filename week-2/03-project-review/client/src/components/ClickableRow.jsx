// A whole row that behaves like a link: pointer, hover tint, focus ring, Enter / Space.
export default function ClickableRow({ onActivate, label, className = "", testId, children }) {
  return (
    <div
      role="link"
      tabIndex={0}
      aria-label={label}
      data-testid={testId}
      className={`clickable-row ${className}`}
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
