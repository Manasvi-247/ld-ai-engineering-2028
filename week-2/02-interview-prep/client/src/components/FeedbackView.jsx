import { Typography } from "antd";
import { ChatTextIcon, CheckCircleIcon, LightbulbIcon, MinusCircleIcon, SealCheckIcon } from "@phosphor-icons/react";
import { useColors } from "../themeMode.jsx";
import { VerdictPill } from "./Pill.jsx";
import RawText from "./RawText.jsx";

function isNone(items) {
  return !items?.length || (items.length === 1 && /^none\.?$/i.test(items[0].trim()));
}

function Bullets({ items, emptyText }) {
  if (isNone(items)) return <Typography.Text type="secondary">{emptyText}</Typography.Text>;
  return (
    <ul className="fb-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function Row({ icon: Icon, iconColor, label, marker, children }) {
  const colors = useColors();
  return (
    <div className="fb-row" style={{ borderColor: colors.border }}>
      <div className="fb-key">
        {marker && <span className="fb-marker" style={{ background: marker }} aria-hidden />}
        <Icon size={18} weight="fill" color={iconColor} aria-hidden />
        <span>{label}</span>
      </div>
      <div className="fb-value">{children}</div>
    </div>
  );
}

// Structured feedback parsed by the server, shown as labelled rows; raw text on request.
export default function FeedbackView({ review, plain = false }) {
  const colors = useColors();
  if (plain) return <RawText label="Raw feedback">{review.feedback}</RawText>;
  const s = review.sections ?? {};
  return (
    <div className="fb" aria-label="Structured feedback">
      <Row icon={SealCheckIcon} iconColor={colors.muted} label="Verdict">
        <VerdictPill verdict={s.verdict} />
      </Row>
      <Row icon={CheckCircleIcon} iconColor={colors.success} label="Correct points">
        <Bullets items={s.correctPoints} emptyText="No correct points identified." />
      </Row>
      <Row icon={MinusCircleIcon} iconColor={colors.error} marker={colors.coral} label="Missing concepts">
        <Bullets items={s.missingConcepts} emptyText="Nothing important missing." />
      </Row>
      <Row icon={ChatTextIcon} iconColor={colors.muted} label="Reasoning">
        <p className="fb-text">{s.reasoning || "—"}</p>
      </Row>
      <Row icon={LightbulbIcon} iconColor={colors.warning} label="One improvement">
        <p className="fb-text fb-strong">{s.improvement || "—"}</p>
      </Row>
    </div>
  );
}
