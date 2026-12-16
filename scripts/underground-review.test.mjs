import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRosterRules, ugDailyTripCap } from '../../sim/analyzers/growth-rules.mjs';
import { captureArceus, createArceusLedger, evaluateArceusConversions } from '../../sim/analyzers/v7-modules.mjs';
import { reviewedSchedule, reviewedGrowth } from '../docs/.vitepress/theme/utils/undergroundProjection.mjs';
import { g, C, plan } from './ug247-engine.mjs';
const read = name => JSON.parse(fs.readFileSync(new URL('../docs/.vitepress/data/' + name + '.json', import.meta.url)));
const report = read('underground-review');
const growth = read('growth-underground');
const forms = new Map(Object.keys(C.LOOT.PLATES).map(type => [type, g.FORMS.plateForm(type)]));
g.Game.load();

test('all plate forms are covered by the Arceus policy', () => {
  assert.equal(forms.size, 17);
  assert.equal(forms.get('fairy'), 49317);
  for (const policy of ['uid', 'conservative']) {
    const deny = createRosterRules(g, policy);
    const allow = createRosterRules(g, policy, { allowArceusUg: true });
    for (const form of [493, ...forms.values(), -1]) {
      assert.equal(deny.legal('ug', [form, 64602, 74751]), false);
      assert.equal(allow.legal('ug', [form, 64602, 74751]), true);
      assert.equal(allow.legal('ug', [form, 49317, 74751]), false);
    }
  }
});

test('17 plates plus Normal, only Poison dilutes a full legendary pool', async () => {
  const kinds = JSON.parse(fs.readFileSync(new URL('ug-daily-fixtures/ug247-replay.json',import.meta.url))).gemKinds;
  assert.equal(kinds[3].length, 17);
  assert(kinds[3].includes('fairy:3'));
  const ledger = createArceusLedger(kinds);
  for (const key of forms.keys()) ledger.platesClaimed.add(key);
  for (let week=1; week<=18; week++) {
    assert(captureArceus(ledger,week,forms.size+1));
    await evaluateArceusConversions({ledger,week,maxWeeks:18,plateForms:forms,remainingT3:180,price:1000,combatGain:async()=>0});
  }
  assert.equal(captureArceus(ledger,19,forms.size+1),null);
  assert.equal(new Set(ledger.arceusUnits.map(u=>u.formId)).size,18);
  assert.equal(ledger.t3DilutionLostGems,10);
  assert.equal(ledger.dynamicGemKinds[3].length,18);
});

test('the reviewed plan preserves certified bodies, teams, 15 openings and quotas', () => {
  const updated=reviewedSchedule(plan,report);
  assert.deepEqual([1,2,3,4].map(n=>ugDailyTripCap(C,n)),[8,9,10,10]);
  for(const [key,p] of Object.entries(updated.profiles)) {
    const source=plan.profiles[key];
    assert.deepEqual(p.q,source.q);
    assert.deepEqual(p.routes.map(r=>r.waves),source.routes.map(r=>r.waves));
    assert.equal(p.routes.length,15);
    assert.deepEqual(p.teams.map(t=>t.ids),source.teams.map(t=>t.ids));
    assert.equal(new Set(p.teams.flatMap(t=>t.bodyIds)).size,30);
    const {resources:r,gemBank}=report.profiles[key];
    const value=Object.entries(gemBank).reduce((sum,[k,n])=>sum+n*C.GEM_PRICE[Number(k.split(':')[1])],r.shards);
    assert(Math.abs(r.eq-value)<0.05);
  }
  assert.equal(report.plateWeights.ancient.fairy,4/26);
  assert.equal(report.plateWeights.galleries.fairy,1/23);
});

test('growth preserves costs and milestones and does not dispatch reserves',()=>{
  const old=read('growth-route');
  const next=reviewedGrowth(old,growth);
  assert.deepEqual(old.actions,next.actions);
  assert.equal(next.ugSlotMilestone.realShardsSpent,1000);
  assert.equal(next.ugSlotMilestone.toTrips,10);
  for (const snap of next.stageSnapshots) {
    const active=snap.ugDetails.filter(x=>x.dispatched);
    assert.equal(active.length,10);
    assert(Math.abs(active.reduce((sum,t)=>sum+t.realShardsDaily,0)-snap.ugDailyRealShards)<0.55);
  }
  for(const stage of next.stages){
    assert.equal(stage.beforeKpi.ugDailyShards,next.stageSnapshots[stage.beforeSnapshotIdx].ugDailyShards);
    assert.equal(stage.afterKpi.ugDailyShards,next.stageSnapshots[stage.afterSnapshotIdx].ugDailyShards);
  }
});
