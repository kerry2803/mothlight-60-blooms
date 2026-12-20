// MOTHLIGHT hand-in (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file to /output (or MAKEFUN_OUTPUT_DIR
// outside the grader) and writes dossier.json with the vendored make.fun library.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
// Read-back guard: the hand-in is only done when dossier.json and the game page
// are really on disk and non-empty — fail loudly rather than hand in a shell.
for (const required of ['dossier.json', join('game', 'index.html')]) {
  const path = join(out, required);
  if (!existsSync(path) || statSync(path).size === 0) {
    console.error('MOTHLIGHT: missing or empty ' + required + ' in ' + out);
    process.exit(1);
  }
}
// The dossier must actually carry the four screenshots, and the copies on
// disk must match — a dossier built from a stale or partial screenshot
// folder would show the judge a different game from the one handed in.
const shotsOnDisk = readdirSync(join(out, 'screenshots')).filter(f => f.endsWith('.jpg'));
const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
if (shotsOnDisk.length !== 4 || !Array.isArray(dossier.images) || dossier.images.length !== 4) {
  console.error('MOTHLIGHT: expected 4 screenshots on disk and in dossier, got ' +
    shotsOnDisk.length + ' / ' + (dossier.images?.length ?? 'none'));
  process.exit(1);
}
console.log('MOTHLIGHT: game, screenshots and dossier.json written to ' + out);
