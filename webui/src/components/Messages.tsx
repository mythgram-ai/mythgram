import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { getClass } from "file-icons-js";
import type { MessageView, ToolCallView } from "../lib/types.ts";
import { formatTokens } from "../lib/api.ts";
import { Markdown } from "./Markdown.tsx";
import {
  IconArchive,
  IconArchiveOpen,
  IconBraces,
  IconBrain,
  IconChevronDown,
  IconFile,
  IconFilePen,
  IconFilePlus,
  IconFileSearch,
  IconFolder,
  IconFolderTree,
  IconGlob,
  IconImage,
  IconList,
  IconPatch,
  IconQr,
  IconScanText,
  IconTerminal,
  IconTextSearch,
  IconTool,
} from "./Icons.tsx";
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

type ToolArgs = Record<string, unknown>;

function parseToolArgs(raw: string): ToolArgs {
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as ToolArgs) : {};
  } catch {
    return {};
  }
}

function stringArg(args: ToolArgs, key: string): string {
  const value = args[key];
  return typeof value === "string" ? value : "";
}

function basenameLike(value: string): string {
  const clean = value.replace(/[?#].*$/, "").replace(/[\\/]+$/, "");
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || value;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, Math.max(0, max - 1))}…` : value;
}

function truncateFilename(name: string, max = 34): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : "";
  const head = max - ext.length - 1;
  return head > 2 ? `${name.slice(0, head)}…${ext}` : `${name.slice(0, max - 1)}…`;
}

function lineCount(value: string): number {
  return value === "" ? 0 : value.split("\n").length;
}

function fileReadLines(call: ToolCallView): number | null {
  const match = /first_line=(\d+)\s+last_line=(\d+)/.exec(call.output ?? "");
  if (!match) return null;
  const first = Number(match[1]);
  const last = Number(match[2]);
  return first > 0 ? last - first + 1 : 0;
}

function replaceOccurrences(output: string | undefined): number {
  const match = /Replaced\s+(\d+)\s+occurrence/i.exec(output ?? "");
  return match ? Number(match[1]) : 1;
}

function ToolGlyph({ name, size = 14 }: { name: string; size?: number }) {
  switch (name) {
    case "file_write":
      return <IconFilePlus size={size} />;
    case "file_read":
      return <IconFileSearch size={size} />;
    case "file_list":
      return <IconList size={size} />;
    case "shall_tool":
      return <IconTerminal size={size} />;
    case "read_directory":
      return <IconFolderTree size={size} />;
    case "str_replace":
      return <IconFilePen size={size} />;
    case "read_image":
      return <IconImage size={size} />;
    case "fetch_text_from_image":
      return <IconScanText size={size} />;
    case "scan_qr_code":
      return <IconQr size={size} />;
    case "glob":
      return <IconGlob size={size} />;
    case "grep":
      return <IconTextSearch size={size} />;
    case "astgrep":
      return <IconBraces size={size} />;
    case "archive_files":
      return <IconArchive size={size} />;
    case "extract_archive":
      return <IconArchiveOpen size={size} />;
    case "apply_patch":
      return <IconPatch size={size} />;
    default:
      return <IconTool size={size} />;
  }
}

function FileTarget({ name }: { name: string }) {
  const iconClass = getClass(name);
  return (
    <span className="tool-target">
      {iconClass ? (
        <i className={`icon ${iconClass} tool-file-glyph`} aria-hidden="true" />
      ) : (
        <span className="tool-file-glyph" aria-hidden="true">
          <IconFile size={14} />
        </span>
      )}
      <span className="tool-value tool-shine" title={name}>
        {truncateFilename(name)}
      </span>
    </span>
  );
}

function FolderTarget({ name }: { name: string }) {
  return (
    <span className="tool-target">
      <span className="tool-file-glyph tool-folder-glyph" aria-hidden="true">
        <IconFolder size={14} />
      </span>
      <span className="tool-value tool-shine" title={name}>
        {truncate(name, 36)}
      </span>
    </span>
  );
}

function ValueTarget({ value, mono = false, max = 36 }: { value: string; mono?: boolean; max?: number }) {
  return (
    <span className="tool-target">
      <span className={`tool-value tool-shine${mono ? " tool-mono" : ""}`} title={value}>
        {truncate(value, max)}
      </span>
    </span>
  );
}

function toolPresentation(call: ToolCallView): { target: ReactNode; metric: ReactNode } {
  const args = parseToolArgs(call.args);
  const ok = call.status === "done";
  const filePath = stringArg(args, "file_path");

  switch (call.name) {
    case "file_write": {
      const lines = lineCount(stringArg(args, "content"));
      return {
        target: filePath ? <FileTarget name={basenameLike(filePath)} /> : null,
        metric: ok ? <span className="tool-add">+{lines}</span> : null,
      };
    }
    case "file_read": {
      const lines = fileReadLines(call);
      return {
        target: filePath ? <FileTarget name={basenameLike(filePath)} /> : null,
        metric: ok && lines != null ? <span className="tool-lines">{lines} line{lines === 1 ? "" : "s"}</span> : null,
      };
    }
    case "file_list": {
      const folder = stringArg(args, "path");
      return { target: folder ? <FolderTarget name={basenameLike(folder)} /> : null, metric: null };
    }
    case "shall_tool": {
      const command = stringArg(args, "command");
      return { target: command ? <ValueTarget value={command} mono max={20} /> : null, metric: null };
    }
    case "read_directory": {
      const folder = stringArg(args, "directory_path");
      return { target: folder ? <FolderTarget name={basenameLike(folder)} /> : null, metric: null };
    }
    case "str_replace": {
      const occurrences = ok ? replaceOccurrences(call.output) : 1;
      const removed = lineCount(stringArg(args, "old_string")) * occurrences;
      const added = lineCount(stringArg(args, "new_string")) * occurrences;
      return {
        target: filePath ? <FileTarget name={basenameLike(filePath)} /> : null,
        metric: ok ? (
          <>
            <span className="tool-del">-{removed}</span>
            <span className="tool-add">+{added}</span>
          </>
        ) : null,
      };
    }
    case "read_image": {
      const file = stringArg(args, "file_path");
      return { target: file ? <FileTarget name={basenameLike(file)} /> : null, metric: null };
    }
    case "fetch_text_from_image": {
      const file = stringArg(args, "image_source");
      return { target: file ? <FileTarget name={basenameLike(file)} /> : null, metric: null };
    }
    case "scan_qr_code": {
      const file = stringArg(args, "image_path");
      return { target: file ? <FileTarget name={basenameLike(file)} /> : null, metric: null };
    }
    case "glob":
    case "grep":
    case "astgrep": {
      const pattern = stringArg(args, "pattern");
      return { target: pattern ? <ValueTarget value={pattern} mono /> : null, metric: null };
    }
    default:
      return { target: null, metric: null };
  }
}

const ToolCall = memo(function ToolCall({ call }: { call: ToolCallView }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const running = call.status === "running";
  const { target, metric } = useMemo(() => toolPresentation(call), [call]);
  const args = useMemo(() => prettyArgs(call.args), [call.args]);

  return (
    <div className={`tool${open ? " open" : ""}${running ? " active" : ""}${call.status === "error" ? " error" : ""}`}>
      <button
        type="button"
        className="tool-line"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={bodyId}
        title={open ? "Hide details" : "Show details"}
      >
        <span className="tool-leading" aria-hidden="true">
          {open ? <IconChevronDown size={14} /> : <ToolGlyph name={call.name} />}
        </span>
        <span className="tool-name tool-shine">{call.name}</span>
        {target}
        <span className="tool-metrics">
          {metric}
          {call.status === "error" && <span className="tool-failed">failed</span>}
        </span>
      </button>
      {open && (
        <div className="tool-detail" id={bodyId}>
          <div className="tool-detail-meta">
            <span>{running ? "Running" : call.status === "error" ? "Failed" : "Completed"}</span>
            {call.durationMs != null && <span>{formatDuration(call.durationMs)}</span>}
          </div>
          <div className="tool-detail-section">
            <div className="tool-detail-label">Arguments</div>
            <pre>{args || "—"}</pre>
          </div>
          {call.output !== undefined && (
            <div className="tool-detail-section">
              <div className="tool-detail-label">Output</div>
              <pre className={call.status === "error" ? "tool-output-error" : undefined}>{call.output || "—"}</pre>
            </div>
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

function formatDuration(ms: number): string {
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
  const duration = start != null && end != null ? formatDuration(end - start) : null;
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
