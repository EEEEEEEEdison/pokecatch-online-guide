/**
 * 6 核并行求解「地下通道（Underground）」全 6 大主题：
 * 1. 单主题 8 队裸 R0 零重复轮换梯队（含最优起步层收益测算）
 * 2. 全局 6 副本 12 队（36 只宝可梦全局互不重复）冲层配置（含传说 / 不含传说各一套，R0 vs R5 满配 + 全起步层收益对比）
 * 3. 高效单卡池（12 传说 + 24 非传说）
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

function runWorkerBatch(tasks) {
  return Promise.all(
    tasks.map(
      (task, idx) =>
        new Promise((resolve, reject) => {
          const w = new Worker(WORKER_PATH);
          w.on('message', (msg) => {
            w.terminate();
            if (msg.ok) resolve(msg.result);
            else reject(new Error(msg.error));
          });
          w.on('error', reject);
          w.postMessage({ id: idx + 1, ...task });
        })
    )
  );
}

/**
 * 全局 6 副本 36 只互不重复配对求解（每副本 6 只 = 2 支 3 人队，6 副本共 36 只 0 冲突）
 * 目标：最大化 6 副本整体 R5 单卡推进力总和，并通过跨副本交换 + 替补池替换做局部最优收敛
 */
function solveGlobal36Assignment(poolResults, g, { allowLegend }) {
  const themeKeys = poolResults.map((r) => r.key);
  const candidateSet = new Set();
  for (const r of poolResults) {
    for (const [idStr] of Object.entries(r.r5ScoreById || {})) {
      const id = Number(idStr);
      const d = g.Game.DEX[id];
      const isLeg = Boolean(d?.legendary || d?.mythical);
      if (!allowLegend && isLeg) continue;
      candidateSet.add(id);
    }
  }
  const candidates = [...candidateSet];

  const isLegalWith = (list, candidateId, ignoreIds = []) => {
    const ignoreSet = new Set(ignoreIds);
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

  const scoreOf = (thIdx, id) => poolResults[thIdx].r5ScoreById?.[id] || 0;

  // 1. 轮转贪心初始化：每轮按每副本在当前可用池中的“最优特化差值”轮流选 1 只，确保 6 副本均衡不偏科
  const assigned = themeKeys.map(() => []);
  const globalPicked = () => assigned.flat();

  for (let round = 0; round < 6; round++) {
    // 优先给当前可用上限相对低的副本挑选核心，防止被泛用卡全抢走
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
        // 综合分 = 本副本得分 - 其余副本均分 * 0.35（把专精留给最吃它的副本）
        const avgOtherA =
          themeKeys.reduce((acc, _, j) => (j === thIdx ? acc : acc + scoreOf(j, a)), 0) / Math.max(1, themeKeys.length - 1);
        const avgOtherB =
          themeKeys.reduce((acc, _, j) => (j === thIdx ? acc : acc + scoreOf(j, b)), 0) / Math.max(1, themeKeys.length - 1);
        const valA = scoreOf(thIdx, a) - avgOtherA * 0.35;
        const valB = scoreOf(thIdx, b) - avgOtherB * 0.35;
        return valB - valA || scoreOf(thIdx, b) - scoreOf(thIdx, a);
      });
      if (legal[0] != null) assigned[thIdx].push(legal[0]);
    }
  }

  // 2. 局部搜索：跨副本两两交换 + 未入选候选替换，最大化 6 副本总分
  let improved = true;
  let iter = 0;
  while (improved && iter < 80) {
    improved = false;
    iter++;

    // 2a. 跨副本交换
    for (let t1 = 0; t1 < 6; t1++) {
      for (let t2 = t1 + 1; t2 < 6; t2++) {
        for (let i = 0; i < assigned[t1].length; i++) {
          for (let j = 0; j < assigned[t2].length; j++) {
            const a = assigned[t1][i];
            const b = assigned[t2][j];
            const before = scoreOf(t1, a) + scoreOf(t2, b);
            const after = scoreOf(t1, b) + scoreOf(t2, a);
            if (after > before) {
              assigned[t1][i] = b;
              assigned[t2][j] = a;
              improved = true;
            }
          }
        }
      }
    }

    // 2b. 用未入选候选替换当前 36 只中的任意一只
    const allUsed = globalPicked();
    for (let t = 0; t < 6; t++) {
      for (let i = 0; i < assigned[t].length; i++) {
        const cur = assigned[t][i];
        const curScore = scoreOf(t, cur);
        let bestId = cur;
        let bestScore = curScore;
        for (const cand of candidates) {
          const s = scoreOf(t, cand);
          if (s > bestScore && isLegalWith(allUsed, cand, [cur])) {
            bestScore = s;
            bestId = cand;
          }
        }
        if (bestId !== cur) {
          assigned[t][i] = bestId;
          const idxInAll = allUsed.indexOf(cur);
          if (idxInAll >= 0) allUsed[idxInAll] = bestId;
          improved = true;
        }
      }
    }
  }

  // 每个副本内的 6 只按 R5 单卡强弱分为第 1 冲层队（前 3 只）与第 2 冲层队（后 3 只）
  const out = {};
  for (let t = 0; t < themeKeys.length; t++) {
    const sorted6 = [...assigned[t]].sort((a, b) => scoreOf(t, b) - scoreOf(t, a));
    out[themeKeys[t]] = [sorted6.slice(0, 3), sorted6.slice(3, 6)];
  }
  return out;
}

async function main() {
  const t0 = Date.now();
  const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const ugCfg = g.CONFIG.UNDERGROUND;
  const themeKeys = (ugCfg.THEMES || []).map((t) => t.key);
  console.log(`阶段 1/2：启动 ${themeKeys.length} 核并行求解 6 副本单卡池与 8 队裸 R0 轮换梯队...`);

  const poolResults = await runWorkerBatch(themeKeys.map((themeKey) => ({ kind: 'eval-pools', themeKey })));
  for (const r of poolResults) {
    console.log(
      `  ✓ ${THEME_SHORT_ZH[r.key] || r.key} 轮换完成 · 含传说 R0 1队 ${r.withLegendTeams[0]?.bestAvgFloor}层(起${r.withLegendTeams[0]?.bestFromFloor}) | 纯非传说 R0 1队 ${r.nonLegendTeams[0]?.bestAvgFloor}层(起${r.nonLegendTeams[0]?.bestFromFloor}) (${((Date.now() - t0) / 1000).toFixed(1)}s)`
    );
  }

  console.log('\n阶段 2/2：全局求解 6 副本 × 2 队（36 只互不重复）冲层配置，并实测裸 R0 vs 满配 R5 起步层收益...');
  const globalWithLegend = solveGlobal36Assignment(poolResults, g, { allowLegend: true });
  const globalNonLegend = solveGlobal36Assignment(poolResults, g, { allowLegend: false });

  // 验证 36 只全局互不重复
  const verifyUnique36 = (map, label) => {
    const allIds = Object.values(map).flat(2);
    const fams = new Set(allIds.map((id) => g.Game.candyFamily?.(id) ?? id));
    const singles = new Set(allIds.map((id) => g.FORMS?.single?.(id) || `sp:${id}`));
    console.log(`  [${label}] 总人数=${allIds.length}，去重ID=${new Set(allIds).size}，去重进化链=${fams.size}，去重形态=${singles.size}`);
    if (allIds.length !== 36 || new Set(allIds).size !== 36 || fams.size !== 36 || singles.size !== 36) {
      throw new Error(`${label} 全局不重复校验失败！`);
    }
  };
  verifyUnique36(globalWithLegend, '含传说冲层 36 只');
  verifyUnique36(globalNonLegend, '不含传说冲层 36 只');

  const pushResults = await runWorkerBatch(
    themeKeys.map((themeKey) => ({
      kind: 'eval-push-teams',
      themeKey,
      withLegendIds6: globalWithLegend[themeKey].flat(),
      nonLegendIds6: globalNonLegend[themeKey].flat()
    }))
  );
  const pushByKey = new Map(pushResults.map((r) => [r.key, r]));

  const themes = poolResults.map((r) => {
    const p = pushByKey.get(r.key);
    const { r0ScoreById, r5ScoreById, ...rest } = r;
    const t1Leg = p.pushWithLegendTeams[0];
    const t1Non = p.pushNonLegendTeams[0];
    console.log(
      `  ✓ ${THEME_SHORT_ZH[r.key] || r.key} 冲层实测 · 含传说1队 R0:${t1Leg.r0.avgFloor}层(起${t1Leg.r0.bestFromFloor}) / R5:${t1Leg.r5.avgFloor}层(最高${t1Leg.r5.maxFloor},最优起${t1Leg.r5.bestFromFloor}层=${t1Leg.r5.shardEq}碎片等值) | 纯非传说1队 R5:${t1Non.r5.avgFloor}层(最优起${t1Non.r5.bestFromFloor}层)`
    );
    return {
      ...rest,
      zh: THEME_ZH[r.key] || r.key,
      shortZh: THEME_SHORT_ZH[r.key] || r.key,
      pushWithLegendTeams: p.pushWithLegendTeams,
      pushNonLegendTeams: p.pushNonLegendTeams
    };
  });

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
      startFloors: [1, ...(ugCfg.START_FLOORS || [])],
      startBonus: ugCfg.START_BONUS || {}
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
