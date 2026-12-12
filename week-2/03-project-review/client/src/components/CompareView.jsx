import { Card, Flex, Typography } from "antd";
import { colors } from "../theme.js";
import { plural } from "../utils/format.js";
import AiLabel from "./AiLabel.jsx";
import Pill, { EvidencePill } from "./Pill.jsx";
import { Quote } from "./CriterionRow.jsx";
import SectionLabel from "./SectionLabel.jsx";

function findCriterion(review, name) {
  return review.structured?.criteria?.find((item) => item.criterion === name);
}

function Cell({ item }) {
  if (!item) return <Typography.Text type="secondary">Not in this draft.</Typography.Text>;
  const evidence = item.evidenceSeen ?? [];
  return (
    <Flex vertical gap={8} align="flex-start">
      <EvidencePill level={item.evidenceLevel} />
      {evidence.length > 0 ? (
        <ul className="crit-list evidence-list">
          {evidence.map((entry, index) => (
            <li key={index}>
              <Quote>{entry.quote}</Quote>
            </li>
          ))}
        </ul>
      ) : (
        <Typography.Text type="secondary">No quotes.</Typography.Text>
      )}
      {(item.missingEvidence ?? []).length > 0 && (
        <div>
          <SectionLabel>Missing</SectionLabel>
          <ul className="crit-list">
            {item.missingEvidence.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <SectionLabel>Suggestions</SectionLabel>
        <ul className="crit-list">
          {(item.suggestions ?? []).map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      </div>
    </Flex>
  );
}

// Side-by-side drafts, one row per rubric criterion, so the instructor can see where the
// model's judgement moved between attempts before deciding which text to release.
export default function CompareView({ reviews, criteriaNames }) {
  const columns = `minmax(150px, 0.6fr) repeat(${reviews.length}, minmax(0, 1fr))`;
  return (
    <Card
      data-testid="compare-view"
      style={{ borderLeft: `3px solid ${colors.aiMark}` }}
      title={
        <Flex align="center" justify="space-between" gap={8} wrap>
          <AiLabel>Compare AI drafts · not visible to the student</AiLabel>
          <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>
            {plural(reviews.length, "draft")} · rows with different evidence levels are marked
          </Typography.Text>
        </Flex>
      }
    >
      <div className="compare-scroll">
        <div className="compare-grid" style={{ gridTemplateColumns: columns }}>
          <div className="compare-head" style={{ borderColor: colors.line, color: colors.muted }}>
            Criterion
          </div>
          {reviews.map((review) => (
            <div key={review._id} className="compare-head" style={{ borderColor: colors.line }}>
              <Pill kind={review.status === "approved" ? "approved" : "draft"}>
                Draft {review.attempt}
                {review.status === "approved" ? " · approved" : ""}
              </Pill>
            </div>
          ))}

          <div className="compare-cell compare-key" style={{ borderColor: colors.line }}>
            Summary
          </div>
          {reviews.map((review) => (
            <div key={review._id} className="compare-cell" style={{ borderColor: colors.line, color: colors.ink2 }}>
              {review.structured?.summary || "—"}
            </div>
          ))}

          {criteriaNames.map((name) => {
            const levels = new Set(reviews.map((review) => findCriterion(review, name)?.evidenceLevel));
            const differs = levels.size > 1;
            return (
              <div key={name} className="compare-row" data-testid="compare-row" style={{ display: "contents" }}>
                <div className="compare-cell compare-key" style={{ borderColor: colors.line }}>
                  <span>{name}</span>
                  {differs && (
                    <Pill kind="partial" testId="compare-differs">
                      Levels differ
                    </Pill>
                  )}
                </div>
                {reviews.map((review) => (
                  <div key={review._id} className="compare-cell" style={{ borderColor: colors.line }}>
                    <Cell item={findCriterion(review, name)} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
