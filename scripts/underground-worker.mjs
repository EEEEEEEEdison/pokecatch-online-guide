/**
 * 地下通道（Underground）并行求解 Worker
 * 严格遵循原版 g.Underground.simulate(teamMons, themeObj, fromFloor) 与 CONFIG.UNDERGROUND.LOOT：
 * - 零传说闪（传说/幻兽 shiny = false），合法单味（按图鉴推荐口味 +20% / 嫌弃废攻 -20%）
 * - 严格遵守同族唯一 / FORMS.single / TEAM_APART
 * 支持两阶段任务：
 * 1. eval-pools：求解单主题 R0 / R5 单卡效率池 + 单主题 8 队裸 R0 零重复轮换梯队（含最优起步层）
 * 2. eval-push-teams：对全局 6 副本互不重复分配的 2 支含传说 + 2 支不含传说冲层队，实测裸 R0 与拉满极限 R5 在全起步层下的到达层数与期望收益
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parentPort } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../docs/.vitepress/data');
const POKEDEX_PATH = path.join(DATA_DIR, 'pokedex-full.json');
const META_PATH = path.join(DATA_DIR, 'meta.json');

const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();
g.Game.save = () => {};

const pdData = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
const pokedexTasteMap = new Map();
for (const p of pdData.list || []) {
  if (p.tasteRec?.main) {
    pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
  }
}
const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
const typeZhMap = Object.fromEntries(Object.entries(siteMeta.types || {}).map(([k, v]) => [k, v.zh]));

const ugCfg = g.CONFIG.UNDERGROUND;
const lootCfg = ugCfg.LOOT;
const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
const GEM_PRICE = ugCfg.GEM_PRICE || [100, 170, 340, 1000];
const GEODE_UP = ugCfg.GEODE_UP || [0.1, 0.06, 0.03];
const GEODE_SHARD_EQ = [
  (1 - (GEODE_UP[0] || 0)) * GEM_PRICE[0] + (GEODE_UP[0] || 0) * GEM_PRICE[1],
  (1 - (GEODE_UP[1] || 0)) * GEM_PRICE[1] + (GEODE_UP[1] || 0) * GEM_PRICE[2],
  (1 - (GEODE_UP[2] || 0)) * GEM_PRICE[2] + (GEODE_UP[2] || 0) * GEM_PRICE[3],
  GEM_PRICE[3]
];

const LEGEND_SET = new Set();
const LEG_POOL = [];
const NON_LEG_POOL = [];

for (const d of Object.values(g.Game.DEX || {})) {
  if (!d?.id) continue;
  const base = g.FORMS?.baseOf?.(d.id) ?? d.id;
  if (base === 493 || d.id === 493 || Math.floor(d.id / 100) === 493) continue;
  if (d.id === 90025 || d.isUnown || Math.floor(d.id / 100) === 201) continue;
  if (d.num > 649) continue;
  const evos = g.EVOLUTIONS?.[d.id];
  if (evos?.length && !d.legendary && !d.mythical) continue;
  if (d.legendary || d.mythical) {
    LEGEND_SET.add(d.id);
    LEG_POOL.push(d.id);
  } else {
    NON_LEG_POOL.push(d.id);
  }
}

const TIERS = {
  r0: { shiny: false, taste: false, rank: 0 },
  r5: { shiny: true, taste: true, rank: ugCfg.RANK_MAX || 5 }
};

function getFlavorOff(id) {
  const cached = pokedexTasteMap.get(id);
  if (cached) return cached;
  const st = g.Game.DEX[id]?.stats || { atk: 100, spa: 100 };
  return st.atk >= st.spa ? 'atk' : 'spa';
}

function getFlavorZh(id) {
  return getFlavorOff(id) === 'spa' ? '涩' : '辣';
}

function makeMonObj(id, tierKey, uidSuffix) {
  const tier = TIERS[tierKey];
  const isLeg = LEGEND_SET.has(id);
  const mainOff = getFlavorOff(id);
  const dump = mainOff === 'atk' ? 'spa' : 'atk';
  const mon = g.Game.makeMon(id, 100, { shiny: isLeg ? false : tier.shiny });
  mon.uid = `ug_${uidSuffix}_${id}`;
  mon.reg = 'sinnoh';
  mon.rank = tier.rank;
  if (tier.taste) {
    mon.taste = { h: dump, up: { [mainOff]: TASTE_MAX }, sw: {}, n: TASTE_MAX };
  }
  mon.hp = g.Game.maxHp(mon);
  return mon;
}

function canAddMon(picked, id) {
  if (picked.includes(id)) return false;
  const fam = g.Game.candyFamily?.(id) ?? id;
  for (const p of picked) {
    if ((g.Game.candyFamily?.(p) ?? p) === fam) return false;
    const pk = g.FORMS?.single?.(p) || `sp:${p}`;
    const ik = g.FORMS?.single?.(id) || `sp:${id}`;
    if (pk === ik) return false;
  }
  for (const [a, blist] of g.CONFIG.TEAM_APART || []) {
    if ((id === a && picked.some((p) => blist.includes(p))) || (blist.includes(id) && picked.includes(a))) return false;
  }
  return true;
}

function analyticScoreAgainstTypes(id, foeTypesList, rank = 0) {
  const G = g.Game;
  const dex = G.DEX[id];
  if (!dex) return 0;
  const isLeg = LEGEND_SET.has(id);
  const mon = G.makeMon(id, 100, { shiny: rank > 0 && !isLeg, rank });
  if (rank > 0) {
    const mainOff = getFlavorOff(id);
    const dump = mainOff === 'atk' ? 'spa' : 'atk';
    mon.taste = { h: dump, up: { [mainOff]: TASTE_MAX }, sw: {}, n: TASTE_MAX };
  }
  const st = G.statsOf(mon);
  let sum = 0;
  for (const fType of foeTypesList) {
    const mv = G.bestMoveAgainst(mon, [fType]);
    const off = mv.cat === 'phys' ? st.atk : st.spa;
    const eff = g.TYPE_CHART[mv.type]?.[fType] ?? 1;
    const stab = dex.types.includes(mv.type) ? 1.5 : 1;
    const dps = (mv.power || 40) * ((mv.acc || 100) / 100) * stab * eff * off;
    let dmgTaken = 1;
    for (const mt of dex.types) dmgTaken *= g.TYPE_CHART[fType]?.[mt] ?? 1;
    const bulk = (st.hp * ((st.def + st.spd) / 2)) / Math.max(0.25, dmgTaken);
    sum += dps * Math.pow(bulk, 0.35);
  }
  return sum / Math.max(1, foeTypesList.length);
}

/**
 * 基于原版 LOOT 表与 START_BONUS 计算单趟期望掉落（无抽样抖动）
 */
function calcExpectedLoot(fromFloor, reachedFloor) {
  if (reachedFloor < fromFloor) {
    return { directShards: 0, geodeShards: 0, shardEq: 0, g2: 0, g3: 0, gold: 0 };
  }
  const bonus = +(ugCfg.START_BONUS?.[fromFloor] || 1);
  let directShards = 0;
  let geodeShards = 0;
  let gold = 0;
  let g2 = 0;
  let g3 = 0;
  for (let f = fromFloor; f <= reachedFloor; f++) {
    let b = 0;
    lootCfg.BANDS.forEach((lim, idx) => {
      if (f >= lim) b = idx;
    });
    gold += lootCfg.FIGHT[b] * bonus;

    const wallPool = lootCfg.ITEMS.filter((it) => it.w[b] > 0 && !it.guard);
    const wallTot = wallPool.reduce((a, x) => a + x.w[b], 0);
    const wallRolls = lootCfg.WALL_ROLLS * bonus;
    for (const it of wallPool) {
      const p = it.w[b] / wallTot;
      if (it.kind === 'shards') directShards += wallRolls * p * lootCfg.SHARDS[b];
      if (it.kind === 'money') gold += wallRolls * p * lootCfg.MONEY[b];
    }

    if (ugCfg.GUARD_EVERY && f % ugCfg.GUARD_EVERY === 0) {
      directShards += lootCfg.GUARD_SHARDS[b] * bonus;
      // 剔除集齐后不再掉落的石板，保留其它常规掉落池
      const gPool = lootCfg.ITEMS.filter((it) => it.w[b] > 0 && it.kind !== 'plate');
      const gTot = gPool.reduce((a, x) => a + x.w[b], 0);
      const gRolls = lootCfg.GUARD_ROLLS * bonus;
      for (const it of gPool) {
        const p = it.w[b] / gTot;
        if (it.kind === 'shards') directShards += gRolls * p * lootCfg.SHARDS[b] * lootCfg.GUARD_MULT;
        if (it.kind === 'money') gold += gRolls * p * lootCfg.MONEY[b] * lootCfg.GUARD_MULT;
        if (it.kind === 'geode') {
          geodeShards += gRolls * p * (GEODE_SHARD_EQ[it.tier] || 0);
          if (it.tier === 2) g2 += gRolls * p;
          if (it.tier === 3) g3 += gRolls * p;
        }
      }
    }
  }
  return {
    directShards: +directShards.toFixed(1),
    geodeShards: Math.round(geodeShards),
    shardEq: Math.round(directShards + geodeShards),
    g2: +g2.toFixed(2),
    g3: +g3.toFixed(2),
    gold: Math.round(gold)
  };
}

async function simTeam(ids, themeObj, tierKey, fromFloor = 1, runs = 3) {
  let floorSum = 0;
  let maxFloor = 0;
  let endStepsSum = 0;
  for (let r = 0; r < runs; r++) {
    const mons = ids.map((id, i) => makeMonObj(id, tierKey, `${r}_${i}`));
    const res = await g.Underground.simulate(mons, themeObj, fromFloor);
    const fl = res?.floors ?? res?.floor ?? res?.reached ?? 0;
    floorSum += fl;
    if (fl > maxFloor) maxFloor = fl;
    endStepsSum += res?.end ?? res?.steps ?? 0;
  }
  const avgFloor = Math.round(floorSum / runs);
  const durationMin = Math.max(1, Math.round(((endStepsSum / runs) * ugCfg.STEP_MS) / 60000));
  const loot = calcExpectedLoot(fromFloor, avgFloor);
  const shardEqPerHour = Math.round((loot.shardEq * 60) / durationMin);
  return {
    fromFloor,
    avgFloor,
    maxFloor,
    durationMin,
    shardEqPerHour,
    ...loot
  };
}

async function evalTeamAcrossStarts(ids, themeObj, tierKey, startList, runs = 3) {
  const byFromFloor = [];
  for (const ff of startList) {
    byFromFloor.push(await simTeam(ids, themeObj, tierKey, ff, runs));
  }
  // 单趟期望碎片等值收益最大者为最优起步层（若收益相同取更快/更高起步层）
  let best = byFromFloor[0];
  for (const row of byFromFloor) {
    if (row.shardEq > best.shardEq || (row.shardEq === best.shardEq && row.durationMin < best.durationMin)) {
      best = row;
    }
  }
  const from1 = byFromFloor.find((x) => x.fromFloor === 1) || byFromFloor[0];
  return {
    bestFromFloor: best.fromFloor,
    avgFloor: best.avgFloor,
    maxFloor: best.maxFloor,
    from1AvgFloor: from1.avgFloor,
    from1MaxFloor: from1.maxFloor,
    shardEq: best.shardEq,
    directShards: best.directShards,
    g2: best.g2,
    g3: best.g3,
    gold: best.gold,
    durationMin: best.durationMin,
    shardEqPerHour: best.shardEqPerHour,
    byFromFloor
  };
}

async function initEngineForTheme(themeKey) {
  await eng.runOnce(
    {
      mode: 'underground',
      theme: themeKey,
      fromFloor: 1,
      team: [
        { id: 384, level: 100 },
        { id: 150, level: 100 },
        { id: 445, level: 100 }
      ]
    },
    310000 + themeKey.length * 97,
    false
  );
  return g.Underground.themeOf(themeKey);
}

function buildMonEntry(id, soloR0, soloR5) {
  const dex = g.Game.DEX[id];
  return {
    id,
    nameZh: eng.getMonName(id),
    types: dex.types || [],
    typesZh: (dex.types || []).map((t) => typeZhMap[t] || t),
    flavorZh: getFlavorZh(id),
    isLegend: LEGEND_SET.has(id),
    soloR0,
    soloR5
  };
}

async function handleEvalPools(themeKey) {
  const themeObj = await initEngineForTheme(themeKey);
  const foeTypes = themeObj.types || [];

  // 1. 解析初筛后实测 R0 与 R5 单卡推进力
  const legR0Cand = [...LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes, 0) - analyticScoreAgainstTypes(a, foeTypes, 0))
    .slice(0, 20);
  const nonLegR0Cand = [...NON_LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes, 0) - analyticScoreAgainstTypes(a, foeTypes, 0))
    .slice(0, 44);
  const legR5Cand = [...LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes, 5) - analyticScoreAgainstTypes(a, foeTypes, 5))
    .slice(0, 20);
  const nonLegR5Cand = [...NON_LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes, 5) - analyticScoreAgainstTypes(a, foeTypes, 5))
    .slice(0, 36);

  const r0ScoreById = {};
  const r5ScoreById = {};

  for (const id of new Set([...legR0Cand, ...nonLegR0Cand])) {
    const res = await simTeam([id, id, id], themeObj, 'r0', 1, 2);
    r0ScoreById[id] = res.avgFloor;
  }
  for (const id of new Set([...legR5Cand, ...nonLegR5Cand])) {
    const res = await simTeam([id, id, id], themeObj, 'r5', 100, 2);
    r5ScoreById[id] = res.avgFloor;
  }

  // 构建 R0 单主题去重池（用于 8 队裸 R0 轮换梯队）
  const pickUnique = (ids, scoreMap, limit) => {
    const sorted = [...ids].sort((a, b) => (scoreMap[b] || 0) - (scoreMap[a] || 0));
    const pickedIds = [];
    for (const id of sorted) {
      if (pickedIds.length >= limit) break;
      if (canAddMon(pickedIds, id)) pickedIds.push(id);
    }
    return pickedIds;
  };

  const legR0Ids = pickUnique(legR0Cand, r0ScoreById, 12);
  const nonLegR0Ids = pickUnique(nonLegR0Cand, r0ScoreById, 24);
  const mergedR0Candidates = [...legR0Ids, ...nonLegR0Ids].sort(
    (a, b) => (r0ScoreById[b] || 0) - (r0ScoreById[a] || 0)
  );
  const mergedR0Ids24 = pickUnique(mergedR0Candidates, r0ScoreById, 24);

  // 高效单卡池：合并展示 12 传说 + 24 非传说（以 R5 冲层与 R0 兼顾排序，供玩家手头挑 3 只）
  const legPoolIds = pickUnique([...new Set([...legR5Cand, ...legR0Cand])], r5ScoreById, 12);
  const nonLegPoolIds = pickUnique([...new Set([...nonLegR5Cand, ...nonLegR0Cand])], r5ScoreById, 24);
  const legPool = legPoolIds.map((id) => buildMonEntry(id, r0ScoreById[id] || 0, r5ScoreById[id] || 0));
  const nonLegPool = nonLegPoolIds.map((id) => buildMonEntry(id, r0ScoreById[id] || 0, r5ScoreById[id] || 0));

  // 2. 构建单主题 8 队裸 R0 零重复轮换梯队，并实测最优起步层（[1, 25, 50, 75]）
  const buildR0RotationTeams = async (poolIds, teamCount = 8) => {
    const teams = [];
    for (let ti = 0; ti < teamCount; ti++) {
      const slice = poolIds.slice(ti * 3, ti * 3 + 3);
      if (slice.length < 3) break;
      const r0Stat = await evalTeamAcrossStarts(slice, themeObj, 'r0', [1, 25, 50, 75], 3);
      const isLegends = slice.map((id) => LEGEND_SET.has(id));
      teams.push({
        tierNo: ti + 1,
        ids: slice,
        namesZh: slice.map((id) => eng.getMonName(id)),
        typesZh: slice.map((id) => (g.Game.DEX[id]?.types || []).map((t) => typeZhMap[t] || t)),
        isLegends,
        legendCount: isLegends.filter(Boolean).length,
        r0Avg: r0Stat.from1AvgFloor,
        bestFromFloor: r0Stat.bestFromFloor,
        bestAvgFloor: r0Stat.avgFloor,
        shardEq: r0Stat.shardEq,
        directShards: r0Stat.directShards,
        gold: r0Stat.gold,
        durationMin: r0Stat.durationMin,
        shardEqPerHour: r0Stat.shardEqPerHour,
        byFromFloor: r0Stat.byFromFloor
      });
    }
    teams.sort((a, b) => b.shardEq - a.shardEq || b.bestAvgFloor - a.bestAvgFloor || b.r0Avg - a.r0Avg);
    teams.forEach((tm, idx) => {
      tm.tierNo = idx + 1;
    });
    return teams;
  };

  const withLegendTeams = await buildR0RotationTeams(mergedR0Ids24, 8);
  const nonLegendTeams = await buildR0RotationTeams(nonLegR0Ids, 8);
  const legendTeams = await buildR0RotationTeams(legR0Ids, 4);

  return {
    key: themeKey,
    types: foeTypes,
    typesZh: foeTypes.map((t) => typeZhMap[t] || t),
    legPool,
    nonLegPool,
    r0ScoreById,
    r5ScoreById,
    withLegendTeams,
    nonLegendTeams,
    legendTeams
  };
}

async function handleEvalPushTeams(themeKey, withLegendIds6, nonLegendIds6) {
  const themeObj = await initEngineForTheme(themeKey);

  // 对 6 只互不冲突的宝可梦穷举全部 10 种 3+3 分队方案，找出两队单趟期望总收益（碎片等值之和）最高的搭配
  const findRewardOptimalPair = async (ids6) => {
    const parts = [];
    for (let b = 1; b < 6; b++) {
      for (let c = b + 1; c < 6; c++) {
        const aSet = new Set([0, b, c]);
        const rest = [0, 1, 2, 3, 4, 5].filter((x) => !aSet.has(x));
        parts.push([[0, b, c].map((i) => ids6[i]), rest.map((i) => ids6[i])]);
      }
    }

    // 1. 先以 50/100/150 三个高收益起步层（2 次模拟）快速筛出所有 20 个 3 人子集的单趟最佳收益
    const fastCache = new Map();
    const getFastBest = async (ids3) => {
      const k = [...ids3].sort((a, b) => a - b).join(',');
      if (fastCache.has(k)) return fastCache.get(k);
      const stat = await evalTeamAcrossStarts(ids3, themeObj, 'r5', [50, 100, 150], 2);
      fastCache.set(k, stat.shardEq);
      return stat.shardEq;
    };

    const rankedParts = [];
    for (const [A, B] of parts) {
      const eqA = await getFastBest(A);
      const eqB = await getFastBest(B);
      rankedParts.push({ A, B, fastTotal: eqA + eqB });
    }
    rankedParts.sort((x, y) => y.fastTotal - x.fastTotal);

    // 2. 对初筛前 2 名的分队方案做全 6 档起步层（1/25/50/75/100/150，各 4 次）精确复核，锁定真最优搭配
    const fullCache = new Map();
    const getFullR5 = async (ids3) => {
      const k = [...ids3].sort((a, b) => a - b).join(',');
      if (fullCache.has(k)) return fullCache.get(k);
      const stat = await evalTeamAcrossStarts(ids3, themeObj, 'r5', [1, 25, 50, 75, 100, 150], 4);
      fullCache.set(k, stat);
      return stat;
    };

    let bestPair = null;
    for (const cand of rankedParts.slice(0, 2)) {
      const r5A = await getFullR5(cand.A);
      const r5B = await getFullR5(cand.B);
      const total = r5A.shardEq + r5B.shardEq;
      if (!bestPair || total > bestPair.total) {
        bestPair = { total, pairs: [{ ids: cand.A, r5: r5A }, { ids: cand.B, r5: r5B }] };
      }
    }

    // 3. 对最终胜出的 2 支队伍补充裸 R0 无味全起步层（1/25/50/75，各 3 次）收益对照
    const out = [];
    for (const item of bestPair.pairs) {
      const ids = item.ids;
      const r0 = await evalTeamAcrossStarts(ids, themeObj, 'r0', [1, 25, 50, 75], 3);
      const isLegends = ids.map((id) => LEGEND_SET.has(id));
      out.push({
        tierNo: 1,
        ids,
        namesZh: ids.map((id) => eng.getMonName(id)),
        flavors: ids.map((id) => getFlavorZh(id)),
        isLegends,
        legendCount: isLegends.filter(Boolean).length,
        r0,
        r5: item.r5
      });
    }
    out.sort((a, b) => b.r5.shardEq - a.r5.shardEq || b.r5.avgFloor - a.r5.avgFloor);
    out.forEach((tm, idx) => {
      tm.tierNo = idx + 1;
    });
    return out;
  };

  const pushWithLegendTeams = await findRewardOptimalPair(withLegendIds6);
  const pushNonLegendTeams = await findRewardOptimalPair(nonLegendIds6);

  return {
    key: themeKey,
    pushWithLegendTeams,
    pushNonLegendTeams
  };
}

parentPort.on('message', async (task) => {
  try {
    let result;
    if (task.kind === 'eval-pools') {
      result = await handleEvalPools(task.themeKey);
    } else if (task.kind === 'eval-push-teams') {
      result = await handleEvalPushTeams(task.themeKey, task.withLegendIds6, task.nonLegendIds6);
    } else {
      throw new Error(`未知任务类型: ${task.kind}`);
    }
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
  }
});
