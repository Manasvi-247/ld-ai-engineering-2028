import { Button, Card, Empty, Flex, Skeleton, Typography } from "antd";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CalendarBlankIcon,
  CheckSquareIcon,
  ListChecksIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import ClickableRow from "../components/ClickableRow.jsx";
import FactTiles from "../components/FactTiles.jsx";
import LoadError from "../components/LoadError.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatusTag from "../components/StatusTag.jsx";
import { daysUntil, formatDay, planProgress, plural } from "../utils/format.js";

function dueLabel(days) {
  if (days < 0) return ["error", "Passed"];
  if (days === 0) return ["draft", "Due today"];
  return ["neutral", `In ${plural(days, "day")}`];
}

export default function Dashboard({ goals, plans, loading, loadError, reload, navigate, onOpenPlan, onOpenGoal }) {
  const active = goals.filter((goal) => goal.status === "active");
  const upcoming = active
    .filter((goal) => daysUntil(goal.deadline) >= 0)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
  const next = upcoming[0];
  const aiPlans = plans.filter((plan) => plan.source === "ai").length;
  const progress = plans.map(planProgress);
  const units = progress.reduce((sum, item) => sum + item.total, 0);
  const done = progress.reduce((sum, item) => sum + item.done, 0);

  const facts = [
    { key: "goals", icon: ListChecksIcon, label: "Active goals", value: active.length, sub: `${goals.length} in total` },
    {
      key: "plans",
      icon: BookOpenIcon,
      label: "Saved plans",
      value: plans.length,
      sub: `${aiPlans} AI · ${plans.length - aiPlans} manual`,
    },
    {
      key: "next",
      icon: CalendarBlankIcon,
      label: "Next deadline",
      value: next ? next.subject : "—",
      sub: next ? formatDay(next.deadline) : "no upcoming deadline",
    },
    {
      key: "tasks",
      icon: CheckSquareIcon,
      label: "Days and tasks done",
      value: units ? `${done} / ${units}` : "—",
      sub: units ? `${Math.round((done / units) * 100)}% complete` : "nothing to tick off yet",
    },
  ];

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Make every study hour count"
        subtitle="Your goals, the plans built from them, and what is due next."
        extra={
          <>
            <Button icon={<PlusIcon size={16} />} onClick={() => navigate("goals")}>
              Add a goal
            </Button>
            <Button type="primary" icon={<ArrowRightIcon size={16} />} iconPlacement="end" onClick={() => navigate("plans")}>
              Plan with AI
            </Button>
          </>
        }
      />
      {loadError && <LoadError message={loadError} onRetry={reload} />}
      {loading ? <Skeleton active paragraph={{ rows: 2 }} /> : <FactTiles items={facts} minWidth={180} />}

      <Card title="Upcoming deadlines" size="small" extra={<Typography.Text type="secondary">Open a goal to plan it</Typography.Text>}>
        {loading ? (
          <Skeleton active />
        ) : upcoming.length ? (
          <Flex vertical>
            {upcoming.slice(0, 5).map((goal, index) => {
              const [kind, text] = dueLabel(daysUntil(goal.deadline));
              return (
                <ClickableRow
                  key={goal._id}
                  divider={index > 0}
                  label={`Plan ${goal.subject}, due ${formatDay(goal.deadline)}`}
                  onActivate={() => onOpenGoal(goal._id)}
                >
                  <Flex justify="space-between" align="center" wrap gap={8}>
                    <Flex vertical style={{ minWidth: 0 }}>
                      <Typography.Text strong>{goal.subject}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
                        {goal.topics.join(", ")} · {goal.hoursPerDay} h/day · {goal.proficiency}
                      </Typography.Text>
                    </Flex>
                    <Flex gap={8} align="center">
                      <Typography.Text type="secondary" style={{ fontVariantNumeric: "tabular-nums" }}>
                        {formatDay(goal.deadline, "D MMM")}
                      </Typography.Text>
                      <StatusTag kind={kind}>{text}</StatusTag>
                    </Flex>
                  </Flex>
                </ClickableRow>
              );
            })}
          </Flex>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No upcoming deadlines. Add a goal to get started." />
        )}
      </Card>

      <Card title="Recent plans" size="small">
        {loading ? (
          <Skeleton active />
        ) : plans.length ? (
          <Flex vertical>
            {plans.slice(0, 5).map((plan, index) => {
              const { total, done, unit } = planProgress(plan);
              return (
                <ClickableRow
                  key={plan._id}
                  divider={index > 0}
                  label={`Open ${plan.title} in Plans`}
                  onActivate={() => onOpenPlan(plan._id)}
                >
                  <Flex justify="space-between" align="center" wrap gap={8}>
                    <Flex gap={10} align="center" style={{ minWidth: 0 }}>
                      <StatusTag kind={plan.source === "ai" ? "ai" : "manual"}>{plan.source === "ai" ? "AI" : "Manual"}</StatusTag>
                      <Flex vertical style={{ minWidth: 0 }}>
                        <Typography.Text strong>{plan.title}</Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
                          {plan.goalId?.subject ?? "Goal removed"} · saved {formatDay(plan.createdAt, "D MMM")}
                        </Typography.Text>
                      </Flex>
                    </Flex>
                    <Typography.Text type="secondary" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {total ? `${done} / ${plural(total, unit)} done` : "Nothing to tick off"}
                    </Typography.Text>
                  </Flex>
                </ClickableRow>
              );
            })}
          </Flex>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No saved plans yet." />
        )}
      </Card>
    </Flex>
  );
}
