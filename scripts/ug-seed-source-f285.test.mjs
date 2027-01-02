import test from 'node:test';
import assert from 'node:assert/strict';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {seedSlots} from '../docs/.vitepress/theme/utils/ugSeedSlots.mjs';
import {seedProgress} from '../docs/.vitepress/theme/utils/ugSeedProgress.mjs';

const old=progressSources.find(s=>s.game==='0.6.41');
const current=progressSources.find(s=>s.game==='0.6.42');
const patch=progressSources.find(s=>s.game==='0.6.421');
function snapshot(slots,source){
  const access={underground:true,regions:['kanto','johto','hoenn','sinnoh']};
  const box={eliteProgress:{access},linkTo:null,mons:[],shinyDex:[],underground:{extra:slots-1,slots,top:75,best:0}};
  const progress={v:1,open:31,done:15,fossils:1,plate:true,side:null};
  const seed={version:1,game:source.game,build:source.build,script:source.script,n:20,sent:0,
    shown:['flooded','volcanic','dark','ancient'].slice(0,slots),rows:Array.from({length:Math.min(7+slots,10)},(_,i)=>({n:20+i}))};
  return {source,seed,box,progress,borrowTier:4,plates:[]};
}
test('all verified progress receipts reach the planner with the purchased number of bays',()=>{
  for(const slots of [1,2,3,4])for(const source of [old,current,patch]){
    const got=seedSlots(snapshot(slots,source));
    assert.equal(got.slots,slots);
    assert.equal(got.limit,[8,9,10,10][slots-1]);
  }
});
test('reviewed 0.6.42 and 0.6.421 receipts select the original 0.6.41 pools for 1–4 bays',()=>{
  const a=seedProgress(snapshot(3,old));
  for(const slots of [1,2,3,4])for(const source of [current,patch]){
    const b=seedProgress(snapshot(slots,source));
    assert.deepEqual(b.loot,a.loot);
    for(const theme of ['flooded','industrial','frozen','dark'])for(const from of [1,25,75]){
      assert.deepEqual(b.target(theme,from).wild,a.target(theme,from).wild);
    }
  }
});
test('a 0.6.421 receipt cannot use older script, build or digest values or an unreviewed patch',()=>{
  for(const field of ['game','build','script','sha256'])for(const base of [current,old]){
    assert.throws(()=>seedProgress(snapshot(1,{...patch,[field]:base[field]})),/WRONG_SOURCE/);
  }
  assert.throws(()=>seedProgress(snapshot(4,{...patch,game:'0.6.422'})),/WRONG_SOURCE/);
});
test('unknown and mixed game builds fail before planning and mixed table digests fail before prediction',()=>{
  for(const patch of [{game:old.game},{build:old.build},{script:old.script},{game:'0.6.421'}]){
    const x=snapshot(2,{...current,...patch});
    assert.throws(()=>seedSlots(x),/SEED_VERSION/);
    assert.throws(()=>seedProgress(x),/WRONG_SOURCE/);
  }
  for(const source of [{...current,sha256:old.sha256},{...old,sha256:current.sha256},{...current,sha256:undefined}]){
    assert.throws(()=>seedProgress(snapshot(4,source)),/WRONG_SOURCE/);
  }
});
