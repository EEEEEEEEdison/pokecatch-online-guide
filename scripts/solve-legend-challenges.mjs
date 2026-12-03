/**
 * 全神兽「普通难度 60 只 Top 10 校验 + 精英 I~V 阶 53 只最低配置 Top 10」多核求解器
 * 输出：site/docs/.vitepress/data/legend-challenges.json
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
const LOOKUP_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'legends-lookup.json');
const OUT_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'legend-challenges.json');

const NUM_WORKERS = Math.min(18, Math.max(4, os.cpus().length - 2));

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
      w.on('error', (err) => console.error('Elite worker error:', err));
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
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const lookupRaw = JSON.parse(fs.readFileSync(LOOKUP_PATH, 'utf8'));
  const previous = fs.existsSync(OUT_PATH) ? JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')).bosses : [];
  const firstClears = JSON.parse(fs.readFileSync(path.join(path.dirname(OUT_PATH), 'elite-first-clear.json'), 'utf8'));
  const allSpecs = getGlobalLegendBossSpecs(g);
  const specByFoe = new Map(allSpecs.map((s) => [s.foeId, s]));

  // 确认可挑战精英 I~V 阶的 53 只神兽（45 个非 noElite ZONES，代欧奇希斯以普通形态 386 为准 + 8 个 ROAM_ZONES）
  const NO_ELITE_IDS = new Set([64901, 64902, 64903, 64904, 38601, 38602, 38603]);
  const roamZoneById = new Map((g.LegendZones.ROAM_ZONES || []).map((z) => [z.id, z]));

  const pool = new WorkerPool(NUM_WORKERS);

  try {
    // Stage 1: 全量校验 60 只神兽「普通难度」Top 10
    console.log(`=== [1/2] 启动 ${NUM_WORKERS} 核校验全部 ${lookupRaw.globalBosses.length} 只神兽普通难度 Top 10 ===`);
    let normDone = 0;
    const normalResults = new Map();
    const driftedBosses = [];

    await Promise.all(
      lookupRaw.globalBosses.map(async (b) => {
        const spec = specByFoe.get(b.foeId);
        if (!spec) return;
        const res = await pool.run({
          kind: 'verify-normal',
          spec,
          existingTop10: b.top10 || [],
          runs: 40
        });
        normalResults.set(b.foeId, res);
        if (res.maxDrift >= 12) {
          driftedBosses.push(`${b.nameZh}(最大偏差 ${res.maxDrift}%)`);
        }
        normDone++;
        if (normDone % 15 === 0 || normDone === lookupRaw.globalBosses.length) {
          console.log(`  普通校验进度 ${normDone}/${lookupRaw.globalBosses.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        }
      })
    );
    console.log(
      driftedBosses.length
        ? `  普通校验完成，发现较大波动（已重测刷新）: ${driftedBosses.join('、')}`
        : '  普通校验完成：全部 60 只神兽原结论一致（最大偏差均 < 12%）'
    );

    // Stage 2: 求解 53 只神兽 × 精英 I~V 阶（265 场挑战）最低配置 Top 10
    const eliteTargets = lookupRaw.globalBosses.filter((b) => !NO_ELITE_IDS.has(b.foeId));
    console.log(`\n=== [2/2] 求解 ${eliteTargets.length} 只神兽 × 精英 I~V 阶（共 ${eliteTargets.length * 5} 难度）最低配置 Top 10 ===`);
    let eliteDone = 0;
    const eliteResults = new Map();

    await Promise.all(
      eliteTargets.map(async (b) => {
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
        const prior = previous.find(boss => boss.foeId === b.foeId);
        const buckets = await Promise.all([1, 2, 3, 4, 5].map(elite => pool.run({
          spec: eliteSpec, elite, existingTop10: prior?.elites?.[elite]?.top10,
          fcBuilds: firstClears[`${b.foeId}/${elite}`]?.builds
        })));
        const tiers = Object.fromEntries(buckets.map(result => [result.elite, result.bucket]));
        eliteResults.set(b.foeId, tiers);
        eliteDone++;
        if (eliteDone % 5 === 0 || eliteDone === eliteTargets.length) {
          const e1 = tiers['1'].minTierLabel;
          const e5 = tiers['5'].minTierLabel;
          console.log(`  精英进度 ${eliteDone}/${eliteTargets.length} · ${b.nameZh} (E1:${e1} → E5:${e5}) [${((Date.now() - t0) / 1000).toFixed(1)}s]`);
        }
      })
    );

    // 汇总输出 legend-challenges.json
    const bosses = lookupRaw.globalBosses.map((b) => {
      const nRes = normalResults.get(b.foeId);
      const eRes = eliteResults.get(b.foeId) || null;
      return {
        key: b.key,
        foeId: b.foeId,
        nameZh: b.nameZh,
        kind: b.kind,
        region: b.region,
        regionZh: b.regionZh,
        weather: b.weather || 'clear',
        when: b.when || null,
        hasElite: Boolean(eRes),
        noEliteReason: NO_ELITE_IDS.has(b.foeId)
          ? b.foeId >= 64901
            ? '卡带形态无独立精英模式（需先通本体精英解锁）'
            : '精英模式固定对战代欧奇希斯普通形态 (#386)'
          : null,
        normal: {
          minTierKey: 'raw_R0',
          minTierLabel: '裸面板 R0',
          minCostScore: 0,
          minCostSummary: '全员裸面板 R0',
          bossHp: nRes?.bossHp || b.bossHp || 0,
          top10: nRes?.top10 || b.top10 || []
        },
        elites: eRes
      };
    });

    const metaPath = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'meta.json');
    const siteMeta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
    const out = {
      generatedAt: new Date().toISOString(),
      gameVersion: siteMeta.gameVersion || lookupRaw.gameVersion,
      build: siteMeta.build || lookupRaw.build,
      totalBosses: bosses.length,
      eliteBossCount: bosses.filter((b) => b.hasElite).length,
      normalAudit: {
        verifiedBosses: normalResults.size,
        driftedBosses
      },
      rules: {
        normal: '普通难度（0 阶）：Lv.100 裸面板（无闪 / 无口味 / R0），不限传说数量，全 5 区通池（不含目标自身与世界 Boss 阿尔宙斯）。',
        elite: ELITE_RULE
      },
      universal: lookupRaw.universal,
      bosses
    };

    validateElites(out, g);
    fs.writeFileSync(OUT_PATH, JSON.stringify(out), 'utf8');
    const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
    console.log(`\n✓ 已生成 ${OUT_PATH} (${kb} KB，共 ${bosses.length} 只普通 + ${out.eliteBossCount} 只×5阶精英，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
