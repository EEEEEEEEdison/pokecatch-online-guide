/**
 * 「进阶优先（Rank Priority）」跨全玩法定量评分生成器
 * 基于原版引擎 v0.5.191（Build aca998a5ea）的真实宝石稀有度与合成机制：
 * - 普通(0) / 罕见(1) / 稀有(2) / 传说(3) 四档宝石按「属性:稀有度」严格隔离；
 * - 合成规则为 3 合 1，封顶在稀有（GEM_FUSE_TOP = 2），永远无法合出传说宝石；
 * - 双属性宝可梦升阶可从自身两属性同稀有度宝石中任选一种消耗。
 *
 * 聚合全部四大终局实测数据：
 * 1. 神兽挑战 265 场精英 Top 1 / Top 3（legend-challenges.json）— 统计真实 Rank >= 1 出场频次与所需阶数；
 * 2. 宝可方块首领 16 首领顶配/非传说/通用 10 人队（bloc-boss.json）；
 * 3. 地下通道 500 层新版 6 大主题单卡池与顶配 3 人队（underground-full.json）；
 * 4. 糖果工厂爬塔核心（与 CandyFactoryView.vue 一致）。
 *
 * 输出：site/docs/.vitepress/data/rank-priority.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../docs/.vitepress/data');

const meta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'meta.json'), 'utf8'));
const pokedex = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokedex-full.json'), 'utf8'));
const challenges = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'legend-challenges.json'), 'utf8'));
const blocBoss = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'bloc-boss.json'), 'utf8'));
const underground = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'underground-full.json'), 'utf8'));

// 糖果工厂 3 档核心主力（与 CandyFactoryView.vue / solve-taste-priority.mjs 一致）
const CANDY_FACTORY_CORE = new Set([64602, 643, 644, 384, 382, 150, 248, 376, 445, 637, 212, 149, 635, 625]);

const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();
const ugCfg = g.CONFIG.UNDERGROUND;

const typeMap = meta.types || {};
const dexById = new Map((pokedex.list || []).map((p) => [p.id, p]));
const statsById = new Map();

function shortFormName(name) {
  return (name || '')
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/（([^（）]+)）（\1）/g, '（$1）');
}

function getEntry(id) {
  if (!g.Game.DEX[id]) return null;
  let e = statsById.get(id);
  if (!e) {
    const p = dexById.get(id);
    if (!p) return null;
    const rawTier = g.Game.tierIndex(id);
    const gemTier = Math.max(0, Math.min(3, rawTier));
    const gemKeys = g.Underground.gemKeys(id);
    const gemTypes = [...new Set(g.Game.DEX[id].types || p.types || [])];
    const shardPrice = ugCfg.GEM_PRICE[gemTier] ?? 0;

    e = {
      id,
      nameZh: shortFormName(p.nameZh),
      types: gemTypes,
      typesZh: gemTypes.map((t) => typeMap[t]?.zh || t),
      gemTier, // 0=common, 1=uncommon, 2=rare, 3=legendary
      gemKeys,
      shardPrice,
      eliteTop1R: 0,
      eliteTop3R: 0,
      eliteTop10R: 0,
      eliteHighR: 0, // Top3 中需 R >= 3 的场次
      eliteMaxR: 0,
      eliteRankList: [], // Top3 出现过的 rank 值
      eliteBosses: new Set(),
      blocLegHits: 0,
      blocNonLegHits: 0,
      inBlocUniversal: false,
      ugThemes: new Set(),
      ugTopTeamCount: 0,
      inCandyFactory: CANDY_FACTORY_CORE.has(id)
    };
    statsById.set(id, e);
  }
  return e;
}

// 1. 聚合 265 场精英神兽挑战的真实升阶需求
for (const b of challenges.bosses || []) {
  if (!b.elites) continue;
  for (const [, bk] of Object.entries(b.elites)) {
    const seen1 = new Set();
    const seen3 = new Set();
    const seen10 = new Set();
    for (let ti = 0; ti < (bk.top10 || []).length; ti++) {
      const t = bk.top10[ti];
      for (let i = 0; i < (t.ids || []).length; i++) {
        const id = t.ids[i];
        const rk = t.monBuilds?.[i]?.r || 0;
        if (rk <= 0) continue;
        const ent = getEntry(id);
        if (!ent) continue;

        if (!seen10.has(id)) {
          seen10.add(id);
          ent.eliteTop10R++;
        }
        if (ti < 3 && !seen3.has(id)) {
          seen3.add(id);
          ent.eliteTop3R++;
          ent.eliteRankList.push(rk);
          ent.eliteMaxR = Math.max(ent.eliteMaxR, rk);
          if (rk >= 3) ent.eliteHighR++;
          ent.eliteBosses.add(b.nameZh);
        }
        if (ti === 0 && !seen1.has(id)) {
          seen1.add(id);
          ent.eliteTop1R++;
          ent.eliteMaxR = Math.max(ent.eliteMaxR, rk);
        }
      }
    }
  }
}

// 2. 聚合 16 只宝可方块首领出场
for (const b of blocBoss.bosses || []) {
  for (const id of b.legendTeam?.ids || []) {
    const ent = getEntry(id);
    if (ent) ent.blocLegHits++;
  }
  for (const id of b.nonLegendTeam?.ids || []) {
    const ent = getEntry(id);
    if (ent) ent.blocNonLegHits++;
  }
}
for (const id of [...(blocBoss.universal?.legend?.ids || []), ...(blocBoss.universal?.nonLegend?.ids || [])]) {
  const ent = getEntry(id);
  if (ent) ent.inBlocUniversal = true;
}

// 3. 聚合地下通道 6 大主题单卡池与前 2 支顶配 3 人队
for (const th of underground.themes || []) {
  for (const m of [...(th.legPool || []), ...(th.nonLegPool || [])]) {
    const ent = getEntry(m.id);
    if (ent) ent.ugThemes.add(th.shortZh || th.key);
  }
  for (const tm of [...(th.legendTeams || []).slice(0, 2), ...(th.nonLegendTeams || []).slice(0, 2)]) {
    for (const id of tm.ids || []) {
      const ent = getEntry(id);
      if (ent) ent.ugTopTeamCount++;
    }
  }
}

// 4. 确保糖果工厂核心均入库
for (const id of CANDY_FACTORY_CORE) getEntry(id);

function totalGemsForRank(r) {
  return (r * (r + 1)) / 2;
}

function calcTargetPlan(e, scoreNorm, tier) {
  const sortedR = [...e.eliteRankList].sort((a, b) => a - b);
  const p75 = sortedR.length ? sortedR[Math.min(sortedR.length - 1, Math.floor(sortedR.length * 0.75))] : 0;
  const maxR = e.eliteMaxR || 0;

  let startRank = 1;
  let endRank = 2;

  if (tier === 'S' || scoreNorm >= 65 || e.eliteTop1R >= 14) {
    startRank = 2;
    endRank = 5;
  } else if (tier === 'A' || scoreNorm >= 40 || e.eliteTop1R >= 6 || e.ugTopTeamCount >= 2 || e.inBlocUniversal) {
    startRank = 2;
    endRank = Math.max(3, Math.min(5, p75 || 4));
  } else if (e.eliteTop1R >= 3 || e.eliteTop3R >= 5 || e.blocLegHits + e.blocNonLegHits >= 3) {
    startRank = 1;
    endRank = Math.max(2, Math.min(4, p75 || 3));
  } else {
    startRank = 1;
    endRank = Math.max(2, Math.min(3, Math.min(maxR || 2, 3)));
  }

  const label =
    startRank === endRank
      ? `升至 R${endRank}（共 ${totalGemsForRank(endRank)} 颗）`
      : `起步 R${startRank}（${totalGemsForRank(startRank)} 颗）→ 终局 R${endRank}（共 ${totalGemsForRank(endRank)} 颗）`;

  return {
    startRank,
    endRank,
    startGems: totalGemsForRank(startRank),
    endGems: totalGemsForRank(endRank),
    label
  };
}

function buildPool(gemTier, limit, tierCutoffs) {
  const candidates = [];
  for (const e of statsById.values()) {
    if (e.gemTier !== gemTier) continue;
    const blocHits = gemTier === 3 ? e.blocLegHits : Math.max(e.blocLegHits, e.blocNonLegHits);
    const ugThemeCount = e.ugThemes.size;

    const rawScore =
      e.eliteTop1R * 3.0 +
      e.eliteTop3R * 1.35 +
      e.eliteHighR * 0.75 +
      blocHits * 3.2 +
      (e.inBlocUniversal ? 15 : 0) +
      ugThemeCount * 4.2 +
      e.ugTopTeamCount * 3.2 +
      (e.inCandyFactory ? 9 : 0);

    if (rawScore <= 0) continue;

    candidates.push({ e, blocHits, ugThemeCount, rawScore });
  }

  candidates.sort((a, b) => b.rawScore - a.rawScore || b.e.eliteTop1R - a.e.eliteTop1R);
  const picked = candidates.slice(0, limit);
  const maxRaw = picked[0]?.rawScore || 1;

  // 计算本池 Top 榜单各属性宝石的拥挤度（被多少只高优先宝可梦需求，单属性权重更高）
  const typeDemand = {};
  for (let i = 0; i < picked.length; i++) {
    const { e } = picked[i];
    const weight = i < 8 ? 2 : 1;
    const soloBonus = e.types.length === 1 ? 1.5 : 1;
    for (const t of e.types) {
      typeDemand[t] = (typeDemand[t] || 0) + weight * soloBonus;
    }
  }

  // 汇总本池属性拥挤度排行（供 UI 展示省材提示与属性筛选）
  const typeCounts = {};
  for (const { e } of picked) {
    for (const t of e.types) typeCounts[t] = (typeCounts[t] || 0) + 1;
  }

  const items = picked.map(({ e, blocHits, ugThemeCount, rawScore }, idx) => {
    const score = Math.round((rawScore / maxRaw) * 100);
    let tier = 'B';
    if (idx < tierCutoffs.sMax && score >= tierCutoffs.sMinScore) tier = 'S';
    else if (idx < tierCutoffs.aMax && score >= tierCutoffs.aMinScore) tier = 'A';

    const plan = calcTargetPlan(e, score, tier);

    // 双属性省材推荐：若两个属性拥挤度存在明显差距，标出更宽松的属性宝石
    let bestGemType = e.types[0];
    let gemSaveTip = '';
    if (e.types.length >= 2) {
      const sortedTypes = [...e.types].sort((a, b) => (typeDemand[a] || 0) - (typeDemand[b] || 0));
      const lowT = sortedTypes[0];
      const highT = sortedTypes[sortedTypes.length - 1];
      bestGemType = lowT;
      if ((typeDemand[highT] || 0) - (typeDemand[lowT] || 0) >= 3) {
        gemSaveTip = `优先消耗${typeMap[lowT]?.zh || lowT}宝石，避开紧缺的${typeMap[highT]?.zh || highT}宝石`;
      } else {
        gemSaveTip = `两属性均可用，按背包库存灵活消耗`;
      }
    }

    const scenes = [];
    if (e.eliteTop1R > 0) {
      scenes.push(`精英 Top1 升阶 ${e.eliteTop1R} 场（最高 R${e.eliteMaxR}）`);
    } else if (e.eliteTop3R > 0) {
      scenes.push(`精英 Top3 升阶 ${e.eliteTop3R} 场（最高 R${e.eliteMaxR}）`);
    }
    if (blocHits > 0) {
      scenes.push(`方块首领 ${blocHits}/16 场${e.inBlocUniversal ? '（通用主力）' : ''}`);
    }
    if (ugThemeCount > 0) {
      scenes.push(`地下通道 ${ugThemeCount}/6 主题${e.ugTopTeamCount >= 2 ? `（${e.ugTopTeamCount} 支主力队）` : ''}`);
    }
    if (e.inCandyFactory) {
      scenes.push('糖果工厂核心');
    }

    return {
      rank: idx + 1,
      tier,
      score,
      id: e.id,
      nameZh: e.nameZh,
      types: e.types,
      typesZh: e.typesZh,
      gemTier,
      shardPrice: e.shardPrice,
      bestGemType,
      gemSaveTip,
      plan,
      scenes,
      metrics: {
        eliteTop1R: e.eliteTop1R,
        eliteTop3R: e.eliteTop3R,
        eliteMaxR: e.eliteMaxR,
        blocHits,
        inBlocUniversal: e.inBlocUniversal,
        ugThemes: ugThemeCount,
        ugTopTeams: e.ugTopTeamCount,
        candyFactory: e.inCandyFactory
      }
    };
  });

  const crowdedTypes = Object.entries(typeDemand)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => ({ key: t, zh: typeMap[t]?.zh || t, count: typeCounts[t] || 0 }));

  const availableTypes = Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([t, count]) => ({ key: t, zh: typeMap[t]?.zh || t, count }));

  return { items, crowdedTypes, availableTypes };
}

// 三大独立宝石池（按实际分数断层定分档阈值）
const legendPool = buildPool(3, 20, { sMax: 6, sMinScore: 60, aMax: 12, aMinScore: 35 });
const rarePool = buildPool(2, 24, { sMax: 6, sMinScore: 52, aMax: 15, aMinScore: 39 });
const uncommonPool = buildPool(1, 16, { sMax: 3, sMinScore: 50, aMax: 7, aMinScore: 12 });

// 阶数 R1~R5 收益与成本精确对照表（100% 源自 CONFIG.UNDERGROUND）
const rankTable = Array.from({ length: ugCfg.RANK_MAX }, (_, idx) => {
  const r = idx + 1;
  const stepGems = r;
  const totalGems = totalGemsForRank(r);
  const statMult = +(ugCfg.RANK_STAT ** r).toFixed(2);
  const statPct = `+${((ugCfg.RANK_STAT ** r - 1) * 100).toFixed(1)}%`;
  const xpMult = +(ugCfg.RANK_XP ** r).toFixed(2);
  return {
    rank: r,
    label: `Rank ${r}`,
    stepGems,
    totalGems,
    statMult: `×${statMult.toFixed(2)}`,
    statPct,
    xpMult: `×${xpMult.toFixed(2)}`,
    shardsLegend: totalGems * ugCfg.GEM_PRICE[3],
    shardsRare: totalGems * ugCfg.GEM_PRICE[2],
    shardsUncommon: totalGems * ugCfg.GEM_PRICE[1]
  };
});

const out = {
  generatedAt: new Date().toISOString(),
  gameVersion: meta.gameVersion,
  build: meta.build,
  mechanics: {
    rankMax: ugCfg.RANK_MAX,
    rankStat: ugCfg.RANK_STAT,
    rankXp: ugCfg.RANK_XP,
    gemFuseCount: ugCfg.GEM_FUSE,
    gemFuseTopTier: ugCfg.GEM_FUSE_TOP,
    gemPrices: ugCfg.GEM_PRICE,
    resetLevel: 5,
    eliteLegendLimit: g.CONFIG.ELITE.LEGENDS,
    commonTierFinalCount: 9
  },
  rankTable,
  pools: {
    legend: {
      key: 'legend',
      gemTier: 3,
      name: '传说宝石池',
      shortName: '传说宝石',
      rarityZh: '传说',
      color: g.CONFIG.TIERS[3].color,
      shardPrice: ugCfg.GEM_PRICE[3],
      sourceSummary: '100 层起传说晶洞 + 精英神兽 I/II/IV 阶必得 + 精英联盟自选 + 1,000 碎片直购',
      isolationNote: '无法由稀有宝石合成，库存独立；多只顶级传说同属龙系，双属性优先吃副属性宝石避开龙系拥挤。',
      ...legendPool
    },
    rare: {
      key: 'rare',
      gemTier: 2,
      name: '稀有宝石池',
      shortName: '稀有宝石',
      rarityZh: '稀有',
      color: g.CONFIG.TIERS[2].color,
      shardPrice: ugCfg.GEM_PRICE[2],
      sourceSummary: '50 层起稀有晶洞 + 3 颗同属性罕见宝石合成 + 340 碎片直购',
      isolationNote: '精英战限带 1 只传说，其余 5 席以稀有池为主；不与传说晶洞抢资源，岩石系最紧缺，双属性优先分流。',
      ...rarePool
    },
    uncommon: {
      key: 'uncommon',
      gemTier: 1,
      name: '罕见宝石池',
      shortName: '罕见宝石',
      rarityZh: '罕见',
      color: g.CONFIG.TIERS[1].color,
      shardPrice: ugCfg.GEM_PRICE[1],
      sourceSummary: '全层数罕见晶洞 + 3 颗普通宝石合成 + 170 碎片直购',
      isolationNote: '普通宝石直接 3 合 1 转入本池；先拉满骑士蜗牛等本池核心，多余属性再 3 合 1 合成稀有宝石。',
      ...uncommonPool
    }
  }
};

const outPath = path.join(DATA_DIR, 'rank-priority.json');
fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`✓ 已生成 ${outPath} (${kb} KB) [v${out.gameVersion} / ${out.build}]`);
for (const pk of ['legend', 'rare', 'uncommon']) {
  const p = out.pools[pk];
  console.log(
    `  ${p.name} (${p.items.length}只, 紧缺: ${p.crowdedTypes.map((x) => x.zh).join('/')}):`,
    p.items
      .slice(0, 6)
      .map((x) => `${x.nameZh}[${x.tier}·${x.score}·R${x.plan.startRank}->R${x.plan.endRank}]`)
      .join(' | ')
  );
}
