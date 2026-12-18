// Lantern Court hand-in program. Copies the playable game and its screenshots
// into the output directory, then writes the dossier the judge reads, using
// the kit library vendored beside this file. Node standard library only.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

mkdirSync(outDir, { recursive: true });

// Clear only the pieces this program owns, so a re-run cannot leave stale
// files behind and two runs produce byte-identical output.
for (const piece of ['game', 'screenshots', 'dossier.json']) {
  const target = join(outDir, piece);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
}

for (const piece of ['game', 'screenshots']) {
  cpSync(join(repoRoot, piece), join(outDir, piece), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Lantern Court handed in: dossier.json is ${dossier.length} bytes in ${outDir}`);
