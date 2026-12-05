import { useEffect, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { SessionSummary } from "../lib/types.ts";
import { api } from "../lib/api.ts";
import { IconHome, IconPlus, IconSettings, IconSidebar, IconX } from "./Icons.tsx";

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
  const [open, setOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SessionSummary | null>(null);
  const [, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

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

  const onRailClick = (event: MouseEvent<HTMLElement>) => {
    if (open) return;
    if ((event.target as HTMLElement).closest("button")) return;
    setOpen(true);
  };

  const goHome = () => {
    setOpen(false);
    onNewChat();
  };

  const openSettings = () => {
    setOpen(false);
    onOpenSettings();
  };

  return (
    <aside className={`rail${open ? " open" : ""}`} onClick={onRailClick}>
      <div className="rail-collapsed">
        <div className="rail-brand" title="Mythgram">
          <span className="brand-mark">M</span>
        </div>

        <button
          className={`rail-btn${location.pathname === "/" ? " active" : ""}`}
          data-label="New chat"
          aria-label="New chat"
          onClick={goHome}
        >
          <IconHome size={16} />
        </button>

        <div className="rail-spacer" />

        <button className="rail-btn" data-label="Open sidebar" aria-label="Open sidebar" onClick={() => setOpen(true)}>
          <IconSidebar size={16} />
        </button>
        <button className="rail-btn" data-label="Settings" aria-label="Settings" onClick={openSettings}>
          <IconSettings size={16} />
        </button>
      </div>

      <div className="rail-expanded">
        <div className="sidebar-head">
          <div className="sidebar-brand">
            <span className="brand-mark">M</span>
            <span>mythgram</span>
          </div>
          <button className="icon-btn" onClick={() => setOpen(false)} title="Close sidebar">
            <IconX size={14} />
          </button>
        </div>

        <button className="new-chat" onClick={goHome}>
          <span className="new-chat-label">
            <IconPlus size={14} /> New chat
          </span>
          <span className="kbd">⌘K</span>
        </button>

        <div className="sidebar-section">Chats</div>
        <div className="session-list">
          {sessions.length === 0 && <div className="empty">No chats yet</div>}
          {sessions.map((session) => (
            <div
              key={session.id}
              className={`session-item${activeId === session.id ? " active" : ""}`}
              onClick={() => {
                setOpen(false);
                navigate(`/chat/session=${session.id}`);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpen(false);
                  navigate(`/chat/session=${session.id}`);
                }
              }}
              role="button"
              tabIndex={0}
              title={session.title}
            >
              <span className={`dot ${session.status}`} />
              <span className="session-title">{session.title || "New chat"}</span>
              <span className="session-time">{timeAgo(session.updatedAt)}</span>
              <span
                className="session-del"
                role="button"
                tabIndex={0}
                onClick={(e) => requestDelete(session, e)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    setPendingDelete(session);
                  }
                }}
                title="Delete"
              >
                ×
              </span>
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <button className="sidebar-action" onClick={() => setOpen(false)}>
            <IconSidebar size={16} /> Collapse sidebar
          </button>
          <button className="sidebar-action" onClick={openSettings}>
            <IconSettings size={16} /> Settings
          </button>
        </div>
      </div>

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
