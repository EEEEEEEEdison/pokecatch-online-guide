import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { simulatorImport } from './simulator-snapshot.mjs';
import reference from '../docs/.vitepress/data/simulator/win-reference.json' with {type:'json'};
import oldReference from '../docs/.vitepress/data/win-reference.json' with {type:'json'};
import {pityCounter as publicPity} from '../docs/.vitepress/theme/utils/captureClock.mjs';
import {bossOnly as publicBossOnly,winModel as publicModel} from '../docs/.vitepress/theme/utils/winModes.mjs';

// Run the same import mapping as Vite in this test process. The entry points
// are intentionally different from the other consumers of the combat code.
test('simulator runs its own verified snapshot and rejects pre-update messages', async t => {
  const hooks=registerHooks({resolve(source,context,next){
    return next(simulatorImport(source,context.parentURL)??source,context);
  }});
  t.after(()=>{hooks.deregister();delete globalThis.self;});
  const editor=new URL('../docs/.vitepress/theme/components/WinRateView.vue',import.meta.url);
  const load=path=>import(new URL(simulatorImport(path,editor.href),editor));
  const {winModel,bossOnly,defaultMember}=await load('../utils/winModes.mjs');
  assert.ok(bossOnly && winModel.includes(reference.sha256) && winModel.endsWith(':active'));
  assert.equal(publicBossOnly,true);
  assert.ok(['0.6.41','0.6.42'].includes(reference.version));
  assert.ok(publicModel.includes(oldReference.sha256));
  assert.notEqual(winModel,publicModel);
  const legacyModel='win/1:0.6.342:89eb0ac82c:9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b:fixed';
  assert.equal(simulatorImport('./winRate.mjs','/theme/utils/eliteBox.mjs'),undefined);
  assert.equal(publicPity('zone',150),'legTries');
  assert.equal(publicPity('mega',71501),'mc');
  const {pityCounter,auditedBuild}=await load('../utils/captureClock.mjs');
  // The capture-clock audit is separate from battle calibration.
  const audited=auditedBuild(reference,reference);
  assert.equal(pityCounter('zone',150),audited?'legTries':null);
  assert.equal(pityCounter('mega',71501),audited?'mc':null);
  const {teamSimulation}=await load('../utils/teamSimulation.mjs');
  const q={mode:'elite',encounter:'zone',tier:0,target:150,night:false,autoSwitch:true,
    seed:2026,runs:100,team:[{...defaultMember(248),ban:[]}],zoneApproach:true};
  assert.equal(teamSimulation({version:1,request:q}).request.zoneApproach,true);
  const messages=[];
  globalThis.self={postMessage:m=>messages.push(m)};
  await import('../docs/.vitepress/theme/utils/winRate.worker.mjs');
  const send=(request,model=winModel)=>{
    self.onmessage({data:{model,request}});
    assert.ok(messages.every(m=>m.model===winModel));
    return messages.pop();
  };
  assert.equal(send(q,legacyModel).error,'model');
  assert.equal(send(q,publicModel).error,'model');
  assert.equal(send(q).error,true);
  const {wins,turns,...request}=reference.samples.find(row=>row.target===150&&row.tier===0&&row.team.length===6);
  assert.equal(wins,92);
  const {result}=send(request);
  assert.equal(result.n,100);
  assert.equal(result.wins,wins);
});

test('Vite entries use the same snapshot for native Windows paths and normalized IDs',()=>{
  for(const [file,source] of [['eliteRecommend.worker.mjs','../eliteBox.mjs'],
    ['eliteCompute.worker.mjs','./computeBlock.mjs'],['winRate.worker.mjs','./winRate.mjs'],
    ['eliteSimulation.mjs','./boxTeam/simulationLink.mjs'],['EliteBoxSettings.vue','../utils/eliteBoxGuest.mjs']]){
    for(const dir of ['D:\\guide\\theme\\','/guide/theme/']){
      assert.equal(simulatorImport(source,dir+file),source+'?simulator');
    }
  }
  assert.equal(simulatorImport('./computeBlock.mjs','D:\\guide\\compute.worker.mjs'),undefined);
});

test('changing the requested battle model replaces a warm worker even at the same Box revision',async t=>{
  const {createRecommendationClient}=await import('../docs/.vitepress/theme/utils/boxTeam/recommendationClient.mjs');
  const models=[];
  const client=createRecommendationClient({workerFactory(model){
    models.push(model);
    return {terminate(){},postMessage({id}){this.onmessage({data:{id,result:{status:'complete'}}});}};
  }});
  t.after(()=>client.dispose());
  for(const eliteModel of [undefined,'verified','verified','upgraded',undefined]){
    const request={mode:'elite',revision:1,context:{eliteModel}};
    assert.equal((await client.start(request).result).status,'complete');
  }
  assert.deepEqual(models,[undefined,'verified','upgraded',undefined]);
});
