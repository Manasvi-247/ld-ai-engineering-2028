import { Button, Card, Flex, Input, Tooltip, Typography } from "antd";
import { ArrowCounterClockwiseIcon, LockSimpleIcon, SealCheckIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";
import { formatDateTime } from "../utils/format.js";
import Notice from "./Notice.jsx";
import Pill from "./Pill.jsx";

export const FINAL_MIN = 20;
export const FINAL_MAX = 6000;

function PanelTitle({ tag }) {
  return (
    <Flex align="center" justify="space-between" gap={8} wrap>
      <span>Final feedback · what the student will see</span>
      {tag}
    </Flex>
  );
}

function ReleasedText({ review }) {
  const edited = (review.finalFeedback ?? "").trim() !== (review.draftFeedback ?? "").trim();
  return (
    <Flex vertical gap={10}>
      <div className="final-text" data-testid="final-feedback-released" style={{ borderColor: colors.line, background: colors.page }}>
        {review.finalFeedback}
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        Approved {formatDateTime(review.approvedAt)} from Draft {review.attempt}.{" "}
        {edited ? "Edited by the instructor before release." : "Released unchanged from the AI draft."} The AI draft
        on the left is kept as it was.
      </Typography.Text>
    </Flex>
  );
}

// Right column. Three states: editable (draft, nothing approved yet), released (this review is
// the approved one) and locked (another review is already approved, so this draft is comparison only).
export default function FinalFeedbackPanel({ review, approvedReview, text, onTextChange, onReset, onApprove, approving, onOpenApproved }) {
  if (review.status === "approved") {
    return (
      <Card
        className="final-panel"
        data-testid="final-panel"
        title={
          <PanelTitle
            tag={
              <Pill kind="approved" icon={SealCheckIcon} testId="final-status">
                Approved · released
              </Pill>
            }
          />
        }
      >
        <ReleasedText review={review} />
      </Card>
    );
  }

  if (approvedReview) {
    return (
      <Card
        className="final-panel"
        data-testid="final-panel"
        title={
          <PanelTitle
            tag={
              <Pill kind="none" icon={LockSimpleIcon} testId="final-status">
                Comparison only
              </Pill>
            }
          />
        }
      >
        <Flex vertical gap={14}>
          <Notice
            type="info"
            testId="approved-locked"
            title="Approved review is locked"
            description={`An approved review is already released (Draft ${approvedReview.attempt}); this draft is for comparison only and can't be approved.`}
            action={
              <Button size="small" onClick={onOpenApproved}>
                Open approved
              </Button>
            }
          />
          <ReleasedText review={approvedReview} />
        </Flex>
      </Card>
    );
  }

  const trimmed = text.trim();
  const edited = trimmed !== (review.draftFeedback ?? "").trim();
  const tooShort = trimmed.length < FINAL_MIN;
  const tooLong = trimmed.length > FINAL_MAX;
  const blocked = tooShort || tooLong;

  return (
    <Card
      className="final-panel"
      data-testid="final-panel"
      title={
        <PanelTitle
          tag={
            <Pill kind="pending" testId="final-status">
              Not released
            </Pill>
          }
        />
      }
    >
      <Flex vertical gap={10}>
        <label htmlFor="final-feedback" className="visually-hidden">
          Final feedback for the student
        </label>
        {/* Capped so the panel (pinned while the draft scrolls) always keeps Approve on screen. */}
        <Input.TextArea
          id="final-feedback"
          data-testid="final-feedback"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          autoSize={{ minRows: 10, maxRows: 16 }}
          showCount={{ formatter: ({ count }) => `${count} / ${FINAL_MAX}` }}
          status={tooLong ? "error" : undefined}
          disabled={approving}
        />
        <Flex align="center" justify="space-between" gap={10} wrap style={{ marginTop: 16 }}>
          <Flex align="center" gap={8} wrap>
            {edited ? (
              <Pill kind="draft" testId="edited-indicator">
                Edited
              </Pill>
            ) : (
              <Pill kind="none" testId="edited-indicator">
                Same as AI draft
              </Pill>
            )}
            <Button
              size="small"
              type="text"
              icon={<ArrowCounterClockwiseIcon size={14} weight="bold" />}
              onClick={onReset}
              disabled={!edited || approving}
              data-testid="reset-to-draft"
            >
              Reset to draft
            </Button>
          </Flex>
          <Tooltip title={blocked ? `Final feedback must be ${FINAL_MIN}–${FINAL_MAX} characters.` : null}>
            <Button
              type="primary"
              icon={<SealCheckIcon size={16} weight="bold" />}
              onClick={onApprove}
              loading={approving}
              disabled={blocked}
              data-testid="approve"
            >
              Approve &amp; release
            </Button>
          </Tooltip>
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          {tooShort
            ? `Write at least ${FINAL_MIN} characters before approving.`
            : "Approving saves this text separately as the final feedback. The AI draft stays as it was."}
        </Typography.Text>
      </Flex>
    </Card>
  );
}
