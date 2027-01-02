// Cost pressure and legal roster checks use only hand-written empty-row replies.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fourBays,hand,later,deeper,ids} from './ug-seed-loan-coverage.fixture.mjs';
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {reteamLayouts} from '../docs/.vitepress/theme/utils/ugSeedReteam.mjs';
import {startSeedDay,readWave} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';

function binding(input,groups,values){
  const legs=groups.map(group=>({slot:group.trip.slot,group}));
  const lists=groups.map((group,i)=>{
    const [choice]=input.guestOptions(group);
    if(!values[i])return [];
    const [supreme,adjustedCandy]=values[i];
    return [{member:group.team[0],choice,result:{geodes:[0,0,0,0,supreme],adjustedCandy}}];
  });
  return {legs,lists};
}
function route(layout){
  const donors=layout.filter(l=>l.group.trip.loan).map(l=>l.slot).sort();
  const receiver=layout.find(l=>!l.group.trip.loan&&ids(l.group.team)!==l.group.trip.order.map(k=>k.split(':')[1]).join('/'));
  return [donors.join(''),receiver.slot];
}

for(const slots of [[0,1,2,3],[2,0,3,1]])test('six donor pairs and both receivers rotate in visible bays '+slots,()=>{
  const {input,groups}=fourBays(slots);
  // The competing binding places the same groups on different bays. The
  // highest single-loan Supreme and then expected Candy determine priority.
  const shuffled=groups.map((g,i)=>({...g,trip:{...g.trip,slot:slots[(i+2)%4],theme:input.shown[slots[(i+2)%4]]}}));
  const first=binding(input,groups,groups.map(()=>[0,1000]));
  const second=binding(input,shuffled,[[0,3],[0,2],[1,0],[0,1]]);
  const plans=reteamLayouts([first,second],[],input);
  const rows=Array.from({length:24},()=>plans.next().value);
  const winners=rows.slice(0,12).map(route);
  assert.equal(winners[0][0],[slots[2],slots[0]].sort().join(''));
  assert.equal(rows[0][0].slot,slots[2]);
  assert.equal(new Set(winners.slice(0,6).map(([pair])=>pair)).size,6);
  assert.equal(new Set(winners.map(r=>r.join(':'))).size,12);
  assert.equal(new Set(rows.map(l=>[l[0].slot,...route(l)].join(':'))).size,24);
});

test('blocked donor and exhausted providers leave their turns to feasible recipients',()=>{
  const {input,groups}=fourBays();
  const b=binding(input,groups,[[1,10],null,[1,10],[1,10]]);
  const layouts=reteamLayouts([b],[],input);
  const top=Array.from({length:6},()=>route(layouts.next().value));
  assert.equal(new Set(top.map(r=>r.join(':'))).size,6);
  assert.ok(top.every(([p])=>!p.includes('1')));
  const reserved=[0,1,2].map(key=>({loan:{owner:b.lists[0][0].choice.trip.loan.owner,key:String(key)}}));
  const allowed=[...reteamLayouts([b],reserved,input)];
  assert.ok(allowed.length>0&&allowed.every(l=>route(l)[0]==='23'));
});

for(const slots of [[0,1,2,3],[3,2,0,1]])test('the last donor pair wins under plate pressure '+slots,async()=>{
  const {input}=fourBays(slots);
  const {quote,seen}=hand(input,later);
  const r=await searchSeedWave({...input,predict:quote});
  assert.deepEqual([r.geodes[4],r.candy],[5,424]);
  assert.deepEqual(r.trips.map(t=>t.slot),slots);
  assert.deepEqual(r.trips[1].order,['77:3','77:6','77:9']);
  assert.deepEqual(r.trips.map(t=>t.fromFloor),[25,75,150,150]);
  assert.deepEqual(r.trips[0].seedResult.plates,['ice']);
  assert.equal(seen.size,24);
  const rows=readWave(input,startSeedDay(input),r);
  assert.equal(new Set(rows.flatMap(t=>t.own)).size,10);
  assert.equal(r.trips[2].loan.key,r.trips[3].loan.key);
  assert.notEqual(r.trips[2].loan.owner,r.trips[3].loan.owner);
  assert.ok(r.stats.reteams<=120&&r.stats.reteamReprices>0);
  assert.equal(r.stats.reteamCalls+r.stats.reteamReprices,720);
});

test('a partial layout cannot win even after a high-value quote',async()=>{
  const {input}=fourBays();
  const {quote,seen}=hand(input,{leg:2,order:'3/7/0'});
  const r=await searchSeedWave({...input,predict:quote});
  assert.ok(seen.has('75|fire,ice')&&seen.size<24);
  assert.equal(r.stats.reteamCalls+r.stats.reteamReprices,720);
  assert.deepEqual([r.geodes[4],r.candy],[4,424]);
  assert.deepEqual(r.trips.map(t=>t.order),input.trips.map(t=>t.order));
});

test('a deep early-pair win remains reachable when fewer donors compete',async()=>{
  const {input}=fourBays();
  const {quote,seen}=hand(input,deeper);
  const r=await searchSeedWave({...input,predict:quote,guestOptions:g=>g.index<2?input.guestOptions(g):[]});
  assert.equal(seen.size,24);
  assert.deepEqual([r.geodes[4],r.candy],[5,424]);
  assert.deepEqual(r.trips[2].order,['77:3','77:0','77:8']);
  assert.deepEqual(r.trips[2].bans,[[],['ember'],[]]);
});
