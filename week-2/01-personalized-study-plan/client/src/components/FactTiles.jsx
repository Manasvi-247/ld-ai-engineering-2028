import { colors } from "../theme.js";

// Sage tiles for numbers the server worked out (days, hours, level, counts).
export default function FactTiles({ items, minWidth = 140 }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}px, 1fr))`,
        gap: 8,
      }}
    >
      {items.map(({ key, icon: Icon, label, value, sub }) => (
        <div
          key={key ?? label}
          style={{
            background: colors.factFill,
            border: `1px solid ${colors.factBorder}`,
            borderRadius: 6,
            padding: "10px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
          }}
        >
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: colors.muted,
            }}
          >
            {Icon && <Icon size={16} aria-hidden />}
            {label}
          </span>
          <span style={{ fontSize: 18, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: colors.text }}>
            {value}
          </span>
          {sub && <span style={{ fontSize: 12, color: colors.muted }}>{sub}</span>}
        </div>
      ))}
    </div>
  );
}
