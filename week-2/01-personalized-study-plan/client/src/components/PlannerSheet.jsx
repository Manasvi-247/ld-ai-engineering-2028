import { useState } from "react";
import { Button, Checkbox, Flex, Progress, Typography } from "antd";
import { CheckCircleIcon, TextAlignLeftIcon, TableIcon } from "@phosphor-icons/react";
import { colors, tagColors } from "../theme.js";
import { formatDay, hours, plural } from "../utils/format.js";
import AiTextBlock from "./AiTextBlock.jsx";

function labelKind(label = "") {
  const name = label?.toLowerCase() ?? "";
  if (/learn|study|read|concept/.test(name)) return "learning";
  if (/practi|project|exercise|build|lab/.test(name)) return "practice";
  if (/revis|review|self|quiz|recap|test/.test(name)) return "revision";
  return "neutral";
}

function LabelPill({ label }) {
  const [background, color] = tagColors[labelKind(label)];
  return (
    <span
      style={{
        background,
        color,
        borderRadius: 999,
        padding: "0 8px",
        fontSize: 11.5,
        fontWeight: 600,
        lineHeight: "20px",
        whiteSpace: "nowrap",
        justifySelf: "start",
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {label || "Activity"}
    </span>
  );
}

function dayMinutes(day) {
  return day.items.reduce((sum, item) => sum + (item.minutes ?? 0), 0);
}

function DayRow({ day, index, saved, pending, onToggle }) {
  const minutes = dayMinutes(day);
  const done = saved && day.completed;
  const background = done ? colors.rowDone : index % 2 ? colors.rowStripe : colors.surface;

  return (
    <div className="sheet-row" style={{ background, borderTop: `1px solid ${colors.border}` }}>
      <Flex gap={10} align="flex-start">
        {saved && (
          <Checkbox
            checked={day.completed}
            disabled={pending}
            onChange={(event) => onToggle(day.day, event.target.checked)}
            aria-label={`Mark day ${day.day} complete`}
            style={{ marginTop: 2 }}
          />
        )}
        <Flex vertical gap={0} style={{ opacity: done ? 0.6 : 1 }}>
          <Flex gap={6} align="center">
            <Typography.Text strong>Day {day.day}</Typography.Text>
            {done && <CheckCircleIcon size={16} weight="fill" color={colors.success} aria-label="completed" />}
          </Flex>
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {day.date ? formatDay(day.date, "ddd D MMM") : "No date given"}
          </Typography.Text>
        </Flex>
      </Flex>

      <Flex vertical gap={0} style={{ opacity: done ? 0.6 : 1 }}>
        <Typography.Text style={{ fontVariantNumeric: "tabular-nums" }}>
          {day.hours != null ? hours(day.hours) : "—"}
        </Typography.Text>
        {minutes > 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            {minutes} min planned
          </Typography.Text>
        )}
      </Flex>

      <Flex vertical gap={6} style={{ minWidth: 0, opacity: done ? 0.6 : 1 }}>
        {day.items.length ? (
          day.items.map((item, itemIndex) => (
            <div className="sheet-item" key={itemIndex}>
              <LabelPill label={item.label} />
              <span style={{ overflowWrap: "anywhere", textDecoration: done ? "line-through" : "none" }}>{item.text}</span>
              <Typography.Text
                type="secondary"
                style={{ fontSize: 12.5, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
              >
                {item.minutes != null ? `${item.minutes} min` : ""}
              </Typography.Text>
            </div>
          ))
        ) : (
          <Typography.Text type="secondary">No activities listed for this day.</Typography.Text>
        )}
      </Flex>
    </div>
  );
}

// Day-by-day view of a model-written plan. "preview" is read-only (nothing is saved yet);
// "saved" adds a checkbox per day. Falls back to the raw text when nothing could be parsed.
export default function PlannerSheet({ schedule = [], text, mode = "preview", pendingDays, onToggleDay, dimmed = false }) {
  const [showText, setShowText] = useState(false);
  const saved = mode === "saved";

  if (!schedule.length) {
    return <AiTextBlock text={text} dimmed={dimmed} label="Generated study plan" />;
  }

  const doneDays = schedule.filter((day) => day.completed).length;
  const totalMinutes = schedule.reduce((sum, day) => sum + dayMinutes(day), 0);

  return (
    <Flex vertical gap={10} style={{ opacity: dimmed ? 0.45 : 1 }}>
      <div
        style={{
          border: `1px solid ${colors.aiBorder}`,
          borderLeft: `4px solid ${colors.aiBorder}`,
          borderRadius: 6,
          overflow: "hidden",
          background: colors.surface,
        }}
      >
        <Flex
          justify="space-between"
          align="center"
          wrap
          gap={8}
          style={{ background: colors.aiFill, padding: "8px 16px" }}
        >
          {saved ? (
            <Flex align="center" gap={10} style={{ minWidth: 200, flex: "1 1 240px" }}>
              <Typography.Text strong style={{ whiteSpace: "nowrap" }}>
                {doneDays} / {plural(schedule.length, "day")} done
              </Typography.Text>
              <Progress
                percent={Math.round((doneDays / schedule.length) * 100)}
                size="small"
                showInfo={false}
                style={{ margin: 0, flex: 1, maxWidth: 220 }}
              />
            </Flex>
          ) : (
            <Typography.Text strong>AI draft · {plural(schedule.length, "day")}</Typography.Text>
          )}
          <Flex align="center" gap={8}>
            {totalMinutes > 0 && (
              <Typography.Text type="secondary" style={{ fontSize: 12.5, fontVariantNumeric: "tabular-nums" }}>
                {totalMinutes} min planned in total
              </Typography.Text>
            )}
            <Button
              size="small"
              type="text"
              icon={showText ? <TableIcon size={14} /> : <TextAlignLeftIcon size={14} />}
              onClick={() => setShowText((value) => !value)}
              aria-pressed={showText}
            >
              {showText ? "Show planner sheet" : "Show plain text"}
            </Button>
          </Flex>
        </Flex>

        {showText ? (
          <div style={{ padding: 12, borderTop: `1px solid ${colors.border}` }}>
            <AiTextBlock text={text} label="Plan as plain text" />
          </div>
        ) : (
          <section aria-label="Day-by-day study plan">
            <div
              className="sheet-row sheet-head"
              aria-hidden
              style={{
                borderTop: `1px solid ${colors.border}`,
                fontSize: 11.5,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: colors.muted,
                paddingBlock: 6,
              }}
            >
              <span>Day</span>
              <span>Hours</span>
              <span>Activities</span>
            </div>
            {schedule.map((day, index) => (
              <DayRow
                key={day.day}
                day={day}
                index={index}
                saved={saved}
                pending={pendingDays?.has(day.day)}
                onToggle={onToggleDay}
              />
            ))}
          </section>
        )}
      </div>
    </Flex>
  );
}
