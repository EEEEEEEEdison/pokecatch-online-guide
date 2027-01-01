import assert from 'node:assert/strict';
import test from 'node:test';
import {reactive,toRaw} from 'vue';
import {example} from './ug-seed-ui-f277.fixture.mjs';
import {bindDay} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {deviceSource} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {reviewedWaveClient,runSeedWave} from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';
import {startSeedDay,waveInput} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';

// Keep the six-field projection and all other state identical across badges.
function receipt(layout){
  const {box,seed,progress,revision}=example(2,2,1);
  const original=reactive(box);
  const record={revision,grant:'private',layout:{progress,...layout}};
  const approved=JSON.stringify(record.layout);
  bindDay(seed,record);
  const device={
    waveRoster(b,s){
      assert.equal(b,original);
      assert.equal(s,seed);
      return {...b};
    },
    checkProgressReceipt(s,r){
      if(s!==seed||r.grant!==record.grant||approved!==JSON.stringify(r.layout))throw new Error('STALE');
    },
    progressSource(b,s){
      if(b!==original||s!==seed)throw new Error('STALE');
      return {...deviceSource,sha256:'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'};
    }
  };
  const roster=device.waveRoster(original,seed);
  const q={seed,revision,box:original,roster};
  function open(){
    const client=reviewedWaveClient(q,device);
    const input={box:client.box,seed,revision,progress,priorGuests:seed.priorGuests};
    return {run:client.runWave,args:{...waveInput(input,startSeedDay(input)),borrowTier:null}};
  }
  return {open,q,device,record};
}

function echo(t){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  const counts={sent:0,closed:0};
  globalThis.Worker=class{
    postMessage(data){counts.sent++;this.onmessage({data:{result:structuredClone(data)}});}
    terminate(){counts.closed++;}
  };
  t.after(()=>prior?Object.defineProperty(globalThis,'Worker',prior):delete globalThis.Worker);
  return counts;
}

test('old progress receipts and non-boolean values cannot opt into badge-aware queries',()=>{
  for(const layout of [{},{trainerRoll:null},{trainerRoll:0},{trainerRoll:1},{trainerRoll:'false'}]){
    const {q,open}=receipt(layout);
    q.seed.trainerRoll=true;
    q.box.trainerRoll=true;
    assert.throws(open,/INVALID_PROGRESS/);
  }
});

test('only the checked layout supplies the badge; changing a bound receipt invalidates later waves',async t=>{
  const counts=echo(t);
  const {q,record,device,open}=receipt({trainerRoll:false});
  const {run,args}=open();
  assert.throws(()=>reviewedWaveClient({...q,box:toRaw(q.box)},device),/STALE/);
  await assert.rejects(run({...args,trainerRoll:true}),/STALE/);
  await assert.rejects(runSeedWave({...args,seed:{...args.seed},trainerRoll:false}),/UNSUPPORTED_PROGRESS/);
  bindDay(q.seed,{...record,layout:{...record.layout,trainerRoll:true}});
  await assert.rejects(run(args),/STALE/);
  bindDay(q.seed,{...record,layout:null});
  await assert.rejects(run(args),/STALE/);
  assert.deepEqual(counts,{sent:0,closed:0});
});

test('switch true → false → true at the same revision, keeping the layout and extra fields local',async t=>{
  const counts=echo(t);
  const clients=[true,false].map(trainerRoll=>{
    const {q,open}=receipt({trainerRoll,extra:'private'});
    q.seed.trainerRoll=!trainerRoll;
    q.roster.trainerRoll=!trainerRoll;
    return open();
  });
  for(const i of [0,1,0]){
    const {run,args}=clients[i];
    const data=await run({...args,layout:{trainerRoll:i===1}});
    assert.equal(data.trainerRoll,i===0);
    assert.deepEqual(Object.keys(data.progress).sort(),['done','fossils','open','plate','side','v']);
    assert.equal(JSON.stringify(data).match(/"trainerRoll"/g).length,1);
    assert.doesNotMatch(JSON.stringify(data),/"(private|grant|layout|priorGuests)"/);
    assert.equal(data.priorLoans.length,1);
  }
  assert.deepEqual(counts,{sent:3,closed:3});
});
