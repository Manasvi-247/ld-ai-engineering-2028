import { Button, Collapse, Drawer, Empty } from "antd";
import {
  BrowserIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  CpuIcon,
  DatabaseIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useCopy } from "../hooks/useCopy.js";
import { colors, tags } from "../theme.js";
import { clockTime, plural, prettyJson } from "../utils/format.js";

function sentConversationId(request) {
  try {
    return JSON.parse(request.bodyText).conversationId;
  } catch {
    return null;
  }
}

function StatusPill({ status }) {
  const ok = status >= 200 && status < 300;
  const tone = ok
    ? { background: colors.successBg, color: colors.success }
    : { background: colors.errorBg, color: colors.error };
  return (
    <span className="pill" style={tone} data-testid="request-status">
      {status === 0 ? "No response" : `HTTP ${status}`}
    </span>
  );
}

function JsonBlock({ text, label }) {
  const [copied, copy] = useCopy();
  return (
    <div className="code-block" style={{ background: colors.codeBg, color: colors.codeText }}>
      <div className="code-bar" style={{ color: colors.codeMuted, borderColor: colors.codeLine }}>
        <span className="code-lang">{label}</span>
        <Button
          type="text"
          size="small"
          style={{ color: colors.codeMuted }}
          icon={copied ? <CheckIcon size={14} aria-hidden /> : <CopyIcon size={14} aria-hidden />}
          onClick={() => copy(text)}
          aria-label={copied ? "Request body copied" : "Copy request body"}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre tabIndex={0} aria-label={label} data-testid="request-body">
        <code>{text}</code>
      </pre>
    </div>
  );
}

function RequestCard({ request, number }) {
  const responseId = request.responseConversationId;
  return (
    <div className="req" data-testid="request-card">
      <div className="req-line">
        <span className="mono-inline">
          {request.method} {request.path}
        </span>
        <StatusPill status={request.status} />
      </div>
      <div className="req-meta" style={{ color: colors.muted }}>
        Request {number} · sent {clockTime(request.sentAt)} · {request.durationMs} ms
        {request.error?.message ? ` · ${request.error.message}` : ""}
      </div>
      {request.bodyText ? (
        <JsonBlock text={prettyJson(request.bodyText)} label="Request body (JSON)" />
      ) : (
        <p className="req-meta" style={{ color: colors.muted }}>
          No request body. The conversation ID is in the URL.
        </p>
      )}
      {responseId && (
        <div className="req-meta" style={{ color: colors.muted }}>
          Response conversationId: <span className="mono-inline">{responseId}</span>
        </div>
      )}
    </div>
  );
}

function SameIdCheck({ chatId, requests }) {
  const chatRequests = requests.filter((r) => r.method === "POST");
  if (chatRequests.length === 0) return null;
  const same = chatRequests.every((r) => sentConversationId(r) === chatId);
  const tone = same
    ? { background: colors.successBg, color: colors.success, borderColor: colors.successBorder }
    : { background: colors.errorBg, color: colors.error, borderColor: colors.errorBorder };
  const Icon = same ? CheckCircleIcon : WarningCircleIcon;
  return (
    <div className="id-check" style={tone} data-testid="same-id-check">
      <Icon size={18} weight="bold" aria-hidden />
      <span>
        {same
          ? `All ${plural(chatRequests.length, "message request")} from this chat sent the same conversation ID.`
          : "A request from this chat sent a different conversation ID."}
      </span>
    </div>
  );
}

// The model-input numbers come from the server's health check, so this text matches the running
// configuration; without it the text stays general rather than guessing a number.
function layers(health) {
  const windowSize = health?.historyWindowMessages;
  const recent = Number.isInteger(windowSize) ? `the latest ${plural(windowSize, "stored message")}` : "the latest stored messages";
  const summary =
    health?.summaryEnabled === false ? "" : " Older turns are passed as a short rolling summary, also saved in MongoDB.";
  return [
    {
      Icon: BrowserIcon,
      title: "UI state (this tab)",
      text: "The chat list, open transcripts, failed attempts and these request traces. Saved chats are fetched again after a refresh; a chat that is not saved yet and any failed message are lost.",
    },
    {
      Icon: DatabaseIcon,
      title: "MongoDB (Conversation + Message documents)",
      text: "One Conversation document per chat (ID, first-prompt title, timestamps) and one Message document per successful question or reply. Survives refreshes and server restarts. Delete chat removes both.",
    },
    {
      Icon: CpuIcon,
      title: "Model input (one request)",
      text: `The tutor's instructions, ${recent} of this conversation in order, then your new question once.${summary} Never another chat's history and never a failed message.`,
    },
  ];
}

// Evidence panel: the exact JSON the browser sent for this chat, with status and timing.
export default function RequestDetailsDrawer({ open, onClose, chat, health }) {
  const requests = chat?.requests ?? [];
  const latest = requests[requests.length - 1];
  const earlier = requests.slice(0, -1).reverse();
  const [copied, copy] = useCopy();

  return (
    <Drawer open={open} onClose={onClose} title="Request details" size={480} destroyOnHidden>
      {chat && (
        <div className="details">
          <section>
            <h3>Conversation ID</h3>
            <div className="id-row">
              <code className="mono-block" style={{ background: colors.subtle, color: colors.ink }} data-testid="details-id">
                {chat.id}
              </code>
              <Button
                size="small"
                icon={copied ? <CheckIcon size={14} aria-hidden /> : <CopyIcon size={14} aria-hidden />}
                onClick={() => copy(chat.id)}
                aria-label="Copy conversation ID"
              />
            </div>
            <p className="req-meta" style={{ color: colors.muted }}>
              Created once when this chat was started and sent with every message. It is also the MongoDB document ID. It
              keeps chats apart; it is not a password or an account.
            </p>
          </section>

          <section>
            <h3>Last request</h3>
            {latest ? (
              <>
                <SameIdCheck chatId={chat.id} requests={requests} />
                <RequestCard request={latest} number={requests.length} />
              </>
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No requests from this chat in this tab yet. Send a message and the exact JSON appears here."
              />
            )}
          </section>

          {earlier.length > 0 && (
            <section>
              <h3>Earlier requests</h3>
              <Collapse
                size="small"
                items={earlier.map((request, i) => ({
                  key: request.id,
                  label: `Request ${requests.length - 1 - i} · ${request.method} · ${request.status === 0 ? "no response" : `HTTP ${request.status}`}`,
                  children: <RequestCard request={request} number={requests.length - 1 - i} />,
                }))}
              />
            </section>
          )}

          <section>
            <h3>Where this conversation lives</h3>
            <ul className="layers">
              {layers(health).map(({ Icon, title, text }) => (
                <li key={title} style={{ borderColor: colors.line }}>
                  <span className="layer-icon" style={{ background: tags.tutor.bg, color: tags.tutor.text }} aria-hidden>
                    <Icon size={16} />
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <p style={{ color: colors.muted }}>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Drawer>
  );
}
