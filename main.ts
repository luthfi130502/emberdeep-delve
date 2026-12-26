// Emberdeep Delve hand-in: copy game/ and screenshots/ beside this file into
// the output directory and write dossier.json from them. Runs offline on
// Node 22 with the standard library only; deterministic byte for byte.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: only text_max_bytes shapes the dossier
// bytes; the rest refuse an entry the gate would fail anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function clearContents(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function main(): void {
  for (const needed of ['game/index.html', 'screenshots']) {
    if (!existsSync(join(here, needed))) {
      console.error(`Emberdeep Delve: missing ${needed} beside main.ts`);
      process.exit(1);
    }
  }
  clearContents(out);
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Emberdeep Delve: game/, screenshots/ and dossier.json written.');
}

main();
