import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderer,h,shallowReactive} from 'vue';
import * as play from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {useSeedWave,spentKey} from '../docs/.vitepress/theme/utils/ugSeedUiSession.mjs';
import {runSeedWave,reviewedWaveClient} from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';
import {scenarioScreen} from '../docs/.vitepress/theme/utils/ugSeedRange.mjs';
import {seedSlots,stateRows} from '../docs/.vitepress/theme/utils/ugSeedSlots.mjs';
import {bindDay,advance,initialRecord,recordEvent} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {progressDigest} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {deviceSource} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {partyIssue,beingOf} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import {withGuest} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {conditions,freshDay,afterVisit} from '../docs/.vitepress/theme/utils/undergroundBoxPage.mjs';
import {example,fixed} from './ug-seed-ui-f277.fixture.mjs';
import {sample} from './ug-seed-play.fixture.mjs';
import {example as ordinary} from './box-underground-example.mjs';
import {dispatch,playRequest,claim,changedVisit} from '../docs/.vitepress/theme/utils/undergroundPlay.mjs';
import {kindOf} from './ug-seed-cycle-fixture.mjs';

const caves=['industrial','crystal','meteor','lush'];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function checkRequest(data){
  const state=data.forecastState??data;
  const n=state.pending?.length??1;
  return stateRows(data.seed,state.shown,state.used,state.plates,
    state.sent-(state.pending?.length??0),n,seedSlots(data));
}

// Echo the serialized payload. No thread, engine or planner execution.
function echo(t){
  const before=globalThis.Worker;
  globalThis.Worker=class {
    postMessage(data){this.onmessage({data:{result:data}});}
    terminate(){}
  };
  t.after(()=>{if(before)globalThis.Worker=before;else delete globalThis.Worker;});
}

for(const slots of [1,2,3,4])for(const trainerRoll of [true,false]){
  test(slots+' bays, badge '+trainerRoll+': reviewed screen feeds first wave, both loan calls and range',async t=>{
    echo(t);
    const q=example(slots,1,1);
    const {seed,revision,box}=q,original=[...seed.shown];
    const record={revision,grant:'fixture',layout:{trainerRoll}};
    bindDay(seed,record);
    const client=reviewedWaveClient({...q,roster:{...box}},{
      waveRoster(){assert.fail('second pickup');},
      checkProgressReceipt(x,y){assert.equal(x,seed);assert.equal(y,record);},
      progressSource(b,x){assert.equal(b,box);assert.equal(x,seed);return deviceSource;}
    });
    const input={...q,box:client.box};
    const start=play.startSeedDay(input);
    const visible=caves.slice(0,slots);
    const run=args=>client.runWave({...args,workerLimit:1,borrowTier:4});
    // A raw mismatch still fails the original first-screen comparison.
    const forged=await run({...play.waveInput(input,start),shown:visible});
    assert.throws(()=>checkRequest(forged),/INVALID_SCREEN/);
    const revised=play.correctScreen(seed,start,visible);
    const args=play.waveInput(input,revised);
    const main=await run(args);
    assert.deepEqual(main.shown,visible);
    assert.equal(checkRequest(main)[0].n,seed.n);
    const {trips:base}=fixed(args);
    const {menus}=fixed({...args,loanCycle:{base,count:1}});
    const selected=base.with(0,menus[0][0]);
    const rows=play.readWave(input,revised,fixed({...args,loanCycle:{base,selected}}));
    const pending=play.confirmTrip(seed,revised,rows[0]);
    for(const message of [main,await run({...args,loanCycle:{base,count:1}}),
      await run({...args,loanCycle:{base,selected}}),await run({...input,forecastState:pending})]){
      assert.equal(message.trainerRoll,trainerRoll);
      assert.equal(checkRequest(message)[0].n,seed.n);
      assert.deepEqual(message.seed.shown,visible);
      assert.deepEqual(message.progress,q.progress);
      assert.equal(message.seed.sent,1);
      assert.deepEqual(message.seed.used,start.used);
      assert.ok(!('grant' in message));
    }
    if(slots>1){
      const idle=play.correctScreen(seed,pending,visible.with(0,original[0]));
      const changed=await run({...input,forecastState:{...idle,sentScreen:['untrusted']}});
      assert.deepEqual(changed.forecastState.sentScreen,visible);
      assert.deepEqual(changed.forecastState.shown,idle.shown);
      assert.equal(checkRequest(changed)[0].n,seed.n);
      assert.equal(changed.trainerRoll,trainerRoll);
      assert.equal(changed.forecastState.sent,2);
      const draws=scenarioScreen(changed.forecastState,0,0);
      const resumed=play.collectWave(idle,draws);
      const next=await run(play.waveInput(input,resumed));
      assert.deepEqual(next.shown,draws);
      assert.deepEqual(next.used,pending.used);
      assert.equal(checkRequest(next)[0].n,seed.n+1);
    }
    assert.deepEqual(seed.shown,original);
    assert.deepEqual(start.shown,original);
    assert.equal(play.nextNumber(seed,revised),seed.n);
    assert.equal(play.nextNumber(seed,pending),seed.n+1);
    assert.equal(pending.guests.length,2);
    assert.equal(rows[0].bonus,15);
    assert.deepEqual(pending.plates,['fire','ice']);
  });
}

test('visible corrections keep busy slots, departure masks, locks and clocks across repeated rerolls',()=>{
  const q=sample(),start=play.startSeedDay(q);
  for(const bad of [[],[...caves,'bad'],caves.with(0,'bad'),caves.with(0,caves[1])])
    assert.throws(()=>play.correctScreen(q.seed,start,bad),/DRAW/);
  const args=play.waveInput(q,start);
  const rows=play.readWave(q,start,fixed(args));
  const sent=play.confirmTrip(q.seed,start,rows[0]);
  assert.throws(()=>play.correctScreen(q.seed,sent,caves),/DRAW/);
  const first=play.correctScreen(q.seed,sent,caves.with(3,sent.shown[3]));
  const again=play.correctScreen(q.seed,first,['industrial','dark','meteor','ancient']);
  for(const key of ['pending','sent','guests','elapsed','used','plates','limit'])
    assert.deepEqual(again[key],sent[key]);
  assert.deepEqual(play.refreshBays(again),['industrial','dark','meteor','']);
  assert.throws(()=>play.collectWave(again,again.shown.with(3,'volcanic')),/DRAW/);
  assert.throws(()=>play.collectWave(again,again.shown.with(0,'lush').with(3,'crystal')),/DRAW/);
  for(let i=0;i<8;i++){
    const screen=scenarioScreen(again,i,0);
    assert.ok(!sent.shown.includes(screen[3]));
    assert.equal(play.collectWave(again,screen).elapsed,rows[0].ms);
  }
  const next=play.collectWave(again,again.shown.with(3,'crystal'));
  assert.throws(()=>play.correctBays(next,next.shown.with(3,'volcanic')),/DRAW/);
  assert.equal(play.correctBays(next,next.shown.with(3,'lush')).elapsed,rows[0].ms);
  const fresh=play.correctScreen(q.seed,next,start.shown);
  assert.equal(fresh.last,null);
  assert.equal(fresh.sent,1);
  assert.equal(fresh.elapsed,rows[0].ms);
  assert.equal(play.nextNumber(q.seed,fresh),1202);
  assert.deepEqual(fresh.shown,q.seed.shown);
});

for (const slots of [1,2,3,4]) test(slots+' bays: only a verified same-day idle record permits a new opening',()=>{
  const {seed,revision,progress}=example(slots,2);
  const today='2027-01-01',later='2027-01-02';
  const layout={progress,slots,limit:[0,8,9,10,10][slots],trainerRoll:slots%2===0,sha256:progressDigest};
  const log={...initialRecord({...seed,day:today,layout},revision,null),grant:'fixture',at:0,shown:seed.shown};
  const shown=caves.slice(0,slots);
  assert.throws(()=>advance(log,today,0,shown,true),/SCREEN/);
  assert.throws(()=>advance(log,today,0,shown,false,true),/VERIFY/);
  assert.throws(()=>advance(log,today,0,[],true,true),/SCREEN/);
  assert.throws(()=>advance(log,today,0,shown.with(0,'missing'),true,true),/SCREEN/);
  if(slots>1)assert.throws(()=>advance(log,today,0,shown.with(0,shown[1]),true,true),/SCREEN/);
  assert.throws(()=>advance({...log,shown:[]},today,0,shown,true,true),/SCREEN/);
  assert.throws(()=>advance({...log,out:{teams:1,guests:0},shown:[]},today,2,shown,true,true),/SCREEN/);
  assert.throws(()=>advance(log,later,2,shown,true,true),/SCREEN/);
  assert.throws(()=>advance(log,today,1,shown,true,true),/COUNTER/);
  const updated=advance(log,today,0,shown,true,true);
  assert.deepEqual(updated,{...log,shown,seq:1});
  assert.deepEqual(advance(updated,today,0,shown,true,true),updated);
  const sent=recordEvent(updated,{sent:3,plates:['fire'],pending:[{slot:0}]},'send');
  assert.throws(()=>advance(sent,today,0,seed.shown,true,true),/STALE/);
  const done=recordEvent(sent,{sent:3,plates:['fire'],pending:[]},'collect');
  assert.throws(()=>advance(done,today,0,seed.shown,true,true),/STALE/);
  const next=advance(done,later,3,seed.shown,true);
  assert.equal(next.n,seed.n+1);
  assert.equal(next.sent,0);
  assert.deepEqual(next.plates,['fire']);
});

const renderer=createRenderer({createElement:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){}});
function mount(t) {
  const store=new Map(),events=new Map(),calls=[],queue=new Map();
  const environment={
    localStorage:{getItem:key=>store.get(key),setItem:(k,v)=>store.set(k,v)},
    window:{setInterval:()=>1,clearInterval(){},addEventListener:(k,v)=>events.set(k,v),removeEventListener(){}},
    document:{addEventListener(){},removeEventListener(){}}
  };
  const previous=Object.keys(environment).map(k=>[k,globalThis[k]]);
  Object.assign(globalThis,environment);
  const props=shallowReactive({...sample(),loanCount:3,runWave(args){
    calls.push(args);
    const task=queue.get(kindOf(args));
    if(!task)return Promise.resolve(fixed(args));
    queue.delete(kindOf(args));
    task.input=args;
    return task.promise;
  }});
  let ui;
  const app=renderer.createApp({setup(){ui=useSeedWave(props);return ()=>h('section');}});
  app.mount({});
  t.after(()=>{app.unmount();for(const [k,v] of previous)globalThis[k]=v;});
  function hold(key){const task=Promise.withResolvers();queue.set(key,task);return task;}
  return {...ui,props,store,events,calls,hold};
}

for(const stage of ['main','prepare','range','change'])test('confirmation discards a late '+stage+' response, including after a guest switch',async t=>{
  const ui=mount(t),held=ui.hold(stage);
  const promise=ui.calculate();
  await flush();
  const change=stage==='change'?ui.cycle.advance(0):null;
  ui.editBays('idle');
  assert.equal(held.input.signal.aborted,true);
  assert.deepEqual(ui.rows.value,[]);
  assert.deepEqual(ui.cycle.menus.value,[]);
  assert.equal(ui.range.value,null);
  ui.draws.value=[...caves];
  await ui.collect();
  await flush();
  const freshRange=ui.range.value,freshRows=ui.rows.value;
  held.resolve(fixed(held.input));
  await promise;await change;await flush();
  assert.equal(ui.rows.value,freshRows);
  assert.equal(ui.range.value,freshRange);
  assert.deepEqual(ui.rows.value.map(r=>r.theme),[...caves].reverse());
  assert.equal(ui.cycle.menus.value[0][0].theme,caves[3]);
  assert.equal(ui.store.has(spentKey),false);
  assert.equal(ui.state.value.sent,0);
  assert.equal(ui.calls.at(-1).forecastState.shown[0],caves[0]);
});

test('an unspent manual correction cannot outlive a spend marker from another tab',async t=>{
  const ui=mount(t);
  ui.editBays('idle');ui.draws.value=[...caves];
  await ui.collect();await flush();
  ui.store.set(spentKey,String(ui.props.revision));
  ui.events.get('storage')({key:spentKey});
  assert.equal(ui.blocked.value,'STALE');
  assert.equal(ui.rows.value.length,0);
  assert.equal(ui.range.value,null);
});

for(const size of [1,2,3,4])test(size+' bays: corrections leave one last departure and preserve UID locks through collection',()=>{
  const limit=[0,8,9,10,10][size],q=example(size,limit-1,1);
  const start=play.startSeedDay(q),next=play.correctScreen(q.seed,start,caves.slice(0,size));
  const args=play.waveInput(q,next),result=fixed(args);
  assert.equal(result.trips.length,1);
  const reused=structuredClone(result);
  reused.trips[0].order[0]='77:0';
  assert.throws(()=>play.readWave(q,next,reused),/OCCUPIED|DUPLICATE_FAMILY/);
  const [row]=play.readWave(q,next,result);
  assert.equal(row.number,limit);
  const sent=play.confirmTrip(q.seed,next,row);
  assert.throws(()=>play.correctScreen(q.seed,sent,sent.shown),/WAIT/);
  assert.throws(()=>play.collectChangedScreen(q.seed,sent,sent.shown),/WAIT/);
  const end=play.collectWave(sent,[]);
  assert.equal(end.sent,limit);
  assert.equal(end.used.length,start.used.length+2);
  assert.deepEqual(end.guests.map(x=>x.owner),['assumed_1','assumed_'+limit]);
  assert.throws(()=>play.waveInput(q,end),/WAIT/);
});

test('partial launch: idle correction never collects, rebooks or drops a switched guest',async t=>{
  const ui=mount(t);
  await ui.calculate();await flush();
  await ui.cycle.advance(0);
  await ui.sendWave(1);
  const prior=ui.state.value,confirmed=ui.rows.value;
  assert.deepEqual(prior.plates,['fire','ice']);
  ui.draws.value[3]='crystal';
  ui.editBays('idle');ui.stopEditing();
  assert.equal(ui.draws.value[3],'crystal');
  ui.editBays('idle');
  ui.draws.value=[...caves];await ui.collect();
  assert.equal(ui.error.value,'DRAW');
  assert.equal(ui.state.value,prior);
  ui.draws.value[3]=prior.shown[3];
  await ui.collect();
  assert.equal(ui.rows.value,confirmed);
  assert.equal(ui.state.value.pending,prior.pending);
  assert.equal(ui.history.value.length,0);
  assert.equal(ui.state.value.elapsed,0);
  assert.equal(ui.calls.at(-1).forecastState.sent,1);
  assert.deepEqual(ui.calls.at(-1).forecastState.shown,ui.state.value.shown);
  assert.equal(ui.state.value.guests.length,1);
  ui.draws.value[3]='lush';
  await ui.collect();await flush();
  assert.equal(ui.history.value.length,1);
  assert.equal(ui.history.value[0].ms,4800000);
  assert.equal(ui.rows.value[0].n,1202);
  assert.equal(ui.state.value.sent,1);
  const previous=ui.state.value;
  ui.editBays('idle');
  ui.draws.value=[...ui.seed.value.shown];await ui.collect();await flush();
  assert.equal(ui.state.value.elapsed,previous.elapsed);
  assert.equal(ui.history.value.length,1);
  assert.deepEqual(ui.rows.value.map(r=>r.theme),[...ui.seed.value.shown].reverse());
  assert.equal(ui.rows.value[0].n,1202);
  assert.equal(ui.state.value.last,null);
});

test('collection after an in-game reroll is explicit and counted once; expiry blocks edits',async t=>{
  const ui=mount(t);
  await ui.calculate();await flush();await ui.sendWave(4);
  ui.editBays('idle');assert.equal(ui.editing.value,false);
  const sent=ui.state.value;
  ui.draws.value=[...sent.shown];
  await ui.collect();assert.equal(ui.error.value,'DRAW');
  ui.editBays('returned');ui.draws.value=[...sent.shown];
  await ui.collect();await flush();
  assert.equal(ui.state.value.sent,4);
  assert.equal(ui.history.value.length,1);
  assert.equal(ui.state.value.elapsed,4440000);
  assert.equal(ui.rows.value[0].n,1205);
  assert.equal(ui.state.value.last,null);
  await ui.collect();
  assert.equal(ui.history.value.length,1);
  ui.editBays('idle');ui.props.seed.day='2000-01-01';ui.events.get('focus')();
  assert.equal(ui.blocked.value,'EXPIRED');
  assert.equal(ui.editing.value,false);
});

test('a corrected first screen never reuses an ordinary proposal or changes its import',async t=>{
  echo(t);
  const q=sample(),before=play.startSeedDay(q),visible=q.seed.shown.with(0,'meteor');
  const initialTrips=[fixed(play.waveInput(q,before)).trips[0]];
  const input={...q,initialTrips},original=play.waveInput(input,before);
  assert.equal(original.trips.length,1);
  const revised=play.correctScreen(q.seed,before,visible),args=play.waveInput(input,revised);
  assert.deepEqual(args.trips,[]);
  assert.ok(Object.isFrozen(args.shown));
  const wire=await runSeedWave(args);
  assert.equal(checkRequest(wire)[0].n,q.seed.n);
  assert.equal(q.seed.shown[0],'volcanic');
  assert.throws(()=>checkRequest({...wire,shown:before.shown}),/INVALID_SCREEN/);
  assert.throws(()=>checkRequest({...wire,used:[1,1]}),/INVALID_PREFIX/);
});

test('ordinary form retains the committed prefix and excludes duplicates on the revised screen',()=>{
  const {box,revision}=sample();
  const out={revision,now:0,trips:[{slot:0,theme:'industrial',claim:55,end:54,order:['77:0','77:1','77:2']}]};
  const form={...freshDay(box),simulation:true,returned:true,themes:caves,resume:out};
  assert.equal(conditions(form,box).context.undergroundResume,out);
  assert.deepEqual(conditions(form,box).target.themes,caves);
  assert.equal(conditions({...form,themes:caves.with(2,'industrial')},box).target,null);
  assert.equal(afterVisit(out,[0],60).trips[0].claim,60);
  assert.equal(out.trips[0].claim,55);
});

test('ordinary four-bay reroll cuts replay at collection, preserving the actual prefix and old draw rules',()=>{
  const q=ordinary(30,4);
  q.mode='underground';
  q.context={simulation:true,snapshot:'new-day',goal:{stones:[],candy:true}};
  Object.assign(q.target,{slots:4,maxTrips:10,starts:[1]});
  const trip={theme:'flooded',slot:0,fromFloor:1,order:['12:0','12:1','12:2'],bans:[[],[],[]],minutes:10,eq:20};
  const log={...dispatch(playRequest(q,null),null,[trip]),replay:{start:0}};
  assert.throws(()=>claim(q,{...log,draws:caves}),/INVALID_REFRESH/);
  assert.throws(()=>changedVisit(q,log,caves.with(0,caves[1])),/CONFLICTING_THEMES/);
  assert.throws(()=>changedVisit(q,log,caves.with(0,'?')),/UNKNOWN_THEME/);
  const result=changedVisit(q,log,caves);
  assert.equal(result.replay,undefined);
  assert.equal(result.minute,10);
  assert.equal(result.pending,false);
  const again=changedVisit(q,result,q.target.themes);
  assert.equal(again.minute,10);
  for(const quality of ['quick','standard','deep']){
    const args=playRequest({...q,quality},result);
    assert.deepEqual(args.target.themes,caves);
    assert.equal(args.resume.trips.length,1);
    assert.deepEqual(args.resume.trips[0].order,trip.order);
    assert.throws(()=>dispatch(args,result,[{...trip,theme:'industrial'}]),/REUSED_TODAY/);
  }
  assert.equal(log.pending,true);
  assert.equal(log.history[0].next,undefined);
});

test('Primal, Mega and both Arceus colours share team limits with guest slots',()=>{
  const q=sample(),input=play.waveInput(q,play.startSeedDay(q));
  const group={team:[{id:73821},{id:9},{id:149}],trip:{},index:0};
  for(const id of [73821,73831,73841,70031,77191]){
    assert.equal(beingOf({id}),'mega');
    const guest={id,source:'loan',shiny:true};
    assert.equal(partyIssue('underground',[group.team[0],guest,group.team[2]]),'MEGA_LIMIT');
    assert.equal(withGuest(input,group,guest,1),null);
  }
  assert.equal(partyIssue('underground',[{id:382},{id:383},{id:73841}]),null);
  assert.equal(partyIssue('underground',[{id:493},{id:49302,shiny:true},{id:3}]),'DUPLICATE_FAMILY');
  const state=play.startSeedDay(q),output=fixed(input);
  q.box.mons[0].id=73831;
  output.trips[0].loan.id=73821;
  assert.throws(()=>play.readWave(q,state,output),/INVALID_LOANS/);
  output.trips[0].loan.id=70031;
  assert.throws(()=>play.readWave(q,state,output),/MEGA_LIMIT/);
});
