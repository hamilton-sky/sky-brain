#!/usr/bin/env node
// Builds the panel-frame-ui tarball apps/web installs, from a pinned commit of shammai's copy of
// the library (github.com/hamilton-sky/hamilton-sky-panel-frame-ui). The npm release belongs to
// Zakai's repository, so sky-brain uses this build until the copy's changes are published (D78).
//
//   PFU_DIR=<clone> node vendor/panel-frame-ui/pack.mjs           writes the tarball beside this script
//   PFU_DIR=<clone> node vendor/panel-frame-ui/pack.mjs --check   rebuilds in a temp folder and compares
//
// The clone is only read: `git archive` exports COMMIT into a temp folder, which builds with the
// clone's node_modules through a symlink, then `npm pack --ignore-scripts` packs it.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMMIT = "88c44c9";
const NAME = `panel-frame-ui-0.2.5-${COMMIT}.tgz`;
const here = dirname(fileURLToPath(import.meta.url));
const pfuDir = process.env.PFU_DIR;
const check = process.argv[2] === "--check";
if (!pfuDir) {
  console.error(
    "Set PFU_DIR to a clone of hamilton-sky/hamilton-sky-panel-frame-ui (with node_modules).",
  );
  process.exit(1);
}

function sh(command, args, cwd) {
  const r = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) {
    console.error(
      `${command} ${args.join(" ")} failed in ${cwd}:\n${r.stdout ?? ""}${r.stderr ?? ""}`,
    );
    process.exit(1);
  }
  return r.stdout;
}

const work = mkdtempSync(join(tmpdir(), "pfu-"));
try {
  const src = join(work, "src");
  sh(
    "sh",
    ["-c", `mkdir -p "${src}" && git archive ${COMMIT} | tar -x -C "${src}"`],
    pfuDir,
  );
  symlinkSync(join(pfuDir, "node_modules"), join(src, "node_modules"));
  sh(join(src, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"], src);
  const packed = sh(
    "npm",
    ["pack", "--ignore-scripts", "--silent", "--pack-destination", work],
    src,
  )
    .trim()
    .split("\n")
    .pop();
  const built = join(work, packed);
  const sha = createHash("sha256").update(readFileSync(built)).digest("hex");
  if (check) {
    const committed = createHash("sha256")
      .update(readFileSync(join(here, NAME)))
      .digest("hex");
    if (committed !== sha) {
      console.error(`tarball differs: built ${sha}, committed ${committed}`);
      process.exit(1);
    }
    console.log(`tarball matches ${sha}`);
  } else {
    renameSync(built, join(here, NAME));
    console.log(`${NAME} ${sha}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
