import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gates, startingForms, tastePair, candyPerPair } from '../../sim/analyzers/growth-rules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(SITE_DIR, '..');
const V4_DIR = path.join(ROOT_DIR, 'data', 'rankings', 'marginal-v4');
const DATA_DIR = path.join(SITE_DIR, 'docs', '.vitepress', 'data');

const BASELINE_PATH = path.join(V4_DIR, 'baseline-detail.json');
const TIMELINE_PATH = path.join(V4_DIR, 'parallel-timeline.json');
const POKEDEX_PATH = path.join(DATA_DIR, 'pokedex-full.json');
const OUT_PATH = path.join(DATA_DIR, 'growth-route.json');

const UG_THEME_META = {
  flooded: { zh: '浸水暗道', en: 'Flooded Cavern' },
  volcanic: { zh: '熔岩洞窟', en: 'Volcanic Cavern' },
  crystal: { zh: '水晶洞窟', en: 'Crystal Cavern' },
  dark: { zh: '幽暗洞穴', en: 'Dark Cavern' },
  ancient: { zh: '太古遗迹', en: 'Ancient Ruins' },
  galleries: { zh: '晶壁回廊', en: 'Gem Galleries' }
};

const TASTE_PCTS = ['无口味', '+10.0%', '+13.4%', '+16.2%', '+18.4%', '+20.0%'];

function main() {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const timeline = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf8'));
  const pokedex = JSON.parse(fs.readFileSync(POKEDEX_PATH, 'utf8')).list;
  const byNameZh = new Map(pokedex.map((p) => [p.nameZh, p.id]));
  const byId = new Map(pokedex.map((p) => [p.id, p]));
  const clearRates = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'elite-first-clear.json')));
  if (timeline.weeks.length !== 12 || timeline.assumptions.candyPerOpen !== candyPerPair) throw Error('Complete the current 12-week simulation before generating the guide.');
  if (!startingForms.every(id => timeline.assumptions.startingForms?.includes(id))) throw Error('Recompute the route with the starting forms already available.');

  const enrichNames = (names) => names.map((n) => ({ id: byNameZh.get(n) || 0, nameZh: n }));

  // 1. Enrich baseline details with IDs & grouped clean ordering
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

  // 2. Build 4 tracks + preserve exact milestone attachment & final states
  const rawEvents = timeline.events;
  const finalStates = new Map();
  const trackLists = { gem: [], rainbow: [], spicy: [], dry: [] };
  let lastActionRef = null;
  let lastEvent = null;
  let lastClear = null;
  const clears = [];
  let milestoneNumber = 0;

  for (const [eventIndex, ev] of rawEvents.entries()) {
    const nextTrack = rawEvents[eventIndex + 1]?.track;
    const triggersReward = nextTrack === 'milestone_bloc_r5' || nextTrack === 'unlock';
    if (ev.track === 'gem') {
      finalStates.set(ev.id, { r: ev.toRank, t: finalStates.get(ev.id)?.t || 0 });
      const prev = trackLists.gem[trackLists.gem.length - 1];
      const [fromLbl, toLbl] = ev.actionLabel.split('→');
      if (prev && prev.id === ev.id && !triggersReward && !prev.milestones.length && !prev.clears?.length && !prev.eliteUses?.length) {
        prev.toLabel = toLbl;
        prev.toRank = ev.toRank;
        prev.endDay = ev.day;
        prev.stepCount++;
        lastActionRef = prev;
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
          startDay: ev.day,
          endDay: ev.day,
          stepCount: 1,
          milestones: []
        };
        trackLists.gem.push(node);
        lastActionRef = node;
      }
    } else if (ev.track === 'taste' && ev.kind === 'open') {
      finalStates.set(ev.id, { r: finalStates.get(ev.id)?.r || 0, t: 1 });
      const node = {
        uid: `rainbow_${trackLists.rainbow.length + 1}`,
        track: 'rainbow',
        seq: trackLists.rainbow.length + 1,
        id: ev.id,
        nameZh: ev.name,
        main: ev.main, // 'atk' | 'spa'
        fromLabel: '无口味',
        toLabel: '+10.0%',
        startDay: ev.day,
        endDay: ev.day,
        stepCount: 1,
        milestones: []
      };
      trackLists.rainbow.push(node);
      lastActionRef = node;
    } else if (ev.track === 'taste' && ev.kind === 'feed') {
      const tr = ev.main === 'atk' ? 'spicy' : 'dry';
      const [fromLbl, toLbl] = ev.actionLabel.split('→');
      const toLv = TASTE_PCTS.indexOf(toLbl);
      if (toLv >= 0) finalStates.set(ev.id, { r: finalStates.get(ev.id)?.r || 0, t: toLv });
      const list = trackLists[tr];
      const prev = list[list.length - 1];
      if (prev && prev.id === ev.id && !triggersReward && !prev.milestones.length && !prev.clears?.length && !prev.eliteUses?.length) {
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
          milestones: []
        };
        list.push(node);
        lastActionRef = node;
      }
    } else if (ev.track === 'milestone_bloc_r5' && lastActionRef) {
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
      const gate = gates.find(entry => entry.id === ev.id);
      const nextGate = gates.find(entry => entry.foeId === gate.foeId && entry.tier === gate.tier + 1);
      for (const node of Object.values(trackLists).flat()) {
        const build = ev.builds.find(member => member.id === node.id);
        if (!build) continue;
        const trained = node.track === 'gem' ? build.r >= node.toRank : build.t >= TASTE_PCTS.indexOf(node.toLabel);
        if (trained) (node.eliteUses ??= []).push(ev.id);
      }
      clears.push({ id: ev.id, number: opening ? null : ++milestoneNumber, opening, after: lastActionRef?.uid ?? null,
        squads: ev.squads, gains: ev.dw, prerequisiteFor: nextGate?.id ?? null, wins: ev.wins, trials: ev.trials, builds: ev.builds });
      if (lastActionRef) (lastActionRef.clears ??= []).push(ev.id);
    }
    if (ev.kind && lastActionRef) {
      lastEvent = ev;
      lastClear = null;
      lastActionRef.order ??= eventIndex;
      const benefits = lastActionRef.benefits ??= {};
      for (const [mode, amount] of Object.entries(ev.dw)) benefits[mode] = (benefits[mode] || 0) + amount;
    }
  }

  // 3. Spatial horizontal column assignment:
  // Map all tracks smoothly into shared compact columns (1..maxCol) such that:
  // (a) within each track, columns are strictly increasing (>= prevCol + 1)
  // (b) every spicy/dry feed node sits STRICTLY to the right (>= openCol + 1) of that mon's rainbow open node
  // (c) approximate chronological alignment with total ~55 columns (driven primarily by Gem sequence density)
  const maxDay = Math.max(84, ...rawEvents.map((e) => e.day || 0));
  const gemCount = trackLists.gem.length; // 51 -> ideal compact grid around ~55-60 columns

  const openColById = new Map();
  // Walk all nodes chronologically across all 4 tracks by startDay
  const allNodes = [
    ...trackLists.gem,
    ...trackLists.rainbow,
    ...trackLists.spicy,
    ...trackLists.dry
  ].sort((a, b) => a.order - b.order);
  const byUid = new Map(allNodes.map(node => [node.uid, node]));

  const lastColByTrack = { gem: 0, rainbow: 0, spicy: 0, dry: 0 };
  for (const n of allNodes) {
    const dayCol = Math.max(1, Math.round((n.startDay / maxDay) * (gemCount + 5)));
    let col = Math.max(dayCol, lastColByTrack[n.track] + 1);
    if (gates.some(gate => gate.id === n.id) && !startingForms.includes(n.id)) {
      const clear = clears.find(entry => entry.id === n.id);
      if (!clear) throw Error(`Training locked form ${n.id}`);
      if (clear.after) col = Math.max(col, byUid.get(clear.after).col + 1);
    }
    if (n.track === 'spicy' || n.track === 'dry') {
      const openCol = openColById.get(n.id);
      if (openCol != null) col = Math.max(col, openCol + 1);
    }
    n.col = col;
    lastColByTrack[n.track] = col;
    if (n.track === 'rainbow') openColById.set(n.id, col);
  }

  const totalCols = Math.max(...allNodes.map((n) => n.col));

  // Verify strict causal invariant
  for (const n of [...trackLists.spicy, ...trackLists.dry]) {
    const oc = openColById.get(n.id);
    if (oc == null || n.col <= oc) {
      throw new Error(`Invariant failed for ${n.nameZh}: feed col=${n.col}, open col=${oc}`);
    }
  }

  // Gather milestones list for quick jump bar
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

  // 4. Elite Gates sprint gap summary after completing the 4-track sequence
  const eliteSprints = gates.map(gate => {
    const cleared = clears.find(clear => clear.id === gate.id);
    const g = { ...gate, ...clearRates[`${gate.foeId}/${gate.tier}`], ...cleared };
    const tierLabel = ['','I','II','III','IV'][g.tier];
    const foe = byId.get(g.foeId);
    const formInfo = byId.get(g.id);
    const members = g.builds.map((b) => {
      const cur = finalStates.get(b.id) || { r: 0, t: 0 };
      const monInfo = byId.get(b.id);
      const ready = cur.r >= b.r && cur.t >= b.t;
      const missingParts = [];
      if (cur.r < b.r) missingParts.push(`R${cur.r}→R${b.r}`);
      if (cur.t < b.t) missingParts.push(cur.t === 0 ? `开味→${TASTE_PCTS[b.t]}` : `${TASTE_PCTS[cur.t]}→${TASTE_PCTS[b.t]}`);
      return {
        id: b.id,
        nameZh: monInfo?.nameZh || String(b.id),
        curRank: cur.r,
        reqRank: b.r,
        curTastePct: TASTE_PCTS[cur.t],
        reqTastePct: TASTE_PCTS[b.t],
        ready,
        missingText: missingParts.join(' · ')
      };
    });
    return {
      id: g.id,
      foeId: g.foeId, tier: g.tier, wins: g.wins, trials: g.trials,
      unlocked: startingForms.includes(g.id) || Boolean(cleared),
      nameZh: formInfo?.nameZh || String(g.id),
      bossZh: `精英 ${tierLabel} ${foe.nameZh}`,
      bossEn: `Elite ${tierLabel} ${foe.nameEn}`,
      winRate: 100 * g.wins / g.trials,
      squads: cleared?.squads ?? [],
      readyCount: members.filter((m) => m.ready).length,
      totalMembers: members.length,
      members
    };
  }).sort((left, right) => Number(right.unlocked) - Number(left.unlocked) ||
    (left.unlocked ? clears.findIndex(clear => clear.id === left.id) - clears.findIndex(clear => clear.id === right.id) : right.readyCount - left.readyCount));

  const cleanNode = (n) => ({
    uid: n.uid,
    track: n.track,
    seq: n.seq,
    col: n.col,
    id: n.id,
    nameZh: n.nameZh,
    main: n.main || null,
    pair: tastePair(n.id, byId),
    benefits: Object.entries(n.benefits).filter(([, total]) => total > 0).map(([mode]) => mode),
    clears: n.clears ?? [], eliteUses: n.eliteUses ?? [],
    fromLabel: n.fromLabel,
    toLabel: n.toLabel,
    milestones: n.milestones
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    startingForms,
    clears,
    tastePairs: Object.fromEntries(pokedex.filter(mon => mon.tasteRec).map(mon => [mon.id, tastePair(mon.id, byId)])),
    baseline: {
      ugTotalDailyShards: baseline.ugTotalDailyShards,
      candyAvgDailyXp: baseline.candyAvgDailyXp,
      blocAvgDailyCubes: baseline.blocAvgDailyCubes,
      blocAvgDailyRainbow: baseline.blocAvgDailyRainbow,
      blocSteadyR5Count: baseline.blocSteadyR5Count,
      blocTotalCount: blocDetails.length,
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
        dry: trackLists.dry.length
      },
      tracks: {
        gem: trackLists.gem.map(cleanNode),
        rainbow: trackLists.rainbow.map(cleanNode),
        spicy: trackLists.spicy.map(cleanNode),
        dry: trackLists.dry.map(cleanNode)
      },
      milestones
    },
    eliteSprints
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2));
  console.log(
    `Generated growth-route.json -> totalCols=${totalCols}, gem=${trackLists.gem.length}, rainbow=${trackLists.rainbow.length}, spicy=${trackLists.spicy.length}, dry=${trackLists.dry.length}, milestones=${milestones.length}`
  );
}

main();
