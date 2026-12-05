import { mkdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { z } from "zod";
import StreamZip from "node-stream-zip";
import * as tar from "tar";
import { defineTool, fail, ok } from "../types.ts";
import { requireAbsolute } from "../../util/fs.ts";

export const schema = z.object({
  archive_path: z.string().min(1).describe("Absolute path to the archive file, e.g. /home/user/downloads/archive.zip"),
  password: z.string().nullable().describe("Password for an encrypted archive, or null when it is not encrypted."),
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

function stripArchiveExtension(name: string): string {
  return name.replace(/\.(tar\.(gz|bz2|xz|lz4|zst)|tgz|tbz2|txz|zip|7z)$/i, "");
}

async function uniqueDir(base: string): Promise<string> {
  let candidate = base;
  let n = 2;
  while (await stat(candidate).catch(() => null)) candidate = `${base}-${n++}`;
  return candidate;
}

export const extractArchive = defineTool({
  name: "extract_archive",
  description:
    "Extract an archive into a newly created folder named after the archive (without its extension), located in the same directory as the archive. Supports zip, tar, tar.gz, tar.bz2, tar.xz, tar.zst, tar.lz4 and 7z. Provide the password for encrypted archives, or null. Returns the extracted folder path.",
  schema,
  async execute(args) {
    const archivePath = requireAbsolute(args.archive_path, "archive_path");
    const info = await stat(archivePath).catch(() => null);
    if (!info?.isFile()) return fail(`Archive not found: ${archivePath}`);

    const dest = await uniqueDir(join(dirname(archivePath), stripArchiveExtension(basename(archivePath))));
    await mkdir(dest, { recursive: true });
    const lower = archivePath.toLowerCase();
    const password = args.password?.trim() || null;

    try {
      if (lower.endsWith(".zip")) {
        if (password) {
          const res = await run("unzip", ["-o", "-P", password, archivePath, "-d", dest]);
          if (res.code !== 0) return fail(`Encrypted zip extraction failed: ${res.stderr.trim() || "install unzip or use an unencrypted archive"}`);
        } else {
          const zip = new StreamZip.async({ file: archivePath });
          await zip.extract(null, dest);
          await zip.close();
        }
      } else if (lower.endsWith(".7z")) {
        const res = await run("7z", ["x", "-y", ...(password ? [`-p${password}`] : []), `-o${dest}`, archivePath]);
        if (res.code !== 0) return fail(`7z extraction failed: ${res.stderr.trim() || "is 7z installed and on PATH?"}`);
      } else if (/\.(tar|tar\.gz|tgz)$/i.test(lower)) {
        await tar.x({ file: archivePath, cwd: dest });
      } else {
        const res = await run("tar", ["-xf", archivePath, "-C", dest]);
        if (res.code !== 0) {
          return fail(
            `tar extraction failed (${res.code}): ${res.stderr.trim() || "install the matching decompressor (bzip2/xz/zstd/lz4)"}`,
          );
        }
      }
    } catch (err) {
      return fail(`Extraction failed: ${(err as Error).message}`);
    }

    return ok(`Extracted ${archivePath} into ${dest}`);
  },
});
