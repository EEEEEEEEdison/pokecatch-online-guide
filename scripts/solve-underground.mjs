/**
 * 6 核并行求解「地下通道（Underground）」全 6 大主题单卡效率池 + 零重复梯队 + 自由 3 选层数对照
 * 输出：site/docs/.vitepress/data/underground-full.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const WORKER_PATH = path.resolve(__dirname, 'underground-worker.mjs');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');
const META_PATH = path.join(DATA_DIR, 'meta.json');
const OUT_PATH = path.join(DATA_DIR, 'underground-full.json');

const THEME_ZH = {
  flooded: '淹没洞窟（水 / 草 / 电）',
  volcanic: '熔岩洞窟（火 / 岩 / 地）',
  crystal: '结晶洞窟（冰 / 超能 / 钢）',
  dark: '幽暗洞窟（幽灵 / 恶 / 毒）',
  ancient: '远古洞窟（龙 / 格斗）',
  galleries: '普通坑道（一般 / 虫 / 飞行）'
};

const THEME_SHORT_ZH = {
  flooded: '淹没洞窟',
  volcanic: '熔岩洞窟',
  crystal: '结晶洞窟',
  dark: '幽暗洞窟',
  ancient: '远古洞窟',
  galleries: '普通坑道'
};

async function main() {
  const t0 = Date.now();
  const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const ugCfg = g.CONFIG.UNDERGROUND;
  const themeKeys = (ugCfg.THEMES || []).map((t) => t.key);
  console.log(`启动 ${themeKeys.length} 核并行求解全部 6 大地下通道主题（单卡 Top 36 + 含/不含传说各 8 队零重复）...`);

  const results = await Promise.all(
    themeKeys.map(
      (themeKey, idx) =>
        new Promise((resolve, reject) => {
          const w = new Worker(WORKER_PATH);
          w.on('message', (msg) => {
            w.terminate();
            if (msg.ok) {
              const r = msg.result;
              console.log(
                `  ✓ ${THEME_SHORT_ZH[themeKey] || themeKey} 完成 · 含传说1队 R2 ${r.withLegendTeams[0]?.r2Avg}层 / 8队 ${r.withLegendTeams[7]?.r2Avg}层 | 不含传说1队 ${r.nonLegendTeams[0]?.r2Avg}层 / 8队 ${r.nonLegendTeams[7]?.r2Avg}层 (${((Date.now() - t0) / 1000).toFixed(1)}s)`
              );
              resolve(r);
            } else {
              reject(new Error(msg.error));
            }
          });
          w.on('error', reject);
          w.postMessage({ id: idx + 1, themeKey });
        })
    )
  );

  const themes = results.map((r) => ({
    ...r,
    zh: THEME_ZH[r.key] || r.key,
    shortZh: THEME_SHORT_ZH[r.key] || r.key
  }));

  const maxDailyTrips = ugCfg.PER_DAY + (ugCfg.PER_BOUGHT || []).reduce((a, b) => a + b, 0);
  const out = {
    generatedAt: new Date().toISOString(),
    gameVersion: siteMeta.gameVersion,
    build: siteMeta.build,
    stamina: {
      teamSize: ugCfg.TEAM,
      baseSlots: ugCfg.SLOTS,
      maxSlots: ugCfg.SLOTS + (ugCfg.SLOT_BUY || []).length,
      slotCosts: ugCfg.SLOT_BUY || [],
      baseDailyTrips: ugCfg.PER_DAY,
      extraTripsPerSlot: ugCfg.PER_BOUGHT || [],
      maxDailyTrips,
      baseUniqueMons: ugCfg.PER_DAY * ugCfg.TEAM,
      maxUniqueMons: maxDailyTrips * ugCfg.TEAM,
      maxFloors: ugCfg.FLOORS,
      startFloors: ugCfg.START_FLOORS || []
    },
    themes
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(out), 'utf8');
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ 已生成 ${OUT_PATH} (${kb} KB，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
