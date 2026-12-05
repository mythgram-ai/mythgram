import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { MessageView, ToolCallView } from "../lib/types.ts";
import { formatTokens } from "../lib/api.ts";
import { Markdown } from "./Markdown.tsx";
import { IconChevron, IconTool } from "./Icons.tsx";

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
        {running ? <span className="spinner" /> : <IconTool size={13} />}
        <span className="tool-name">{call.name}</span>
        {!open && <span style={{ color: "#4a4a4a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "46%" }}>{summary}</span>}
        <span className="tool-meta">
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

const Message = memo(function Message({ message, streaming }: { message: MessageView; streaming: boolean }) {
  const [showReasoning, setShowReasoning] = useState(false);

  if (message.role === "user") {
    return (
      <div className="msg user">
        <div className="user-bubble">{message.text}</div>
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
  }

  const hasText = message.text.trim().length > 0;
  const showThinking = streaming && !hasText && !message.toolCalls?.length;

  return (
    <div className="msg assistant">
      <div className="msg-role">
        <span>mythgram</span>
        {!message.done && <span className="spinner" />}
        {message.done && message.aborted && <span className="msg-note">stopped</span>}
      </div>

      {message.reasoning ? (
        <details className="reasoning" open={showReasoning} onToggle={(e) => setShowReasoning((e.target as HTMLDetailsElement).open)}>
          <summary>Reasoning</summary>
          <div style={{ marginTop: 6 }}>{message.reasoning}</div>
        </details>
      ) : null}

      {message.toolCalls?.map((call) => <ToolCall key={call.id} call={call} />)}

      {hasText && (
        <div className="assistant-body">
          <Markdown text={message.text} streaming={streaming} />
        </div>
      )}

      {showThinking && (
        <div className="thinking">
          <i />
          <i />
          <i />
        </div>
      )}

      {message.error && <div className="error-box">{message.error}</div>}
    </div>
  );
});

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
          {messages.map((message) => (
            <Message key={message.id} message={message} streaming={message.id === streamingId} />
          ))}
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
