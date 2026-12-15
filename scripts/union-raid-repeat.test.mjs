import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScreens, sourceStats, rosterKey } from './union-raid-repeat.mjs';
import { readData, signature } from './raid-repeat.mjs';
import { readCorePool } from './elite-core-preference.mjs';

const team=[644,598,709,70031,407,455];
test('published repeat union retains certified builds and reports roster overlap rather than duplicate slots',()=>{
  const bucket=readData().bosses.find(b=>b.foeId===73821).elites[1];
  const counts=bucket.repeat.union;
  assert(counts,'Missing two-branch union');
  const rows=bucket.squads.flatMap(s=>s.variants.map(v=>({...v,ids:v.orderIds??s.ids})));
  assert.deepEqual(counts,sourceStats(rows,readCorePool()));
  assert.equal(counts.combined.teams,counts.regular.teams+counts.preferred.teams-counts.shared+counts.specialOnly);
  assert.equal(new Set(rows.map(signature)).size,rows.length);
  assert(rows.every(v=>v.evidence.n>=10000&&v.evidence.ci95[0]>=bucket.repeat.minRate));
  assert(rows.some(v=>v.sources.includes('regular')));
  assert(rows.some(v=>v.sources.includes('preferred')));
  assert(rows.some(v=>v.sources.includes('special')));
});
const example=(ids=team,r=1,wins=85)=>({ids,monBuilds:ids.map(()=>({r,t:1,s:0})),_wins:wins,winRate:wins,costScore:100*r});

test('repeat raid: same build with different screen scores keeps both origins, not the better estimate',()=>{
  const common=example();
  const variants=mergeScreens([common,example(team,2)],[example(team,1,95),example([...team].reverse())],80);
  assert.equal(variants.length,3);
  assert.equal(new Set(variants.map(x=>rosterKey(x.row))).size,1);
  const shared=variants.find(x=>signature(x.row)===signature(common));
  assert.deepEqual(shared.screens,{regular:85,preferred:95});
  assert.throws(()=>mergeScreens([common],[{...common,costScore:1}],80),/Cost changed/);
  assert.throws(()=>mergeScreens([example(team,1,79)],[],80));
});

test('repeat raid: overlap is counted by members across distinct orders; specialist teams are additive',()=>{
  const source=(ids,...sources)=>({...example(ids),sources});
  const rows=[source(team,'regular'),source([...team].reverse(),'preferred'),
    source([1,...team.slice(1)],'regular'),source([2,...team.slice(1)],'preferred','special'),
    source([3,...team.slice(1)],'special')];
  const stats=sourceStats(rows,new Set(team));
  assert.deepEqual([stats.regular.teams,stats.preferred.teams,stats.shared,stats.dual.teams],[2,2,1,3]);
  assert.deepEqual([stats.specialOnly,stats.combined.teams,stats.combined.variants],[1,4,5]);
  assert.equal(stats.combined.coreSlots,21);
});
