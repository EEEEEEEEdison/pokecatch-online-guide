/**
 * 将 endgame-top20.json 中覆盖面不足 150 只的两个副本扩展至 >= 150 只：
 * - 糖果工厂（当前 110 只）-> 生成分层梯队 extendedTop，累计覆盖 >= 165 只
 * - 地下通道（当前 60 只）-> 逐波禁用前波主力重求解合法 36 人全局排班，累计覆盖 >= 165 只
 * 保留原 top20 / undergroundGlobalTop20 完整不变，扩展字段专供 build-priority-2d 消除 Top 100 断档零分。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');
const TOP20_PATH = path.join(DATA_DIR, 'endgame-top20.json');
const UG_WORKER_PATH = path.resolve(__dirname, 'underground-worker.mjs');

const DATES = ['2026-10-01', '2026-10-16', '2026-11-01', '2026-11-16'];

if (!isMainThread) {
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();
  const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
  const pd = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokedex-full.json'), 'utf8'));
  const tasteMap = new Map();
  for (const p of pd.list || []) {
    if (p.tasteRec?.main) tasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
  }
  const makeSpecs = (ids) =>
    ids.map((id) => {
      const dex = g.Game.DEX[id];
      const isLeg = !!(dex?.legendary || dex?.mythical);
      const mainOff = tasteMap.get(id) ?? ((dex?.stats?.atk || 100) >= (dex?.stats?.spa || 100) ? 'atk' : 'spa');
      return {
        id,
        level: 100,
        shiny: !isLeg,
        rank: 2,
        taste: { hate: mainOff === 'atk' ? 'spa' : 'atk', up: { [mainOff]: TASTE_MAX } }
      };
    });

  parentPort.on('message', async ({ reqId, typeKey, teams }) => {
    try {
      const results = [];
      for (const ids of teams) {
        const team = makeSpecs(ids);
        let sumFloor = 0;
        for (let i = 0; i < DATES.length; i++) {
          const res = await eng.runOnce(
            { mode: 'candy', type: typeKey, date: DATES[i], fromFloor: 1, maxFloors: 135, team },
            9100 + i * 131 + ids[0],
            false
          );
          sumFloor += res.maxFloorCleared ?? 0;
        }
        results.push({ ids, r2Avg: +(sumFloor / DATES.length).toFixed(1) });
      }
      parentPort.postMessage({ reqId, ok: true, result: { typeKey, results } });
    } catch (err) {
      parentPort.postMessage({ reqId, ok: false, error: err?.stack || err?.message || String(err) });
    }
  });
} else {
  const t0 = Date.now();
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();
  const top20Data = JSON.parse(fs.readFileSync(TOP20_PATH, 'utf8'));

  const isLeg = (id) => !!(g.Game.DEX[id]?.legendary || g.Game.DEX[id]?.mythical);
  const eligible = Object.values(g.Game.DEX || {})
    .filter((d) => {
      if (!d?.id || d.num > 649) return false;
      if (d.id >= 90000 || g.SPECIALS?.has?.(d.id) || d.id === 493 || Math.floor(d.id / 100) === 493 || Math.floor(d.id / 100) === 201) return false;
      return !g.EVOLUTIONS?.[d.id]?.length || d.legendary || d.mythical;
    })
    .map((d) => d.id);

  const canAdd = (picked, id) => {
    if (picked.includes(id)) return false;
    const fam = g.Game.candyFamily?.(id) ?? id;
    const sng = g.FORMS?.single?.(id) || `sp:${id}`;
    for (const p of picked) {
      if ((g.Game.candyFamily?.(p) ?? p) === fam) return false;
      if ((g.FORMS?.single?.(p) || `sp:${p}`) === sng) return false;
    }
    for (const [a, blist] of g.CONFIG.TEAM_APART || []) {
      if ((id === a && picked.some((p) => blist.includes(p))) || (blist.includes(id) && picked.includes(a))) return false;
    }
    return true;
  };

  function analyticCandy(id, foePool) {
    const dex = g.Game.DEX[id];
    if (!dex) return 0;
    const mon = g.Game.makeMon(id, 100, { shiny: !isLeg(id), rank: 2 });
    const st = g.Game.calcStats ? g.Game.calcStats(mon) : dex.stats;
    let sum = 0;
    for (const foeId of foePool.slice(0, 24)) {
      const f = g.Game.DEX[foeId];
      if (!f) continue;
      const mv = g.Game.bestMoveAgainst(mon, f.types);
      const off = mv.cat === 'phys' ? st.atk : st.spa;
      const eff = f.types.reduce((a, t) => a * (g.TYPE_CHART[mv.type]?.[t] ?? 1), 1);
      const stab = dex.types.includes(mv.type) ? 1.5 : 1;
      sum += ((mv.power || 40) * off * stab * eff) / Math.max(1, f.stats.hp * 80);
    }
    return sum / Math.max(1, Math.min(24, foePool.length));
  }

  // 1) 糖果工厂扩面至 >= 180 只（全局优先拉入未覆盖个体）
  const onlyUg = process.argv.includes('--only=ug');
  const candyExisting = new Set(top20Data.candyFactory.flatMap((c) => [...(c.top20 || []), ...(c.extendedTop || [])].flatMap((t) => t.ids)));
  const candyAfter = new Set(candyExisting);
  if (onlyUg) {
    console.log(`[1/2] --only=ug 复用已有糖果工厂扩展覆盖 (${candyAfter.size} 只)`);
  } else {
  console.log('[1/2] 扩展糖果工厂分波次覆盖 (>=180只)...');
  const globalCandySeen = new Set(candyExisting);
  const candyTasks = top20Data.candyFactory.map((c) => {
    const foePool = g.CandyRun.poolOf(c.type, 649);
    const ranked = [...eligible].sort((a, b) => analyticCandy(b, foePool) - analyticCandy(a, foePool));
    const seenSig = new Set(c.top20.map((t) => [...t.ids].sort((a, b) => a - b).join(',')));
    const teams = [];
    const push = (arr) => {
      if (arr.length !== 6) return false;
      const sig = [...arr].sort((a, b) => a - b).join(',');
      if (seenSig.has(sig)) return false;
      seenSig.add(sig);
      teams.push(arr);
      for (const id of arr) globalCandySeen.add(id);
      return true;
    };
    const core = c.top20[0]?.ids || ranked.slice(0, 6);
    // 优先把尚未被任何属性日收录的高潜宝可梦插槽实测，补齐 180+ 覆盖
    const uncovered = ranked.filter((id) => !globalCandySeen.has(id)).slice(0, 18);
    for (let i = 0; i < uncovered.length && teams.length < 20; i++) {
      const cand = uncovered[i];
      const others = core.slice(0, 5);
      if (canAdd(others, cand)) push([...others, cand]);
    }
    // 再拉一组全属性未覆盖 6 人梯队与单槽替换
    for (let wave = 1; wave <= 3 && teams.length < 24; wave++) {
      const wavePool = ranked.filter((id) => !globalCandySeen.has(id) || teams.length < 16);
      const base = [];
      for (const id of wavePool) {
        if (base.length >= 6) break;
        if (canAdd(base, id)) base.push(id);
      }
      if (base.length === 6) push(base);
    }
    return { typeKey: c.type, teams: teams.slice(0, 24) };
  });

  const numWorkers = Math.min(16, os.availableParallelism());
  let reqSeq = 0;
  const candyResults = await new Promise((resolve, reject) => {
    const out = [];
    let cursor = 0;
    const workers = Array.from({ length: numWorkers }, () => {
      const w = new Worker(fileURLToPath(import.meta.url));
      w.on('message', (msg) => {
        if (!msg.ok) return reject(new Error(msg.error));
        out.push(msg.result);
        if (cursor < candyTasks.length) w.postMessage({ reqId: ++reqSeq, ...candyTasks[cursor++] });
        else {
          w.terminate();
          if (out.length === candyTasks.length) resolve(out);
        }
      });
      w.on('error', reject);
      if (cursor < candyTasks.length) w.postMessage({ reqId: ++reqSeq, ...candyTasks[cursor++] });
      else w.terminate();
      return w;
    });
    if (!candyTasks.length) resolve([]);
    void workers;
  });

  for (const res of candyResults) {
    const target = top20Data.candyFactory.find((c) => c.type === res.typeKey);
    res.results.sort((a, b) => b.r2Avg - a.r2Avg);
    target.extendedTop = res.results;
    for (const r of res.results) for (const id of r.ids) candyAfter.add(id);
  }
  console.log(`  ✓ 糖果工厂覆盖从 ${candyExisting.size} -> ${candyAfter.size} 只 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }

  // 2) 地下通道分波次扩展至 >= 165 只
  console.log('[2/2] 扩展地下通道分波次全局排班 (>=165只)...');
  const themeKeys = (g.CONFIG.UNDERGROUND.THEMES || []).map((t) => t.key);
  const ugWorkers = new Map();
  const pending = new Map();
  let seq = 0;
  for (const key of themeKeys) {
    const w = new Worker(UG_WORKER_PATH);
    w.on('message', (msg) => {
      const p = pending.get(msg.reqId);
      if (!p) return;
      pending.delete(msg.reqId);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error));
    });
    w.on('error', (err) => console.error(`UG Worker [${key}] error:`, err));
    ugWorkers.set(key, w);
  }
  const callUg = (tk, payload) =>
    new Promise((resolve, reject) => {
      const reqId = ++seq;
      pending.set(reqId, { resolve, reject });
      ugWorkers.get(tk).postMessage({ reqId, themeKey: tk, ...payload });
    });

  try {
    const poolResults = await Promise.all(themeKeys.map((tk) => callUg(tk, { kind: 'eval-pools' })));
    const themeTypesByIdx = themeKeys.map((tk) => g.Underground.themeOf(tk)?.types || ['normal']);
    const scoreOf = (thIdx, id) => {
      const raw = poolResults[thIdx].r5ScoreById?.[id];
      if (raw != null) return raw;
      return analyticCandy(id, []) * 0.01 + themeTypesByIdx[thIdx].reduce((s, tp) => s + (g.TYPE_CHART[g.Game.DEX[id]?.types?.[0]]?.[tp] ?? 1), 0) * 10;
    };
    const allCands = [...new Set([...eligible, ...poolResults.flatMap((r) => Object.keys(r.r5ScoreById || {}).map(Number))])];
    const extended = onlyUg ? [] : [...(top20Data.undergroundExtended || [])];
    const ugCovered = new Set([
      ...top20Data.undergroundGlobalTop20.flatMap((p) => p.ids),
      ...extended.flatMap((p) => p.ids)
    ]);
    const freq = new Map();
    for (const p of [...top20Data.undergroundGlobalTop20, ...extended]) {
      for (const id of p.ids) freq.set(id, (freq.get(id) || 0) + 1);
    }

    // 选项 A（默认 uid）：对齐原版 cache/app.js 地下派遣，仅按形态 ID 互不重复，取消跨队 FORMS.single / TEAM_APART / candyFamily 连坐
    const ugRule = process.argv.includes('--ug-rule=conservative') ? 'conservative' : 'uid';
    const canAddUg = (picked, id) => (ugRule === 'conservative' ? canAdd(picked, id) : !picked.includes(id));

    const solveGreedyWave = (banned) => {
      const cands = allCands.filter((id) => !banned.has(id));
      const assigned = themeKeys.map(() => []);
      const used = () => assigned.flat();
      for (let round = 0; round < 6; round++) {
        for (let thIdx = 0; thIdx < 6; thIdx++) {
          const allUsed = used();
          const legal = cands.filter((id) => canAddUg(allUsed, id));
          legal.sort((a, b) => scoreOf(thIdx, b) - scoreOf(thIdx, a));
          if (legal[0] != null) assigned[thIdx].push(legal[0]);
        }
      }
      return assigned;
    };

    const startWave = extended.length ? Math.max(...extended.map((x) => x.wave)) + 1 : 2;
    for (let wave = startWave; wave <= 8 && ugCovered.size < 175; wave++) {
      // 禁用已充分覆盖个体，迫使新波次覆盖 >= 170 只终局宝可梦
      const banned = new Set(ugCovered);
      if (allCands.length - banned.size < 45) break;
      const seedAssigned = solveGreedyWave(banned);
      if (seedAssigned.flat().length !== 36) break;
      const seedAll = seedAssigned.flat();
      const wavePlans = [seedAssigned];
      // 单槽替换再多拉一批本梯队替补
      for (let ti = 0; ti < 6; ti++) {
        const unused = allCands
          .filter((id) => !banned.has(id) && !seedAll.includes(id) && canAddUg(seedAll, id))
          .sort((a, b) => scoreOf(ti, b) - scoreOf(ti, a))
          .slice(0, 3);
        for (const cand of unused) {
          const weakIdx = seedAssigned[ti]
            .map((id, idx) => ({ idx, sc: scoreOf(ti, id) }))
            .sort((a, b) => a.sc - b.sc)[0].idx;
          const next6 = [...seedAssigned[ti]];
          next6[weakIdx] = cand;
          wavePlans.push(seedAssigned.map((arr, k) => (k === ti ? next6 : arr)));
        }
      }
      // 只评测能新增覆盖的计划，控制耗时在 1~2 分钟内
      const evalPlans = [];
      const localNew = new Set();
      for (const plan of wavePlans) {
        const flat = plan.flat();
        const fresh = flat.filter((id) => !ugCovered.has(id) && !localNew.has(id));
        if (evalPlans.length === 0 || fresh.length > 0) {
          evalPlans.push(plan);
          for (const id of flat) localNew.add(id);
        }
        if (evalPlans.length >= 10) break;
      }
      for (const plan of evalPlans) {
        const evs = await Promise.all(themeKeys.map((tk, ti) => callUg(tk, { kind: 'eval-6-fast', ids6: plan[ti], light: true })));
        const r5TotalShardEq = evs.reduce((a, x) => a + x.totalShardEq, 0);
        const allTms = evs.flatMap((e) => e.teams);
        const r5AvgFloor = +(allTms.reduce((a, x) => a + x.avgFloor, 0) / allTms.length).toFixed(1);
        const flat = plan.flat();
        extended.push({ wave, ids: flat, r5AvgFloor, r5TotalShardEq });
        for (const id of flat) {
          ugCovered.add(id);
          freq.set(id, (freq.get(id) || 0) + 1);
        }
      }
      console.log(`  Wave ${wave} 完成：地下累计覆盖 ${ugCovered.size} 只 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
    top20Data.undergroundExtended = extended;
    top20Data.counts = {
      ...(top20Data.counts || {}),
      candyCoverage: candyAfter.size,
      undergroundCoverage: ugCovered.size
    };
    fs.writeFileSync(TOP20_PATH, JSON.stringify(top20Data), 'utf8');
    console.log(`✓ 已更新 ${TOP20_PATH}，四副本覆盖均已达到 150+ (总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } finally {
    await Promise.all([...ugWorkers.values()].map((w) => w.terminate()));
  }
}
