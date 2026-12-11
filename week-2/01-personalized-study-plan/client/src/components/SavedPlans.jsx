import { useEffect, useState } from "react";
import { Button, Card, Checkbox, Empty, Flex, Popconfirm, Progress, Table, Typography } from "antd";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { colors } from "../theme.js";
import { formatDay, planProgress, plural } from "../utils/format.js";
import PlannerSheet from "./PlannerSheet.jsx";
import StatusTag from "./StatusTag.jsx";

function PlanDetail({ plan, busy, pendingDays, onToggleTask, onToggleDay }) {
  return (
    <Flex vertical gap={12} style={{ padding: "4px 0" }}>
      {plan.source === "ai" ? (
        <>
          <Flex gap={8} align="center" wrap>
            <StatusTag kind="saved">Saved</StatusTag>
            <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
              Student-approved draft of a model-written plan. Edit it like any other plan.
            </Typography.Text>
          </Flex>
          <PlannerSheet
            schedule={plan.schedule}
            text={plan.generatedPlan}
            mode="saved"
            pendingDays={pendingDays}
            onToggleDay={(day, completed) => onToggleDay(plan, day, completed)}
          />
        </>
      ) : plan.generatedPlan ? (
        <Typography.Paragraph style={{ whiteSpace: "pre-wrap", margin: 0 }}>{plan.generatedPlan}</Typography.Paragraph>
      ) : (
        <Typography.Text type="secondary">No notes.</Typography.Text>
      )}
      {plan.tasks.length > 0 && (
        <Flex vertical gap={6}>
          <Typography.Text strong>Tasks</Typography.Text>
          {plan.tasks.map((task) => (
            <Checkbox
              key={task._id}
              checked={task.completed}
              disabled={busy}
              onChange={() => onToggleTask(plan, task)}
            >
              {task.title}
            </Checkbox>
          ))}
        </Flex>
      )}
    </Flex>
  );
}

export default function SavedPlans({
  plans,
  loading,
  busyId,
  highlight,
  pendingDays,
  onEdit,
  onDelete,
  onToggleTask,
  onToggleDay,
}) {
  const [expanded, setExpanded] = useState([]);
  const highlightId = highlight?.id;

  // "View plan" (generator or dashboard) opens the row and scrolls to it, every time it is asked.
  useEffect(() => {
    if (!highlightId) return;
    setExpanded((keys) => (keys.includes(highlightId) ? keys : [...keys, highlightId]));
    const timer = setTimeout(() => {
      document.querySelector(`[data-row-key="${highlightId}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
    return () => clearTimeout(timer);
  }, [highlight]);

  const columns = [
    {
      title: "Source",
      dataIndex: "source",
      width: 92,
      render: (source) => <StatusTag kind={source === "ai" ? "ai" : "manual"}>{source === "ai" ? "AI" : "Manual"}</StatusTag>,
    },
    {
      title: "Plan",
      dataIndex: "title",
      render: (title, plan) => (
        <Flex vertical style={{ minWidth: 0 }}>
          <Typography.Text strong>{title}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {plan.goalId?.subject ?? "Goal removed"} · saved {formatDay(plan.createdAt, "D MMM YYYY")}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: "Progress",
      key: "progress",
      width: 170,
      responsive: ["sm"],
      render: (_, plan) => {
        const { total, done, percent, unit } = planProgress(plan);
        if (!total) return <Typography.Text type="secondary">No tasks yet</Typography.Text>;
        return (
          <Flex vertical gap={0}>
            <Progress percent={percent} size="small" showInfo={false} />
            <Typography.Text type="secondary" style={{ fontSize: 12.5, fontVariantNumeric: "tabular-nums" }}>
              {done} / {plural(total, unit)} done
            </Typography.Text>
          </Flex>
        );
      },
    },
    {
      title: <span className="visually-hidden">Actions</span>,
      key: "actions",
      width: 96,
      align: "right",
      render: (_, plan) => (
        <Flex gap={2} justify="flex-end">
          <Button
            type="text"
            size="small"
            icon={<PencilSimpleIcon size={16} />}
            aria-label={`Edit ${plan.title}`}
            disabled={busyId === plan._id}
            onClick={() => onEdit(plan)}
          />
          <Popconfirm
            title="Delete this plan?"
            description="This cannot be undone."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(plan)}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<TrashIcon size={16} />}
              aria-label={`Delete ${plan.title}`}
              loading={busyId === plan._id}
            />
          </Popconfirm>
        </Flex>
      ),
    },
  ];

  return (
    <Card title="Saved plans" size="small" styles={{ body: { padding: 0 } }}>
      <Table
        rowKey="_id"
        columns={columns}
        dataSource={plans}
        loading={loading}
        pagination={false}
        size="middle"
        onRow={(plan) => ({ style: plan._id === highlightId ? { background: colors.highlight } : undefined })}
        expandable={{
          expandedRowKeys: expanded,
          onExpand: (open, plan) =>
            setExpanded((keys) => (open ? [...keys, plan._id] : keys.filter((key) => key !== plan._id))),
          expandedRowRender: (plan) => (
            <PlanDetail
              plan={plan}
              busy={busyId === plan._id}
              pendingDays={pendingDays.get(plan._id)}
              onToggleTask={onToggleTask}
              onToggleDay={onToggleDay}
            />
          ),
        }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="No saved plans yet. Preview an AI plan above, or add a manual plan."
            />
          ),
        }}
      />
    </Card>
  );
}
