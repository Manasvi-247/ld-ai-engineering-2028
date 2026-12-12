import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Flex, Skeleton, Tooltip, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  ListChecksIcon,
  PencilSimpleLineIcon,
  PlusIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import ClickableRow from "../components/ClickableRow.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { ReviewStatusPill } from "../components/Pill.jsx";
import SectionLabel from "../components/SectionLabel.jsx";
import { api } from "../services/api.js";
import { colors } from "../theme.js";
import { QUEUES, describeSubmission, formatDateTime, fromNow, plural } from "../utils/format.js";

const QUEUE_ICONS = { needsDraft: CircleDashedIcon, draftReady: PencilSimpleLineIcon, approved: CheckCircleIcon };

function RubricListItem({ rubric, active, onOpen, onAdd }) {
  const criteria = rubric.criteria ?? [];
  return (
    <ClickableRow
      testId="rubric-row"
      label={`Open rubric ${rubric.title}`}
      onActivate={onOpen}
      className={`rubric-item ${active ? "is-active" : ""}`}
    >
      <div
        className="rubric-item-inner"
        aria-current={active ? "true" : undefined}
        style={active ? { background: colors.tint, borderColor: colors.infoBorder } : { borderColor: colors.line }}
      >
        <span className="rubric-item-icon" style={{ background: active ? colors.surface : colors.subtle, color: colors.link }}>
          <ListChecksIcon size={18} weight="bold" aria-hidden />
        </span>
        <div style={{ minWidth: 0 }}>
          <span className="row-title rubric-item-title" style={{ color: active ? colors.tintText : colors.ink }}>
            {rubric.title}
          </span>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {plural(criteria.length, "criterion", "criteria")} · {plural(rubric.submissionCount ?? 0, "submission")}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
            Saved {fromNow(rubric.createdAt)}
          </Typography.Text>
        </div>
        <Tooltip title={`Add a submission for ${rubric.title}`}>
          <Button
            size="small"
            icon={<PlusIcon size={14} weight="bold" />}
            className="rubric-item-add"
            aria-label={`Add a submission for ${rubric.title}`}
            data-testid="add-submission"
            onClick={(event) => {
              // The card itself opens the rubric; this button goes straight to a new submission.
              event.stopPropagation();
              onAdd();
            }}
            onKeyDown={(event) => event.stopPropagation()}
          >
            Add submission
          </Button>
        </Tooltip>
      </div>
    </ClickableRow>
  );
}

function UsageStats({ submissions }) {
  const counts = { needsDraft: 0, draftReady: 0, approved: 0 };
  for (const item of submissions) counts[item.queue] += 1;
  return (
    <div className="rubric-stats">
      {Object.entries(QUEUES).map(([key, { label }]) => {
        const Icon = QUEUE_ICONS[key];
        return (
          <div key={key} className="rubric-stat" style={{ borderColor: colors.line, background: colors.page }}>
            <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
              <Icon size={14} weight="bold" aria-hidden style={{ verticalAlign: "-2px", marginRight: 5 }} />
              {label}
            </Typography.Text>
            <span className="rubric-stat-value" style={{ color: colors.ink }}>
              {counts[key]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CriteriaTable({ criteria }) {
  return (
    <div className="criteria-table" role="table" aria-label="Rubric criteria" style={{ borderColor: colors.line }}>
      <div className="criteria-head" role="row" style={{ background: colors.subtle, color: colors.muted }}>
        <span role="columnheader">#</span>
        <span role="columnheader">Criterion</span>
        <span role="columnheader">What the model looks for</span>
      </div>
      {criteria.map((item, index) => (
        <div key={item.name} className="criteria-row" role="row" style={{ borderColor: colors.line }}>
          <span role="cell" className="criteria-num" style={{ color: colors.muted }}>
            {index + 1}
          </span>
          <span role="cell" className="criteria-name" style={{ color: colors.ink }}>
            {item.name}
          </span>
          <span role="cell" style={{ color: colors.ink2 }}>
            {item.description}
          </span>
        </div>
      ))}
    </div>
  );
}

function RubricSheet({ rubric, submissions, submissionsError, navigate }) {
  const criteria = rubric.criteria ?? [];
  return (
    <Card data-testid="rubric-drawer" styles={{ body: { padding: 24 } }}>
      <Flex vertical gap={22}>
        <Flex justify="space-between" align="flex-start" gap={16} wrap>
          <div style={{ minWidth: 0 }}>
            <Typography.Title level={3} style={{ margin: 0 }}>
              {rubric.title}
            </Typography.Title>
            <Typography.Text type="secondary">
              Saved {formatDateTime(rubric.createdAt)} · {plural(criteria.length, "criterion", "criteria")} ·{" "}
              {plural(rubric.submissionCount ?? 0, "submission")}
            </Typography.Text>
          </div>
          <Button
            icon={<ArrowRightIcon size={16} weight="bold" />}
            iconPlacement="end"
            onClick={() => navigate(`#/submissions/new?rubric=${rubric._id}`)}
            data-testid="use-rubric"
          >
            Add submission to this assignment
          </Button>
        </Flex>

        <UsageStats submissions={submissions} />

        <div>
          <SectionLabel>Assignment instructions</SectionLabel>
          <p className="rubric-instructions" style={{ color: colors.ink2, background: colors.page, borderColor: colors.line }}>
            {rubric.assignmentInstructions}
          </p>
        </div>

        <div>
          <SectionLabel>Criteria · the model writes one entry for each, in this order</SectionLabel>
          <CriteriaTable criteria={criteria} />
        </div>

        <div className="rubric-note" style={{ background: colors.infoBg, borderColor: colors.infoBorder, color: colors.info }}>
          <ShieldCheckIcon size={18} weight="bold" aria-hidden style={{ flex: "none", marginTop: 1 }} />
          <span>
            This rubric is sent word for word before every submission it reviews, and it outranks anything written in
            the submission. The draft must use these exact criterion names; the app rejects a draft that skips,
            repeats or renames one.
          </span>
        </div>

        <div>
          <SectionLabel>Submissions using this rubric</SectionLabel>
          {submissionsError ? (
            <Typography.Text type="danger">{submissionsError}</Typography.Text>
          ) : submissions.length === 0 ? (
            <Typography.Text type="secondary">No submissions yet. Add one to start a review.</Typography.Text>
          ) : (
            <div className="row-list" data-testid="rubric-submissions">
              {submissions.map((item) => (
                <ClickableRow
                  key={item.id}
                  label={`Open submission ${item.projectName}`}
                  onActivate={() => navigate(`#/submissions/${item.id}`)}
                >
                  <div className="rubric-sub-row">
                    <div style={{ minWidth: 0 }}>
                      <span className="ellipsis row-title">{item.projectName}</span>
                      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                        {[item.studentLabel, item.summaryOnly ? "summary only" : null].filter(Boolean).join(" · ")}
                      </Typography.Text>
                    </div>
                    <ReviewStatusPill status={item.latest} />
                    <span className="row-action" style={{ color: colors.link }}>
                      {QUEUES[item.queue].action}
                      <ArrowRightIcon size={14} weight="bold" aria-hidden />
                    </span>
                  </div>
                </ClickableRow>
              ))}
            </div>
          )}
        </div>
      </Flex>
    </Card>
  );
}

export default function Rubrics({ navigate, params }) {
  const [rubrics, setRubrics] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [submissionsError, setSubmissionsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRubrics(await api.listRubrics());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
    // The usage panel is secondary: if it fails, the rubric itself still shows.
    try {
      setSubmissions((await api.listSubmissions()).map(describeSubmission));
      setSubmissionsError("");
    } catch (err) {
      setSubmissionsError(`Submissions couldn't be loaded. ${err.message}`);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The URL keeps the open rubric (#/rubrics?rubric=<id>); without one, the newest is shown.
  const open = useMemo(
    () => rubrics?.find((item) => item._id === params.rubric) ?? rubrics?.[0],
    [rubrics, params.rubric],
  );
  const openSubmissions = useMemo(
    () => (open ? submissions.filter((item) => item.rubricId === open._id) : []),
    [submissions, open],
  );

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="Rubrics"
        subtitle="Each rubric is one assignment: its instructions and the criteria the model must cover one by one. Add student submissions from here."
        extra={
          <Button
            type="primary"
            icon={<PlusIcon size={16} weight="bold" />}
            onClick={() => navigate("#/rubrics/new")}
            data-testid="new-rubric"
          >
            New rubric
          </Button>
        }
      />

      {error && (
        <Notice
          type="error"
          title="Rubrics couldn't be loaded"
          description={error}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={load} disabled={loading}>
              Retry
            </Button>
          }
        />
      )}

      {loading && !rubrics ? (
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      ) : !rubrics?.length ? (
        !error && (
          <Card>
            <EmptyState
              icon={ListChecksIcon}
              title="No rubrics yet"
              description="Start with a rubric: the assignment instructions plus up to eight criteria such as functionality, validation and error handling."
              action={
                <Button icon={<PlusIcon size={16} weight="bold" />} onClick={() => navigate("#/rubrics/new")}>
                  Create a rubric
                </Button>
              }
            />
          </Card>
        )
      ) : (
        <div className="rubrics-layout">
          <nav aria-label="Rubrics" className="rubrics-nav" data-testid="rubric-list">
            <Flex justify="space-between" align="center" style={{ paddingInline: 2 }}>
              <SectionLabel>{plural(rubrics.length, "rubric")}</SectionLabel>
            </Flex>
            {rubrics.map((rubric) => (
              <RubricListItem
                key={rubric._id}
                rubric={rubric}
                active={rubric._id === open?._id}
                onOpen={() => navigate(`#/rubrics?rubric=${rubric._id}`)}
                onAdd={() => navigate(`#/submissions/new?rubric=${rubric._id}`)}
              />
            ))}
            <Typography.Text type="secondary" style={{ fontSize: 12, paddingInline: 4 }}>
              Saved rubrics can't be edited, so every review stays tied to the exact criteria it was judged on.
            </Typography.Text>
          </nav>
          {open && (
            <RubricSheet rubric={open} submissions={openSubmissions} submissionsError={submissionsError} navigate={navigate} />
          )}
        </div>
      )}
    </Flex>
  );
}
