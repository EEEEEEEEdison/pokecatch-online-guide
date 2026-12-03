import fs from 'node:fs';
import os from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';
import { getGlobalLegendBossSpecs } from '../../sim/core/pools.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL(`../docs/.vitepress/data/${name}.json`, import.meta.url)));
const trials = 200;
const sampleSize = 24;

if (isMainThread) {
  const bosses = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])).bosses : read('legend-challenges').bosses;
  const eligible = bosses.flatMap(boss => Object.values(boss.elites || {})
    .filter(bucket => bucket.top10[0].winRate >= 5 && bucket.top10[0].winRate <= 15)
    .map(bucket => ({ foeId: boss.foeId, ...bucket })));
  const sample = Array.from({ length: Math.min(sampleSize, eligible.length) }, (_, index) =>
    eligible[Math.floor(index * eligible.length / Math.min(sampleSize, eligible.length))]);
  const count = Math.min(os.availableParallelism(), 12, sample.length);
  const reports = (await Promise.all(Array.from({ length: count }, (_, index) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: sample.filter((_, slot) => slot % count === index) });
      worker.once('error', reject);
      worker.once('message', resolve);
    })))).flat().sort((left, right) => left.foeId - right.foeId || left.elite - right.elite);
  console.table(reports);
  console.log(JSON.stringify({
    buckets: reports.length, trialsPerTeam: trials,
    teams: reports.reduce((sum, row) => sum + row.teams, 0),
    belowTwoPercent: reports.filter(row => row.measured < 2).length,
    reversedBuckets: reports.filter(row => row.reversals > 0).length
  }));
} else {
  const engine = await createEngine({ autoUpdate: false, indexStoryForSimulation: true });
  const game = engine.g;
  game.Game.load();
  const specs = new Map(getGlobalLegendBossSpecs(game).map(spec => [spec.foeId, spec]));
  for (const roam of game.LegendZones.ROAM_ZONES) {
    if (!game.LegendZones.ZONES.some(zone => zone.id === roam.id)) game.LegendZones.ZONES.push(roam);
    specs.set(roam.id, { zoneId: roam.id, ...roam });
  }
  const dex = new Map(read('pokedex-full').list.map(mon => [mon.id, mon]));
  const reports = [];
  for (const { foeId, elite, top10 } of workerData) {
    const spec = specs.get(foeId);
    const time = Array.from({ length: 45 }, (_, day) => Date.UTC(2026, 10, 27 + day, 12))
      .find(timestamp => !spec.moon || game.LegendZones.moon(timestamp) === spec.moon);
    const env = { time, weather: spec.weather || 'clear', daytime: spec.when };
    const rates = [];
    for (const entry of top10) {
      const team = entry.ids.map((id, slot) => {
        const build = entry.monBuilds[slot];
        const main = dex.get(id).tasteRec.main.startsWith('辣') ? 'atk' : 'spa';
        let taste = { h: main === 'atk' ? 'spa' : 'atk', up: { [main]: +game.TASTES.finv(0.1).toFixed(6) }, sw: {}, n: 0 };
        for (let cube = 0; cube < build.k; cube++) taste = game.TASTES.feed(taste, main).t;
        return { id, level: 100, rank: build.r, shiny: Boolean(build.s), reg: spec.region, taste: build.t ? taste : null };
      });
      let wins = 0;
      for (let trial = 0; trial < trials; trial++) {
        const result = await engine.runOnce({ mode: 'zone', target: spec.zoneId, foeId, elite, team, env },
          71000000 + (foeId * 5 + elite) * 256 + trial, false);
        if (result.cleared) wins++;
      }
      rates.push(100 * wins / trials);
    }
    reports.push({ foeId, elite, teams: top10.length, original: top10[0].winRate, measured: rates[0],
      reversals: rates.slice(1).filter((rate, index) => rate < rates[index]).length, rates: rates.join('/') });
  }
  parentPort.postMessage(reports);
}
