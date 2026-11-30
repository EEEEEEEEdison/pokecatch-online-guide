import fs from 'node:fs';
import path from 'node:path';

/**
 * 从 candy-factory.json 动态聚合每只宝可梦的糖果工厂出场频次：
 * - baseHits: 50 层低保通用队出场数（0~3）
 * - highLegHits / highNonLegHits: 18 属性冲层队（含传说 / 纯非传说）出场数
 * - highTypeCount: 18 属性冲层去重属性数（0~18）
 * - highTotalHits: 冲层总出场队次
 */
export function loadCandyFactoryUsage(dataDir) {
  const cfPath = path.join(dataDir, 'candy-factory.json');
  const cfData = JSON.parse(fs.readFileSync(cfPath, 'utf8'));

  const rawMap = new Map();
  const touch = (id) => {
    let entry = rawMap.get(id);
    if (!entry) {
      entry = {
        id,
        baseHits: 0,
        highLegHits: 0,
        highNonLegHits: 0,
        highTypes: new Set()
      };
      rawMap.set(id, entry);
    }
    return entry;
  };

  for (const bt of cfData.baselineTeams || []) {
    for (const id of bt.ids || []) {
      touch(id).baseHits++;
    }
  }

  for (const tp of cfData.types || []) {
    for (const id of tp.legendTeam?.ids || []) {
      const entry = touch(id);
      entry.highLegHits++;
      entry.highTypes.add(tp.type);
    }
    for (const id of tp.nonLegendTeam?.ids || []) {
      const entry = touch(id);
      entry.highNonLegHits++;
      entry.highTypes.add(tp.type);
    }
  }

  const usageMap = new Map();
  for (const [id, entry] of rawMap.entries()) {
    const highTypeCount = entry.highTypes.size;
    const highTotalHits = entry.highLegHits + entry.highNonLegHits;
    const isCore = entry.baseHits >= 1 || highTotalHits >= 3;

    let sceneLabel = null;
    if (entry.baseHits > 0 && highTotalHits > 0) {
      sceneLabel = `糖果工厂低保 ${entry.baseHits}/3 + 冲层 ${highTotalHits} 次`;
    } else if (entry.baseHits > 0) {
      sceneLabel = `糖果工厂低保 ${entry.baseHits}/3 队`;
    } else if (highTotalHits >= 3) {
      sceneLabel = `糖果工厂冲层 ${highTotalHits} 次`;
    }

    usageMap.set(id, {
      id,
      baseHits: entry.baseHits,
      highLegHits: entry.highLegHits,
      highNonLegHits: entry.highNonLegHits,
      highTypeCount,
      highTotalHits,
      isCore,
      sceneLabel
    });
  }

  return usageMap;
}
