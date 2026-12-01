/**
 * 二维优先养成模型验证与对比脚本（支持任意全局 top = k，默认输出 k = 10 与 k = 20）
 * 读取 site/docs/.vitepress/data/endgame-top20.json，按已定稿模型输出：
 * - 异色优先（非传说，不计消耗，池内 0~100 归一）
 * - 口味优先（全图鉴，不计消耗）
 * - 进阶优先（全图鉴，产出 60 : 省时 40，省时按真实 100F+ 每日12次反比 minD/d×100 归一）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT, 'site/docs/.vitepress/data');

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/config.json'), 'utf8'));
const rawPx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/pokedex.json'), 'utf8'));
const fullPx = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'pokedex-full.json'), 'utf8'));
const rp = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'rank-priority.json'), 'utf8'));
const top20Data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'endgame-top20.json'), 'utf8'));

const rpTier = new Map();
for (const k of ['uncommon', 'rare', 'legend']) {
  for (const it of rp.pools[k].items) rpTier.set(it.id, it.gemTier);
}
const dexById = new Map(Object.values(rawPx).map((m) => [m.id, m]));
const fullById = new Map(fullPx.list.map((m) => [m.id, m]));
const isLegend = (id) => !!(dexById.get(id)?.legendary || dexById.get(id)?.mythical);
const nameOf = (id) => fullById.get(id)?.nameZh || dexById.get(id)?.nameZh || `#${id}`;

function inferTier(id) {
  if (rpTier.has(id)) return rpTier.get(id);
  const d = dexById.get(id);
  if (!d) return 1;
  if (d.legendary || d.mythical) return 3;
  if (d.captureRate <= 45 || d.bst >= 500) return 2;
  if (d.captureRate <= 120 || d.bst >= 450) return 1;
  return 0;
}

// 真实游戏 100F->135F 每日 12 次宝石攒齐天数（R0->R5 共 15 颗，含 18 系分流与 GEM_FUSE_TOP=2）
const GEM_PRICE = cfg.UNDERGROUND.GEM_PRICE; // [100, 170, 340, 1000]
function calcGemDays(id) {
  const t = inferTier(id);
  const nt = Math.min(2, Math.max(1, (fullById.get(id)?.types || dexById.get(id)?.types || [1]).length));
  const frac = nt / 18;
  const gemsPerDayAll = [2.353, 7.128, 7.543, 2.587];
  const match = gemsPerDayAll.map((g) => g * frac);
  let free = 0;
  if (t === 0) free = match[0];
  else if (t === 1) free = match[1] + match[0] / 3;
  else if (t === 2) free = match[2] + match[1] / 3 + match[0] / 9;
  else free = match[3];
  const shardsRate = (13.57 * 12) / GEM_PRICE[t];
  return 15 / (free + shardsRate);
}

function normMap(m) {
  let mx = 0;
  for (const v of m.values()) if (v > mx) mx = v;
  const out = new Map();
  for (const [k, v] of m) out.set(k, mx > 0 ? (v / mx) * 100 : 0);
  return out;
}

export function evaluateForK(k) {
  // 1) 精英挑战（25%）：场数 × 胜率(winRate/100)，按桶内 k 队平均
  const eliteRaw = new Map();
  for (const b of top20Data.elite) {
    const slice = b.top20.slice(0, k);
    const denom = Math.max(1, slice.length);
    for (const tm of slice) {
      const w = Math.max(0, Math.min(1, (tm.winRate ?? 100) / 100));
      for (const id of new Set(tm.ids)) eliteRaw.set(id, (eliteRaw.get(id) || 0) + w / denom);
    }
  }

  // 2) 宝可方块首领（25%）：终局按 R2 平均阶/层数归一化，资源按 R0 周方块归一
  const blocEndRaw = new Map();
  const blocResRaw = new Map();
  for (const b of top20Data.blocBoss) {
    const slice = b.top20.slice(0, k);
    const denom = Math.max(1, slice.length);
    const maxStep = Math.max(1, ...slice.map((t) => t.r2AvgStep || t.r0AvgStep || 1));
    const maxGot = Math.max(1, ...slice.map((t) => t.r0WeeklyGot || 0));
    for (const tm of slice) {
      const eNorm = (tm.r2AvgStep || tm.r0AvgStep || 1) / maxStep;
      const rNorm = (tm.r0WeeklyGot || 0) / maxGot;
      for (const id of new Set(tm.ids)) {
        blocEndRaw.set(id, (blocEndRaw.get(id) || 0) + eNorm / denom);
        blocResRaw.set(id, (blocResRaw.get(id) || 0) + rNorm / denom);
      }
    }
  }

  // 3) 糖果工厂（25%）：终局按 12 日 R2 平均层数归一化，资源按 12 日 R0 总经验归一
  const cfEndRaw = new Map();
  const cfResRaw = new Map();
  for (const t of top20Data.candyFactory) {
    const slice = t.top20.slice(0, k);
    const denom = Math.max(1, slice.length);
    const maxFloor = Math.max(1, ...slice.map((x) => x.r2Avg || 0));
    const maxXp = Math.max(1, ...slice.map((x) => x.r0TotalXp || 0));
    for (const tm of slice) {
      const eNorm = (tm.r2Avg || 0) / maxFloor;
      const rNorm = (tm.r0TotalXp || 0) / maxXp;
      for (const id of new Set(tm.ids)) {
        cfEndRaw.set(id, (cfEndRaw.get(id) || 0) + eNorm / denom);
        cfResRaw.set(id, (cfResRaw.get(id) || 0) + rNorm / denom);
      }
    }
  }

  // 4) 地下通道（25%）：终局按 15 局样本平均层数归一化，资源按碎片等值归一
  const ugEndRaw = new Map();
  const ugResRaw = new Map();
  for (const th of top20Data.underground) {
    const slice = th.top20.slice(0, k);
    const denom = Math.max(1, slice.length);
    const maxFloor = Math.max(1, ...slice.map((x) => x.avgFloor || 0));
    const maxShard = Math.max(1, ...slice.map((x) => x.shardEq || 0));
    for (const plan of slice) {
      const eNorm = (plan.avgFloor || 0) / maxFloor;
      const rNorm = (plan.shardEq || 0) / maxShard;
      for (const id of new Set(plan.ids)) {
        ugEndRaw.set(id, (ugEndRaw.get(id) || 0) + eNorm / denom);
        ugResRaw.set(id, (ugResRaw.get(id) || 0) + rNorm / denom);
      }
    }
  }

  const allIds = new Set([...eliteRaw.keys(), ...blocEndRaw.keys(), ...cfEndRaw.keys(), ...ugEndRaw.keys()]);
  const nE = normMap(eliteRaw);
  const nB = normMap(blocEndRaw);
  const nC = normMap(cfEndRaw);
  const nU = normMap(ugEndRaw);
  const nBR = normMap(blocResRaw);
  const nCR = normMap(cfResRaw);
  const nUR = normMap(ugResRaw);

  const endPre = new Map();
  const genPre = new Map();
  for (const id of allIds) {
    endPre.set(id, 0.25 * ((nE.get(id) || 0) + (nB.get(id) || 0) + (nC.get(id) || 0) + (nU.get(id) || 0)));
    genPre.set(id, ((nBR.get(id) || 0) + (nCR.get(id) || 0) + (nUR.get(id) || 0)) / 3);
  }
  const endScore = normMap(endPre);
  const genScore = normMap(genPre);

  // 1. 异色优先（非传说，池内重拉 0~100）
  const sEndPre = new Map();
  const sGenPre = new Map();
  for (const id of allIds) {
    if (isLegend(id)) continue;
    sEndPre.set(id, endPre.get(id));
    sGenPre.set(id, genPre.get(id));
  }
  const sEnd = normMap(sEndPre);
  const sRes = normMap(sGenPre);
  const shiny = [...sEndPre.keys()].map((id) => ({
    id,
    name: nameOf(id),
    end: sEnd.get(id),
    res: sRes.get(id),
    combo: 0.5 * (sEnd.get(id) + sRes.get(id))
  }));

  // 2. 口味优先（全图鉴，不计消耗）
  const taste = [...allIds].map((id) => ({
    id,
    name: nameOf(id),
    end: endScore.get(id),
    res: genScore.get(id),
    combo: 0.5 * (endScore.get(id) + genScore.get(id))
  }));

  // 3. 进阶优先（全图鉴，产出 60 : 省时 40，省时 minD/d*100）
  const daysMap = new Map([...allIds].map((id) => [id, calcGemDays(id)]));
  const minD = Math.min(...daysMap.values());
  const costMap = new Map([...allIds].map((id) => [id, (minD / daysMap.get(id)) * 100]));
  const rankResPre = new Map([...allIds].map((id) => [id, 0.6 * genScore.get(id) + 0.4 * costMap.get(id)]));
  const rankRes = normMap(rankResPre);
  const rank = [...allIds].map((id) => ({
    id,
    name: nameOf(id),
    tier: inferTier(id),
    days: daysMap.get(id),
    gen: genScore.get(id),
    cost: costMap.get(id),
    end: endScore.get(id),
    res: rankRes.get(id),
    combo: 0.5 * (endScore.get(id) + rankRes.get(id))
  }));

  return { shiny, taste, rank, activeCount: allIds.size };
}

for (const k of [10, 20]) {
  const res = evaluateForK(k);
  console.log(`\n==================== TOP_K = ${k} (活跃池 ${res.activeCount} 只) ====================`);
  for (const [sysName, rows, extra] of [
    ['异色优先', res.shiny, false],
    ['口味优先', res.taste, false],
    ['进阶优先', res.rank, true]
  ]) {
    console.log(`\n--- ${sysName} (top = ${k}) ---`);
    for (const [vName, key] of [
      ['二维综合', 'combo'],
      ['只看终局', 'end'],
      ['只看资源', 'res']
    ]) {
      const top = [...rows].sort((a, b) => b[key] - a[key]).slice(0, k);
      console.log(
        `  ${vName}: ` +
          top
            .map((r, i) =>
              extra
                ? `#${i + 1} ${r.name}[T${r.tier}](综${Math.round(r.combo)}/终${Math.round(r.end)}/资${Math.round(r.res)}[产${Math.round(r.gen)}·省${Math.round(r.cost)}])`
                : `#${i + 1} ${r.name}(综${Math.round(r.combo)}/终${Math.round(r.end)}/资${Math.round(r.res)})`
            )
            .join(' | ')
      );
    }
  }
}
