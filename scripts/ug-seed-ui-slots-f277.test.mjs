import assert from 'node:assert/strict';
import test from 'node:test';
import {example,limits,fixed} from './ug-seed-ui-f277.fixture.mjs';
import {startSeedDay,seedDay,waveInput,readWave,confirmTrip,collectWave,correctBays,
  refreshOptions,refreshBays,nextNumber,waveTime} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';

const read=(input,state,cap)=>{
  const args=waveInput(input,state);
  assert.deepEqual(args.progress,input.progress);
  return readWave(input,state,fixed(args,cap));
};
function send(input,state,rows){
  return rows.reduce((s,row)=>confirmTrip(input.seed,s,row),state);
}
function refill(state,offset=0){
  const choices=refreshOptions(state);
  return refreshBays(state).map(k=>k||choices[offset++]);
}
for(const slots of [1,2,3,4])test(slots+' bays: release only confirmed positions, then finish the correct day',()=>{
  const input=example(slots),limit=limits[slots];
  let state=startSeedDay(input);
  assert.equal(state.limit,limit);
  assert.equal(state.samples,12-slots);
  const rows=read(input,state);
  assert.deepEqual(rows.map(r=>r.slot),Array.from({length:slots},(_,i)=>slots-1-i));
  const partial=send(input,state,rows.slice(0,1));
  assert.equal(partial.sent,1);
  assert.equal(partial.used.length,2);
  assert.equal(partial.guests.length,1);
  assert.equal(refreshOptions(partial).length,12-slots);
  assert.deepEqual(refreshBays(partial),[...state.shown.slice(0,-1),'']);
  assert.throws(()=>collectWave(partial,state.shown),/DRAW/);
  assert.throws(()=>collectWave(partial,[]),/DRAW/);
  if(slots>1)assert.throws(()=>collectWave(partial,refill(partial).with(0,refreshOptions(partial)[1])),/DRAW/);
  const next=collectWave(partial,refill(partial));
  state=correctBays(next,refill(partial,1));
  assert.equal(state.elapsed,rows[0].ms);
  assert.equal(nextNumber(input.seed,state),input.seed.n+1);
  assert.deepEqual(state.used,partial.used);
  assert.deepEqual(state.plates,partial.plates);
  assert.deepEqual(state.guests,partial.guests);
  let elapsed=rows[0].ms;
  while(state.sent<limit){
    const wave=read(input,state);
    assert.equal(wave.length,Math.min(slots,limit-state.sent));
    const sent=send(input,state,wave);
    assert.throws(()=>waveInput(input,sent),/WAIT/);
    elapsed+=waveTime(wave);
    state=collectWave(sent,sent.sent===limit?[]:refill(sent));
    assert.equal(state.elapsed,elapsed);
  }
  assert.equal(state.sent,limit);
  assert.equal(state.last,null);
  assert.equal(new Set(state.used).size,state.used.length);
  assert.equal(new Set(state.guests.map(g=>g.owner)).size,state.guests.length);
  assert.throws(()=>waveInput(input,state),/WAIT/);
});

test('no progress from unverified input, no guessed fresh day or extra launch',()=>{
  const q=example(2,8,2);
  const state=startSeedDay(q);
  assert.equal(state.guests.length,2);
  assert.equal(state.sent,8);
  assert.equal(read(q,state).length,1);
  assert.equal(read(q,state)[0].number,9);
  assert.throws(()=>startSeedDay({...q,progress:undefined}),/IMPORT|PROGRESS/);
  assert.throws(()=>startSeedDay(q,'2000-01-01'),/EXPIRED/);
  const tomorrow=example(2);
  assert.equal(startSeedDay(tomorrow).guests.length,0);
  assert.equal(startSeedDay(tomorrow).elapsed,0);
  assert.deepEqual(startSeedDay(tomorrow).used,[]);
  assert.equal(seedDay(new Date('2027-01-01T23:00:00Z')),'2027-01-02');
  for(const size of [1,2,3,4]){
    const end=example(size,limits[size]);
    assert.throws(()=>waveInput(end,startSeedDay(end)),/WAIT/);
  }
});

test('wrong slot, duplicate, quota, regional access, two colours, plate and 24 h checks survive small bays',()=>{
  const q=example(2,2,2);
  q.box.mons[0].id=493;
  q.box.mons[6].id=49301;
  q.box.mons[6].shiny=q.box.mons[0].shiny;
  const state=startSeedDay(q);
  const proposal=fixed(waveInput(q,state));
  assert.throws(()=>readWave(q,state,proposal),/OCCUPIED/);
  q.box.mons[6].shiny=!q.box.mons[0].shiny;
  const rows=readWave(q,state,proposal);
  assert.equal(rows[0].bonus,15);
  assert.equal(rows[1].bonus,0);
  assert.equal(rows[0].guest.owner,'assumed_3');
  assert.deepEqual(rows[0].geodes,[2,0,1,3,1]);
  const limit=86400000-waveTime(rows);
  assert.throws(()=>readWave(q,{...state,elapsed:limit},proposal),/LIMIT/);
  assert.equal(readWave(q,{...state,elapsed:limit-1},proposal).length,2);
  const corrupt=(update,reason)=>{
    const copy=structuredClone(proposal);
    update(copy.trips);
    assert.throws(()=>readWave(q,state,copy),reason);
  };
  corrupt(t=>t[1].slot=2,/MISMATCH/);
  corrupt(t=>t[1].slot=t[0].slot,/MISMATCH/);
  corrupt(t=>t[1].seedResult.plates=['water'],/MISMATCH/);
  corrupt(t=>t[1].order[0]=t[0].order[0],/OCCUPIED/);
  corrupt(t=>t[1].order[0]='77:1',/OCCUPIED/);
  const sent=confirmTrip(q.seed,state,rows[0]);
  assert.throws(()=>confirmTrip(q.seed,sent,rows[0]),/ORDER/);
  const guest=proposal.trips[0];
  guest.loan.owner='one';
  guest.order[2]='loan:77:one:'+guest.loan.key;
  const guests=[1,2,3].map(i=>({owner:'one',key:'other'+i}));
  assert.throws(()=>readWave(q,{...state,guests},proposal),/GUEST/);
  q.progress.open=15;
  q.progress.done=7;
  q.progress.plate=false;
  q.box.eliteProgress.access.regions.pop();
  assert.throws(()=>readWave(q,state,proposal),/REGION/);
});

test('a bought bay requires another approved snapshot, old screens cannot be padded or replayed',()=>{
  const q=example(1,7);
  q.box.underground.extra=1;
  assert.throws(()=>startSeedDay(q),/IMPORT/);
  q.box.underground.slots=2;
  assert.throws(()=>startSeedDay(q),/INVALID_PREFIX|INVALID_SCREEN/);
  const next=example(2,7);
  assert.equal(read(next,startSeedDay(next)).length,2);
  const fresh=example(3);
  const initial=startSeedDay(fresh);
  let s=send(fresh,initial,read(fresh,initial,1));
  s=collectWave(s,refill(s));
  s=send(fresh,s,read(fresh,s,1));
  const returned=collectWave(s,initial.shown);
  assert.deepEqual(returned.shown,initial.shown);
  assert.equal(returned.sent,2);
  assert.equal(returned.used.length,4);
});
