import test from 'node:test';
import assert from 'node:assert/strict';
import {pickBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {waveCandidates} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {runSeedWave} from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';
import {dispatchMembers} from '../docs/.vitepress/theme/utils/undergroundBoxLoans.mjs';
import {partyIssue} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';

const shown=['crystal','dark','ancient','frozen'];
function input(){
  const species=[248,212,462,149,230,94,445,184,609,598];
  const mons=Array.from({length:30},(_,i)=>({id:species[i%10],level:100,rank:i%5}));
  const box=pickBox({mons,under:{extra:3,best:150}});
  return {box,revision:37,shown,used:[],sent:0};
}

test('day locks survive refills and repeated caves, without rolling a daily plan',()=>{
  const state=input();
  for(const count of [4,4,2]){
    const steps=waveCandidates(state);
    assert.equal(steps.length,count);
    assert.equal(new Set(steps.map(s=>s.slot)).size,count);
    for(const [i,step] of steps.entries()){
      assert.equal(step.theme,state.shown[step.slot]);
      assert.equal(step.fromFloor,150);
      assert.equal(step.dispatchOrder,i);
      const team=dispatchMembers(state.box,step);
      assert.ok(!partyIssue('underground',team));
      for(const m of team){
        assert.ok(!state.used.includes(m.index));
        state.used.push(m.index);
      }
    }
    state.sent+=steps.length;
    state.shown=state.sent===4?['industrial','meteor','volcanic','lush']:shown;
  }
  assert.equal(new Set(state.used).size,30);
});

test('keep matching ordinary wave, exclude stale, busy, away and already sent members',()=>{
  const state=input();
  const trips=waveCandidates(state);
  assert.equal(waveCandidates({...state,trips}),trips);
  const [a,b,c,d,e]=trips.flatMap(t=>t.order).map(k=>+k.split(':')[1]);
  state.box.mons[a].source='daycare';
  state.box.mons[b].away=true;
  state.box.factoryIndices=[c];
  state.box.mons[d].source='under';
  state.used=[e];
  const next=waveCandidates({...state,trips});
  assert.ok(next.length);
  assert.ok(next.flatMap(t=>t.order).every(k=>![a,b,c,d,e].includes(+k.split(':')[1])));
  assert.throws(()=>waveCandidates({...state,used:state.box.mons.map((_,i)=>i)}),/NO_SEED_TEAM/);
});

test('terminate dedicated workers on completion, failure or cancellation and send seed only once',async t=>{
  const workers=[];
  const old=globalThis.Worker;
  globalThis.Worker=class {
    constructor(){workers.push(this);}
    postMessage(msg){this.msg=msg;}
    terminate(){this.closed=true;}
  };
  t.after(()=>{if(old)globalThis.Worker=old;else delete globalThis.Worker;});
  const state=input(),events=[];
  state.box.undergroundSeed=state.seed={rows:[]};
  const a=runSeedWave({...state,onProgress:x=>events.push(x.done)});
  const first=workers[0];
  assert.ok(!Object.hasOwn(first.msg.box,'undergroundSeed'));
  assert.deepEqual(first.msg.seed,state.seed);
  first.onmessage({data:{progress:{done:1}}});
  first.onmessage({data:{result:{trips:[]}}});
  assert.deepEqual(await a,{trips:[]});
  assert.deepEqual(events,[1]);
  const b=runSeedWave(state);
  workers[1].onerror();
  await assert.rejects(b,/SEED_WORKER_FAILED/);
  const controller=new AbortController();
  const c=runSeedWave({...state,signal:controller.signal});
  controller.abort();
  await assert.rejects(c,{name:'AbortError'});
  await assert.rejects(runSeedWave({...state,signal:controller.signal}),{name:'AbortError'});
  assert.equal(workers.length,3);
  assert.ok(workers.every(w=>w.closed));
});
