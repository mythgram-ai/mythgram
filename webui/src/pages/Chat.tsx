import { useEffect, useReducer, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api.ts";
import { SessionStream } from "../lib/stream.ts";
import type { Attachment, SettingsResponse } from "../lib/types.ts";
import { ContextDashboard } from "../components/ContextDashboard.tsx";
import { MessageList } from "../components/Messages.tsx";
import { PromptBox } from "../components/PromptBox.tsx";

interface Props {
  id: string;
  settings: SettingsResponse | null;
  onOpenSettings: () => void;
  refreshSessions: () => void;
  refreshSettings: () => void;
}

export function Chat({ id, settings, onOpenSettings, refreshSessions, refreshSettings }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const streamRef = useRef<SessionStream | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const stream = new SessionStream();
    streamRef.current = stream;
    const unsubscribe = stream.subscribe(bump);
    void stream.open(id);
    refreshSessions();
    return () => {
      unsubscribe();
      stream.dispose();
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const drafted = useRef(false);
  useEffect(() => {
    // StrictMode double-invokes effects, so the handoff must be one-shot.
    if (drafted.current) return;
    const draft = (location.state as { draft?: string; attachments?: Attachment[] } | null) ?? null;
    if (!draft?.draft && !draft?.attachments?.length) return;
    drafted.current = true;
    navigate(location.pathname, { replace: true, state: null });
    void (async () => {
      try {
        await api.sendMessage(id, draft.draft ?? "", draft.attachments ?? []);
        refreshSessions();
      } catch (err) {
        setError((err as Error).message);
        setText(draft.draft ?? "");
        onOpenSettings();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stream = streamRef.current;
  const busy = stream?.status === "running";
  const messages = stream?.messages ?? [];
  const streamingId = busy ? [...messages].reverse().find((m) => m.role === "assistant" && !m.done)?.id ?? null : null;
  const toolCallCount = messages.reduce((count, message) => count + (message.toolCalls?.length ?? 0), 0);

  const send = async (value: string, attachments: Attachment[]) => {
    if (!id) return;
    setError(null);
    try {
      await api.sendMessage(id, value, attachments);
      setText("");
      refreshSessions();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const abort = async () => {
    if (!id) return;
    await api.abort(id);
  };

  const retry = async () => {
    if (!id) return;
    setError(null);
    try {
      await api.retry(id);
      refreshSessions();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const changeWorkspace = async (path: string) => {
    if (!id) return;
    const res = await api.setWorkspace(id, path);
    await api.setDefaultWorkspace(path).catch(() => null);
    streamRef.current?.applySession(res.session);
    refreshSettings();
    bump();
  };

  const changeModel = async (providerId: string, modelId: string) => {
    if (!id) return;
    setError(null);
    try {
      await api.saveSettings({ default_provider: providerId, default_model: modelId });
      const res = await api.setSessionModel(id, providerId, modelId);
      streamRef.current?.applySession(res.session);
      refreshSettings();
      bump();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const providerId = stream?.providerId ?? settings?.settings.default_provider ?? null;
  const modelId = stream?.modelId ?? settings?.settings.default_model ?? null;
  const provider = settings?.providers.find((p) => p.id === providerId) ?? null;
  const providerName = provider?.name ?? null;

  return (
    <div className="main">
      <div className="topbar">
        <div className="topbar-title" title={stream?.title ?? ""}>
          {stream?.title || "New chat"}
        </div>
        <span className={`dot ${stream?.status ?? "idle"}`} />
        <div className="topbar-spacer" />
        <ContextDashboard
          key={id}
          used={stream?.usage.prompt ?? 0}
          completion={stream?.usage.completion ?? 0}
          total={stream?.usage.total ?? 0}
          contextWindow={stream?.contextWindow ?? null}
          modelId={modelId}
          providerName={providerName}
          workspace={stream?.workspace ?? settings?.settings.default_workspace ?? ""}
          messageCount={messages.length}
          toolCallCount={toolCallCount}
        />
      </div>

      <MessageList
        messages={messages}
        streamingId={streamingId}
        busy={Boolean(busy)}
        loading={stream?.loading ?? true}
        onRetry={() => void retry()}
      />

      {stream?.error && <div className="error-box" style={{ margin: "0 24px 12px" }}>{stream.error}</div>}

      <div className="composer">
        <div className="composer-inner">
          <PromptBox
            value={text}
            onChange={setText}
            onSubmit={send}
            busy={busy}
            onAbort={abort}
            workspace={stream?.workspace ?? settings?.settings.default_workspace ?? ""}
            onWorkspaceChange={changeWorkspace}
            providerId={providerId}
            providerName={providerName}
            provider={provider}
            modelId={modelId}
            onModelSelect={(nextProviderId, nextModelId) => void changeModel(nextProviderId, nextModelId)}
            onOpenSettings={onOpenSettings}
            uploadSession={id ?? "unsorted"}
            placeholder="Reply, steer, or give the agent a new task…"
          />
          {error && <div className="hint" style={{ paddingTop: 6 }}>{error}</div>}
        </div>
      </div>
    </div>
  );
}
