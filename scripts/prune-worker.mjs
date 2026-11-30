/**
 * 神兽挑战「100% 原版合法口味细分 + 零传说闪」一体化高速求解 Worker（单 Boss × 单精英阶）
 *
 * 严格遵循 cache/app.js 原版规则：
 * 1. 传说与幻兽原版锁闪，一律强制 shiny = false；
 * 2. 口味严格符合 g.TASTES.valid（正向最多 2 项且合计封顶 +20%）：
 *    - t = 0: 裸（0%，未开口味）
 *    - t = 1: 天然喜欢（+10.0%，n ≈ 9.04，0 颗能量方块）
 *    - t = 2: 半喂主攻（+14.9%，n = 15，约 15 颗能量方块，标 +15%）
 *    - t = 3: 单味拉满（+20.0%，n = 25，25 颗能量方块，标 +20%）
 *    主攻口味（辣/涩）按对战当前 Boss 实际出招类别（bestMoveAgainst）确定。
 * 3. 两阶段一次完成：
 *    - Stage A：基于合法 8 档阶梯（裸R0 → 单味+20%R0 → 闪单味R0 → 闪单味R1~R5）在 24 支合法候选中筛出 Top 10；
 *    - Stage B：对 Top 10 逐只剥离（板凳清空 → 宝石二分降阶 → 非传说去闪 → 口味细分 20%→0%/10%/15%）+ 20 局完整实测。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parentPort } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';
import { isTeamLegal } from '../../sim/core/pools.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POKEDEX_PATH = path.resolve(__dirname, '../docs/.vitepress/data/pokedex-full.json');

const pokedexTasteMap = new Map();
{
  const pd = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
  for (const p of pd.list || []) {
    if (p.tasteRec?.main) {
      pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
    }
  }
}

const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();
g.Game.save = () => {};

for (const rz of g.LegendZones.ROAM_ZONES || []) {
  if (!g.LegendZones.ZONES.some((z) => z.id === rz.id)) {
    g.LegendZones.ZONES.push(rz);
  }
}

function findMoonTimestamps() {
  const base = Date.UTC(2026, 10, 27, 12, 0, 0);
  let fullMs = null;
  let newMs = null;
  for (let d = 0; d < 45; d++) {
    const t = base + d * 86400_000;
    g.Game.setClock(t);
    const m = g.LegendZones.moon();
    if (m === 'full' && !fullMs) fullMs = t;
    if (m === 'new' && !newMs) newMs = t;
    if (fullMs && newMs) break;
  }
  return { fullMs, newMs };
}
const MOON = findMoonTimestamps();
const WIN_THRESHOLD = 80;
const GEM_COST_BY_TIER = [100, 170, 340, 1000, 1000];
const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
const TASTE_LIKE0_N = +(g.TASTES?.finv?.(g.CONFIG?.TASTES?.LIKE0 ?? 0.1) ?? 9.0377).toFixed(6);
const TASTE_MID_N = 15; // eff(15) = +14.9%

// 全 5 区合法通池（排除阿尔宙斯与未知图腾/特别皮卡丘）
const GLOBAL_POOL = [];
const LEGEND_SET = new Set();
const NON_LEGEND_POOL = [];
const LEGEND_POOL = [];
{
  for (const d of Object.values(g.Game.DEX || {})) {
    if (!d?.id) continue;
    const base = g.FORMS?.baseOf?.(d.id) ?? d.id;
    if (base === 493 || d.id === 493 || Math.floor(d.id / 100) === 493) continue;
    if (d.id === 90025 || d.isUnown || Math.floor(d.id / 100) === 201) continue;
    if (d.num > 649) continue;
    const evos = g.EVOLUTIONS?.[d.id];
    if (evos?.length && !d.legendary && !d.mythical) continue;
    GLOBAL_POOL.push(d.id);
    if (d.legendary || d.mythical) {
      LEGEND_SET.add(d.id);
      LEGEND_POOL.push(d.id);
    } else {
      NON_LEGEND_POOL.push(d.id);
    }
  }
}

// 合法 8 档探测阶梯（传说强制非闪，口味最高为单味 +20%）
const LEGAL_LADDER = [
  { idx: 0, key: 'raw_R0', label: '裸面板 R0', s: false, t: 0, r: 0 },
  { idx: 1, key: 'taste20_R0', label: '单味+20% R0', s: false, t: 3, r: 0 },
  { idx: 2, key: 'shiny_R0', label: '非传说闪+单味 R0', s: true, t: 3, r: 0 },
  { idx: 3, key: 'shiny_R1', label: '非传说闪+单味 R1', s: true, t: 3, r: 1 },
  { idx: 4, key: 'shiny_R2', label: '非传说闪+单味 R2', s: true, t: 3, r: 2 },
  { idx: 5, key: 'shiny_R3', label: '非传说闪+单味 R3', s: true, t: 3, r: 3 },
  { idx: 6, key: 'shiny_R4', label: '非传说闪+单味 R4', s: true, t: 3, r: 4 },
  { idx: 7, key: 'shiny_R5', label: '非传说闪+单味 R5', s: true, t: 3, r: 5 }
];

function getMonMetaForBoss(id, foeTypes) {
  const dex = g.Game.DEX[id] || {};
  const st = dex.stats || { atk: 100, spa: 100 };
  const isLegend = Boolean(dex.legendary || dex.mythical);
  let mainOff = pokedexTasteMap.get(id) ?? null;
  if (!mainOff) {
    mainOff = st.atk >= st.spa ? 'atk' : 'spa';
    if (foeTypes?.length) {
      const tmpMon = g.Game.makeMon(id, g.CONFIG.MAX_LEVEL, { shiny: false });
      const mv = g.Game.bestMoveAgainst(tmpMon, foeTypes);
      if (mv?.cat === 'phys') mainOff = 'atk';
      else if (mv?.cat === 'spec') mainOff = 'spa';
    }
  }
  const dump = mainOff === 'atk' ? 'spa' : 'atk';
  const flavorZh = mainOff === 'atk' ? '辣' : '涩';
  const tierIdx = g.Game.tierIndex?.(g.Game.candyFamily?.(id) ?? id) ?? (isLegend ? 3 : 2);
  const gemCost = isLegend ? 1000 : GEM_COST_BY_TIER[Math.min(4, Math.max(0, tierIdx))] || 340;
  return { isLegend, mainOff, dump, flavorZh, gemCost };
}

function monUnitCost(meta, b) {
  const rankCost = b.r * meta.gemCost * 10;
  const shinyCost = b.s ? 1200 : 0; // 传说锁非闪，仅有非传说闪
  const tasteCost = b.t === 3 ? 120 : b.t === 2 ? 65 : b.t === 1 ? 20 : 0;
  return rankCost + shinyCost + tasteCost;
}

function teamTotalCost(metas, builds) {
  let sum = 0;
  for (let i = 0; i < builds.length; i++) sum += monUnitCost(metas[i], builds[i]);
  return sum;
}

function formatMonBuildLabel(meta, b) {
  if (!b.s && b.t === 0 && b.r === 0) return '裸R0';
  const parts = [];
  if (b.s) parts.push('闪');
  if (b.t === 3) parts.push(`${meta.flavorZh}+20%`);
  else if (b.t === 2) parts.push(`${meta.flavorZh}+15%`);
  else if (b.t === 1) parts.push(`${meta.flavorZh}+10%`);
  if (b.r > 0) parts.push(`R${b.r}`);
  else if (parts.length > 0) parts.push('R0');
  return parts.join('·');
}

function formatTeamCostSummary(metas, builds) {
  let shinies = 0;
  let t3 = 0;
  let t2 = 0;
  let t1 = 0;
  let totalRanks = 0;
  let legRanks = 0;
  let naked = 0;
  for (let i = 0; i < builds.length; i++) {
    const b = builds[i];
    const m = metas[i];
    if (!b.s && b.t === 0 && b.r === 0) naked++;
    if (b.s) shinies++;
    if (b.t === 3) t3++;
    else if (b.t === 2) t2++;
    else if (b.t === 1) t1++;
    if (b.r > 0) {
      totalRanks += b.r;
      if (m.isLegend) legRanks += b.r;
    }
  }
  if (naked === builds.length) return '全员裸面板 R0';
  const segs = [];
  if (totalRanks > 0) segs.push(legRanks > 0 ? `共 ${totalRanks} 阶宝石(含传说${legRanks})` : `共 ${totalRanks} 阶宝石(0传说阶)`);
  else segs.push('0 宝石');
  segs.push(shinies > 0 ? `${shinies} 闪` : '0 闪');

  const tParts = [];
  if (t3 > 0) tParts.push(`${t3}单味20%`);
  if (t2 > 0) tParts.push(`${t2}味15%`);
  if (t1 > 0) tParts.push(`${t1}天然10%`);
  segs.push(tParts.length ? tParts.join('·') : '0 口味');

  if (naked > 0) segs.push(`${naked} 裸R0`);
  return segs.join(' · ');
}

function makeLegalTasteObj(meta, t) {
  if (t === 3) return { h: meta.dump, up: { [meta.mainOff]: TASTE_MAX }, sw: {}, n: TASTE_MAX };
  if (t === 2) return { h: meta.dump, up: { [meta.mainOff]: TASTE_MID_N }, sw: {}, n: TASTE_MID_N };
  if (t === 1) return { h: meta.dump, up: { [meta.mainOff]: TASTE_LIKE0_N }, sw: {}, n: 0 };
  return null;
}

function buildZoneEnv(spec) {
  const env = {};
  if (spec.when === 'day') env.daytime = 'day';
  else if (spec.when === 'night') env.daytime = 'night';
  if (spec.moon === 'full') env.time = MOON.fullMs;
  else if (spec.moon === 'new') env.time = MOON.newMs;
  env.weather = spec.weather || 'clear';
  return env;
}

function applyTeamToState(ids, metas, builds, region, zoneId) {
  const G = g.Game;
  const S = G.S;
  S.mons = [];
  S.team = [];
  for (let i = 0; i < ids.length; i++) {
    const b = builds[i];
    const m = metas[i];
    const legalShiny = m.isLegend ? false : Boolean(b.s);
    const mon = G.makeMon(ids[i], g.CONFIG.MAX_LEVEL, { shiny: legalShiny });
    mon.uid = `sim_${i + 1}`;
    mon.reg = region;
    mon.rank = b.r;
    const taste = makeLegalTasteObj(m, b.t);
    if (taste) mon.taste = taste;
    mon.hp = G.maxHp(mon);
    S.mons.push(mon);
    S.team.push(mon.uid);
  }
  S.road = [...S.team];
  S.zoneTeams = S.zoneTeams || {};
  S.zoneTeams[zoneId] = [...S.team];
}

function runFastSingleBattle(zone, foeId, elite, teamLen) {
  const G = g.Game;
  const Adv = g.Adventure;
  const adv = Adv.state;

  adv.event = null;
  adv.tower = null;
  adv.league = null;
  adv.zone = { id: zone.id, foe: foeId, level: g.CONFIG.MAX_LEVEL, back: 0, elite };
  adv.nodes = [
    {
      name: zone.zone,
      bg: zone.bg,
      fallback: zone.fallback,
      scene: zone.scene,
      sky: zone.sky,
      habitat: zone.habitat,
      ch: 0,
      ...('weather' in zone ? { weather: zone.weather } : {}),
      type: 'static',
      id: foeId,
      level: g.CONFIG.MAX_LEVEL,
      zone: zone.id,
      elite,
      text: 'boss'
    }
  ];
  adv.node = 0;
  adv.battle = null;
  adv.pending = null;
  G.healTeam();

  let cleared = false;
  let totalTurns = 0;
  let lastMeter = null;

  for (let steps = 0; steps < 4000; steps++) {
    if (adv.pending) {
      adv.pending = null;
      adv.node++;
      continue;
    }
    const hadBattle = !!adv.battle;
    const prevTurn = adv.battle?.turn || 0;
    const evs = Adv.step();
    const afterTurn = Adv.state.battle?.turn || 0;
    if (afterTurn > prevTurn) totalTurns += afterTurn - prevTurn;
    else if (hadBattle && !Adv.state.battle && evs.some((e) => e.type === 'attack' || e.type === 'victory' || e.type === 'defeat')) {
      totalTurns += 1;
    }

    let finished = false;
    for (const ev of evs) {
      if (ev.type === 'meter') lastMeter = ev;
      if (ev.type === 'zoneDone' || ev.type === 'eliteDone' || ev.type === 'eliteWin' || ev.type === 'zoneLoop') {
        cleared = true;
        finished = true;
        break;
      }
      if (ev.type === 'defeat' || ev.type === 'noTeam' || ev.type === 'fled' || (ev.type === 'meter' && ev.won === false)) {
        cleared = false;
        finished = true;
        break;
      }
    }
    if (finished) break;
  }

  let ko = 0;
  let bossHp = 0;
  let totalDmg = 0;
  if (lastMeter?.rows?.length) {
    bossHp = lastMeter.bossHp || 0;
    ko = lastMeter.rows.filter((x) => x.ko).length;
    for (const r of lastMeter.rows) totalDmg += (r.dealt || 0) + (r.dot || 0);
  } else {
    const alive = G.S.mons.filter((m) => m.hp > 0).length;
    ko = Math.max(0, teamLen - alive);
  }

  return { cleared, totalTurns, ko, bossHp, totalDmg };
}

function evalPassFast(zone, spec, elite, ids, metas, builds, runs = 5, minWins = 4) {
  applyTeamToState(ids, metas, builds, spec.region, zone.id);
  const maxLosses = runs - minWins;
  let wins = 0;
  let losses = 0;
  for (let i = 0; i < runs; i++) {
    const r = runFastSingleBattle(zone, spec.foeId, elite, ids.length);
    if (r.cleared) {
      wins++;
      if (wins >= minWins) return true;
    } else {
      losses++;
      if (losses > maxLosses) return false;
    }
  }
  return wins >= minWins;
}

function evalFullFast(zone, spec, elite, ids, metas, builds, runs = 20, abortOnFail = false) {
  applyTeamToState(ids, metas, builds, spec.region, zone.id);
  const maxLosses = Math.floor(runs * (1 - WIN_THRESHOLD / 100));
  let wins = 0;
  let losses = 0;
  let totalTurns = 0;
  let totalKo = 0;
  let bossHp = 0;
  for (let i = 0; i < runs; i++) {
    const r = runFastSingleBattle(zone, spec.foeId, elite, ids.length);
    if (r.cleared) wins++;
    else {
      losses++;
      if (abortOnFail && losses > maxLosses) {
        return { winRate: +(wins / runs * 100).toFixed(1), avgKo: 6, avgTurns: 0, bossHp };
      }
    }
    totalTurns += r.totalTurns;
    totalKo += r.ko;
    if (r.bossHp) bossHp = r.bossHp;
  }
  return {
    winRate: +(wins / runs * 100).toFixed(1),
    avgKo: +(totalKo / runs).toFixed(2),
    avgTurns: +(totalTurns / runs).toFixed(1),
    bossHp
  };
}

function scoreCandidatesForBoss(spec) {
  const G = g.Game;
  const foeDex = G.DEX[spec.foeId];
  const foeMon = G.makeMon(spec.foeId, 100, { shiny: false });
  const fst = G.statsOf(foeMon);
  const wMod = (type) => {
    if (spec.weather === 'sun') return type === 'fire' ? 1.5 : type === 'water' ? 0.5 : 1;
    if (spec.weather === 'rain' || spec.weather === 'storm') return type === 'water' ? 1.5 : type === 'fire' ? 0.5 : 1;
    return 1;
  };
  const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;

  const scoreOne = (id) => {
    if (id === spec.foeId || (g.FORMS?.baseOf?.(id) ?? id) === selfBase) return -1;
    const dex = G.DEX[id];
    if (!dex) return -1;
    const isLeg = LEGEND_SET.has(id);
    const mon = G.makeMon(id, 100, { shiny: !isLeg, rank: 2 });
    const mainOff = pokedexTasteMap.get(id) ?? (dex.stats?.atk >= dex.stats?.spa ? 'atk' : 'spa');
    mon.taste = { h: mainOff === 'atk' ? 'spa' : 'atk', up: { [mainOff]: TASTE_MAX }, sw: {}, n: TASTE_MAX };
    const st = G.statsOf(mon);
    const myMove = G.bestMoveAgainst(mon, foeDex.types);
    const foeMove = G.bestMoveAgainst(foeMon, dex.types);
    const myOff = myMove.cat === 'phys' ? st.atk : st.spa;
    const foeDef = myMove.cat === 'phys' ? fst.def : fst.spd;
    let myEff = 1;
    for (const t of foeDex.types) myEff *= g.TYPE_CHART[myMove.type]?.[t] ?? 1;
    const myStab = dex.types.includes(myMove.type) ? 1.5 : 1;
    const myDps = (myMove.power || 40) * ((myMove.acc || 100) / 100) * myStab * myEff * wMod(myMove.type) * (myOff / Math.max(1, foeDef));

    const foeOff = foeMove.cat === 'phys' ? fst.atk : fst.spa;
    const myDef = foeMove.cat === 'phys' ? st.def : st.spd;
    let foeEff = 1;
    for (const t of dex.types) foeEff *= g.TYPE_CHART[foeMove.type]?.[t] ?? 1;
    const foeStab = foeDex.types.includes(foeMove.type) ? 1.5 : 1;
    const foeDps = Math.max(1, (foeMove.power || 40) * ((foeMove.acc || 100) / 100) * foeStab * foeEff * wMod(foeMove.type) * (foeOff / Math.max(1, myDef)));

    const surv = st.hp / foeDps;
    return myDps * Math.pow(Math.max(0.1, surv), 0.72) * (st.spe >= fst.spe ? 1.08 : 1.0);
  };

  const legRanked = LEGEND_POOL
    .map((id) => ({ id, s: scoreOne(id) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);

  const nonLegRanked = NON_LEGEND_POOL
    .map((id) => ({ id, s: scoreOne(id) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);

  return { legRanked, nonLegRanked };
}

function buildDiverseEliteTeams(spec, rankings = null) {
  const { legRanked, nonLegRanked } = rankings || scoreCandidatesForBoss(spec);
  const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;
  const legalPoolSet = new Set(
    GLOBAL_POOL.filter((id) => id !== spec.foeId && (g.FORMS?.baseOf?.(id) ?? id) !== selfBase)
  );

  const seenSig = new Set();
  const teams = [];

  const canAddTo = (picked, id) => {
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
  };

  const tryPush = (ids) => {
    if (ids.length !== 6) return;
    if (!isTeamLegal(g, ids, legalPoolSet)) return;
    const legCount = ids.filter((id) => LEGEND_SET.has(id)).length;
    if (legCount > 1) return;
    const sig = [...ids].sort((a, b) => a - b).join(',');
    if (seenSig.has(sig)) return;
    seenSig.add(sig);
    teams.push(ids);
  };

  const pickNonLegs = (lead, skipSet = new Set(), count = 5) => {
    const arr = lead != null ? [lead] : [];
    for (const nid of nonLegRanked) {
      if (arr.length >= (lead != null ? count + 1 : count)) break;
      if (skipSet.has(nid)) continue;
      if (canAddTo(arr, nid)) arr.push(nid);
    }
    return arr;
  };

  // 1. 前 10 名不同传说各带最强 5 非传说
  for (const lid of legRanked.slice(0, 10)) {
    tryPush(pickNonLegs(lid, new Set(), 5));
  }
  // 2. 前 3 名传说搭配不同非传说轮换子集
  const topNon = nonLegRanked.slice(0, 16);
  for (let li = 0; li < Math.min(3, legRanked.length); li++) {
    const lid = legRanked[li];
    for (let skipIdx = 0; skipIdx < 5 && teams.length < 20; skipIdx++) {
      tryPush(pickNonLegs(lid, new Set([topNon[skipIdx]]), 5));
    }
  }
  // 3. 4 套纯非传说（0 传说）精英挑战队
  tryPush(pickNonLegs(null, new Set(), 6));
  for (let skipIdx = 0; skipIdx < 4 && teams.length < 24; skipIdx++) {
    tryPush(pickNonLegs(null, new Set([topNon[skipIdx]]), 6));
  }

  return teams.slice(0, 24);
}

function makeLadderBuilds(metas, ladderObj) {
  return metas.map((m) => ({
    s: m.isLegend ? false : ladderObj.s,
    t: ladderObj.t,
    r: ladderObj.r
  }));
}

function cloneBuilds(builds) {
  return builds.map((b) => ({ ...b }));
}

function pruneShortlistTeam(zone, spec, elite, item, foeTypes) {
  const ids = item.ids;
  const metas = ids.map((id) => getMonMetaForBoss(id, foeTypes));
  const ladderObj = LEGAL_LADDER[item.tierIdx];
  let builds = makeLadderBuilds(metas, ladderObj);

  // 若已在裸 R0 档位，直接做 20 局完整实测
  if (item.tierIdx === 0) {
    const vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);
    return finalizeEntry(ids, metas, ladderObj, builds, vr);
  }

  // 若在 R5 满档下初筛就不足 80%，直接做 20 局实测记录真实上限
  if (item.tierIdx === LEGAL_LADDER.length - 1 && item.winRate < WIN_THRESHOLD) {
    const vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);
    return finalizeEntry(ids, metas, ladderObj, builds, vr);
  }

  const peelHistory = [];
  const tryCommit = (nextBuilds) => {
    if (evalPassFast(zone, spec, elite, ids, metas, nextBuilds, 5, 4)) {
      peelHistory.push(cloneBuilds(builds));
      builds = nextBuilds;
      return true;
    }
    return false;
  };

  // Phase 1: 组清空后排 [3,4,5] -> 逐只尝试直接剥成裸 R0
  const nbBench = cloneBuilds(builds);
  let benchChanged = false;
  for (let i = 3; i < ids.length; i++) {
    if (nbBench[i].r > 0 || nbBench[i].s || nbBench[i].t > 0) {
      nbBench[i] = { s: false, t: 0, r: 0 };
      benchChanged = true;
    }
  }
  const clearedTail = benchChanged && tryCommit(nbBench) ? 3 : ids.length;

  for (let idx = clearedTail - 1; idx >= 0; idx--) {
    const b = builds[idx];
    if (b.r === 0 && !b.s && b.t === 0) continue;
    const nb = cloneBuilds(builds);
    nb[idx] = { s: false, t: 0, r: 0 };
    tryCommit(nb);
  }

  // 按宝石成本降序（传说最先削宝石，同成本后排优先）
  const monOrderByCost = ids
    .map((_, idx) => idx)
    .sort((a, b) => metas[b].gemCost - metas[a].gemCost || b - a);

  // Phase 2A: 宝石降阶（组直降非传说 r=0 -> 逐只直降 0 或二分查找最低 r）
  if (builds.some((b, i) => !metas[i].isLegend && b.r > 0)) {
    const nb = cloneBuilds(builds);
    for (let i = 0; i < nb.length; i++) if (!metas[i].isLegend) nb[i].r = 0;
    tryCommit(nb);
  }
  for (const idx of monOrderByCost) {
    const origR = builds[idx].r;
    if (origR <= 0) continue;
    const nb0 = cloneBuilds(builds);
    nb0[idx].r = 0;
    if (tryCommit(nb0)) continue;
    if (origR === 1) continue;
    let lo = 1;
    let hi = origR;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const nb = cloneBuilds(builds);
      nb[idx].r = mid;
      if (evalPassFast(zone, spec, elite, ids, metas, nb, 5, 4)) hi = mid;
      else lo = mid + 1;
    }
    if (hi < origR) {
      peelHistory.push(cloneBuilds(builds));
      builds[idx].r = hi;
    }
  }

  // Phase 2B: 非传说去异色（先组去全员闪，不行再逐只从后往前去）
  const shinyCount = builds.filter((b) => b.s).length;
  if (shinyCount > 1) {
    const nbAll = cloneBuilds(builds);
    for (const b of nbAll) b.s = false;
    tryCommit(nbAll);
  }
  for (const idx of monOrderByCost) {
    if (!builds[idx].s) continue;
    const nb = cloneBuilds(builds);
    nb[idx].s = false;
    tryCommit(nb);
  }

  // Phase 2C: 合法口味精细化剥离（t: 3[+20%] → 0[0%] → 1[+10%] → 2[+15%]）
  const tasteCount = builds.filter((b) => b.t > 0).length;
  if (tasteCount > 1) {
    const tryAllTaste = (targetT) => {
      const nb = cloneBuilds(builds);
      let ch = false;
      for (const b of nb) {
        if (b.t > targetT) {
          b.t = targetT;
          ch = true;
        }
      }
      return ch ? tryCommit(nb) : false;
    };
    if (!tryAllTaste(0)) {
      if (!tryAllTaste(1)) {
        tryAllTaste(2);
      }
    }
  }
  for (let idx = ids.length - 1; idx >= 0; idx--) {
    const origT = builds[idx].t;
    if (origT === 0) continue;
    // 依次试探 0% → +10% → +15%
    let lowered = false;
    for (let candT = 0; candT < origT; candT++) {
      const nb = cloneBuilds(builds);
      nb[idx].t = candT;
      if (tryCommit(nb)) {
        lowered = true;
        break;
      }
    }
    if (lowered) continue;
  }

  // Phase 3: 20 局完整实测（≥ 16/20 = 80.0%）；若因随机波动跌破 80%，按最低合法成本补回
  let vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, true);
  let restores = 0;
  while (vr.winRate < WIN_THRESHOLD && restores < 5) {
    restores++;
    const upgrades = [];
    for (let idx = 0; idx < ids.length; idx++) {
      const b = builds[idx];
      const m = metas[idx];
      if (b.t < 1) upgrades.push({ idx, next: { ...b, t: 1 }, cost: 20 });
      else if (b.t < 2) upgrades.push({ idx, next: { ...b, t: 2 }, cost: 45 });
      else if (b.t < 3) upgrades.push({ idx, next: { ...b, t: 3 }, cost: 55 });
      if (!b.s && !m.isLegend) upgrades.push({ idx, next: { ...b, s: true }, cost: 1200 });
      if (b.r < 5) upgrades.push({ idx, next: { ...b, r: b.r + 1 }, cost: m.gemCost * 10 });
    }
    if (upgrades.length && restores <= 3) {
      upgrades.sort((a, b) => a.cost - b.cost || a.idx - b.idx);
      const pick = upgrades[0];
      builds[pick.idx] = pick.next;
    } else if (peelHistory.length) {
      builds = peelHistory.pop();
    } else {
      break;
    }
    vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, restores < 5);
  }
  if (vr.avgTurns === 0) vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);

  return finalizeEntry(ids, metas, ladderObj, builds, vr);
}

function finalizeEntry(ids, metas, ladderObj, builds, vr) {
  const costScore = teamTotalCost(metas, builds);
  const costSummary = formatTeamCostSummary(metas, builds);
  const monBuilds = builds.map((b, i) => ({
    s: b.s ? 1 : 0,
    t: b.t,
    r: b.r,
    lbl: formatMonBuildLabel(metas[i], b)
  }));
  return {
    rank: 1,
    ids,
    namesZh: ids.map((id) => eng.getMonName(id)),
    tierIdx: ladderObj.idx,
    tierKey: ladderObj.key,
    tierLabel: ladderObj.label,
    winRate: vr.winRate,
    avgKo: vr.avgKo,
    avgTurns: vr.avgTurns,
    bossHp: vr.bossHp || 0,
    isZeroLegend: ids.every((id) => !LEGEND_SET.has(id)),
    costScore,
    costSummary,
    monBuilds
  };
}

function scoreCandidatesEmpirical(zone, spec, elite, foeTypes) {
  const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;
  const evalSolo = (id) => {
    if (id === spec.foeId || (g.FORMS?.baseOf?.(id) ?? id) === selfBase) return -1;
    const meta = getMonMetaForBoss(id, foeTypes);
    const build = { s: meta.isLegend ? false : true, t: 3, r: 5 };
    let dmg = 0;
    const runs = 3;
    for (let i = 0; i < runs; i++) {
      applyTeamToState([id], [meta], [build], spec.region, zone.id);
      const r = runFastSingleBattle(zone, spec.foeId, elite, 1);
      dmg += r.cleared ? Math.max(r.bossHp || 50000, r.totalDmg) : r.totalDmg;
    }
    return dmg / runs;
  };
  const legRanked = LEGEND_POOL
    .map((id) => ({ id, s: evalSolo(id) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);
  const nonLegRanked = NON_LEGEND_POOL
    .map((id) => ({ id, s: evalSolo(id) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);
  return { legRanked, nonLegRanked };
}

async function handleSolveAndPruneBucket(task) {
  const { spec, elite } = task;
  const zone = g.LegendZones.ZONES.find((z) => z.id === spec.zoneId);
  if (!zone) throw new Error(`未找到精英区域 zoneId=${spec.zoneId}`);
  const foeTypes = g.Game.DEX[spec.foeId]?.types || [];

  let candidates = buildDiverseEliteTeams(spec);
  let candMetas = candidates.map((ids) => ids.map((id) => getMonMetaForBoss(id, foeTypes)));

  // 用官方 engine.mjs runOnce 做一次完整环境/徽章/天气/月相/RNG 初始化
  const initTeam = candidates[0].map((id) => ({ id, level: 100, shiny: false, rank: 0, reg: spec.region }));
  await eng.runOnce(
    { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite, team: initTeam, env: buildZoneEnv(spec) },
    210000 + spec.foeId * 59 + elite * 521,
    false
  );
  g.Game.gainXp = () => {};
  if (g.Adventure.tryCapture) g.Adventure.tryCapture = () => false;

  const runStageA = (teamList, metaList, fastRuns = 8) => {
    const probeCount = Math.min(4, teamList.length);
    const probeAt = (tIdx) => {
      const ladderObj = LEGAL_LADDER[tIdx];
      for (let pi = 0; pi < probeCount; pi++) {
        const builds = makeLadderBuilds(metaList[pi], ladderObj);
        if (evalPassFast(zone, spec, elite, teamList[pi], metaList[pi], builds, 5, 4)) return true;
      }
      return false;
    };

    let minTierIdx = Math.min(LEGAL_LADDER.length - 1, Math.max(0, elite + 1));
    if (probeAt(minTierIdx)) {
      while (minTierIdx > 0 && probeAt(minTierIdx - 1)) minTierIdx--;
    } else {
      while (minTierIdx < LEGAL_LADDER.length - 1) {
        minTierIdx++;
        if (probeAt(minTierIdx)) break;
      }
    }

    const evalRows = [];
    for (let ci = 0; ci < teamList.length; ci++) {
      const builds = makeLadderBuilds(metaList[ci], LEGAL_LADDER[minTierIdx]);
      const r = evalFullFast(zone, spec, elite, teamList[ci], metaList[ci], builds, fastRuns, false);
      evalRows.push({ ids: teamList[ci], tierIdx: minTierIdx, ...r });
    }

    const passedAtMin = evalRows.filter((x) => x.winRate >= WIN_THRESHOLD);
    const finalPool = [...passedAtMin];
    if (passedAtMin.length < 10 && minTierIdx < LEGAL_LADDER.length - 1) {
      const nextIdx = minTierIdx + 1;
      const rest = evalRows
        .filter((x) => x.winRate < WIN_THRESHOLD)
        .sort((a, b) => b.winRate - a.winRate || a.avgKo - b.avgKo)
        .slice(0, 12);
      for (const item of rest) {
        const metas = item.ids.map((id) => getMonMetaForBoss(id, foeTypes));
        const builds = makeLadderBuilds(metas, LEGAL_LADDER[nextIdx]);
        const r = evalFullFast(zone, spec, elite, item.ids, metas, builds, fastRuns, false);
        finalPool.push({ ids: item.ids, tierIdx: nextIdx, ...r });
      }
    } else if (passedAtMin.length < 10) {
      for (const x of evalRows) if (!finalPool.includes(x)) finalPool.push(x);
    }

    return { minTierIdx, passedAtMin, finalPool };
  };

  let { minTierIdx, passedAtMin, finalPool } = runStageA(candidates, candMetas);

  let empFallbackRan = false;
  const runEmpiricalFallback = () => {
    empFallbackRan = true;
    const empRankings = scoreCandidatesEmpirical(zone, spec, elite, foeTypes);
    const statRankings = scoreCandidatesForBoss(spec);
    const empTeams = buildDiverseEliteTeams(spec, empRankings);
    const existingSigs = new Set(empTeams.map((t) => [...t].sort((a, b) => a - b).join(',')));
    const pushExtra = (ids) => {
      if (ids.length !== 6) return;
      const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;
      const legalSet = new Set(GLOBAL_POOL.filter((id) => id !== spec.foeId && (g.FORMS?.baseOf?.(id) ?? id) !== selfBase));
      if (!isTeamLegal(g, ids, legalSet)) return;
      const sig = [...ids].sort((a, b) => a - b).join(',');
      if (!existingSigs.has(sig)) {
        existingSigs.add(sig);
        empTeams.push(ids);
      }
    };
    const topEmpNon = empRankings.nonLegRanked.slice(0, 20);
    const topStatNon = statRankings.nonLegRanked.slice(0, 8);
    const topLegs = [...new Set([...empRankings.legRanked.slice(0, 6), ...statRankings.legRanked.slice(0, 3)])];
    const canJoin = (arr, nid) => {
      if (arr.includes(nid)) return false;
      const fam = g.Game.candyFamily?.(nid) ?? nid;
      const pk = g.FORMS?.single?.(nid) || `sp:${nid}`;
      if (!arr.every((p) => (g.Game.candyFamily?.(p) ?? p) !== fam && (g.FORMS?.single?.(p) || `sp:${p}`) !== pk)) return false;
      for (const [a, blist] of g.CONFIG.TEAM_APART || []) {
        if ((nid === a && arr.some((p) => blist.includes(p))) || (blist.includes(nid) && arr.includes(a))) return false;
      }
      return true;
    };
    const pickDiverseEmp = (maxSameType, count, skipNids = new Set()) => {
      const picked = [];
      const typeCnt = {};
      for (const nid of topEmpNon) {
        if (picked.length >= count) break;
        if (skipNids.has(nid)) continue;
        const t0 = g.Game.DEX[nid]?.types?.[0] || 'normal';
        if ((typeCnt[t0] || 0) >= maxSameType) continue;
        if (canJoin(picked, nid)) {
          picked.push(nid);
          typeCnt[t0] = (typeCnt[t0] || 0) + 1;
        }
      }
      return picked;
    };
    const empGhosts = topEmpNon.filter((id) => g.Game.DEX[id]?.types?.includes('ghost')).slice(0, 4);
    const empNonGhosts = topEmpNon.filter((id) => !g.Game.DEX[id]?.types?.includes('ghost'));
    const divEmp2 = pickDiverseEmp(2, 5);
    const divEmp1 = pickDiverseEmp(1, 5);
    const coreDot3 = pickDiverseEmp(2, 3);
    // 去纯毒扎堆（单属性纯毒最多 1 只，毒系副属性也控制上限；保留双属性克制抗性手如罗丝雷朵/毒刺水母）
    const nonPoisonCap = [];
    let purePoisonCnt = 0;
    let anyPoisonCnt = 0;
    for (const nid of topEmpNon) {
      if (nonPoisonCap.length >= 5) break;
      const types = g.Game.DEX[nid]?.types || [];
      if (types.length === 1 && types[0] === 'poison') {
        if (purePoisonCnt >= 1) continue;
        purePoisonCnt++;
      } else if (types.includes('poison')) {
        if (anyPoisonCnt >= 3) continue;
        anyPoisonCnt++;
      }
      if (canJoin(nonPoisonCap, nid)) nonPoisonCap.push(nid);
    }
    const nonPoisonCore = nonPoisonCap.slice(0, 3);
    const nonPurePoisonTop = topEmpNon.filter((nid) => {
      const types = g.Game.DEX[nid]?.types || [];
      return !(types.length === 1 && types[0] === 'poison');
    });
    for (const lid of topLegs) {
      if (divEmp2.length === 5) pushExtra([lid, ...divEmp2]);
      if (divEmp1.length === 5) pushExtra([lid, ...divEmp1]);
      if (nonPoisonCap.length === 5) pushExtra([lid, ...nonPoisonCap]);
      const mixStat = [lid];
      for (const nid of [...coreDot3, ...topStatNon]) {
        if (mixStat.length >= 6) break;
        if (canJoin(mixStat, nid)) mixStat.push(nid);
      }
      pushExtra(mixStat);
      const mixStat2 = [lid];
      for (const nid of [...nonPoisonCore, ...topStatNon]) {
        if (mixStat2.length >= 6) break;
        if (canJoin(mixStat2, nid)) mixStat2.push(nid);
      }
      pushExtra(mixStat2);
      // 实测非纯毒前 2 + 公式强攻前 3（兼顾克制输出与耐久消耗）
      const mixStat3 = [lid];
      for (const nid of [...nonPurePoisonTop.slice(0, 2), ...topStatNon]) {
        if (mixStat3.length >= 6) break;
        if (canJoin(mixStat3, nid)) mixStat3.push(nid);
      }
      pushExtra(mixStat3);
      // 公式强攻前 4 + 实测非纯毒第 1/2
      const mixStat4 = [lid];
      for (const nid of [...topStatNon.slice(0, 4), ...nonPurePoisonTop]) {
        if (mixStat4.length >= 6) break;
        if (canJoin(mixStat4, nid)) mixStat4.push(nid);
      }
      pushExtra(mixStat4);
      if (empGhosts.length >= 2) {
        const gMix = [lid];
        for (const nid of [...empGhosts.slice(0, 3), ...empNonGhosts.slice(0, 4), ...topStatNon]) {
          if (gMix.length >= 6) break;
          if (canJoin(gMix, nid)) gMix.push(nid);
        }
        pushExtra(gMix);
        const gStatMix = [lid];
        for (const nid of [...empGhosts.slice(0, 3), ...topStatNon]) {
          if (gStatMix.length >= 6) break;
          if (canJoin(gStatMix, nid)) gStatMix.push(nid);
        }
        pushExtra(gStatMix);
      }
    }
    const empMetas = empTeams.map((ids) => ids.map((id) => getMonMetaForBoss(id, foeTypes)));
    const empRes = runStageA(empTeams, empMetas, 12);
    const seenSig = new Set(empRes.finalPool.map((x) => `${x.tierIdx}:${[...x.ids].sort((a, b) => a - b).join(',')}`));
    for (const x of finalPool) {
      const sig = `${x.tierIdx}:${[...x.ids].sort((a, b) => a - b).join(',')}`;
      if (!seenSig.has(sig)) {
        seenSig.add(sig);
        empRes.finalPool.push(x);
      }
    }
    finalPool = empRes.finalPool;
    minTierIdx = Math.min(minTierIdx, empRes.minTierIdx);
  };

  // 若常规公式候选在最高阶仍无队达 80%（典型如高 HP 异常消耗战 Boss），启用 1v1 实测伤害重选候选队 + 混编强攻手
  if (minTierIdx === LEGAL_LADDER.length - 1 && passedAtMin.length < 3) {
    runEmpiricalFallback();
  }

  const sortAndPrune = (shortlistCap = 10) => {
    finalPool.sort(
      (a, b) =>
        Number(b.winRate >= WIN_THRESHOLD) - Number(a.winRate >= WIN_THRESHOLD) ||
        a.tierIdx - b.tierIdx ||
        b.winRate - a.winRate ||
        a.avgKo - b.avgKo ||
        a.avgTurns - b.avgTurns
    );
    const shortlist = finalPool.slice(0, shortlistCap);
    const list = shortlist.map((item) => pruneShortlistTeam(zone, spec, elite, item, foeTypes));
    list.sort((a, b) => {
      const aOk = a.winRate >= WIN_THRESHOLD;
      const bOk = b.winRate >= WIN_THRESHOLD;
      if (aOk !== bOk) return Number(bOk) - Number(aOk);
      if (!aOk && !bOk) {
        return b.winRate - a.winRate || a.costScore - b.costScore || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns;
      }
      return a.costScore - b.costScore || b.winRate - a.winRate || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns;
    });
    return list.slice(0, 10);
  };

  let prunedList = sortAndPrune(10);
  const topTierIdx = Math.max(minTierIdx, prunedList[0]?.tierIdx ?? 0);
  const minTargetWr = topTierIdx >= LEGAL_LADDER.length - 2 ? 85 : WIN_THRESHOLD;
  if (!empFallbackRan && (prunedList[0]?.winRate ?? 0) < minTargetWr) {
    runEmpiricalFallback();
    prunedList = sortAndPrune(15);
  }
  prunedList.forEach((t, idx) => (t.rank = idx + 1));

  const best = prunedList[0];
  return {
    id: task.id,
    foeId: spec.foeId,
    elite,
    bucket: {
      elite,
      minTierKey: best?.tierKey || LEGAL_LADDER[minTierIdx].key,
      minTierLabel: best?.tierLabel || LEGAL_LADDER[minTierIdx].label,
      minCostSummary: best?.costSummary || LEGAL_LADDER[minTierIdx].label,
      minCostScore: best?.costScore ?? 0,
      bossHp: best?.bossHp || 0,
      top10: prunedList
    }
  };
}

parentPort.on('message', async (task) => {
  try {
    const result = await handleSolveAndPruneBucket(task);
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
  }
});
