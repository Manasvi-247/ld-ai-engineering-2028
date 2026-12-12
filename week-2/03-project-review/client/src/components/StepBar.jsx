import { CheckIcon } from "@phosphor-icons/react";
import { colors, tags } from "../theme.js";

// `actor` says who owns the step, so the guide shows where the model stops and people decide.
export const REVIEW_STEPS = [
  { title: "Rubric", hint: "Criteria saved once, reused for every submission", actor: "Instructor", tag: "none" },
  { title: "Submission", hint: "Summary and optional code excerpt", actor: "Instructor", tag: "none" },
  { title: "AI draft", hint: "Gemini reads the rubric and the evidence; the app checks every quote", actor: "AI suggests", tag: "ai" },
  { title: "Edit & approve", hint: "You decide the final wording", actor: "Instructor", tag: "none" },
  { title: "Released", hint: "The approved text is what the student sees", actor: "Student sees", tag: "approved" },
];

// Overview guide: the five steps as cars of one train, coupled left to right.
function FlowTrain() {
  return (
    <ol className="flow-train" data-testid="flow-guide" aria-label="How a review works">
      {REVIEW_STEPS.map((step, index) => {
        const ai = step.tag === "ai";
        const chip = tags[step.tag];
        return (
          <li
            key={step.title}
            className="train-car"
            style={{
              background: ai ? colors.aiTint : colors.surface,
              borderColor: ai ? chip.border : colors.line,
              "--coupler": colors.muted,
            }}
          >
            <div className="train-car-head">
              <span className="step-circle" style={circleStyle(ai ? "ai" : "guide")} aria-hidden>
                {index + 1}
              </span>
              <span
                className="train-actor"
                style={{ background: chip.bg, color: chip.text, borderColor: chip.border ?? chip.bg }}
              >
                {step.actor}
              </span>
            </div>
            <span className="step-title train-title" style={{ color: colors.ink }}>
              {step.title}
            </span>
            <span className="step-hint" style={{ color: colors.muted }}>
              {step.hint}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Where a submission sits in the review flow, derived from its saved reviews.
export function currentStep({ reviews = [] }) {
  if (reviews.some((review) => review.status === "approved")) return 6;
  if (reviews.length > 0) return 4;
  return 3;
}

function circleStyle(state) {
  if (state === "done") return { background: colors.stepDoneBg, borderColor: colors.stepDoneBg, color: colors.stepDoneText };
  if (state === "now") return { background: colors.surface, borderColor: colors.primary, color: colors.primary };
  if (state === "ai") return { background: colors.surface, borderColor: colors.aiMark, color: colors.aiMark };
  return { background: colors.surface, borderColor: colors.line, color: colors.muted };
}

// `current` is 1-5 for the active step, or 6 once everything is done. The guide variant
// (Overview) shows every step with its hint and no state.
export default function StepBar({ current = 0, guide = false }) {
  if (guide) return <FlowTrain />;
  return (
    <ol
      className={`step-bar ${guide ? "is-guide" : ""}`}
      data-testid={guide ? "flow-guide" : "step-bar"}
      data-current={guide ? undefined : current}
      aria-label={guide ? "How a review works" : "Review progress"}
      style={{ background: colors.surface, borderColor: colors.line }}
    >
      {REVIEW_STEPS.map((step, index) => {
        const n = index + 1;
        const state = guide ? "todo" : n < current ? "done" : n === current ? "now" : "todo";
        return (
          <li
            key={step.title}
            className={`step is-${state}`}
            aria-current={state === "now" ? "step" : undefined}
            style={{
              color: state === "todo" && !guide ? colors.muted : colors.ink,
              "--track": n < current ? colors.stepDoneText : colors.line,
            }}
          >
            <span className="step-circle" style={circleStyle(guide ? "guide" : state)} aria-hidden>
              {state === "done" ? <CheckIcon size={12} weight="bold" /> : n}
            </span>
            <span className="step-text">
              <span className="step-title">
                {step.title}
                {state === "done" && <span className="visually-hidden"> (done)</span>}
                {state === "now" && <span className="visually-hidden"> (current step)</span>}
              </span>
              {guide && (
                <span className="step-hint" style={{ color: colors.muted }}>
                  {step.hint}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
