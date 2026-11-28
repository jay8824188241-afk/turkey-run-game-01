/**
 * Turkey Run — make.fun entry entrypoint (Node 22).
 * Deterministic: copies the entry files into $MAKEFUN_OUTPUT_DIR and
 * writes manifest.json there. No network, no dependencies, no downloads.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const OUTPUT_DIR: string = process.env.MAKEFUN_OUTPUT_DIR ?? "";
if (!OUTPUT_DIR) {
  throw new Error("MAKEFUN_OUTPUT_DIR is not set");
}

const ROOT: string = resolve(process.cwd());
const OUT: string = resolve(OUTPUT_DIR);

const INCLUDED_FILES: string[] = [
  "README.md",
  "LICENSE",
  "DOSSIER.md",
  "main.ts",
  ".makefun/owner.json",
  "game/index.html",
  "game/game.js",
  "game/style.css",
  "screenshots/title.png",
  "screenshots/gameplay.png",
  "screenshots/escaped.png",
  "screenshots/caught.png",
];

function listFiles(dir: string, base: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full: string = join(dir, entry);
    const rel: string = base ? `${base}/${entry}` : entry;
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === ".git" || entry === "node_modules") continue;
      out.push(...listFiles(full, rel));
    } else {
      out.push(rel);
    }
  }
  return out;
}

mkdirSync(OUT, { recursive: true });

for (const rel of INCLUDED_FILES) {
  const src: string = join(ROOT, rel);
  if (!existsSync(src)) {
    throw new Error(`missing entry file: ${rel}`);
  }
  const dest: string = join(OUT, rel);
  mkdirSync(join(dest, ".."), { recursive: true });
  cpSync(src, dest);
}

// Deterministic manifest: sorted file list with byte sizes.
const files: { path: string; bytes: number }[] = [];
for (const rel of [...INCLUDED_FILES].sort()) {
  const bytes: number = statSync(join(OUT, rel)).size;
  files.push({ path: rel, bytes });
}
const totalBytes: number = files.reduce((sum, f) => sum + f.bytes, 0);

const manifest = {
  name: "turkey-run-game-01",
  title: "Turkey Run — Escape Thanksgiving",
  competition: "turkey-run-game-01",
  entrypoint: "game/index.html",
  description:
    "An original offline turkey escape game: dodge the oven and the carving knife, outrun the farmer, grab corn, and run 1200 m to the forest.",
  files,
  totalBytes,
  fileCount: files.length,
};

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`turkey-run-game-01: wrote ${files.length} files (${totalBytes} bytes) to ${OUT}`);
