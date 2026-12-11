import { useState } from "react";
import { App, Button, Card, Flex, Form, Input, Select, Skeleton, Table, Tooltip, Typography } from "antd";
import { ArrowClockwiseIcon, ArrowRightIcon, PlusIcon, UserCircleIcon, XIcon } from "@phosphor-icons/react";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { LevelPill, TopicChips } from "../components/Pill.jsx";
import { api } from "../services/api.js";
import { useTags } from "../themeMode.jsx";
import { formatDateTime, fromNow } from "../utils/format.js";

const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const INITIAL_VALUES = { experienceLevel: "Intermediate", topics: [] };
const TOPIC_SUGGESTIONS = ["JavaScript", "React", "Browser APIs", "Node.js", "SQL", "System design", "Data structures"];

// Mirrors the server's rule (case-insensitive de-duplication) so the user sees the final list.
function normaliseTopics(values = []) {
  const seen = new Set();
  return values
    .map((value) => String(value).trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function validateTopics(_, value = []) {
  if (value.length === 0) return Promise.reject(new Error("Add at least one topic."));
  if (value.length > 8) return Promise.reject(new Error("Use at most 8 topics."));
  const long = value.find((topic) => topic.length > 40);
  if (long) return Promise.reject(new Error(`"${long.slice(0, 20)}…" is longer than 40 characters.`));
  return Promise.resolve();
}

// Selected topics render as the same high-contrast chips used in the table.
function TopicTag({ label, closable, onClose }) {
  const { topic } = useTags();
  return (
    <span className="pill select-pill" style={{ background: topic.bg, color: topic.text, borderColor: topic.border }}>
      {label}
      {closable && (
        <button
          type="button"
          className="pill-remove"
          aria-label={`Remove ${label}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClose}
          style={{ color: topic.text }}
        >
          <XIcon size={11} weight="bold" aria-hidden />
        </button>
      )}
    </span>
  );
}

function CreateProfileCard({ onCreated }) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(values) {
    setSaving(true);
    setError("");
    try {
      const profile = await api.createProfile({
        role: values.role.trim(),
        experienceLevel: values.experienceLevel,
        topics: values.topics,
      });
      form.resetFields();
      message.success(`Profile saved: ${profile.role}`);
      onCreated(profile);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="New profile">
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={submit}
        initialValues={INITIAL_VALUES}
        disabled={saving}
      >
        <div className="profile-form-grid">
          <Form.Item
            name="role"
            label="Role"
            rules={[
              { required: true, whitespace: true, message: "Enter the role you are preparing for." },
              { min: 2, max: 80, message: "Role must be 2 to 80 characters." },
            ]}
          >
            <Input placeholder="e.g. Frontend Developer" maxLength={80} autoComplete="off" />
          </Form.Item>
          <Form.Item name="experienceLevel" label="Experience level" rules={[{ required: true }]}>
            <Select options={LEVELS.map((level) => ({ value: level, label: level }))} />
          </Form.Item>
          <Form.Item
            name="topics"
            label="Topics"
            extra="Type a topic and press Enter. Up to 8."
            normalize={normaliseTopics}
            rules={[{ validator: validateTopics }]}
          >
            <Select
              mode="tags"
              placeholder="e.g. JavaScript, React, Browser APIs"
              tokenSeparators={[","]}
              tagRender={(props) => <TopicTag {...props} />}
              options={TOPIC_SUGGESTIONS.map((topic) => ({ value: topic, label: topic }))}
              aria-label="Topics"
            />
          </Form.Item>
          <Form.Item label={<span aria-hidden>&nbsp;</span>} colon={false}>
            <Button type="primary" shape="round" htmlType="submit" loading={saving} icon={<PlusIcon size={16} weight="bold" />}>
              Save profile
            </Button>
          </Form.Item>
        </div>
        {error && <Notice type="error" title="The profile wasn't saved" description={error} />}
      </Form>
    </Card>
  );
}

export default function Profiles({ profiles, profilesLoading, profilesError, reloadProfiles, navigate }) {
  const columns = [
    {
      title: "Role",
      dataIndex: "role",
      width: 200,
      render: (role) => <Typography.Text strong>{role}</Typography.Text>,
    },
    { title: "Level", dataIndex: "experienceLevel", render: (level) => <LevelPill level={level} />, width: 130 },
    { title: "Topics", dataIndex: "topics", render: (topics) => <TopicChips topics={topics} /> },
    { title: "Sets", dataIndex: "setCount", align: "right", width: 64, render: (value) => value ?? 0 },
    { title: "Reviews", dataIndex: "reviewCount", align: "right", width: 84, render: (value) => value ?? 0 },
    {
      title: "Last activity",
      key: "lastActivity",
      width: 130,
      render: (_, profile) => {
        const at = profile.lastActivityAt ?? profile.updatedAt ?? profile.createdAt;
        return (
          <Tooltip title={formatDateTime(at)}>
            <Typography.Text type="secondary">{fromNow(at)}</Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: <span className="visually-hidden">Actions</span>,
      key: "action",
      width: 120,
      align: "right",
      render: (_, profile) => (
        <Button
          shape="round"
          size="small"
          icon={<ArrowRightIcon size={14} weight="bold" />}
          iconPlacement="end"
          aria-label={`Practise as ${profile.role}`}
          onClick={() => navigate("practice", { profile: profile._id })}
        >
          Practise
        </Button>
      ),
    },
  ];

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="Profiles"
        subtitle="Each profile is a role, level and topic list. Questions and grading are tailored to it."
      />
      <Flex vertical gap={18}>
        <CreateProfileCard onCreated={reloadProfiles} />
        <Card title="Saved profiles" styles={{ body: { padding: 0 } }}>
          {profilesError && (
            <div style={{ padding: 16 }}>
              <Notice
                type="error"
                title="Profiles couldn't be loaded"
                description={profilesError}
                action={
                  <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={reloadProfiles}>
                    Retry
                  </Button>
                }
              />
            </div>
          )}
          {profilesLoading ? (
            <div style={{ padding: 20 }}>
              <Skeleton active paragraph={{ rows: 5 }} />
            </div>
          ) : (
            <Table
              rowKey="_id"
              columns={columns}
              dataSource={profiles}
              pagination={profiles.length > 10 ? { pageSize: 10, hideOnSinglePage: true } : false}
              scroll={{ x: 760 }}
              locale={{
                emptyText: (
                  <EmptyState
                    icon={UserCircleIcon}
                    title="No profiles yet"
                    description="Use the form to save the role you are preparing for, then practise with it."
                  />
                ),
              }}
            />
          )}
        </Card>
      </Flex>
    </Flex>
  );
}
