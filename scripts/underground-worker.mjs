/**
 * 地下通道（Underground）单主题并行求解 Worker
 * 严格遵循原版 g.Underground.simulate(teamMons, themeObj, 1)：
 * - 零传说闪（传说/幻兽 shiny = false），合法单味（按图鉴推荐口味 +20% / 嫌弃废攻 -20%）
 * - 严格遵守同族唯一 / FORMS.single / TEAM_APART
 * 输出该主题：
 * 1. 高效单卡池：传说 Top 12 + 非传说 Top 24（均含 R0 / 单味+20% / 闪·单味 R2 实测单卡推进力与均层）
 * 2. 零重复轮换梯队：
 *    - 含传说（withLegendTeams）：全池按实测强度混编 8 支零重复梯队（24 只不重复，覆盖每日基础 8 趟）
 *    - 不含传说（nonLegendTeams）：纯非传说 8 支零重复梯队（24 只不重复，覆盖每日基础 8 趟）
 *    - legendTeams：保留 4 支纯传说梯队供进阶/口味优先脚本兼容读取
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

const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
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
  t20: { shiny: false, taste: true, rank: 0 },
  r2: { shiny: true, taste: true, rank: 2 }
};

function makeMonObj(id, tierKey, uidSuffix) {
  const tier = TIERS[tierKey];
  const isLeg = LEGEND_SET.has(id);
  const dex = g.Game.DEX[id] || {};
  const st = dex.stats || { atk: 100, spa: 100 };
  const mainOff = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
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

function analyticScoreAgainstTypes(id, foeTypesList) {
  const G = g.Game;
  const dex = G.DEX[id];
  if (!dex) return 0;
  const isLeg = LEGEND_SET.has(id);
  const mon = G.makeMon(id, 100, { shiny: !isLeg, rank: 2 });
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

async function simTeamFloors(ids, themeObj, tierKey, runs = 3) {
  let sum = 0;
  for (let r = 0; r < runs; r++) {
    const mons = ids.map((id, i) => makeMonObj(id, tierKey, `${r}_${i}`));
    const res = await g.Underground.simulate(mons, themeObj, 1);
    sum += res?.floors ?? res?.floor ?? res?.reached ?? 0;
  }
  return Math.round(sum / runs);
}

async function solveTheme(themeKey) {
  // 用 engine.runOnce 做一次完整神奥/全地区解锁初始化
  await eng.runOnce(
    { mode: 'underground', theme: themeKey, fromFloor: 1, team: [{ id: 384, level: 100 }, { id: 150, level: 100 }, { id: 445, level: 100 }] },
    310000 + themeKey.length * 97,
    false
  );
  const themeObj = g.Underground.themeOf(themeKey);
  const foeTypes = themeObj.types || [];

  // 1. 解析初筛：挑出传说 Top 22 + 非传说 Top 48 做真实单卡推进力模拟
  const legShort = [...LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes) - analyticScoreAgainstTypes(a, foeTypes))
    .slice(0, 22);
  const nonLegShort = [...NON_LEG_POOL]
    .sort((a, b) => analyticScoreAgainstTypes(b, foeTypes) - analyticScoreAgainstTypes(a, foeTypes))
    .slice(0, 48);

  const evalPool = async (ids, targetCount) => {
    const scored = [];
    for (const id of ids) {
      const fR2 = await simTeamFloors([id, id, id], themeObj, 'r2', 3);
      scored.push({ id, fR2 });
    }
    scored.sort((a, b) => b.fR2 - a.fR2);

    // 去重同族，保留前 targetCount 只互不冲突的独立物种
    const picked = [];
    const pickedIds = [];
    for (const item of scored) {
      if (picked.length >= targetCount) break;
      if (!canAddMon(pickedIds, item.id)) continue;
      pickedIds.push(item.id);
      const fR0 = await simTeamFloors([item.id, item.id, item.id], themeObj, 'r0', 2);
      const fT20 = await simTeamFloors([item.id, item.id, item.id], themeObj, 't20', 2);
      const dex = g.Game.DEX[item.id];
      picked.push({
        id: item.id,
        nameZh: eng.getMonName(item.id),
        types: dex.types || [],
        typesZh: (dex.types || []).map((t) => typeZhMap[t] || t),
        flavorZh: pokedexTasteMap.get(item.id) === 'spa' ? '涩' : '辣',
        isLegend: LEGEND_SET.has(item.id),
        soloR0: fR0,
        soloT20: fT20,
        soloR2: item.fR2
      });
    }
    return picked;
  };

  const legPool = await evalPool(legShort, 12);
  const nonLegPool = await evalPool(nonLegShort, 24);

  // 2. 构建零重复轮换梯队：
  //    - 含传说（withLegendTeams）：全池按实测强度混编 8 支零重复梯队（24 只不重人，打满基础 8 趟）
  //    - 不含传说（nonLegendTeams）：纯非传说 8 支零重复梯队（24 只不重人，打满基础 8 趟）
  //    - legendTeams：保留 4 支纯传说梯队兼容下游脚本
  const buildDisjointTeams = async (poolList, teamCount = 8) => {
    const teams = [];
    for (let ti = 0; ti < teamCount; ti++) {
      const slice = poolList.slice(ti * 3, ti * 3 + 3);
      if (slice.length < 3) break;
      const ids = slice.map((x) => x.id);
      const r0Avg = await simTeamFloors(ids, themeObj, 'r0', 4);
      const t20Avg = await simTeamFloors(ids, themeObj, 't20', 4);
      const r2Avg = await simTeamFloors(ids, themeObj, 'r2', 4);
      const isLegends = slice.map((x) => Boolean(x.isLegend));
      teams.push({
        tierNo: ti + 1,
        ids,
        namesZh: slice.map((x) => x.nameZh),
        flavors: slice.map((x) => x.flavorZh),
        isLegends,
        legendCount: isLegends.filter(Boolean).length,
        r0Avg,
        t20Avg,
        r2Avg
      });
    }
    teams.sort((a, b) => b.r2Avg - a.r2Avg || b.t20Avg - a.t20Avg || b.r0Avg - a.r0Avg);
    teams.forEach((tm, idx) => {
      tm.tierNo = idx + 1;
    });
    return teams;
  };

  // 全池合并按 R2 -> T20 -> R0 排序，校验同族不冲突后取前 24 只编排 8 支含传说混编梯队
  const mergedCandidates = [...legPool, ...nonLegPool].sort(
    (a, b) => b.soloR2 - a.soloR2 || b.soloT20 - a.soloT20 || b.soloR0 - a.soloR0
  );
  const mergedPool24 = [];
  const mergedPickedIds = [];
  for (const mon of mergedCandidates) {
    if (mergedPool24.length >= 24) break;
    if (!canAddMon(mergedPickedIds, mon.id)) continue;
    mergedPickedIds.push(mon.id);
    mergedPool24.push(mon);
  }

  const withLegendTeams = await buildDisjointTeams(mergedPool24, 8);
  const nonLegendTeams = await buildDisjointTeams(nonLegPool, 8);
  const legendTeams = await buildDisjointTeams(legPool, 4);

  return {
    key: themeKey,
    types: foeTypes,
    typesZh: foeTypes.map((t) => typeZhMap[t] || t),
    legPool,
    nonLegPool,
    withLegendTeams,
    nonLegendTeams,
    legendTeams
  };
}

parentPort.on('message', async (task) => {
  try {
    const result = await solveTheme(task.themeKey);
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
  }
});
