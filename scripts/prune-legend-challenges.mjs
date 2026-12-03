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
import { ELITE_RULE } from './elite-frontier.mjs';
import { validateElites } from './validate-legend-challenges.mjs';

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
  const firstClears = JSON.parse(fs.readFileSync(path.join(path.dirname(DATA_PATH), 'elite-first-clear.json'), 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const allSpecs = getGlobalLegendBossSpecs(g);
  const specByFoe = new Map(allSpecs.map((s) => [s.foeId, s]));
  const roamZoneById = new Map((g.LegendZones.ROAM_ZONES || []).map((z) => [z.id, z]));

  const sampleArg = process.argv.find((a) => a.startsWith('--sample='));
  const sampleIds = sampleArg ? new Set(sampleArg.slice(9).split(',').map(Number).filter(Number.isFinite)) : null;

  const eliteBosses = data.bosses.filter((b) => b.hasElite && b.elites && (!sampleIds || sampleIds.has(b.foeId)));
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
      const existingTop10 = b.elites?.[String(elite)]?.top10 || [];
      tasks.push({ boss: b, spec: eliteSpec, elite, existingTop10, fcBuilds: firstClears[`${b.foeId}/${elite}`]?.builds });
    }
  }

  tasks.sort((a, b) => b.elite - a.elite);
  const workersToUse = Math.min(NUM_WORKERS, Math.max(1, tasks.length));
  console.log(`启动 ${workersToUse} 核重算 ${tasks.length} 项精英挑战（轻量多阵容 · 0异色保底 · 100局终验）${sampleIds ? ' [抽样演练模式，不回写]' : ''}...`);

  const pool = new WorkerPool(workersToUse);
  let done = 0;

  try {
    await Promise.all(
      tasks.map(async (item) => {
        const res = await pool.run({ spec: item.spec, elite: item.elite, existingTop10: item.existingTop10, fcBuilds: item.fcBuilds });
        item.boss.elites[String(item.elite)] = res.bucket;
        done++;
        if (sampleIds || done === 1 || done % 10 === 0 || done === tasks.length) {
          const sqs = res.bucket.squads || [];
          const nsCnt = sqs.filter((s) => s.hasZeroShiny).length;
          const zlCnt = sqs.filter((s) => s.isZeroLegend).length;
          const s80Cnt = sqs.filter((s) => s.maxWinRate >= 80).length;
          console.log(
            `  进度 ${done}/${tasks.length} · ${item.boss.nameZh} E${item.elite} => Top1 ${res.bucket.top10[0]?.winRate}% | ${sqs.length}套阵容(0闪:${nsCnt} 0传:${zlCnt} ≥80%:${s80Cnt}) [${((Date.now() - t0) / 1000).toFixed(1)}s]`
          );
        }
      })
    );
  } finally {
    await pool.close();
  }

  if (sampleIds) {
    console.log(`\n✓ 抽样演练完成（${tasks.length} 项，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s，未修改原文件）`);
    return;
  }

  for (const b of data.bosses) {
    if (b.normal?.top10) {
      b.normal.minCostSummary = '全员裸面板 R0';
      b.normal.minCostScore = 0;
      for (const t of b.normal.top10) {
        t.costScore = 0;
        t.costSummary = '全员裸面板 R0';
        t.monBuilds = t.ids.map(() => ({ s: 0, t: 0, k: -1, pct: 0, r: 0, lbl: '裸R0' }));
      }
    }
  }

  data.prunedAt = new Date().toISOString();
  data.rules.elite = ELITE_RULE;
  const stats = validateElites(data, g);
  console.log('校验通过统计:', stats);

  fs.writeFileSync(DATA_PATH, JSON.stringify(data), 'utf8');
  const kb = (fs.statSync(DATA_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ 已回写轻量多阵容精英配置 ${DATA_PATH} (${kb} KB，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
