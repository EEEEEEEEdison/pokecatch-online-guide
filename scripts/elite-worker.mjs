/**
 * 全神兽「普通校验 + 精英 I~V 阶最低配置 Top 10」并行 Worker
 * 仅只读加载 ../../sim/core/engine.mjs 与 ../../sim/core/pools.mjs，不修改 site/ 之外任何文件。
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

// 将 8 个游走神兽的精英区域并入沙箱内 ZONES，使 engine.mjs 可原生模拟其精英 I~V 战
for (const rz of g.LegendZones.ROAM_ZONES || []) {
  if (!g.LegendZones.ZONES.some((z) => z.id === rz.id)) {
    g.LegendZones.ZONES.push(rz);
  }
}

// 寻找满月/新月时间戳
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

// 严格按养成成本升序的 8 级练度阶梯
const TIER_LADDER = [
  { idx: 0, key: 'raw_R0', label: '裸面板 R0', shiny: false, rank: 0, taste: false },
  { idx: 1, key: 'taste_R0', label: '满口味 R0', shiny: false, rank: 0, taste: true },
  { idx: 2, key: 'shiny_R0', label: '闪+满口味 R0', shiny: true, rank: 0, taste: true },
  { idx: 3, key: 'shiny_R1', label: '闪+满口味 R1', shiny: true, rank: 1, taste: true },
  { idx: 4, key: 'shiny_R2', label: '闪+满口味 R2', shiny: true, rank: 2, taste: true },
  { idx: 5, key: 'shiny_R3', label: '闪+满口味 R3', shiny: true, rank: 3, taste: true },
  { idx: 6, key: 'shiny_R4', label: '闪+满口味 R4', shiny: true, rank: 4, taste: true },
  { idx: 7, key: 'shiny_R5', label: '闪+满口味 R5', shiny: true, rank: 5, taste: true }
];

const WIN_THRESHOLD = 80;

// 构建全 5 区合法通池（#1~#649 + 多形态，排除世界 Boss 阿尔宙斯 #493 及其石板形态、未知图腾）
const GLOBAL_POOL = [];
const LEGEND_SET = new Set();
const NON_LEGEND_POOL = [];
const LEGEND_POOL = [];
{
  const dexList = Object.values(g.Game.DEX || {});
  for (const d of dexList) {
    if (!d?.id) continue;
    const base = g.FORMS?.baseOf?.(d.id) ?? d.id;
    if (base === 493 || d.id === 493 || Math.floor(d.id / 100) === 493) continue; // 排除阿尔宙斯
    if (d.id === 90025 || d.isUnown || Math.floor(d.id / 100) === 201) continue; // 排除未知图腾与特别皮卡丘
    if (d.num > 649) continue;
    // 只取终极形态或强力单形态（节省解析打分噪声）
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

function buildTeamSpecs(ids, tierObj, region) {
  return ids.map((id) => {
    const st = g.Game.DEX[id]?.stats || { atk: 100, spa: 100 };
    const mainOff = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
    const dump = mainOff === 'atk' ? 'spa' : 'atk';
    const isLegend = LEGEND_SET.has(id);
    return {
      id,
      level: 100,
      // 原版常规传说与游走传说均锁闪，统一禁止传说/幻兽异色
      shiny: isLegend ? false : tierObj.shiny,
      rank: tierObj.rank,
      reg: region,
      // 原版口味总额封顶 +20%（最多双味分摊），单味拉满主攻为合法上限
      ...(tierObj.taste
        ? { taste: { hate: dump, up: { [mainOff]: 'max' } } }
        : {})
    };
  });
}

function buildZoneEnv(spec) {
  const env = {};
  if (spec.when === 'day') env.daytime = 'day';
  else if (spec.when === 'night') env.daytime = 'night';
  if (spec.moon === 'full') env.time = MOON.fullMs;
  else if (spec.moon === 'new') env.time = MOON.newMs;
  if (spec.weather) env.weather = spec.weather;
  else env.weather = 'clear';
  return env;
}

async function runZoneEval(spec, elite, ids, tierObj, runs, seed) {
  const team = buildTeamSpecs(ids, tierObj, spec.region);
  const env = buildZoneEnv(spec);
  const req =
    elite === 0 && spec.kind === 'roam'
      ? { mode: 'roam', target: spec.foeId, team, env }
      : { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite, team, env };

  let wins = 0;
  let totalTurns = 0;
  let totalKo = 0;
  let bossHp = 0;

  for (let i = 0; i < runs; i++) {
    const r = await eng.runOnce(req, seed + i, false);
    if (r.cleared) wins++;
    totalTurns += r.totalTurns || 0;
    if (r.meter?.rows?.length) {
      bossHp = r.meter.bossHp || bossHp;
      totalKo += r.meter.rows.filter((x) => x.ko).length;
    } else if (r.survivors?.length) {
      const alive = r.survivors.filter((s) => s.alive).length;
      totalKo += Math.max(0, ids.length - alive);
    }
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
    const mon = G.makeMon(id, 100, { shiny: true, rank: 2 });
    const mainOff = pokedexTasteMap.get(id) ?? (dex.stats?.atk >= dex.stats?.spa ? 'atk' : 'spa');
    mon.taste = { h: mainOff === 'atk' ? 'spa' : 'atk', up: { [mainOff]: 25 }, sw: {}, n: 25 };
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

function buildDiverseEliteTeams(spec) {
  const { legRanked, nonLegRanked } = scoreCandidatesForBoss(spec);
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

  // 1. 前 10 名不同传说各带最强 5 非传说（10 队）
  for (const lid of legRanked.slice(0, 10)) {
    tryPush(pickNonLegs(lid, new Set(), 5));
  }

  // 2. 前 3 名传说搭配不同非传说轮换子集（10 队，探索更强协同与替补）
  const topNon = nonLegRanked.slice(0, 16);
  for (let li = 0; li < Math.min(3, legRanked.length); li++) {
    const lid = legRanked[li];
    for (let skipIdx = 0; skipIdx < 5 && teams.length < 20; skipIdx++) {
      const skip = new Set([topNon[skipIdx]]);
      tryPush(pickNonLegs(lid, skip, 5));
    }
  }

  // 3. 4 套纯非传说（0 传说）精英挑战队
  tryPush(pickNonLegs(null, new Set(), 6));
  for (let skipIdx = 0; skipIdx < 4 && teams.length < 24; skipIdx++) {
    tryPush(pickNonLegs(null, new Set([topNon[skipIdx]]), 6));
  }

  return teams.slice(0, 24);
}

async function handleVerifyNormal(task) {
  const { spec, existingTop10, runs = 40 } = task;
  const verified = [];
  let maxDrift = 0;

  for (let i = 0; i < existingTop10.length; i++) {
    const t = existingTop10[i];
    const r = await runZoneEval(spec, 0, t.ids, TIER_LADDER[0], runs, 81000 + spec.foeId * 17 + i * 31);
    const drift = Math.abs(r.winRate - t.winRate);
    if (drift > maxDrift) maxDrift = drift;
    verified.push({
      rank: i + 1,
      ids: t.ids,
      namesZh: t.namesZh,
      tierKey: 'raw_R0',
      tierLabel: '裸面板 R0',
      winRate: r.winRate,
      oldWinRate: t.winRate,
      avgKo: r.avgKo,
      avgTurns: r.avgTurns,
      bossHp: r.bossHp,
      isZeroLegend: t.ids.every((id) => !LEGEND_SET.has(id))
    });
  }

  // 重新按实测结果严格排序
  verified.sort((a, b) => b.winRate - a.winRate || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns);
  verified.forEach((v, idx) => (v.rank = idx + 1));

  return {
    id: task.id,
    foeId: spec.foeId,
    maxDrift: +maxDrift.toFixed(1),
    bossHp: verified[0]?.bossHp || 0,
    top10: verified
  };
}

async function handleSolveEliteBoss(task) {
  const { spec } = task;
  const candidates = buildDiverseEliteTeams(spec);
  const probeTeams = candidates.slice(0, 4);
  const eliteTiers = {};

  for (let elite = 1; elite <= 5; elite++) {
    // 1. 快速探测最低能达 ≥80% 的练度档位（起点猜测：elite+1 对应 shiny_R{elite-1}）
    let guessIdx = Math.min(7, Math.max(0, elite + 1));
    const probeAt = async (tIdx) => {
      let bestWr = 0;
      for (let pi = 0; pi < probeTeams.length; pi++) {
        const r = await runZoneEval(spec, elite, probeTeams[pi], TIER_LADDER[tIdx], 12, 41000 + spec.foeId * 13 + elite * 100 + tIdx * 19 + pi * 7);
        if (r.winRate > bestWr) bestWr = r.winRate;
        if (bestWr >= WIN_THRESHOLD) return bestWr;
      }
      return bestWr;
    };

    let minTierIdx = guessIdx;
    const gWr = await probeAt(guessIdx);
    if (gWr >= WIN_THRESHOLD) {
      while (minTierIdx > 0) {
        const lowerWr = await probeAt(minTierIdx - 1);
        if (lowerWr >= WIN_THRESHOLD) minTierIdx--;
        else break;
      }
    } else {
      while (minTierIdx < TIER_LADDER.length - 1) {
        minTierIdx++;
        const upWr = await probeAt(minTierIdx);
        if (upWr >= WIN_THRESHOLD) break;
      }
    }

    // 2. 在最低达标档位评估全部 24 支候选队
    const evalRows = [];
    for (let ci = 0; ci < candidates.length; ci++) {
      const ids = candidates[ci];
      const r = await runZoneEval(spec, elite, ids, TIER_LADDER[minTierIdx], 16, 61000 + spec.foeId * 23 + elite * 211 + ci * 11);
      evalRows.push({ ids, tierIdx: minTierIdx, ...r });
    }

    // 3. 若在 minTierIdx 达 ≥80% 的队伍不足 10 支且尚未到 R5，则在 minTierIdx + 1 补评其余队伍
    const passedAtMin = evalRows.filter((x) => x.winRate >= WIN_THRESHOLD);
    const finalPool = [...passedAtMin];
    if (passedAtMin.length < 10 && minTierIdx < TIER_LADDER.length - 1) {
      const nextIdx = minTierIdx + 1;
      const rest = evalRows
        .filter((x) => x.winRate < WIN_THRESHOLD)
        .sort((a, b) => b.winRate - a.winRate || a.avgKo - b.avgKo)
        .slice(0, 14);
      for (let ri = 0; ri < rest.length; ri++) {
        const ids = rest[ri].ids;
        const r = await runZoneEval(spec, elite, ids, TIER_LADDER[nextIdx], 16, 71000 + spec.foeId * 29 + elite * 223 + ri * 13);
        finalPool.push({ ids, tierIdx: nextIdx, ...r });
      }
    } else if (passedAtMin.length < 10) {
      // 已经是 R5 满配仍不足 10 支 ≥80%，保留按胜率降序全部候选
      for (const x of evalRows) {
        if (!finalPool.includes(x)) finalPool.push(x);
      }
    }

    // 排序挑出前 10 支：先按是否 ≥80% → 练度越低越靠前 → 胜率越高 → 阵亡越少 → 回合越快
    finalPool.sort(
      (a, b) =>
        Number(b.winRate >= WIN_THRESHOLD) - Number(a.winRate >= WIN_THRESHOLD) ||
        a.tierIdx - b.tierIdx ||
        b.winRate - a.winRate ||
        a.avgKo - b.avgKo ||
        a.avgTurns - b.avgTurns
    );
    const shortlist = finalPool.slice(0, 10);

    // 4. 对最终 Top 10 执行 40 次独立种子终验
    const verifiedTop10 = [];
    for (let ti = 0; ti < shortlist.length; ti++) {
      const item = shortlist[ti];
      const tierObj = TIER_LADDER[item.tierIdx];
      const vr = await runZoneEval(spec, elite, item.ids, tierObj, 40, 91000 + spec.foeId * 37 + elite * 307 + ti * 17);
      verifiedTop10.push({
        rank: ti + 1,
        ids: item.ids,
        namesZh: item.ids.map((id) => eng.getMonName(id)),
        tierIdx: item.tierIdx,
        tierKey: tierObj.key,
        tierLabel: tierObj.label,
        winRate: vr.winRate,
        avgKo: vr.avgKo,
        avgTurns: vr.avgTurns,
        bossHp: vr.bossHp,
        isZeroLegend: item.ids.every((id) => !LEGEND_SET.has(id))
      });
    }

    verifiedTop10.sort(
      (a, b) =>
        Number(b.winRate >= WIN_THRESHOLD) - Number(a.winRate >= WIN_THRESHOLD) ||
        a.tierIdx - b.tierIdx ||
        b.winRate - a.winRate ||
        a.avgKo - b.avgKo ||
        a.avgTurns - b.avgTurns
    );
    verifiedTop10.forEach((v, idx) => (v.rank = idx + 1));

    const bestTier = verifiedTop10[0]?.tierLabel || TIER_LADDER[minTierIdx].label;
    const bestTierKey = verifiedTop10[0]?.tierKey || TIER_LADDER[minTierIdx].key;

    eliteTiers[String(elite)] = {
      elite,
      minTierKey: bestTierKey,
      minTierLabel: bestTier,
      bossHp: verifiedTop10[0]?.bossHp || 0,
      top10: verifiedTop10
    };
  }

  return {
    id: task.id,
    foeId: spec.foeId,
    eliteTiers
  };
}

parentPort.on('message', async (task) => {
  try {
    const result =
      task.kind === 'verify-normal'
        ? await handleVerifyNormal(task)
        : await handleSolveEliteBoss(task);
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.message || String(err) });
  }
});
