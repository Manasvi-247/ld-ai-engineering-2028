import { useCallback, useEffect, useState } from "react";
import { App, Button, Card, Flex, Form, Input, Select, Skeleton, Typography } from "antd";
import { ArrowClockwiseIcon, FloppyDiskIcon, ListChecksIcon } from "@phosphor-icons/react";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StepBar from "../components/StepBar.jsx";
import { api } from "../services/api.js";
import { fonts } from "../theme.js";
import { plural } from "../utils/format.js";

const LIMITS = { projectName: [2, 120], studentLabel: [0, 40], summary: [20, 2000], codeExcerpt: [0, 6000] };

// Same rule as the server: trimmed length within bounds, blank counts as empty.
function lengthRule(field, label, required) {
  const [min, max] = LIMITS[field];
  return {
    validator: (_, value = "") => {
      const length = value.trim().length;
      if (!length && !required) return Promise.resolve();
      if (!length) return Promise.reject(new Error(`${label} is required.`));
      if (length < min) return Promise.reject(new Error(`${label} needs at least ${min} characters.`));
      if (length > max) return Promise.reject(new Error(`${label} can be at most ${max} characters.`));
      return Promise.resolve();
    },
  };
}

export default function SubmissionNew({ navigate, params }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [rubrics, setRubrics] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const loadRubrics = useCallback(async () => {
    try {
      const list = await api.listRubrics();
      setRubrics(list);
      setLoadError("");
      const preset = list.find((item) => item._id === params.rubric) ?? (list.length === 1 ? list[0] : null);
      if (preset && !form.getFieldValue("rubricId")) form.setFieldValue("rubricId", preset._id);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [form, params.rubric]);

  useEffect(() => {
    loadRubrics();
  }, [loadRubrics]);

  const onFinish = async (values) => {
    setSaving(true);
    setSaveError("");
    try {
      const saved = await api.createSubmission({
        rubricId: values.rubricId,
        projectName: values.projectName.trim(),
        studentLabel: (values.studentLabel ?? "").trim(),
        summary: values.summary.trim(),
        codeExcerpt: (values.codeExcerpt ?? "").trim(),
      });
      message.success(`Submission saved: ${saved.projectName}. Next, generate the AI draft.`);
      navigate(`#/submissions/${saved._id}`);
    } catch (err) {
      setSaveError(err.message);
      setSaving(false);
    }
  };

  if (rubrics && rubrics.length === 0) {
    return (
      <Flex vertical gap={20}>
        <PageHeader title="New submission" subtitle="Every submission belongs to an assignment, and is reviewed against its rubric." />
        <Card>
          <EmptyState
            icon={ListChecksIcon}
            title="Create a rubric first"
            description="The rubric holds the assignment instructions and criteria the model judges against."
            action={
              <Button type="primary" onClick={() => navigate("#/rubrics/new")}>
                Create a rubric
              </Button>
            }
          />
        </Card>
      </Flex>
    );
  }

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="New submission"
        subtitle="Pick the assignment, then enter what the student handed in. The model only sees what you put here."
      />
      <StepBar current={2} />

      {loadError && (
        <Notice
          type="error"
          title="Rubrics couldn't be loaded"
          description={loadError}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={loadRubrics}>
              Retry
            </Button>
          }
        />
      )}

      <Card>
        {!rubrics && !loadError ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : (
          <Form
            form={form}
            layout="vertical"
            requiredMark="optional"
            onFinish={onFinish}
            disabled={saving}
            data-testid="submission-form"
            className="form-narrow"
          >
            <Form.Item
              name="rubricId"
              label="Assignment (rubric)"
              extra={
                params.rubric
                  ? "Pre-selected from the assignment you came from. Its rubric is what the AI judges against."
                  : "Each assignment has one rubric: its instructions and criteria are what the AI judges against."
              }
              rules={[{ required: true, message: "Choose the assignment this project was built for." }]}
            >
              <Select
                data-testid="rubric-select"
                placeholder="Choose the assignment"
                options={(rubrics ?? []).map((item) => ({
                  value: item._id,
                  label: `${item.title} · ${plural(item.criteria?.length ?? 0, "criterion", "criteria")}`,
                }))}
              />
            </Form.Item>

            <div className="form-row">
              <Form.Item
                name="projectName"
                label="Student's project name"
                required
                extra="What the student called their app, e.g. Task Tracker API."
                rules={[lengthRule("projectName", "Student's project name", true)]}
              >
                <Input placeholder="Task Tracker API" maxLength={LIMITS.projectName[1]} data-testid="project-name" />
              </Form.Item>
              <Form.Item
                name="studentLabel"
                label="Student label"
                tooltip="Synthetic labels only. Never enter a real name."
                rules={[lengthRule("studentLabel", "Student label", false)]}
              >
                <Input placeholder="Student 014 (synthetic)" maxLength={LIMITS.studentLabel[1]} data-testid="student-label" />
              </Form.Item>
            </div>

            <Form.Item
              name="summary"
              label="Submission summary"
              required
              extra="What the student says they built. Quotes in the AI draft must come from here or the code excerpt."
              rules={[lengthRule("summary", "Summary", true)]}
            >
              <Input.TextArea
                autoSize={{ minRows: 4, maxRows: 12 }}
                showCount
                maxLength={LIMITS.summary[1]}
                placeholder="Built a REST API for tasks with create, list, update and delete routes…"
                data-testid="summary"
              />
            </Form.Item>

            <Form.Item
              name="codeExcerpt"
              label="Code excerpt"
              extra="Optional. Paste only the relevant files. Leave empty for a summary-only review."
              rules={[lengthRule("codeExcerpt", "Code excerpt", false)]}
            >
              <Input.TextArea
                autoSize={{ minRows: 8, maxRows: 24 }}
                showCount
                maxLength={LIMITS.codeExcerpt[1]}
                placeholder={"// routes/tasks.js\nrouter.post(\"/tasks\", createTask);"}
                style={{ fontFamily: fonts.mono, fontSize: 13 }}
                spellCheck={false}
                data-testid="code-excerpt-input"
              />
            </Form.Item>

            {saveError && (
              <div style={{ marginBottom: 16 }}>
                <Notice type="error" title="The submission wasn't saved" description={saveError} testId="save-error" />
              </div>
            )}

            <Flex gap={10} align="center" wrap>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                icon={<FloppyDiskIcon size={16} weight="bold" />}
                data-testid="save-submission"
              >
                Save submission
              </Button>
              <Button onClick={() => navigate("#/submissions")} disabled={saving}>
                Cancel
              </Button>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                Next: generate the AI draft on the submission page.
              </Typography.Text>
            </Flex>
          </Form>
        )}
      </Card>
    </Flex>
  );
}
