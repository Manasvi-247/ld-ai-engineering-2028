import { useEffect, useRef, useState } from "react";
import { Button, Card, Flex, Input, Select, Spin, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  BookOpenIcon,
  CalendarBlankIcon,
  ClockIcon,
  FloppyDiskIcon,
  HourglassIcon,
  MagnifyingGlassIcon,
  TargetIcon,
  XIcon,
} from "@phosphor-icons/react";
import { api } from "../services/api.js";
import { colors } from "../theme.js";
import { formatDay, formatTime, goalLabel, hours, plural } from "../utils/format.js";
import FactTiles from "./FactTiles.jsx";
import PlannerSheet from "./PlannerSheet.jsx";
import Notice from "./Notice.jsx";
import StatusTag from "./StatusTag.jsx";

const GENERATION_FAILED = "The plan could not be generated. Nothing was saved.";

function defaultTitle(subject, days) {
  return `${subject} study plan (${plural(days, "day")})`.slice(0, 120);
}

function factItems(preview) {
  if (!preview) {
    return [
      { key: "days", icon: CalendarBlankIcon, label: "Days", value: "—", sub: "after preview" },
      { key: "per-day", icon: ClockIcon, label: "Per day", value: "—", sub: "from the saved goal" },
      { key: "total", icon: HourglassIcon, label: "Total", value: "—", sub: "days × hours per day" },
      { key: "level", icon: TargetIcon, label: "Level", value: "—", sub: "proficiency" },
    ];
  }
  return [
    {
      key: "days",
      icon: CalendarBlankIcon,
      label: "Days",
      value: preview.days,
      sub: `${formatDay(preview.startDate, "D MMM")} → ${formatDay(preview.endDate, "D MMM")}, inclusive`,
    },
    { key: "per-day", icon: ClockIcon, label: "Per day", value: hours(preview.hoursPerDay), sub: "from the saved goal" },
    {
      key: "total",
      icon: HourglassIcon,
      label: "Total",
      value: hours(preview.availableHours),
      sub: `${preview.days} × ${hours(preview.hoursPerDay)}`,
    },
    { key: "level", icon: TargetIcon, label: "Level", value: preview.proficiency, sub: "proficiency" },
  ];
}

// Maps each server answer to the banner the student sees. Messages for 400 come from the
// server so the date rules are explained in one place.
function previewNotice(error) {
  if (error.status === 400) return { type: "error", title: "No plan for this goal yet", description: error.message };
  if (error.status === 404) {
    return { type: "error", title: "This goal no longer exists", description: "Pick another goal. Nothing was generated." };
  }
  if (error.status === 502) {
    return {
      type: "error",
      title: GENERATION_FAILED,
      description: "The model failed or returned an empty answer. Try again in a moment.",
      retry: true,
    };
  }
  return { type: "error", title: "The preview failed. Nothing was saved.", description: error.message, retry: true };
}

function confirmNotice(error) {
  if (error.status === 409 && error.body?.planId) {
    return {
      type: "info",
      title: "This preview was already saved",
      description: "Saving the same preview twice is blocked, so no second copy was created.",
    };
  }
  if (error.status === 409) {
    return {
      type: "warning",
      title: "This goal changed after the preview. Generate a fresh preview.",
      description: "The goal was edited after this plan was written, so the old draft was cleared. Nothing was saved.",
      stale: true,
    };
  }
  if (error.status === 404) {
    return { type: "error", title: "This goal no longer exists", description: "The draft was not saved." };
  }
  if (error.status === 400) return { type: "error", title: "The plan was not saved", description: error.message };
  return { type: "error", title: "The plan could not be saved. Nothing was changed.", description: error.message };
}

export default function PlanGenerator({ goals, reload, onShowPlan, focusGoal }) {
  const [goalId, setGoalId] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | generating | preview | saving | saved
  const [preview, setPreview] = useState(null);
  const [generatedAt, setGeneratedAt] = useState(null);
  const [title, setTitle] = useState("");
  const [notice, setNotice] = useState(null);
  const [savedPlanId, setSavedPlanId] = useState(null);
  // Answers that arrive after the student switched goals are ignored.
  const requestRef = useRef(0);

  const selectedGoal = goals.find((goal) => goal._id === goalId);
  const busy = phase === "generating" || phase === "saving";

  useEffect(() => {
    if (goalId && !goals.some((goal) => goal._id === goalId)) reset(null);
  }, [goals, goalId]);

  // A goal clicked on the dashboard is pre-selected, unless a request is still running.
  useEffect(() => {
    if (focusGoal && !busy && focusGoal.id !== goalId) reset(focusGoal.id);
  }, [focusGoal]);

  function reset(nextGoalId) {
    requestRef.current += 1;
    setGoalId(nextGoalId);
    setPhase("idle");
    setPreview(null);
    setNotice(null);
    setSavedPlanId(null);
    setTitle("");
  }

  async function generate() {
    if (!goalId || busy) return;
    const request = ++requestRef.current;
    setPhase("generating");
    setNotice(null);
    setSavedPlanId(null);
    try {
      const next = await api("/plans/preview", { method: "POST", body: { goalId } });
      if (request !== requestRef.current) return;
      setPreview(next);
      setGeneratedAt(new Date());
      setTitle(defaultTitle(selectedGoal?.subject ?? "AI", next.days));
      setPhase("preview");
    } catch (error) {
      if (request !== requestRef.current) return;
      setPreview(null);
      setNotice(previewNotice(error));
      setPhase("idle");
      if (error.status === 404) reload();
    }
  }

  async function save() {
    if (!preview || busy) return;
    const request = ++requestRef.current;
    setPhase("saving");
    setNotice(null);
    try {
      const plan = await api("/plans/confirm", {
        method: "POST",
        body: {
          goalId: preview.goalId,
          goalVersion: preview.goalVersion,
          generatedPlan: preview.generatedPlan,
          previewId: preview.previewId,
          title: title.trim() || undefined,
        },
      });
      if (request !== requestRef.current) return;
      setSavedPlanId(plan._id);
      setPhase("saved");
      setNotice({
        type: "success",
        title: "Plan saved",
        description: `“${plan.title}” is now in your saved plans, tagged AI.`,
        planId: plan._id,
      });
      await reload();
    } catch (error) {
      if (request !== requestRef.current) return;
      const next = confirmNotice(error);
      if (error.status === 409 && error.body?.planId) {
        setSavedPlanId(error.body.planId);
        setPhase("saved");
        setNotice({ ...next, planId: error.body.planId });
        await reload();
        return;
      }
      setNotice(next);
      if (next.stale || error.status === 404) {
        setPreview(null);
        setPhase("idle");
        reload();
      } else {
        setPhase("preview");
      }
    }
  }

  function discard() {
    reset(goalId);
  }

  const status = {
    idle: notice?.stale ? ["Preview is out of date", "draft"] : notice ? ["No preview", "error"] : ["No preview", "neutral"],
    generating: ["Generating…", "neutral"],
    preview: ["Preview · not saved", "preview"],
    saving: ["Saving…", "preview"],
    saved: ["Saved", "saved"],
  }[phase];

  const previewLabel = notice?.stale ? "Generate a fresh preview" : notice?.retry ? "Try again" : "Preview plan";
  const showDraft = preview && phase !== "generating";

  return (
    <Card title="AI study plan" extra={<StatusTag kind={status[1]}>{status[0]}</StatusTag>}>
      <Flex vertical gap={14}>
        {notice && (
          <Notice
            type={notice.type}
            title={notice.title}
            description={notice.description}
            action={
              notice.planId ? (
                <Button size="small" type="link" onClick={() => onShowPlan(notice.planId)}>
                  View plan
                </Button>
              ) : undefined
            }
          />
        )}

        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontWeight: 500 }}>
          Study goal
          <Select
            value={goalId}
            onChange={reset}
            disabled={busy}
            placeholder={goals.length ? "Choose a saved goal" : "Add a goal on the Goals page first"}
            options={goals.map((goal) => ({
              value: goal._id,
              label: `${goalLabel(goal)} · due ${formatDay(goal.deadline, "D MMM")}`,
            }))}
            showSearch={{ optionFilterProp: "label" }}
            style={{ width: "100%" }}
            aria-label="Study goal"
          />
        </label>

        <FactTiles items={factItems(preview)} />

        {phase === "generating" && (
          <Flex
            align="center"
            justify="center"
            gap={12}
            role="status"
            style={{
              border: `1px dashed ${colors.aiBorder}`,
              borderRadius: 6,
              padding: "28px 16px",
              color: colors.muted,
            }}
          >
            <Spin size="small" />
            Generating your plan…
          </Flex>
        )}

        {showDraft && (
          <>
            <Flex justify="space-between" wrap gap={8} style={{ fontSize: 12.5, color: colors.muted }}>
              <span>
                Generated {formatTime(generatedAt)} from goal version {formatTime(preview.goalVersion)}
              </span>
              <span>Written by the model · review before saving</span>
            </Flex>
            <PlannerSheet
              key={preview.previewId}
              schedule={preview.schedule}
              text={preview.generatedPlan}
              mode="preview"
              dimmed={phase === "saving"}
            />
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontWeight: 500 }}>
              Plan title
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                disabled={busy || phase === "saved"}
                aria-label="Plan title"
              />
            </label>
          </>
        )}

        <Flex wrap gap={8} align="center">
          {phase === "preview" || phase === "saving" ? (
            <>
              <Button
                type="primary"
                icon={<FloppyDiskIcon size={16} />}
                loading={phase === "saving"}
                onClick={save}
              >
                Save this plan
              </Button>
              <Button icon={<ArrowClockwiseIcon size={16} />} disabled={busy} onClick={generate}>
                Regenerate
              </Button>
              <Button type="text" icon={<XIcon size={16} />} disabled={busy} onClick={discard}>
                Discard
              </Button>
            </>
          ) : phase === "saved" ? (
            <>
              <Button type="primary" icon={<BookOpenIcon size={16} />} onClick={() => onShowPlan(savedPlanId)}>
                View saved plan
              </Button>
              <Button icon={<ArrowClockwiseIcon size={16} />} onClick={generate}>
                Start a new preview
              </Button>
            </>
          ) : (
            <Button
              type="primary"
              icon={notice ? <ArrowClockwiseIcon size={16} /> : <MagnifyingGlassIcon size={16} />}
              disabled={!goalId || busy}
              onClick={generate}
            >
              {previewLabel}
            </Button>
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {phase === "saved"
              ? "Saved once. Saving this preview again is blocked."
              : "Preview and Regenerate never save anything."}
          </Typography.Text>
        </Flex>
      </Flex>
    </Card>
  );
}
