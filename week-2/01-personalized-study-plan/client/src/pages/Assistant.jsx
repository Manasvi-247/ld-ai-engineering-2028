import { useEffect, useRef, useState } from "react";
import { Button, Card, Empty, Flex, Input, Typography } from "antd";
import { ArrowCounterClockwiseIcon, PaperPlaneTiltIcon } from "@phosphor-icons/react";
import { api } from "../services/api.js";
import { colors } from "../theme.js";
import AiTextBlock from "../components/AiTextBlock.jsx";
import Notice from "../components/Notice.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatusTag from "../components/StatusTag.jsx";

function Message({ role, text }) {
  if (role === "assistant") {
    return (
      <Flex vertical gap={6} align="flex-start" style={{ maxWidth: "92%" }}>
        <StatusTag kind="ai">AI</StatusTag>
        <AiTextBlock text={text} maxHeight={480} label="Assistant reply" />
      </Flex>
    );
  }
  return (
    <div
      style={{
        alignSelf: "flex-end",
        maxWidth: "80%",
        background: colors.subtle,
        border: `1px solid ${colors.border}`,
        borderRadius: 6,
        padding: "10px 14px",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </div>
  );
}

export default function Assistant() {
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  async function send() {
    const text = prompt.trim();
    if (!text || busy) return;
    setPrompt("");
    setBusy(true);
    setError("");
    setMessages((current) => [...current, { role: "user", text }]);
    try {
      const data = await api("/ai/chat", { method: "POST", body: { conversationId, prompt: text } });
      setMessages((current) => [...current, { role: "assistant", text: data.response }]);
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setBusy(false);
    }
  }

  function startNewChat() {
    setConversationId(crypto.randomUUID());
    setMessages([]);
    setPrompt("");
    setError("");
  }

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Study assistant"
        subtitle="Ask about any topic. The assistant remembers this conversation until the server restarts."
        extra={
          <Button icon={<ArrowCounterClockwiseIcon size={16} />} onClick={startNewChat} disabled={busy}>
            New chat
          </Button>
        }
      />
      <Card title="Conversation" size="small">
        <Flex vertical gap={14}>
          <Flex vertical gap={14} style={{ minHeight: 220, maxHeight: 520, overflowY: "auto" }} aria-live="polite">
            {messages.length ? (
              messages.map((message, index) => <Message key={index} {...message} />)
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Ask a study question to get started." />
            )}
            {busy && (
              <Typography.Text type="secondary" role="status">
                The assistant is writing…
              </Typography.Text>
            )}
            <div ref={endRef} />
          </Flex>
          {error && <Notice type="error" title="No answer this time" description={error} onClose={() => setError("")} />}
          <Input.TextArea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onPressEnter={(event) => {
              if (!event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            autoSize={{ minRows: 2, maxRows: 6 }}
            maxLength={4000}
            placeholder="e.g. Explain useEffect cleanup with an example"
            aria-label="Your question"
            disabled={busy}
          />
          <Flex justify="space-between" align="center" wrap gap={8}>
            <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
              Enter to send · Shift + Enter for a new line
            </Typography.Text>
            <Button type="primary" icon={<PaperPlaneTiltIcon size={16} />} onClick={send} loading={busy} disabled={!prompt.trim()}>
              Send
            </Button>
          </Flex>
        </Flex>
      </Card>
    </Flex>
  );
}
