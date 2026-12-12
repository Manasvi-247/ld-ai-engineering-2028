import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Flex, Skeleton, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ClipboardTextIcon,
  ClockCounterClockwiseIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import ClickableRow from "../components/ClickableRow.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Pill from "../components/Pill.jsx";
import StepBar from "../components/StepBar.jsx";
import { api } from "../services/api.js";
import { colors } from "../theme.js";
import { QUEUES, describeSubmission, fromNow, idOf, plural } from "../utils/format.js";

const QUEUE_KIND = { needsDraft: "pending", draftReady: "draft", approved: "approved" };
const COUNT_KEY = { needsDraft: "needsDraft", draftReady: "draftReady", approved: "approved" };

const QUEUE_EMPTY = {
  needsDraft: "Every submission has a draft. Add a new submission to start another review.",
  draftReady: "No drafts are waiting. Generate one from a submission in “Needs a draft”.",
  approved: "Nothing released yet. Approve a draft to release feedback to the student.",
};

function QueueColumn({ queue, items, count, loading, navigate }) {
  const { label, action } = QUEUES[queue];
  return (
    <Card
      className="queue-card"
      data-testid={`queue-${queue}`}
      title={
        <Flex align="center" justify="space-between" gap={8}>
          <span>{label}</span>
          <Pill kind={QUEUE_KIND[queue]} testId={`queue-count-${queue}`}>
            {count ?? items.length}
          </Pill>
        </Flex>
      }
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 3 }} />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          title="Nothing here"
          description={QUEUE_EMPTY[queue]}
          action={
            queue === "needsDraft" ? (
              <Button icon={<PlusIcon size={14} weight="bold" />} onClick={() => navigate("#/submissions/new")}>
                Add a submission
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="row-list">
          {items.map((item) => (
            <ClickableRow
              key={item.id}
              testId="queue-row"
              label={`${action}: ${item.projectName}`}
              onActivate={() => navigate(`#/submissions/${item.id}`)}
            >
              <div className="queue-row">
                <div style={{ minWidth: 0 }}>
                  <span className="ellipsis row-title" title={item.projectName}>
                    {item.projectName}
                  </span>
                  <Typography.Text type="secondary" className="ellipsis" style={{ fontSize: 13 }}>
                    {[item.studentLabel, item.rubricTitle].filter(Boolean).join(" · ")}
                  </Typography.Text>
                </div>
                <span className="row-action" style={{ color: colors.link }}>
                  {action}
                  <ArrowRightIcon size={14} weight="bold" aria-hidden />
                </span>
              </div>
            </ClickableRow>
          ))}
        </div>
      )}
    </Card>
  );
}

function activityLine(item) {
  if (item.type === "draft_generated") return `AI draft ${item.attempt} generated`;
  if (item.type === "review_approved") return `Draft ${item.attempt} approved and released`;
  return "Submission added";
}

export default function Overview({ navigate }) {
  const [overview, setOverview] = useState(null);
  const [submissions, setSubmissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [over, list] = await Promise.all([api.getOverview(), api.listSubmissions()]);
      setOverview(over);
      setSubmissions(list.map(describeSubmission));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const buckets = useMemo(() => {
    const result = { needsDraft: [], draftReady: [], approved: [] };
    (submissions ?? []).forEach((item) => result[item.queue].push(item));
    return result;
  }, [submissions]);

  const counts = overview ?? {};
  const recent = overview?.recent ?? [];
  const firstLoad = loading && !submissions;
  const noRubrics = !firstLoad && counts.rubrics === 0;

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="Review queue"
        subtitle={
          firstLoad
            ? "Loading your queue…"
            : `${plural(counts.submissions ?? submissions?.length ?? 0, "submission")} across ${plural(counts.rubrics ?? 0, "rubric")}. Work left to right: draft, review, release.`
        }
        extra={
          <Button
            type="primary"
            icon={<PlusIcon size={16} weight="bold" />}
            onClick={() => navigate(noRubrics ? "#/rubrics/new" : "#/submissions/new")}
            data-testid="new-submission"
          >
            {noRubrics ? "Create a rubric" : "New submission"}
          </Button>
        }
      />

      {error && (
        <Notice
          type="error"
          title="The overview couldn't be loaded"
          description={error}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={load} disabled={loading}>
              Retry
            </Button>
          }
        />
      )}

      <section aria-labelledby="how-title" className="guide">
        <Typography.Text id="how-title" strong className="guide-title">
          How a review works
        </Typography.Text>
        <StepBar guide />
      </section>

      <div className="queue-grid">
        {["needsDraft", "draftReady", "approved"].map((queue) => (
          <QueueColumn
            key={queue}
            queue={queue}
            items={buckets[queue]}
            count={submissions ? buckets[queue].length : counts[COUNT_KEY[queue]]}
            loading={firstLoad}
            navigate={navigate}
          />
        ))}
      </div>

      <Card
        title="Recent activity"
        extra={
          <Button type="link" onClick={() => navigate("#/submissions")} style={{ paddingInline: 0 }}>
            All submissions
          </Button>
        }
      >
        {firstLoad ? (
          <Skeleton active paragraph={{ rows: 3 }} />
        ) : recent.length === 0 ? (
          <EmptyState
            compact
            icon={ClipboardTextIcon}
            title="No activity yet"
            description="Added submissions, generated drafts and approvals will show up here."
          />
        ) : (
          <div className="row-list" data-testid="recent-activity">
            {recent.slice(0, 5).map((item, index) => {
              const submissionId = idOf(item.submissionId);
              return (
                <ClickableRow
                  key={`${submissionId}-${index}`}
                  label={`Open ${item.projectName ?? "submission"}`}
                  onActivate={() => navigate(`#/submissions/${submissionId}`)}
                >
                  <div className="activity-row">
                    <ClockCounterClockwiseIcon size={16} color={colors.muted} aria-hidden />
                    <span className="ellipsis">
                      <strong>{item.projectName ?? "Deleted submission"}</strong>
                      <Typography.Text type="secondary"> · {activityLine(item)}</Typography.Text>
                    </span>
                    <Typography.Text type="secondary" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                      {fromNow(item.at)}
                    </Typography.Text>
                  </div>
                </ClickableRow>
              );
            })}
          </div>
        )}
      </Card>
    </Flex>
  );
}
