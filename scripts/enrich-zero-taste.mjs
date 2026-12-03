/**
 * 22 核增量补齐「全队 0 口味（无宝可方块）」与「0 阶（R0）」实测变体脚本
 *
 * 在现有 265 档 1,902 套差异化 squads 基础上，针对每套阵容快速探测：
 * 1. 全队 0 异色 + 0 口味阶梯（R0..R5）：寻找「0闪·0味最低首通」与「0闪·0味 ≥80% 稳过」；
 * 2. 若 0 闪 + 0 口味无解或未达 80% 稳过，再探「非传说闪 + 0 口味阶梯（R0..R5）」；
 * 3. 若已有含口味的 R0 变体不达 80% 或尚未探测「0 阶纯靠闪+口味」路径，顺手补探「0 阶满口味（0闪/含闪）」；
 * 4. 所有新增变体均经与 prune-worker.mjs 完全一致的 100 局固定种子终验（trialSeed(foeId, elite, 1, i)）；
 * 5. 为全部变体与阵容补齐 isZeroTaste / isZeroRank / hasZeroTaste / hasZeroRank 字段，并同步更新全局帕累托 top10。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';
import { getGlobalLegendBossSpecs } from '../../sim/core/pools.mjs';
import { ELITE_RULE, FINAL_EVAL_RUNS, MAX_VARIANTS_PER_SQUAD, tasteSteps } from './elite-frontier.mjs';
import { validateElites } from './validate-legend-challenges.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'legend-challenges.json');
const POKEDEX_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'pokedex-full.json');

const GEM_COST_BY_TIER = [100, 170, 340, 1000, 1000];
const signature = (ids, builds) => `${ids.join(',')}|${builds.map((b) => `${+Boolean(b.s)}:${b.t}:${b.r}`).join(',')}`;
const trialSeed = (foeId, elite, phase, trial) => (foeId * 5 + elite) * 1024 + phase * 256 + trial + 12000000;

if (isMainThread) {
  const t0 = Date.now();
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();

  const allSpecs = getGlobalLegendBossSpecs(g);
  const specByFoe = new Map(allSpecs.map((s) => [s.foeId, s]));
  const roamZoneById = new Map((g.LegendZones.ROAM_ZONES || []).map((z) => [z.id, z]));

  const sampleArg = process.argv.find((a) => a.startsWith('--sample='));
  const sampleIds = sampleArg ? new Set(sampleArg.slice(9).split(',').map(Number).filter(Number.isFinite)) : null;

  const tasks = [];
  for (const b of data.bosses) {
    if (!b.hasElite || !b.elites) continue;
    if (sampleIds && !sampleIds.has(b.foeId)) continue;
    const baseSpec = specByFoe.get(b.foeId);
    const rz = roamZoneById.get(b.foeId);
    const spec = rz
      ? { foeId: b.foeId, zoneId: rz.id, kind: 'zone', region: rz.region, weather: rz.weather || null, when: null, moon: null }
      : baseSpec;
    for (let elite = 1; elite <= 5; elite++) {
      const bucket = b.elites[String(elite)];
      if (!bucket?.squads?.length) continue;
      tasks.push({ boss: b, spec, elite, bucket });
    }
  }

  tasks.sort((a, b) => b.elite - a.elite);
  const numWorkers = Math.min(22, Math.max(4, os.cpus().length - 2), tasks.length);
  console.log(`启动 ${numWorkers} 核增量补齐 ${tasks.length} 档「0 口味 / 0 阶」三维度实测变体（100 局固定种子）${sampleIds ? ' [抽样演练]' : ''}...`);

  const workers = [];
  const queue = [];
  const inflight = new Map();
  let nextId = 1;

  const drain = () => {
    for (const w of workers) {
      if (!w.busy && queue.length) {
        const item = queue.shift();
        w.busy = true;
        inflight.set(item.msg.id, item);
        w.postMessage(item.msg);
      }
    }
  };

  for (let i = 0; i < numWorkers; i++) {
    const w = new Worker(new URL(import.meta.url));
    w.busy = false;
    w.on('message', (res) => {
      w.busy = false;
      const p = inflight.get(res.id);
      inflight.delete(res.id);
      if (p) {
        if (res.ok) p.resolve(res.result);
        else p.reject(new Error(res.error));
      }
      drain();
    });
    w.on('error', (err) => console.error('Worker error:', err));
    workers.push(w);
  }

  const runTask = (payload) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      queue.push({ msg: { ...payload, id }, resolve, reject });
      drain();
    });

  let done = 0;
  let addedVariantsTotal = 0;
  try {
    await Promise.all(
      tasks.map(async (item) => {
        const res = await runTask({ spec: item.spec, elite: item.elite, bucket: item.bucket });
        item.boss.elites[String(item.elite)] = res.bucket;
        addedVariantsTotal += res.addedCount;
        done++;
        if (sampleIds || done === 1 || done % 15 === 0 || done === tasks.length) {
          const sqs = res.bucket.squads || [];
          const nt = sqs.filter((s) => s.hasZeroTaste).length;
          const ns = sqs.filter((s) => s.hasZeroShiny).length;
          const nr = sqs.filter((s) => s.hasZeroRank).length;
          console.log(
            `  进度 ${done}/${tasks.length} · ${item.boss.nameZh} E${item.elite} => +${res.addedCount}变体 | 0闪:${ns}/${sqs.length} 0味:${nt}/${sqs.length} 0阶:${nr}/${sqs.length} [${((Date.now() - t0) / 1000).toFixed(1)}s]`
          );
        }
      })
    );
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }

  if (sampleIds) {
    console.log(`\n✓ 抽样演练完成（+${addedVariantsTotal} 变体，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s，未回写）`);
    process.exit(0);
  }

  data.prunedAt = new Date().toISOString();
  data.rules.elite = ELITE_RULE;
  const stats = validateElites(data, g);
  console.log('校验通过统计:', stats);

  fs.writeFileSync(DATA_PATH, JSON.stringify(data), 'utf8');
  const kb = (fs.statSync(DATA_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ 已回写三维度增强配置 ${DATA_PATH} (${kb} KB，新增 ${addedVariantsTotal} 个 100 局实测变体，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
} else {
  const pokedexTasteMap = new Map();
  {
    const pd = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
    for (const p of pd.list || []) {
      if (p.tasteRec?.main) pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
    }
  }

  const eng = await createEngine({ autoUpdate: false, indexStoryForSimulation: true });
  const g = eng.g;
  g.Game.load();
  g.Game.save = () => {};
  for (const rz of g.LegendZones.ROAM_ZONES || []) {
    if (!g.LegendZones.ZONES.some((z) => z.id === rz.id)) g.LegendZones.ZONES.push(rz);
  }

  const TASTE_STEPS = tasteSteps(g.TASTES);
  const MAX_TASTE_IDX = TASTE_STEPS.length - 1;
  const LEGEND_SET = new Set(
    Object.values(g.Game.DEX || {})
      .filter((d) => d?.id && (d.legendary || d.mythical))
      .map((d) => d.id)
  );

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

  function buildZoneEnv(spec) {
    const env = { time: Date.UTC(2026, 10, 27, 12) };
    if (spec.when === 'day') env.daytime = 'day';
    else if (spec.when === 'night') env.daytime = 'night';
    if (spec.moon === 'full') env.time = MOON.fullMs;
    else if (spec.moon === 'new') env.time = MOON.newMs;
    env.weather = spec.weather || 'clear';
    return env;
  }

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
    return b.r * meta.gemCost * 10 + (b.s ? 1200 : 0) + (b.t <= 0 ? 0 : 20 + (b.t - 1) * 6);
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
    if (b.t > 0) parts.push(`${meta.flavorZh}+${formatPct(TASTE_STEPS[Math.min(MAX_TASTE_IDX, b.t)].pct)}`);
    if (b.r > 0) parts.push(`R${b.r}`);
    else if (parts.length > 0) parts.push('R0');
    return parts.join('·');
  }
  function formatTeamCostSummary(metas, builds) {
    let shinies = 0, openedTastes = 0, totalBlocs = 0, totalRanks = 0, legRanks = 0, naked = 0;
    for (let i = 0; i < builds.length; i++) {
      const b = builds[i], m = metas[i];
      if (!b.s && b.t === 0 && b.r === 0) naked++;
      if (b.s) shinies++;
      if (b.t > 0) { openedTastes++; totalBlocs += Math.max(0, b.t - 1); }
      if (b.r > 0) { totalRanks += b.r; if (m.isLegend) legRanks += b.r; }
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
  function applyTeamToState(ids, metas, builds, region, zoneId) {
    const G = g.Game, S = G.S;
    S.mons = [];
    S.team = [];
    for (let i = 0; i < ids.length; i++) {
      const b = builds[i], m = metas[i];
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
    const G = g.Game, Adv = g.Adventure, adv = Adv.state;
    adv.event = null; adv.tower = null; adv.league = null;
    adv.zone = { id: zone.id, foe: foeId, level: g.CONFIG.MAX_LEVEL, back: 0, elite };
    adv.nodes = [{
      name: zone.zone, bg: zone.bg, fallback: zone.fallback, scene: zone.scene, sky: zone.sky, habitat: zone.habitat, ch: 0,
      ...('weather' in zone ? { weather: zone.weather } : {}),
      type: 'static', id: foeId, level: g.CONFIG.MAX_LEVEL, zone: zone.id, elite, text: 'boss'
    }];
    adv.node = 0; adv.battle = null; adv.pending = null;
    G.healTeam();
    let cleared = false, totalTurns = 0, lastMeter = null;
    for (let steps = 0; steps < 4000; steps++) {
      if (adv.pending) { adv.pending = null; adv.node++; continue; }
      const hadBattle = !!adv.battle;
      const prevTurn = adv.battle?.turn || 0;
      const evs = Adv.step();
      const afterTurn = Adv.state.battle?.turn || 0;
      if (afterTurn > prevTurn) totalTurns += afterTurn - prevTurn;
      else if (hadBattle && !Adv.state.battle && evs.some((e) => e.type === 'attack' || e.type === 'victory' || e.type === 'defeat')) totalTurns += 1;
      let finished = false;
      for (const ev of evs) {
        if (ev.type === 'meter') lastMeter = ev;
        if (ev.type === 'zoneDone' || ev.type === 'eliteDone' || ev.type === 'eliteWin' || ev.type === 'zoneLoop') { cleared = true; finished = true; break; }
        if (ev.type === 'defeat' || ev.type === 'noTeam' || ev.type === 'fled' || (ev.type === 'meter' && ev.won === false)) { cleared = false; finished = true; break; }
      }
      if (finished) break;
    }
    let ko = 0, bossHp = 0;
    if (lastMeter?.rows?.length) {
      bossHp = lastMeter.bossHp || 0;
      ko = lastMeter.rows.filter((x) => x.ko).length;
    } else {
      ko = Math.max(0, teamLen - G.S.mons.filter((m) => m.hp > 0).length);
    }
    return { cleared, totalTurns, ko, bossHp };
  }

  const probeCache = new Map();
  function evalPassFast(zone, spec, elite, ids, metas, builds, runs, minWins) {
    const key = `${signature(ids, builds)}|${runs}:${minWins}`;
    if (probeCache.has(key)) return probeCache.get(key);
    applyTeamToState(ids, metas, builds, spec.region, zone.id);
    const maxLosses = runs - minWins;
    let wins = 0, losses = 0;
    for (let i = 0; i < runs; i++) {
      eng.setSeed(trialSeed(spec.foeId, elite, 0, i));
      const r = runFastSingleBattle(zone, spec.foeId, elite, ids.length);
      if (r.cleared) { if (++wins >= minWins) break; }
      else if (++losses > maxLosses) break;
    }
    probeCache.set(key, wins >= minWins);
    return wins >= minWins;
  }

  function evalFullFast(zone, spec, elite, ids, metas, builds) {
    applyTeamToState(ids, metas, builds, spec.region, zone.id);
    let wins = 0, totalTurns = 0, totalKo = 0, bossHp = 0;
    for (let i = 0; i < FINAL_EVAL_RUNS; i++) {
      eng.setSeed(trialSeed(spec.foeId, elite, 1, i));
      const r = runFastSingleBattle(zone, spec.foeId, elite, ids.length);
      if (r.cleared) wins++;
      totalTurns += r.totalTurns;
      totalKo += r.ko;
      if (r.bossHp) bossHp = r.bossHp;
    }
    return {
      wins,
      winRate: +((wins / FINAL_EVAL_RUNS) * 100).toFixed(1),
      avgKo: +(totalKo / FINAL_EVAL_RUNS).toFixed(2),
      avgTurns: +(totalTurns / FINAL_EVAL_RUNS).toFixed(1),
      bossHp
    };
  }

  function fastPeelZeroTaste(zone, spec, elite, ids, metas, startBuilds, runs, minWins) {
    let builds = startBuilds.map((b) => ({ ...b }));
    const tryCommit = (nb) => {
      if (evalPassFast(zone, spec, elite, ids, metas, nb, runs, minWins)) {
        builds = nb;
        return true;
      }
      return false;
    };
    if (builds.slice(3).some((b) => b.r > 0 || b.s)) {
      if (!tryCommit(builds.map((b, i) => (i >= 3 ? { s: false, t: 0, r: 0 } : { ...b })))) {
        if (!tryCommit(builds.map((b, i) => (i >= 4 ? { s: false, t: 0, r: 0 } : { ...b })))) {
          tryCommit(builds.map((b, i) => (i === 5 ? { s: false, t: 0, r: 0 } : { ...b })));
        }
      }
    }
    if (builds.filter((b, i) => !metas[i].isLegend && b.r > 0).length > 1) {
      tryCommit(builds.map((b, i) => (!metas[i].isLegend ? { ...b, r: 0 } : { ...b })));
    }
    const rankSlots = builds
      .map((b, idx) => ({ idx, r: b.r, unit: metas[idx].gemCost * 10 }))
      .filter((x) => x.r > 0)
      .sort((a, b) => b.unit - a.unit || b.idx - a.idx);
    for (const { idx, r } of rankSlots.slice(0, 4)) {
      if (tryCommit(builds.map((b, i) => (i === idx ? { ...b, r: 0 } : { ...b })))) continue;
      if (r >= 2) {
        const mid = r >> 1;
        if (!tryCommit(builds.map((b, i) => (i === idx ? { ...b, r: mid } : { ...b }))) && r >= 3) {
          tryCommit(builds.map((b, i) => (i === idx ? { ...b, r: r - 1 } : { ...b })));
        }
      }
    }
    if (builds.some((b) => b.s)) {
      tryCommit(builds.map((b) => ({ ...b, s: false })));
    }
    return builds;
  }

  function buildFrontier(list) {
    const sorted = list
      .filter((v) => v.winRate > 0)
      .sort((a, b) => a.costScore - b.costScore || b.winRate - a.winRate || a.avgKo - b.avgKo || a.avgTurns - b.avgTurns);
    const out = [];
    for (const item of sorted) {
      if (item.winRate > (out.at(-1)?.winRate ?? 0)) out.push(item);
    }
    return out;
  }

  function sampleFrontier(frontier, maxCount) {
    if (frontier.length <= maxCount) return frontier;
    const pickIdx = new Set([0, frontier.length - 1]);
    const steadyIdx = frontier.findIndex((x) => x.winRate >= 80);
    if (steadyIdx > 0 && steadyIdx < frontier.length - 1) pickIdx.add(steadyIdx);
    for (let step = 1; pickIdx.size < maxCount && step < maxCount; step++) {
      pickIdx.add(Math.round((step * (frontier.length - 1)) / (maxCount - 1)));
    }
    return [...pickIdx].sort((a, b) => a - b).slice(0, maxCount).map((i) => frontier[i]);
  }

  function toVariant(ids, metas, builds, vr) {
    const monBuilds = builds.map((b, i) => {
      const step = TASTE_STEPS[Math.min(MAX_TASTE_IDX, b.t)];
      return { s: b.s ? 1 : 0, t: b.t, k: step.k, pct: step.pct, r: b.r, lbl: formatMonBuildLabel(metas[i], b) };
    });
    const tierMeta = deriveTierMeta(builds);
    return {
      variantIdx: 1,
      tierIdx: tierMeta.idx,
      tierKey: tierMeta.key,
      tierLabel: tierMeta.label,
      winRate: vr.winRate,
      avgKo: vr.avgKo,
      avgTurns: vr.avgTurns,
      bossHp: vr.bossHp || 0,
      costScore: teamTotalCost(metas, builds),
      costSummary: formatTeamCostSummary(metas, builds),
      isZeroShiny: monBuilds.every((b) => b.s === 0),
      isZeroTaste: monBuilds.every((b) => b.t === 0),
      isZeroRank: monBuilds.every((b) => b.r === 0),
      monBuilds
    };
  }

  const NO_TASTE_NS_LADDER = [0, 1, 2, 3, 4, 5].map((r) => ({ s: false, t: 0, r }));
  const NO_TASTE_SH_LADDER = [0, 1, 2, 3, 4, 5].map((r) => ({ s: true, t: 0, r }));

  async function enrichBucket(task) {
    const { spec, elite, bucket } = task;
    probeCache.clear();
    const zone = g.LegendZones.ZONES.find((z) => z.id === spec.zoneId);
    const foeTypes = g.Game.DEX[spec.foeId]?.types || [];
    const metasFor = (ids) => ids.map((id) => getMonMetaForBoss(id, foeTypes));

    const initTeam = bucket.squads[0].ids.map((id) => ({ id, level: 100, shiny: false, rank: 0, reg: spec.region }));
    await eng.runOnce(
      { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite, team: initTeam, env: buildZoneEnv(spec) },
      210000 + spec.foeId * 59 + elite * 521,
      false
    );

    const makeBuildsFromStep = (metas, step) =>
      metas.map((m) => ({ s: m.isLegend ? false : step.s, t: step.t, r: step.r }));

    const bsearch = (ids, metas, ladder, loInit, hiInit, runs, minWins) => {
      if (!evalPassFast(zone, spec, elite, ids, metas, makeBuildsFromStep(metas, ladder[hiInit]), runs, minWins)) return -1;
      let lo = loInit, hi = hiInit;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (evalPassFast(zone, spec, elite, ids, metas, makeBuildsFromStep(metas, ladder[mid]), runs, minWins)) hi = mid;
        else lo = mid + 1;
      }
      return hi;
    };

    let addedCount = 0;
    const allTopCandidates = new Map();
    for (const tm of bucket.top10 || []) {
      const key = signature(tm.ids, tm.monBuilds);
      allTopCandidates.set(key, tm);
    }

    const updatedSquads = [];
    for (const sq of bucket.squads) {
      const ids = sq.ids;
      const metas = metasFor(ids);
      const varMap = new Map();
      for (const v of sq.variants) {
        const nv = {
          ...v,
          isZeroShiny: v.monBuilds.every((b) => b.s === 0),
          isZeroTaste: v.monBuilds.every((b) => b.t === 0),
          isZeroRank: v.monBuilds.every((b) => b.r === 0)
        };
        varMap.set(signature(ids, nv.monBuilds), nv);
      }

      const evalAndAdd = (builds) => {
        const key = signature(ids, builds);
        if (varMap.has(key)) return varMap.get(key);
        const vr = evalFullFast(zone, spec, elite, ids, metas, builds);
        if (vr.wins < 2) return null;
        const v = toVariant(ids, metas, builds, vr);
        varMap.set(key, v);
        addedCount++;
        if (!allTopCandidates.has(key)) {
          allTopCandidates.set(key, {
            rank: 1,
            ids,
            namesZh: sq.namesZh,
            tierIdx: v.tierIdx,
            tierKey: v.tierKey,
            tierLabel: v.tierLabel,
            winRate: v.winRate,
            avgKo: v.avgKo,
            avgTurns: v.avgTurns,
            bossHp: v.bossHp,
            isZeroLegend: sq.isZeroLegend,
            costScore: v.costScore,
            costSummary: v.costSummary,
            monBuilds: v.monBuilds
          });
        }
        return v;
      };

      const existingNt = [...varMap.values()].filter((v) => v.isZeroTaste);
      let bestNtWr = existingNt.length ? Math.max(...existingNt.map((v) => v.winRate)) : 0;

      // 1. 补齐全队 0 异色 + 0 口味路径（最低首通 + ≥80% 稳过）
      const nsNtFirst = bsearch(ids, metas, NO_TASTE_NS_LADDER, 0, 5, 8, 1);
      if (nsNtFirst !== -1) {
        if (!existingNt.some((v) => v.isZeroShiny)) {
          const startLow = makeBuildsFromStep(metas, NO_TASTE_NS_LADDER[nsNtFirst]);
          const peeled = nsNtFirst === 0 ? startLow : fastPeelZeroTaste(zone, spec, elite, ids, metas, startLow, 10, 2);
          let lowV = evalAndAdd(peeled);
          if (!lowV) lowV = evalAndAdd(startLow);
          if (lowV) bestNtWr = Math.max(bestNtWr, lowV.winRate);
        }
        if (bestNtWr < 80) {
          const nsNtSteady = bsearch(ids, metas, NO_TASTE_NS_LADDER, nsNtFirst, 5, 10, 9);
          const steadyIdx = nsNtSteady !== -1 ? nsNtSteady : 5;
          const startSteady = makeBuildsFromStep(metas, NO_TASTE_NS_LADDER[steadyIdx]);
          let hiV = null;
          if (nsNtSteady !== -1) {
            const peeledHi = fastPeelZeroTaste(zone, spec, elite, ids, metas, startSteady, 12, 11);
            hiV = evalAndAdd(peeledHi);
            if (!hiV || hiV.winRate < 80) {
              const rawHi = evalAndAdd(startSteady);
              if (rawHi && (!hiV || rawHi.winRate > hiV.winRate)) hiV = rawHi;
            }
          } else {
            hiV = evalAndAdd(startSteady);
          }
          if (hiV) bestNtWr = Math.max(bestNtWr, hiV.winRate);
        }
      }

      // 2. 若 0 闪 + 0 口味无解或未达 80% 稳过，补探非传说闪 + 0 口味路径
      const hasNonLeg = metas.some((m) => !m.isLegend);
      if (hasNonLeg && (nsNtFirst === -1 || bestNtWr < 80)) {
        const shNtFirst = bsearch(ids, metas, NO_TASTE_SH_LADDER, 0, 5, 8, 1);
        if (shNtFirst !== -1) {
          if (nsNtFirst === -1) {
            const startLow = makeBuildsFromStep(metas, NO_TASTE_SH_LADDER[shNtFirst]);
            const peeled = fastPeelZeroTaste(zone, spec, elite, ids, metas, startLow, 10, 2);
            const lowV = evalAndAdd(peeled) || evalAndAdd(startLow);
            if (lowV) bestNtWr = Math.max(bestNtWr, lowV.winRate);
          }
          if (bestNtWr < 80) {
            const shNtSteady = bsearch(ids, metas, NO_TASTE_SH_LADDER, shNtFirst, 5, 10, 9);
            const steadyIdx = shNtSteady !== -1 ? shNtSteady : 5;
            const startSteady = makeBuildsFromStep(metas, NO_TASTE_SH_LADDER[steadyIdx]);
            if (shNtSteady !== -1) {
              const peeledHi = fastPeelZeroTaste(zone, spec, elite, ids, metas, startSteady, 12, 11);
              const hiV = evalAndAdd(peeledHi);
              if (!hiV || hiV.winRate < 80) evalAndAdd(startSteady);
            } else {
              evalAndAdd(startSteady);
            }
          }
        }
      }

      // 3. 若尚无 0 阶（R0）变体，快速顺手检查「0 阶满口味（0闪/含闪）」是否可通（每次仅 1 次 8 局快筛）
      if (![...varMap.values()].some((v) => v.isZeroRank)) {
        const r0Ns = metas.map(() => ({ s: false, t: MAX_TASTE_IDX, r: 0 }));
        if (evalPassFast(zone, spec, elite, ids, metas, r0Ns, 8, 1)) {
          evalAndAdd(r0Ns);
        } else if (hasNonLeg) {
          const r0Sh = metas.map((m) => ({ s: !m.isLegend, t: MAX_TASTE_IDX, r: 0 }));
          if (evalPassFast(zone, spec, elite, ids, metas, r0Sh, 8, 1)) {
            evalAndAdd(r0Sh);
          }
        }
      }

      // 4. 融合四视角前沿（0 闪前沿 + 0 口味前沿 + 0 阶前沿 + 全配置前沿），上限 MAX_VARIANTS_PER_SQUAD = 6
      const allVars = [...varMap.values()];
      const fAll = sampleFrontier(buildFrontier(allVars), 3);
      const fNs = sampleFrontier(buildFrontier(allVars.filter((v) => v.isZeroShiny)), 3);
      const fNt = sampleFrontier(buildFrontier(allVars.filter((v) => v.isZeroTaste)), 2);
      const fNr = sampleFrontier(buildFrontier(allVars.filter((v) => v.isZeroRank)), 1);

      const pickedMap = new Map();
      const pushV = (v) => {
        if (!v) return;
        const k = signature(ids, v.monBuilds);
        if (!pickedMap.has(k)) pickedMap.set(k, v);
      };
      // 优先保底三维度关键档：全局最低 + 0闪最低 + 0味最低 + 0阶最低 + 全局最高稳过 + 0味稳过
      pushV(fAll[0]);
      pushV(fNs[0]);
      pushV(fNt[0]);
      pushV(fNr[0]);
      pushV(fAll.at(-1));
      pushV(fNt.at(-1));
      for (const v of [...fNs, ...fAll, ...fNt]) {
        if (pickedMap.size >= MAX_VARIANTS_PER_SQUAD) break;
        pushV(v);
      }

      const finalVariants = [...pickedMap.values()]
        .sort((a, b) => a.costScore - b.costScore || b.winRate - a.winRate || a.avgKo - b.avgKo)
        .slice(0, MAX_VARIANTS_PER_SQUAD)
        .map((v, idx) => ({ ...v, variantIdx: idx + 1 }));

      const nsVars = finalVariants.filter((v) => v.isZeroShiny);
      const ntVars = finalVariants.filter((v) => v.isZeroTaste);
      const nrVars = finalVariants.filter((v) => v.isZeroRank);

      updatedSquads.push({
        ...sq,
        hasZeroShiny: nsVars.length > 0,
        hasZeroTaste: ntVars.length > 0,
        hasZeroRank: nrVars.length > 0,
        maxWinRate: Math.max(...finalVariants.map((v) => v.winRate)),
        minCostScore: finalVariants[0].costScore,
        minCostSummary: finalVariants[0].costSummary,
        ...(nsVars.length ? { minNoShinyCostScore: nsVars[0].costScore } : {}),
        variants: finalVariants
      });
    }

    // 同步更新全局帕累托 top10（确保新发现的更省/更稳 0 口味或 0 阶配置也能晋级总榜）
    const newTop10 = sampleFrontier(buildFrontier([...allTopCandidates.values()]), 10).map((t, idx) => ({ ...t, rank: idx + 1 }));
    const best = newTop10[0];

    return {
      addedCount,
      bucket: {
        ...bucket,
        minTierKey: best.tierKey,
        minTierLabel: best.tierLabel,
        minCostSummary: best.costSummary,
        minCostScore: best.costScore,
        bossHp: best.bossHp || bucket.bossHp,
        top10: newTop10,
        squads: updatedSquads
      }
    };
  }

  parentPort.on('message', async (task) => {
    try {
      const result = await enrichBucket(task);
      parentPort.postMessage({ id: task.id, ok: true, result });
    } catch (err) {
      parentPort.postMessage({ id: task.id, ok: false, error: err?.stack || err?.message || String(err) });
    }
  });
}
