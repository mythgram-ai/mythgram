import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { z } from "zod";
import { TarArchive, ZipArchive } from "archiver";
import { defineTool, fail, ok } from "../types.ts";
import { requireAbsolute, humanBytes } from "../../util/fs.ts";

const FORMATS = ["zip", "tar", "tar.gz", "tar.bz2", "tar.xz", "tar.lz4", "tar.zst", "7z"] as const;

export const schema = z.object({
  archive_name: z.string().min(1).describe("Archive file name without extension, e.g. 'backup_2026'."),
  archive_format: z.enum(FORMATS).describe("Archive format to create."),
  output_directory: z.string().min(1).describe("Absolute directory where the archive will be saved."),
  source_directory: z.string().optional().describe("Absolute path of a directory to archive recursively. Use this or file_paths, not both."),
  file_paths: z.array(z.string().min(1)).optional().describe("Absolute file paths to include. Use this or source_directory, not both."),
  password: z.string().optional().describe("Optional password (zip via system zip, 7z via system 7z)."),
  overwrite: z.boolean().optional().describe("Overwrite an existing archive with the same path. Default: false."),
});

function run(cmd: string, args: string[], cwd?: string): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (err) => resolve({ code: -1, stderr: err.message }));
    child.on("close", (code) => resolve({ code: code ?? 0, stderr }));
  });
}

export const archiveFiles = defineTool({
  name: "archive_files",
  description:
    "Create an archive from a directory or a list of absolute file paths. Choose name and format, an absolute output directory, and an optional password where the format supports it. Provide exactly one source: source_directory or file_paths. Returns the archive path and size.",
  schema,
  async execute(args) {
    const outDir = requireAbsolute(args.output_directory, "output_directory");
    const hasDir = Boolean(args.source_directory);
    const hasFiles = Boolean(args.file_paths?.length);
    if (hasDir === hasFiles) return fail("Provide exactly one of source_directory or file_paths.");

    if (args.source_directory) requireAbsolute(args.source_directory, "source_directory");
    for (const f of args.file_paths ?? []) requireAbsolute(f, "file_paths[]");

    const srcDir = args.source_directory ? requireAbsolute(args.source_directory, "source_directory") : null;
    if (srcDir) {
      const info = await stat(srcDir).catch(() => null);
      if (!info?.isDirectory()) return fail(`source_directory not found or not a directory: ${srcDir}`);
    }
    for (const f of args.file_paths ?? []) {
      const info = await stat(f).catch(() => null);
      if (!info?.isFile()) return fail(`File not found: ${f}`);
    }

    await mkdir(outDir, { recursive: true });
    const archivePath = join(outDir, `${args.archive_name}.${args.archive_format}`);
    if (!args.overwrite && (await stat(archivePath).catch(() => null))) {
      return fail(`Archive already exists: ${archivePath}. Pass overwrite=true to replace it.`);
    }

    const password = args.password?.trim() || undefined;

    if (args.archive_format === "7z") {
      const a = password ? ["a", "-p" + password, "-y"] : ["a", "-y"];
      const res = await run("7z", [...a, archivePath, ...(srcDir ? [join(srcDir, "*")] : args.file_paths!)]);
      if (res.code !== 0) return fail(`7z failed (${res.code}): ${res.stderr.trim() || "is 7z installed and on PATH?"}`);
    } else if (args.archive_format === "zip" && password) {
      const res = await run("zip", ["-r", "-P", password, archivePath, ...(srcDir ? ["."] : args.file_paths!)], srcDir ?? outDir);
      if (res.code !== 0) return fail(`zip failed (${res.code}): ${res.stderr.trim() || "is zip installed and on PATH?"}`);
    } else if (args.archive_format === "zip" || args.archive_format === "tar" || args.archive_format === "tar.gz") {
      const format = args.archive_format === "zip" ? "zip" : "tar";
      const output = createWriteStream(archivePath);
      const archive =
        format === "zip"
          ? new ZipArchive({ zlib: { level: 9 } })
          : new TarArchive({ gzip: args.archive_format === "tar.gz", gzipOptions: { level: 9 } });
      const done = new Promise<void>((resolve, reject) => {
        output.on("close", resolve);
        archive.on("error", reject);
        archive.on("warning", (err) => {
          if ((err as any).code !== "ENOENT") reject(err);
        });
      });
      archive.pipe(output);
      if (srcDir) archive.directory(srcDir, false);
      else for (const f of args.file_paths!) archive.file(f, { name: basename(f) });
      await archive.finalize();
      await done;
    } else {
      const flags: Record<string, string> = { "tar.bz2": "-cjf", "tar.xz": "-cJf", "tar.lz4": "--lz4 -cf", "tar.zst": "--zstd -cf" };
      const flag = flags[args.archive_format];
      const argsArr = srcDir ? [flag, archivePath, "-C", srcDir, "."] : [flag, archivePath, ...args.file_paths!];
      const res = await run("tar", argsArr.flatMap((x) => x.split(" ")));
      if (res.code !== 0) {
        return fail(
          `tar failed (${res.code}): ${res.stderr.trim() || "unsupported compression on this system"}. ` +
            `Install the matching compressor (bzip2/xz/lz4/zstd) or choose zip / tar.gz.`,
        );
      }
    }

    const info = await stat(archivePath).catch(() => null);
    return ok(`Created archive: ${archivePath} (${info ? humanBytes(info.size) : "?"})${password ? " — password protected" : ""}`);
  },
});
