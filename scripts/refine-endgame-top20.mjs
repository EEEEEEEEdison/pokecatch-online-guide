/**
 * 对 endgame-top20.json 的全部 Top 20 阵容执行大样本高精度复测并统一重排：
 * - 方块首领：14 日（2 周完整工作日+周末）同步模拟，补充 r2AvgStep（平均阶/层数）并重排
 * - 地下通道：每档起步层 runs = 15 次模拟（原 3 次的 5 倍样本），重测 R0 均层 avgFloor 与碎片等值 shardEq
 * - 糖果工厂：12 日样本实测 R2 均层与 R0 均层/总经验，重排 Top 20
 * - 精英挑战：保留已验证的首通梯度，按 25 局复测补位队
 * 原位更新：site/docs/.vitepress/data/endgame-top20.json
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';
import { getGlobalLegendBossSpecs } from '../../sim/core/pools.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../docs/.vitepress/data');
const WORKER_PATH = path.resolve(__dirname, 'endgame-top20-worker.mjs');
const DATA_PATH = path.join(DATA_DIR, 'endgame-top20.json');

const NUM_WORKERS = Math.min(20, Math.max(4, os.cpus().length - 2));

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

function refineBlocBoss14Days(g, existingBloc, pokedexTasteMap) {
  const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
  const LEGEND_SET = new Set();
  for (const d of Object.values(g.Game.DEX || {})) {
    if (d?.id && (d.legendary || d.mythical)) LEGEND_SET.add(d.id);
  }
  const TIERS = {
    r0: { shiny: false, taste: false, rank: 0 },
    r2: { shiny: true, taste: true, rank: 2 }
  };
  const makeMon = (id, tier, slotIdx) => {
    const isLeg = LEGEND_SET.has(id);
    const st = g.Game.DEX[id]?.stats || { atk: 100, spa: 100 };
    const mainOff = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
    const mon = g.Game.makeMon(id, 100, { shiny: isLeg ? false : tier.shiny });
    mon.uid = `bb_${slotIdx}_${id}`;
    mon.reg = 'unova';
    mon.rank = tier.rank;
    if (tier.taste) mon.taste = { h: mainOff === 'atk' ? 'spa' : 'atk', up: { [mainOff]: TASTE_MAX }, sw: {}, n: TASTE_MAX };
    mon.hp = g.Game.maxHp(mon);
    return mon;
  };

  // 2 周 14 天：10 个工作日覆盖 5 口味×2，4 个周末日为 'all'
  const WD_CASES = [
    { day: '2026-11-23', taste: 'atk' }, { day: '2026-11-24', taste: 'def' },
    { day: '2026-11-25', taste: 'spa' }, { day: '2026-11-26', taste: 'spd' },
    { day: '2026-11-27', taste: 'spe' }, { day: '2026-11-30', taste: 'atk' },
    { day: '2026-12-01', taste: 'def' }, { day: '2026-12-02', taste: 'spa' },
    { day: '2026-12-03', taste: 'spd' }, { day: '2026-12-04', taste: 'spe' }
  ];
  const WE_CASES = [
    { day: '2026-11-28', taste: 'all' }, { day: '2026-11-29', taste: 'all' },
    { day: '2026-12-05', taste: 'all' }, { day: '2026-12-06', taste: 'all' }
  ];

  const evalCases = (ids, bossId, tier, cases) => {
    const mons = ids.map((id, i) => makeMon(id, tier, i));
    let step = 0, dmg = 0, got = 0;
    for (const c of cases) {
      const p = g.BlocBoss.plan(mons, { day: c.day, boss: bossId, taste: c.taste });
      step += p.step;
      dmg += p.dmg;
      got += p.got;
    }
    const n = cases.length;
    return { step: step / n, dmg: dmg / n, got: got / n };
  };

  return existingBloc.map((boss) => {
    const rows = boss.top20.map((tm) => {
      const wd2 = evalCases(tm.ids, boss.bossId, TIERS.r2, WD_CASES);
      const we2 = evalCases(tm.ids, boss.bossId, TIERS.r2, WE_CASES);
      const wd0 = evalCases(tm.ids, boss.bossId, TIERS.r0, WD_CASES);
      const we0 = evalCases(tm.ids, boss.bossId, TIERS.r0, WE_CASES);
      // 周加权平均阶数（5×工作日 + 2×周末）/ 7，及 R2 综合评分
      const r2AvgStep = +((wd2.step * 5 + we2.step * 2) / 7).toFixed(2);
      const r0AvgStep = +((wd0.step * 5 + we0.step * 2) / 7).toFixed(2);
      const r0WeeklyGot = +(wd0.got * 5 + we0.got * 2).toFixed(1);
      const sortScore = (wd2.step + we2.step) * 1e7 + wd2.dmg + we2.dmg;
      return {
        ids: tm.ids,
        r2AvgStep,
        r0AvgStep,
        r0WeekdayGot: +wd0.got.toFixed(1),
        r0WeekendGot: +we0.got.toFixed(1),
        r0WeeklyGot,
        sortScore
      };
    });
    rows.sort((a, b) => b.sortScore - a.sortScore);
    return {
      bossId: boss.bossId,
      nameZh: boss.nameZh,
      top20: rows.map(({ sortScore, ...rest }, idx) => ({ rank: idx + 1, ...rest }))
    };
  });
}

async function main() {
  const t0 = Date.now();
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const pd = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokedex-full.json'), 'utf8'));
  const pokedexTasteMap = new Map();
  for (const p of pd.list || []) {
    if (p.tasteRec?.main) pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
  }

  const onlyUg = process.argv.includes('--only=ug');
  let blocBoss;
  if (onlyUg) {
    blocBoss = data.blocBoss;
    console.log('[1/4] --only=ug 复用已有方块首领复测');
  } else {
    console.log('[1/4] 方块首领 14 日样本复测与 r2AvgStep 计算...');
    blocBoss = refineBlocBoss14Days(g, data.blocBoss, pokedexTasteMap);
    console.log(`  ✓ 方块首领完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }

  const pool = new WorkerPool(NUM_WORKERS);
  try {
    console.log('[2/4] 地下通道 6 主题 × runs=15 大样本复测...');
    const ugRes = await Promise.all(
      data.underground.map((u) => pool.run({ kind: 'refine-underground', themeKey: u.key, plans: u.top20 }))
    );
    const underground = ugRes.map((r) => {
      const old = data.underground.find((u) => u.key === r.themeKey);
      return { key: r.themeKey, zh: old?.zh || r.themeKey, top20: r.top20 };
    });
    console.log(`  ✓ 地下通道完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

    let candyFactory;
    let elite;
    if (onlyUg) {
      candyFactory = data.candyFactory;
      elite = data.elite;
      console.log('[3/4] --only=ug 复用已有糖果工厂与精英挑战复测');
    } else {
      console.log('[3/4] 糖果工厂 18 属性 × 12 日大样本复测...');
      const cfRes = await Promise.all(
        data.candyFactory.map((t) => pool.run({ kind: 'refine-candy', typeKey: t.type, teams: t.top20 }))
      );
      candyFactory = cfRes.map((r) => {
        const old = data.candyFactory.find((t) => t.type === r.typeKey);
        return { type: r.typeKey, typeZh: old?.typeZh || r.typeKey, top20: r.top20 };
      });
      console.log(`  ✓ 糖果工厂完成 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

      console.log('[4/4] 精英挑战保留首通梯度，每套补位队复测 25 局...');
      const lcData = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'legend-challenges.json'), 'utf8'));
      const allSpecs = getGlobalLegendBossSpecs(g);
      const specByFoe = new Map(allSpecs.map((s) => [s.foeId, s]));
      const roamZoneById = new Map((g.LegendZones.ROAM_ZONES || []).map((z) => [z.id, z]));

      let done = 0;
      elite = await Promise.all(
        data.elite.map(async (b) => {
          const baseSpec = specByFoe.get(b.foeId);
          const rz = roamZoneById.get(b.foeId);
          const spec = rz
            ? { foeId: b.foeId, zoneId: rz.id, kind: 'zone', region: rz.region, weather: rz.weather || null, when: null, moon: null }
            : baseSpec;
          const existingTop10 = lcData.bosses.find(boss => boss.foeId === b.foeId).elites[b.elite].top10;
          const res = await pool.run({ kind: 'refine-elite', spec, elite: b.elite, existingTop10, teams: b.top20 });
          done++;
          if (done % 50 === 0 || done === data.elite.length) {
            console.log(`  精英进度 ${done}/${data.elite.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
          }
          return res;
        })
      );
    }

    const out = {
      ...data,
      refinedAt: new Date().toISOString(),
      sampleSpec: {
        blocDays: 14,
        undergroundRunsPerStart: 15,
        candyDates: 12,
        eliteExtraRuns: 25
      },
      elite,
      blocBoss,
      candyFactory,
      underground
    };
    fs.writeFileSync(DATA_PATH, JSON.stringify(out), 'utf8');
    console.log(`\n✓ 已高精度更新 ${DATA_PATH} (总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
