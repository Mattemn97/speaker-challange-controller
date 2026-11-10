// Il package.json è "type": "module": i file di Electron compilati in CommonJS
// devono avere estensione .cjs per essere caricati correttamente.
import { readdirSync, renameSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../dist-electron/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.js')) continue;
  const src = join(dir, f);
  const dst = src.replace(/\.js$/, '.cjs');
  writeFileSync(src, readFileSync(src, 'utf8').replace(/require\("\.\/(\w+)"\)/g, 'require("./$1.cjs")'));
  renameSync(src, dst);
}
