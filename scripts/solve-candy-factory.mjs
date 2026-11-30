/**
 * 18 核并行求解「糖果工厂（CandyRun）」双目标全攻略数据：
 * - 目标一（50 层低保 · 每日 25 颗神奇糖）：跨 18 属性通用免换队方案（纯非传说 / 混搭亲民 / 全神兽裸 R0）+ 全 18 属性稳过检验
 * - 目标二（冲击高层 · 特大糖复利爆发）：每日 18 种属性专属 6 人顶配与纯非传说队 + 4 档练度 + 替补池 + 通用冲层对比
 * - 附：v0.5.191 精确层级奖励表（含 60/70/80/90/100 整十层双倍特大糖机制）与商店经验糖果性价比
 * 输出：site/docs/.vitepress/data/candy-factory.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const WORKER_PATH = path.resolve(__dirname, 'candy-worker.mjs');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');
const META_PATH = path.join(DATA_DIR, 'meta.json');
const POKEDEX_PATH = path.join(DATA_DIR, 'pokedex-full.json');
const OUT_PATH = path.join(DATA_DIR, 'candy-factory.json');

function runWorkerBatch(tasks, onProgress) {
  return Promise.all(
    tasks.map(
      (task, idx) =>
        new Promise((resolve, reject) => {
          const w = new Worker(WORKER_PATH);
          w.on('message', (msg) => {
            w.terminate();
            if (msg.ok) {
              if (onProgress) onProgress(msg.result, idx);
              resolve(msg.result);
            } else {
              reject(new Error(msg.error));
            }
          });
          w.on('error', reject);
          w.postMessage({ id: idx + 1, ...task });
        })
    )
  );
}

async function main() {
  const t0 = Date.now();
  const siteMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const pdData = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8'));
  const pokedexTasteMap = new Map();
  for (const p of pdData.list || []) {
    if (p.tasteRec?.main) {
      pokedexTasteMap.set(p.id, p.tasteRec.main.startsWith('辣') ? 'atk' : 'spa');
    }
  }

  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();
  await eng.runOnce(
    { mode: 'candy', type: 'fire', date: '2026-11-30', fromFloor: 1, maxFloors: 2, team: [{ id: 150, level: 100 }] },
    101,
    false
  );

  const types = [...g.CandyRun.TYPES];
  const typeZhMap = Object.fromEntries(Object.entries(siteMeta.types || {}).map(([k, v]) => [k, v.zh]));

  const LEGEND_SET = new Set();
  for (const d of Object.values(g.Game.DEX || {})) {
    if (d?.id && (d.legendary || d.mythical)) LEGEND_SET.add(d.id);
  }

  function getFlavorZh(id) {
    const dex = g.Game.DEX[id] || {};
    const st = dex.stats || { atk: 100, spa: 100 };
    const off = pokedexTasteMap.get(id) ?? (st.atk >= st.spa ? 'atk' : 'spa');
    return off === 'spa' ? '涩' : '辣';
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

  // ===== 阶段一：18 核并行求解全部 18 种属性专属冲层配队（支持 --universal-only 复用已有 18 属性结果） =====
  const universalOnly = process.argv.includes('--universal-only') && fs.existsSync(OUT_PATH);
  let rawTypeResults;
  if (universalOnly) {
    const prev = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
    rawTypeResults = prev.types || [];
    console.log(`阶段 1/2：复用已有 ${rawTypeResults.length} 种属性冲层结果（--universal-only）`);
  } else {
    console.log(`阶段 1/2：启动 ${types.length} 核并行求解 18 种每日属性冲层配队...`);
    rawTypeResults = await runWorkerBatch(
      types.map((typeKey) => ({ kind: 'solve-type', typeKey })),
      (r) => {
        console.log(
          `  ✓ ${r.typeZh.padEnd(3)} | 顶配 R0:${r.legendTeam.tiers.r0.avg} / R2:${r.legendTeam.tiers.r2.avg} / R5:${r.legendTeam.tiers.r5.avg}层 | 非传说 R0:${r.nonLegendTeam.tiers.r0.avg} / R2:${r.nonLegendTeam.tiers.r2.avg} / R5:${r.nonLegendTeam.tiers.r5.avg}层 (${((Date.now() - t0) / 1000).toFixed(1)}s)`
        );
      }
    );
  }

  // 统计跨 18 属性泛用高频单卡（自动构造高泛用 6 人候选队）
  const legAgg = new Map();
  const nonLegAgg = new Map();
  for (const tr of rawTypeResults) {
    for (const s of tr.topLegScores || []) {
      legAgg.set(s.id, (legAgg.get(s.id) || 0) + s.soloR2);
    }
    for (const s of tr.topNonLegScores || []) {
      nonLegAgg.set(s.id, (nonLegAgg.get(s.id) || 0) + s.soloR2);
    }
  }

  const pickTopLegal = (aggMap, count = 6, seedIds = []) => {
    const team = [...seedIds];
    const sorted = [...aggMap.entries()].sort((a, b) => b[1] - a[1]);
    for (const [id] of sorted) {
      if (team.length >= count) break;
      if (canAddMon(team, id)) team.push(id);
    }
    return team;
  };

  // 对比均衡抗冰/抗龙组合与经典组合，挑出全 18 属性最稳且冲层最强的通用队
  const candidateUnivTeams = [
    {
      key: 'nonLegBalancedA',
      group: 'nonLegend',
      ids: [289, 376, 445, 248, 130, 589] // 请假王 / 巨金怪 / 烈咬陆鲨 / 班基拉斯 / 暴鲤龙 / 骑士蜗牛
    },
    {
      key: 'nonLegBalancedB',
      group: 'nonLegend',
      ids: [289, 376, 445, 248, 130, 468] // 请假王 / 巨金怪 / 烈咬陆鲨 / 班基拉斯 / 暴鲤龙 / 波克基斯
    },
    {
      key: 'nonLegClassic',
      group: 'nonLegend',
      ids: [445, 248, 376, 149, 635, 130] // 烈咬陆鲨 / 班基拉斯 / 巨金怪 / 快龙 / 三首恶龙 / 暴鲤龙
    },
    {
      key: 'mixedBalanced',
      group: 'mixed',
      ids: [289, 483, 382, 150, 376, 445] // 请假王 / 帝牙卢卡 / 盖欧卡 / 超梦 / 巨金怪 / 烈咬陆鲨
    },
    {
      key: 'mixedHoenn',
      group: 'mixed',
      ids: [289, 382, 383, 150, 376, 130] // 请假王 / 盖欧卡 / 固拉多 / 超梦 / 巨金怪 / 暴鲤龙（0神奥0合众传说）
    },
    {
      key: 'legBalancedA',
      group: 'legend',
      ids: [483, 382, 150, 64602, 383, 250] // 帝牙卢卡 / 盖欧卡 / 超梦 / 焰白酋雷姆 / 固拉多 / 凤王
    },
    {
      key: 'legBalancedB',
      group: 'legend',
      ids: [289, 483, 382, 64602, 150, 383] // 请假王 / 帝牙卢卡 / 盖欧卡 / 焰白酋雷姆 / 超梦 / 固拉多
    },
    {
      key: 'legKyuremW',
      group: 'legend',
      ids: [64602, 150, 384, 382, 383, 644] // 焰白酋雷姆 / 超梦 / 烈空坐 / 盖欧卡 / 固拉多 / 捷克罗姆
    }
  ];
  if (legAgg.size >= 6) {
    candidateUnivTeams.push({ key: 'legAuto', group: 'legend', ids: pickTopLegal(legAgg, 6) });
  }

  // ===== 阶段二：18 核并行评测通用队在全 18 属性 × 4 档练度下的真实表现 =====
  console.log(`\n阶段 2/2：18 核并行验证 ${candidateUnivTeams.length} 支通用候选队在全 18 属性 × 4 档练度的表现...`);
  const univByType = await runWorkerBatch(
    types.map((typeKey) => ({
      kind: 'eval-universal-type',
      typeKey,
      teams: candidateUnivTeams,
      tierKeys: ['r0', 't20', 'r2', 'r5']
    }))
  );

  // 聚合每支通用候选队在 18 属性上的全局指标
  const summarizeUniversal = (cand) => {
    const tiers = {};
    for (const tk of ['r0', 't20', 'r2', 'r5']) {
      const perType = [];
      let sumAvg = 0;
      let sumBig = 0;
      let sumXp = 0;
      let sumSell = 0;
      let passTypes = 0;
      let fullPassTypes = 0;

      for (const row of univByType) {
        const st = row.results[cand.key][tk];
        perType.push({
          type: row.type,
          typeZh: typeZhMap[row.type] || row.type,
          color: siteMeta.types?.[row.type]?.color || '#7c8696',
          avg: st.avg,
          min: st.min,
          max: st.max,
          pass50Rate: st.pass50Rate,
          xl: st.xl,
          big: st.big,
          totalXp: st.totalXp,
          sellGold: st.sellGold
        });
        sumAvg += st.avg;
        sumBig += st.big;
        sumXp += st.totalXp;
        sumSell += st.sellGold;
        if (st.avg >= 50) passTypes++;
        if (st.pass50Rate === 100) fullPassTypes++;
      }

      const sortedByAvg = [...perType].sort((a, b) => a.avg - b.avg);
      const worst = sortedByAvg[0];
      const best = sortedByAvg[sortedByAvg.length - 1];
      const overallPass50Rate = Math.round(
        perType.reduce((a, x) => a + x.pass50Rate, 0) / perType.length
      );

      tiers[tk] = {
        avgFloor: +(sumAvg / perType.length).toFixed(1),
        worstFloor: worst.avg,
        worstMinFloor: worst.min,
        worstType: worst.type,
        worstTypeZh: worst.typeZh,
        bestFloor: best.avg,
        bestType: best.type,
        bestTypeZh: best.typeZh,
        pass50Types: passTypes,
        fullPass50Types: fullPassTypes,
        overallPass50Rate,
        avgBig: Math.round(sumBig / perType.length),
        avgXp: Math.round(sumXp / perType.length),
        avgSellGold: Math.round(sumSell / perType.length),
        perType
      };
    }

    return {
      key: cand.key,
      group: cand.group,
      ids: cand.ids,
      namesZh: cand.ids.map((id) => eng.getMonName(id)),
      flavors: cand.ids.map(getFlavorZh),
      isLegendFlags: cand.ids.map((id) => LEGEND_SET.has(id)),
      tiers
    };
  };

  const summarizedAll = candidateUnivTeams.map(summarizeUniversal);
  for (const s of summarizedAll) {
    console.log(
      `  • ${s.key.padEnd(14)} | R0 均${s.tiers.r0.avgFloor}(最弱${s.tiers.r0.worstTypeZh}${s.tiers.r0.worstFloor}, 稳50:${s.tiers.r0.fullPass50Types}/18) | 单味 均${s.tiers.t20.avgFloor}(稳50:${s.tiers.t20.fullPass50Types}/18) | R2 均${s.tiers.r2.avgFloor} | R5 均${s.tiers.r5.avgFloor}`
    );
  }

  // 每组挑出实测最优的一支通用队
  const pickBestGroup = (group, scoreFn) =>
    summarizedAll
      .filter((x) => x.group === group)
      .sort((a, b) => scoreFn(b) - scoreFn(a))[0];

  const bestNonLegUniv = pickBestGroup(
    'nonLegend',
    (x) =>
      x.tiers.r0.fullPass50Types * 300 +
      x.tiers.r0.pass50Types * 120 +
      x.tiers.r0.worstFloor * 12 +
      x.tiers.t20.fullPass50Types * 150 +
      x.tiers.r2.avgFloor * 4
  );
  const bestMixedUniv = pickBestGroup(
    'mixed',
    (x) =>
      x.tiers.r0.fullPass50Types * 300 +
      x.tiers.r0.pass50Types * 120 +
      x.tiers.r0.worstFloor * 12 +
      x.tiers.r0.avgFloor * 5
  );
  const bestLegUniv = pickBestGroup(
    'legend',
    (x) =>
      x.tiers.r0.fullPass50Types * 300 +
      x.tiers.r0.pass50Types * 120 +
      x.tiers.r0.worstFloor * 12 +
      x.tiers.t20.fullPass50Types * 150 +
      x.tiers.r5.avgFloor * 6 +
      x.tiers.r2.avgFloor * 4
  );

  // 构建「目标一：50 层低保通吃队」列表（3 档门槛）
  const baselineTeams = [
    {
      id: 'non-legend',
      tierTag: '零传说过渡',
      title: '纯非传说通用 6 人队',
      recommendedTier: bestNonLegUniv.tiers.r0.fullPass50Types === 18 ? 'r0' : 't20',
      note:
        bestNonLegUniv.tiers.r0.fullPass50Types === 18
          ? '全程零传说、零口味裸 R0 即可在全 18 属性下 100% 稳拿每日 25 颗神奇糖。'
          : `裸 R0 全 18 属性均 ${bestNonLegUniv.tiers.r0.avgFloor} 层（最弱${bestNonLegUniv.tiers.r0.worstTypeZh} ${bestNonLegUniv.tiers.r0.worstFloor} 层，${bestNonLegUniv.tiers.r0.fullPass50Types}/18 属性 100% 稳过）；喂单味 +20% 即可达 ${bestNonLegUniv.tiers.t20.fullPass50Types}/18 属性稳过 50 层。`,
      ...bestNonLegUniv
    },
    {
      id: 'mixed',
      tierTag: '半神兽过渡',
      title: '3 传说 + 3 常规通用队',
      recommendedTier: bestMixedUniv.tiers.r0.fullPass50Types === 18 ? 'r0' : 't20',
      note:
        bestMixedUniv.tiers.r0.fullPass50Types === 18
          ? '3 只主力传说配 3 只高泛用常规，裸 R0 即可全 18 属性 100% 稳拿每日 25 颗神奇糖。'
          : `3 只主力传说配 3 只常规，裸 R0 全 18 属性均 ${bestMixedUniv.tiers.r0.avgFloor} 层（${bestMixedUniv.tiers.r0.fullPass50Types}/18 属性 100% 稳过，最弱${bestMixedUniv.tiers.r0.worstTypeZh} ${bestMixedUniv.tiers.r0.worstFloor} 层）。`,
      ...bestMixedUniv
    },
    {
      id: 'legend',
      tierTag: '推荐懒人稳保',
      title: '高配通用 6 人队（免每日换队）',
      featured: true,
      recommendedTier: bestLegUniv.tiers.r0.fullPass50Types === 18 ? 'r0' : 't20',
      note:
        bestLegUniv.tiers.r0.fullPass50Types === 18
          ? '0 闪、0 口味、0 升阶裸面板即可全 18 属性 100% 稳过 50 层拿满 25 颗神奇糖，高练度亦可用于懒人冲层。'
          : `裸 R0 全 18 属性均 ${bestLegUniv.tiers.r0.avgFloor} 层（${bestLegUniv.tiers.r0.fullPass50Types}/18 属性 100% 稳过，最弱${bestLegUniv.tiers.r0.worstTypeZh} ${bestLegUniv.tiers.r0.worstFloor} 层），单味 +20% 达 ${bestLegUniv.tiers.t20.fullPass50Types}/18 满额稳保。`,
      ...bestLegUniv
    }
  ];

  // 计算 v0.5.191 精确层级奖励里程碑表（每 10 层 + F55/F65 关键点）
  const xlXp = g.Game.expCandyXp('exp-candy-xl');
  const bigXp = g.Game.expCandyXp('exp-candy-big');
  const xlSell = g.Game.sellPrice('exp-candy-xl');
  const bigSell = g.Game.sellPrice('exp-candy-big');

  const calcMilestones = () => {
    const rows = [];
    let xl = 0;
    let big = 0;
    let rare = 0;
    const sbCap = g.CONFIG.CANDY_RUN.SB_DAY || 25;
    const sbN = g.CONFIG.CANDY_RUN.SB_N || 5;
    const milestones = new Set([20, 30, 40, 50, 60, 70, 80, 90, 100, 110]);
    const frameTag = { 20: '头像框①', 40: '头像框②', 60: '头像框③' };

    for (let fl = 5; fl <= 110; fl += 5) {
      const step = g.CandyRun.stepOf(fl);
      const [cid, qty] = step.candy;
      let doubled = false;
      const add = (n) => {
        if (cid === 'exp-candy-xl') xl += n;
        else big += n;
      };
      add(qty);
      if (step.sb > 0) {
        const give = Math.min(sbN, Math.max(0, sbCap - rare));
        rare += give;
        if (give < sbN) {
          add(qty);
          doubled = true;
        }
      }
      if (milestones.has(fl)) {
        const lv = g.CandyRun.levelOf(fl);
        const rk = g.CandyRun.rankOf(fl);
        const sm = +g.CandyRun.statMultOf(fl).toFixed(2);
        const totalXp = xl * xlXp + big * bigXp;
        const sellGold = xl * xlSell + big * bigSell;
        rows.push({
          floor: fl,
          enemyLv: lv,
          enemyRank: rk,
          enemyMult: sm,
          stepCandyId: cid,
          stepCandyQty: doubled ? qty * 2 : qty,
          stepDoubled: doubled,
          cumXl: xl,
          cumBig: big,
          cumRare: rare,
          totalXp,
          sellGold,
          tag: fl === 50 ? '25 神奇糖满额' : frameTag[fl] || (doubled ? '特大糖×2' : fl === 30 ? '改掉特大糖' : '')
        });
      }
    }
    return rows;
  };

  // 商店经验糖果实时对照（同步 v0.5.191 EXP_CANDY_MULT = 0.6 真实数值）
  const candyNames = {
    'exp-candy-s': '经验糖果 S',
    'exp-candy-m': '经验糖果 M',
    'exp-candy-xl': '经验糖果 XL',
    'exp-candy-big': '特大经验糖果'
  };
  const candyShop = Object.entries(g.CONFIG.EXP_CANDIES || {}).map(([id, cfg]) => {
    const realXp = g.Game.expCandyXp(id);
    const sellPrice = g.Game.sellPrice(id);
    return {
      id,
      nameZh: candyNames[id] || id,
      xp: realXp,
      baseXp: cfg.xp,
      price: cfg.price,
      sellPrice,
      badges: cfg.badges,
      xpPerGold: +(realXp / cfg.price).toFixed(2)
    };
  });

  // 整理 18 属性冲层数据（去掉内部临时字段）
  const typeGuides = rawTypeResults.map(({ topLegScores, topNonLegScores, ...rest }) => rest);

  // 汇总特化配队 vs 通用队的跨 18 属性冲层平均提升
  const avgOf = (arr) => +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1);
  const specSummary = {};
  for (const tk of ['r0', 't20', 'r2', 'r5']) {
    const legFloors = typeGuides.map((t) => t.legendTeam.tiers[tk].avg);
    const nonLegFloors = typeGuides.map((t) => t.nonLegendTeam.tiers[tk].avg);
    const legBigs = typeGuides.map((t) => t.legendTeam.tiers[tk].big);
    const nonLegBigs = typeGuides.map((t) => t.nonLegendTeam.tiers[tk].big);
    specSummary[tk] = {
      specLegAvgFloor: avgOf(legFloors),
      univLegAvgFloor: bestLegUniv.tiers[tk].avgFloor,
      legFloorGain: +(avgOf(legFloors) - bestLegUniv.tiers[tk].avgFloor).toFixed(1),
      specLegAvgBig: Math.round(legBigs.reduce((a, b) => a + b, 0) / legBigs.length),
      univLegAvgBig: bestLegUniv.tiers[tk].avgBig,
      specNonLegAvgFloor: avgOf(nonLegFloors),
      univNonLegAvgFloor: bestNonLegUniv.tiers[tk].avgFloor,
      nonLegFloorGain: +(avgOf(nonLegFloors) - bestNonLegUniv.tiers[tk].avgFloor).toFixed(1),
      specNonLegAvgBig: Math.round(nonLegBigs.reduce((a, b) => a + b, 0) / nonLegBigs.length),
      univNonLegAvgBig: bestNonLegUniv.tiers[tk].avgBig
    };
  }

  const out = {
    generatedAt: new Date().toISOString(),
    gameVersion: siteMeta.gameVersion,
    build: siteMeta.build,
    mechanics: {
      unlock: '通关丰缘联盟冠军后解锁',
      teamSize: g.CONFIG.CANDY_RUN.TEAM,
      campEvery: g.CONFIG.CANDY_RUN.CAMP,
      rareCandyStep: g.CONFIG.CANDY_RUN.SB_N,
      rareCandyEvery: g.CONFIG.CANDY_RUN.SB_EVERY,
      rareCandyDailyCap: g.CONFIG.CANDY_RUN.SB_DAY,
      baselineFloor: 50,
      bigCandyFromFloor: 30,
      overPayFloor: 56,
      overPayRatePct: Math.round((g.CONFIG.CANDY_RUN.OVER_PAY || 0.21) * 100),
      rankFromFloor: g.CONFIG.CANDY_RUN.RANK_FROM,
      rankEvery: g.CONFIG.CANDY_RUN.RANK_EVERY,
      rankMax: g.CONFIG.UNDERGROUND.RANK_MAX,
      overStatPctPerFloor: Math.round((g.CONFIG.CANDY_RUN.OVER_AFTER || 0.04) * 100),
      frameFloors: [20, 40, 60],
      expCandyMult: g.CONFIG.EXP_CANDY_MULT ?? 0.6,
      xlXp,
      bigXp,
      xlSell,
      bigSell
    },
    tierLabels: [
      { key: 'r0', label: '裸 R0' },
      { key: 't20', label: '单味+20% R0' },
      { key: 'r2', label: '闪·单味 R2' },
      { key: 'r5', label: '闪·单味 R5' }
    ],
    milestones: calcMilestones(),
    baselineTeams,
    universalHigh: {
      legend: bestLegUniv,
      nonLegend: bestNonLegUniv
    },
    specSummary,
    types: typeGuides,
    candyShop
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(out), 'utf8');
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ 已生成 ${OUT_PATH} (${kb} KB，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
