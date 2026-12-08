import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';
import { isTeamLegal } from '../../sim/core/pools.mjs';
import { MAX_SQUADS_PER_BUCKET, MAX_VARIANTS_PER_SQUAD, tasteSteps } from './elite-frontier.mjs';

function assertMonBuilds(ids, monBuilds, key, game, dex, steps) {
  assert.equal(monBuilds.length, 6, key);
  let legends = 0;
  let tasted = 0;
  let ranked = 0;
  let shinies = 0;
  for (const [slot, build] of monBuilds.entries()) {
    const id = ids[slot];
    const name = `${key} slot ${slot + 1} (#${id})`;
    const mon = game.Game.DEX[id];
    const legendary = Boolean(mon.legendary || mon.mythical);
    if (legendary) legends++;
    assert.ok(build.s === 0 || (build.s === 1 && !legendary), `${name} shiny`);
    if (build.s) shinies++;
    assert.ok(Number.isInteger(build.r) && build.r >= 0 && build.r <= 5, `${name} rank`);
    const step = steps[build.t];
    assert.ok(Number.isInteger(build.t) && step, `${name} taste level`);
    assert.equal(build.k, step.k, `${name} cubes`);
    assert.equal(build.pct, step.pct, `${name} taste percent`);
    const flavor = dex.get(id).tasteRec.main[0];
    const parts = [];
    if (build.s) parts.push('闪');
    if (build.t) parts.push(`${flavor}+${step.pct}%`);
    parts.push(`R${build.r}`);
    assert.equal(build.lbl, parts.length === 1 && !build.r ? '裸R0' : parts.join('·'), `${name} build label`);
    if (build.t) tasted++;
    if (build.r) ranked++;
  }
  assert.ok(legends <= 1, `${key} legendary limit`);
  return { legends, tasted, ranked, shinies };
}

export function validateElites(data, game) {
  const knownIds = new Set(Object.keys(game.Game.DEX).map(Number));
  const dex = new Map(JSON.parse(fs.readFileSync(new URL('../docs/.vitepress/data/pokedex-full.json', import.meta.url)))
    .list.map(mon => [mon.id, mon]));
  const steps = tasteSteps(game.TASTES);
  assert.equal(steps.length, 18, '17 taste levels plus bare');
  const bosses = data.bosses.filter(boss => boss.hasElite);
  const { ZONES, ROAM_ZONES } = game.LegendZones;
  // Use Normal Forme Deoxys (#386) for the rotating encounter's Elite guide.
  const expectedIds = new Set([...ZONES.filter(zone => !zone.noElite), ...ROAM_ZONES].map(zone => zone.id));
  assert.equal(expectedIds.size, 60, 'eligible Elite boss count');
  assert.equal(bosses.length, 60, 'published Elite boss count');
  assert.deepEqual(new Set(bosses.map(boss => boss.foeId)), expectedIds, 'published Elite boss IDs');
  const stats = {
    buckets: 0,
    teams: 0,
    slots: 0,
    tasted: 0,
    zeroLegendBuckets: 0,
    squads: 0,
    variants: 0,
    zeroShinyBuckets: 0,
    zeroTasteBuckets: 0,
    zeroRankBuckets: 0,
    steady80Buckets: 0,
    squadZeroLegendBuckets: 0
  };
  for (const boss of bosses) {
    assert.deepEqual(Object.keys(boss.elites), ['1', '2', '3', '4', '5'], `${boss.foeId} tiers`);
    for (const [tier, bucket] of Object.entries(boss.elites)) {
      const label = `${boss.foeId}/${tier}`;
      const teams = bucket.top10;
      assert.ok(teams.length > 0 && teams.length <= 10, `${label} team count`);
      assert.equal(bucket.minCostScore, teams[0].costScore, `${label} minimum`);
      assert.equal(bucket.minCostSummary, teams[0].costSummary, `${label} summary`);
      stats.buckets++;
      if (teams.some(team => team.isZeroLegend)) stats.zeroLegendBuckets++;
      for (const [index, team] of teams.entries()) {
        const key = `${label} #${index + 1}`;
        assert.equal(team.rank, index + 1, key);
        assert.ok(Number.isFinite(team.costScore) && team.costScore >= 0, `${key} cost`);
        assert.ok(Number.isFinite(team.winRate) && team.winRate > 0 && team.winRate <= 100, `${key} win rate`);
        if (index) assert.ok(teams[index - 1].costScore < team.costScore && teams[index - 1].winRate < team.winRate, `${key} frontier`);
        assert.ok(isTeamLegal(game, team.ids, knownIds), `${key} illegal team composition`);
        const { legends, tasted } = assertMonBuilds(team.ids, team.monBuilds, key, game, dex, steps);
        assert.equal(team.isZeroLegend, legends === 0, `${key} 0-legend filter`);
        stats.slots += 6;
        stats.tasted += tasted;
        stats.teams++;
      }

      if (bucket.squads) {
        const squads = bucket.squads;
        assert.ok(squads.length >= 1 && squads.length <= MAX_SQUADS_PER_BUCKET, `${label} squad count`);
        const seenComp = new Set();
        let hasZS = false;
        let hasZeroTaste = false;
        let hasZeroRank = false;
        let has80 = false;
        let hasZL = false;
        for (const [si, sq] of squads.entries()) {
          const skey = `${label} squad#${si + 1}`;
          assert.equal(sq.rank, si + 1, skey);
          assert.ok(isTeamLegal(game, sq.ids, knownIds), `${skey} illegal team composition`);
          const expectedComp = [...sq.ids].sort((a, b) => a - b).join(',');
          assert.equal(sq.compKey, expectedComp, `${skey} compKey`);
          assert.ok(!seenComp.has(sq.compKey), `${skey} duplicate compKey`);
          seenComp.add(sq.compKey);
          assert.ok(sq.variants.length >= 1 && sq.variants.length <= MAX_VARIANTS_PER_SQUAD, `${skey} variant count`);

          let sqZeroShiny = false;
          let sqZeroTaste = false;
          let sqZeroRank = false;
          let sqMaxWr = 0;
          for (const [vi, v] of sq.variants.entries()) {
            const vkey = `${skey} v#${vi + 1}`;
            assert.equal(v.variantIdx, vi + 1, vkey);
            assert.ok(Number.isFinite(v.costScore) && v.costScore >= 0, `${vkey} cost`);
            assert.ok(Number.isFinite(v.winRate) && v.winRate > 0 && v.winRate <= 100, `${vkey} win rate`);
            const { legends, tasted, ranked, shinies } = assertMonBuilds(sq.ids, v.monBuilds, vkey, game, dex, steps);
            assert.equal(sq.isZeroLegend, legends === 0, `${vkey} 0-legend`);
            assert.equal(v.isZeroShiny, shinies === 0, `${vkey} 0-shiny`);
            if ('isZeroTaste' in v) assert.equal(v.isZeroTaste, tasted === 0, `${vkey} 0-taste`);
            if ('isZeroRank' in v) assert.equal(v.isZeroRank, ranked === 0, `${vkey} 0-rank`);
            if (shinies === 0) sqZeroShiny = true;
            if (tasted === 0) sqZeroTaste = true;
            if (ranked === 0) sqZeroRank = true;
            if (v.winRate > sqMaxWr) sqMaxWr = v.winRate;
            stats.variants++;
          }
          assert.equal(sq.hasZeroShiny, sqZeroShiny, `${skey} hasZeroShiny`);
          if ('hasZeroTaste' in sq) assert.equal(sq.hasZeroTaste, sqZeroTaste, `${skey} hasZeroTaste`);
          if ('hasZeroRank' in sq) assert.equal(sq.hasZeroRank, sqZeroRank, `${skey} hasZeroRank`);
          assert.equal(sq.maxWinRate, sqMaxWr, `${skey} maxWinRate`);
          if (sqZeroShiny) hasZS = true;
          if (sqZeroTaste) hasZeroTaste = true;
          if (sqZeroRank) hasZeroRank = true;
          if (sqMaxWr >= 80) has80 = true;
          if (sq.isZeroLegend) hasZL = true;
          stats.squads++;
        }
        if (hasZS) stats.zeroShinyBuckets++;
        if (hasZeroTaste) stats.zeroTasteBuckets++;
        if (hasZeroRank) stats.zeroRankBuckets++;
        if (has80) stats.steady80Buckets++;
        if (hasZL) stats.squadZeroLegendBuckets++;
      }
    }
  }
  return stats;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const engine = await createEngine({ autoUpdate: false });
  const data = JSON.parse(fs.readFileSync(new URL('../docs/.vitepress/data/legend-challenges.json', import.meta.url)));
  console.log(validateElites(data, engine.g));
}
