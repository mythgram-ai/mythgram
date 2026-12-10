import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Mythgram datadir. Created next to where the user started the application:
 *   <cwd>/.mythgram/{db,uploads,skills,cache,logs}
 * MYTHGRAM_ROOT overrides the root (useful when the launcher runs from another folder).
 */
const ROOT = resolve(process.env.MYTHGRAM_ROOT ?? process.cwd());
const DATA_DIR = join(ROOT, ".mythgram");

export const datadir = {
  root: ROOT,
  path: DATA_DIR,
  db: join(DATA_DIR, "db"),
  uploads: join(DATA_DIR, "uploads"),
  cache: join(DATA_DIR, "cache"),
  logs: join(DATA_DIR, "logs"),
  skills: join(DATA_DIR, "skills"),
  skillsFile: join(DATA_DIR, "skills", "skills.json"),
  databaseFile: join(DATA_DIR, "db", "mythgram.sqlite"),
  defaultWorkspace: ROOT,
};

export function ensureDatadir(): void {
  for (const dir of [DATA_DIR, datadir.db, datadir.uploads, datadir.cache, datadir.logs, datadir.skills]) {
    mkdirSync(dir, { recursive: true });
  }
}
