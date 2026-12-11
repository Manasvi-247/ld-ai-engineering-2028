import { useState } from "react";
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Row,
  Select,
  Table,
  Typography,
} from "antd";
import { CheckIcon, PencilSimpleIcon, PlusIcon, ArrowCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react";
import dayjs from "dayjs";
import { api } from "../services/api.js";
import LoadError from "../components/LoadError.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatusTag from "../components/StatusTag.jsx";
import { daysUntil, formatDay, hours, plural } from "../utils/format.js";

const PROFICIENCY = ["Beginner", "Intermediate", "Advanced"];
const EMPTY = { subject: "", topics: [], deadline: null, hoursPerDay: 1.5, proficiency: "Beginner" };

function toFormValues(goal) {
  return {
    subject: goal.subject,
    topics: goal.topics,
    deadline: dayjs(goal.deadline.slice(0, 10)),
    hoursPerDay: goal.hoursPerDay,
    proficiency: goal.proficiency,
  };
}

function DeadlineCell({ deadline }) {
  const days = daysUntil(deadline);
  const [kind, text] =
    days < 0 ? ["error", "Passed"] : days === 0 ? ["draft", "Due today"] : ["neutral", `In ${plural(days, "day")}`];
  return (
    <Flex vertical gap={2} align="flex-start">
      <span>{formatDay(deadline)}</span>
      <StatusTag kind={kind}>{text}</StatusTag>
    </Flex>
  );
}

export default function Goals({ goals, loading, loadError, reload }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  function startEdit(goal) {
    setEditing(goal);
    setError("");
    form.setFieldsValue(toFormValues(goal));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditing(null);
    setError("");
    form.resetFields();
  }

  async function submit(values) {
    setSaving(true);
    setError("");
    const body = {
      subject: values.subject.trim(),
      topics: values.topics.map((topic) => topic.trim()).filter(Boolean),
      deadline: values.deadline.format("YYYY-MM-DD"),
      hoursPerDay: values.hoursPerDay,
      proficiency: values.proficiency,
    };
    try {
      if (editing) {
        await api(`/goals/${editing._id}`, { method: "PATCH", body });
        message.success("Goal updated. Any open plan preview for it is now out of date.");
      } else {
        await api("/goals", { method: "POST", body });
        message.success("Goal added.");
      }
      await reload();
      cancelEdit();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function runOnGoal(goal, request, success) {
    setBusyId(goal._id);
    setError("");
    try {
      await request();
      await reload();
      message.success(success);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  const columns = [
    {
      title: "Goal",
      dataIndex: "subject",
      render: (subject, goal) => (
        <Flex vertical gap={4} style={{ minWidth: 0 }}>
          <Typography.Text strong>{subject}</Typography.Text>
          <Flex gap={4} wrap>
            {goal.topics.map((topic) => (
              <StatusTag key={topic} kind="neutral">
                {topic}
              </StatusTag>
            ))}
          </Flex>
        </Flex>
      ),
    },
    { title: "Deadline", dataIndex: "deadline", width: 170, render: (deadline) => <DeadlineCell deadline={deadline} /> },
    { title: "Per day", dataIndex: "hoursPerDay", width: 90, responsive: ["md"], render: hours },
    { title: "Level", dataIndex: "proficiency", width: 120, responsive: ["md"] },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      responsive: ["sm"],
      render: (status) => <StatusTag kind={status === "completed" ? "saved" : "info"}>{status === "completed" ? "Completed" : "Active"}</StatusTag>,
    },
    {
      title: <span className="visually-hidden">Actions</span>,
      key: "actions",
      width: 120,
      align: "right",
      render: (_, goal) => {
        const completed = goal.status === "completed";
        return (
          <Flex gap={2} justify="flex-end">
            <Button
              type="text"
              size="small"
              icon={<PencilSimpleIcon size={16} />}
              aria-label={`Edit ${goal.subject}`}
              disabled={busyId === goal._id}
              onClick={() => startEdit(goal)}
            />
            <Button
              type="text"
              size="small"
              icon={completed ? <ArrowCounterClockwiseIcon size={16} /> : <CheckIcon size={16} />}
              aria-label={completed ? `Reopen ${goal.subject}` : `Mark ${goal.subject} completed`}
              title={completed ? "Reopen" : "Mark completed"}
              disabled={busyId === goal._id}
              onClick={() =>
                runOnGoal(
                  goal,
                  () => api(`/goals/${goal._id}`, { method: "PATCH", body: { status: completed ? "active" : "completed" } }),
                  completed ? "Goal reopened." : "Goal marked completed.",
                )
              }
            />
            <Popconfirm
              title="Delete this goal?"
              description="Goals that still have plans cannot be deleted."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => runOnGoal(goal, () => api(`/goals/${goal._id}`, { method: "DELETE" }), "Goal deleted.")}
            >
              <Button
                type="text"
                size="small"
                danger
                icon={<TrashIcon size={16} />}
                aria-label={`Delete ${goal.subject}`}
                loading={busyId === goal._id}
              />
            </Popconfirm>
          </Flex>
        );
      },
    },
  ];

  return (
    <Flex vertical gap={16}>
      <PageHeader title="Study goals" subtitle="Plans are generated from these saved details, never from the browser's copy." />
      {loadError && <LoadError message={loadError} onRetry={reload} />}
      {error && <Notice type="error" title="That change was not saved" description={error} onClose={() => setError("")} />}

      <Card title={editing ? `Edit goal · ${editing.subject}` : "New goal"}>
        <Form form={form} layout="vertical" initialValues={EMPTY} onFinish={submit} disabled={saving} requiredMark="optional">
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="subject" label="Subject" rules={[{ required: true, whitespace: true, message: "Name the subject." }]}>
                <Input maxLength={120} placeholder="e.g. React" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="topics"
                label="Topics"
                rules={[{ required: true, type: "array", min: 1, message: "Add at least one topic." }]}
                extra="Type a topic and press Enter."
              >
                <Select mode="tags" tokenSeparators={[","]} placeholder="Hooks, Routing, Redux" open={false} suffix={null} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item name="deadline" label="Deadline" rules={[{ required: true, message: "Pick a deadline." }]}>
                <DatePicker format="ddd D MMM YYYY" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Form.Item name="hoursPerDay" label="Hours per day" rules={[{ required: true, message: "Set the daily hours." }]}>
                <InputNumber min={0.5} max={24} step={0.5} style={{ width: "100%" }} suffix="h" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="proficiency" label="Proficiency">
                <Select options={PROFICIENCY.map((level) => ({ value: level, label: level }))} />
              </Form.Item>
            </Col>
          </Row>
          {editing && (
            <Typography.Paragraph type="secondary" style={{ marginTop: -4 }}>
              Saving changes makes any open plan preview for this goal out of date; saving that preview will ask for a fresh one.
            </Typography.Paragraph>
          )}
          <Flex gap={8}>
            <Button type="primary" htmlType="submit" loading={saving} icon={editing ? <PencilSimpleIcon size={16} /> : <PlusIcon size={16} />}>
              {editing ? "Save changes" : "Add goal"}
            </Button>
            {editing && (
              <Button onClick={cancelEdit} disabled={saving}>
                Cancel
              </Button>
            )}
          </Flex>
        </Form>
      </Card>

      <Card title="Your goals" size="small" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="_id"
          columns={columns}
          dataSource={goals}
          loading={loading}
          pagination={false}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No goals yet. Add your first goal above." /> }}
        />
      </Card>
    </Flex>
  );
}
