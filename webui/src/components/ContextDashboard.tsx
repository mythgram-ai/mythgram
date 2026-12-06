import { useEffect, useId, useRef, useState } from "react";
import { formatTokens } from "../lib/api.ts";
import { IconContext } from "./Icons.tsx";

interface Props {
  used: number;
  completion: number;
  total: number;
  contextWindow: number | null;
  modelId: string | null;
  providerName: string | null;
  workspace: string;
  messageCount: number;
  toolCallCount: number;
}

function exact(value: number): string {
  return value.toLocaleString("en-US");
}

function Metric({ label, value, title }: { label: string; value: string; title: string }) {
  return (
    <div className="ctx-metric" title={title}>
      <span className="ctx-metric-label">{label}</span>
      <span className="ctx-metric-value">{value}</span>
    </div>
  );
}

function Row({ label, value, mono, title }: { label: string; value: string; mono?: boolean; title?: string }) {
  return (
    <div className="ctx-row">
      <span className="ctx-row-label">{label}</span>
      <span className={`ctx-row-value${mono ? " mono" : ""}`} title={title}>
        {value}
      </span>
    </div>
  );
}

export function ContextDashboard({
  used,
  completion,
  total,
  contextWindow,
  modelId,
  providerName,
  workspace,
  messageCount,
  toolCallCount,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const windowSize = contextWindow && contextWindow > 0 ? contextWindow : null;
  const pct = windowSize ? Math.min(100, (used / windowSize) * 100) : 0;
  const pctLabel = pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`;
  const tone = pct >= 85 ? "danger" : pct >= 60 ? "warn" : "normal";
  const remaining = windowSize ? Math.max(0, windowSize - used) : null;
  const circumference = 2 * Math.PI * 28;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="ctx-widget" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`ctx-trigger${open ? " open" : ""}`}
        title="Context dashboard"
        aria-label="Context dashboard"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <IconContext size={16} />
      </button>

      {open && (
        <div className="ctx-pop" id={popId} role="dialog" aria-label="Context dashboard">
          <div className="ctx-pop-head">
            <div>
              <div className="ctx-eyebrow">Context</div>
              <div className="ctx-pop-title">Context dashboard</div>
            </div>
            <span className={`ctx-badge ${tone}`}>{windowSize ? `${pctLabel} used` : "Window unknown"}</span>
          </div>

          <div className="ctx-hero">
            <div className="ctx-ring">
              <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
                <circle className="ctx-ring-track" cx="38" cy="38" r="28" />
                <circle
                  className={`ctx-ring-fill ${tone}`}
                  cx="38"
                  cy="38"
                  r="28"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="ctx-ring-label">
                <strong>{windowSize ? pctLabel : "—"}</strong>
                <span>used</span>
              </div>
            </div>
            <div className="ctx-hero-copy">
              <div className="ctx-hero-label">Context window</div>
              <div className="ctx-hero-value" title={`${exact(used)} / ${windowSize ? exact(windowSize) : "—"}`}>
                {formatTokens(used)}
                <span> / {windowSize ? formatTokens(windowSize) : "—"}</span>
              </div>
              <div className="ctx-hero-note">
                {remaining === null ? "Context window not reported" : `${formatTokens(remaining)} tokens left`}
              </div>
              <div className="ctx-hero-bar" aria-hidden="true">
                <span className={tone} style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>

          <div className="ctx-section">
            <div className="ctx-section-title">Tokens</div>
            <div className="ctx-metrics">
              <Metric label="Prompt" value={formatTokens(used)} title={`${exact(used)} prompt tokens`} />
              <Metric label="Completion" value={formatTokens(completion)} title={`${exact(completion)} completion tokens`} />
              <Metric label="Total" value={formatTokens(total)} title={`${exact(total)} total tokens`} />
              <Metric
                label="Remaining"
                value={remaining === null ? "—" : formatTokens(remaining)}
                title={remaining === null ? "Context window not reported" : `${exact(remaining)} tokens remaining`}
              />
            </div>
          </div>

          <div className="ctx-section">
            <div className="ctx-section-title">Session</div>
            <div className="ctx-rows">
              <Row label="Model" value={modelId || "Not selected"} mono title={modelId ?? undefined} />
              <Row label="Provider" value={providerName || "—"} />
              <Row label="Workspace" value={workspace || "—"} mono title={workspace || undefined} />
              <Row label="Conversation" value={`${messageCount} messages · ${toolCallCount} tool calls`} />
            </div>
          </div>

          <div className="ctx-foot">Usage reported by the provider. Updates live.</div>
        </div>
      )}
    </div>
  );
}
