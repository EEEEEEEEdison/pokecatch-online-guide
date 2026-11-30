/**
 * 宝可方块首领（BLOC_BOSS）全 16 首领 10 人配队与全 16 首领通用队求解器
 * 直接调用原版 g.BlocBoss.plan(mons, bossObj) 精准模拟：
 * - 严格遵循零传说闪（传说/幻兽 shiny = false）与图鉴推荐合法单味（+20% / 嫌弃废攻 -20%）
 * - 严格遵守同族唯一、FORMS.single 与 TEAM_APART 合法编队规则
 * - 为每只首领求解「含传说 10 人顶配」与「纯非传说 10 人」两套阵容，并输出 4 档练度在平日/周末的阶段、方块与彩虹数
 * 输出：site/docs/.vitepress/data/bloc-boss.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');
const POKEDEX_PATH = path.join(DATA_DIR, 'pokedex-full.json');
const META_PATH = path.join(DATA_DIR, 'meta.json');
const OUT_PATH = path.join(DATA_DIR, 'bloc-boss.json');

const t0 = Date.now();
const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();

// 加载图鉴推荐口味，保证全站口味方向 100% 一致
const pokedexTasteMap = new Map();
const pdData = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
for (const p of pdData.list || []) {
  if (p.tasteRec?.main) {
    pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
  }
}
const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
const typeZhMap = Object.fromEntries(Object.entries(siteMeta.types || {}).map(([k, v]) => [k, v.zh]));

// 读取官方中文招式翻译
const zhData = JSON.parse(fs.readFileSync(path.resolve(SITE_DIR, '..', 'data', 'raw', 'moves.json'), 'utf8'));
const moveZhByKey = new Map((zhData || []).map((m) => [m.key, m.nameZh || m.name]));

const TASTE_MAX = g.CONFIG?.TASTES?.MAX ?? 25;
const LEGEND_SET = new Set();
const ALL_CANDIDATES = [];
const NON_LEG_CANDIDATES = [];

for (const d of Object.values(g.Game.DEX || {})) {
  if (!d?.id) continue;
  const base = g.FORMS?.baseOf?.(d.id) ?? d.id;
  if (base === 493 || d.id === 493 || Math.floor(d.id / 100) === 493) continue; // 排除世界 Boss 阿尔宙斯
  if (d.id === 90025 || d.isUnown || Math.floor(d.id / 100) === 201) continue;
  if (d.num > 649) continue;
  const evos = g.EVOLUTIONS?.[d.id];
  if (evos?.length && !d.legendary && !d.mythical) continue;
  if (d.legendary || d.mythical) LEGEND_SET.add(d.id);
  else NON_LEG_CANDIDATES.push(d.id);
  ALL_CANDIDATES.push(d.id);
}

const TIERS = [
  { key: 'r0', label: '裸 R0', shiny: false, taste: false, rank: 0 },
  { key: 't20', label: '单味+20% R0', shiny: false, taste: true, rank: 0 },
  { key: 'r2', label: '闪·单味 R2', shiny: true, taste: true, rank: 2 },
  { key: 'r5', label: '闪·单味 R5', shiny: true, taste: true, rank: 5 }
];

function makeMonObj(id, tier, slotIdx) {
  const isLeg = LEGEND_SET.has(id);
  const dex = g.Game.DEX[id] || {};
  const st = dex.stats || { atk: 100, spa: 100 };
  const mainOff = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
  const dump = mainOff === 'atk' ? 'spa' : 'atk';
  const mon = g.Game.makeMon(id, 100, { shiny: isLeg ? false : tier.shiny });
  mon.uid = `bb_${slotIdx}_${id}`;
  mon.reg = 'unova';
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

const WEEKDAY_TASTES = ['atk', 'def', 'spa', 'spd', 'spe'];
const EVAL_DAYS = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
const WEEKEND_DAYS = ['2026-12-05', '2026-12-06'];

function evalTeamOnBoss(ids, bossId, tier, mode = 'weekday') {
  const mons = ids.map((id, i) => makeMonObj(id, tier, i));
  const cases =
    mode === 'weekend'
      ? WEEKEND_DAYS.map((day) => ({ day, boss: bossId, taste: 'all' }))
      : WEEKDAY_TASTES.map((taste, i) => ({ day: EVAL_DAYS[i], boss: bossId, taste }));

  let sumStep = 0;
  let sumDmg = 0;
  let sumGot = 0;
  let sumRb = 0;
  let sumDur = 0;
  let koRuns = 0;

  for (const bo of cases) {
    const plan = g.BlocBoss.plan(mons, bo);
    sumStep += plan.step;
    sumDmg += plan.dmg;
    sumGot += plan.got;
    sumRb += plan.rb;
    sumDur += plan.dur;
    if (plan.allKo) koRuns++;
  }
  const n = cases.length;
  return {
    step: +(sumStep / n).toFixed(1),
    dmg: Math.round(sumDmg / n),
    got: +(sumGot / n).toFixed(1),
    rb: +(sumRb / n).toFixed(1),
    durSec: Math.round(sumDur / n),
    allKoRate: Math.round((koRuns / n) * 100)
  };
}

// 单卡预评分（用 10 只复制品跑原版 BlocBoss.plan 衡量单只真实 DPS × 生存贡献）
function rankCandidatesForBoss(bossId, pool, tier) {
  const rows = [];
  for (const id of pool) {
    const mons = Array.from({ length: 10 }, (_, i) => makeMonObj(id, tier, i));
    const p1 = g.BlocBoss.plan(mons, { day: '2026-11-30', boss: bossId, taste: 'atk' });
    const p2 = g.BlocBoss.plan(mons, { day: '2026-12-05', boss: bossId, taste: 'all' });
    const score = (p1.dmg + p2.dmg) / 2 + (p1.step + p2.step) * 50000;
    rows.push({ id, score, soloDmg: Math.round((p1.dmg + p2.dmg) / 2) });
  }
  rows.sort((a, b) => b.score - a.score);
  return rows;
}

// 贪心选 10 人 + 坐标上升微调
function solveBestTeam10(bossId, pool) {
  const refTier = TIERS[2]; // 以非传说闪 + 单味 R2 作为主力排序基准
  const ranked = rankCandidatesForBoss(bossId, pool, refTier);
  const shortlist = ranked.slice(0, 36).map((x) => x.id);

  // 初始贪心 10 人
  let team = [];
  for (const id of shortlist) {
    if (team.length >= 10) break;
    if (canAddMon(team, id)) team.push(id);
  }

  const scoreTeam = (ids) => {
    const wd = evalTeamOnBoss(ids, bossId, refTier, 'weekday');
    const we = evalTeamOnBoss(ids, bossId, refTier, 'weekend');
    return (wd.step + we.step) * 1e7 + wd.dmg + we.dmg;
  };

  let bestScore = scoreTeam(team);
  // 1 轮坐标上升（尝试用 shortlist 替换后半段位置，捕捉多属性抗性与输出协同）
  for (let slot = 9; slot >= 0; slot--) {
    const curId = team[slot];
    const others = team.filter((_, i) => i !== slot);
    let bestId = curId;
    for (const cand of shortlist.slice(0, 24)) {
      if (cand === curId) continue;
      if (!canAddMon(others, cand)) continue;
      const next = [...team];
      next[slot] = cand;
      const sc = scoreTeam(next);
      if (sc > bestScore) {
        bestScore = sc;
        bestId = cand;
      }
    }
    team[slot] = bestId;
  }

  // 按单卡贡献降序排列 10 人站位（最核心主力靠前）
  const soloMap = new Map(ranked.map((r) => [r.id, r.score]));
  team.sort((a, b) => (soloMap.get(b) || 0) - (soloMap.get(a) || 0));

  const tiers = {};
  for (const tier of TIERS) {
    tiers[tier.key] = {
      weekday: evalTeamOnBoss(team, bossId, tier, 'weekday'),
      weekend: evalTeamOnBoss(team, bossId, tier, 'weekend')
    };
  }

  return {
    ids: team,
    namesZh: team.map((id) => eng.getMonName(id)),
    flavors: team.map((id) => (pokedexTasteMap.get(id) === 'spa' ? '涩' : '辣')),
    isLegendFlags: team.map((id) => LEGEND_SET.has(id)),
    tiers
  };
}

function calcWeaknesses(types) {
  const weak4x = [];
  const weak2x = [];
  for (const atkType of Object.keys(g.TYPE_CHART || {})) {
    let eff = 1;
    for (const defType of types) eff *= g.TYPE_CHART[atkType]?.[defType] ?? 1;
    if (eff >= 4) weak4x.push(typeZhMap[atkType] || atkType);
    else if (eff >= 2) weak2x.push(typeZhMap[atkType] || atkType);
  }
  return { weak4x, weak2x };
}

const cfg = g.CONFIG.BLOC_BOSS;
const bossIds = cfg.BOSSES || [];
const spreadSet = new Set(cfg.SPREAD || []);

console.log(`求解全部 ${bossIds.length} 只宝可方块首领 10 人配队（含传说顶配 + 纯非传说 + 通用通刷）...`);

const bosses = [];
const freqAll = new Map();
const freqNonLeg = new Map();

for (let bi = 0; bi < bossIds.length; bi++) {
  const bossId = bossIds[bi];
  const dex = g.Game.DEX[bossId];
  const nameZh = eng.getMonName(bossId);
  const moveKeys = cfg.MOVES?.[bossId] || [];
  const moves = moveKeys.map((k) => {
    const m = g.MOVES[k] || {};
    return {
      key: k,
      nameZh: moveZhByKey.get(k) || m.name || k,
      type: m.type,
      typeZh: typeZhMap[m.type] || m.type,
      cat: m.cat === 'spec' ? '特攻' : '物攻',
      power: g.Game.movePower?.(k) ?? m.power ?? 0,
      isSpread: spreadSet.has(k)
    };
  });
  const { weak4x, weak2x } = calcWeaknesses(dex.types || []);

  const legendTeam = solveBestTeam10(bossId, ALL_CANDIDATES);
  const nonLegendTeam = solveBestTeam10(bossId, NON_LEG_CANDIDATES);

  legendTeam.ids.forEach((id, idx) => freqAll.set(id, (freqAll.get(id) || 0) + (12 - idx)));
  nonLegendTeam.ids.forEach((id, idx) => freqNonLeg.set(id, (freqNonLeg.get(id) || 0) + (12 - idx)));

  bosses.push({
    bossId,
    nameZh,
    types: dex.types || [],
    typesZh: (dex.types || []).map((t) => typeZhMap[t] || t),
    weak4x,
    weak2x,
    hasSpread: moves.some((m) => m.isSpread),
    moves,
    legendTeam,
    nonLegendTeam
  });

  console.log(
    `  [${bi + 1}/${bossIds.length}] ${nameZh} · 顶配 R2 平日 ${legendTeam.tiers.r2.weekday.step}阶(${legendTeam.tiers.r2.weekday.got}方块/${legendTeam.tiers.r2.weekday.rb}彩虹) 周末 ${legendTeam.tiers.r2.weekend.step}阶(${legendTeam.tiers.r2.weekend.rb}彩虹) | 纯非传说 R2 平日 ${nonLegendTeam.tiers.r2.weekday.step}阶`
  );
}

// 构建全 16 首领通用 10 人懒人队（含传说 / 纯非传说各 1 套）
function buildUniversalTeam(freqMap, pool) {
  const ordered = [...freqMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .filter((id) => pool.includes(id));

  const team = [];
  for (const id of ordered) {
    if (team.length >= 10) break;
    if (canAddMon(team, id)) team.push(id);
  }
  const refTier = TIERS[2];
  const scoreAll16 = (ids) => {
    let s = 0;
    for (const bid of bossIds) {
      const wd = evalTeamOnBoss(ids, bid, refTier, 'weekday');
      const we = evalTeamOnBoss(ids, bid, refTier, 'weekend');
      s += (wd.step + we.step) * 1e6 + (wd.dmg + we.dmg) / 100;
    }
    return s;
  };
  let bestSc = scoreAll16(team);
  for (let slot = 9; slot >= 0; slot--) {
    const cur = team[slot];
    const others = team.filter((_, i) => i !== slot);
    for (const cand of ordered.slice(0, 22)) {
      if (cand === cur || !canAddMon(others, cand)) continue;
      const next = [...team];
      next[slot] = cand;
      const sc = scoreAll16(next);
      if (sc > bestSc) {
        bestSc = sc;
        team[slot] = cand;
      }
    }
  }

  const tiers = {};
  for (const tier of TIERS) {
    let wdStep = 0, wdGot = 0, wdRb = 0, wdMinStep = 99;
    let weStep = 0, weGot = 0, weRb = 0, weMinStep = 99;
    for (const bid of bossIds) {
      const wd = evalTeamOnBoss(team, bid, tier, 'weekday');
      const we = evalTeamOnBoss(team, bid, tier, 'weekend');
      wdStep += wd.step; wdGot += wd.got; wdRb += wd.rb;
      if (wd.step < wdMinStep) wdMinStep = wd.step;
      weStep += we.step; weGot += we.got; weRb += we.rb;
      if (we.step < weMinStep) weMinStep = we.step;
    }
    const n = bossIds.length;
    tiers[tier.key] = {
      weekday: { avgStep: +(wdStep / n).toFixed(1), minStep: wdMinStep, avgGot: +(wdGot / n).toFixed(1), avgRb: +(wdRb / n).toFixed(1) },
      weekend: { avgStep: +(weStep / n).toFixed(1), minStep: weMinStep, avgGot: +(weGot / n).toFixed(1), avgRb: +(weRb / n).toFixed(1) }
    };
  }
  return {
    ids: team,
    namesZh: team.map((id) => eng.getMonName(id)),
    flavors: team.map((id) => (pokedexTasteMap.get(id) === 'spa' ? '涩' : '辣')),
    isLegendFlags: team.map((id) => LEGEND_SET.has(id)),
    tiers
  };
}

const universalLegend = buildUniversalTeam(freqAll, ALL_CANDIDATES);
const universalNonLegend = buildUniversalTeam(freqNonLeg, NON_LEG_CANDIDATES);

const out = {
  generatedAt: new Date().toISOString(),
  gameVersion: siteMeta.gameVersion,
  build: siteMeta.build,
  mechanics: {
    unlock: '通关合众联盟后解锁',
    teamSize: cfg.TEAM,
    durationSec: cfg.RIPOSTE_S,
    hitIntervalSec: cfg.HIT_S,
    specialIntervalSec: cfg.SPECIAL_S,
    specialMult: cfg.SPECIAL_X,
    bossIntervalSec: cfg.BOSS_S,
    spreadMult: cfg.SPREAD_X,
    bossBst: cfg.BST,
    weekdaySteps: cfg.STEPS.length - 1,
    weekendSteps: cfg.MULTI.STEPS.length - 1,
    weekdayMaxRainbow: cfg.STEPS.reduce((a, s) => a + (s.rb || 0), 0),
    weekendMaxRainbow: cfg.MULTI.STEPS.reduce((a, s) => a + (s.rb || 0), 0),
    weekdayTotalBlocs: cfg.STEPS.reduce((a, s) => a + (s.g || 0), 0),
    weekendTotalBlocs: cfg.MULTI.STEPS.reduce((a, s) => a + (s.g || 0), 0),
    speedNote: '我方攻速固定（普攻 1.1s / 大招 12s 三倍伤），完全不吃我方速度属性，选人只看主攻、生存与抗性。'
  },
  tierLabels: TIERS.map((t) => ({ key: t.key, label: t.label })),
  universal: {
    legend: universalLegend,
    nonLegend: universalNonLegend
  },
  bosses
};

fs.writeFileSync(OUT_PATH, JSON.stringify(out), 'utf8');
const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
console.log(`\n✓ 已生成 ${OUT_PATH} (${kb} KB，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
console.log('  全16首领通用顶配 R2:', universalLegend.namesZh.join(' / '), universalLegend.tiers.r2);
console.log('  全16首领通用非传说 R2:', universalNonLegend.namesZh.join(' / '), universalNonLegend.tiers.r2);
