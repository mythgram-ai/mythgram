import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractArchive } from "./tool.ts";
import { archiveFiles } from "../archive_files/tool.ts";

const ctx = (dir: string) => ({ workspace: dir, sessionId: "t", signal: new AbortController().signal, model: {} });

test("extract_archive extracts a tar.gz into a sibling folder", async () => {
  const dir = await mkdtemp(join(tmpdir(), "myth-"));
  const src = join(dir, "proj");
  await mkdir(src);
  await writeFile(join(src, "x.txt"), "x-ray");
  await archiveFiles.execute({ archive_name: "proj", archive_format: "tar.gz", output_directory: dir, source_directory: src }, ctx(dir));
  const res: any = await extractArchive.execute({ archive_path: join(dir, "proj.tar.gz"), password: null }, ctx(dir));
  assert.match(res.output, /Extracted/);
  assert.equal(await readFile(join(dir, "proj", "x.txt"), "utf8"), "x-ray");
  await rm(dir, { recursive: true, force: true });
});

test("extract_archive reports a missing archive", async () => {
  const dir = await mkdtemp(join(tmpdir(), "myth-"));
  const res: any = await extractArchive.execute({ archive_path: join(dir, "nope.zip"), password: null }, ctx(dir));
  assert.equal(res.isError, true);
  await rm(dir, { recursive: true, force: true });
});
