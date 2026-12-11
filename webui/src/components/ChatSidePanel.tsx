import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useResizable, SIDEBAR_WIDTH_DEFAULTS, SIDEBAR_WIDTH_KEYS } from "../lib/useResizable.ts";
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
import type { SessionAssetIds } from "../lib/sessionAssets.ts";
import type { Artifact, Design, SlideProject } from "../lib/types.ts";
import { ArtifactPreview, ArtifactTypeIcon } from "./ArtifactPreview.tsx";
import { DesignCanvas } from "./DesignCanvas.tsx";
import { FileBrowser } from "./FileBrowser.tsx";
import { SlideViewer } from "./SlideViewer.tsx";
import { TerminalPanel } from "./TerminalPanel.tsx";

export type PanelTab = "files" | "artifacts" | "slides" | "design" | "terminal";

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

function ArtifactRows({
  artifacts,
  onSelect,
}: {
  artifacts: Artifact[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className="artifact-list">
      {artifacts.map((artifact) => (
        <button
          key={artifact.id}
          type="button"
          className="artifact-item"
          onClick={() => onSelect(artifact.id)}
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
  );
}

function ArtifactsPanel({
  onOpenPage,
  onFocusChange,
  focus,
  sessionArtifactIds,
}: {
  onOpenPage: () => void;
  onFocusChange?: (presenting: boolean) => void;
  focus?: { id: string; nonce: number } | null;
  sessionArtifactIds: string[];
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

  const sessionIds = new Set(sessionArtifactIds);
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
  const chatArtifacts = filtered.filter((artifact) => sessionIds.has(artifact.id));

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
      ) : artifacts.length === 0 ? (
        <div className="asset-empty">No artifacts yet. Ask the agent to save one with save_artifacts.</div>
      ) : filtered.length === 0 ? (
        <div className="asset-empty">No artifacts match your search.</div>
      ) : (
        <>
          <section className="asset-section">
            <div className="asset-section-head">
              <span>In this chat</span>
              <span className="artifact-count">{chatArtifacts.length}</span>
            </div>
            {chatArtifacts.length ? (
              <ArtifactRows artifacts={chatArtifacts} onSelect={setSelectedId} />
            ) : (
              <div className="asset-section-empty">
                {query ? "No artifacts from this chat match your search." : "No artifacts saved in this chat yet."}
              </div>
            )}
          </section>
          <section className="asset-section">
            <div className="asset-section-head">
              <span>All artifacts</span>
              <span className="artifact-count">{filtered.length}</span>
            </div>
            <ArtifactRows artifacts={filtered} onSelect={setSelectedId} />
          </section>
        </>
      )}
    </div>
  );
}

function SlidesPanel({
  onOpenPage,
  focus,
  onFocusChange,
  sessionProjectIds,
}: {
  onOpenPage: () => void;
  focus?: { id: string; nonce: number } | null;
  onFocusChange?: (presenting: boolean) => void;
  sessionProjectIds: string[];
}) {
  const [projects, setProjects] = useState<SlideProject[]>([]);
  const [query, setQuery] = useState("");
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
  const sessionIds = new Set(sessionProjectIds);
  const chatProjects = projects.filter((value) => sessionIds.has(value.id));
  const filtered = chatProjects.filter((value) => {
    const term = query.trim().toLowerCase();
    if (!term) return true;
    return (
      value.name.toLowerCase().includes(term) ||
      value.description.toLowerCase().includes(term) ||
      value.slides.some((slide) => slide.title.toLowerCase().includes(term) || slide.filename.toLowerCase().includes(term))
    );
  });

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
        <span className="artifact-count">{chatProjects.length}</span>
        <button className="icon-btn" onClick={load} title="Refresh slides"><RefreshCw size={14} /></button>
        <button className="icon-btn" onClick={onOpenPage} title="Open slides page"><Presentation size={14} /></button>
      </div>
      <div className="search panel-search">
        <Search size={14} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search slides…" />
        {query && (
          <button className="icon-btn" onClick={() => setQuery("")} title="Clear search"><X size={12} /></button>
        )}
      </div>
      {loading ? (
        <PanelLoading label="Loading slide projects…" />
      ) : error ? (
        <div className="error-box asset-error">{error}</div>
      ) : chatProjects.length === 0 ? (
        <div className="asset-empty">No slide projects from this chat yet. Ask the agent to build slides and call organize_slides.</div>
      ) : filtered.length === 0 ? (
        <div className="asset-empty">No slides match your search.</div>
      ) : (
        <div className="artifact-list">
          {filtered.map((value) => (
            <button
              key={value.id}
              type="button"
              className="artifact-item slide-panel-item"
              onClick={() => setSelected(value.id === selected ? null : value.id)}
            >
              <span className="artifact-item-icon" aria-hidden="true">
                <Presentation size={15} />
              </span>
              <span className="artifact-item-copy">
                <span className="artifact-item-title">{value.name}</span>
                <span className="artifact-item-desc">
                  {value.description || `${value.slides.length} slide${value.slides.length === 1 ? "" : "s"} · Updated ${new Date(value.updatedAt).toLocaleDateString()}`}
                </span>
              </span>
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
  sessionDesignIds,
}: {
  onOpenPage: () => void;
  focus?: { id: string; nonce: number } | null;
  sessionDesignIds: string[];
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

  const sessionIds = new Set(sessionDesignIds);
  const chatDesigns = designs.filter((design) => sessionIds.has(design.id));
  const focusedDesign = focus?.id ? designs.find((design) => design.id === focus.id) ?? null : null;
  const visibleDesigns =
    focusedDesign && !chatDesigns.some((design) => design.id === focusedDesign.id)
      ? [...chatDesigns, focusedDesign]
      : chatDesigns;

  return (
    <div className="panel-stack design-panel-stack">
      <div className="panel-toolbar">
        <span className="panel-toolbar-label">Designs</span>
        <span className="artifact-count">{chatDesigns.length}</span>
        <button className="icon-btn" onClick={load} title="Refresh designs"><RefreshCw size={14} /></button>
        <button className="icon-btn" onClick={onOpenPage} title="Open design page"><Palette size={14} /></button>
      </div>
      {loading ? (
        <PanelLoading label="Loading designs…" />
      ) : error ? (
        <div className="error-box asset-error">{error}</div>
      ) : visibleDesigns.length === 0 ? (
        <div className="asset-empty">No designs from this chat yet. Ask the agent to create an HTML design and call present_design.</div>
      ) : (
        <DesignCanvas designs={visibleDesigns} selectedId={selected} onSelect={setSelected} focus={focus} />
      )}
    </div>
  );
}

interface Props {
  open: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onToggle: () => void;
  sessionId: string;
  workspace: string;
  slideFocus?: { id: string; nonce: number } | null;
  designFocus?: { id: string; nonce: number } | null;
  artifactFocus?: { id: string; nonce: number } | null;
  sessionAssets?: SessionAssetIds;
}

const EMPTY_SESSION_ASSETS: SessionAssetIds = { artifactIds: [], slideProjectIds: [], designIds: [] };

export function ChatSidePanel({
  open,
  tab,
  onTab,
  onToggle,
  sessionId,
  workspace,
  slideFocus,
  designFocus,
  artifactFocus,
  sessionAssets = EMPTY_SESSION_ASSETS,
}: Props) {
  const navigate = useNavigate();
  const [showingMenu, setShowingMenu] = useState(false);
  const [slidesPresenting, setSlidesPresenting] = useState(false);
  const [artifactsPresenting, setArtifactsPresenting] = useState(false);
  const wasOpen = useRef(open);
  const openToContent = useRef(false);
  const presenting =
    (tab === "slides" && slidesPresenting) || (tab === "artifacts" && artifactsPresenting);
  const active = PANEL_TABS.find((value) => value.id === tab) ?? PANEL_TABS[0];
  const menuResize = useResizable({
    storageKey: SIDEBAR_WIDTH_KEYS.panelMenu,
    defaultWidth: SIDEBAR_WIDTH_DEFAULTS.panelMenu,
    minWidth: 260,
    maxWidth: 520,
    edge: "right",
    label: "Resize panel",
  });
  const fullResize = useResizable({
    storageKey: SIDEBAR_WIDTH_KEYS.panelFull,
    defaultWidth: SIDEBAR_WIDTH_DEFAULTS.panelFull,
    minWidth: 360,
    maxWidth: 1100,
    edge: "right",
    label: "Resize panel",
  });
  const panelResize = showingMenu ? menuResize : fullResize;

  useEffect(() => {
    if (!open) {
      setSlidesPresenting(false);
      setArtifactsPresenting(false);
    }
  }, [open]);

  useEffect(() => {
    if (!wasOpen.current && open) {
      const focused = Boolean(slideFocus?.id || artifactFocus?.id || designFocus?.id);
      setShowingMenu(!focused && !openToContent.current);
      openToContent.current = false;
    }
    wasOpen.current = open;
  }, [open, slideFocus?.id, artifactFocus?.id, designFocus?.id]);

  useEffect(() => {
    if (slideFocus?.id || artifactFocus?.id || designFocus?.id) setShowingMenu(false);
  }, [slideFocus?.nonce, artifactFocus?.nonce, designFocus?.nonce]);

  const handleTab = (next: PanelTab) => {
    if (!open) openToContent.current = true;
    setShowingMenu(false);
    if (next !== "slides") setSlidesPresenting(false);
    if (next !== "artifacts") setArtifactsPresenting(false);
    onTab(next);
  };

  const handleToggle = () => {
    setShowingMenu(false);
    setSlidesPresenting(false);
    setArtifactsPresenting(false);
    onToggle();
  };

  const openMenu = () => {
    setShowingMenu(true);
    setSlidesPresenting(false);
    setArtifactsPresenting(false);
    onToggle();
  };

  if (!open) {
    return (
      <div className="panel-rail" aria-label="Workspace panel">
        <button className="rail-btn" data-label="Open panel" aria-label="Open panel" onClick={openMenu}>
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
    <aside
      className={`side-panel${showingMenu ? " menu" : " full"}${presenting ? " presenting" : ""}${panelResize.resizing ? " resizing" : ""}`}
      aria-label="Workspace panel"
      style={panelResize.custom ? { width: panelResize.width, minWidth: 0 } : undefined}
    >
      <div className="resize-handle left" {...panelResize.handleProps} />
      {showingMenu ? (
        <>
          <div className="side-panel-head">
            <span className="side-panel-title">Workspace</span>
            <button className="icon-btn" onClick={handleToggle} title="Close panel" aria-label="Close panel">
              <PanelRightClose size={16} />
            </button>
          </div>
          <div className="side-panel-menu">
            {PANEL_TABS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="side-panel-menu-item"
                  onClick={() => handleTab(item.id)}
                >
                  <span className="side-panel-menu-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span>{item.label}</span>
                  <ChevronLeft size={15} className="side-panel-menu-arrow" />
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {!presenting && (
            <div className="side-panel-head">
              <button
                className="icon-btn side-panel-back"
                onClick={() => setShowingMenu(true)}
                title="Back to panel menu"
                aria-label="Back to panel menu"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="side-panel-title">{active.label}</span>
              <button className="icon-btn" onClick={handleToggle} title="Close panel" aria-label="Close panel">
                <PanelRightClose size={16} />
              </button>
            </div>
          )}
          <div className={`side-panel-body${presenting ? " presenting" : ""}${tab === "terminal" ? " terminal-body" : ""}`}>
            {tab === "files" && <FileBrowser root={workspace} />}
            {tab === "terminal" && <TerminalPanel sessionId={sessionId} workspace={workspace} />}
            {tab === "artifacts" && (
              <ArtifactsPanel
                onOpenPage={() => navigate("/artifacts")}
                onFocusChange={setArtifactsPresenting}
                focus={artifactFocus}
                sessionArtifactIds={sessionAssets.artifactIds}
              />
            )}
            {tab === "slides" && (
              <SlidesPanel
                onOpenPage={() => navigate("/slides")}
                focus={slideFocus}
                onFocusChange={setSlidesPresenting}
                sessionProjectIds={sessionAssets.slideProjectIds}
              />
            )}
            {tab === "design" && (
              <DesignPanel
                onOpenPage={() => navigate("/designs")}
                focus={designFocus}
                sessionDesignIds={sessionAssets.designIds}
              />
            )}
          </div>
        </>
      )}
    </aside>
  );
}
