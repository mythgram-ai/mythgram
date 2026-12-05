import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { MessageView, ToolCallView } from "../lib/types.ts";
import { formatTokens } from "../lib/api.ts";
import { Markdown } from "./Markdown.tsx";
import { IconBrain, IconChevron, IconChevronDown, IconTool } from "./Icons.tsx";
import { Logo } from "./Logo.tsx";

function prettyArgs(args: string): string {
  try {
    const parsed = JSON.parse(args);
    const entries = Object.entries(parsed);
    if (entries.length === 0) return "";
    return entries
      .map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`)
      .join("\n");
  } catch {
    return args;
  }
}

const ToolCall = memo(function ToolCall({ call }: { call: ToolCallView }) {
  const [open, setOpen] = useState(false);
  const running = call.status === "running";
  const summary = useMemo(() => prettyArgs(call.args).split("\n")[0] ?? "", [call.args]);

  return (
    <div className="tool">
      <button className="tool-head" onClick={() => setOpen((v) => !v)}>
        <IconTool size={13} />
        <span className="tool-name">{call.name}</span>
        {!open && <span style={{ color: "#4a4a4a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "46%" }}>{summary}</span>}
        <span className="tool-meta">
          {running && <span className="tool-running">running</span>}
          {call.status === "error" && <span style={{ color: "#ff5f56" }}>failed</span>}
          {call.durationMs ? <span>{call.durationMs < 1000 ? `${call.durationMs}ms` : `${(call.durationMs / 1000).toFixed(1)}s`}</span> : null}
          <IconChevron size={12} className={open ? "rot90" : ""} />
        </span>
      </button>
      {open && (
        <div className="tool-body">
          <div className="label">Arguments</div>
          <pre>{prettyArgs(call.args) || "—"}</pre>
          {call.output !== undefined && (
            <>
              <div className="label">Output</div>
              <pre style={call.status === "error" ? { color: "#ffb3ae" } : undefined}>{call.output || "—"}</pre>
            </>
          )}
        </div>
      )}
    </div>
  );
});

const UserMessage = memo(function UserMessage({ message }: { message: MessageView }) {
  return (
    <div className="msg user">
      <div className="user-text">{message.text}</div>
      {message.attachments && message.attachments.length > 0 && (
        <div className="attachments" style={{ justifyContent: "flex-end" }}>
          {message.attachments.map((a) => (
            <span key={a.id} className="attachment" title={a.path}>
              {a.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

function formatThoughtDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 1) return "<1s";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}

const Thought = memo(function Thought({ message }: { message: MessageView }) {
  const active = message.reasoningStartedAt != null && message.reasoningEndedAt == null && !message.done;
  const [open, setOpen] = useState(active);
  const [now, setNow] = useState(() => Date.now());
  const wasActive = useRef(active);
  const content = useRef<HTMLDivElement>(null);
  const bodyId = useId();

  useEffect(() => {
    if (wasActive.current === active) return;
    wasActive.current = active;
    setOpen(active);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => {
    if (!open || !active) return;
    const el = content.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [message.reasoning, open, active]);

  const start = message.reasoningStartedAt;
  const end = message.reasoningEndedAt ?? (active ? now : null);
  const duration = start != null && end != null ? formatThoughtDuration(end - start) : null;
  const label = "Thought";

  return (
    <div className={`thought${open ? " open" : ""}${active ? " active" : ""}`}>
      <button
        type="button"
        className="thought-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={bodyId}
        title={open ? "Hide reasoning" : "Show reasoning"}
      >
        <span className="thought-icon" aria-hidden="true">
          {open ? <IconChevronDown size={14} /> : <IconBrain size={14} />}
        </span>
        <span className="thought-copy">
          <span className="thought-label">{label}</span>
          {duration && <span className="thought-time">{" "}for {duration}</span>}
        </span>
      </button>
      <div className="thought-body" id={bodyId} aria-hidden={!open}>
        <div className="thought-body-inner">
          <div className="thought-content" ref={content}>
            {message.reasoning}
          </div>
        </div>
      </div>
    </div>
  );
});

const AssistantMessage = memo(function AssistantMessage({ message, streaming }: { message: MessageView; streaming: boolean }) {
  const hasText = message.text.trim().length > 0;

  if (!hasText && !message.reasoning && !message.toolCalls?.length && !message.error) return null;

  return (
    <div className="assistant-message">
      {message.reasoning ? <Thought message={message} /> : null}

      {message.toolCalls?.map((call) => <ToolCall key={call.id} call={call} />)}

      {hasText && (
        <div className="assistant-body">
          <Markdown text={message.text} streaming={streaming} />
        </div>
      )}

      {message.error && <div className="error-box">{message.error}</div>}
    </div>
  );
});

function Working() {
  return (
    <div className="working" role="status" aria-live="polite">
      <span className="working-orb" aria-hidden="true" />
      <span className="working-label">Working</span>
    </div>
  );
}

function AssistantTurn({
  messages,
  active,
  streamingId,
}: {
  messages: MessageView[];
  active: boolean;
  streamingId: string | null;
}) {
  const stopped = messages.some((message) => message.done && message.aborted);

  return (
    <div className="assistant-turn">
      <div className="assistant-brand">
        <Logo size={18} className="assistant-brand-logo" />
        <span className="assistant-brand-name">Mythgram</span>
      </div>

      {messages.length > 0 && (
        <div className="assistant-turn-body">
          {messages.map((message) => (
            <AssistantMessage key={message.id} message={message} streaming={message.id === streamingId} />
          ))}
        </div>
      )}

      {active && <Working />}
      {stopped && <div className="assistant-note">Stopped</div>}
    </div>
  );
}

interface Turn {
  key: string;
  user?: MessageView;
  assistants: MessageView[];
}

interface ListProps {
  messages: MessageView[];
  streamingId: string | null;
  busy: boolean;
  loading: boolean;
}

export function MessageList({ messages, streamingId, busy, loading }: ListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const scrollToBottom = (smooth = false) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };

  useEffect(() => {
    if (pinned.current) scrollToBottom();
  }, [messages]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinned.current = distance < 80;
    setShowJump(distance > 220);
  };

  const turns = useMemo(() => {
    const next: Turn[] = [];
    for (const message of messages) {
      if (message.role === "user") {
        next.push({ key: message.id, user: message, assistants: [] });
        continue;
      }
      let turn = next[next.length - 1];
      if (!turn) {
        turn = { key: message.id, assistants: [] };
        next.push(turn);
      }
      turn.assistants.push(message);
    }
    return next;
  }, [messages]);

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" />
        <span>Restoring session…</span>
      </div>
    );
  }

  return (
    <>
      <div className="thread" ref={scroller} onScroll={onScroll}>
        <div className="thread-inner">
          {turns.map((turn, index) => {
            const active = busy && index === turns.length - 1;
            return (
              <div className="turn" key={turn.key}>
                {turn.user && <UserMessage message={turn.user} />}
                {(turn.assistants.length > 0 || active) && (
                  <AssistantTurn messages={turn.assistants} active={active} streamingId={streamingId} />
                )}
              </div>
            );
          })}
          {busy && turns.length === 0 && <AssistantTurn messages={[]} active streamingId={null} />}
          {messages.length === 0 && !busy && (
            <div className="empty" style={{ textAlign: "center", paddingTop: 60 }}>
              Send a message to start.
            </div>
          )}
        </div>
      </div>
      {showJump && (
        <button
          className="jump"
          onClick={() => {
            pinned.current = true;
            setShowJump(false);
            scrollToBottom(true);
          }}
        >
          Jump to latest
        </button>
      )}
    </>
  );
}

export function ContextMeter({ used, total }: { used: number; total: number | null }) {
  const pct = total && total > 0 ? Math.min(100, (used / total) * 100) : 0;
  return (
    <div className="ctx" title="Context usage reported by the provider">
      <span>{formatTokens(used)}</span>
      <div className="ctx-track">
        <div className="ctx-fill" style={{ width: `${pct}%`, background: pct > 85 ? "#ff5f56" : pct > 60 ? "#d8b45a" : "#ededed" }} />
      </div>
      <span>{total ? formatTokens(total) : "—"}</span>
    </div>
  );
}
