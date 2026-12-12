import { CheckCircleIcon, CircleDashedIcon, HourglassIcon, PencilSimpleLineIcon, WarningCircleIcon, XCircleIcon } from "@phosphor-icons/react";
import { tags } from "../theme.js";

// Solid, high-contrast pill. Every colour pair comes from theme.js and is contrast-checked.
export default function Pill({ kind, icon: Icon, children, title, testId }) {
  const { bg, text, border } = tags[kind] ?? tags.none;
  return (
    <span
      className="pill"
      title={title}
      data-testid={testId}
      style={{ background: bg, color: text, borderColor: border ?? bg }}
    >
      {Icon && <Icon size={13} weight="bold" aria-hidden />}
      {children}
    </span>
  );
}

const SUBMISSION_STATUS = {
  pending: { kind: "pending", label: "Pending review", Icon: HourglassIcon },
  reviewed: { kind: "approved", label: "Reviewed", Icon: CheckCircleIcon },
};

export function SubmissionStatusPill({ status }) {
  const { kind, label, Icon } = SUBMISSION_STATUS[status] ?? SUBMISSION_STATUS.pending;
  return (
    <Pill kind={kind} icon={Icon} testId="submission-status">
      {label}
    </Pill>
  );
}

const REVIEW_STATUS = {
  none: { kind: "none", label: "No draft", Icon: CircleDashedIcon },
  draft: { kind: "draft", label: "Draft", Icon: PencilSimpleLineIcon },
  approved: { kind: "approved", label: "Approved", Icon: CheckCircleIcon },
};

export function ReviewStatusPill({ status, children }) {
  const { kind, label, Icon } = REVIEW_STATUS[status] ?? REVIEW_STATUS.none;
  return (
    <Pill kind={kind} icon={Icon}>
      {children ?? label}
    </Pill>
  );
}

const EVIDENCE = {
  sufficient: { label: "Evidence found", Icon: CheckCircleIcon },
  partial: { label: "Partial evidence", Icon: WarningCircleIcon },
  insufficient: { label: "Insufficient evidence", Icon: XCircleIcon },
};

export function EvidencePill({ level, short = false }) {
  const { label, Icon } = EVIDENCE[level] ?? { label: level || "Unknown", Icon: CircleDashedIcon };
  return (
    <Pill kind={EVIDENCE[level] ? level : "none"} icon={Icon} testId="evidence-level">
      {short ? label.split(" ")[0] : label}
    </Pill>
  );
}
