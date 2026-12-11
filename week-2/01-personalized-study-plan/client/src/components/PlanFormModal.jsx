import { useEffect, useState } from "react";
import { Form, Input, Modal, Select } from "antd";
import { api } from "../services/api.js";
import { fonts } from "../theme.js";
import { goalLabel } from "../utils/format.js";
import Notice from "./Notice.jsx";

function toFormValues(plan) {
  if (!plan) return { goalId: undefined, title: "", generatedPlan: "", tasks: "" };
  return {
    goalId: plan.goalId?._id ?? plan.goalId,
    title: plan.title,
    generatedPlan: plan.generatedPlan,
    tasks: plan.tasks.map((task) => task.title).join("\n"),
  };
}

// Keeps completion state for tasks whose title did not change.
function toTasks(text, previous = []) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((title) => previous.find((task) => task.title === title) ?? { title });
}

// Creates manual plans and edits any saved plan, AI or manual. A fresh Form (and store)
// mounts each time the modal opens, so values never leak from the previous plan.
export default function PlanFormModal({ open, plan, goals, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const editing = Boolean(plan);
  const isAi = plan?.source === "ai";

  useEffect(() => {
    if (open) setError("");
  }, [open]);

  async function submit(values) {
    setSaving(true);
    setError("");
    const body = {
      title: values.title.trim(),
      generatedPlan: values.generatedPlan ?? "",
      tasks: toTasks(values.tasks ?? "", plan?.tasks),
    };
    try {
      if (editing) {
        await api(`/plans/${plan._id}`, { method: "PATCH", body });
      } else {
        await api("/plans", { method: "POST", body: { ...body, goalId: values.goalId } });
      }
      await onSaved();
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={editing ? `Edit ${isAi ? "AI" : "manual"} plan` : "New manual plan"}
      okText={editing ? "Save changes" : "Save plan"}
      okButtonProps={{ htmlType: "submit", form: "plan-form" }}
      onCancel={onClose}
      confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }}
      destroyOnHidden
      width={640}
    >
      <Form
        id="plan-form"
        key={plan?._id ?? "new"}
        initialValues={toFormValues(plan)}
        layout="vertical"
        onFinish={submit}
        requiredMark="optional"
        disabled={saving}
      >
        {error && (
          <div style={{ marginBottom: 16 }}>
            <Notice type="error" title="The plan was not saved" description={error} />
          </div>
        )}
        <Form.Item name="goalId" label="Study goal" rules={[{ required: true, message: "Choose a goal." }]}>
          <Select
            disabled={editing}
            placeholder="Choose a goal"
            options={goals.map((goal) => ({ value: goal._id, label: goalLabel(goal) }))}
          />
        </Form.Item>
        <Form.Item
          name="title"
          label="Plan title"
          rules={[{ required: true, whitespace: true, message: "Give the plan a title." }]}
        >
          <Input maxLength={120} />
        </Form.Item>
        <Form.Item name="generatedPlan" label={isAi ? "Plan text" : "Study notes"}>
          <Input.TextArea
            autoSize={{ minRows: 4, maxRows: 14 }}
            maxLength={50000}
            style={isAi ? { fontFamily: fonts.mono, fontSize: 13 } : undefined}
          />
        </Form.Item>
        <Form.Item name="tasks" label="Tasks" extra="One task per line. Ticked tasks keep their state if the title is unchanged.">
          <Input.TextArea autoSize={{ minRows: 3, maxRows: 10 }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
