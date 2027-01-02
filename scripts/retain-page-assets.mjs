// Called after the clean build. Keep only the immediately preceding deployment's
// own hashed assets, never its HTML, hashmap, daily archive or inherited files.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const manifest = 'generation.json';
const hashed = /^(?:chunks\/)?[\w@.-]+[.-][\w-]{8}(?:\.lean)?\.(?:js|css|woff2)$/;
function ownFiles(dir) {
  const file = join(dir, manifest);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  // The first upgrade can recover a Pages artifact predating this manifest.
  return readdirSync(dir, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => hashed.test(name)).sort();
}

export function retainPageAssets(current, previous) {
  const own = ownFiles(current);
  writeFileSync(join(current, manifest), JSON.stringify(own) + '\n');
  const known = new Set(own);
  let retained = 0;
  if (previous) {
    for (const name of ownFiles(previous)) {
      if (!hashed.test(name) || known.has(name)) continue;
      const target = join(current, name);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(previous, name), target);
      retained++;
    }
  }
  return { current: own.length, retained };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(retainPageAssets(resolve(process.argv[2]), process.argv[3]));
}
