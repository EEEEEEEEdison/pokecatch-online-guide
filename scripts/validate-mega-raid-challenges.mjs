import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { canUseLegendLineup } from './legend-lineup-rules.mjs';
import { beforeRaidReward, signature, targets, wilson } from './raid-repeat.mjs';
import { prepareLegendCandidates } from './prune-worker.mjs';
import { evalTeamCostV2 } from './elite-cost-model.mjs';
import { readCorePool } from './elite-core-preference.mjs';
import { sourceStats } from './union-raid-repeat.mjs';
import { shinyDexRegionOf } from './shiny-dex-helper.mjs';
import { FINAL_EVAL_RUNS, MAX_SQUADS_PER_BUCKET, MAX_VARIANTS_PER_SQUAD, tasteSteps } from './elite-frontier.mjs';
import { assertQuotaGroups, findEliteCostInversions, usesLineupRules, usesQuotaGroups, validationPool } from './validate-legend-challenges.mjs';

const BOSS_COUNT = 8;
const ELITE_TIERS = ['1', '2', '3', '4', '5'];

function readData(file) {
  return JSON.parse(fs.readFileSync(new URL(`../docs/.vitepress/data/${file}.json`, import.meta.url), 'utf8'));
}

function validateBuild(build, members, steps, key, game) {
  assert.ok(Number.isFinite(build.costScore) && build.costScore >= 0, `${key} cost`);
  assert.ok(
    Number.isFinite(build.winRate) && build.winRate >= 200 / FINAL_EVAL_RUNS && build.winRate <= 100,
    `${key} win rate`
  );
  assert.ok(Array.isArray(build.monBuilds) && build.monBuilds.length === members.length, `${key} build count`);

  const counts = { shiny: 0, taste: 0, rank: 0 };
  const expectedReqs = {};
  for (const [slot, monBuild] of build.monBuilds.entries()) {
    const { id, legendary, flavor } = members[slot];
    const label = `${key} slot ${slot + 1} (#${id})`;
    assert.ok(monBuild.s === 0 || (monBuild.s === 1 && !legendary), `${label} shiny`);
    assert.ok(Number.isInteger(monBuild.r) && monBuild.r >= 0 && monBuild.r <= 5, `${label} rank`);
    const step = steps[monBuild.t];
    assert.ok(Number.isInteger(monBuild.t) && step, `${label} taste level`);
    assert.equal(monBuild.k, step.k, `${label} taste cubes`);
    assert.equal(monBuild.pct, step.pct, `${label} taste percent`);

    const parts = [];
    const { sd = 0, spct = 0, sreg = 0 } = monBuild;
    if (monBuild.s === 1) {
      assert.ok(Number.isInteger(sd) && sd >= 1 && sd <= 10, `${label} shiny dex step`);
      assert.equal(spct, sd * 2, `${label} shiny bonus percent`);
      assert.equal(sreg, shinyDexRegionOf(game, id), `${label} shiny dex region`);
      const requirement = sd * 10;
      assert.equal(expectedReqs[sreg] ?? requirement, requirement, `${label} inconsistent shiny dex step for ${sreg}`);
      expectedReqs[sreg] = requirement;
      parts.push(`闪+${spct}%`);
    } else {
      assert.ok(sd === 0 && spct === 0 && sreg === 0, `${label} non-shiny dex fields`);
    }
    if (monBuild.t) parts.push(`${flavor}+${step.pct}%`);
    parts.push(`R${monBuild.r}`);
    assert.equal(monBuild.lbl, parts.length === 1 && monBuild.r === 0 ? '裸R0' : parts.join('·'), `${label} build label`);
    if (monBuild.s) counts.shiny++;
    if (monBuild.t) counts.taste++;
    if (monBuild.r) counts.rank++;
  }
  if (build.shinyDexReqs !== undefined) assert.deepEqual(build.shinyDexReqs, expectedReqs, `${key} shinyDexReqs`);
  return counts;
}

export function validateMegaRaids(data, game) {
  assert.equal(data.totalBosses, BOSS_COUNT, 'totalBosses');
  assert.equal(data.totalBuckets, BOSS_COUNT * ELITE_TIERS.length, 'totalBuckets');
  assert.ok(Array.isArray(data.bosses) && data.bosses.length === BOSS_COUNT, 'boss count');
  assert.equal(game.MegaRaid.BOSSES.length, BOSS_COUNT, 'game MegaRaid.BOSSES count');
  assert.deepEqual(data.bosses.map((boss) => boss.foeId), [...game.MegaRaid.BOSSES], 'MegaRaid.BOSSES order');

  const knownIds = new Set(Object.keys(game.Game.DEX).map(Number));
  const dex = new Map(readData('pokedex-full').list.map((mon) => [mon.id, mon]));
  const steps = tasteSteps(game.TASTES);
  assert.equal(steps.length, 18, '17 taste levels plus bare');
  const stats = { bosses: data.bosses.length, buckets: 0, teams: 0, squads: 0, variants: 0 };

  const modern = usesLineupRules(data.schema);
  const withPairs = usesQuotaGroups(data.schema);
  function validateRoster(roster, bossBaseId, key, available) {
    assert.ok(roster.ids.length === 6 && roster.ids.every(id => available.has(id)) && canUseLegendLineup(game, roster.ids), `${key} illegal team composition`);
    assert.ok(Array.isArray(roster.namesZh) && roster.namesZh.length === roster.ids.length, `${key} roster names`);
    assert.ok(roster.ids.filter((id) => game.FORMS.isMega(id)).length <= 1, `${key} Mega limit`);
    const members = roster.ids.map((id, slot) => {
      if (!modern) assert.notEqual(game.FORMS.baseOf(id), bossBaseId, `${key} includes the boss species (#${id})`);
      const entry = dex.get(id);
      assert.ok(entry?.nameZh && entry.tasteRec?.main, `${key} missing Pokédex name or taste for #${id}`);
      assert.equal(roster.namesZh[slot], entry.nameZh, `${key} canonical Chinese name for #${id}`);
      const { legendary, mythical } = game.Game.DEX[id];
      return { id, legendary: Boolean(legendary || mythical), flavor: entry.tasteRec.main[0] };
    });
    const legends = members.filter((member) => member.legendary).length;
    assert.ok(legends <= 1, `${key} legendary limit`);
    assert.equal(roster.isZeroLegend, legends === 0, `${key} 0-legend filter`);
    if (roster.legendCount !== undefined) assert.equal(roster.legendCount, legends, `${key} legendCount`);
    return members;
  }

  const inversions = [];
  for (const [index, boss] of data.bosses.entries()) {
    assert.equal(boss.rotationOrder, index + 1, `#${boss.foeId} rotationOrder`);
    const baseId = game.FORMS.baseOf(boss.foeId);
    assert.ok(knownIds.has(baseId), `#${boss.foeId} unknown base species`);
    assert.equal(boss.baseId, baseId, `#${boss.foeId} baseId`);
    assert.deepEqual(Object.keys(boss.elites ?? {}), ELITE_TIERS, `#${boss.foeId} tiers`);

    for (const [tier, bucket] of Object.entries(boss.elites)) {
      const policy = tier === '1' ? targets[boss.foeId] : undefined;
      if (policy) assert(bucket.repeat, 'Missing repeat-battle report for #' + boss.foeId);
      if (bucket.repeat) {
        assert(policy && bucket.repeat.minRate === policy.minRate && bucket.repeat.build === policy.build);
        assert.equal(bucket.repeat.catchRate, game.CONFIG.ELITE.CHROMA.CATCH);
        assert.equal(bucket.repeat.version, game.CONFIG.VERSION);
        assert.equal(bucket.repeat.catchRate, policy.catchRate);
        assert.equal(bucket.repeat.version, policy.version);
        assert(bucket.repeat.union, 'Missing repeat raid union for #' + boss.foeId);
        {
          const core=readCorePool();
          const rows=bucket.squads.flatMap(s=>{
            assert.equal(s.coreCount,s.ids.filter(id=>core.has(id)).length);
            return s.variants.map(v=>({...v,ids:v.orderIds??s.ids}));
          });
          assert.equal(new Set(rows.map(signature)).size,rows.length);
          for(const row of rows){
            const valid=['regular','preferred','special'].filter(name=>row.sources.includes(name));
            assert(valid.length>0);
            assert.deepEqual(row.sources,valid);
          }
          assert.deepEqual(bucket.repeat.union,sourceStats(rows,core));
        }
        for (const miss of bucket.repeat.misses) {
          assert(miss.n>=10000 && miss.rate===100*miss.wins/miss.n);
          assert.deepEqual(miss.ci95,wilson(miss.wins,miss.n));
          assert(miss.ci95[0]<policy.minRate);
        }
        assert.equal(bucket.minCostScore,Math.min(...bucket.squads.flatMap(s=>s.variants.map(v=>v.costScore))));
        const ctx = prepareLegendCandidates({spec:{foeId:boss.foeId,zoneId:boss.foeId,elite:1,chroma:0},elite:1,existingTop10:[]});
        const reachable = beforeRaidReward(game,boss.foeId,ctx.spec.legalPool);
        const verify=(ids,v)=>{
          assert(ids.every(id=>reachable.has(id))&&ctx.eligible(ids,v.monBuilds));
          assert.equal(evalTeamCostV2(ctx.metasFor(ids),v.monBuilds),v.costScore);
          const {wins,n,ci95,start}=v.evidence;
          assert(Number.isInteger(start)&&start>=100000000&&n>=10000);
          assert.equal(v.winRate,100*wins/n);
          assert.deepEqual(ci95,wilson(wins,n));
          assert(ci95[0]>=policy.minRate);
          if(Math.abs(v.winRate-policy.minRate)<=2)assert(n>=40000);
        };
        for(const row of bucket.top10){
          verify(row.ids,row);
          assert(bucket.squads.some(s=>s.variants.some(v=>
            signature({ids:v.orderIds??s.ids,monBuilds:v.monBuilds})===signature(row) &&
            v.evidence.wins===row.evidence.wins && v.evidence.n===row.evidence.n && v.costScore===row.costScore)), 'Missing measured lineup');
        }
        for(const s of bucket.squads)for(const v of s.variants){
          const ids=v.orderIds??s.ids;
          assert.deepEqual([...ids].sort(),[...s.ids].sort());
          verify(ids,v);
        }
      }
      const label = `#${boss.foeId}/${tier}`;
      if (modern && !bucket.repeat) assert.equal(bucket.trials, FINAL_EVAL_RUNS, `${label} trials`);
      const available = validationPool(game, knownIds, {
        zoneId: boss.foeId, foeId: boss.foeId, elite: Number(tier),
      }, data.schema);
      assert.equal(bucket.elite, Number(tier), `${label} elite`);
      const { top10, squads } = bucket;
      assert.ok(Array.isArray(top10) && top10.length >= 1 && top10.length <= 10, `${label} team count`);
      assert.equal(bucket.minCostScore, top10[0].costScore, `${label} minimum cost`);
      assert.equal(bucket.minCostSummary, top10[0].costSummary, `${label} minimum summary`);
      assert.equal(bucket.minTierKey, top10[0].tierKey, `${label} minimum tier key`);
      assert.equal(bucket.minTierLabel, top10[0].tierLabel, `${label} minimum tier label`);
      for (const [teamIndex, team] of top10.entries()) {
        const key = `${label} team #${teamIndex + 1}`;
        assert.equal(team.rank, teamIndex + 1, `${key} rank`);
        validateBuild(team, validateRoster(team, baseId, key, available), steps, key, game);
        if (teamIndex > 0) {
          const previous = top10[teamIndex - 1];
          assert.ok(previous.costScore < team.costScore && previous.winRate < team.winRate, `${key} frontier`);
        }
      }

      assert.ok(Array.isArray(squads) && squads.length >= 1 && squads.length <= MAX_SQUADS_PER_BUCKET, `${label} squad count`);
      const compKeys = new Set();
      for (const [squadIndex, squad] of squads.entries()) {
        const key = `${label} squad #${squadIndex + 1}`;
        assert.equal(squad.rank, squadIndex + 1, `${key} rank`);
        const members = validateRoster(squad, baseId, key, available);
        const compKey = [...squad.ids].sort((a, b) => a - b).join(',');
        assert.equal(squad.compKey, compKey, `${key} compKey`);
        assert.ok(!compKeys.has(compKey), `${key} duplicate compKey`);
        compKeys.add(compKey);

        const { variants } = squad;
        assert.ok(Array.isArray(variants) && variants.length >= 1 && variants.length <= MAX_VARIANTS_PER_SQUAD, `${key} variant count`);
        for (const [variantIndex, variant] of variants.entries()) {
          const variantKey = `${key} variant #${variantIndex + 1}`;
          assert.equal(variant.variantIdx, variantIndex + 1, `${variantKey} index`);
          const ordered = bucket.repeat && variant.orderIds
            ? variant.orderIds.map(id => members.find(m => m.id === id)) : members;
          const { shiny, taste, rank } = validateBuild(variant, ordered, steps, variantKey, game);
          assert.equal(variant.isZeroShiny, shiny === 0, `${variantKey} 0-shiny`);
          assert.equal(variant.isZeroTaste, taste === 0, `${variantKey} 0-taste`);
          assert.equal(variant.isZeroRank, rank === 0, `${variantKey} 0-rank`);
          // Merging filter-specific frontiers can retain variants at the same cost or with lower win rates.
          if (variantIndex > 0) {
            assert.ok(variants[variantIndex - 1].costScore <= variant.costScore, `${variantKey} cost order`);
          }
        }
        const cheapestNoShiny = variants.find((variant) => variant.isZeroShiny);
        assert.equal(squad.hasZeroShiny, Boolean(cheapestNoShiny), `${key} hasZeroShiny`);
        assert.equal(squad.hasZeroTaste, variants.some((variant) => variant.isZeroTaste), `${key} hasZeroTaste`);
        assert.equal(squad.hasZeroRank, variants.some((variant) => variant.isZeroRank), `${key} hasZeroRank`);
        assert.equal(squad.maxWinRate, Math.max(...variants.map((variant) => variant.winRate)), `${key} maxWinRate`);
        assert.equal(squad.minCostScore, variants[0].costScore, `${key} minimum cost`);
        assert.equal(squad.minCostSummary, variants[0].costSummary, `${key} minimum summary`);
        if (squad.minNoShinyCostScore !== undefined) {
          assert.equal(squad.minNoShinyCostScore, cheapestNoShiny?.costScore, `${key} minimum 0-shiny cost`);
        }
        stats.variants += variants.length;
      }
      assertQuotaGroups(bucket, label, withPairs);
      stats.teams += top10.length;
      stats.squads += squads.length;
      stats.buckets++;
    }
    inversions.push(...findEliteCostInversions(boss.elites, game, '#'+boss.foeId, withPairs));
  }
  assert.equal(stats.buckets, data.totalBuckets, 'actual bucket count');
  assert.ok(!inversions.length, `Elite cost monotonicity failed (${inversions.length}):\n${inversions.join('\n')}`);
  return stats;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { createEngine } = await import('../../sim/core/engine.mjs');
  const engine = await createEngine({ autoUpdate: false });
  console.log(validateMegaRaids(readData('mega-raid-challenges'), engine.g));
}
