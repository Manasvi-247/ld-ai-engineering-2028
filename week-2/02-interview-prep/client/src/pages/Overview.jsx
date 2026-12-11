import { useCallback, useEffect, useState } from "react";
import { Button, Card, Flex, Skeleton, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ChartPieSliceIcon,
  ChatTextIcon,
  ListNumbersIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import ClickableRow from "../components/ClickableRow.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Pill, { RubricPill, VerdictPill } from "../components/Pill.jsx";
import StatTile from "../components/StatTile.jsx";
import { api } from "../services/api.js";
import { useColors } from "../themeMode.jsx";
import { VERDICT_KIND, fromNow, idOf, plural } from "../utils/format.js";

const VERDICTS = ["Correct", "Partially correct", "Incorrect"];

const BAR_TOKEN = { Correct: "barCorrect", "Partially correct": "barPartial", Incorrect: "barIncorrect" };

function VerdictMix({ verdicts = {} }) {
  const colors = useColors();
  const total = VERDICTS.reduce((sum, verdict) => sum + (verdicts[verdict] ?? 0), 0);
  if (!total) return <div className="stat-value">—</div>;
  const summary = VERDICTS.map((verdict) => `${verdicts[verdict] ?? 0} ${verdict.toLowerCase()}`).join(", ");
  return (
    <Flex vertical gap={10}>
      <div className="mix-bar" role="img" aria-label={`Verdicts: ${summary}`}>
        {VERDICTS.map((verdict) =>
          verdicts[verdict] ? (
            <span
              key={verdict}
              style={{ flexGrow: verdicts[verdict], background: colors[BAR_TOKEN[verdict]] }}
            />
          ) : null,
        )}
      </div>
      <Flex wrap gap={6}>
        {VERDICTS.map((verdict) => (
          <Pill key={verdict} kind={VERDICT_KIND[verdict]}>
            {verdicts[verdict] ?? 0} {verdict === "Partially correct" ? "Partial" : verdict}
          </Pill>
        ))}
      </Flex>
    </Flex>
  );
}

function reviewRole(review) {
  return review.profileRole ?? review.profile?.role ?? review.profileId?.role ?? review.role ?? "Profile";
}

export default function Overview({ active, navigate, profiles }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.getOverview());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh on every visit so counts include work done on the other screens.
  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const recent = data?.recentReviews ?? [];
  const firstLoad = loading && !data;

  return (
    <Flex vertical gap={20}>
      <PageHeader
        title="Overview"
        subtitle="Your profiles, practice and how your answers are scoring."
        extra={
          <Button
            type="primary"
            shape="round"
            icon={<ArrowRightIcon size={16} weight="bold" />}
            iconPlacement="end"
            onClick={() => navigate("practice")}
          >
            Start practising
          </Button>
        }
      />

      {error && (
        <Notice
          type="error"
          title="The overview couldn't be loaded"
          description={error}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={load} disabled={loading}>
              Retry
            </Button>
          }
        />
      )}

      <div className="tile-grid">
        {firstLoad ? (
          [0, 1, 2, 3].map((key) => (
            <Card key={key} size="small">
              <Skeleton active title={{ width: "50%" }} paragraph={{ rows: 1, width: "70%" }} />
            </Card>
          ))
        ) : (
          <>
            <StatTile
              icon={UserCircleIcon}
              label="Profiles"
              value={data?.profiles ?? "—"}
              sub={data ? "roles you are preparing for" : undefined}
            />
            <StatTile
              icon={ListNumbersIcon}
              label="Question sets"
              value={data?.practiceSets ?? "—"}
              sub={data ? "generated and saved" : undefined}
            />
            <StatTile
              icon={ChatTextIcon}
              label="Reviews"
              value={data?.reviews ?? "—"}
              sub={data ? "answers with saved feedback" : undefined}
            />
            <StatTile icon={ChartPieSliceIcon} label="Verdict mix">
              <VerdictMix verdicts={data?.verdicts} />
            </StatTile>
          </>
        )}
      </div>

      <Card
        title="Recent reviews"
        extra={
          recent.length > 0 && (
            <Button type="link" onClick={() => navigate("history")} style={{ paddingInline: 0 }}>
              All history
            </Button>
          )
        }
      >
        {firstLoad ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : recent.length === 0 ? (
          profiles.length === 0 ? (
            <EmptyState
              icon={UserCircleIcon}
              title="Start with a profile"
              description="Save the role, level and topics you are preparing for. Questions and feedback are tailored to it."
              action={<Button onClick={() => navigate("profiles")}>Create a profile</Button>}
            />
          ) : (
            <EmptyState
              icon={ChatTextIcon}
              title="No reviews yet"
              description="Generate a question set, answer one question and your feedback will appear here."
              action={<Button onClick={() => navigate("practice")}>Answer a question</Button>}
            />
          )
        ) : (
          <div className="row-list">
            {recent.map((review) => (
              <ClickableRow
                key={review._id}
                label={`Open review: ${review.question}`}
                onActivate={() => navigate("history", { profile: idOf(review.profileId), review: review._id })}
              >
                <div className="recent-row">
                  <div style={{ minWidth: 0 }}>
                    <span className="ellipsis recent-question" title={review.question}>
                      {review.question}
                    </span>
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      {reviewRole(review)} · {fromNow(review.createdAt)}
                    </Typography.Text>
                  </div>
                  <Flex gap={6} wrap justify="flex-end" align="center">
                    <RubricPill rubric={review.rubric} />
                    <VerdictPill verdict={review.sections?.verdict} />
                    <ArrowRightIcon size={16} aria-hidden className="row-arrow" />
                  </Flex>
                </div>
              </ClickableRow>
            ))}
          </div>
        )}
        {!firstLoad && recent.length > 0 && data?.reviews > recent.length && (
          <Typography.Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 13 }}>
            Showing the {plural(recent.length, "latest review")} of {data.reviews}.
          </Typography.Text>
        )}
      </Card>
    </Flex>
  );
}
