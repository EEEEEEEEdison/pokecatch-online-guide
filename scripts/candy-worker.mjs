/**
 * 糖果工厂（CandyRun）并行求解 Worker
 * 支持两类任务：
 * 1. kind = 'solve-type'：针对单个每日轮换属性，求解含传说顶配 6 人队、纯非传说 6 人队、替补单卡池，并从 F1 完整实测 4 档练度。
 * 2. kind = 'eval-universal-type'：评测若干通用 6 人队在指定单个属性 × 4 档练度下的从 F1 实测表现。
 *
 * 严格遵循 v0.5.191 原版引擎规则：
 * - 零传说闪（传说/幻兽 shiny = false），非传说 R2/R5 允许闪光
 * - 合法单味（按图鉴推荐口味 +20% / 嫌弃废攻 -20%）
 * - 严格遵守同族唯一 / FORMS.single / TEAM_APART，排除世界 Boss 阿尔宙斯(493)与未知图腾(201)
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

// 先做一次基础初始化，确保五地区图鉴上限 maxDex = 649
await eng.runOnce(
  { mode: 'candy', type: 'fire', date: '2026-11-30', fromFloor: 1, maxFloors: 2, team: [{ id: 150, level: 100 }] },
  101,
  false
);

const pdData = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
const pokedexTasteMap = new Map();
for (const p of pdData.list || []) {
  if (p.tasteRec?.main) {
    pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
  }
}
const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
const typeZhMap = Object.fromEntries(Object.entries(siteMeta.types || {}).map(([k, v]) => [k, v.zh]));

const LEGEND_SET = new Set();
const LEG_POOL = [];
const NON_LEG_POOL = [];

for (const d of Object.values(g.Game.DEX || {})) {
  if (!d?.id) continue;
  const base = g.FORMS?.baseOf?.(d.id) ?? d.id;
  if (base === 493 || d.id === 493 || Math.floor(d.id / 100) === 493) continue;
  if (d.id >= 90000 || g.SPECIALS?.has?.(d.id) || d.isUnown || Math.floor(d.id / 100) === 201) continue;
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
  t20: { shiny: false, taste: true, rank: 0 },
  r2: { shiny: true, taste: true, rank: 2 },
  r5: { shiny: true, taste: true, rank: 5 }
};

const SCREEN_DATES = ['2026-11-24', '2026-11-27'];
const VERIFY_DATES = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];
const UNIV_DATES = ['2026-11-24', '2026-11-26', '2026-11-28', '2026-11-30'];

function getMainOff(id) {
  const dex = g.Game.DEX[id] || {};
  const st = dex.stats || { atk: 100, spa: 100 };
  return pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
}

function getFlavorZh(id) {
  return getMainOff(id) === 'spa' ? '涩' : '辣';
}

function buildTeamSpecs(ids, tierKey) {
  const tier = TIERS[tierKey];
  return ids.map((id) => {
    const isLeg = LEGEND_SET.has(id);
    const mainOff = getMainOff(id);
    const dump = mainOff === 'atk' ? 'spa' : 'atk';
    const spec = {
      id,
      level: 100,
      shiny: isLeg ? false : tier.shiny,
      rank: tier.rank
    };
    if (tier.taste) {
      spec.taste = { hate: dump, up: { [mainOff]: 25 } };
    }
    return spec;
  });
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
    if ((id === a && picked.some((p) => blist.includes(p))) || (blist.includes(id) && picked.includes(a))) {
      return false;
    }
  }
  return true;
}

// 精确计算某一层结算后的累计糖果收益（含 60/70/80/90/100 整十层双倍特大糖机制）
function calcRewardsAtFloor(floor) {
  const f = Math.max(0, Math.floor(floor));
  let xl = 0;
  let big = 0;
  let rare = 0;
  const sbCap = g.CONFIG.CANDY_RUN.SB_DAY || 25;
  const sbN = g.CONFIG.CANDY_RUN.SB_N || 5;
  for (let fl = 5; fl <= f; fl += 5) {
    const step = g.CandyRun.stepOf(fl);
    const [cid, qty] = step.candy;
    const addCandy = (n) => {
      if (cid === 'exp-candy-xl') xl += n;
      else big += n;
    };
    addCandy(qty);
    if (step.sb > 0) {
      const give = Math.min(sbN, Math.max(0, sbCap - rare));
      rare += give;
      if (give < sbN) addCandy(qty); // 每日 25 神奇糖满额后，整十层额外再给一份同档经验糖
    }
  }
  const xlXp = g.Game.expCandyXp('exp-candy-xl');
  const bigXp = g.Game.expCandyXp('exp-candy-big');
  const xlSell = g.Game.sellPrice('exp-candy-xl');
  const bigSell = g.Game.sellPrice('exp-candy-big');
  const totalXp = xl * xlXp + big * bigXp;
  const sellGold = xl * xlSell + big * bigSell;
  return { xl, big, rare, totalXp, sellGold };
}

// 解析预评分：基于当天属性真实的 649 敌池阵容（考虑双属性、最佳克制招式、防守抗性与耐久速度）
function analyticScoreAgainstPool(id, foePool) {
  const G = g.Game;
  const dex = G.DEX[id];
  if (!dex) return 0;
  const isLeg = LEGEND_SET.has(id);
  const mon = G.makeMon(id, 100, { shiny: !isLeg, rank: 2 });
  const mainOff = getMainOff(id);
  const dump = mainOff === 'atk' ? 'spa' : 'atk';
  mon.taste = { h: dump, up: { [mainOff]: 25 }, sw: {}, n: 25 };
  const st = G.statsOf(mon);

  let sum = 0;
  for (const foeDex of foePool) {
    const fTypes = foeDex.types || [];
    const mv = G.bestMoveAgainst(mon, fTypes);
    const off = mv.cat === 'phys' ? st.atk : st.spa;
    let eff = 1;
    for (const ft of fTypes) eff *= g.TYPE_CHART[mv.type]?.[ft] ?? 1;
    const stab = dex.types.includes(mv.type) ? 1.5 : 1;
    const myDps = (mv.power || 40) * ((mv.acc || 100) / 100) * stab * eff * off;

    // 敌方对我方的最高威胁输出（用敌方实盘最佳招式估算）
    const foeMon = G.makeMon(foeDex.id, 100, { rank: 3 });
    const fst = G.statsOf(foeMon);
    const fmv = G.bestMoveAgainst(foeMon, dex.types);
    const fOff = fmv.cat === 'phys' ? fst.atk : fst.spa;
    let fEff = 1;
    for (const mt of dex.types) fEff *= g.TYPE_CHART[fmv.type]?.[mt] ?? 1;
    const fStab = fTypes.includes(fmv.type) ? 1.5 : 1;
    const myDef = fmv.cat === 'phys' ? st.def : st.spd;
    const foeDps = ((fmv.power || 40) * ((fmv.acc || 100) / 100) * fStab * fEff * fOff) / Math.max(1, myDef);

    const foeDef = mv.cat === 'phys' ? fst.def : fst.spd;
    const turnsToKill = Math.max(1, (fst.hp * foeDef) / Math.max(1, myDps));
    const turnsToDie = Math.max(0.5, st.hp / Math.max(1, foeDps));
    const speedEdge = st.spe >= fst.spe ? 1.18 : 0.92;
    sum += (turnsToDie / turnsToKill) * speedEdge;
  }
  return sum / Math.max(1, foePool.length);
}

// 单次或多次模拟队伍推层
async function simCandyTeam(ids, typeKey, tierKey, opts = {}) {
  const {
    fromFloor = 1,
    maxFloors = 135,
    dates = SCREEN_DATES,
    seedBase = 2000
  } = opts;
  const teamSpecs = buildTeamSpecs(ids, tierKey);
  const floors = [];
  for (let i = 0; i < dates.length; i++) {
    const res = await eng.runOnce(
      {
        mode: 'candy',
        type: typeKey,
        date: dates[i],
        fromFloor,
        maxFloors,
        team: teamSpecs
      },
      seedBase + i * 131 + ids[0],
      false
    );
    // 如果从 fromFloor=56 起跑但第 56 层就翻车，maxFloorCleared 返回 55
    const f = res.maxFloorCleared ?? (fromFloor - 1);
    floors.push(f);
  }
  const avg = +(floors.reduce((a, b) => a + b, 0) / floors.length).toFixed(1);
  const min = Math.min(...floors);
  const max = Math.max(...floors);
  const pass50Rate = Math.round((floors.filter((f) => f >= 50).length / floors.length) * 100);
  const rewards = calcRewardsAtFloor(Math.floor(avg));
  return { avg, min, max, pass50Rate, ...rewards };
}

// 贪心 + 坐标上升求解单属性 6 人最优队
async function optimizeTeam6(typeKey, rankedPool, refTier = 'r2', fromFloor = 56) {
  const shortlist = rankedPool.slice(0, 18).map((x) => x.id);
  const team = [];
  for (const id of shortlist) {
    if (team.length >= 6) break;
    if (canAddMon(team, id)) team.push(id);
  }

  let bestRes = await simCandyTeam(team, typeKey, refTier, {
    fromFloor,
    maxFloors: 130,
    dates: SCREEN_DATES,
    seedBase: 4100
  });
  let bestScore = bestRes.avg * 10 + bestRes.min;

  // 1 轮坐标上升，重点微调后 4 个席位以优化双属性覆盖与联防接力
  for (let slot = 5; slot >= 1; slot--) {
    const curId = team[slot];
    const others = team.filter((_, i) => i !== slot);
    let bestId = curId;
    for (const cand of shortlist.slice(0, 14)) {
      if (cand === curId) continue;
      if (!canAddMon(others, cand)) continue;
      const next = [...team];
      next[slot] = cand;
      const res = await simCandyTeam(next, typeKey, refTier, {
        fromFloor,
        maxFloors: 130,
        dates: SCREEN_DATES,
        seedBase: 4100
      });
      const sc = res.avg * 10 + res.min;
      if (sc > bestScore + 0.5) {
        bestScore = sc;
        bestId = cand;
      }
    }
    team[slot] = bestId;
  }

  // 按单卡实力排序站位（最强主力打头阵清前排）
  const soloMap = new Map(rankedPool.map((x) => [x.id, x.soloR2]));
  team.sort((a, b) => (soloMap.get(b) || 0) - (soloMap.get(a) || 0));
  return team;
}

// 统计敌池反制属性与代表强敌
function analyzeEnemyPool(typeKey, foePool) {
  const allTypes = g.CandyRun.TYPES;
  // 计算每个进攻属性打整个敌池的平均倍率
  const offScores = allTypes.map((atkType) => {
    let sum = 0;
    let superCnt = 0;
    for (const foe of foePool) {
      let mult = 1;
      for (const ft of foe.types) mult *= g.TYPE_CHART[atkType]?.[ft] ?? 1;
      sum += mult;
      if (mult >= 2) superCnt++;
    }
    return {
      key: atkType,
      zh: typeZhMap[atkType] || atkType,
      avgMult: +(sum / Math.max(1, foePool.length)).toFixed(2),
      superPct: Math.round((superCnt / Math.max(1, foePool.length)) * 100)
    };
  });
  offScores.sort((a, b) => b.avgMult - a.avgMult);
  const bestOffTypes = offScores.filter((x) => x.avgMult >= 1.35).slice(0, 4);

  // 计算每个防守属性抗当天主属性的倍率
  const resistTypes = allTypes
    .map((defType) => ({
      key: defType,
      zh: typeZhMap[defType] || defType,
      mult: g.TYPE_CHART[typeKey]?.[defType] ?? 1
    }))
    .filter((x) => x.mult <= 0.5)
    .sort((a, b) => a.mult - b.mult);

  // 代表强敌（按种族值降序前 6 只）
  const topFoes = [...foePool]
    .sort((a, b) => {
      const ba = Object.values(a.stats || {}).reduce((x, y) => x + y, 0);
      const bb = Object.values(b.stats || {}).reduce((x, y) => x + y, 0);
      return bb - ba;
    })
    .slice(0, 6)
    .map((f) => ({
      id: f.id,
      nameZh: eng.getMonName(f.id),
      typesZh: (f.types || []).map((t) => typeZhMap[t] || t)
    }));

  return {
    poolSize: foePool.length,
    bestOffTypes,
    resistTypes,
    topFoes
  };
}

async function solveType(typeKey) {
  const foePool = g.CandyRun.poolOf(typeKey, 649);
  const enemyInfo = analyzeEnemyPool(typeKey, foePool);

  // 1. 解析初筛：传说 Top 20 + 非传说 Top 26
  const legShort = [...LEG_POOL]
    .sort((a, b) => analyticScoreAgainstPool(b, foePool) - analyticScoreAgainstPool(a, foePool))
    .slice(0, 20);
  const nonLegShort = [...NON_LEG_POOL]
    .sort((a, b) => analyticScoreAgainstPool(b, foePool) - analyticScoreAgainstPool(a, foePool))
    .slice(0, 26);

  // 2. 单卡实测（6 只复制品从 F46 起跑 R2，快速精准衡量单卡冲层上限）
  const rankSolo = async (ids, seedBase) => {
    const out = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const res = await simCandyTeam([id, id, id, id, id, id], typeKey, 'r2', {
        fromFloor: 46,
        maxFloors: 120,
        dates: SCREEN_DATES,
        seedBase: seedBase + i * 17
      });
      out.push({ id, soloR2: res.avg });
    }
    out.sort((a, b) => b.soloR2 - a.soloR2);
    return out;
  };

  const legRanked = await rankSolo(legShort, 3000);
  const nonLegRanked = await rankSolo(nonLegShort, 5000);
  const combinedRanked = [...legRanked, ...nonLegRanked].sort((a, b) => b.soloR2 - a.soloR2);

  // 3. 求解「含传说顶配 6 人队」与「纯非传说 6 人队」
  const legendIds = await optimizeTeam6(typeKey, combinedRanked, 'r2', 56);
  const nonLegendIds = await optimizeTeam6(typeKey, nonLegRanked, 'r2', 46);

  // 4. 从 F1 完整 6 日蒙特卡洛实测 4 档练度
  const evalAllTiers = async (ids, seedBase) => {
    const tiers = {};
    for (const tk of ['r0', 't20', 'r2', 'r5']) {
      tiers[tk] = await simCandyTeam(ids, typeKey, tk, {
        fromFloor: 1,
        maxFloors: 145,
        dates: VERIFY_DATES,
        seedBase: seedBase + tk.charCodeAt(0) * 19
      });
    }
    return {
      ids,
      namesZh: ids.map((id) => eng.getMonName(id)),
      flavors: ids.map(getFlavorZh),
      isLegendFlags: ids.map((id) => LEGEND_SET.has(id)),
      tiers
    };
  };

  const legendTeam = await evalAllTiers(legendIds, 7000);
  const nonLegendTeam = await evalAllTiers(nonLegendIds, 8000);

  // 5. 提取高光替补池（避开已选主力与同族冲突）
  const pickSubs = (ranked, mainIds, limit = 6) => {
    const picked = [...mainIds];
    const subs = [];
    for (const item of ranked) {
      if (subs.length >= limit) break;
      if (mainIds.includes(item.id)) continue;
      if (!canAddMon(picked, item.id)) continue;
      picked.push(item.id);
      subs.push({
        id: item.id,
        nameZh: eng.getMonName(item.id),
        flavorZh: getFlavorZh(item.id),
        isLegend: LEGEND_SET.has(item.id),
        soloR2: item.soloR2
      });
    }
    return subs;
  };

  const legSubs = pickSubs(legRanked, legendIds, 6);
  const nonLegSubs = pickSubs(nonLegRanked, nonLegendIds, 6);

  return {
    type: typeKey,
    typeZh: typeZhMap[typeKey] || typeKey,
    color: siteMeta.types?.[typeKey]?.color || '#7c8696',
    enemy: enemyInfo,
    legendTeam,
    nonLegendTeam,
    legSubs,
    nonLegSubs,
    // 回传单卡榜单用于主进程汇总跨 18 属性全能王
    topLegScores: legRanked.slice(0, 12),
    topNonLegScores: nonLegRanked.slice(0, 12)
  };
}

async function evalUniversalOnType(typeKey, teams, tierKeys) {
  const results = {};
  for (const tm of teams) {
    results[tm.key] = {};
    for (const tk of tierKeys) {
      results[tm.key][tk] = await simCandyTeam(tm.ids, typeKey, tk, {
        fromFloor: 1,
        maxFloors: 145,
        dates: UNIV_DATES,
        seedBase: 9100 + typeKey.charCodeAt(0) * 31
      });
    }
  }
  return { type: typeKey, results };
}

parentPort.on('message', async (task) => {
  try {
    if (task.kind === 'solve-type') {
      const result = await solveType(task.typeKey);
      parentPort.postMessage({ id: task.id, ok: true, result });
    } else if (task.kind === 'eval-universal-type') {
      const result = await evalUniversalOnType(task.typeKey, task.teams, task.tierKeys);
      parentPort.postMessage({ id: task.id, ok: true, result });
    } else {
      throw new Error(`Unknown task kind: ${task.kind}`);
    }
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
  }
});
