import { useState } from "react";
import { App, Button, Card, Flex, Form, Input, Typography } from "antd";
import { FloppyDiskIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { api } from "../services/api.js";
import { colors } from "../theme.js";

const MAX_CRITERIA = 8;

// Same bounds as the server, checked on trimmed text so whitespace never counts.
function lengthRule(label, min, max) {
  return {
    validator: (_, value = "") => {
      const length = value.trim().length;
      if (!length) return Promise.reject(new Error(`${label} is required.`));
      if (length < min) return Promise.reject(new Error(`${label} needs at least ${min} characters.`));
      if (length > max) return Promise.reject(new Error(`${label} can be at most ${max} characters.`));
      return Promise.resolve();
    },
  };
}

// Criterion names must be unique within a rubric, ignoring case, because the model returns
// one entry per name and the server matches them by name.
const uniqueNameRule = ({ getFieldValue }) => ({
  validator: (field, value = "") => {
    const index = Number(field.field.split(".")[1]);
    const name = value.trim().toLowerCase();
    const clash = (getFieldValue("criteria") ?? []).some(
      (item, other) => other !== index && (item?.name ?? "").trim().toLowerCase() === name && name,
    );
    return clash ? Promise.reject(new Error("Criterion names must be unique.")) : Promise.resolve();
  },
});

const STARTER = [{ name: "", description: "" }];

export default function RubricNew({ navigate, refreshCounts }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const onFinish = async (values) => {
    setSaving(true);
    setSaveError("");
    try {
      const saved = await api.createRubric({
        title: values.title.trim(),
        assignmentInstructions: values.assignmentInstructions.trim(),
        criteria: values.criteria.map((item) => ({ name: item.name.trim(), description: item.description.trim() })),
      });
      message.success(`Rubric saved: ${saved.title}`);
      refreshCounts();
      navigate(`#/rubrics?rubric=${saved._id}`);
    } catch (err) {
      setSaveError(err.message);
      setSaving(false);
    }
  };

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="New rubric"
        subtitle="Step 1 of every review. Write criteria the model can judge from a summary and a code excerpt."
      />
      <Card>
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          disabled={saving}
          initialValues={{ criteria: STARTER }}
          className="form-narrow"
          data-testid="rubric-form"
        >
          <Form.Item name="title" label="Title" rules={[lengthRule("Title", 3, 120)]}>
            <Input placeholder="Express REST API — Week 4 project" maxLength={120} data-testid="rubric-title" />
          </Form.Item>
          <Form.Item
            name="assignmentInstructions"
            label="Assignment instructions"
            extra="Goes into the model's instructions, separate from the student's submission."
            rules={[lengthRule("Instructions text", 20, 4000)]}
          >
            <Input.TextArea autoSize={{ minRows: 4, maxRows: 12 }} showCount maxLength={4000} data-testid="rubric-instructions" />
          </Form.Item>

          <Form.List
            name="criteria"
            rules={[
              {
                validator: (_, list) =>
                  list?.length >= 1 && list.length <= MAX_CRITERIA
                    ? Promise.resolve()
                    : Promise.reject(new Error(`Add between 1 and ${MAX_CRITERIA} criteria.`)),
              },
            ]}
          >
            {(fields, { add, remove }, { errors }) => (
              <Flex vertical gap={12}>
                <Flex align="baseline" justify="space-between" gap={10}>
                  <Typography.Text strong>Criteria</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {fields.length} of {MAX_CRITERIA}
                  </Typography.Text>
                </Flex>
                {fields.map((field, index) => (
                  <div key={field.key} className="criterion-field" data-testid="criterion-field" style={{ borderColor: colors.line }}>
                    <span className="criterion-index" style={{ color: colors.muted }}>
                      {index + 1}
                    </span>
                    <div className="criterion-inputs">
                      <Form.Item
                        name={[field.name, "name"]}
                        label="Name"
                        dependencies={fields.map((other) => ["criteria", other.name, "name"])}
                        rules={[lengthRule("Name", 2, 60), uniqueNameRule]}
                      >
                        <Input placeholder="Validation" maxLength={60} />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, "description"]}
                        label="What good evidence looks like"
                        rules={[lengthRule("Description", 10, 600)]}
                      >
                        <Input.TextArea autoSize={{ minRows: 1, maxRows: 5 }} maxLength={600} placeholder="Rejects missing or malformed fields with a 400 and a clear message." />
                      </Form.Item>
                    </div>
                    <Button
                      type="text"
                      aria-label={`Remove criterion ${index + 1}`}
                      icon={<TrashIcon size={16} />}
                      onClick={() => remove(field.name)}
                      disabled={fields.length <= 1 || saving}
                    />
                  </div>
                ))}
                <Form.ErrorList errors={errors} />
                <div>
                  <Button
                    icon={<PlusIcon size={14} weight="bold" />}
                    onClick={() => add({ name: "", description: "" })}
                    disabled={fields.length >= MAX_CRITERIA || saving}
                    data-testid="add-criterion"
                  >
                    Add criterion
                  </Button>
                </div>
              </Flex>
            )}
          </Form.List>

          {saveError && (
            <div style={{ marginTop: 16 }}>
              <Notice type="error" title="The rubric wasn't saved" description={saveError} testId="save-error" />
            </div>
          )}

          <Flex gap={10} style={{ marginTop: 24 }}>
            <Button type="primary" htmlType="submit" loading={saving} icon={<FloppyDiskIcon size={16} weight="bold" />} data-testid="save-rubric">
              Save rubric
            </Button>
            <Button onClick={() => navigate("#/rubrics")} disabled={saving}>
              Cancel
            </Button>
          </Flex>
        </Form>
      </Card>
    </Flex>
  );
}
