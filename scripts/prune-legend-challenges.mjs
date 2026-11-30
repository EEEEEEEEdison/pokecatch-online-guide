/**
 * 22 核一体化求解「神兽挑战 · 100% 合法口味细分 + 零传说闪」全 53 只 × 5 阶精英 Top 10
 * 复用已有 60 只普通难度实测结果，重算全部 265 项精英挑战并回写 legend-challenges.json。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';
import { getGlobalLegendBossSpecs } from '../../sim/core/pools.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const WORKER_PATH = path.resolve(__dirname, 'prune-worker.mjs');
const DATA_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'legend-challenges.json');

const NUM_WORKERS = Math.min(22, Math.max(4, os.cpus().length - 2));

class WorkerPool {
  constructor(size) {
    this.workers = [];
    this.queue = [];
    this.inflight = new Map();
    this.nextId = 1;
    for (let i = 0; i < size; i++) {
      const w = new Worker(WORKER_PATH);
      w.busy = false;
      w.on('message', (msg) => {
        w.busy = false;
        const p = this.inflight.get(msg.id);
        this.inflight.delete(msg.id);
        if (p) {
          if (msg.ok) p.resolve(msg.result);
          else p.reject(new Error(msg.error));
        }
        this._drain();
      });
      w.on('error', (err) => console.error('Worker error:', err));
      this.workers.push(w);
    }
  }
  run(task) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.queue.push({ task: { ...task, id }, resolve, reject });
      this._drain();
    });
  }
  _drain() {
    for (const w of this.workers) {
      if (!w.busy && this.queue.length) {
        const item = this.queue.shift();
        w.busy = true;
        this.inflight.set(item.task.id, { resolve: item.resolve, reject: item.reject });
        w.postMessage(item.task);
      }
    }
  }
  async close() {
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}

async function main() {
  const t0 = Date.now();
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const allSpecs = getGlobalLegendBossSpecs(g);
  const specByFoe = new Map(allSpecs.map((s) => [s.foeId, s]));
  const roamZoneById = new Map((g.LegendZones.ROAM_ZONES || []).map((z) => [z.id, z]));

  const eliteBosses = data.bosses.filter((b) => b.hasElite && b.elites);
  const tasks = [];
  for (const b of eliteBosses) {
    const baseSpec = specByFoe.get(b.foeId);
    const rz = roamZoneById.get(b.foeId);
    const eliteSpec = rz
      ? {
          foeId: b.foeId,
          zoneId: rz.id,
          kind: 'zone',
          region: rz.region,
          weather: rz.weather || null,
          when: null,
          moon: null
        }
      : baseSpec;

    for (let elite = 1; elite <= 5; elite++) {
      tasks.push({ boss: b, spec: eliteSpec, elite });
    }
  }

  tasks.sort((a, b) => b.elite - a.elite);
  console.log(`启动 ${NUM_WORKERS} 核重算全部 ${tasks.length} 项合法口味细分精英挑战（零传说闪 · 口味封顶 +20%）...`);

  const pool = new WorkerPool(NUM_WORKERS);
  let done = 0;

  try {
    await Promise.all(
      tasks.map(async (item) => {
        const res = await pool.run({ spec: item.spec, elite: item.elite });
        item.boss.elites[String(item.elite)] = res.bucket;
        done++;
        if (done === 1 || done % 20 === 0 || done === tasks.length) {
          console.log(
            `  进度 ${done}/${tasks.length} · ${item.boss.nameZh} E${item.elite} => ${res.bucket.minCostSummary} (Top1 ${res.bucket.top10[0]?.winRate}%) [${((Date.now() - t0) / 1000).toFixed(1)}s]`
          );
        }
      })
    );
  } finally {
    await pool.close();
  }

  for (const b of data.bosses) {
    if (b.normal?.top10) {
      b.normal.minCostSummary = '全员裸面板 R0';
      b.normal.minCostScore = 0;
      for (const t of b.normal.top10) {
        t.costScore = 0;
        t.costSummary = '全员裸面板 R0';
        t.monBuilds = t.ids.map(() => ({ s: 0, t: 0, r: 0, lbl: '裸R0' }));
      }
    }
  }

  data.prunedAt = new Date().toISOString();
  data.rules.elite =
    '精英 I~V 阶：严格限 1 传说 + 5 非传说（传说/幻兽原版锁闪均非闪），口味严格遵循原版总额封顶 +20%，按「裸 0% / 天然 +10% / 半喂 +15% / 单满 +20%」逐只剥离实测。';

  fs.writeFileSync(DATA_PATH, JSON.stringify(data), 'utf8');
  const kb = (fs.statSync(DATA_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ 已回写合法口味细分配置 ${DATA_PATH} (${kb} KB，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
