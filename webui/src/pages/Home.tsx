import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.ts";
import type { Attachment, SettingsResponse } from "../lib/types.ts";
import { PromptBox } from "../components/PromptBox.tsx";
import { IconSettings } from "../components/Icons.tsx";

interface Props {
  settings: SettingsResponse | null;
  onOpenSettings: () => void;
  refreshSessions: () => void;
  refreshSettings: () => void;
}

const SUGGESTIONS = [
  "Refactor this repo and run the tests",
  "Find every TODO and summarize it",
  "Read a PDF folder and write a report",
  "Scan a QR code from an image",
];

export function Home({ settings, onOpenSettings, refreshSessions, refreshSettings }: Props) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [workspace, setWorkspace] = useState(settings?.settings.default_workspace ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentWorkspace = workspace || settings?.settings.default_workspace || "";

  const submit = async (value: string, attachments: Attachment[]) => {
    if (!value && attachments.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const { session } = await api.createSession({
        workspace: currentWorkspace,
        providerId: settings?.settings.default_provider ?? null,
        modelId: settings?.settings.default_model ?? null,
      });
      refreshSessions();
      navigate(`/chat/session=${session.id}`, { state: { draft: value, attachments } });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const modelLabel = settings?.settings.default_model ?? "Select model";

  return (
    <div className="home">
      <button className="icon-btn home-settings" onClick={onOpenSettings} title="Settings">
        <IconSettings size={16} />
      </button>
      <div className="home-inner">
        <div className="hero">
          <h1>What should Mythgram do?</h1>
          <p>An autonomous agent on your machine — reads, writes, edits and runs anything.</p>
        </div>

        <PromptBox
          value={text}
          onChange={setText}
          onSubmit={submit}
          busy={false}
          workspace={currentWorkspace}
          onWorkspaceChange={(path) => {
            setWorkspace(path);
            void api.setDefaultWorkspace(path).then(refreshSettings);
          }}
          modelLabel={modelLabel}
          onModelClick={onOpenSettings}
          uploadSession="unsorted"
          autoFocus
        />

        {error && <div className="error-box">{error}</div>}

        <div className="suggestions">
          {SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} className="suggestion" onClick={() => setText(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>

        <div className="prompt-hint">
          {busy ? "Starting session…" : "Enter to send · Shift+Enter for a new line"}
        </div>
      </div>
    </div>
  );
}
