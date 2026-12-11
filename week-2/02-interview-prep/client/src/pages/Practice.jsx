import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App, Button, Card, Flex, Input, InputNumber, Segmented, Select, Skeleton, Typography } from "antd";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  BrainIcon,
  ChatTextIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CodeIcon,
  ListNumbersIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import EmptyState from "../components/EmptyState.jsx";
import FeedbackView from "../components/FeedbackView.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Pill, { RubricPill, SavedPill, VerdictPill } from "../components/Pill.jsx";
import PlainTextSwitch from "../components/PlainTextSwitch.jsx";
import RawText from "../components/RawText.jsx";
import { api } from "../services/api.js";
import { useColors } from "../themeMode.jsx";
import { capitalise, formatShort, idOf, plural, profileLabel } from "../utils/format.js";

const TYPE_OPTIONS = [
  { value: "conceptual", label: "Conceptual", Icon: BrainIcon },
  { value: "coding", label: "Coding", Icon: CodeIcon },
].map(({ value, label, Icon }) => ({
  value,
  label: (
    <span className="seg-label">
      <Icon size={15} weight="bold" aria-hidden />
      {label}
    </span>
  ),
}));

const SEARCH_BY_LABEL = { optionFilterProp: "label" };

const keyFor = (setId, number) => `${setId}:${number}`;

function SkeletonRows({ count = 5 }) {
  return (
    <Flex vertical gap={14} style={{ padding: "6px 4px" }}>
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} active avatar={{ size: 26 }} title={false} paragraph={{ rows: 2, width: ["92%", "40%"] }} />
      ))}
    </Flex>
  );
}

// For a 502 the server's own sentence ("... Nothing was saved.") is the headline; for other
// statuses a short title explains the situation and the server's message is the detail.
function generateNotice({ status, message }) {
  if (status === 502) return { title: message || "Questions couldn't be generated. Nothing was saved.", description: "No question set was created. Try again in a moment." };
  if (status === 404) return { title: "That profile no longer exists", description: message };
  if (status === 400) return { title: "Check the question settings", description: message };
  return { title: "Questions couldn't be generated", description: message };
}

function reviewNotice({ status, message }) {
  if (status === 502) return { title: message || "Feedback couldn't be generated. Nothing was saved.", description: "Your answer is still here. Try again in a moment." };
  if (status === 404) return { title: "This question set or profile no longer exists", description: `${message} Your answer is still here.` };
  if (status === 400) return { title: "This answer couldn't be sent", description: `${message} Your answer is still here.` };
  return { title: "Feedback couldn't be saved", description: `${message} Your answer is still here.` };
}

function QuestionRow({ question, selected, review, onSelect }) {
  const colors = useColors();
  return (
    <div
      className={`q-row ${selected ? "is-selected" : ""}`}
      onClick={onSelect}
      style={selected ? { background: colors.tint } : undefined}
    >
      <span
        className="q-number"
        style={
          selected
            ? { background: colors.primary, color: colors.primaryText, borderColor: colors.primary }
            : { background: colors.page, color: colors.muted, borderColor: colors.border }
        }
        aria-hidden
      >
        {question.number}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="q-text" style={{ color: selected ? colors.tintText : colors.ink, fontWeight: selected ? 700 : 500 }}>
          <span className="visually-hidden">Question {question.number}: </span>
          {question.text}
        </div>
        <Flex gap={8} wrap align="center" style={{ marginTop: 6 }}>
          {question.topic && <Pill kind="topic">{question.topic}</Pill>}
          {review && <VerdictPill verdict={review.sections?.verdict} />}
        </Flex>
      </div>
      {selected ? (
        <Pill kind="answering">Answering</Pill>
      ) : (
        <Button
          type="text"
          size="small"
          icon={<ArrowRightIcon size={14} weight="bold" />}
          iconPlacement="end"
          aria-label={`Answer question ${question.number}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
        >
          Answer
        </Button>
      )}
    </div>
  );
}

export default function Practice({
  active,
  params,
  profiles,
  profilesLoading,
  profilesError,
  reloadProfiles,
  navigate,
  lastProfileId,
  onRouteState,
}) {
  const { message } = App.useApp();
  const answerRef = useRef(null);
  const paramsRef = useRef(params);
  if (params) paramsRef.current = params;

  const [profileId, setProfileId] = useState(params?.profile ?? "");
  const [questionCount, setQuestionCount] = useState(5);
  const [interviewType, setInterviewType] = useState("conceptual");

  const [sets, setSets] = useState([]);
  const [setsLoading, setSetsLoading] = useState(false);
  const [setsError, setSetsError] = useState("");
  const [setId, setSetId] = useState("");
  const [showRawSet, setShowRawSet] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState(null);

  const [selectedNumber, setSelectedNumber] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [answerError, setAnswerError] = useState("");
  const [reviews, setReviews] = useState({});
  const [reviewingKey, setReviewingKey] = useState("");
  const [reviewErrors, setReviewErrors] = useState({});
  const [plainFeedback, setPlainFeedback] = useState(false);


  useEffect(() => {
    if (profilesLoading || profiles.length === 0) return;
    if (!profiles.some((profile) => profile._id === profileId)) {
      const fallback = profiles.find((profile) => profile._id === lastProfileId) ?? profiles[0];
      setProfileId(fallback._id);
    }
  }, [profiles, profilesLoading, profileId, lastProfileId]);

  const profile = profiles.find((item) => item._id === profileId);

  // Opens a set on the question in the URL (after a refresh) or on its first question.
  const applySet = useCallback((set, preferredNumber) => {
    const questions = set?.questions ?? [];
    const preferred = questions.find((item) => item.number === preferredNumber);
    setSetId(set?._id ?? "");
    setSelectedNumber((preferred ?? questions[0])?.number ?? null);
    if (set?.interviewType) setInterviewType(set.interviewType);
    setAnswerError("");
  }, []);

  const loadSets = useCallback(
    async (id) => {
      setSetsLoading(true);
      setSetsError("");
      try {
        const [nextSets, savedReviews] = await Promise.all([api.listPracticeSets(id), api.listReviews(id)]);
        setSets(nextSets);
        // Newest review per question, so returning to a question shows its saved feedback.
        const latest = {};
        for (const review of savedReviews) {
          if (!review.practiceSetId || !review.questionNumber) continue;
          const key = keyFor(idOf(review.practiceSetId), review.questionNumber);
          if (!latest[key]) latest[key] = review;
        }
        setReviews(latest);
        setDrafts((current) => {
          const next = { ...current };
          for (const [key, review] of Object.entries(latest)) if (next[key] === undefined) next[key] = review.answer;
          return next;
        });
        applySet(nextSets[0], Number(paramsRef.current?.q));
      } catch (error) {
        setSets([]);
        setSetsError(error.message);
        applySet(null);
      } finally {
        setSetsLoading(false);
      }
    },
    [applySet],
  );

  // Counts in the profiles list refresh after every generate/review; that must not reload sets.
  const profileKnown = profiles.some((item) => item._id === profileId);
  useEffect(() => {
    if (!profileKnown) return;
    setGenerateError(null);
    loadSets(profileId);
  }, [profileId, profileKnown, loadSets]);

  // On a real navigation (Profiles "Practise", breadcrumb, Back) the URL decides the profile
  // and question; breadcrumb "Practice" drops ?q to clear the question. Between navigations
  // this page owns both and writes them back to the URL below.
  useEffect(() => {
    if (!params) return;
    if (params.profile) setProfileId(params.profile);
    setSelectedNumber(params.q ? Number(params.q) : null);
  }, [params?.nav]);

  // Keeps the URL (and so the breadcrumb) in step with the profile and the selected question.
  useEffect(() => {
    if (!active || !profileId) return;
    onRouteState("practice", { profile: profileId, q: selectedNumber ?? undefined }, selectedNumber ? `Question ${selectedNumber}` : "");
  }, [active, profileId, selectedNumber, onRouteState]);

  const currentSet = sets.find((set) => set._id === setId);
  const question = currentSet?.questions?.find((item) => item.number === selectedNumber);
  const currentKey = currentSet && question ? keyFor(currentSet._id, question.number) : "";
  const draft = drafts[currentKey] ?? "";
  const review = reviews[currentKey];
  const reviewError = reviewErrors[currentKey];
  const reviewing = Boolean(reviewingKey);
  const hasSets = sets.length > 0;

  function selectQuestion(number) {
    setSelectedNumber(number);
    setAnswerError("");
    requestAnimationFrame(() => answerRef.current?.focus());
  }

  async function generate() {
    if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 10) return;
    setGenerating(true);
    setGenerateError(null);
    try {
      const set = await api.generatePractice({ profileId, questionCount, interviewType });
      setSets((current) => [set, ...current]);
      applySet(set);
      setShowRawSet(false);
      message.success(`${plural(set.questions?.length ?? questionCount, "question")} saved`);
      reloadProfiles();
    } catch (error) {
      setGenerateError({ status: error.status, message: error.message });
      if (error.status === 404) reloadProfiles();
    } finally {
      setGenerating(false);
    }
  }

  async function submitAnswer() {
    if (!currentSet || !question || reviewing) return;
    if (!draft.trim()) {
      setAnswerError("Write an answer before asking for feedback.");
      answerRef.current?.focus();
      return;
    }
    const key = currentKey;
    setAnswerError("");
    setReviewingKey(key);
    setReviewErrors((current) => ({ ...current, [key]: null }));
    try {
      const saved = await api.reviewAnswer({
        profileId,
        question: question.text,
        answer: draft,
        rubric: interviewType,
        practiceSetId: currentSet._id,
        questionNumber: question.number,
      });
      setReviews((current) => ({ ...current, [key]: saved }));
      reloadProfiles();
    } catch (error) {
      setReviewErrors((current) => ({ ...current, [key]: { status: error.status, message: error.message } }));
      if (error.status === 404) reloadProfiles();
    } finally {
      setReviewingKey("");
    }
  }

  const setOptions = useMemo(
    () =>
      sets.map((set, index) => ({
        value: set._id,
        label: `${index === 0 ? "Latest · " : ""}${formatShort(set.createdAt)} · ${plural(set.questions?.length ?? set.questionCount, "question")} · ${capitalise(set.interviewType ?? "conceptual")}`,
      })),
    [sets],
  );

  const countInvalid = !Number.isInteger(questionCount) || questionCount < 1 || questionCount > 10;

  if (!profilesLoading && profiles.length === 0) {
    return (
      <Flex vertical gap={20}>
        <PageHeader title="Practice" subtitle="Generate questions for a saved profile, answer one, get feedback against a rubric." />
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
              title="Create a profile first"
              description="Practice questions are written for a saved role, level and topic list."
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

  const feedbackRubric = review?.rubric ?? interviewType;

  return (
    <Flex vertical gap={18}>
      <PageHeader
        title="Practice"
        subtitle="Generate questions for a saved profile, answer one, get feedback against a rubric."
        extra={
          <Button
            shape="round"
            icon={<ClockCounterClockwiseIcon size={16} weight="bold" />}
            onClick={() => navigate("history", { profile: profileId })}
            disabled={!profileId}
          >
            View history
          </Button>
        }
      />

      <Card>
        <div className="setup-grid">
          <div className="field">
            <label htmlFor="practice-profile">Profile</label>
            <Select
              id="practice-profile"
              value={profile ? profileId : undefined}
              loading={profilesLoading}
              placeholder="Choose a profile"
              onChange={setProfileId}
              disabled={generating || reviewing}
              showSearch={SEARCH_BY_LABEL}
              options={profiles.map((item) => ({ value: item._id, label: profileLabel(item) }))}
            />
          </div>
          <div className="field">
            <label htmlFor="practice-count">Questions</label>
            <InputNumber
              id="practice-count"
              min={1}
              max={10}
              precision={0}
              value={questionCount}
              onChange={setQuestionCount}
              status={countInvalid ? "error" : undefined}
              disabled={generating}
              style={{ width: "100%" }}
              aria-describedby="practice-count-help"
            />
          </div>
          <div className="field">
            <span id="practice-type-label">Interview type</span>
            <Segmented
              block
              aria-labelledby="practice-type-label"
              value={interviewType}
              onChange={setInterviewType}
              options={TYPE_OPTIONS}
              disabled={generating || reviewing}
            />
          </div>
          <Button
            type={hasSets ? "default" : "primary"}
            shape="round"
            size="large"
            icon={<ArrowsClockwiseIcon size={16} weight="bold" />}
            onClick={generate}
            loading={generating}
            disabled={!profile || countInvalid || setsLoading || reviewing}
          >
            {hasSets ? "New question set" : "Generate questions"}
          </Button>
        </div>
        <Typography.Text
          id="practice-count-help"
          type={countInvalid ? "danger" : "secondary"}
          style={{ display: "block", marginTop: 10, fontSize: 13 }}
        >
          {countInvalid
            ? "Enter a whole number of questions from 1 to 10."
            : "Interview type sets the question style and the rubric your answers are graded against."}
        </Typography.Text>
      </Card>

      {generateError && (
        <Notice
          type="error"
          {...generateNotice(generateError)}
          onClose={() => setGenerateError(null)}
          action={
            generateError.status === 502 || generateError.status === 0 || generateError.status >= 500 ? (
              <Button size="small" onClick={generate} disabled={generating}>
                Try again
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="practice-cols">
        <Card
          title={
            <Flex align="center" gap={8} wrap>
              <span>Question set</span>
              {currentSet && !generating && <SavedPill />}
            </Flex>
          }
          extra={
            currentSet &&
            !generating && <PlainTextSwitch checked={showRawSet} onChange={setShowRawSet} />
          }
        >
          {sets.length > 1 && !generating && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="practice-previous">Previous sets</label>
              <Select
                id="practice-previous"
                value={setId || undefined}
                onChange={(id) => applySet(sets.find((set) => set._id === id))}
                options={setOptions}
                disabled={reviewing}
              />
            </div>
          )}
          {sets.length === 1 && currentSet && !generating && (
            <Typography.Text type="secondary" style={{ display: "block", fontSize: 13, marginBottom: 10 }}>
              Saved {formatShort(currentSet.createdAt)} · {plural(currentSet.questions?.length ?? 0, "question")} ·{" "}
              {capitalise(currentSet.interviewType ?? "conceptual")}
            </Typography.Text>
          )}

          {generating ? (
            <>
              <Typography.Text type="secondary" style={{ display: "block", fontSize: 13, marginBottom: 6 }} role="status">
                Writing {plural(questionCount, `${interviewType} question`)} for {profile?.role}…
              </Typography.Text>
              <SkeletonRows count={Math.min(questionCount, 5)} />
            </>
          ) : setsLoading ? (
            <SkeletonRows count={4} />
          ) : setsError ? (
            <Notice
              type="error"
              title="Question sets couldn't be loaded"
              description={setsError}
              action={
                <Button size="small" icon={<ArrowClockwiseIcon size={14} />} onClick={() => loadSets(profileId)}>
                  Retry
                </Button>
              }
            />
          ) : !currentSet ? (
            <EmptyState
              icon={ListNumbersIcon}
              title="No question set yet"
              description="Choose how many questions and the interview type above, then select Generate questions."
            />
          ) : showRawSet ? (
            <RawText label="Raw question set">{currentSet.questionsText}</RawText>
          ) : (
            <div className="q-list" role="list" aria-label="Questions">
              {currentSet.questions.map((item) => (
                <div role="listitem" key={item.number}>
                  <QuestionRow
                    question={item}
                    selected={item.number === selectedNumber}
                    review={reviews[keyFor(currentSet._id, item.number)]}
                    onSelect={() => selectQuestion(item.number)}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Flex vertical gap={18} style={{ minWidth: 0 }}>
          <Card
            title="Your answer"
            extra={question && <Typography.Text type="secondary">Question {question.number}</Typography.Text>}
          >
            {!question ? (
              <EmptyState
                compact
                icon={ChatTextIcon}
                title="Pick a question to answer"
                description={hasSets ? "Select Answer next to a question in the set." : "Generate a question set first."}
              />
            ) : (
              <Flex vertical gap={12}>
                <Typography.Paragraph style={{ margin: 0, fontWeight: 600 }}>{question.text}</Typography.Paragraph>
                {/* antd draws the character count just below the box; leave room so it never overlaps. */}
                <div style={{ paddingBottom: 18 }}>
                  <Input.TextArea
                    ref={answerRef}
                    aria-label={`Your answer to question ${question.number}`}
                    placeholder="Write your answer as you would say it in the interview."
                    value={draft}
                    onChange={(event) => {
                      const text = event.target.value;
                      setDrafts((current) => ({ ...current, [currentKey]: text }));
                      if (answerError && text.trim()) setAnswerError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submitAnswer();
                    }}
                    autoSize={{ minRows: 5, maxRows: 14 }}
                    maxLength={5000}
                    showCount
                    status={answerError ? "error" : undefined}
                    disabled={reviewingKey === currentKey}
                    aria-invalid={Boolean(answerError)}
                    aria-describedby="answer-hint"
                  />
                  {answerError && (
                    <Typography.Text type="danger" role="alert" style={{ display: "block", marginTop: 4, fontSize: 13 }}>
                      {answerError}
                    </Typography.Text>
                  )}
                </div>
                <Flex justify="flex-end" align="center" wrap gap={10}>
                  <Typography.Text id="answer-hint" type="secondary" style={{ fontSize: 13, flex: "1 1 240px" }}>
                    Answers are graded on content, not length. Ctrl + Enter to submit.
                  </Typography.Text>
                  <Button
                    type={hasSets ? "primary" : "default"}
                    shape="round"
                    icon={<CheckIcon size={16} weight="bold" />}
                    onClick={submitAnswer}
                    loading={reviewingKey === currentKey}
                    disabled={reviewing && reviewingKey !== currentKey}
                  >
                    Get feedback
                  </Button>
                </Flex>
              </Flex>
            )}
          </Card>

          {question && (reviewingKey === currentKey || reviewError || review) ? (
            reviewError && reviewingKey !== currentKey ? (
              <Notice
                type="error"
                {...reviewNotice(reviewError)}
                action={
                  reviewError.status === 400 ? undefined : (
                    <Button size="small" onClick={submitAnswer} disabled={reviewing}>
                      Try again
                    </Button>
                  )
                }
              />
            ) : (
              <Card
                title={
                  <Flex align="center" gap={8} wrap>
                    <span>Feedback</span>
                    <RubricPill rubric={feedbackRubric} />
                  </Flex>
                }
                extra={
                  reviewingKey !== currentKey &&
                  review && (
                    <Flex align="center" gap={12}>
                      <SavedPill />
                      <PlainTextSwitch checked={plainFeedback} onChange={setPlainFeedback} />
                    </Flex>
                  )
                }
              >
                {reviewingKey === currentKey ? (
                  <div role="status">
                    <Skeleton active title={false} paragraph={{ rows: 5, width: ["40%", "90%", "75%", "95%", "60%"] }} />
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      Evaluating against the {interviewType} rubric…
                    </Typography.Text>
                  </div>
                ) : (
                  <FeedbackView review={review} plain={plainFeedback} />
                )}
              </Card>
            )
          ) : (
            question && (
              <Card title="Feedback">
                <EmptyState
                  compact
                  icon={ChatTextIcon}
                  title="No feedback for this question yet"
                  description={`Your answer will be graded against the ${interviewType} rubric and saved to History.`}
                />
              </Card>
            )
          )}
        </Flex>
      </div>
    </Flex>
  );
}
