/**
 * 基于新版地下通道全局联合求解架构，求解「全 6 副本 12 趟（36 只互不重复）总收益最高」的 Top 20 套全局阵容：
 * 1. 读取 underground-full.json 已求出的含传说全局 36 人最优方案作为 #1 种子；
 * 2. 在 6 核常驻 Worker（underground-worker.mjs）上：
 *    - 阶段 A：构建单卡池（eval-pools）；
 *    - 阶段 B：对种子方案做多轮跨洞窟互换与单槽位高潜替补试探 + 逐个禁用核心成员多路重求解，收集大量合法 36 人不重样全局配置（按 36 只集合去重）；
 *    - 阶段 C：取 R5 12 趟总碎片等值（totalShardEq）最高的前 20 套全局方案，对每套内 12 支小队分别高精度复核 R5 均层（终局用）与 R0 总碎片等值（资源用）。
 * 输出更新至：site/docs/.vitepress/data/endgame-top20.json -> undergroundGlobalTop20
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
const UG_FULL_PATH = path.join(DATA_DIR, 'underground-full.json');
const TOP20_PATH = path.join(DATA_DIR, 'endgame-top20.json');

class ThemeWorkerPool {
  constructor(themeKeys) {
    this.workers = new Map();
    this.pending = new Map();
    this.seq = 0;
    for (const key of themeKeys) {
      const w = new Worker(WORKER_PATH);
      w.on('message', (msg) => {
        const entry = this.pending.get(msg.reqId);
        if (!entry) return;
        this.pending.delete(msg.reqId);
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error));
      });
      w.on('error', (err) => console.error(`Worker [${key}] 错误:`, err));
      this.workers.set(key, w);
    }
  }

  call(themeKey, payload) {
    const w = this.workers.get(themeKey);
    const reqId = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject });
      w.postMessage({ reqId, themeKey, ...payload });
    });
  }

  async terminateAll() {
    await Promise.all([...this.workers.values()].map((w) => w.terminate()));
  }
}

function buildLegalityChecker(g, ugRule = process.argv.includes('--ug-rule=conservative') ? 'conservative' : 'uid') {
  return (list, candidateId, ignoreIds = []) => {
    const ignoreSet = new Set(ignoreIds);
    // 选项 A（默认 uid）：对齐原版 cache/app.js 地下通道派遣，仅校验同日形态 ID 互不重复，取消跨队 FORMS.single / TEAM_APART / candyFamily 连坐
    if (ugRule !== 'conservative') {
      for (const p of list) {
        if (ignoreSet.has(p)) continue;
        if (p === candidateId) return false;
      }
      return true;
    }
    const candFam = g.Game.candyFamily?.(candidateId) ?? candidateId;
    const candSingle = g.FORMS?.single?.(candidateId) || `sp:${candidateId}`;
    for (const p of list) {
      if (ignoreSet.has(p)) continue;
      if (p === candidateId) return false;
      if ((g.Game.candyFamily?.(p) ?? p) === candFam) return false;
      if ((g.FORMS?.single?.(p) || `sp:${p}`) === candSingle) return false;
      for (const [a, blist] of g.CONFIG.TEAM_APART || []) {
        if ((candidateId === a && blist.includes(p)) || (blist.includes(candidateId) && p === a)) return false;
      }
    }
    return true;
  };
}

function solveGreedy36(poolResults, isLegalWith, bannedIds = new Set()) {
  const themeKeys = poolResults.map((r) => r.key);
  const candidateSet = new Set();
  for (const r of poolResults) {
    for (const idStr of Object.keys(r.r5ScoreById || {})) {
      const id = Number(idStr);
      if (!bannedIds.has(id)) candidateSet.add(id);
    }
  }
  const candidates = [...candidateSet];
  const scoreOf = (thIdx, id) => poolResults[thIdx].r5ScoreById?.[id] || 0;
  const assigned = themeKeys.map(() => []);
  const globalPicked = () => assigned.flat();

  for (let round = 0; round < 6; round++) {
    const order = themeKeys
      .map((_, i) => i)
      .sort((a, b) => {
        const bestA = Math.max(0, ...candidates.filter((id) => isLegalWith(globalPicked(), id)).map((id) => scoreOf(a, id)));
        const bestB = Math.max(0, ...candidates.filter((id) => isLegalWith(globalPicked(), id)).map((id) => scoreOf(b, id)));
        return bestA - bestB;
      });
    for (const thIdx of order) {
      const allUsed = globalPicked();
      const legal = candidates.filter((id) => isLegalWith(allUsed, id));
      legal.sort((a, b) => {
        const avgOtherA = themeKeys.reduce((acc, _, j) => (j === thIdx ? acc : acc + scoreOf(j, a)), 0) / 5;
        const avgOtherB = themeKeys.reduce((acc, _, j) => (j === thIdx ? acc : acc + scoreOf(j, b)), 0) / 5;
        return scoreOf(thIdx, b) - avgOtherB * 0.35 - (scoreOf(thIdx, a) - avgOtherA * 0.35) || scoreOf(thIdx, b) - scoreOf(thIdx, a);
      });
      if (legal[0] != null) assigned[thIdx].push(legal[0]);
    }
  }

  let improved = true;
  let iter = 0;
  while (improved && iter < 60) {
    improved = false;
    iter++;
    for (let t1 = 0; t1 < 6; t1++) {
      for (let t2 = t1 + 1; t2 < 6; t2++) {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 6; j++) {
            const a = assigned[t1][i];
            const b = assigned[t2][j];
            if (scoreOf(t1, b) + scoreOf(t2, a) > scoreOf(t1, a) + scoreOf(t2, b)) {
              assigned[t1][i] = b;
              assigned[t2][j] = a;
              improved = true;
            }
          }
        }
      }
    }
    const allUsed = globalPicked();
    for (let t = 0; t < 6; t++) {
      for (let i = 0; i < 6; i++) {
        const cur = assigned[t][i];
        let bestId = cur;
        let bestScore = scoreOf(t, cur);
        for (const cand of candidates) {
          const s = scoreOf(t, cand);
          if (s > bestScore && isLegalWith(allUsed, cand, [cur])) {
            bestScore = s;
            bestId = cand;
          }
        }
        if (bestId !== cur) {
          assigned[t][i] = bestId;
          const idx = allUsed.indexOf(cur);
          if (idx >= 0) allUsed[idx] = bestId;
          improved = true;
        }
      }
    }
  }
  return { assigned, candidates };
}

async function verifyAndSaveTop20(pool, themeKeys, top20Data, plansList, t0, limit = 26) {
  const candidatesSorted = [...plansList].sort((a, b) => (b.fastTotalShardEq ?? b.r5TotalShardEq ?? 0) - (a.fastTotalShardEq ?? a.r5TotalShardEq ?? 0));
  const shortlist = candidatesSorted.slice(0, limit);
  const verified = [];
  for (const plan of shortlist) {
    const perTheme = await Promise.all(
      themeKeys.map(async (tk, ti) => {
        const pair = plan.teamsByTheme ? plan.teamsByTheme[ti] : plan.byTheme.find((b) => b.themeKey === tk).teams;
        const [tA, tB] = await Promise.all([
          pool.call(tk, { kind: 'eval-3-r0-r5', ids3: pair[0] }),
          pool.call(tk, { kind: 'eval-3-r0-r5', ids3: pair[1] }),
        ]);
        return { themeKey: tk, teams: [tA, tB], pair };
      })
    );
    const allTrips = perTheme.flatMap((x) => x.teams);
    const r5TotalShardEq = allTrips.reduce((a, t) => a + t.r5ShardEq, 0);
    const r5AvgFloor = +(allTrips.reduce((a, t) => a + t.r5AvgFloor, 0) / allTrips.length).toFixed(1);
    const r0TotalShardEq = allTrips.reduce((a, t) => a + t.r0ShardEq, 0);
    const r0AvgFloor = +(allTrips.reduce((a, t) => a + t.r0AvgFloor, 0) / allTrips.length).toFixed(1);
    verified.push({
      ids: plan.ids36 || plan.ids,
      byTheme: perTheme.map((x) => ({ themeKey: x.themeKey, teams: x.pair })),
      r5TotalShardEq,
      r5AvgFloor,
      r0TotalShardEq,
      r0AvgFloor,
    });
  }

  verified.sort((a, b) => b.r5TotalShardEq - a.r5TotalShardEq || b.r5AvgFloor - a.r5AvgFloor);
  const finalTop20 = verified.slice(0, 20).map((item, idx) => ({ rank: idx + 1, ...item }));
  const uniqueMons = new Set(finalTop20.flatMap((x) => x.ids));
  console.log(`  ✓ 全局 Top 20 完成: #1 R5碎片=${finalTop20[0].r5TotalShardEq} (均层=${finalTop20[0].r5AvgFloor} / R0碎片=${finalTop20[0].r0TotalShardEq}), #20 R5碎片=${finalTop20[19].r5TotalShardEq}, 累计覆盖 ${uniqueMons.size} 只不同宝可梦`);

  top20Data.undergroundGlobalTop20 = finalTop20;
  top20Data.counts = {
    ...(top20Data.counts || {}),
    undergroundMode: 'global36-top20',
    undergroundGlobalPlans: finalTop20.length,
  };
  top20Data.undergroundSolvedAt = new Date().toISOString();
  fs.writeFileSync(TOP20_PATH, JSON.stringify(top20Data), 'utf8');
  console.log(`✓ 已更新 ${TOP20_PATH} (总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

async function runAugmentForms(pool, g, themeKeys, top20Data, t0) {
  const existing = top20Data.undergroundGlobalTop20 || [];
  if (!existing.length) throw new Error('endgame-top20.json 尚无 undergroundGlobalTop20 数据，请先完整运行');

  const dexList = Object.values(g.Game.DEX || {}).filter(
    (d) =>
      d?.id &&
      d.num <= 649 &&
      !(g.EVOLUTIONS?.[d.id]?.length && !d.legendary && !d.mythical) &&
      Math.floor(d.id / 100) !== 493 &&
      d.id !== 493 &&
      d.id < 90000 &&
      !g.SPECIALS?.has?.(d.id) &&
      Math.floor(d.id / 100) !== 201
  );
  const byFormGroup = new Map();
  for (const d of dexList) {
    const sng = g.FORMS?.single?.(d.id) || `sp:${d.id}`;
    if (!byFormGroup.has(sng)) byFormGroup.set(sng, []);
    byFormGroup.get(sng).push(d.id);
  }

  const plansBySig = new Map();
  const addPlan = (plan) => {
    const ids = plan.ids || plan.ids36;
    const sig = [...ids].sort((a, b) => a - b).join(',');
    if (!plansBySig.has(sig)) plansBySig.set(sig, plan);
  };
  for (const p of existing) addPlan(p);

  console.log(`[增量补测] 基于现有 ${existing.length} 套方案生成同形态变体替换（如 焰白/暗黑酋雷姆、四卡带盖诺赛克特、灵兽形态等）...`);
  for (const basePlan of existing.slice(0, 12)) {
    for (let bi = 0; bi < basePlan.byTheme.length; bi++) {
      const th = basePlan.byTheme[bi];
      for (let ti = 0; ti < th.teams.length; ti++) {
        for (let si = 0; si < th.teams[ti].length; si++) {
          const curId = th.teams[ti][si];
          const sng = g.FORMS?.single?.(curId) || `sp:${curId}`;
          const alts = (byFormGroup.get(sng) || []).filter((id) => id !== curId);
          for (const altId of alts) {
            const nextByTheme = basePlan.byTheme.map((b, bIdx) => ({
              themeKey: b.themeKey,
              teams: b.teams.map((tm, tIdx) =>
                bIdx === bi && tIdx === ti ? tm.map((id, sIdx) => (sIdx === si ? altId : id)) : [...tm]
              ),
            }));
            const nextIds = nextByTheme.flatMap((b) => b.teams.flat());
            if (nextIds.length !== 36 || new Set(nextIds).size !== 36) continue;
            addPlan({
              ids: nextIds,
              byTheme: nextByTheme,
              fastTotalShardEq: basePlan.r5TotalShardEq,
            });
          }
        }
      }
    }
  }
  console.log(`  ✓ 待精确核验去重方案共 ${plansBySig.size} 套（复用 Worker 缓存）...`);
  await verifyAndSaveTop20(pool, themeKeys, top20Data, [...plansBySig.values()], t0, 80);
}

async function main() {
  const t0 = Date.now();
  const augmentForms = process.argv.includes('--augment-forms');
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const ugFull = JSON.parse(fs.readFileSync(UG_FULL_PATH, 'utf8'));
  const top20Data = JSON.parse(fs.readFileSync(TOP20_PATH, 'utf8'));
  const themeKeys = (g.CONFIG.UNDERGROUND.THEMES || []).map((t) => t.key);
  const isLegalWith = buildLegalityChecker(g);
  const pool = new ThemeWorkerPool(themeKeys);

  try {
    if (augmentForms) {
      await runAugmentForms(pool, g, themeKeys, top20Data, t0);
      return;
    }

    console.log('[1/3] 初始化 6 洞窟单卡池...');
    const poolResults = await Promise.all(themeKeys.map((tk) => pool.call(tk, { kind: 'eval-pools' })));
    const scoreOf = (thIdx, id) => poolResults[thIdx].r5ScoreById?.[id] || 0;

    // 收集去重后的全局 36 人方案（key = 排序后的 36 只 ID）
    const plansBySig = new Map();
    const registerAssigned = async (assigned, themeEvalsInput = null) => {
      const flat = assigned.flat();
      if (flat.length !== 36 || new Set(flat).size !== 36) return null;
      const sig = [...flat].sort((a, b) => a - b).join(',');
      if (plansBySig.has(sig)) return plansBySig.get(sig);
      const themeEvals =
        themeEvalsInput ||
        (await Promise.all(themeKeys.map((tk, ti) => pool.call(tk, { kind: 'eval-6-fast', ids6: assigned[ti], light: true }))));
      const fastTotalShardEq = themeEvals.reduce((a, x) => a + x.totalShardEq, 0);
      const entry = {
        sig,
        ids36: [...flat],
        assigned: assigned.map((arr) => [...arr]),
        teamsByTheme: themeEvals.map((ev) => ev.teams.map((t) => [...t.ids])),
        fastTotalShardEq,
      };
      plansBySig.set(sig, entry);
      return entry;
    };

    // 种子 #1：来自 underground-full.json 已求出的含传说全局 36 人最优阵容
    const seedAssigned = themeKeys.map((tk) => {
      const th = ugFull.themes.find((x) => x.key === tk);
      return (th?.pushWithLegendTeams || []).flatMap((tm) => tm.ids);
    });
    const seedEntry = await registerAssigned(seedAssigned);
    console.log(`  ✓ 种子 #1（含传说全局 36 人）R5 速评总碎片=${seedEntry?.fastTotalShardEq}`);

    console.log('[2/3] 生成多路替补与禁用核心重优化方案以收集 Top 20 套...');
    // 2A. 基于种子做单槽位高潜未入选替补试探（各洞窟并联，取较弱 2 槽 × 最强 3 名未入选替补）
    const seedAll = seedAssigned.flat();
    const { candidates: allCands } = solveGreedy36(poolResults, isLegalWith);
    const seedEvals = await Promise.all(themeKeys.map((tk, ti) => pool.call(tk, { kind: 'eval-6-fast', ids6: seedAssigned[ti], light: true })));

    await Promise.all(
      themeKeys.map(async (tk, ti) => {
        const slotOrder = seedAssigned[ti]
          .map((id, idx) => ({ idx, sc: scoreOf(ti, id) }))
          .sort((a, b) => a.sc - b.sc)
          .slice(0, 2)
          .map((x) => x.idx);
        for (const slot of slotOrder) {
          const curId = seedAssigned[ti][slot];
          // 忽略当前槽位待替换原宠，允许同形态变体（如 暗黑/焰白酋雷姆）竞争该槽位
          const unused = allCands
            .filter((id) => id !== curId && isLegalWith(seedAll, id, [curId]))
            .sort((a, b) => scoreOf(ti, b) - scoreOf(ti, a))
            .slice(0, 4);
          for (const cand of unused) {
            const next6 = [...seedAssigned[ti]];
            next6[slot] = cand;
            const nextAssigned = seedAssigned.map((arr, idx) => (idx === ti ? next6 : arr));
            const ev = await pool.call(tk, { kind: 'eval-6-fast', ids6: next6, light: true });
            const nextEvals = seedEvals.map((x, idx) => (idx === ti ? ev : x));
            await registerAssigned(nextAssigned, nextEvals);
          }
        }
      })
    );
    console.log(`  2A 单槽替补完成：累计 ${plansBySig.size} 套，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    // 2B. 逐一禁用种子中前 8 名高分主力重求解，拉出二线替补阵容
    const rankedSeed = seedAssigned
      .flatMap((arr, ti) => arr.map((id) => ({ id, sc: scoreOf(ti, id) })))
      .sort((a, b) => b.sc - a.sc)
      .slice(0, 8);
    for (let k = 0; k < rankedSeed.length; k++) {
      const { assigned } = solveGreedy36(poolResults, isLegalWith, new Set([rankedSeed[k].id]));
      await registerAssigned(assigned);
    }
    console.log(`  2B 禁用重求解完成：累计 ${plansBySig.size} 套，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    // 2C. 跨洞窟单对互换（选取互换理论收益最高的 Top 6 对检验）
    const swapList = [];
    for (let t1 = 0; t1 < 6; t1++) {
      for (let t2 = t1 + 1; t2 < 6; t2++) {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 6; j++) {
            const a = seedAssigned[t1][i];
            const b = seedAssigned[t2][j];
            const delta = scoreOf(t1, b) + scoreOf(t2, a) - (scoreOf(t1, a) + scoreOf(t2, b));
            if (delta >= -20) swapList.push({ t1, t2, i, j, a, b, delta });
          }
        }
      }
    }
    swapList.sort((x, y) => y.delta - x.delta);
    for (const sc of swapList.slice(0, 6)) {
      const next1 = [...seedAssigned[sc.t1]];
      const next2 = [...seedAssigned[sc.t2]];
      next1[sc.i] = sc.b;
      next2[sc.j] = sc.a;
      const [ev1, ev2] = await Promise.all([
        pool.call(themeKeys[sc.t1], { kind: 'eval-6-fast', ids6: next1, light: true }),
        pool.call(themeKeys[sc.t2], { kind: 'eval-6-fast', ids6: next2, light: true }),
      ]);
      const nextAssigned = seedAssigned.map((arr, idx) => (idx === sc.t1 ? next1 : idx === sc.t2 ? next2 : arr));
      const nextEvals = seedEvals.map((x, idx) => (idx === sc.t1 ? ev1 : idx === sc.t2 ? ev2 : x));
      await registerAssigned(nextAssigned, nextEvals);
    }

    const candidatesSorted = [...plansBySig.values()].sort((a, b) => b.fastTotalShardEq - a.fastTotalShardEq);
    console.log(`  ✓ 共评估 ${candidatesSorted.length} 套不重样全局 36 人组合，最高=${candidatesSorted[0]?.fastTotalShardEq}，第20名=${candidatesSorted[Math.min(19, candidatesSorted.length - 1)]?.fastTotalShardEq}`);
    console.log('[3/3] 对候选全局组合的 12 支小队复核精确 R5 均层与 R0 碎片收益...');
    await verifyAndSaveTop20(pool, themeKeys, top20Data, candidatesSorted, t0);
  } finally {
    await pool.terminateAll();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
