import assert from 'node:assert/strict';
import test from 'node:test';
import {createRenderer,h,shallowReactive,nextTick} from 'vue';
import {marker,bindDay} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {useSeedWave} from '../docs/.vitepress/theme/utils/ugSeedUiSession.mjs';
import {kindOf} from './ug-seed-cycle-fixture.mjs';
import {example,fixed,limits} from './ug-seed-ui-f277.fixture.mjs';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const view=createRenderer({createElement:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){}});
function mount(t,q,approved=true){
  const events=new Map();
  const storage=new Map([[marker,String(q.revision)]]);
  const environment={
    localStorage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)},
    window:{setInterval:()=>1,clearInterval(){},addEventListener:(k,v)=>events.set(k,v),removeEventListener(){}},
    document:{addEventListener(){},removeEventListener(){}}
  };
  const restore=[];
  for(const [key,value] of Object.entries(environment)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    restore.push(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  // The record is an in-memory stand-in. No IndexedDB calls or persistence.
  if(approved)bindDay(q.seed,{revision:q.revision,grant:'fixture'});
  const calls=[];
  const props=shallowReactive({box:q.box,revision:q.revision,seed:q.seed,friendship:80,loanCount:3,
    runWave:async args=>{calls.push(args);return fixed(args);}});
  let ui;
  const app=view.createApp({setup(){ui=useSeedWave(props);return ()=>h('div');}});
  app.mount({});
  t.after(()=>{app.unmount();for(const reset of restore)reset();});
  return {...ui,props,events,calls,storage};
}

for(const count of [1,2,3,4])test(count+' bays: verified in-memory progress, guests, forecast and final proposal',async t=>{
  const q=example(count,1,1),ui=mount(t,q);
  assert.equal(ui.blocked.value,'');
  await ui.calculate();
  await flush();
  assert.deepEqual(ui.calls.map(kindOf),['main','prepare','range']);
  assert.ok(ui.calls.every(a=>a.progress===q.progress));
  assert.equal(ui.calls[0].priorLoans.length,1);
  assert.equal(ui.calls[1].priorLoans.length,1);
  assert.equal(ui.calls[2].forecastState.guests.length,2);
  assert.equal(ui.range.value.paths.length,12-count);
  assert.equal(ui.range.value.paths[0].count,limits[count]-1-count);
  assert.equal(ui.history.value.length,0);
  await ui.cycle.advance(0);
  await flush();
  assert.deepEqual(ui.calls.slice(-2).map(kindOf),['change','range']);
  assert.equal(ui.rows.value[0].floor,355);
  assert.ok(ui.calls.at(-1).forecastState.plates.includes('ice'));
  assert.equal(ui.state.value.sent,1);
  assert.equal(ui.state.value.guests.length,1);
  const last=example(count,limits[count]-1,1);
  bindDay(last.seed,{revision:last.revision,grant:'next'});
  Object.assign(ui.props,{...last,friendship:undefined});
  await nextTick();
  assert.equal(ui.rows.value.length,0);
  await ui.calculate();
  assert.equal(ui.rows.value.length,1);
  assert.equal(ui.rows.value[0].number,limits[count]);
  assert.equal(ui.range.value,null);
  assert.equal(ui.calculation.value,null);
  assert.equal(kindOf(ui.calls.at(-1)),'main');
});

test('an external field or a different revision is not an approved session',async t=>{
  const q=example(2),ui=mount(t,q,false);
  assert.equal(ui.blocked.value,'IMPORT');
  await ui.calculate();
  const wrong=example(4);
  bindDay(wrong.seed,{revision:999,grant:'another'});
  ui.props.box=wrong.box;
  ui.props.seed=wrong.seed;
  await nextTick();
  assert.equal(ui.blocked.value,'IMPORT');
  assert.equal(ui.calls.length,0);
});

test('daily-cap imports produce neither empty rewards nor another request',async t=>{
  const q=example(1,8);
  const ui=mount(t,q);
  await ui.calculate();
  assert.equal(ui.state.value.sent,8);
  assert.equal(ui.calls.length,0);
  assert.equal(ui.history.value.length,0);
  assert.equal(ui.range.value,null);
  ui.props.seed.day='2000-01-01';
  ui.events.get('focus')();
  assert.equal(ui.blocked.value,'EXPIRED');
});

test('three-bay range cancellation, stale response, no complete route, failure and day change',async t=>{
  const q=example(3),ui=mount(t,q);
  let held,release;
  ui.props.loanCount=0;
  ui.props.runWave=async args=>{
    if(!args.forecastState)return fixed(args);
    held=args;
    args.onProgress({done:4,total:9});
    return new Promise(resolve=>{release=resolve;});
  };
  await ui.calculate();
  assert.deepEqual(ui.calculation.value,{stage:'day',progress:{done:4,total:9}});
  ui.cancel();
  assert.ok(held.signal.aborted);
  release(fixed(held));
  await flush();
  assert.equal(ui.range.value,null);
  assert.equal(ui.rows.value.length,0);
  ui.props.runWave=async args=>args.forecastState?{paths:[{count:1}]}:fixed(args);
  await ui.calculate();
  await flush();
  assert.deepEqual(ui.range.value.paths,[]);
  assert.equal(ui.rows.value.length,3);
  ui.props.runWave=async args=>{if(args.forecastState)throw Error('forecast');return fixed(args);};
  await ui.calculate();
  await flush();
  assert.equal(ui.range.value.failed,true);
  assert.equal(ui.rows.value.length,3);
  ui.props.runWave=async()=>{throw Error('NO_SEED_TEAM');};
  await ui.calculate();
  assert.equal(ui.error.value,'EMPTY');
  assert.equal(ui.state.value.sent,0);
  ui.storage.delete(marker);
  ui.events.get('focus')();
  assert.equal(ui.blocked.value,'STALE');
});
