import { Card, Flex, Typography } from "antd";
import { CodeIcon, TextAlignLeftIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";
import Notice from "./Notice.jsx";
import RawText from "./RawText.jsx";
import SectionLabel from "./SectionLabel.jsx";

// Exactly what the server sends to the model for this submission (it loads it from MongoDB,
// never from this page), so the instructor can check a quote against its source.
export default function EvidencePanel({ submission }) {
  const code = submission.codeExcerpt ?? "";
  return (
    <Card
      data-testid="evidence-panel"
      title="What the model will see"
      extra={
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          Untrusted student content
        </Typography.Text>
      }
    >
      <Flex vertical gap={14}>
        <div>
          <SectionLabel>
            <TextAlignLeftIcon size={13} weight="bold" aria-hidden /> Submission summary · {submission.summary?.length ?? 0} chars
          </SectionLabel>
          <p className="evidence-summary" style={{ color: colors.ink2 }}>
            {submission.summary}
          </p>
        </div>
        <div>
          <SectionLabel>
            <CodeIcon size={13} weight="bold" aria-hidden /> Code excerpt{code.trim() ? ` · ${code.length} chars` : ""}
          </SectionLabel>
          {code.trim() ? (
            <RawText label="Code excerpt" testId="code-excerpt" maxHeight={420}>
              {code}
            </RawText>
          ) : (
            <Notice
              type="info"
              testId="summary-only"
              title="Summary only — no code provided"
              description="The model is told no code was supplied, so it can only judge what the summary says."
            />
          )}
        </div>
      </Flex>
    </Card>
  );
}
