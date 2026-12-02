/**
 * 神兽挑战「全 17 档单颗能量方块二分精修」Worker（单 Boss × 单精英阶）
 *
 * 100% 对齐原版 cache/app.js 与图鉴推荐口味（pokedex-full.json）：
 * - 传说与幻兽锁非闪（shiny = false）
 * - 每只宝可梦固定采用图鉴推荐口味（辣=物攻嫌弃特攻 / 涩=特攻嫌弃物攻）
 * - 精确覆盖全部 18 个合法档位：
 *   - t = 0: 未开口味（裸，0%，无嫌弃）
 *   - t = 1..17: 开启图鉴推荐口味（天然喜欢 +10.0% / 嫌弃 -20.0% 起步，再喂 k = t - 1 ∈ [0..16] 颗单色方块至 +20.0%）
 * - 对现有 2,650 支精英队逐只做 0..17 精确二分查找 + 20 局独立终验（≥ 16/20 = 80%）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parentPort } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POKEDEX_PATH = path.resolve(__dirname, '../docs/.vitepress/data/pokedex-full.json');

const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();
g.Game.save = () => {};

for (const rz of g.LegendZones.ROAM_ZONES || []) {
  if (!g.LegendZones.ZONES.some((z) => z.id === rz.id)) {
    g.LegendZones.ZONES.push(rz);
  }
}

// 从 pokedex-full.json 加载每只宝可梦的图鉴推荐主攻方向（确保全站 100% 统一）
const pokedexTasteMap = new Map();
{
  const pd = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
  for (const p of pd.list || []) {
    if (p.tasteRec?.main) {
      pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
    }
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
const WIN_THRESHOLD = 80;
const GEM_COST_BY_TIER = [100, 170, 340, 1000, 1000];

function getMonMeta(id) {
  const dex = g.Game.DEX[id] || {};
  const st = dex.stats || { atk: 100, spa: 100 };
  const isLegend = Boolean(dex.legendary || dex.mythical);
  const mainOff = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
  const dump = mainOff === 'atk' ? 'spa' : 'atk';
  const flavorZh = mainOff === 'atk' ? '辣' : '涩';
  const tierIdx = g.Game.tierIndex?.(g.Game.candyFamily?.(id) ?? id) ?? (isLegend ? 3 : 2);
  const gemCost = isLegend ? 1000 : GEM_COST_BY_TIER[Math.min(4, Math.max(0, tierIdx))] || 340;
  return { isLegend, mainOff, dump, flavorZh, gemCost };
}

function monUnitCost(meta, b) {
  const rankCost = b.r * meta.gemCost * 10;
  const shinyCost = b.s ? 1200 : 0;
  const tasteCost = b.t <= 0 ? 0 : 20 + (b.t - 1) * 6; // 开味 20，每多喂 1 颗方块 +6（满 16 颗 = 116）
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
    const mon = G.makeMon(ids[i], g.CONFIG.MAX_LEVEL, { shiny: m.isLegend ? false : Boolean(b.s) });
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
  if (lastMeter?.rows?.length) {
    bossHp = lastMeter.bossHp || 0;
    ko = lastMeter.rows.filter((x) => x.ko).length;
  } else {
    const alive = G.S.mons.filter((m) => m.hp > 0).length;
    ko = Math.max(0, teamLen - alive);
  }
  return { cleared, totalTurns, ko, bossHp };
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

function mapOldTasteToNew(oldT, buildObj) {
  if (oldT <= 0) return 0;
  // 已是 17 档精修后格式（含 k 或 pct 字段）时直接保留 0..17 索引，避免将 t=2/3 误映射为 7/17
  if (buildObj && (buildObj.k !== undefined || buildObj.pct !== undefined)) {
    return Math.min(MAX_TASTE_IDX, oldT);
  }
  if (oldT === 1) return 1; // +10.0%
  if (oldT === 2) return 7; // +14.9%
  if (oldT === 3) return MAX_TASTE_IDX; // +20.0%
  return Math.min(MAX_TASTE_IDX, oldT);
}

function isSlotFlavorFlipped(meta, buildObj) {
  if (!buildObj || Number(buildObj.t || 0) <= 0) return false;
  const lbl = String(buildObj.lbl || '');
  if (lbl.includes('辣') && meta.flavorZh !== '辣') return true;
  if (lbl.includes('涩') && meta.flavorZh !== '涩') return true;
  return false;
}

function cloneBuilds(builds) {
  return builds.map((b) => ({ ...b }));
}

function refineSingleTeam(zone, spec, elite, team) {
  const ids = team.ids;
  const metas = ids.map(getMonMeta);
  const rawBuilds = team.monBuilds || ids.map(() => ({ s: 0, t: 0, r: 0 }));
  const flippedSlots = rawBuilds.map((b, i) => isSlotFlavorFlipped(metas[i], b));
  const hasFlippedTaste = flippedSlots.some(Boolean);
  const origBuilds = rawBuilds.map((b, i) => ({
    s: metas[i].isLegend ? false : Boolean(b.s),
    t: flippedSlots[i] ? MAX_TASTE_IDX : mapOldTasteToNew(Number(b.t || 0), b),
    r: Number(b.r || 0)
  }));
  let builds = cloneBuilds(origBuilds);

  // 全员 0 口味：无需再细化，直接保留原实测并刷新结构
  if (builds.every((b) => b.t === 0)) {
    return finalizeTeam(team, metas, builds, {
      winRate: team.winRate,
      avgKo: team.avgKo,
      avgTurns: team.avgTurns,
      bossHp: team.bossHp
    });
  }

  // 本身在满档就低于 80%（且未发生口味方向反转）：直接用图鉴推荐口味做 20 局复验
  if (!hasFlippedTaste && team.winRate < WIN_THRESHOLD) {
    const vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);
    return finalizeTeam(team, metas, builds, vr);
  }

  // 1. 组试探：先看能否全队退回 0 口味，不行再看能否全队退回天然 +10.0%（0 颗方块）
  const tryAllT = (targetT) => {
    const nb = cloneBuilds(builds);
    let changed = false;
    for (const b of nb) {
      if (b.t > targetT) {
        b.t = targetT;
        changed = true;
      }
    }
    if (changed && evalPassFast(zone, spec, elite, ids, metas, nb, 5, 4)) {
      builds = nb;
      return true;
    }
    return false;
  };
  if (!tryAllT(0)) {
    tryAllT(1);
  }

  // 2. 从后排到前排（5→0）对每只带口味的宝可梦在全部合法档位 [0..origT] 精确二分探底
  for (let idx = ids.length - 1; idx >= 0; idx--) {
    const curT = builds[idx].t;
    if (curT <= 0) continue;

    // 先试 裸(0%)
    const nb0 = cloneBuilds(builds);
    nb0[idx].t = 0;
    if (evalPassFast(zone, spec, elite, ids, metas, nb0, 5, 4)) {
      builds = nb0;
      continue;
    }
    if (curT === 1) continue;

    // 再试 天然喜欢(+10.0%, 0颗)
    const nb1 = cloneBuilds(builds);
    nb1[idx].t = 1;
    if (evalPassFast(zone, spec, elite, ids, metas, nb1, 5, 4)) {
      builds = nb1;
      continue;
    }
    if (curT === 2) continue;

    // 二分查找 2..curT（对应 1..16 颗单色方块，至多 4 次测试精确到单颗方块！）
    let lo = 2;
    let hi = curT;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const nb = cloneBuilds(builds);
      nb[idx].t = mid;
      if (evalPassFast(zone, spec, elite, ids, metas, nb, 5, 4)) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    builds[idx].t = hi;
  }

  // 3. 20 局完整无早停终验（≥ 16/20 = 80.0%）；若随机波动略低则按最低成本逐颗补回
  let vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, true);
  let restores = 0;
  while (vr.winRate < WIN_THRESHOLD && restores < 6) {
    restores++;
    // 找前排可补的最少步幅（优先先开天然 +10%，或每次给未达原值的最前排主力 +2 颗方块）
    let picked = false;
    for (let idx = 0; idx < ids.length; idx++) {
      const capT = Math.max(origBuilds[idx].t, MAX_TASTE_IDX);
      if (builds[idx].t < origBuilds[idx].t) {
        const nextT = builds[idx].t === 0 ? 1 : Math.min(origBuilds[idx].t, builds[idx].t + 2);
        builds[idx].t = nextT;
        picked = true;
        break;
      } else if (restores >= 4 && builds[idx].t < capT) {
        builds[idx].t = Math.min(capT, builds[idx].t + 3);
        picked = true;
        break;
      }
    }
    if (!picked) {
      // 回退到初始已验证配置兜底
      builds = cloneBuilds(origBuilds);
      vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);
      break;
    }
    vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, restores < 6);
  }
  if (vr.winRate < WIN_THRESHOLD) {
    // 仍不足 80%：按最低成本继续把剩余未满味的主力位逐档抬高（0→1→7→13→17），确保不因过剪掉到 75%
    for (let idx = 0; idx < ids.length && vr.winRate < WIN_THRESHOLD; idx++) {
      for (const targetT of [1, 7, 13, MAX_TASTE_IDX]) {
        if (builds[idx].t >= targetT) continue;
        builds[idx].t = targetT;
        vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, true);
        if (vr.winRate >= WIN_THRESHOLD) break;
      }
    }
  }
  if (vr.avgTurns === 0) vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);

  return finalizeTeam(team, metas, builds, vr);
}

// 快速补齐模式：仅针对因 5 局早停波动过剪而落到 75% 的少数场次，把前排主力口味微调回 ≥ 80%
function repairSub80Team(zone, spec, elite, team) {
  const ids = team.ids;
  const metas = ids.map(getMonMeta);
  const builds = (team.monBuilds || ids.map(() => ({ s: 0, t: 0, r: 0 }))).map((b, i) => ({
    s: metas[i].isLegend ? false : Boolean(b.s),
    t: Math.min(MAX_TASTE_IDX, Math.max(0, Number(b.t || 0))),
    r: Number(b.r || 0)
  }));
  if (team.winRate >= WIN_THRESHOLD) {
    return finalizeTeam(team, metas, builds, {
      winRate: team.winRate,
      avgKo: team.avgKo,
      avgTurns: team.avgTurns,
      bossHp: team.bossHp
    });
  }
  let vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, true);
  // 优先给当前已有闪/高阶的主力位补口味（0→1→4→8→12→17）
  const slotOrder = ids
    .map((_, i) => i)
    .sort((a, b) => (builds[b].r * 10 + (builds[b].s ? 5 : 0)) - (builds[a].r * 10 + (builds[a].s ? 5 : 0)) || a - b);
  for (const idx of slotOrder) {
    if (vr.winRate >= WIN_THRESHOLD) break;
    for (const targetT of [1, 4, 8, 12, MAX_TASTE_IDX]) {
      if (builds[idx].t >= targetT) continue;
      builds[idx].t = targetT;
      vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, true);
      if (vr.winRate >= WIN_THRESHOLD) break;
    }
  }
  // 若全员口味补满仍 < 80%，按成本升序尝试补非传说闪光或升宝石阶数（<= 5）
  let extraSteps = 0;
  while (vr.winRate < WIN_THRESHOLD && extraSteps < 15) {
    extraSteps++;
    const upgrades = [];
    for (let idx = 0; idx < ids.length; idx++) {
      const b = builds[idx];
      const m = metas[idx];
      if (!b.s && !m.isLegend) upgrades.push({ idx, field: 's', nextVal: true, cost: 1200 });
      if (b.r < 5) upgrades.push({ idx, field: 'r', nextVal: b.r + 1, cost: m.gemCost * 10 });
    }
    if (!upgrades.length) break;
    upgrades.sort((a, b) => a.cost - b.cost || a.idx - b.idx);
    const pick = upgrades[0];
    builds[pick.idx][pick.field] = pick.nextVal;
    vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, extraSteps < 15);
  }
  if (vr.avgTurns === 0) vr = evalFullFast(zone, spec, elite, ids, metas, builds, 20, false);
  return finalizeTeam(team, metas, builds, vr);
}

function finalizeTeam(team, metas, builds, vr) {
  const costScore = teamTotalCost(metas, builds);
  const costSummary = formatTeamCostSummary(metas, builds);
  const monBuilds = builds.map((b, i) => {
    const step = TASTE_STEPS[Math.min(MAX_TASTE_IDX, b.t)];
    return {
      s: b.s ? 1 : 0,
      t: b.t, // 0=裸, 1..17 对应 k=0..16 颗单色方块
      k: step.k, // -1=裸, 0..16 颗
      pct: step.pct, // 0, 10, 10.9, ..., 20
      r: b.r,
      lbl: formatMonBuildLabel(metas[i], b)
    };
  });
  return {
    ...team,
    winRate: vr.winRate,
    avgKo: vr.avgKo,
    avgTurns: vr.avgTurns,
    bossHp: vr.bossHp || team.bossHp,
    costScore,
    costSummary,
    monBuilds
  };
}

async function handleRefineBucket(task) {
  const { spec, elite, bucket } = task;
  const zone = g.LegendZones.ZONES.find((z) => z.id === spec.zoneId);
  if (!zone) throw new Error(`未找到精英区域 zoneId=${spec.zoneId}`);

  const initTeam = bucket.top10[0].ids.map((id) => ({ id, level: 100, shiny: false, rank: 0, reg: spec.region }));
  await eng.runOnce(
    { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite, team: initTeam, env: buildZoneEnv(spec) },
    260000 + spec.foeId * 61 + elite * 541,
    false
  );
  g.Game.gainXp = () => {};
  if (g.Adventure.tryCapture) g.Adventure.tryCapture = () => false;

  const refinedList = bucket.top10.map((t) =>
    task.fixSub80 ? repairSub80Team(zone, spec, elite, t) : refineSingleTeam(zone, spec, elite, t)
  );

  const valid = refinedList.filter((t) => (t.winRate ?? 0) > 0);
  valid.sort((a, b) => a.costScore - b.costScore || b.winRate - a.winRate || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns);
  const paretoList = [];
  let bestWr = -1;
  for (const item of valid) {
    if (paretoList.length === 0 || item.winRate > bestWr) {
      paretoList.push(item);
      bestWr = item.winRate;
    }
  }
  paretoList.forEach((t, idx) => (t.rank = idx + 1));

  const best = paretoList[0];
  return {
    id: task.id,
    foeId: spec.foeId,
    elite,
    bucket: {
      ...bucket,
      minTierKey: best?.tierKey || bucket.minTierKey,
      minTierLabel: best?.tierLabel || bucket.minTierLabel,
      minCostSummary: best?.costSummary || bucket.minTierLabel,
      minCostScore: best?.costScore ?? 0,
      top10: paretoList
    }
  };
}

parentPort.on('message', async (task) => {
  try {
    const result = await handleRefineBucket(task);
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
  }
});
