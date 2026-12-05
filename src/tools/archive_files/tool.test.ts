import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archiveFiles } from "./tool.ts";
import { extractArchive } from "../extract_archive/tool.ts";

const ctx = (dir: string) => ({ workspace: dir, sessionId: "t", signal: new AbortController().signal, model: {} });

test("archive_files zips a directory and extract_archive restores it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "myth-"));
  const src = join(dir, "docs");
  await mkdir(src);
  await writeFile(join(src, "a.txt"), "alpha");
  const out = join(dir, "out");
  const made: any = await archiveFiles.execute({ archive_name: "bundle", archive_format: "zip", output_directory: out, source_directory: src }, ctx(dir));
  assert.match(made.output, /Created archive/);
  const archive = join(out, "bundle.zip");
  assert.ok(await stat(archive));
  const ex: any = await extractArchive.execute({ archive_path: archive, password: null }, ctx(dir));
  assert.match(ex.output, /Extracted/);
  const dest = join(out, "bundle");
  assert.equal(await (await import("node:fs/promises")).readFile(join(dest, "a.txt"), "utf8"), "alpha");
  await rm(dir, { recursive: true, force: true });
});

test("archive_files creates tar.gz from explicit file paths", async () => {
  const dir = await mkdtemp(join(tmpdir(), "myth-"));
  const f = join(dir, "one.txt");
  await writeFile(f, "1");
  const res: any = await archiveFiles.execute({ archive_name: "files", archive_format: "tar.gz", output_directory: dir, file_paths: [f] }, ctx(dir));
  assert.match(res.output, /files\.tar\.gz/);
  await rm(dir, { recursive: true, force: true });
});

test("archive_files requires exactly one source", async () => {
  const dir = await mkdtemp(join(tmpdir(), "myth-"));
  const res: any = await archiveFiles.execute({ archive_name: "x", archive_format: "zip", output_directory: dir }, ctx(dir));
  assert.equal(res.isError, true);
  await rm(dir, { recursive: true, force: true });
});
