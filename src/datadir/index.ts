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
  artifacts: join(DATA_DIR, "artifacts"),
  artifactsFile: join(DATA_DIR, "artifacts", "artifacts.json"),
  slides: join(DATA_DIR, "slides"),
  slidesFile: join(DATA_DIR, "slides", "slides.json"),
  designs: join(DATA_DIR, "designs"),
  designsFile: join(DATA_DIR, "designs", "designs.json"),
  subAgents: join(DATA_DIR, "sub-agent"),
  subAgentsFile: join(DATA_DIR, "sub-agent", "sub-agent.json"),
  subAgentsOutput: join(DATA_DIR, "sub-agent", "output"),
  customAgents: join(DATA_DIR, "custom-agent"),
  customAgentsFile: join(DATA_DIR, "custom-agent", "custom-agent.json"),
  databaseFile: join(DATA_DIR, "db", "mythgram.sqlite"),
  defaultWorkspace: ROOT,
};

export function ensureDatadir(): void {
  for (const dir of [
    DATA_DIR,
    datadir.db,
    datadir.uploads,
    datadir.cache,
    datadir.logs,
    datadir.skills,
    datadir.artifacts,
    datadir.slides,
    datadir.designs,
    datadir.subAgents,
    datadir.subAgentsOutput,
    datadir.customAgents,
  ]) {
    mkdirSync(dir, { recursive: true });
  }
}
