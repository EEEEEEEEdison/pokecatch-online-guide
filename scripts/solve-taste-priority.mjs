/**
 * 「口味优先（Taste Priority）」跨全玩法定量评分生成器
 * 聚合全部四大终局玩法的真实实测数据：
 * 1. 神兽挑战 265 场精英 Top 3/Top 10（legend-challenges.json）— 真实统计带口味出场次数、关键总方块需求与精英高阶覆盖
 * 2. 宝可方块首领 16 首领顶配/非传说 10 人队 + 全 16 首领通用队（bloc-boss.json）
 * 3. 地下通道 6 大主题高效单卡池与 8 支零重复梯队（underground-full.json）
 * 4. 糖果工厂爬塔队（farming.json / 3 档推荐队）
 *
 * 输出：site/docs/.vitepress/data/taste-priority.json
 * （严格对齐 pokedex-full.json 推荐口味，区分传说/幻兽 Top 15 与非传说 Top 20，标明建议喂食档位：天然 +10% 即可 vs 拉满 16 颗 +20%）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../docs/.vitepress/data');

const meta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'meta.json'), 'utf8'));
const pokedex = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokedex-full.json'), 'utf8'));
const pokemonIndex = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokemon-index.json'), 'utf8'));
const challenges = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'legend-challenges.json'), 'utf8'));
const blocBoss = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'bloc-boss.json'), 'utf8'));
const underground = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'underground-full.json'), 'utf8'));

// 糖果工厂 3 档核心主力（与 CandyFactoryView.vue 一致）
const CANDY_FACTORY_CORE = new Set([64602, 643, 644, 384, 382, 150, 248, 376, 445, 637, 212, 149, 635, 625]);

const dexById = new Map((pokedex.list || []).map((p) => [p.id, p]));
const statsById = new Map();

function getEntry(id) {
  let e = statsById.get(id);
  if (!e) {
    const p = dexById.get(id);
    if (!p) return null;
    const idxEntry = pokemonIndex[String(id)] || pokemonIndex[String(p.num)] || {};
    const baseEntry = dexById.get(p.num);
    e = {
      id,
      nameZh: p.nameZh,
      types: p.types || [],
      typesZh: p.typesZh || [],
      isLegend: Boolean(
        idxEntry.legendary ||
          idxEntry.mythical ||
          p.cat === 'legendary' ||
          p.cat === 'mythical' ||
          baseEntry?.cat === 'legendary' ||
          baseEntry?.cat === 'mythical'
      ),
      tasteRec: p.tasteRec || null,
      eliteTop3Count: 0,
      eliteTop10Count: 0,
      eliteTastedCount: 0,
      eliteHighBlocsCount: 0, // 需要 ≥ 6 颗（+14.9% 以上）的精英场次
      eliteTotalBlocs: 0,
      eliteBosses: new Set(),
      blocLegendCount: 0,
      blocNonLegCount: 0,
      inBlocUniversal: false,
      ugThemeCount: 0,
      ugTopTeamCount: 0,
      ugThemes: new Set(),
      inCandyFactory: CANDY_FACTORY_CORE.has(id)
    };
    statsById.set(id, e);
  }
  return e;
}

// 1. 统计 265 场精英神兽挑战的真实口味出场与方块需求
for (const b of challenges.bosses || []) {
  if (!b.elites) continue;
  for (const [eStr, bk] of Object.entries(b.elites)) {
    const eliteLv = Number(eStr);
    const seenInBucketTop3 = new Set();
    const seenInBucketTop10 = new Set();
    for (let ti = 0; ti < (bk.top10 || []).length; ti++) {
      const t = bk.top10[ti];
      for (let i = 0; i < (t.ids || []).length; i++) {
        const id = t.ids[i];
        const mb = t.monBuilds?.[i];
        const ent = getEntry(id);
        if (!ent) continue;
        if (!seenInBucketTop10.has(id)) {
          seenInBucketTop10.add(id);
          ent.eliteTop10Count++;
        }
        if (ti < 3 && !seenInBucketTop3.has(id)) {
          seenInBucketTop3.add(id);
          ent.eliteTop3Count++;
          ent.eliteBosses.add(b.nameZh);
          if ((mb?.t || 0) > 0) {
            ent.eliteTastedCount++;
            const blocs = Math.max(0, (mb.t || 0) - 1);
            ent.eliteTotalBlocs += blocs;
            if (blocs >= 6 || eliteLv >= 4) ent.eliteHighBlocsCount++;
          }
        }
      }
    }
  }
}

// 2. 统计 16 只宝可方块首领出场
for (const b of blocBoss.bosses || []) {
  for (const id of b.legendTeam?.ids || []) {
    const ent = getEntry(id);
    if (ent) ent.blocLegendCount++;
  }
  for (const id of b.nonLegendTeam?.ids || []) {
    const ent = getEntry(id);
    if (ent) ent.blocNonLegCount++;
  }
}
for (const id of [...(blocBoss.universal?.legend?.ids || []), ...(blocBoss.universal?.nonLegend?.ids || [])]) {
  const ent = getEntry(id);
  if (ent) ent.inBlocUniversal = true;
}

// 3. 统计 6 大地下通道单卡池与零重复梯队出场
for (const th of underground.themes || []) {
  for (const m of [...(th.legPool || []), ...(th.nonLegPool || [])]) {
    const ent = getEntry(m.id);
    if (!ent) continue;
    if (!ent.ugThemes.has(th.shortZh)) {
      ent.ugThemes.add(th.shortZh);
      ent.ugThemeCount++;
    }
  }
  for (const tm of [...(th.legendTeams || []).slice(0, 2), ...(th.nonLegendTeams || []).slice(0, 2)]) {
    for (const id of tm.ids || []) {
      const ent = getEntry(id);
      if (ent) ent.ugTopTeamCount++;
    }
  }
}

// 综合打分（反映开启图鉴推荐口味 + 投入单色方块后的跨玩法 ROI）
function buildRankedList(filterLegend, limit) {
  const list = [];
  for (const e of statsById.values()) {
    if (e.isLegend !== filterLegend) continue;
    if (!e.tasteRec) continue;

    const blocHits = filterLegend ? e.blocLegendCount : Math.max(e.blocLegendCount, e.blocNonLegCount);
    const rawScore =
      e.eliteTastedCount * 1.4 +
      e.eliteTop3Count * 0.6 +
      blocHits * 3.8 +
      (e.inBlocUniversal ? 18 : 0) +
      e.ugThemeCount * 5.0 +
      e.ugTopTeamCount * 3.5 +
      (e.inCandyFactory ? 12 : 0);

    if (rawScore <= 0) continue;

    const avgBlocs = e.eliteTastedCount > 0 ? e.eliteTotalBlocs / e.eliteTastedCount : 0;
    const needFull =
      e.inBlocUniversal ||
      blocHits >= 5 ||
      e.ugTopTeamCount >= 2 ||
      e.eliteHighBlocsCount >= 8 ||
      avgBlocs >= 10;

    const targetTier = needFull
      ? '直接喂满 16 颗（+20.0%）'
      : e.eliteTastedCount >= 3 || blocHits >= 2 || e.ugThemeCount >= 2
        ? '先开天然 +10%，按需喂 6~12 颗（+15%~+18%）'
        : '开天然喜欢 +10.0%（0 颗方块）即够用';

    const scenes = [];
    if (e.eliteTastedCount > 0) scenes.push(`精英神兽 ${e.eliteTastedCount} 场需味`);
    if (blocHits > 0) scenes.push(`方块首领 ${blocHits}/16 场${e.inBlocUniversal ? '（通用主力）' : ''}`);
    if (e.ugThemeCount > 0) scenes.push(`地下通道 ${e.ugThemeCount}/6 主题`);
    if (e.inCandyFactory) scenes.push('糖果工厂核心');

    list.push({
      id: e.id,
      nameZh: e.nameZh,
      types: e.types,
      typesZh: e.typesZh,
      rawScore: +rawScore.toFixed(1),
      flavorMain: e.tasteRec.main,
      flavorHate: e.tasteRec.hate,
      role: e.tasteRec.role,
      targetTier,
      needFull,
      scenes,
      metrics: {
        eliteTasted: e.eliteTastedCount,
        blocHits,
        ugThemes: e.ugThemeCount,
        candyFactory: e.inCandyFactory
      }
    });
  }

  list.sort((a, b) => b.rawScore - a.rawScore);
  const maxRaw = list[0]?.rawScore || 1;
  return list.slice(0, limit).map((item, idx) => ({
    rank: idx + 1,
    tier: idx < 5 ? 'S' : idx < 11 ? 'A' : 'B',
    score: Math.round((item.rawScore / maxRaw) * 100),
    ...item
  }));
}

const legendTop = buildRankedList(true, 15);
const nonLegendTop = buildRankedList(false, 20);

const out = {
  generatedAt: new Date().toISOString(),
  gameVersion: meta.gameVersion,
  build: meta.build,
  rules: {
    summary: '综合全 265 场精英神兽挑战、16 只宝可方块首领、6 大地下通道与糖果工厂的实测出场频次与收益，排出彩虹/单色能量方块的最高性价比投资顺位。',
    stepsNote: '用彩虹能量方块洗出「图鉴推荐主攻 +10.0% / 嫌弃废攻 -20.0%」即可获得起步收益（0 颗单色方块）；S 级核心建议直接喂满 16 颗单色方块达 +20.0% 封顶。'
  },
  legendTop,
  nonLegendTop
};

const outPath = path.join(DATA_DIR, 'taste-priority.json');
fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`✓ 已生成 ${outPath} (${kb} KB)`);
console.log('  传说 Top 5:', legendTop.slice(0, 5).map((x) => `${x.nameZh}(${x.flavorMain.slice(0, 1)}·${x.score})`).join(' / '));
console.log('  非传说 Top 5:', nonLegendTop.slice(0, 5).map((x) => `${x.nameZh}(${x.flavorMain.slice(0, 1)}·${x.score})`).join(' / '));
