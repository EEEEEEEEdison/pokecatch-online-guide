import test from 'node:test';
import assert from 'node:assert/strict';
import { zoneStepOutcome } from '../../sim/core/engine.mjs';
import { seeds, wilson, targets, context, readData, summarizeHoldouts } from './raid-repeat.mjs';
import { replayZoneTrials } from './prune-worker.mjs';
import { validateMegaRaids } from './validate-mega-raid-challenges.mjs';

test('failed catch after a boss win ends one attempt',()=>{
  const events=[{type:'capture',success:false},{type:'victory'}];
  assert.equal(zoneStepOutcome(events,true).cleared,true);
  assert.equal(zoneStepOutcome([{type:'meter',won:false}],true).cleared,false);
});
test('borderline estimates do not certify the target',()=>{
  assert(wilson(8000,10000)[0]<targets[73821].minRate);
  assert(wilson(8300,10000)[0]>targets[73821].minRate);
  assert.equal(new Set([...seeds(100000000,10000),...seeds(100010000,30000)]).size,40000);
  assert.equal(1/(.8*targets[73821].catchRate),125);
});
test('one raid attempt measures the battle, even when no capture is awarded',async()=>{
  const {engine,spec}=await context(73821);
  const row=readData().bosses.find(x=>x.foeId===73821).elites[1].top10.at(-1);
  const sample=seeds(234561,12);
  const {request,results}=await replayZoneTrials(spec,1,row.ids,row.monBuilds,sample);
  for(const [i,seed] of sample.entries()){
    const result=await engine.runOnce(request,seed,false);
    assert.equal(result.meter.won,results[i].cleared);
    assert.equal(result.totalTurns,results[i].totalTurns);
    assert.equal(result.captureAttempts,Number(result.meter.won));
    assert.equal(result.battlesWon,Number(result.meter.won));
    assert.equal(result.zoneLoops,0);
  }
});

test('Elite I: both capture outcomes count as one win and one roll', async()=>{
  const {spec,engine}=await context(73821);
  const ids=[640,598,709,71811,652,71103];
  const squad=readData().bosses.find(b=>b.foeId===73821).elites[1].squads
    .find(s=>ids.every(id=>s.ids.includes(id)));
  const variant=squad.variants.find(v=>v.costScore===175038 && (v.orderIds??squad.ids).every((id,i)=>id===ids[i]));
  const sample=[4247448532,2606916997];
  const {request,results}=await replayZoneTrials(spec,1,ids,variant.monBuilds,sample);
  for(const [i,seed] of sample.entries()){
    const ref=await engine.runOnce(request,seed,true);
    assert.equal(ref.trace.some(line=>line.includes('eliteWin')),i===1);
    assert.equal(ref.cleared,true);
    assert.equal(ref.meter.won,true);
    assert.equal(ref.battlesWon,1);
    assert.equal(ref.captureAttempts,1);
    assert.equal(ref.zoneLoops,0);
    assert.equal(results[i].cleared,ref.cleared);
    assert.equal(results[i].totalTurns,ref.totalTurns);
  }
});
test('independent batches keep the first measurement, disallow reused seeds and recalculate each category',()=>{
  const row=(wins,start,costScore)=>({ids:[1],monBuilds:[{r:1,s:0,t:1}],_wins:wins,winRate:wins/100,costScore,
    evidence:{wins,start,n:10000,ci95:wilson(wins,10000)}});
  const a=row(8500,100000000,500), duplicate=row(9500,200000000,500);
  const b={...row(8400,300000000,300),ids:[2]};
  const merge=(...xs)=>summarizeHoldouts({cfg:targets[73821]},[{lane:'all'},{lane:'zeroShiny'}],...xs);
  const report=merge([a],[duplicate,b]);
  assert.equal(report.eligible.length,2);
  assert.deepEqual(report.categories.map(x=>[x.minimum,x.peak]),[[300,85],[300,85]]);
  assert.throws(()=>merge([a],[a]),/Overlapping/);
  assert.throws(()=>merge([row(8050,100000000,50)]));
});

test('Elite I replay matches single-attempt engine outcomes and turn counts',async()=>{
  const {spec,engine}=await context(73821);
  const row=readData().bosses.find(x=>x.foeId===73821).elites[1].top10[0];
  const seq=seeds(500000000,16);
  const {request,results}=await replayZoneTrials(spec,1,row.ids,row.monBuilds,seq);
  assert.equal(request.zoneAttempt,true);
  for(const [i,seed] of seq.entries()){
    const ref=await engine.runOnce(request,seed,true);
    assert.equal(ref.cleared,results[i].cleared);
    assert.equal(ref.totalTurns,results[i].totalTurns);
    assert.equal(ref.captureAttempts,Number(ref.cleared));
  }
});

test('only Primal Kyogre I has the new target and the reward cannot enter',async()=>{
  const {g,legal}=await context(73821);
  const data=readData();
  const boss=data.bosses.find(x=>x.foeId===73821);
  assert.deepEqual(data.bosses.flatMap(b=>Object.entries(b.elites).filter(([,x])=>x.repeat).map(([k])=>[b.foeId,k])),[[73821,'1']]);
  assert.equal(boss.elites[1].repeat.minRate,80);
  assert(!legal([73821,709,652,70031,275,71103]));
  assert(!legal([382,709,652,70031,275,71103]));
  assert.equal(validateMegaRaids(data,g).buckets,40);
  const repeat=boss.elites[1].repeat;
  delete boss.elites[1].repeat;
  assert.throws(()=>validateMegaRaids(data,g),/Missing repeat/);
  boss.elites[1].repeat=repeat;
  const union=repeat.union;
  delete repeat.union;
  assert.throws(()=>validateMegaRaids(data,g),/Missing repeat raid union/);
  repeat.union=union;
  const first=boss.elites[1].squads[0].variants[0];
  first.evidence.wins=0;
  assert.throws(()=>validateMegaRaids(data,g));
});
