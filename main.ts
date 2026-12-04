// Wordloop hand-in: copies the playable game and its screenshots into the
// grader's output directory, then writes the dossier the judge reads.
//
// Run with Node 22, standard library only:
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output; inside the
// grader it is /output. Exits 0 only when the dossier was written.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Caps straight from this bounty gate: the text the judge reads is capped at
// 160 KiB, at most 4 screenshots of 256 KiB each, game/ at most 993 entries
// and 48 MiB, no path longer than 1000 bytes.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

const OUTPUT_ENV = 'MAKEFUN_OUTPUT_DIR';
const GRADER_OUTPUT = '/output';
const GAME_DIR = 'game';
const SHOTS_DIR = 'screenshots';
const DOSSIER_FILE = 'dossier.json';
const INDEX_PAGE = 'index.html';

function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  const fromEnv = process.env[OUTPUT_ENV];
  return resolve(fromEnv && fromEnv.length > 0 ? fromEnv : GRADER_OUTPUT);
}

function fail(message: string): never {
  throw new Error(`wordloop hand-in: ${message}`);
}

function requireGame(root: string): void {
  const gameDir = join(root, GAME_DIR);
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    fail(`no ${GAME_DIR}/ directory in ${root}`);
  }
  const indexPage = join(gameDir, INDEX_PAGE);
  if (!existsSync(indexPage) || !statSync(indexPage).isFile()) {
    fail(`no ${GAME_DIR}/${INDEX_PAGE} in ${root}`);
  }
}

function clearStaleOutput(out: string): void {
  // Remove only what this hand-in owns, so a rerun never mixes two builds.
  for (const name of [GAME_DIR, SHOTS_DIR, DOSSIER_FILE]) {
    const target = join(out, name);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }
}

function requireShots(root: string): number {
  const shotsDir = join(root, SHOTS_DIR);
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    fail(`no ${SHOTS_DIR}/ directory in ${root}`);
  }
  const images = readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name));
  if (images.length < 3) fail(`${SHOTS_DIR}/ holds ${images.length} images, need at least 3`);
  return images.length;
}

function handIn(root: string, out: string): { copied: string[]; dossierBytes: number; shotCount: number } {
  requireGame(root);
  const shotCount = requireShots(root);
  mkdirSync(out, { recursive: true });
  clearStaleOutput(out);
  const copied: string[] = [];
  for (const name of [GAME_DIR, SHOTS_DIR]) {
    const source = join(root, name);
    if (!existsSync(source)) fail(`missing ${name}/ in ${root}`);
    cpSync(source, join(out, name), { recursive: true });
    copied.push(name);
  }
  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, DOSSIER_FILE), dossier);
  return { copied, dossierBytes: dossier.length, shotCount };
}

function main(): void {
  const root = repoRoot();
  const out = outputDir();
  const { copied, dossierBytes, shotCount } = handIn(root, out);
  console.log(`wordloop: copied ${copied.join(' + ')} from ${root} to ${out}`);
  console.log(`wordloop: ${shotCount} screenshots, wrote ${DOSSIER_FILE} (${dossierBytes} bytes)`);
}

main();
