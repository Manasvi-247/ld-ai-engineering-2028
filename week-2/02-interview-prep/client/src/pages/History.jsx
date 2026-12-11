import { useCallback, useEffect, useState } from "react";
import { Button, Card, Flex, Segmented, Select, Skeleton, Table, Typography } from "antd";
import { ArrowClockwiseIcon, BrainIcon, ClockCounterClockwiseIcon, CodeIcon, FunnelIcon, UserCircleIcon } from "@phosphor-icons/react";
import EmptyState from "../components/EmptyState.jsx";
import FeedbackView from "../components/FeedbackView.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { RubricPill, SavedPill, VerdictPill } from "../components/Pill.jsx";
import PlainTextSwitch from "../components/PlainTextSwitch.jsx";
import { api } from "../services/api.js";
import { useColors } from "../themeMode.jsx";
import { formatDateTime, formatShort, plural, profileLabel } from "../utils/format.js";

const RUBRIC_FILTERS = [
  { value: "all", label: "All rubrics" },
  {
    value: "conceptual",
    label: (
      <span className="seg-label">
        <BrainIcon size={15} weight="bold" aria-hidden />
        Conceptual
      </span>
    ),
  },
  {
    value: "coding",
    label: (
      <span className="seg-label">
        <CodeIcon size={15} weight="bold" aria-hidden />
        Coding
      </span>
    ),
  },
];

const SEARCH_BY_LABEL = { optionFilterProp: "label" };

export function reviewCrumb(review) {
  return review ? `Review · ${formatShort(review.createdAt).split(",")[0]}` : "";
}

function ReviewDetail({ review }) {
  const colors = useColors();
  const [plain, setPlain] = useState(false);
  return (
    <div className="review-detail">
      <section>
        <h4 className="detail-label">Question</h4>
        <Typography.Paragraph style={{ margin: 0, fontWeight: 600 }}>{review.question}</Typography.Paragraph>
      </section>
      <section>
        <h4 className="detail-label">Your answer</h4>
        <div className="answer-block" style={{ background: colors.subtle, borderColor: colors.border }}>
          {review.answer}
        </div>
      </section>
      <section>
        <Flex justify="space-between" align="center" wrap gap={10} style={{ marginBottom: 4 }}>
          <Flex align="center" gap={8} wrap>
            <h4 className="detail-label" style={{ margin: 0 }}>
              Feedback
            </h4>
            <RubricPill rubric={review.rubric} />
            <SavedPill />
          </Flex>
          <Flex align="center" gap={12}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {formatDateTime(review.createdAt)}
            </Typography.Text>
            <PlainTextSwitch checked={plain} onChange={setPlain} />
          </Flex>
        </Flex>
        <FeedbackView review={review} plain={plain} />
      </section>
    </div>
  );
}

export default function History({ active, params, profiles, profilesLoading, profilesError, reloadProfiles, navigate, lastProfileId, onRouteState }) {
  const [profileId, setProfileId] = useState(params?.profile ?? "");
  const [rubric, setRubric] = useState("all");
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const expandedId = params?.review ?? "";

  // Read the profile from the URL only on a real navigation; afterwards this page writes it.
  useEffect(() => {
    if (params?.profile) setProfileId(params.profile);
  }, [params?.nav]);

  useEffect(() => {
    if (profilesLoading || profiles.length === 0) return;
    if (!profiles.some((profile) => profile._id === profileId)) {
      const fallback = profiles.find((profile) => profile._id === lastProfileId) ?? profiles[0];
      setProfileId(fallback._id);
    }
  }, [profiles, profilesLoading, profileId, lastProfileId]);

  const load = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    try {
      setReviews(await api.listReviews(profileId, rubric === "all" ? undefined : rubric));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [profileId, rubric]);

  // Reload on every visit so reviews saved on Practice show up straight away.
  const profileKnown = profiles.some((profile) => profile._id === profileId);
  useEffect(() => {
    if (active && profileKnown) load();
  }, [active, load, profileKnown]);

  const expandedReview = reviews.find((review) => review._id === expandedId);

  // Keeps the URL (and so the breadcrumb) in step with the profile and the open review.
  useEffect(() => {
    if (!active || !profileId) return;
    onRouteState("history", { profile: profileId, review: expandedId || undefined }, reviewCrumb(expandedReview));
  }, [active, profileId, expandedId, expandedReview, onRouteState]);

  // A review opened from Overview may be hidden by the rubric filter; show all instead.
  useEffect(() => {
    if (!expandedId || loading || !loaded || expandedReview || rubric === "all") return;
    setRubric("all");
  }, [expandedId, loading, loaded, expandedReview, rubric]);

  useEffect(() => {
    if (!active || !expandedReview) return;
    const row = document.querySelector(`[data-row-key="${expandedReview._id}"]`);
    row?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [active, expandedReview]);

  function setExpanded(id) {
    onRouteState("history", { profile: profileId, review: id || undefined }, "");
  }

  // An explicit filter choice closes the open review, so the "show all" fallback above
  // only applies to reviews opened from elsewhere.
  function changeRubric(value) {
    if (expandedId) setExpanded("");
    setRubric(value);
  }

  const profile = profiles.find((item) => item._id === profileId);
  const columns = [
    {
      title: "Date",
      dataIndex: "createdAt",
      width: 150,
      render: (value) => <Typography.Text type="secondary">{formatShort(value)}</Typography.Text>,
    },
    {
      title: "Question",
      dataIndex: "question",
      render: (question) => <span className="clamp-2">{question}</span>,
    },
    { title: "Rubric", dataIndex: "rubric", width: 140, render: (value) => <RubricPill rubric={value} /> },
    {
      title: "Verdict",
      key: "verdict",
      width: 170,
      render: (_, review) => <VerdictPill verdict={review.sections?.verdict} />,
    },
  ];

  if (!profilesLoading && profiles.length === 0) {
    return (
      <Flex vertical gap={20}>
        <PageHeader title="History" subtitle="Every answer you submitted, with the feedback that was saved." />
        {profilesError ? (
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
        ) : (
          <Card>
            <EmptyState
              icon={UserCircleIcon}
              title="No profiles yet"
              description="Create a profile, practise a question and your saved feedback will be listed here."
              action={
                <Button type="primary" shape="round" onClick={() => navigate("profiles")}>
                  Create a profile
                </Button>
              }
            />
          </Card>
        )}
      </Flex>
    );
  }

  const firstLoad = (loading && !loaded) || profilesLoading;

  return (
    <Flex vertical gap={18}>
      <PageHeader title="History" subtitle="Every answer you submitted, with the feedback that was saved." />

      <Card>
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="history-profile">Profile</label>
            <Select
              id="history-profile"
              value={profile ? profileId : undefined}
              placeholder="Choose a profile"
              loading={profilesLoading}
              onChange={(id) => navigate("history", { profile: id })}
              showSearch={SEARCH_BY_LABEL}
              options={profiles.map((item) => ({ value: item._id, label: profileLabel(item) }))}
            />
          </div>
          <div className="field">
            <span id="history-rubric-label">
              <FunnelIcon size={13} weight="bold" aria-hidden /> Rubric
            </span>
            <Segmented
              aria-labelledby="history-rubric-label"
              value={rubric}
              onChange={changeRubric}
              options={RUBRIC_FILTERS}
              disabled={loading}
            />
          </div>
        </div>
      </Card>

      {error && (
        <Notice
          type="error"
          title="Reviews couldn't be loaded"
          description={error}
          action={
            <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={load} disabled={loading}>
              Retry
            </Button>
          }
        />
      )}

      <Card
        title="Saved reviews"
        extra={loaded && !error && <Typography.Text type="secondary">{plural(reviews.length, "review")}</Typography.Text>}
        styles={{ body: { padding: 0 } }}
      >
        {firstLoad ? (
          <div style={{ padding: 20 }}>
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : (
          <Table
            rowKey="_id"
            columns={columns}
            dataSource={reviews}
            loading={loading && loaded ? { delay: 150 } : false}
            pagination={reviews.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
            scroll={{ x: 680 }}
            rowClassName={(review) => (review._id === expandedId ? "is-expanded-row" : "")}
            expandable={{
              expandedRowKeys: expandedId ? [expandedId] : [],
              expandRowByClick: true,
              onExpand: (expanded, review) => setExpanded(expanded ? review._id : ""),
              expandedRowRender: (review) => <ReviewDetail review={review} />,
            }}
            locale={{
              emptyText: error ? (
                <EmptyState compact icon={ClockCounterClockwiseIcon} title="Nothing to show" description="Retry once the server is reachable." />
              ) : rubric === "all" ? (
                <EmptyState
                  icon={ClockCounterClockwiseIcon}
                  title="No saved feedback yet"
                  description={`Answer a question for ${profile?.role ?? "this profile"} and the review is saved here, even after a refresh.`}
                  action={
                    <Button type="primary" shape="round" onClick={() => navigate("practice", { profile: profileId })}>
                      Practise now
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={FunnelIcon}
                  title={`No ${rubric} reviews yet`}
                  description="Try the other rubric or show everything."
                  action={<Button onClick={() => changeRubric("all")}>Show all rubrics</Button>}
                />
              ),
            }}
          />
        )}
      </Card>
    </Flex>
  );
}
