/**
 * 「口味优先（Taste Priority）」跨四大终局定量评分生成器
 * 基于统一终局底座（endgame-usage.mjs），剔除开荒/挂机噪音与通用队重复加分：
 * 1. 神兽挑战 265 场精英 Top 1 / Top 3（实测需味与喂食颗数）；
 * 2. 宝可方块首领 16 首领顶配/非传说 10 人队；
 * 3. 地下通道 500 层新版 5 组队列（withLegend / legend / nonLegend / push*）；
 * 4. 糖果工厂低保 3 队与 18 属性冲层队（candy-factory.json）。
 *
 * 输出：site/docs/.vitepress/data/taste-priority.json
 * 区分传说/幻兽 Top 15 与非传说 Top 20，同时标注红方块（辣·物攻）与蓝方块（涩·特攻）各自独立顺位。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEndgameStats } from './endgame-usage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../docs/.vitepress/data');

const { meta, statsById } = loadEndgameStats(DATA_DIR);

function buildRankedList(filterLegend, limit) {
  const list = [];
  for (const e of statsById.values()) {
    if (e.isLegend !== filterLegend) continue;
    if (!e.tasteRec) continue;

    const blocHits = filterLegend ? e.blocLegHits : Math.max(e.blocLegHits, e.blocNonLegHits);
    const ugTeamHits = (filterLegend ? e.ugLegTeams + e.ugWithLegTeams : e.ugNonLegTeams + e.ugWithLegTeams) + e.ugPushTeams * 1.5;
    const candyScore = e.candyBaseHits * 3.0 + e.candyHighTypes * 1.0 + e.candyHighHits * 0.4;

    const rawScore =
      e.eliteTastedTop1 * 1.8 +
      e.eliteTastedTop3 * 1.1 +
      e.eliteHighBlocs * 0.4 +
      blocHits * 4.2 +
      e.ugThemes.size * 3.8 +
      ugTeamHits * 2.2 +
      candyScore;

    if (rawScore <= 5) continue;

    const avgBlocs = e.eliteTastedTop3 > 0 ? e.eliteTotalBlocs / e.eliteTastedTop3 : 0;
    const needFull =
      blocHits >= 4 ||
      ugTeamHits >= 3 ||
      e.eliteHighBlocs >= 8 ||
      avgBlocs >= 10 ||
      e.candyBaseHits >= 2 ||
      e.candyHighHits >= 6;

    const targetTier = needFull
      ? '直接喂满 16 颗（+20.0%）'
      : e.eliteTastedTop3 >= 3 || blocHits >= 2 || e.ugThemes.size >= 2 || e.inCandyFactory
        ? '先开天然 +10%，按需喂 6~12 颗（+15%~+18%）'
        : '开天然喜欢 +10.0%（0 颗方块）即够用';

    const scenes = [];
    if (e.eliteTastedTop1 > 0) scenes.push(`精英 Top1 需味 ${e.eliteTastedTop1} 场`);
    else if (e.eliteTastedTop3 > 0) scenes.push(`精英 Top3 需味 ${e.eliteTastedTop3} 场`);
    if (blocHits > 0) scenes.push(`方块首领 ${blocHits}/16 场${e.inBlocUniversal ? '（通用主力）' : ''}`);
    if (e.ugThemes.size > 0) scenes.push(`地下通道 ${e.ugThemes.size}/6 主题`);
    if (e.candyLabel) scenes.push(e.candyLabel);

    const flavorKey = e.tasteRec.main.startsWith('辣') ? 'atk' : 'spa';

    list.push({
      id: e.id,
      nameZh: e.nameZh,
      types: e.types,
      typesZh: e.typesZh,
      rawScore: +rawScore.toFixed(1),
      flavorKey,
      flavorMain: e.tasteRec.main,
      flavorHate: e.tasteRec.hate,
      role: e.tasteRec.role,
      targetTier,
      needFull,
      scenes,
      metrics: {
        eliteTasted: e.eliteTastedTop3,
        eliteTastedTop1: e.eliteTastedTop1,
        blocHits,
        ugThemes: e.ugThemes.size,
        candyFactory: e.inCandyFactory,
        candyBaseHits: e.candyBaseHits,
        candyHighHits: e.candyHighHits
      }
    });
  }

  list.sort((a, b) => b.rawScore - a.rawScore || b.metrics.eliteTastedTop1 - a.metrics.eliteTastedTop1);
  const picked = list.slice(0, limit);
  const maxRaw = picked[0]?.rawScore || 1;

  let atkRank = 0;
  let spaRank = 0;
  return picked.map((item, idx) => {
    const score = Math.round((item.rawScore / maxRaw) * 100);
    let tier = 'B';
    if (idx < 5 || score >= 65) tier = 'S';
    else if (idx < 11 || score >= 40) tier = 'A';

    const poolRank = item.flavorKey === 'atk' ? ++atkRank : ++spaRank;
    return {
      rank: idx + 1,
      poolRank,
      tier,
      score,
      ...item
    };
  });
}

const legendTop = buildRankedList(true, 15);
const nonLegendTop = buildRankedList(false, 20);

const out = {
  generatedAt: new Date().toISOString(),
  gameVersion: meta.gameVersion,
  build: meta.build,
  rules: {
    summary: '综合全 265 场精英神兽挑战、16 只宝可方块首领、地下通道 500 层与糖果工厂四大终局实测，排出彩虹/单色能量方块的最高性价比投资顺位。',
    stepsNote: '用彩虹方块洗出「图鉴推荐主攻 +10.0% / 嫌弃废攻 -20.0%」即得起步收益；红方块（辣·物攻）与蓝方块（涩·特攻）互不抢库存，可按各自池内顺位放心投喂。'
  },
  legendTop,
  nonLegendTop
};

const outPath = path.join(DATA_DIR, 'taste-priority.json');
fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`✓ 已生成 ${outPath} (${kb} KB) [v${out.gameVersion} / ${out.build}]`);
console.log('  传说 Top 5:', legendTop.slice(0, 5).map((x) => `${x.nameZh}(${x.flavorMain.slice(0, 1)}·${x.score})`).join(' / '));
console.log('  非传说 Top 5:', nonLegendTop.slice(0, 5).map((x) => `${x.nameZh}(${x.flavorMain.slice(0, 1)}·${x.score})`).join(' / '));
