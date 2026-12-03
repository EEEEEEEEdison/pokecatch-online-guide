import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ELITE_TRIALS,
  TASTE_PCT_LABELS,
  UNLOCK_MIN_WINS,
  candyPerPair,
  gates,
  startingForms,
  tastePair
} from '../../sim/analyzers/growth-rules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(SITE_DIR, '..');
const V4_DIR = path.join(ROOT_DIR, 'data', 'rankings', 'marginal-v4');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');

const BASELINE_PATH = path.join(V4_DIR, 'baseline-detail.json');
const TIMELINE_PATH = path.join(V4_DIR, 'parallel-timeline.json');
const POKEDEX_PATH = path.join(DATA_DIR, 'pokedex-full.json');
const GATES_PATH = path.join(DATA_DIR, 'growth-gates.json');
const SNOWBALL_PATH = path.join(DATA_DIR, 'snowball.json');
const OUT_PATH = path.join(DATA_DIR, 'growth-route.json');

const UG_THEME_META = {
  flooded: { zh: '浸水暗道', en: 'Flooded Cavern' },
  volcanic: { zh: '熔岩洞窟', en: 'Volcanic Cavern' },
  crystal: { zh: '水晶洞窟', en: 'Crystal Cavern' },
  dark: { zh: '幽暗洞穴', en: 'Dark Cavern' },
  ancient: { zh: '太古遗迹', en: 'Ancient Ruins' },
  galleries: { zh: '晶壁回廊', en: 'Gem Galleries' }
};

function optionGapScore(builds, stateMap) {
  let score = 0;
  for (const b of builds) {
    const cur = stateMap.get(b.id) || { r: 0, t: 0 };
    if (cur.r < b.r) {
      for (let rk = cur.r; rk < b.r; rk++) score += (rk + 1) * 10;
    }
    if (cur.t === 0 && b.t > 0) score += 25;
    if (b.t > Math.max(1, cur.t)) score += (b.t - Math.max(1, cur.t)) * 4;
  }
  return score;
}

function main() {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const timeline = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf8'));
  const pokedex = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8')).list;
  const gateData = JSON.parse(fs.readFileSync(GATES_PATH, 'utf8'));

  const byNameZh = new Map(pokedex.map((p) => [p.nameZh, p.id]));
  const byId = new Map(pokedex.map((p) => [p.id, p]));

  if (timeline.weeks.length < 1 || timeline.assumptions.candyPerOpen !== candyPerPair) {
    throw Error('Complete the current simulation before generating the guide.');
  }
  if (!startingForms.every((id) => timeline.assumptions.startingForms?.includes(id))) {
    throw Error('Recompute the route with the starting forms already available.');
  }

  const enrichNames = (names) => names.map((n) => ({ id: byNameZh.get(n) || 0, nameZh: n }));

  // 1. 开局三大资源玩法完整初始 6 人阵容与基准数据
  const ugDetails = [...baseline.ugDetails]
    .sort((a, b) => b.dailyShards - a.dailyShards)
    .map((u) => ({
      theme: u.theme,
      themeZh: UG_THEME_META[u.theme]?.zh || u.theme,
      themeEn: UG_THEME_META[u.theme]?.en || u.theme,
      startFloor: u.startFloor,
      avgClearedFloors: u.avgClearedFloors,
      dailyShards: u.dailyShards,
      team: enrichNames(u.team)
    }));

  const candyDetails = [...baseline.candyDetails]
    .sort((a, b) => b.avgFloors - a.avgFloors)
    .map((c) => ({
      type: c.type,
      avgFloors: c.avgFloors,
      dailyXp: c.dailyXp,
      team: enrichNames(c.team)
    }));

  const blocDetails = [...baseline.blocDetails]
    .sort((a, b) => b.weekdayR5Pct - a.weekdayR5Pct || b.weekdayAvgStep - a.weekdayAvgStep)
    .map((b) => ({
      bossId: b.bossId,
      nameZh: b.name,
      weekdayAvgStep: b.weekdayAvgStep,
      weekdayR5Pct: b.weekdayR5Pct,
      weekendR5Pct: b.weekendR5Pct,
      avgCubesPerDay: b.avgCubesPerDay,
      avgRainbowPerDay: b.avgRainbowPerDay,
      status: b.weekdayR5Pct >= 80 ? 'steady' : b.weekdayR5Pct > 0 ? 'partial' : b.weekdayAvgStep >= 6.9 ? 'stuck7' : 'stuck6',
      team: enrichNames(b.team)
    }));

  // 2. 构建 5 条资源轨道（含经验·对战塔练级线 `exp`，允许不跨里程碑/解锁的相邻同宠步骤合并）
  const rawEvents = timeline.events;
  const finalStates = new Map();
  const trackLists = { gem: [], rainbow: [], spicy: [], dry: [], exp: [] };
  let lastActionRef = null;
  let lastEvent = null;
  let lastClear = null;
  const clears = [];
  const towerMilestoneRecords = new Map();
  let milestoneNumber = 0;

  // 逐节点同步累计 5 项实时 KPI（与仿真周结算对齐，含对战塔与 BP 折算）
  const weeksByNum = new Map((timeline.weeks || []).map((w) => [w.week, w]));
  let cumUgWeekly = timeline.baseline.weeklyShards;
  let cumCandyWeekly = timeline.baseline.weeklyXp;
  let cumBlocWeekly = timeline.baseline.weeklyCubesTotal;
  let curRainbowDaily = timeline.baseline.dailyRates?.candyPerDay ?? baseline.blocAvgDailyRainbow;
  let curSteadyR5 = timeline.baseline.r5BossesCount ?? baseline.blocSteadyR5Count;
  let curTowerAvgFloor = timeline.baseline.towerAvgFloor ?? 0;
  let curTowerWeeklyBp = timeline.baseline.towerWeeklyBp ?? 0;
  let curTowerEggs = timeline.baseline.towerEggs ?? 0;
  let curBpWeeklyCubes = timeline.baseline.bpWeeklyCubes ?? 0;
  let curBpWeeklyCandy = timeline.baseline.bpWeeklyCandy ?? 0;
  let settledWeek = 0;

  const stampKpi = (node) => {
    if (!node) return;
    node.kpi = {
      ugDailyShards: Math.round(cumUgWeekly / 7),
      candyDailyXp: Math.round(cumCandyWeekly / 7),
      blocDailyCubes: Math.round((cumBlocWeekly / 7) * 10) / 10,
      blocDailyRainbow: Math.round(curRainbowDaily * 100) / 100,
      blocSteadyR5Count: curSteadyR5,
      towerAvgFloor: curTowerAvgFloor,
      towerWeeklyBp: curTowerWeeklyBp,
      towerEggs: curTowerEggs,
      bpWeeklyCubes: curBpWeeklyCubes,
      bpWeeklyCandy: curBpWeeklyCandy
    };
  };

  for (const [eventIndex, ev] of rawEvents.entries()) {
    const evWeek = ev.week || 1;
    while (settledWeek < evWeek - 1) {
      settledWeek++;
      const wk = weeksByNum.get(settledWeek);
      if (wk) {
        cumUgWeekly = wk.weeklyShards;
        cumCandyWeekly = wk.weeklyXp;
        cumBlocWeekly = wk.weeklyCubesTotal;
        if (wk.dailyRates?.candyPerDay != null) curRainbowDaily = wk.dailyRates.candyPerDay;
        if (wk.r5BossesCount != null) curSteadyR5 = wk.r5BossesCount;
        if (wk.towerAvgFloor != null) curTowerAvgFloor = wk.towerAvgFloor;
        if (wk.towerWeeklyBp != null) curTowerWeeklyBp = wk.towerWeeklyBp;
        if (wk.towerEggs != null) curTowerEggs = wk.towerEggs;
        if (wk.bpWeeklyCubes != null) curBpWeeklyCubes = wk.bpWeeklyCubes;
        if (wk.bpWeeklyCandy != null) curBpWeeklyCandy = wk.bpWeeklyCandy;
      }
    }
    if (ev.dw) {
      cumUgWeekly += ev.dw.ug || 0;
      cumCandyWeekly += ev.dw.candy || 0;
      cumBlocWeekly += ev.dw.bloc || 0;
    }
    const nextTrack = rawEvents[eventIndex + 1]?.track;
    const triggersReward = nextTrack === 'milestone_bloc_r5' || nextTrack === 'unlock' || nextTrack === 'milestone_tower';

    if (ev.track === 'gem') {
      finalStates.set(ev.id, { r: ev.toRank, t: finalStates.get(ev.id)?.t || 0 });
      const prev = trackLists.gem[trackLists.gem.length - 1];
      const [fromLbl, toLbl] = ev.actionLabel.split('→');
      let gemRef = null;
      if (prev && prev.id === ev.id && !triggersReward && !prev.milestones.length && !prev.clears.length) {
        prev.toLabel = toLbl;
        prev.toRank = ev.toRank;
        prev.endDay = ev.day;
        prev.stepCount++;
        if (ev.relevelCost) {
          prev.relevelCost = {
            expM: Math.round(((prev.relevelCost?.expM || 0) + ev.relevelCost.expM) * 10) / 10,
            rareCandies: (prev.relevelCost?.rareCandies || 0) + ev.relevelCost.rareCandies
          };
        }
        gemRef = prev;
        lastActionRef = prev;
        // 同步更新对应的进阶重练经验线节点（若紧邻同宠合并）
        const prevExp = trackLists.exp.find((x) => x.afterGemUid === prev.uid);
        if (prevExp && ev.relevelCost) {
          prevExp.targetRank = ev.toRank;
          prevExp.rankLabel = prev.fromRank + 1 === ev.toRank ? `R${ev.toRank}` : `R${prev.fromRank + 1}~R${ev.toRank}`;
          prevExp.expCostM = prev.relevelCost.expM;
          prevExp.rareCandies = prev.relevelCost.rareCandies;
          prevExp.endDay = ev.day;
        }
      } else {
        const node = {
          uid: `gem_${trackLists.gem.length + 1}`,
          track: 'gem',
          seq: trackLists.gem.length + 1,
          id: ev.id,
          nameZh: ev.name,
          fromLabel: fromLbl,
          toLabel: toLbl,
          fromRank: ev.fromRank,
          toRank: ev.toRank,
          relevelCost: ev.relevelCost || null,
          startDay: ev.day,
          endDay: ev.day,
          stepCount: 1,
          milestones: [],
          clears: [],
          eliteUses: []
        };
        trackLists.gem.push(node);
        gemRef = node;
        lastActionRef = node;
        // 同步在经验线上显式写出“升阶后 Lv.5→Lv.100 重练”卡片，因果列严格位于对应 gem 节点右侧
        if (ev.relevelCost) {
          const relevelNode = {
            uid: `exp_${trackLists.exp.length + 1}`,
            track: 'exp',
            expKind: 'rank_relevel',
            afterGemUid: node.uid,
            targetRank: ev.toRank,
            rankLabel: `R${ev.toRank}`,
            seq: trackLists.exp.length + 1,
            id: ev.id,
            nameZh: ev.name,
            fromLabel: 'Lv.5',
            toLabel: 'Lv.100',
            expCostM: ev.relevelCost.expM,
            rareCandies: ev.relevelCost.rareCandies,
            startDay: ev.day,
            endDay: ev.day,
            order: eventIndex + 0.5,
            stepCount: 1,
            benefits: { relevel: 1 },
            milestones: [],
            clears: [],
            eliteUses: []
          };
          stampKpi(relevelNode);
          trackLists.exp.push(relevelNode);
        }
      }
    } else if (ev.track === 'exp') {
      const node = {
        uid: `exp_${trackLists.exp.length + 1}`,
        track: 'exp',
        expKind: 'tower_level',
        seq: trackLists.exp.length + 1,
        id: ev.id,
        nameZh: ev.name,
        fromLabel: ev.fromLabel || 'Lv.1',
        toLabel: ev.toLabel || 'Lv.100',
        expCostM: ev.expCostM ?? null,
        rareCandies: ev.rareCandies ?? 0,
        startDay: ev.day,
        endDay: ev.day,
        stepCount: 1,
        benefits: { tower: 1 },
        milestones: [],
        clears: [],
        eliteUses: []
      };
      trackLists.exp.push(node);
      lastActionRef = node;
    } else if (ev.track === 'milestone_tower') {
      curTowerAvgFloor = ev.avgFloor ?? curTowerAvgFloor;
      curTowerWeeklyBp = ev.weeklyBp ?? curTowerWeeklyBp;
      curTowerEggs = ev.eggs ?? curTowerEggs;
      if (!towerMilestoneRecords.has(ev.floor)) {
        towerMilestoneRecords.set(ev.floor, {
          floor: ev.floor,
          achieved: true,
          opening: false,
          atUid: lastActionRef?.uid ?? null,
          avgFloor: ev.avgFloor,
          weeklyBp: ev.weeklyBp,
          eggs: ev.eggs,
          boxCount: ev.boxCount
        });
      }
    } else if (ev.track === 'taste' && ev.kind === 'open') {
      finalStates.set(ev.id, { r: finalStates.get(ev.id)?.r || 0, t: 1 });
      const node = {
        uid: `rainbow_${trackLists.rainbow.length + 1}`,
        track: 'rainbow',
        seq: trackLists.rainbow.length + 1,
        id: ev.id,
        nameZh: ev.name,
        main: ev.main,
        fromLabel: '无口味',
        toLabel: '+10.0%',
        startDay: ev.day,
        endDay: ev.day,
        stepCount: 1,
        milestones: [],
        clears: [],
        eliteUses: []
      };
      trackLists.rainbow.push(node);
      lastActionRef = node;
    } else if (ev.track === 'taste' && ev.kind === 'feed') {
      const tr = ev.main === 'atk' ? 'spicy' : 'dry';
      const [fromLbl, toLbl] = ev.actionLabel.split('→');
      const toLv = TASTE_PCT_LABELS.indexOf(toLbl);
      if (toLv >= 0) finalStates.set(ev.id, { r: finalStates.get(ev.id)?.r || 0, t: toLv });
      const list = trackLists[tr];
      const prev = list[list.length - 1];
      if (prev && prev.id === ev.id && !triggersReward && !prev.milestones.length && !prev.clears.length) {
        prev.toLabel = toLbl;
        prev.endDay = ev.day;
        prev.stepCount++;
        lastActionRef = prev;
      } else {
        const node = {
          uid: `${tr}_${list.length + 1}`,
          track: tr,
          seq: list.length + 1,
          id: ev.id,
          nameZh: ev.name,
          main: ev.main,
          fromLabel: fromLbl,
          toLabel: toLbl,
          startDay: ev.day,
          endDay: ev.day,
          stepCount: 1,
          milestones: [],
          clears: [],
          eliteUses: []
        };
        list.push(node);
        lastActionRef = node;
      }
    } else if (ev.track === 'milestone_bloc_r5' && lastActionRef) {
      curSteadyR5++;
      if (ev.newCandyPerDay != null) curRainbowDaily = ev.newCandyPerDay;
      lastActionRef.milestones.push({
        type: 'bloc_r5',
        number: ++milestoneNumber,
        bossId: ev.bossId,
        nameZh: ev.name,
        action: lastEvent?.actionLabel,
        triggerForm: lastClear
      });
    } else if (ev.track === 'unlock') {
      const opening = !lastActionRef;
      lastClear = ev.id;
      const gate = gates.find((entry) => entry.id === ev.id);
      const nextGate = gates.find((entry) => entry.foeId === gate.foeId && entry.tier === gate.tier + 1);
      clears.push({
        id: ev.id,
        number: opening ? null : ++milestoneNumber,
        opening,
        after: lastActionRef?.uid ?? null,
        optionId: ev.optionId ?? null,
        squads: ev.squads || [],
        squadChanges: ev.squadChanges || [],
        gains: ev.dw,
        prerequisiteFor: nextGate?.id ?? null,
        wins: ev.wins,
        trials: ev.trials,
        winRate: Number(((100 * ev.wins) / ev.trials).toFixed(1)),
        builds: ev.builds
      });
      if (lastActionRef) lastActionRef.clears.push(ev.id);
    }

    if (ev.kind && lastActionRef) {
      lastEvent = ev;
      lastClear = null;
      lastActionRef.order ??= eventIndex;
      const benefits = (lastActionRef.benefits ??= {});
      for (const [mode, amount] of Object.entries(ev.dw || {})) {
        benefits[mode] = (benefits[mode] || 0) + amount;
      }
    }
    stampKpi(lastActionRef);
  }

  // 用最终结算周数据同步最后一个节点的实时 KPI（保证对战塔终态与 BP 折算准确）
  const finalSettledWeek = (timeline.weeks || []).at(-1);
  if (finalSettledWeek && lastActionRef) {
    cumUgWeekly = finalSettledWeek.weeklyShards;
    cumCandyWeekly = finalSettledWeek.weeklyXp;
    cumBlocWeekly = finalSettledWeek.weeklyCubesTotal;
    if (finalSettledWeek.dailyRates?.candyPerDay != null) curRainbowDaily = finalSettledWeek.dailyRates.candyPerDay;
    if (finalSettledWeek.r5BossesCount != null) curSteadyR5 = finalSettledWeek.r5BossesCount;
    if (finalSettledWeek.towerAvgFloor != null) curTowerAvgFloor = finalSettledWeek.towerAvgFloor;
    if (finalSettledWeek.towerWeeklyBp != null) curTowerWeeklyBp = finalSettledWeek.towerWeeklyBp;
    if (finalSettledWeek.towerEggs != null) curTowerEggs = finalSettledWeek.towerEggs;
    if (finalSettledWeek.bpWeeklyCubes != null) curBpWeeklyCubes = finalSettledWeek.bpWeeklyCubes;
    if (finalSettledWeek.bpWeeklyCandy != null) curBpWeeklyCandy = finalSettledWeek.bpWeeklyCandy;
    stampKpi(lastActionRef);
  }

  // 合并完成后再统一回标各节点对应的 eliteUses，避免拆碎相邻合并
  const allNodes = [
    ...trackLists.gem,
    ...trackLists.rainbow,
    ...trackLists.spicy,
    ...trackLists.dry,
    ...trackLists.exp
  ].sort((a, b) => a.order - b.order);

  const byUid = new Map(allNodes.map((n) => [n.uid, n]));
  for (const clear of clears) {
    const clearOrder = clear.after ? (byUid.get(clear.after)?.order ?? Infinity) : -1;
    for (const node of allNodes) {
      if (node.order > clearOrder) continue;
      if (node.track === 'exp') continue;
      const build = (clear.builds || []).find((m) => m.id === node.id);
      if (!build) continue;
      const trained =
        node.track === 'gem'
          ? build.r >= (node.fromRank + 1)
          : build.t >= Math.max(1, TASTE_PCT_LABELS.indexOf(node.toLabel));
      if (trained && !node.eliteUses.includes(clear.id)) {
        node.eliteUses.push(clear.id);
      }
    }
  }

  // 3. 紧凑空间列分配（去时间化、按宝石轨真实时间进度对齐，严格保证四条因果不变量）：
  // (a) 每条轨道内部列号严格递增 (>= prevCol + 1)
  // (b) 单色喂味节点严格在同宝可梦彩虹开味节点右侧 (>= openCol + 1)
  // (c) 解锁形态的养成节点严格在其解锁触发节点右侧 (>= clearAfterCol + 1)
  // (d) 里程碑与解锁触发节点列号按发生先后严格递增 (>= lastMilestoneCol + 1)
  const gemCount = Math.max(1, trackLists.gem.length);
  const gemColAtDay = (day) => {
    let c = 1;
    for (let i = 0; i < trackLists.gem.length; i++) {
      if (trackLists.gem[i].startDay <= day + 1e-6) c = i + 1;
      else break;
    }
    return c;
  };

  const openColById = new Map();
  const lastColByTrack = { gem: 0, rainbow: 0, spicy: 0, dry: 0, exp: 0 };
  let lastMilestoneCol = 0;

  for (const n of allNodes) {
    const approxCol = Math.max(1, Math.min(gemCount, gemColAtDay(n.startDay)));
    let col = Math.max(lastColByTrack[n.track] + 1, n.track === 'gem' ? lastColByTrack.gem + 1 : approxCol);
    if (n.milestones.length > 0 || n.clears.length > 0) {
      col = Math.max(col, lastMilestoneCol + 1);
    }
    if (gates.some((gate) => gate.id === n.id) && !startingForms.includes(n.id)) {
      const clear = clears.find((entry) => entry.id === n.id);
      if (!clear) throw Error(`Training locked form ${n.id}`);
      if (clear.after) col = Math.max(col, byUid.get(clear.after).col + 1);
    }
    if (n.track === 'spicy' || n.track === 'dry') {
      const openCol = openColById.get(n.id);
      if (openCol != null) col = Math.max(col, openCol + 1);
    }
    if (n.track === 'exp' && n.afterGemUid) {
      const gemCol = byUid.get(n.afterGemUid)?.col;
      if (gemCol != null) col = Math.max(col, gemCol + 1);
    }
    n.col = col;
    lastColByTrack[n.track] = col;
    if (n.track === 'rainbow') openColById.set(n.id, col);
    if (n.milestones.length > 0 || n.clears.length > 0) lastMilestoneCol = col;
  }

  // 紧缩完全无节点的空白列，进一步收紧横轴宽度
  const usedCols = [...new Set(allNodes.map((n) => n.col))].sort((a, b) => a - b);
  const colRemap = new Map(usedCols.map((c, idx) => [c, idx + 1]));
  for (const n of allNodes) n.col = colRemap.get(n.col);
  for (const [id, c] of openColById.entries()) openColById.set(id, colRemap.get(c));

  const totalCols = Math.max(1, ...allNodes.map((n) => n.col));

  // 严格校验三大因果不变量
  for (const trKey of ['gem', 'rainbow', 'spicy', 'dry', 'exp']) {
    let prev = 0;
    for (const n of trackLists[trKey]) {
      if (n.col <= prev) throw Error(`Track ${trKey} non-monotonic col at ${n.uid}`);
      prev = n.col;
    }
  }
  for (const n of [...trackLists.spicy, ...trackLists.dry]) {
    const oc = openColById.get(n.id);
    if (oc == null || n.col <= oc) {
      throw new Error(`Invariant failed for ${n.nameZh}: feed col=${n.col}, open col=${oc}`);
    }
  }

  // 里程碑索引
  const milestones = [];
  for (const n of allNodes) {
    for (const m of n.milestones) {
      milestones.push({
        number: m.number,
        uid: n.uid,
        track: n.track,
        col: n.col,
        triggerId: n.id,
        triggerNameZh: n.nameZh,
        triggerAction: m.action,
        triggerForm: m.triggerForm,
        bossId: m.bossId,
        bossNameZh: m.nameZh
      });
    }
  }

  // 4. 7 场精英解锁战与节点后副本阵容更新对照（Before → After）
  const gateEntries = gates
    .map((gate) => {
      const key = `${gate.foeId}/${gate.tier}`;
      const gInfo = gateData.gates[key];
      const cleared = clears.find((c) => c.id === gate.id);
      const isOpening = startingForms.includes(gate.id) || Boolean(cleared?.opening);

      // 若未在路线内自动解锁，从新版 growth-gates 推荐多阵容中选与路线终态缺口最小的那套方案！
      const recList = gInfo?.recommended || [];
      const backupList = gInfo?.lowRateBackups || [];
      let chosenOpt = null;
      if (cleared) {
        chosenOpt = {
          optionId: cleared.optionId,
          builds: cleared.builds,
          wins: cleared.wins,
          trials: cleared.trials,
          winRate: cleared.winRate
        };
      } else if (recList.length) {
        const refStates = isOpening ? new Map() : finalStates;
        chosenOpt = recList
          .slice()
          .sort((a, b) => optionGapScore(a.builds, refStates) - optionGapScore(b.builds, refStates) || b.wins - a.wins)[0];
      } else {
        chosenOpt = backupList[0];
      }

      const tierLabel = ['', 'I', 'II', 'III', 'IV'][gate.tier];
      const foe = byId.get(gate.foeId);
      const formInfo = byId.get(gate.id);

      const members = (chosenOpt?.builds || []).map((b) => {
        const cur = finalStates.get(b.id) || { r: 0, t: 0 };
        const monInfo = byId.get(b.id);
        const ready = isOpening || Boolean(cleared) || (cur.r >= b.r && cur.t >= b.t);
        const missingParts = [];
        if (!ready && cur.r < b.r) missingParts.push(`R${cur.r}→R${b.r}`);
        if (!ready && cur.t < b.t) {
          missingParts.push(cur.t === 0 ? `开味→${TASTE_PCT_LABELS[b.t]}` : `${TASTE_PCT_LABELS[cur.t]}→${TASTE_PCT_LABELS[b.t]}`);
        }
        return {
          id: b.id,
          nameZh: monInfo?.nameZh || String(b.id),
          curRank: cur.r,
          reqRank: b.r,
          curTastePct: TASTE_PCT_LABELS[cur.t],
          reqTastePct: TASTE_PCT_LABELS[b.t],
          pair: tastePair(b.id, byId),
          ready,
          missingText: missingParts.join(' · ')
        };
      });

      const wins = chosenOpt?.wins ?? 0;
      const trials = chosenOpt?.trials ?? ELITE_TRIALS;
      const winRate = Number(((100 * wins) / Math.max(1, trials)).toFixed(1));

      return {
        id: gate.id,
        foeId: gate.foeId,
        tier: gate.tier,
        prerequisiteFormId: gate.prereqId ?? null,
        nameZh: formInfo?.nameZh || String(gate.id),
        bossZh: `精英 ${tierLabel} ${foe.nameZh}`,
        bossEn: `Elite ${tierLabel} ${foe.nameEn}`,
        unlocked: isOpening || Boolean(cleared),
        opening: isOpening,
        checkpointNumber: cleared?.number ?? null,
        afterUid: cleared?.after ?? null,
        optionId: chosenOpt?.optionId ?? null,
        wins,
        trials,
        winRate,
        isLowRateBackup: wins < UNLOCK_MIN_WINS,
        readyCount: members.filter((m) => m.ready).length,
        totalMembers: members.length,
        members,
        lowRateBackups: backupList.map((opt) => ({
          optionId: opt.optionId,
          wins: opt.wins,
          trials: opt.trials,
          winRate: opt.winRate,
          costSummary: opt.costSummary,
          ids: opt.ids,
          builds: opt.builds.map((b) => ({ id: b.id, r: b.r, t: b.t }))
        })),
        squads: cleared?.squads ?? [],
        dungeonChanges: cleared?.squadChanges ?? []
      };
    })
    .sort(
      (left, right) =>
        Number(right.opening) - Number(left.opening) ||
        Number(right.unlocked) - Number(left.unlocked) ||
        (left.checkpointNumber ?? 999) - (right.checkpointNumber ?? 999) ||
        right.readyCount - left.readyCount ||
        left.tier - right.tier
    );

  // 5. 构造方案 B 节点 0 前 Lv.100 必备名单（常规 84 + 上阵传说 37 + 从零神兽满级板凳 17）
  const snowball = JSON.parse(fs.readFileSync(SNOWBALL_PATH, 'utf8'));
  const prereqModes = new Map();
  const addPrereq = (id, mode) => {
    if (!id) return;
    if (!prereqModes.has(id)) prereqModes.set(id, new Set());
    prereqModes.get(id).add(mode);
  };
  for (const u of ugDetails) for (const m of u.team) addPrereq(m.id, 'ug');
  for (const c of candyDetails) for (const m of c.team) addPrereq(m.id, 'candy');
  for (const b of blocDetails) for (const m of b.team) addPrereq(m.id, 'bloc');
  for (const g of gateEntries) {
    if (g.opening) {
      for (const m of g.members || []) addPrereq(m.id, 'open');
    }
  }
  const regularIds = [];
  const legendIds = [];
  const modeOrder = ['ug', 'candy', 'bloc', 'open'];
  for (const [id, mSet] of prereqModes.entries()) {
    const p = byId.get(id);
    const isLeg = p?.catchKind === 'legend' || p?.cat === 'legendary' || p?.cat === 'mythical';
    const entry = {
      id,
      nameZh: p?.nameZh || String(id),
      modes: modeOrder.filter((k) => mSet.has(k))
    };
    if (isLeg) legendIds.push(entry);
    else regularIds.push(entry);
  }
  const sortPrereq = (a, b) =>
    b.modes.length - a.modes.length ||
    (byId.get(b.id)?.bst || 0) - (byId.get(a.id)?.bst || 0) ||
    a.id - b.id;
  regularIds.sort(sortPrereq);
  legendIds.sort(sortPrereq);

  const activePrereqSet = new Set([...regularIds.map((x) => x.id), ...legendIds.map((x) => x.id)]);
  const benchLegendSeen = new Set();
  const benchLegendIds = [];
  for (const st of snowball.mainSteps || []) {
    const id = st.foeId;
    if (!id || activePrereqSet.has(id) || benchLegendSeen.has(id)) continue;
    benchLegendSeen.add(id);
    const p = byId.get(id);
    benchLegendIds.push({ id, nameZh: p?.nameZh || String(id) });
  }
  benchLegendIds.sort((a, b) => (byId.get(b.id)?.bst || 0) - (byId.get(a.id)?.bst || 0) || a.id - b.id);

  const prerequisites = {
    totalCount: regularIds.length + legendIds.length,
    regularCount: regularIds.length,
    legendCount: legendIds.length,
    benchLegendCount: benchLegendIds.length,
    regularIds,
    legendIds,
    benchLegendIds
  };

  // 6. 对战塔 80F / 150F / 200F 里程碑汇总
  const lastWeek = (timeline.weeks || []).at(-1) || timeline.baseline;
  const towerMilestones = [80, 150, 200].map((fl) => {
    const openingAchieved = Boolean(timeline.baseline?.[`towerCleared${fl}`]);
    if (openingAchieved) {
      return {
        floor: fl,
        achieved: true,
        opening: true,
        atCol: 0,
        atUid: null,
        avgFloor: timeline.baseline.towerAvgFloor ?? fl,
        weeklyBp: timeline.baseline.towerWeeklyBp ?? 0,
        eggs: timeline.baseline.towerEggs ?? 1,
        boxCount: timeline.baseline.towerBoxCount ?? (prerequisites.totalCount + prerequisites.benchLegendCount)
      };
    }
    const rec = towerMilestoneRecords.get(fl);
    if (rec) {
      const node = rec.atUid ? byUid.get(rec.atUid) : null;
      return {
        floor: fl,
        achieved: true,
        opening: false,
        atCol: node?.col ?? totalCols,
        atUid: rec.atUid,
        avgFloor: rec.avgFloor,
        weeklyBp: rec.weeklyBp,
        eggs: rec.eggs,
        boxCount: rec.boxCount
      };
    }
    return {
      floor: fl,
      achieved: false,
      opening: false,
      atCol: null,
      atUid: null,
      avgFloor: lastWeek.towerAvgFloor ?? 0,
      weeklyBp: lastWeek.towerWeeklyBp ?? 0,
      eggs: lastWeek.towerEggs ?? 0,
      boxCount: lastWeek.towerBoxCount ?? (prerequisites.totalCount + prerequisites.benchLegendCount)
    };
  });

  const cleanNode = (n) => ({
    uid: n.uid,
    track: n.track,
    seq: n.seq,
    col: n.col,
    id: n.id,
    nameZh: n.nameZh,
    main: n.main || null,
    pair: tastePair(n.id, byId),
    benefits: Object.entries(n.benefits || {})
      .filter(([, total]) => total > 0)
      .map(([mode]) => mode),
    clears: n.clears,
    eliteUses: n.eliteUses,
    fromLabel: n.fromLabel,
    toLabel: n.toLabel,
    ...(n.expKind ? { expKind: n.expKind } : {}),
    ...(n.afterGemUid ? { afterGemUid: n.afterGemUid } : {}),
    ...(n.targetRank != null ? { targetRank: n.targetRank } : {}),
    ...(n.rankLabel ? { rankLabel: n.rankLabel } : {}),
    ...(n.relevelCost ? { relevelCost: n.relevelCost } : {}),
    ...(n.expCostM != null ? { expCostM: n.expCostM } : {}),
    ...(n.rareCandies != null ? { rareCandies: n.rareCandies } : {}),
    milestones: n.milestones,
    kpi: n.kpi || null
  });

  const payload = {
    schemaVersion: 3,
    gameVersion: gateData.gameVersion || 'v0.5.21',
    generatedAt: new Date().toISOString(),
    startingForms,
    prerequisites,
    clears,
    tastePairs: Object.fromEntries(pokedex.filter((mon) => mon.tasteRec).map((mon) => [mon.id, tastePair(mon.id, byId)])),
    baseline: {
      ugTotalDailyShards: baseline.ugTotalDailyShards,
      candyAvgDailyXp: baseline.candyAvgDailyXp,
      candyDailyRareCandies: timeline.baseline?.candyDailyRareCandies ?? 25,
      blocAvgDailyCubes: baseline.blocAvgDailyCubes,
      blocAvgDailyRainbow: baseline.blocAvgDailyRainbow,
      blocSteadyR5Count: baseline.blocSteadyR5Count,
      blocTotalCount: blocDetails.length,
      towerAvgFloor: timeline.baseline?.towerAvgFloor ?? 0,
      towerWeeklyBp: timeline.baseline?.towerWeeklyBp ?? 0,
      towerEggs: timeline.baseline?.towerEggs ?? 0,
      towerCleared80: Boolean(timeline.baseline?.towerCleared80),
      towerCleared150: Boolean(timeline.baseline?.towerCleared150),
      towerCleared200: Boolean(timeline.baseline?.towerCleared200),
      ugDetails,
      candyDetails,
      blocDetails
    },
    grid: {
      totalCols,
      counts: {
        gem: trackLists.gem.length,
        rainbow: trackLists.rainbow.length,
        spicy: trackLists.spicy.length,
        dry: trackLists.dry.length,
        exp: trackLists.exp.length
      },
      tracks: {
        gem: trackLists.gem.map(cleanNode),
        rainbow: trackLists.rainbow.map(cleanNode),
        spicy: trackLists.spicy.map(cleanNode),
        dry: trackLists.dry.map(cleanNode),
        exp: trackLists.exp.map(cleanNode)
      },
      milestones,
      towerMilestones
    },
    gates: gateEntries,
    eliteSprints: gateEntries
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `Generated growth-route.json (v3, ${payload.gameVersion}) -> totalCols=${totalCols}, gem=${trackLists.gem.length}, rainbow=${trackLists.rainbow.length}, spicy=${trackLists.spicy.length}, dry=${trackLists.dry.length}, exp=${trackLists.exp.length}, prereq=${prerequisites.regularCount}reg+${prerequisites.legendCount}leg+${prerequisites.benchLegendCount}bench, milestones=${milestones.length}, clears=${clears.length}`
  );
}

main();
