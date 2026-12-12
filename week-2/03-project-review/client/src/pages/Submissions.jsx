import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Flex, Segmented, Table, Typography } from "antd";
import { ArrowClockwiseIcon, ClipboardTextIcon, PlusIcon } from "@phosphor-icons/react";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { ReviewStatusPill, SubmissionStatusPill } from "../components/Pill.jsx";
import { api } from "../services/api.js";
import { QUEUES, describeSubmission, formatDateTime, fromNow, plural } from "../utils/format.js";

const FILTERS = ["all", "needsDraft", "draftReady", "approved"];

export default function Submissions({ navigate, params }) {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const filter = FILTERS.includes(params.filter) ? params.filter : "all";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listSubmissions();
      setItems(list.map(describeSubmission));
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

  const counts = useMemo(() => {
    const result = { all: items?.length ?? 0, needsDraft: 0, draftReady: 0, approved: 0 };
    (items ?? []).forEach((item) => {
      result[item.queue] += 1;
    });
    return result;
  }, [items]);

  const rows = (items ?? []).filter((item) => filter === "all" || item.queue === filter);

  const columns = [
    {
      title: "Student's project",
      key: "project",
      render: (_, item) => (
        <div style={{ minWidth: 0 }}>
          <Typography.Text strong style={{ display: "block" }}>
            {item.projectName}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {item.studentLabel || "No student label"}
            {item.summaryOnly ? " · summary only" : ""}
          </Typography.Text>
        </div>
      ),
    },
    { title: "Assignment (rubric)", dataIndex: "rubricTitle", key: "rubric", ellipsis: true },
    {
      title: "Status",
      key: "status",
      width: 160,
      render: (_, item) => <SubmissionStatusPill status={item.status} />,
    },
    {
      title: "Latest review",
      key: "latest",
      width: 190,
      render: (_, item) => (
        <Flex align="center" gap={6} wrap>
          <ReviewStatusPill status={item.latest} />
          {item.reviewCount > 0 && (
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {plural(item.reviewCount, "draft")}
            </Typography.Text>
          )}
        </Flex>
      ),
    },
    {
      title: "Updated",
      key: "updated",
      width: 140,
      render: (_, item) => (
        <Typography.Text type="secondary" title={formatDateTime(item.updatedAt)}>
          {fromNow(item.updatedAt)}
        </Typography.Text>
      ),
    },
  ];

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="Submissions"
        subtitle="Every project entered for review. Open one to draft, edit and release its feedback."
        extra={
          <Button
            type="primary"
            icon={<PlusIcon size={16} weight="bold" />}
            onClick={() => navigate("#/submissions/new")}
            data-testid="new-submission"
          >
            New submission
          </Button>
        }
      />

      {error && (
        <Notice
          type="error"
          title="Submissions couldn't be loaded"
          description={error}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={load} disabled={loading}>
              Retry
            </Button>
          }
        />
      )}

      <Card
        title={
          <Segmented
            data-testid="status-filter"
            value={filter}
            onChange={(value) => navigate(value === "all" ? "#/submissions" : `#/submissions?filter=${value}`)}
            options={FILTERS.map((key) => ({
              value: key,
              label: `${key === "all" ? "All" : QUEUES[key].label} (${counts[key]})`,
            }))}
          />
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table
          data-testid="submissions-table"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={loading && !items}
          pagination={rows.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
          scroll={{ x: 760 }}
          onRow={(item) => ({
            onClick: () => navigate(`#/submissions/${item.id}`),
            onKeyDown: (event) => {
              if (event.key === "Enter") navigate(`#/submissions/${item.id}`);
            },
            tabIndex: 0,
            role: "link",
            "aria-label": `Open ${item.projectName}`,
            className: "table-row-link",
            "data-testid": "submission-row",
          })}
          locale={{
            emptyText: (
              <EmptyState
                icon={ClipboardTextIcon}
                title={filter === "all" ? "No submissions yet" : `Nothing in “${QUEUES[filter].label}”`}
                description={
                  filter === "all"
                    ? "Enter a project summary and an optional code excerpt, then generate an AI draft for it."
                    : "Try another filter, or add a new submission."
                }
                action={
                  filter === "all" ? null : (
                    <Button onClick={() => navigate("#/submissions")}>Show all</Button>
                  )
                }
              />
            ),
          }}
        />
      </Card>
    </Flex>
  );
}
