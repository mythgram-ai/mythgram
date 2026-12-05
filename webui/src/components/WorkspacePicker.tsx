import { useEffect, useState } from "react";
import { api } from "../lib/api.ts";
import type { DirListing } from "../lib/types.ts";
import { IconChevron, IconFolder, IconPlus } from "./Icons.tsx";

interface Props {
  current: string;
  onPick: (path: string) => void;
  onClose: () => void;
}

export function WorkspacePicker({ current, onPick, onClose }: Props) {
  const [listing, setListing] = useState<DirListing | null>(null);
  const [path, setPath] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError(null);
    api
      .dirs(path)
      .then((data) => {
        if (!cancelled) setListing(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const makeFolder = async () => {
    if (!listing || !folderName.trim()) return;
    try {
      const res = await api.mkdir(listing.path, folderName.trim());
      setFolderName("");
      setCreating(false);
      setPath(res.path);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const setDefault = async () => {
    if (!listing) return;
    await api.setDefaultWorkspace(listing.path);
    onPick(listing.path);
  };

  return (
    <div className="popover" onClick={(e) => e.stopPropagation()}>
      <div className="popover-head">
        <button className="icon-btn" disabled={!listing?.parent} onClick={() => listing?.parent && setPath(listing.parent)} title="Up">
          <IconChevron className="up" size={14} />
        </button>
        <div className="path" title={listing?.path ?? path}>
          {listing?.path ?? path}
        </div>
        <button className="icon-btn" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="dir-list">
        {error && <div className="empty">{error}</div>}
        {!error && !listing && <div className="empty">Loading…</div>}
        {listing?.dirs.length === 0 && <div className="empty">No subfolders</div>}
        {listing?.dirs.map((dir) => (
          <button key={dir.path} className="dir" onClick={() => setPath(dir.path)} title={dir.path}>
            <IconFolder size={14} />
            <span className="name">{dir.name}</span>
            <IconChevron size={12} />
          </button>
        ))}
      </div>

      {creating ? (
        <div className="row">
          <div className="field">
            <input
              autoFocus
              placeholder="New folder name"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void makeFolder();
                if (e.key === "Escape") setCreating(false);
              }}
            />
          </div>
          <button className="btn" onClick={makeFolder}>
            Create
          </button>
        </div>
      ) : (
        <div className="spread">
          <button className="btn" onClick={() => setCreating(true)}>
            <IconPlus size={13} /> New folder
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={setDefault} title="Set as the default workspace for new chats">
              Set default
            </button>
            <button className="btn primary" onClick={() => listing && onPick(listing.path)}>
              Use this folder
            </button>
          </div>
        </div>
      )}
      <div className="hint">Only folders are listed. The agent works with absolute paths.</div>
    </div>
  );
}
