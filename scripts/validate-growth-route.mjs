import { existsSync, readFileSync } from 'node:fs';

const dataDir = new URL('../docs/.vitepress/data/', import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(new URL(name, dataDir), 'utf8'));
const trials = 200;
const unlockMinWins = 20;
const backupMinWins = 10;
const expectedGates = new Map([
  ['649/1', 64903], ['649/2', 64901], ['649/3', 64902], ['649/4', 64904],
  ['643/1', 64602], ['644/1', 64601], ['487/1', 48701]
]);
const lockedForms = new Set(expectedGates.values());
const errors = [];

function check(condition, message) {
  if (!condition) errors.push(message);
  return condition;
}

function list(value, label) {
  return check(Array.isArray(value), `${label} must be an array`) ? value : [];
}

const modeTeamSizes = { ug: 3, candy: 6, bloc: 10 };

function isTeam(ids, expectedSize = 6) {
  return Array.isArray(ids) && ids.length === expectedSize && ids.every(id => Number.isInteger(id) && id > 0);
}

function checkResult(result, min, max, label) {
  check(result.trials === trials, `${label}.trials must equal ${trials}`);
  check(Number.isInteger(result.wins) && result.wins >= min && result.wins <= max,
    `${label}.wins must be ${min}–${max}; got ${result.wins}`);
  check(result.winRate === 100 * result.wins / trials, `${label}.winRate must match wins/trials`);
}

function checkChanges(value, label, required) {
  if (value == null && !required) return 0;
  const changes = list(value, label);
  for (const [index, change] of changes.entries()) {
    const location = `${label}[${index}] (${change.bucket})`;
    const expectedSize = modeTeamSizes[change.mode];
    check(expectedSize != null, `${location}.mode must be ug, candy, or bloc; got ${change.mode}`);
    if (expectedSize != null) {
      check(isTeam(change.beforeIds, expectedSize), `${location}.beforeIds must contain ${expectedSize} IDs`);
      check(isTeam(change.afterIds, expectedSize), `${location}.afterIds must contain ${expectedSize} IDs`);
    }
  }
  return changes.length;
}

const route = readJson('growth-route.json');
const bosses = new Map(readJson('legend-challenges.json').bosses.map(boss => [boss.foeId, boss]));
const v2 = route.schemaVersion === 2 || route.gates != null;
const startingForms = new Set(list(route.startingForms, 'startingForms'));
const baseline = {};
for (const [mode, spec] of Object.entries({
  ugDetails: { expectedCount: 12, teamSize: 3 },
  candyDetails: { expectedCount: 18, teamSize: 6 },
  blocDetails: { expectedCount: 16, teamSize: 10 }
})) {
  const entries = list(route.baseline?.[mode], `baseline.${mode}`);
  check(entries.length === spec.expectedCount, `baseline.${mode} must have ${spec.expectedCount} entries; got ${entries.length}`);
  for (const [index, entry] of entries.entries()) {
    check(Array.isArray(entry.team) && isTeam(entry.team.map(member => member?.id), spec.teamSize),
      `baseline.${mode}[${index}].team must contain ${spec.teamSize} members; got ${entry.team?.length ?? 0}`);
  }
  baseline[mode] = entries.length;
}

const blocTotalCount = route.baseline?.blocTotalCount;
check(blocTotalCount === baseline.blocDetails,
  `baseline.blocTotalCount must match the number of Bloc bosses (${baseline.blocDetails}); got ${blocTotalCount}`);

const kpiFields = {
  ugDailyShards: { whole: true },
  candyDailyXp: { whole: true },
  blocDailyCubes: {},
  blocDailyRainbow: {},
  blocSteadyR5Count: { whole: true, max: baseline.blocDetails }
};

function checkNodeKpi(node, label) {
  const { kpi } = node;
  if (!check(kpi != null && typeof kpi === 'object' && !Array.isArray(kpi), `${label}.kpi must be an object`)) return;
  for (const [field, { whole, max }] of Object.entries(kpiFields)) {
    const location = `${label}.kpi.${field}`;
    if (!check(Object.hasOwn(kpi, field), `${location} is required`)) continue;
    const value = kpi[field];
    check((whole ? Number.isSafeInteger(value) : Number.isFinite(value)) && value >= 0,
      `${location} must be a nonnegative ${whole ? 'safe integer' : 'finite number'}; got ${value}`);
    if (max != null && Number.isSafeInteger(value)) {
      check(value <= max, `${location} must not exceed the number of Bloc bosses (${max}); got ${value}`);
    }
  }
}

const routeGates = list(v2 ? route.gates : route.eliteSprints, v2 ? 'gates' : 'eliteSprints');
check(routeGates.length === expectedGates.size, `Route must contain ${expectedGates.size} gates`);
const routeGatesById = new Map();
let dungeonChanges = 0;
for (const gate of routeGates) {
  const key = `${gate.foeId}/${gate.tier}`;
  const label = `Route gate ${key}`;
  check(expectedGates.get(key) === gate.id, `${label} refers to unexpected form ${gate.id}`);
  check(!routeGatesById.has(gate.id), `${label} duplicates form ${gate.id}`);
  check(bosses.get(gate.foeId)?.elites?.[gate.tier] != null, `${label} has no legend-challenges elite bucket`);
  routeGatesById.set(gate.id, gate);
  dungeonChanges += checkChanges(gate.dungeonChanges, `${label}.dungeonChanges`, v2);
  if (v2) {
    const memberIds = list(gate.members, `${label}.members`).map(member => member.id);
    check(isTeam(memberIds) && new Set(memberIds).size === 6, `${label}.members must contain six distinct IDs`);
    checkResult(gate, gate.isLowRateBackup ? backupMinWins : unlockMinWins,
      gate.isLowRateBackup ? unlockMinWins - 1 : trials, label);
    check(!gate.isLowRateBackup || !gate.unlocked || startingForms.has(gate.id), `${label} cannot unlock from a low-rate backup`);
    for (const [index, option] of list(gate.lowRateBackups, `${label}.lowRateBackups`).entries()) {
      checkResult(option, backupMinWins, unlockMinWins - 1, `${label}.lowRateBackups[${index}]`);
    }
  }
}

const trackCounts = {};
const nodesByUid = new Map();
const rainbowCols = new Map();
const unlockNodes = new Map();
for (const track of ['gem', 'rainbow', 'spicy', 'dry']) {
  const nodes = list(route.grid?.tracks?.[track], `grid.tracks.${track}`);
  trackCounts[track] = nodes.length;
  let previousCol = 0;
  for (const [index, node] of nodes.entries()) {
    checkNodeKpi(node, `grid.tracks.${track}[${index}] (${node.uid})`);
    check(Number.isInteger(node.col) && node.col > previousCol && node.col <= route.grid.totalCols,
      `${node.uid}.col must be within the grid and strictly after ${previousCol}; got ${node.col}`);
    previousCol = node.col;
    check(!nodesByUid.has(node.uid), `Duplicate node UID ${node.uid}`);
    nodesByUid.set(node.uid, node);
    if (track === 'rainbow') rainbowCols.set(node.id, node.col);
    if (track === 'spicy' || track === 'dry') {
      check(node.col > rainbowCols.get(node.id), `${node.uid} must follow the rainbow node for form ${node.id}`);
    }
    for (const formId of list(node.clears, `${node.uid}.clears`)) {
      check(lockedForms.has(formId), `${node.uid} unlocks unknown form ${formId}`);
      check(!unlockNodes.has(formId), `Form ${formId} has more than one unlock node`);
      unlockNodes.set(formId, node);
    }
  }
}

let squadChanges = 0;
const clears = list(route.clears, 'clears');
for (const clear of clears) {
  const label = `Clear for form ${clear.id}`;
  const gate = routeGatesById.get(clear.id);
  check(gate != null && bosses.get(clear.foeId ?? gate.foeId)?.elites?.[clear.tier ?? gate.tier] != null,
    `${label} has no legend-challenges elite bucket`);
  if (gate && (clear.foeId != null || clear.tier != null)) {
    check((clear.foeId ?? gate.foeId) === gate.foeId && (clear.tier ?? gate.tier) === gate.tier,
      `${label} does not match its route gate`);
  }
  if (clear.opening) {
    startingForms.add(clear.id);
  } else {
    check(nodesByUid.has(clear.after) && unlockNodes.get(clear.id)?.uid === clear.after,
      `${label}.after must reference its unlock node; got ${clear.after}`);
  }
  if (v2) checkResult(clear, unlockMinWins, trials, label);
  squadChanges += checkChanges(clear.squadChanges, `${label}.squadChanges`, v2);
}

for (const node of nodesByUid.values()) {
  if (lockedForms.has(node.id) && !startingForms.has(node.id)) {
    check(node.col > unlockNodes.get(node.id)?.col, `${node.uid} trains form ${node.id} before it unlocks`);
  }
}

function validateSidecar() {
  if (!existsSync(new URL('growth-gates.json', dataDir))) return { present: false };
  const sidecar = readJson('growth-gates.json');
  check(sidecar.trials === trials && sidecar.unlockMinWins === unlockMinWins && sidecar.backupMinWins === backupMinWins,
    'growth-gates.json must specify 200 trials, 20 unlock wins and 10 backup wins');
  const entries = Object.entries(sidecar.gates ?? {});
  check(entries.length === expectedGates.size && entries.every(([key]) => expectedGates.has(key)),
    `growth-gates.json must cover exactly ${[...expectedGates.keys()].join(', ')}`);

  const stats = { present: true, gates: entries.length, recommended: 0, lowRateBackups: 0 };
  for (const [key, gate] of entries) {
    const label = `Sidecar gate ${key}`;
    check(`${gate.foeId}/${gate.tier}` === key && expectedGates.get(key) === gate.formId,
      `${label} has a mismatched foe, tier or form`);
    const bucket = bosses.get(gate.foeId)?.elites?.[gate.tier];
    check(bucket != null, `${label} has no legend-challenges elite bucket`);
    const allowed = new Set(route.startingForms);
    for (let tier = gate.tier - 1; tier >= 1; tier--) {
      const prerequisite = expectedGates.get(`${gate.foeId}/${tier}`);
      if (prerequisite != null) allowed.add(prerequisite);
    }

    for (const group of ['recommended', 'lowRateBackups']) {
      const options = list(gate[group], `${label}.${group}`);
      stats[group] += options.length;
      for (const [index, option] of options.entries()) {
        const location = `${label}.${group}[${index}] (${option.optionId})`;
        const recommended = group === 'recommended';
        checkResult(option, recommended ? unlockMinWins : backupMinWins, recommended ? trials : unlockMinWins - 1, location);
        if (!check(isTeam(option.ids) && new Set(option.ids).size === 6, `${location}.ids must contain six distinct IDs`)) continue;
        check(option.ids.every(id => !lockedForms.has(id) || allowed.has(id)), `${location} uses a locked form`);
        const builds = list(option.builds, `${location}.builds`);
        check(builds.length === 6 && builds.every((build, slot) => build.id === option.ids[slot]),
          `${location}.builds must match the six battle slots`);
        check(builds.every(build => !build.s && !build.shiny), `${location} uses a Shiny member`);

        const idsMatch = ids => ids.length === 6 && ids.every((id, slot) => id === option.ids[slot]);
        const zeroShiny = source => source?.monBuilds?.length === 6 && source.monBuilds.every(build => build.s === 0);
        const sourceConfirmed = option.sourceVariantIdx === 0
          ? bucket?.top10?.some(source => idsMatch(source.ids) && zeroShiny(source))
          : bucket?.squads?.some(squad => squad.compKey === option.sourceCompKey && idsMatch(squad.ids) &&
              squad.variants.some(source => source.variantIdx === option.sourceVariantIdx && zeroShiny(source)));
        check(sourceConfirmed, `${location} must reference a verified zero-Shiny source lineup`);
      }
    }
  }
  return stats;
}

const sidecar = validateSidecar();
const summary = {
  valid: errors.length === 0,
  route: { schemaVersion: route.schemaVersion ?? 1, baseline, tracks: trackCounts, gates: routeGates.length, clears: clears.length, dungeonChanges, squadChanges },
  sidecar,
  errors
};
console.log(JSON.stringify(summary, null, 2));
if (!summary.valid) process.exitCode = 1;
