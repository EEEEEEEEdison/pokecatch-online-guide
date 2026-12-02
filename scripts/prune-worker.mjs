/**
 * 神兽挑战「一次性首通最低配置 + 胜率递增帕累托梯度 + 17档口味细分」一体化高速求解 Worker
 *
 * 100% 对齐原版 cache/app.js 与图鉴推荐口味（pokedex-full.json）：
 * 1. 传说与幻兽原版锁闪，一律强制 shiny = false；
 * 2. 每只宝可梦固定采用图鉴推荐口味（辣=物攻嫌弃特攻 / 涩=特攻嫌弃物攻），精确覆盖 0..17 档（裸 0% / 天然 +10% 起步喂 0~16 颗至 +20%）；
 * 3. 从裸面板 R0 由低到高摸底，对代表队按真实成本降序逐只剥离（单阶降级 → 非传说去闪 → 17档口味二分），找出最低可用首通配置（50局 ≥ 2胜即 ≥4%，极难档兜底 ≥ 1胜）；
 * 4. 合并中高胜率梯度与原有稳过方案，经 50 局独立终验后提取「成本升序且胜率严格递增」帕累托前沿 Top 10。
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

// 由原版 g.TASTES.feed() 精确预生成从天然 +10.0% 起步喂 k = 0..16 颗单色方块的全部 17 档
const TASTE_STEPS = [{ k: -1, n: 0, pct: 0 }]; // index 0 = 裸 (0%)
{
  const T = g.TASTES;
  let st = { h: 'spa', up: { atk: Math.round(T.finv(0.1) * 1e6) / 1e6 }, sw: {}, n: 0 };
  TASTE_STEPS.push({ k: 0, n: st.up.atk, pct: +(T.eff(st.up.atk) * 100).toFixed(1) });
  for (let k = 1; k <= 20; k++) {
    const r = T.feed(st, 'atk');
    if (r.no) break;
    st = r.t;
    TASTE_STEPS.push({ k, n: st.up.atk, pct: +(T.eff(st.up.atk) * 100).toFixed(1) });
  }
}
const MAX_TASTE_IDX = TASTE_STEPS.length - 1; // 17 (k = 16 颗 = +20.0%)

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
const GEM_COST_BY_TIER = [100, 170, 340, 1000, 1000];
const FINAL_EVAL_RUNS = 40;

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

// 合法 8 档探测阶梯（使用 17 档下标）
const LEGAL_LADDER = [
  { idx: 0, key: 'raw_R0', label: '裸面板 R0', s: false, t: 0, r: 0 },
  { idx: 1, key: 'taste20_R0', label: '单味+20% R0', s: false, t: MAX_TASTE_IDX, r: 0 },
  { idx: 2, key: 'shiny_R0', label: '非传说闪+单味 R0', s: true, t: MAX_TASTE_IDX, r: 0 },
  { idx: 3, key: 'shiny_R1', label: '非传说闪+单味 R1', s: true, t: MAX_TASTE_IDX, r: 1 },
  { idx: 4, key: 'shiny_R2', label: '非传说闪+单味 R2', s: true, t: MAX_TASTE_IDX, r: 2 },
  { idx: 5, key: 'shiny_R3', label: '非传说闪+单味 R3', s: true, t: MAX_TASTE_IDX, r: 3 },
  { idx: 6, key: 'shiny_R4', label: '非传说闪+单味 R4', s: true, t: MAX_TASTE_IDX, r: 4 },
  { idx: 7, key: 'shiny_R5', label: '非传说闪+单味 R5', s: true, t: MAX_TASTE_IDX, r: 5 }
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
  const shinyCost = b.s ? 1200 : 0;
  const tasteCost = b.t <= 0 ? 0 : 20 + (b.t - 1) * 6;
  return rankCost + shinyCost + tasteCost;
}

function teamTotalCost(metas, builds) {
  let sum = 0;
  for (let i = 0; i < builds.length; i++) sum += monUnitCost(metas[i], builds[i]);
  return sum;
}

function formatPct(pct) {
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function formatMonBuildLabel(meta, b) {
  if (!b.s && b.t === 0 && b.r === 0) return '裸R0';
  const parts = [];
  if (b.s) parts.push('闪');
  if (b.t > 0) {
    const step = TASTE_STEPS[Math.min(MAX_TASTE_IDX, b.t)];
    parts.push(`${meta.flavorZh}+${formatPct(step.pct)}`);
  }
  if (b.r > 0) parts.push(`R${b.r}`);
  else if (parts.length > 0) parts.push('R0');
  return parts.join('·');
}

function formatTeamCostSummary(metas, builds) {
  let shinies = 0;
  let openedTastes = 0;
  let totalBlocs = 0;
  let totalRanks = 0;
  let legRanks = 0;
  let naked = 0;
  for (let i = 0; i < builds.length; i++) {
    const b = builds[i];
    const m = metas[i];
    if (!b.s && b.t === 0 && b.r === 0) naked++;
    if (b.s) shinies++;
    if (b.t > 0) {
      openedTastes++;
      totalBlocs += Math.max(0, b.t - 1);
    }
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
  if (openedTastes === 0) segs.push('0 口味');
  else if (totalBlocs === 0) segs.push(`${openedTastes} 天然味(0颗)`);
  else segs.push(`${openedTastes} 口味(共${totalBlocs}颗)`);
  if (naked > 0) segs.push(`${naked} 裸R0`);
  return segs.join(' · ');
}

function deriveTierMeta(builds) {
  const maxR = Math.max(...builds.map((b) => b.r || 0));
  if (maxR > 0) return { idx: 2 + maxR, key: `shiny_R${maxR}`, label: `R${maxR}` };
  if (builds.some((b) => b.s)) return { idx: 2, key: 'shiny_R0', label: '闪·R0' };
  if (builds.some((b) => b.t > 0)) return { idx: 1, key: 'taste20_R0', label: '口味·R0' };
  return { idx: 0, key: 'raw_R0', label: '裸面板 R0' };
}

function makeTasteObj(meta, tIdx) {
  if (tIdx <= 0) return null;
  const step = TASTE_STEPS[Math.min(MAX_TASTE_IDX, tIdx)];
  return { h: meta.dump, up: { [meta.mainOff]: step.n }, sw: {}, n: Math.max(0, step.k) };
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
    const taste = makeTasteObj(m, b.t);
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

function evalPassFast(zone, spec, elite, ids, metas, builds, runs = 20, minWins = 2) {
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

function evalFullFast(zone, spec, elite, ids, metas, builds, runs = 50) {
  applyTeamToState(ids, metas, builds, spec.region, zone.id);
  let wins = 0;
  let totalTurns = 0;
  let totalKo = 0;
  let bossHp = 0;
  for (let i = 0; i < runs; i++) {
    const r = runFastSingleBattle(zone, spec.foeId, elite, ids.length);
    if (r.cleared) wins++;
    totalTurns += r.totalTurns;
    totalKo += r.ko;
    if (r.bossHp) bossHp = r.bossHp;
  }
  return {
    wins,
    runs,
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
    mon.taste = { h: mainOff === 'atk' ? 'spa' : 'atk', up: { [mainOff]: TASTE_STEPS[MAX_TASTE_IDX].n }, sw: {}, n: MAX_TASTE_IDX - 1 };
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

  for (const lid of legRanked.slice(0, 10)) {
    tryPush(pickNonLegs(lid, new Set(), 5));
  }
  const topNon = nonLegRanked.slice(0, 16);
  for (let li = 0; li < Math.min(3, legRanked.length); li++) {
    const lid = legRanked[li];
    for (let skipIdx = 0; skipIdx < 5 && teams.length < 20; skipIdx++) {
      tryPush(pickNonLegs(lid, new Set([topNon[skipIdx]]), 5));
    }
  }
  tryPush(pickNonLegs(null, new Set(), 6));
  for (let skipIdx = 0; skipIdx < 4 && teams.length < 24; skipIdx++) {
    tryPush(pickNonLegs(null, new Set([topNon[skipIdx]]), 6));
  }

  return teams.slice(0, 24);
}

function scoreCandidatesEmpirical(zone, spec, elite, foeTypes) {
  const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;
  const evalSolo = (id) => {
    if (id === spec.foeId || (g.FORMS?.baseOf?.(id) ?? id) === selfBase) return -1;
    const meta = getMonMetaForBoss(id, foeTypes);
    const build = { s: !meta.isLegend, t: MAX_TASTE_IDX, r: 5 };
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

function buildEmpiricalMixTeams(spec, zone, elite, foeTypes) {
  const empRankings = scoreCandidatesEmpirical(zone, spec, elite, foeTypes);
  const statRankings = scoreCandidatesForBoss(spec);
  const empTeams = buildDiverseEliteTeams(spec, empRankings);
  const existingSigs = new Set(empTeams.map((t) => [...t].sort((a, b) => a - b).join(',')));
  const selfBase = g.FORMS?.baseOf?.(spec.foeId) ?? spec.foeId;
  const legalSet = new Set(GLOBAL_POOL.filter((id) => id !== spec.foeId && (g.FORMS?.baseOf?.(id) ?? id) !== selfBase));

  const pushExtra = (ids) => {
    if (ids.length !== 6) return;
    if (!isTeamLegal(g, ids, legalSet)) return;
    const sig = [...ids].sort((a, b) => a - b).join(',');
    if (!existingSigs.has(sig)) {
      existingSigs.add(sig);
      empTeams.push(ids);
    }
  };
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
  const topEmpNon = empRankings.nonLegRanked.slice(0, 20);
  const topStatNon = statRankings.nonLegRanked.slice(0, 8);
  const topLegs = [...new Set([...empRankings.legRanked.slice(0, 6), ...statRankings.legRanked.slice(0, 3)])];
  const pickDiverseEmp = (maxSameType, count) => {
    const picked = [];
    const typeCnt = {};
    for (const nid of topEmpNon) {
      if (picked.length >= count) break;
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
    for (const baseCore of [coreDot3, nonPoisonCore, nonPurePoisonTop.slice(0, 2)]) {
      const mix = [lid];
      for (const nid of [...baseCore, ...topStatNon]) {
        if (mix.length >= 6) break;
        if (canJoin(mix, nid)) mix.push(nid);
      }
      pushExtra(mix);
    }
    if (empGhosts.length >= 2) {
      for (const tail of [empNonGhosts.slice(0, 4), []]) {
        const gMix = [lid];
        for (const nid of [...empGhosts.slice(0, 3), ...tail, ...topStatNon]) {
          if (gMix.length >= 6) break;
          if (canJoin(gMix, nid)) gMix.push(nid);
        }
        pushExtra(gMix);
      }
    }
  }
  return empTeams;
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

// 按真实可省成本从高到低逐只剥离至目标胜率下限 (runs / minWins)
function peelTeamByCost(zone, spec, elite, ids, metas, startBuilds, runs, minWins) {
  let builds = cloneBuilds(startBuilds);
  const tryCommit = (nb) => {
    if (evalPassFast(zone, spec, elite, ids, metas, nb, runs, minWins)) {
      builds = nb;
      return true;
    }
    return false;
  };

  // 1. 组清后排 [3,4,5] -> 逐只从后向前尝试直接退回裸 R0
  if (builds.slice(3).some((b) => b.r > 0 || b.s || b.t > 0)) {
    tryCommit(builds.map((b, i) => (i >= 3 ? { s: false, t: 0, r: 0 } : { ...b })));
  }
  for (let idx = ids.length - 1; idx >= 0; idx--) {
    const b = builds[idx];
    if (b.r === 0 && !b.s && b.t === 0) continue;
    tryCommit(builds.map((x, i) => (i === idx ? { s: false, t: 0, r: 0 } : { ...x })));
  }

  // 2. 收集大项削减动作（宝石降阶与去闪）并严格按单位成本降序执行，避免先削廉价口味而留下昂贵宝石
  const bigOps = [];
  for (let idx = 0; idx < ids.length; idx++) {
    if (builds[idx].r > 0) bigOps.push({ idx, kind: 'r', unitSave: metas[idx].gemCost * 10 });
    if (builds[idx].s) bigOps.push({ idx, kind: 's', unitSave: 1200 });
  }
  bigOps.sort((a, b) => b.unitSave - a.unitSave || b.idx - a.idx);

  // 组直降非传说宝石到 0（仅当存在多只带宝石的非传说）
  if (builds.filter((b, i) => !metas[i].isLegend && b.r > 0).length > 1) {
    tryCommit(builds.map((b, i) => (!metas[i].isLegend ? { ...b, r: 0 } : { ...b })));
  }

  for (const op of bigOps) {
    if (op.kind === 's') {
      if (!builds[op.idx].s) continue;
      tryCommit(builds.map((b, i) => (i === op.idx ? { ...b, s: false } : { ...b })));
    } else {
      const origR = builds[op.idx].r;
      if (origR <= 0) continue;
      if (tryCommit(builds.map((b, i) => (i === op.idx ? { ...b, r: 0 } : { ...b })))) continue;
      if (origR === 1) continue;
      let lo = 1;
      let hi = origR;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (evalPassFast(zone, spec, elite, ids, metas, builds.map((b, i) => (i === op.idx ? { ...b, r: mid } : { ...b })), runs, minWins)) {
          hi = mid;
        } else {
          lo = mid + 1;
        }
      }
      builds[op.idx].r = hi;
    }
  }

  // 3. 17 档口味精细探底（组试探全裸 / 全天然 +10% → 后排到前排二分到单颗方块）
  const tryAllT = (targetT) => {
    let ch = false;
    const nb = builds.map((b) => (b.t > targetT ? ((ch = true), { ...b, t: targetT }) : { ...b }));
    return ch && tryCommit(nb);
  };
  if (!tryAllT(0)) tryAllT(1);

  for (let idx = ids.length - 1; idx >= 0; idx--) {
    const curT = builds[idx].t;
    if (curT <= 0) continue;
    if (tryCommit(builds.map((b, i) => (i === idx ? { ...b, t: 0 } : { ...b })))) continue;
    if (curT === 1) continue;
    if (tryCommit(builds.map((b, i) => (i === idx ? { ...b, t: 1 } : { ...b })))) continue;
    if (curT === 2) continue;
    let lo = 2;
    let hi = curT;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (evalPassFast(zone, spec, elite, ids, metas, builds.map((b, i) => (i === idx ? { ...b, t: mid } : { ...b })), runs, minWins)) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    builds[idx].t = hi;
  }

  return builds;
}

function finalizeEntry(ids, metas, builds, vr) {
  const costScore = teamTotalCost(metas, builds);
  const costSummary = formatTeamCostSummary(metas, builds);
  const tierMeta = deriveTierMeta(builds);
  const monBuilds = builds.map((b, i) => {
    const step = TASTE_STEPS[Math.min(MAX_TASTE_IDX, b.t)];
    return {
      s: b.s ? 1 : 0,
      t: b.t,
      k: step.k,
      pct: step.pct,
      r: b.r,
      lbl: formatMonBuildLabel(metas[i], b)
    };
  });
  return {
    rank: 1,
    ids,
    namesZh: ids.map((id) => eng.getMonName(id)),
    tierIdx: tierMeta.idx,
    tierKey: tierMeta.key,
    tierLabel: tierMeta.label,
    winRate: vr.winRate,
    avgKo: vr.avgKo,
    avgTurns: vr.avgTurns,
    bossHp: vr.bossHp || 0,
    isZeroLegend: ids.every((id) => !LEGEND_SET.has(id)),
    costScore,
    costSummary,
    monBuilds,
    _wins: vr.wins
  };
}

function buildParetoTop10(entries) {
  // 1. 优先过滤 wins >= 2 (50局>=4%避免极小偶然噪声)；若全局无任何>=2胜则兜底 wins >= 1
  const hasTwoWins = entries.some((e) => e._wins >= 2);
  const valid = entries.filter((e) => (hasTwoWins ? e._wins >= 2 : e._wins >= 1));
  if (!valid.length) return [];

  // 2. 同配置签名去重
  const uniq = new Map();
  for (const e of valid) {
    const sig = `${e.ids.join(',')}|${e.monBuilds.map((b) => `${b.s}:${b.t}:${b.r}`).join(',')}`;
    const prev = uniq.get(sig);
    if (!prev || e.winRate > prev.winRate) uniq.set(sig, e);
  }

  // 3. 按成本升序排序（同成本胜率高优先 -> 阵亡少 -> 回合快）
  const sorted = [...uniq.values()].sort(
    (a, b) => a.costScore - b.costScore || b.winRate - a.winRate || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns
  );

  // 4. 提取帕累托前沿：最低成本必选，后续仅当胜率严格高于前面全部低成本队才保留
  const frontier = [];
  let bestWr = -1;
  for (const item of sorted) {
    if (frontier.length === 0) {
      frontier.push(item);
      bestWr = item.winRate;
    } else if (item.winRate > bestWr) {
      frontier.push(item);
      bestWr = item.winRate;
    }
  }

  // 5. 若前沿超过 10 条，保留首条（最低首通）、末条（最高胜率）与中间均匀 8 条
  let picked = frontier;
  if (frontier.length > 10) {
    picked = [frontier[0]];
    const step = (frontier.length - 1) / 9;
    for (let i = 1; i < 9; i++) {
      picked.push(frontier[Math.round(i * step)]);
    }
    picked.push(frontier[frontier.length - 1]);
    // 防止四舍五入产生重复索引
    picked = [...new Set(picked)];
  }

  return picked.map((t, idx) => {
    const { _wins, ...clean } = t;
    return { ...clean, rank: idx + 1 };
  });
}

async function handleSolveAndPruneBucket(task) {
  const { spec, elite, existingTop10 = [] } = task;
  const zone = g.LegendZones.ZONES.find((z) => z.id === spec.zoneId);
  if (!zone) throw new Error(`未找到精英区域 zoneId=${spec.zoneId}`);
  const foeTypes = g.Game.DEX[spec.foeId]?.types || [];

  // 合并已有高质量阵容与最新公式候选阵容，去重后做统一摸底
  const candidates = [];
  const candSigSet = new Set();
  const pushCand = (ids) => {
    if (!ids || ids.length !== 6) return;
    const sig = [...ids].sort((a, b) => a - b).join(',');
    if (!candSigSet.has(sig)) {
      candSigSet.add(sig);
      candidates.push(ids);
    }
  };
  for (const t of existingTop10.slice(0, 6)) pushCand(t.ids);
  for (const ids of buildDiverseEliteTeams(spec)) {
    if (candidates.length >= 16) break;
    pushCand(ids);
  }

  const initTeam = candidates[0].map((id) => ({ id, level: 100, shiny: false, rank: 0, reg: spec.region }));
  await eng.runOnce(
    { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite, team: initTeam, env: buildZoneEnv(spec) },
    210000 + spec.foeId * 59 + elite * 521,
    false
  );
  g.Game.gainXp = () => {};
  if (g.Adventure.tryCapture) g.Adventure.tryCapture = () => false;

  const evaluatedEntries = [];
  const evalAndPush = (ids, metas, builds) => {
    const vr = evalFullFast(zone, spec, elite, ids, metas, builds, FINAL_EVAL_RUNS);
    evaluatedEntries.push(finalizeEntry(ids, metas, builds, vr));
  };

  if (task.mode !== 'deep-lower') {
    const hasExistingSteady = existingTop10.some((t) => (t.winRate ?? 0) >= 80);

    // 阶段一：从低到高快速扫出最早可过线与中间阶梯（早停预筛大幅减少无效局数）
    const scanLadder = (teamList, maxStepsAfterFirst = 2) => {
      const metaList = teamList.map((ids) => ids.map((id) => getMonMetaForBoss(id, foeTypes)));
      let firstClearIdx = -1;
      let steadyIdx = -1;
      const tierHits = new Map();

      for (let li = 0; li < LEGAL_LADDER.length; li++) {
        if (firstClearIdx !== -1 && li > firstClearIdx + maxStepsAfterFirst) break;
        const l = LEGAL_LADDER[li];
        const rows = [];
        for (let ci = 0; ci < teamList.length; ci++) {
          const builds = makeLadderBuilds(metaList[ci], l);
          if (evalPassFast(zone, spec, elite, teamList[ci], metaList[ci], builds, 12, 1)) {
            const r = evalFullFast(zone, spec, elite, teamList[ci], metaList[ci], builds, 15);
            if (r.wins >= 1) {
              rows.push({ ci, ids: teamList[ci], metas: metaList[ci], li, wins: r.wins, winRate: r.winRate });
              if (rows.length >= 6 && firstClearIdx !== -1) break;
            }
          }
        }
        if (rows.length) {
          rows.sort((a, b) => b.wins - a.wins);
          tierHits.set(li, rows);
          if (firstClearIdx === -1 && rows.some((x) => x.wins >= 2)) {
            firstClearIdx = li;
          }
          if (rows[0].winRate >= 85) {
            steadyIdx = li;
            break;
          }
        }
      }
      if (firstClearIdx === -1 && tierHits.size > 0) {
        firstClearIdx = Math.min(...tierHits.keys());
      }
      return { firstClearIdx, steadyIdx, tierHits };
    };

    let { firstClearIdx, steadyIdx, tierHits } = scanLadder(candidates, hasExistingSteady ? 1 : 2);

    const bestSteadyWr = steadyIdx >= 0 ? tierHits.get(steadyIdx)?.[0]?.winRate ?? 0 : 0;
    if (firstClearIdx === -1 || (!hasExistingSteady && bestSteadyWr < 80)) {
      const empTeams = buildEmpiricalMixTeams(spec, zone, elite, foeTypes);
      const extraTeams = [];
      for (const ids of empTeams) {
        if (extraTeams.length >= 16) break;
        const sig = [...ids].sort((a, b) => a - b).join(',');
        if (!candSigSet.has(sig)) {
          candSigSet.add(sig);
          extraTeams.push(ids);
        }
      }
      if (extraTeams.length) {
        const empScan = scanLadder(extraTeams, 2);
        for (const [li, rows] of empScan.tierHits.entries()) {
          const merged = [...(tierHits.get(li) || []), ...rows].sort((a, b) => b.wins - a.wins);
          tierHits.set(li, merged);
        }
        if (empScan.firstClearIdx !== -1 && (firstClearIdx === -1 || empScan.firstClearIdx < firstClearIdx)) {
          firstClearIdx = empScan.firstClearIdx;
        }
        if (empScan.steadyIdx !== -1 && (steadyIdx === -1 || empScan.steadyIdx < steadyIdx)) {
          steadyIdx = empScan.steadyIdx;
        }
      }
    }

    // 阶段二：收集多梯度配置（40 局终验池）
    const baseIndices = new Set([0, 1, 2, 3]);
    const zeroIdx = existingTop10.findIndex((t) => t.isZeroLegend);
    if (zeroIdx >= 0) baseIndices.add(zeroIdx);
    for (const idx of baseIndices) {
      const t = existingTop10[idx];
      if (!t) continue;
      const metas = t.ids.map((id) => getMonMetaForBoss(id, foeTypes));
      const builds = (t.monBuilds || t.ids.map(() => ({ s: 0, t: 0, r: 0 }))).map((b, i) => ({
        s: metas[i].isLegend ? false : Boolean(b.s),
        t: Math.min(MAX_TASTE_IDX, Math.max(0, Number(b.t || 0))),
        r: Number(b.r || 0)
      }));
      evalAndPush(t.ids, metas, builds);
    }

    if (firstClearIdx !== -1) {
      const firstRows = tierHits.get(firstClearIdx) || [];
      const pickReps = (rows) => {
        const reps = [];
        const seenId = new Set();
        for (const r of rows) {
          const k = r.ids.join(',');
          if (!seenId.has(k) && reps.length < 2) {
            seenId.add(k);
            reps.push(r);
          }
        }
        const zeroLeg = rows.find((r) => r.ids.every((id) => !LEGEND_SET.has(id)));
        if (zeroLeg && !seenId.has(zeroLeg.ids.join(','))) reps.push(zeroLeg);
        return reps;
      };

      const repsFirst = pickReps(firstRows);
      for (const rep of repsFirst) {
        if (firstClearIdx === 0) {
          const rawBuilds = makeLadderBuilds(rep.metas, LEGAL_LADDER[0]);
          evalAndPush(rep.ids, rep.metas, rawBuilds);
        } else {
          const minW = rep.wins >= 2 ? 2 : 1;
          const startB = makeLadderBuilds(rep.metas, LEGAL_LADDER[firstClearIdx]);
          const peeledLow = peelTeamByCost(zone, spec, elite, rep.ids, rep.metas, startB, 20, minW);
          evalAndPush(rep.ids, rep.metas, peeledLow);
        }
      }

      const bestFirstWr = firstRows[0]?.winRate ?? 0;
      if (bestFirstWr < 85) {
        const midLi = Math.min(LEGAL_LADDER.length - 1, firstClearIdx + 1);
        if (midLi > firstClearIdx) {
          const stepRows = tierHits.get(midLi) || firstRows;
          const stepReps = pickReps(stepRows).slice(0, 2);
          for (const rep of stepReps) {
            const startB = makeLadderBuilds(rep.metas, LEGAL_LADDER[midLi]);
            const peeled = peelTeamByCost(zone, spec, elite, rep.ids, rep.metas, startB, 15, 6);
            evalAndPush(rep.ids, rep.metas, peeled);
          }
        }
        if (!hasExistingSteady) {
          const highLi = steadyIdx !== -1 ? steadyIdx : Math.min(LEGAL_LADDER.length - 1, firstClearIdx + 2);
          if (highLi > midLi) {
            const stepRows = tierHits.get(highLi) || firstRows;
            const rep = pickReps(stepRows)[0];
            if (rep) {
              const startB = makeLadderBuilds(rep.metas, LEGAL_LADDER[highLi]);
              const peeled = peelTeamByCost(zone, spec, elite, rep.ids, rep.metas, startB, 15, 12);
              evalAndPush(rep.ids, rep.metas, peeled);
            }
          }
        }
      }
    }
  }

  // 阶段二末尾 / 深度下探：从已知高胜率低点逐阶单降最贵宝石与尝试 0 闪（35 局 ≥ 2 胜），补全真实极限首通与中间梯度
  const runDeepLower = (seedEntries) => {
    const extraOut = [];
    const seenState = new Set();
    const recordAndTry = (ids, metas, builds) => {
      const key = `${ids.join(',')}|${builds.map((b) => `${b.s ? 1 : 0}:${b.t}:${b.r}`).join(',')}`;
      if (seenState.has(key)) return;
      seenState.add(key);
      const vr = evalFullFast(zone, spec, elite, ids, metas, builds, FINAL_EVAL_RUNS);
      extraOut.push(finalizeEntry(ids, metas, builds, vr));
    };

    for (const seed of seedEntries) {
      const ids = seed.ids;
      const metas = seed.metas;
      let cur = cloneBuilds(seed.builds);

      // 1) 尝试一次性全去闪（解决如 30 阶 0 闪即可低概率过关的方案）
      if (cur.some((b) => b.s)) {
        const noShiny = cur.map((b) => ({ ...b, s: false }));
        if (evalPassFast(zone, spec, elite, ids, metas, noShiny, 40, 2)) {
          cur = noShiny;
          recordAndTry(ids, metas, cur);
        }
      }

      // 2) 贪心平滑降阶：每轮挑选当前可降项（优先高价宝石 r-1，其次去闪 s=false），用 35 局 ≥2 胜测试
      for (let step = 0; step < 36; step++) {
        const cands = [];
        for (let i = 0; i < ids.length; i++) {
          if (cur[i].r > 0) cands.push({ i, field: 'r', nextVal: cur[i].r - 1, save: metas[i].gemCost * 10 });
          if (cur[i].s) cands.push({ i, field: 's', nextVal: false, save: 1200 });
        }
        if (!cands.length) break;
        cands.sort((a, b) => b.save - a.save || b.i - a.i);
        let moved = false;
        // 若最贵那只降 1 阶失败，尝试列表中前 4 个不同槽位（防止依赖前排某 1 只核心）
        for (const c of cands.slice(0, 4)) {
          const nb = cloneBuilds(cur);
          nb[c.i][c.field] = c.nextVal;
          if (evalPassFast(zone, spec, elite, ids, metas, nb, 35, 2)) {
            cur = nb;
            recordAndTry(ids, metas, cur);
            moved = true;
            break;
          }
        }
        if (!moved) break;
      }

      // 3) 若已经到达低点，对口味做一次 35 局 ≥2 胜 17 档剥离
      const peeledT = peelTeamByCost(zone, spec, elite, ids, metas, cur, 35, 2);
      recordAndTry(ids, metas, peeledT);
    }
    return extraOut;
  };

  if (task.mode === 'deep-lower') {
    const seeds = [];
    for (const t of existingTop10.slice(0, 2)) {
      const metas = t.ids.map((id) => getMonMetaForBoss(id, foeTypes));
      const builds = (t.monBuilds || t.ids.map(() => ({ s: 0, t: 0, r: 0 }))).map((b, i) => ({
        s: metas[i].isLegend ? false : Boolean(b.s),
        t: Math.min(MAX_TASTE_IDX, Math.max(0, Number(b.t || 0))),
        r: Number(b.r || 0)
      }));
      seeds.push({ ids: t.ids, metas, builds });
    }
    if (task.fcBuilds?.length) {
      const fcIds = task.fcBuilds.map((m) => m.id);
      const metas = fcIds.map((id) => getMonMetaForBoss(id, foeTypes));
      const tMap = [0, 1, 5, 9, 13, MAX_TASTE_IDX];
      const builds = task.fcBuilds.map((m) => ({
        s: false,
        t: m.t > 0 ? (tMap[Math.min(5, m.t)] || MAX_TASTE_IDX) : 0,
        r: Number(m.r || 0)
      }));
      seeds.push({ ids: fcIds, metas, builds });
      const vrFc = evalFullFast(zone, spec, elite, fcIds, metas, builds, FINAL_EVAL_RUNS);
      evaluatedEntries.push(finalizeEntry(fcIds, metas, builds, vrFc));
    }
    // 复验原有全部保留梯度，确保不被丢失
    for (const t of existingTop10) {
      const metas = t.ids.map((id) => getMonMetaForBoss(id, foeTypes));
      const builds = (t.monBuilds || t.ids.map(() => ({ s: 0, t: 0, r: 0 }))).map((b, i) => ({
        s: metas[i].isLegend ? false : Boolean(b.s),
        t: Math.min(MAX_TASTE_IDX, Math.max(0, Number(b.t || 0))),
        r: Number(b.r || 0)
      }));
      evalAndPush(t.ids, metas, builds);
    }
    evaluatedEntries.push(...runDeepLower(seeds));
    const paretoList = buildParetoTop10(evaluatedEntries);
    const best = paretoList[0];
    return {
      id: task.id,
      foeId: spec.foeId,
      elite,
      bucket: {
        elite,
        minTierKey: best?.tierKey || 'raw_R0',
        minTierLabel: best?.tierLabel || '裸面板 R0',
        minCostSummary: best?.costSummary || '无可用方案',
        minCostScore: best?.costScore ?? 0,
        bossHp: best?.bossHp || 0,
        top10: paretoList
      }
    };
  }

  // 阶段三：汇总并筛选帕累托前沿 Top 10（成本升序且胜率严格递增）
  let paretoList = buildParetoTop10(evaluatedEntries);
  if (paretoList[0] && paretoList[0].costScore > 0 && paretoList[0].winRate >= 30) {
    const seed0 = paretoList[0];
    const metas = seed0.ids.map((id) => getMonMetaForBoss(id, foeTypes));
    const builds = seed0.monBuilds.map((b, i) => ({
      s: metas[i].isLegend ? false : Boolean(b.s),
      t: b.t || 0,
      r: b.r || 0
    }));
    evaluatedEntries.push(...runDeepLower([{ ids: seed0.ids, metas, builds }]));
    paretoList = buildParetoTop10(evaluatedEntries);
  }
  const best = paretoList[0];

  return {
    id: task.id,
    foeId: spec.foeId,
    elite,
    bucket: {
      elite,
      minTierKey: best?.tierKey || 'raw_R0',
      minTierLabel: best?.tierLabel || '裸面板 R0',
      minCostSummary: best?.costSummary || '无可用方案',
      minCostScore: best?.costScore ?? 0,
      bossHp: best?.bossHp || 0,
      top10: paretoList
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
