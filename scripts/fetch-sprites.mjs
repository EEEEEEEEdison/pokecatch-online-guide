// 下载站点用到的宝可梦精灵图到 docs/public/sprites，避免运行时依赖外部 CDN。
// 用法：npm run sprites（已存在的文件会跳过）
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const themeDir = join(root, 'docs/.vitepress/theme');
const dataDir = join(root, 'docs/.vitepress/data');
const outDir = join(root, 'docs/public/sprites/pokemon');
const SOURCES = [
  'https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/',
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/'
];
const MAX_DEX = 649;

const ids = new Set();
for (let i = 1; i <= MAX_DEX; i++) ids.add(i);

// 特殊形态：FORM_SPRITE_ID 映射与数据中的 spriteId 字段
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]
  );
for (const file of walk(themeDir).filter((f) => /\.(vue|ts)$/.test(f))) {
  const src = readFileSync(file, 'utf8');
  for (const block of src.matchAll(/FORM_SPRITE_ID[^=]*=\s*\{([\s\S]*?)\}/g)) {
    for (const m of block[1].matchAll(/:\s*(\d{4,5})\b/g)) ids.add(Number(m[1]));
  }
}
for (const file of readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
  const src = readFileSync(join(dataDir, file), 'utf8');
  for (const m of src.matchAll(/"spriteId"\s*:\s*(\d+)/g)) {
    const n = Number(m[1]);
    if (n <= MAX_DEX || n > 10000) ids.add(n);
  }
}

const jobs = [];
for (const id of ids) jobs.push({ rel: `${id}.png` });
for (let i = 1; i <= MAX_DEX; i++) jobs.push({ rel: `shiny/${i}.png` });

mkdirSync(join(outDir, 'shiny'), { recursive: true });

async function fetchOne(rel) {
  for (const base of SOURCES) {
    try {
      const res = await fetch(base + rel);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status === 404) return null;
    } catch {
      /* 换下一个源 */
    }
  }
  return null;
}

let done = 0;
let skipped = 0;
const missing = [];
const queue = jobs.filter((j) => {
  if (existsSync(join(outDir, j.rel))) {
    skipped++;
    return false;
  }
  return true;
});

async function worker() {
  while (queue.length) {
    const { rel } = queue.shift();
    const buf = await fetchOne(rel);
    if (buf) {
      writeFileSync(join(outDir, rel), buf);
      done++;
    } else {
      missing.push(rel);
    }
  }
}

await Promise.all(Array.from({ length: 16 }, worker));
console.log(`下载 ${done}，已存在 ${skipped}，缺失 ${missing.length}`);
if (missing.length) console.log('缺失：', missing.join(', '));
