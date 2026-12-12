import { Card, Collapse, Flex, Typography } from "antd";
import { colors } from "../theme.js";
import { formatDateTime, plural } from "../utils/format.js";
import AiLabel from "./AiLabel.jsx";
import CriterionRow from "./CriterionRow.jsx";
import Notice from "./Notice.jsx";
import Pill from "./Pill.jsx";
import RawText from "./RawText.jsx";

function flagMessages(flags = {}) {
  const lines = [];
  if (flags.droppedQuotes > 0) {
    const was = flags.droppedQuotes === 1 ? "was" : "were";
    lines.push(`${plural(flags.droppedQuotes, "quote")} didn't match the submission and ${was} removed.`);
  }
  const forced = flags.forcedInsufficient ?? [];
  if (forced.length > 0) {
    lines.push(`Marked insufficient because no supporting quote was left: ${forced.join(", ")}.`);
  }
  return lines;
}

function UsageLine({ review }) {
  const usage = review.usage;
  const parts = [];
  if (review.model) parts.push(`Model ${review.model}`);
  if (usage) {
    parts.push(`in ${usage.inputTokens ?? "?"} · out ${usage.outputTokens ?? "?"} · cached ${usage.cachedTokens ?? 0} tokens`);
  }
  parts.push(`generated ${formatDateTime(review.createdAt)}`);
  return (
    <Typography.Text type="secondary" className="usage-line" data-testid="usage-line">
      {parts.join(" · ")}
    </Typography.Text>
  );
}

// Left column: the structured draft exactly as the server validated it. Never editable.
export default function DraftPanel({ review }) {
  const structured = review.structured ?? {};
  const criteria = structured.criteria ?? [];
  const forced = new Set(review.flags?.forcedInsufficient ?? []);
  const flags = flagMessages(review.flags);
  const approved = review.status === "approved";

  return (
    <Card
      className="draft-panel"
      data-testid="draft-panel"
      style={{ borderLeft: `3px solid ${colors.aiMark}` }}
      title={
        <Flex align="center" justify="space-between" gap={8} wrap>
          <AiLabel>AI draft · not visible to the student</AiLabel>
          <Pill kind={approved ? "approved" : "draft"} testId="draft-attempt">
            Draft {review.attempt}
            {approved ? " · approved" : ""}
          </Pill>
        </Flex>
      }
    >
      <Flex vertical gap={14}>
        {structured.summary && (
          <p className="draft-summary" style={{ color: colors.ink2 }}>
            {structured.summary}
          </p>
        )}

        {flags.length > 0 && (
          <Notice
            type="warning"
            testId="draft-flags"
            title="The app corrected this draft"
            description={
              <ul className="flag-list">
                {flags.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            }
          />
        )}

        <div className="crit-stack">
          {criteria.map((item) => (
            <CriterionRow key={item.criterion} item={item} forced={forced.has(item.criterion)} />
          ))}
        </div>

        <Collapse
          size="small"
          items={[
            {
              key: "raw",
              label: "Raw draft text",
              children: (
                <RawText label="Raw draft text" testId="raw-draft">
                  {review.draftFeedback}
                </RawText>
              ),
            },
          ]}
        />

        <UsageLine review={review} />
      </Flex>
    </Card>
  );
}
