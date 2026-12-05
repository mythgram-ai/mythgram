import { useEffect, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { SessionSummary } from "../lib/types.ts";
import { api } from "../lib/api.ts";
import { IconChat, IconHome, IconPlus, IconSettings, IconX } from "./Icons.tsx";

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
  const location = useLocation();
  const [chatsOpen, setChatsOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SessionSummary | null>(null);
  const [, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!chatsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChatsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chatsOpen]);

  const activeId = location.pathname.startsWith("/chat/session=")
    ? location.pathname.slice("/chat/session=".length).split("/")[0]
    : null;

  const requestDelete = (session: SessionSummary, event: MouseEvent) => {
    event.stopPropagation();
    setPendingDelete(session);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);
    await api.remove(id);
    refreshSessions();
    if (activeId === id) navigate("/");
  };

  return (
    <aside className="rail">
      <div className="rail-brand" title="Mythgram">
        <span className="brand-mark">M</span>
      </div>

      <button
        className={`rail-btn${location.pathname === "/" ? " active" : ""}`}
        data-label="New chat"
        aria-label="New chat"
        onClick={() => {
          setChatsOpen(false);
          onNewChat();
        }}
      >
        <IconHome size={16} />
      </button>
      <button
        className={`rail-btn${chatsOpen ? " active" : ""}`}
        data-label="Chats"
        aria-label="Chats"
        onClick={() => setChatsOpen((open) => !open)}
      >
        <IconChat size={16} />
      </button>

      <div className="rail-spacer" />

      <button
        className="rail-btn"
        data-label="Settings"
        aria-label="Settings"
        onClick={() => {
          setChatsOpen(false);
          onOpenSettings();
        }}
      >
        <IconSettings size={16} />
      </button>

      {chatsOpen && (
        <>
          <div className="rail-backdrop" onClick={() => setChatsOpen(false)} />
          <div className="chats-panel">
            <div className="chats-head">
              <span>Chats</span>
              <button className="icon-btn" onClick={() => setChatsOpen(false)} title="Close">
                <IconX size={14} />
              </button>
            </div>

            <button
              className="new-chat"
              onClick={() => {
                setChatsOpen(false);
                onNewChat();
              }}
            >
              <span className="new-chat-label">
                <IconPlus size={14} /> New chat
              </span>
              <span className="kbd">⌘K</span>
            </button>

            <div className="session-list">
              {sessions.length === 0 && <div className="empty">No chats yet</div>}
              {sessions.map((session) => (
                <button
                  key={session.id}
                  className={`session-item${activeId === session.id ? " active" : ""}`}
                  onClick={() => {
                    setChatsOpen(false);
                    navigate(`/chat/session=${session.id}`);
                  }}
                  title={session.title}
                >
                  <span className={`dot ${session.status}`} />
                  <span className="session-title">{session.title || "New chat"}</span>
                  <span className="session-time">{timeAgo(session.updatedAt)}</span>
                  <span className="session-del" onClick={(e) => requestDelete(session, e)} title="Delete">
                    ×
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {pendingDelete && (
        <div className="confirm-overlay" onClick={() => setPendingDelete(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">Delete chat?</div>
            <div className="confirm-text">“{pendingDelete.title || "New chat"}” will be permanently deleted.</div>
            <div className="confirm-actions">
              <button className="btn" onClick={() => setPendingDelete(null)}>
                Cancel
              </button>
              <button className="btn danger" onClick={() => void confirmDelete()}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
