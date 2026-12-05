import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api } from "./lib/api.ts";
import { connectGlobal, type GlobalWsEvent } from "./lib/ws.ts";
import type { SessionSummary, SettingsResponse } from "./lib/types.ts";
import { Sidebar } from "./components/Sidebar.tsx";
import { SettingsModal } from "./components/SettingsModal.tsx";
import { Home } from "./pages/Home.tsx";
import { Chat } from "./pages/Chat.tsx";

function ChatRoute(props: Omit<React.ComponentProps<typeof Chat>, "id">) {
  const location = useLocation();
  const raw = location.pathname.replace(/^\/chat\/?/, "");
  const id = raw.startsWith("session=") ? raw.slice("session=".length).split("/")[0] : "";
  if (!id) return <Navigate to="/" replace />;
  return <Chat id={id} {...props} />;
}

function Shell() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const navigate = useNavigate();

  const refreshSessions = useCallback(() => {
    api
      .sessions()
      .then((res) => setSessions(res.sessions))
      .catch(() => {});
  }, []);

  const refreshSettings = useCallback(() => {
    api
      .settings()
      .then(setSettings)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshSessions();
    refreshSettings();
  }, [refreshSessions, refreshSettings]);

  useEffect(() => {
    const disconnect = connectGlobal((event: GlobalWsEvent) => {
      if (event.type === "sessions" && event.sessions) {
        setSessions(event.sessions as SessionSummary[]);
        return;
      }
      if (event.type === "session_status" && event.sessionId) {
        setSessions((prev) => prev.map((s) => (s.id === event.sessionId ? { ...s, status: (event.status as SessionSummary["status"]) ?? s.status } : s)));
        return;
      }
      if (event.type === "title" && event.sessionId && event.title) {
        setSessions((prev) => prev.map((s) => (s.id === event.sessionId ? { ...s, title: event.title! } : s)));
        return;
      }
      if (event.type === "session_created" || event.type === "session_deleted") refreshSessions();
    });
    return disconnect;
  }, [refreshSessions]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("/");
      }
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  return (
    <div className="app">
      <Sidebar
        sessions={sessions}
        settings={settings}
        onNewChat={() => navigate("/")}
        onOpenSettings={() => setSettingsOpen(true)}
        refreshSessions={refreshSessions}
        refreshSettings={refreshSettings}
      />

      <Routes>
        <Route
          path="/"
          element={<Home settings={settings} onOpenSettings={() => setSettingsOpen(true)} refreshSessions={refreshSessions} refreshSettings={refreshSettings} />}
        />
        <Route
          path="/chat/*"
          element={<ChatRoute settings={settings} onOpenSettings={() => setSettingsOpen(true)} refreshSessions={refreshSessions} refreshSettings={refreshSettings} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onChanged={() => {
            refreshSettings();
            refreshSessions();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  );
}
