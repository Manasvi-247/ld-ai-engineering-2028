import { useEffect, useMemo, useState } from "react";
import { App, Button, Flex } from "antd";
import { NotePencilIcon } from "@phosphor-icons/react";
import { api } from "../services/api.js";
import LoadError from "../components/LoadError.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PlanFormModal from "../components/PlanFormModal.jsx";
import PlanGenerator from "../components/PlanGenerator.jsx";
import SavedPlans from "../components/SavedPlans.jsx";

// Overlays not-yet-confirmed day ticks on the plans from the server.
function applyDayOverrides(plans, overrides) {
  return plans.map((plan) => {
    const changes = overrides[plan._id];
    if (!changes) return plan;
    return {
      ...plan,
      schedule: plan.schedule.map((day) => (day.day in changes ? { ...day, completed: changes[day.day] } : day)),
    };
  });
}

function withoutDay(map, planId, day) {
  const { [day]: _removed, ...rest } = map[planId] ?? {};
  const next = { ...map };
  if (Object.keys(rest).length) next[planId] = rest;
  else delete next[planId];
  return next;
}

export default function Plans({ goals, plans, loading, loadError, reload, focus }) {
  const { message } = App.useApp();
  const [modal, setModal] = useState({ open: false, plan: null });
  const [busyId, setBusyId] = useState(null);
  const [highlight, setHighlight] = useState(null);
  const [dayOverrides, setDayOverrides] = useState({});
  const [dayError, setDayError] = useState("");

  useEffect(() => {
    if (focus?.kind === "plan") setHighlight({ id: focus.id, at: focus.at });
  }, [focus]);

  const shownPlans = useMemo(() => applyDayOverrides(plans, dayOverrides), [plans, dayOverrides]);
  const pendingDays = useMemo(
    () => new Map(Object.entries(dayOverrides).map(([planId, days]) => [planId, new Set(Object.keys(days).map(Number))])),
    [dayOverrides],
  );

  function showPlan(id) {
    setHighlight({ id, at: Date.now() });
  }

  async function runOnPlan(plan, request, success) {
    setBusyId(plan._id);
    try {
      await request();
      await reload();
      if (success) message.success(success);
    } catch (error) {
      message.error(error.message);
    } finally {
      setBusyId(null);
    }
  }

  function deletePlan(plan) {
    return runOnPlan(plan, () => api(`/plans/${plan._id}`, { method: "DELETE" }), "Plan deleted.");
  }

  function toggleTask(plan, task) {
    const tasks = plan.tasks.map((item) => (item._id === task._id ? { ...item, completed: !item.completed } : item));
    return runOnPlan(plan, () => api(`/plans/${plan._id}`, { method: "PATCH", body: { tasks } }));
  }

  // Optimistic: the tick shows at once, is confirmed by a reload, and rolls back on failure.
  async function toggleDay(plan, day, completed) {
    setDayError("");
    setDayOverrides((current) => ({ ...current, [plan._id]: { ...current[plan._id], [day]: completed } }));
    try {
      await api(`/plans/${plan._id}/days/${day}`, { method: "PATCH", body: { completed } });
      await reload();
    } catch (error) {
      setDayError(`Day ${day} of “${plan.title}” was not updated. ${error.message}`);
    } finally {
      setDayOverrides((current) => withoutDay(current, plan._id, day));
    }
  }

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Study plans"
        subtitle="Preview an AI plan for a saved goal, then save it only if you are happy with it."
        extra={
          <Button icon={<NotePencilIcon size={16} />} onClick={() => setModal({ open: true, plan: null })} disabled={!goals.length}>
            New manual plan
          </Button>
        }
      />
      {loadError && <LoadError message={loadError} onRetry={reload} />}
      <PlanGenerator
        goals={goals}
        reload={reload}
        onShowPlan={showPlan}
        focusGoal={focus?.kind === "goal" ? focus : null}
      />
      {dayError && <Notice type="error" title="That change was not saved" description={dayError} onClose={() => setDayError("")} />}
      <SavedPlans
        plans={shownPlans}
        loading={loading}
        busyId={busyId}
        highlight={highlight}
        pendingDays={pendingDays}
        onEdit={(plan) => setModal({ open: true, plan })}
        onDelete={deletePlan}
        onToggleTask={toggleTask}
        onToggleDay={toggleDay}
      />
      <PlanFormModal
        open={modal.open}
        plan={modal.plan}
        goals={goals}
        onClose={() => setModal({ open: false, plan: null })}
        onSaved={reload}
      />
    </Flex>
  );
}
