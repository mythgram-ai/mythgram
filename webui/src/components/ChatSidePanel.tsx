import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Boxes,
  ChevronLeft,
  FolderTree,
  Loader2,
  Palette,
  PanelRightClose,
  Presentation,
  RefreshCw,
  Search,
  SquareTerminal,
  X,
} from "lucide-react";
import { api } from "../lib/api.ts";
import { connectGlobal } from "../lib/ws.ts";
import type { Artifact, Design, SlideProject } from "../lib/types.ts";
import { ArtifactPreview, ArtifactTypeIcon } from "./ArtifactPreview.tsx";
import { DesignCanvas } from "./DesignCanvas.tsx";
import { FileBrowser } from "./FileBrowser.tsx";
import { SlideViewer } from "./SlideViewer.tsx";
import { TerminalView } from "./TerminalView.tsx";

export type PanelTab = "files" | "terminal" | "artifacts" | "slides" | "design";

export const PANEL_TABS: { id: PanelTab; label: string; icon: typeof FolderTree }[] = [
  { id: "files", label: "Files", icon: FolderTree },
  { id: "terminal", label: "Terminal", icon: SquareTerminal },
  { id: "artifacts", label: "Artifacts", icon: Boxes },
  { id: "slides", label: "Slides", icon: Presentation },
  { id: "design", label: "Design", icon: Palette },
];

function useAssetsRefresh(asset: "artifacts" | "slides" | "designs", refresh: () => void) {
  useEffect(() => {
    return connectGlobal((event) => {
      if (event.type === "assets" && event.asset === asset) refresh();
    });
  }, [asset, refresh]);
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="asset-loading">
      <Loader2 size={16} className="spin" /> {label}
    </div>
  );
}

function ArtifactsPanel({
  onOpenPage,
  onFocusChange,
  focus,
}: {
  onOpenPage: () => void;
  onFocusChange?: (presenting: boolean) => void;
  focus?: { id: string; nonce: number } | null;
}) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(focus?.id ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    api
      .artifacts()
      .then((res) => setArtifacts(res.artifacts))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);
  useAssetsRefresh("artifacts", load);

  useEffect(() => {
    if (!focus?.id) return;
    setSelectedId(focus.id);
    setQuery("");
  }, [focus]);

  const selected = artifacts.find((artifact) => artifact.id === selectedId) ?? null;
  const opening = Boolean(focus?.id && selectedId === focus.id && !selected && !error);
  const presenting = Boolean(selected) || opening;

  useEffect(() => {
    if (!loading && selectedId && !selected) setSelectedId(null);
  }, [loading, selectedId, selected]);

  useEffect(() => {
    onFocusChange?.(presenting);
  }, [onFocusChange, presenting]);

  if (opening) {
    return (
      <div className="asset-loading artifact-opening">
        <Loader2 size={16} className="spin" /> Opening artifact…
      </div>
    );
  }

  if (selected) {
    return (
      <ArtifactPreview
        artifactId={selected.id}
        initial={selected}
        full
        onClose={() => {
          setSelectedId(null);
          onFocusChange?.(false);
        }}
      />
    );
  }

  const filtered = artifacts.filter((artifact) => {
    const value = query.trim().toLowerCase();
    if (!value) return true;
    return (
      artifact.title.toLowerCase().includes(value) ||
      artifact.description.toLowerCase().includes(value) ||
      artifact.type.toLowerCase().includes(value) ||
      artifact.filename.toLowerCase().includes(value)
    );
  });

  return (
    <div className="panel-stack artifact-panel">
      <div className="panel-toolbar">
        <span className="panel-toolbar-label">Artifacts</span>
        <span className="artifact-count">{artifacts.length}</span>
        <button className="icon-btn" onClick={load} title="Refresh artifacts"><RefreshCw size={14} /></button>
        <button className="icon-btn" onClick={onOpenPage} title="Open artifacts page"><Boxes size={14} /></button>
      </div>
      <div className="search panel-search">
        <Search size={14} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search artifacts…" />
        {query && (
          <button className="icon-btn" onClick={() => setQuery("")} title="Clear search"><X size={12} /></button>
        )}
      </div>
      {loading ? (
        <PanelLoading label="Loading artifacts…" />
      ) : error ? (
        <div className="error-box asset-error">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="asset-empty">
          {artifacts.length ? "No artifacts match your search." : "No artifacts yet. Ask the agent to save one with save_artifacts."}
        </div>
      ) : (
        <div className="artifact-list">
          {filtered.map((artifact) => (
            <button
              key={artifact.id}
              type="button"
              className="artifact-item"
              onClick={() => setSelectedId(artifact.id)}
              title={artifact.description || artifact.filename}
            >
              <span className="artifact-item-icon" aria-hidden="true">
                <ArtifactTypeIcon type={artifact.type} size={15} />
              </span>
              <span className="artifact-item-copy">
                <span className="artifact-item-title">{artifact.title}</span>
                <span className="artifact-item-desc">{artifact.description || artifact.filename}</span>
              </span>
              <span className="asset-badge">{artifact.type}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SlidesPanel({
  onOpenPage,
  focus,
  onFocusChange,
}: {
  onOpenPage: () => void;
  focus?: { id: string; nonce: number } | null;
  onFocusChange?: (presenting: boolean) => void;
}) {
  const [projects, setProjects] = useState<SlideProject[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (focus?.id) setSelected(focus.id);
  }, [focus]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .slides()
      .then((res) => setProjects(res.projects))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);
  useAssetsRefresh("slides", load);

  const project = projects.find((value) => value.id === selected) ?? null;

  useEffect(() => {
    if (selected && !project) setSelected(null);
  }, [project, selected]);

  useEffect(() => {
    onFocusChange?.(Boolean(project));
  }, [onFocusChange, project]);

  if (project) {
    return (
      <SlideViewer
        project={project}
        compact
        presenting
        onClose={() => {
          setSelected(null);
          onFocusChange?.(false);
        }}
      />
    );
  }

  return (
    <div className="panel-stack">
      <div className="panel-toolbar">
        <span className="panel-toolbar-label">Slides</span>
        <button className="icon-btn" onClick={load} title="Refresh slides"><RefreshCw size={14} /></button>
        <button className="icon-btn" onClick={onOpenPage} title="Open slides page"><Presentation size={14} /></button>
      </div>
      {loading ? (
        <PanelLoading label="Loading slide projects…" />
      ) : error ? (
        <div className="error-box asset-error">{error}</div>
      ) : projects.length === 0 ? (
        <div className="asset-empty">No slide projects yet. Ask the agent to build slides and call organize_slides.</div>
      ) : (
        <div className="panel-list">
          {projects.map((value) => (
            <button
              key={value.id}
              type="button"
              className={`panel-list-item${selected === value.id ? " active" : ""}`}
              onClick={() => setSelected(value.id === selected ? null : value.id)}
            >
              <Presentation size={14} />
              <span className="panel-list-title">{value.name}</span>
              <span className="asset-badge">{value.slides.length}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DesignPanel({
  onOpenPage,
  focus,
}: {
  onOpenPage: () => void;
  focus?: { id: string; nonce: number } | null;
}) {
  const [designs, setDesigns] = useState<Design[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (focus?.id) setSelected(focus.id);
  }, [focus]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .designs()
      .then((res) => setDesigns(res.designs))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);
  useAssetsRefresh("designs", load);

  useEffect(() => {
    if (selected && !designs.some((design) => design.id === selected)) setSelected(null);
  }, [designs, selected]);

  return (
    <div className="panel-stack design-panel-stack">
      <div className="panel-toolbar">
        <span className="panel-toolbar-label">Designs</span>
        <button className="icon-btn" onClick={load} title="Refresh designs"><RefreshCw size={14} /></button>
        <button className="icon-btn" onClick={onOpenPage} title="Open design page"><Palette size={14} /></button>
      </div>
      {loading ? (
        <PanelLoading label="Loading designs…" />
      ) : error ? (
        <div className="error-box asset-error">{error}</div>
      ) : designs.length === 0 ? (
        <div className="asset-empty">No designs yet. Ask the agent to create an HTML design and call present_design.</div>
      ) : (
        <DesignCanvas designs={designs} selectedId={selected} onSelect={setSelected} focus={focus} />
      )}
    </div>
  );
}

interface Props {
  open: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onToggle: () => void;
  workspace: string;
  slideFocus?: { id: string; nonce: number } | null;
  designFocus?: { id: string; nonce: number } | null;
  artifactFocus?: { id: string; nonce: number } | null;
}

export function ChatSidePanel({ open, tab, onTab, onToggle, workspace, slideFocus, designFocus, artifactFocus }: Props) {
  const navigate = useNavigate();
  const [slidesPresenting, setSlidesPresenting] = useState(false);
  const [artifactsPresenting, setArtifactsPresenting] = useState(false);
  const presenting =
    (tab === "slides" && slidesPresenting) || (tab === "artifacts" && artifactsPresenting);
  const active = PANEL_TABS.find((value) => value.id === tab) ?? PANEL_TABS[0];

  useEffect(() => {
    if (!open) {
      setSlidesPresenting(false);
      setArtifactsPresenting(false);
    }
  }, [open]);

  const handleTab = (next: PanelTab) => {
    if (next !== "slides") setSlidesPresenting(false);
    if (next !== "artifacts") setArtifactsPresenting(false);
    onTab(next);
  };

  const handleToggle = () => {
    setSlidesPresenting(false);
    setArtifactsPresenting(false);
    onToggle();
  };

  if (!open) {
    return (
      <div className="panel-rail" aria-label="Workspace panel">
        <button className="rail-btn" data-label="Open panel" aria-label="Open panel" onClick={handleToggle}>
          <ChevronLeft size={18} />
        </button>
        <div className="panel-rail-divider" />
        {PANEL_TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className="rail-btn"
              data-label={item.label}
              aria-label={item.label}
              onClick={() => handleTab(item.id)}
            >
              <Icon size={18} />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside className={`side-panel${presenting ? " presenting" : ""}`} aria-label="Workspace panel">
      {!presenting && (
        <div className="side-panel-head">
          <span className="side-panel-title">{active.label}</span>
          <button className="icon-btn" onClick={handleToggle} title="Close panel" aria-label="Close panel">
            <PanelRightClose size={16} />
          </button>
        </div>
      )}
      {!presenting && (
        <div className="side-panel-tabs" role="tablist">
          {PANEL_TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                className={`side-panel-tab${tab === item.id ? " active" : ""}`}
                onClick={() => handleTab(item.id)}
                title={item.label}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className={`side-panel-body${presenting ? " presenting" : ""}`}>
        {tab === "files" && <FileBrowser root={workspace} />}
        {tab === "terminal" && <TerminalView cwd={workspace} />}
        {tab === "artifacts" && (
          <ArtifactsPanel
            onOpenPage={() => navigate("/artifacts")}
            onFocusChange={setArtifactsPresenting}
            focus={artifactFocus}
          />
        )}
        {tab === "slides" && (
          <SlidesPanel
            onOpenPage={() => navigate("/slides")}
            focus={slideFocus}
            onFocusChange={setSlidesPresenting}
          />
        )}
        {tab === "design" && <DesignPanel onOpenPage={() => navigate("/designs")} focus={designFocus} />}
      </div>
    </aside>
  );
}
