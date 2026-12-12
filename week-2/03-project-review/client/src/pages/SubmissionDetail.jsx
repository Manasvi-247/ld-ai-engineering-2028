import { useCallback, useEffect, useMemo, useState } from "react";
import { App, Button, Card, Flex, Segmented, Skeleton, Spin, Tooltip, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ColumnsIcon,
  FileMagnifyingGlassIcon,
  MagicWandIcon,
  SealCheckIcon,
} from "@phosphor-icons/react";
import AiLabel from "../components/AiLabel.jsx";
import CompareView from "../components/CompareView.jsx";
import DraftPanel from "../components/DraftPanel.jsx";
import EmptyState from "../components/EmptyState.jsx";
import EvidencePanel from "../components/EvidencePanel.jsx";
import FinalFeedbackPanel from "../components/FinalFeedbackPanel.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { SubmissionStatusPill } from "../components/Pill.jsx";
import RubricCriteria from "../components/RubricCriteria.jsx";
import StepBar, { currentStep } from "../components/StepBar.jsx";
import { api } from "../services/api.js";
import { colors } from "../theme.js";
import { DRAFT_LIMIT, fromNow, idOf } from "../utils/format.js";
import { readStored, writeStored } from "../utils/storage.js";

const COMPARE = "compare";
const MODEL_FAILED = "The model couldn't produce a valid review. Nothing was saved.";
const textKey = (reviewId) => `rd-final-${reviewId}`;

const NEXT_STEP = {
  3: "Next: generate the AI draft. The model reads the saved rubric and the evidence below, nothing else.",
  4: "Next: check the AI draft against the evidence, edit the final feedback on the right, then approve.",
  6: "Released. The student sees the approved text. You can still generate a comparison draft; the approved review stays locked.",
};

function GenerateError({ error, onRetry, busy }) {
  if (!error) return null;
  if (error.status === 502) {
    return (
      <Notice
        type="error"
        testId="generate-error"
        title={MODEL_FAILED}
        description={error.message === MODEL_FAILED ? "Check the server log, then try again." : error.message}
        action={
          <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={onRetry} disabled={busy} data-testid="retry-generate">
            Retry
          </Button>
        }
      />
    );
  }
  return (
    <Notice
      type={error.status === 409 ? "warning" : "error"}
      testId="generate-error"
      title={error.status === 409 ? "No more drafts for this submission" : "The draft wasn't generated"}
      description={error.message}
    />
  );
}

function Generating() {
  return (
    <Card data-testid="generating" style={{ borderLeft: `3px solid ${colors.aiMark}` }}>
      <Flex vertical gap={14}>
        <Flex align="center" gap={10}>
          <Spin size="small" />
          <AiLabel>Reading the rubric and evidence…</AiLabel>
        </Flex>
        <Typography.Text type="secondary">
          The server checks every quote against the submission before anything is saved. This usually takes a few seconds.
        </Typography.Text>
        <Skeleton active title={false} paragraph={{ rows: 5 }} />
      </Flex>
    </Card>
  );
}

export default function SubmissionDetail({ id, navigate, refreshCounts, onTitle }) {
  const { message, modal } = App.useApp();
  const [submission, setSubmission] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selected, setSelected] = useState("");
  const [texts, setTexts] = useState({});
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState(null);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState("");

  const load = useCallback(
    async (selectId) => {
      try {
        const [sub, list] = await Promise.all([api.getSubmission(id), api.listReviews(id)]);
        const ordered = [...list].sort((a, b) => a.attempt - b.attempt);
        setSubmission(sub);
        setReviews(ordered);
        setLoadError(null);
        onTitle(sub.projectName);
        setSelected((current) => {
          const wanted = selectId ?? current;
          if (wanted === COMPARE && ordered.length > 1) return COMPARE;
          if (ordered.some((review) => review._id === wanted)) return wanted;
          const approved = ordered.find((review) => review.status === "approved");
          return approved?._id ?? ordered.at(-1)?._id ?? "";
        });
      } catch (err) {
        setLoadError(err);
      }
    },
    [id, onTitle],
  );

  useEffect(() => {
    load();
  }, [load]);

  const approvedReview = reviews?.find((review) => review.status === "approved");
  const active = reviews?.find((review) => review._id === selected);
  const rubric = submission && typeof submission.rubric === "object" ? submission.rubric : null;
  const step = currentStep({ reviews: reviews ?? [] });
  // The server caps unapproved drafts, not attempts: an approved review doesn't count.
  const draftCount = reviews?.filter((review) => review.status === "draft").length ?? 0;
  const atLimit = draftCount >= DRAFT_LIMIT;

  const textFor = useCallback(
    (review) => texts[review._id] ?? readStored(textKey(review._id)) ?? review.draftFeedback ?? "",
    [texts],
  );

  // Unsent edits survive a refresh; they are cleared once the text is approved.
  const setText = (review, value) => {
    setTexts((current) => ({ ...current, [review._id]: value }));
    writeStored(textKey(review._id), value === review.draftFeedback ? null : value);
  };

  const generate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const created = await api.generateReview(id);
      const review = created.review ?? created;
      message.success(`Draft ${review.attempt} saved. Review it, then edit and approve.`);
      await load(review._id);
      refreshCounts();
    } catch (err) {
      setGenerateError({ status: err.status, message: err.message });
      if (err.status === 409) load();
    } finally {
      setGenerating(false);
    }
  };

  const approve = (review) => {
    const finalFeedback = textFor(review).trim();
    modal.confirm({
      title: "Approve and release this feedback?",
      content:
        "Approving saves this text as the final feedback. The AI draft is kept unchanged. You can't approve again.",
      okText: "Approve & release",
      cancelText: "Keep editing",
      icon: <SealCheckIcon size={22} weight="fill" color={colors.primary} style={{ marginRight: 10, flex: "none" }} />,
      okButtonProps: { "data-testid": "confirm-approve" },
      cancelButtonProps: { "data-testid": "cancel-approve" },
      onOk: async () => {
        setApproving(true);
        setApproveError("");
        try {
          await api.approveReview(review._id, finalFeedback);
          writeStored(textKey(review._id), null);
          message.success("Feedback approved and released.");
          await load(review._id);
          refreshCounts();
        } catch (err) {
          setApproveError(err.message);
          if (err.status === 409) await load(review._id);
        } finally {
          setApproving(false);
        }
      },
    });
  };

  const switcherOptions = useMemo(() => {
    const options = (reviews ?? []).map((review) => ({
      value: review._id,
      label: review.status === "approved" ? `Approved (Draft ${review.attempt})` : `Draft ${review.attempt}`,
    }));
    if ((reviews?.length ?? 0) > 1) {
      options.push({
        value: COMPARE,
        label: (
          <span className="seg-label" data-testid="compare-drafts">
            <ColumnsIcon size={14} weight="bold" aria-hidden />
            Compare drafts
          </span>
        ),
      });
    }
    return options;
  }, [reviews]);

  if (loadError) {
    const missing = loadError.status === 404 || loadError.status === 400;
    return (
      <Card>
        <EmptyState
          icon={FileMagnifyingGlassIcon}
          title={missing ? "Submission not found" : "The submission couldn't be loaded"}
          description={loadError.message}
          action={
            missing ? (
              <Button onClick={() => navigate("#/submissions")}>Back to submissions</Button>
            ) : (
              <Button icon={<ArrowClockwiseIcon size={14} />} onClick={() => load()}>
                Retry
              </Button>
            )
          }
        />
      </Card>
    );
  }

  if (!submission || !reviews) {
    return (
      <Flex vertical gap={20} data-testid="detail-loading">
        <Skeleton active title={{ width: "35%" }} paragraph={{ rows: 1, width: "55%" }} />
        <Skeleton.Node active style={{ width: "100%", height: 52 }} />
        <Card>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      </Flex>
    );
  }

  const rubricId = idOf(submission.rubric);

  return (
    <Flex vertical gap={18}>
      <PageHeader
        title={submission.projectName}
        tag={<SubmissionStatusPill status={submission.status} />}
        subtitle={
          <>
            {submission.studentLabel ? `${submission.studentLabel} · ` : ""}Assignment:{" "}
            <a
              href={`#/rubrics?rubric=${rubricId}`}
              data-testid="rubric-link"
              onClick={(event) => {
                event.preventDefault();
                navigate(`#/rubrics?rubric=${rubricId}`);
              }}
            >
              {rubric?.title ?? "Open rubric"}
            </a>{" "}
            · added {fromNow(submission.createdAt)}
          </>
        }
      />

      <StepBar current={step} />
      <p className="next-hint" data-testid="next-step" style={{ color: colors.ink2 }}>
        <ArrowRightIcon size={15} weight="bold" color={colors.primary} aria-hidden />
        {NEXT_STEP[step]}
      </p>

      <GenerateError error={generateError} onRetry={generate} busy={generating} />
      {approveError && (
        <Notice
          type="error"
          testId="approve-error"
          title="The feedback wasn't approved"
          description={approveError}
          onClose={() => setApproveError("")}
        />
      )}

      {reviews.length === 0 ? (
        generating ? (
          <Generating />
        ) : (
          <Card data-testid="no-draft">
            <EmptyState
              icon={MagicWandIcon}
              title="No AI draft yet"
              description="Generate a draft to get criterion-by-criterion observations, missing evidence and suggestions. Nothing reaches the student until you approve."
              action={
                <Button
                  type="primary"
                  icon={<MagicWandIcon size={16} weight="bold" />}
                  onClick={generate}
                  disabled={generating}
                  data-testid="generate-draft"
                >
                  Generate AI draft
                </Button>
              }
            />
          </Card>
        )
      ) : (
        <>
          <Flex align="center" justify="space-between" gap={12} wrap className="draft-toolbar">
            <div className="switcher-scroll">
              <Segmented
                data-testid="draft-switcher"
                value={selected}
                onChange={setSelected}
                options={switcherOptions}
                disabled={generating}
              />
            </div>
            <Flex align="center" gap={10} wrap>
              <Typography.Text type="secondary" style={{ fontSize: 13 }} data-testid="draft-count">
                {draftCount} of {DRAFT_LIMIT} open drafts
              </Typography.Text>
              <Tooltip title={atLimit ? `A submission can have at most ${DRAFT_LIMIT} unapproved drafts.` : "Creates a new attempt. Existing drafts and any approved review stay unchanged."}>
                <Button
                  icon={<MagicWandIcon size={16} weight="bold" />}
                  onClick={generate}
                  loading={generating}
                  disabled={atLimit}
                  data-testid="generate-another"
                >
                  {generating ? "Reading the rubric and evidence…" : "Generate another draft"}
                </Button>
              </Tooltip>
            </Flex>
          </Flex>

          {generating && <Generating />}

          {selected === COMPARE ? (
            <CompareView reviews={reviews} criteriaNames={(rubric?.criteria ?? []).map((item) => item.name)} />
          ) : (
            active && (
              <div className="review-cols">
                <DraftPanel review={active} />
                <FinalFeedbackPanel
                  review={active}
                  approvedReview={approvedReview}
                  text={textFor(active)}
                  onTextChange={(value) => setText(active, value)}
                  onReset={() => setText(active, active.draftFeedback ?? "")}
                  onApprove={() => approve(active)}
                  approving={approving}
                  onOpenApproved={() => setSelected(approvedReview?._id)}
                />
              </div>
            )
          )}
        </>
      )}

      <div className="evidence-cols">
        <EvidencePanel submission={submission} />
        <RubricCriteria rubric={rubric} defaultOpen={reviews.length === 0} />
      </div>
    </Flex>
  );
}
