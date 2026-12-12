import { Typography } from "antd";
import { colors, fonts } from "../theme.js";
import { EvidencePill } from "./Pill.jsx";
import SectionLabel from "./SectionLabel.jsx";

export function Quote({ children }) {
  return (
    <code className="quote" style={{ background: colors.codeBg, color: colors.codeInk, fontFamily: fonts.mono }}>
      {children}
    </code>
  );
}

function Bullets({ items }) {
  return (
    <ul className="crit-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

// One rubric criterion from the structured draft: level, quoted evidence, gaps, suggestions.
export default function CriterionRow({ item, forced = false }) {
  const evidence = item.evidenceSeen ?? [];
  const missing = item.missingEvidence ?? [];
  const suggestions = item.suggestions ?? [];
  return (
    <section className="crit" data-testid="criterion-row" style={{ borderColor: colors.line }}>
      <div className="crit-head">
        <Typography.Text strong className="crit-name">
          {item.criterion}
        </Typography.Text>
        <EvidencePill level={item.evidenceLevel} />
      </div>
      {forced && (
        <Typography.Text type="secondary" className="crit-note">
          Set to insufficient by the app: no quote for this criterion matched the submission.
        </Typography.Text>
      )}

      <div className="crit-block">
        <SectionLabel>Evidence seen</SectionLabel>
        {evidence.length === 0 ? (
          <Typography.Text type="secondary">No quotable evidence in the submission.</Typography.Text>
        ) : (
          <ul className="crit-list evidence-list">
            {evidence.map((entry, index) => (
              <li key={index}>
                <Quote>{entry.quote}</Quote>
                {entry.observation && <span className="evidence-obs"> {entry.observation}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {missing.length > 0 && (
        <div className="crit-block">
          <SectionLabel>Missing evidence</SectionLabel>
          <Bullets items={missing} />
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="crit-block">
          <SectionLabel>Suggestions</SectionLabel>
          <Bullets items={suggestions} />
        </div>
      )}
    </section>
  );
}
