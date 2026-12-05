import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { SessionSummary } from "../lib/types.ts";
import { api } from "../lib/api.ts";
import { IconPlus, IconSettings } from "./Icons.tsx";

interface Props {
  sessions: SessionSummary[];
  onNewChat: () => void;
  onOpenSettings: () => void;
  refreshSessions: () => void;
}

function timeAgo(ts: number): string {
  const seconds = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function Sidebar({ sessions, onNewChat, onOpenSettings, refreshSessions }: Props) {
  const navigate = useNavigate();
  const params = useParams();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const activeId = params.id;

  const remove = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (!confirm("Delete this chat? This cannot be undone.")) return;
    await api.remove(id);
    refreshSessions();
    if (activeId === id) navigate("/");
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">M</span>
        mythgram
      </div>

      <div className="sidebar-actions">
        <button className="new-chat" onClick={onNewChat}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <IconPlus size={15} /> New chat
          </span>
          <span className="kbd">⌘K</span>
        </button>
      </div>

      <div className="sidebar-section">Chats</div>
      <div className="session-list">
        {sessions.length === 0 && <div className="empty" style={{ padding: "8px 10px" }}>No chats yet</div>}
        {sessions.map((session) => (
          <button
            key={session.id}
            className={`session-item${activeId === session.id ? " active" : ""}`}
            onClick={() => navigate(`/chat/session=${session.id}`)}
            title={session.title}
          >
            <span className={`dot ${session.status}`} />
            <span className="session-title">{session.title || "New chat"}</span>
            <span style={{ fontSize: 10.5, color: "#4a4a4a" }}>{timeAgo(session.updatedAt)}</span>
            <span className="session-del" onClick={(e) => remove(session.id, e)} title="Delete">
              ×
            </span>
          </button>
        ))}
      </div>

      <div className="sidebar-footer">
        <button className="footer-btn" onClick={onOpenSettings}>
          <IconSettings size={15} /> Settings
        </button>
      </div>
      <span style={{ display: "none" }}>{now}</span>
    </aside>
  );
}
