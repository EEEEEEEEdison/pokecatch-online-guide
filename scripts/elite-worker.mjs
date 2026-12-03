export async function verifyNormal(engine, task, env) {
  const { spec, runs = 40 } = task;
  const verified = [];
  let maxDrift = 0;
  for (const [index, entry] of task.existingTop10.entries()) {
    const team = entry.ids.map(id => ({ id, level: 100, rank: 0, shiny: false, reg: spec.region }));
    const request = spec.kind === 'roam'
      ? { mode: 'roam', target: spec.foeId, team, env }
      : { mode: 'zone', target: spec.zoneId, foeId: spec.foeId, elite: 0, team, env };
    const baseSeed = 81000 + spec.foeId * 17 + index * 31;
    let wins = 0;
    let turns = 0;
    let knockouts = 0;
    let bossHp = 0;
    for (let trial = 0; trial < runs; trial++) {
      const result = await engine.runOnce(request, baseSeed + trial, false);
      if (result.cleared) wins++;
      turns += result.totalTurns;
      bossHp = result.meter?.bossHp || bossHp;
      knockouts += result.meter?.rows?.filter(row => row.ko).length ?? result.survivors.filter(mon => !mon.alive).length;
    }
    const winRate = +(100 * wins / runs).toFixed(1);
    maxDrift = Math.max(maxDrift, Math.abs(winRate - entry.winRate));
    verified.push({
      ids: entry.ids, namesZh: entry.namesZh, tierKey: 'raw_R0', tierLabel: '裸面板 R0',
      winRate, oldWinRate: entry.winRate, avgKo: +(knockouts / runs).toFixed(2), avgTurns: +(turns / runs).toFixed(1),
      bossHp, isZeroLegend: entry.ids.every(id => {
        const mon = engine.g.Game.DEX[id];
        return !mon.legendary && !mon.mythical;
      }),
      costScore: 0, costSummary: '全员裸面板 R0',
      monBuilds: team.map(() => ({ s: 0, t: 0, k: -1, pct: 0, r: 0, lbl: '裸R0' }))
    });
  }
  verified.sort((left, right) => right.winRate - left.winRate || left.avgKo - right.avgKo || left.avgTurns - right.avgTurns);
  return { foeId: spec.foeId, maxDrift, bossHp: verified[0]?.bossHp || 0, top10: verified.map((entry, rank) => ({ ...entry, rank: rank + 1 })) };
}
