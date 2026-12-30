import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {bookmark,bookmarkVersion,boxKey,parseBox,pickBox,readBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {seedForBox,seedRules,dayMaterial,parisDay} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';

const time=Date.parse('2026-12-30T07:00:00Z');
const raw=()=>({
  v:2,trainer:{id:'unit-private',since:15},mega:{r0:1},travel:{to:['johto','hoenn','sinnoh','unova','kalos']},
  adv:{badges:['Forêt'],chapter:101,unlocked:102},autoSwitch:false,
  dex:Object.fromEntries([25,564,566,696,698].map(id=>[id,{shiny:id===25}])),seen:{493:true},
  mons:[25,130,49301].map((id,i)=>({uid:'private-'+i,id,shiny:i===0,rank:3,level:90,ban:['thunderbolt'],reg:'kanto'})),
  under:{n:104,sent:8,day:'2026-12-30',slots:[],extra:3,best:15,top:175,rec:1,
    used:Object.fromEntries(Array.from({length:24},(_,i)=>['private-'+(i+1),1])),
    plates:{dragon:1},next:['industrial','crystal','flooded','volcanic']}
});
function pack(save){
  const s=structuredClone(save);
  s.fmt=2;
  s.mz={dx:1,s:[493],w:[],r:['kanto'],m:s.mons.map(({uid,id,level,reg,...rest})=>[uid,id,level,0,0,null,0,rest])};
  s.dex=Object.fromEntries(Object.entries(s.dex).map(([id,d])=>[id,[1,2,0,d.shiny]]));
  delete s.mons;delete s.seen;
  return s;
}
function panel(s,allowed=true){
  const tags=[],files=[],calls=[];
  let guard=0;
  class Dialog { showModal(){} }
  const mock=tag=>{
    const el={tag,append(){},attachShadow(){return {host:this,append(){}};},style:{},setAttribute(){},
      showModal(){},close(){this.onclose();},remove(){},click(){files.push(this.download);}};
    tags.push(el);
    return el;
  };
  let blob;
  const origin='https://pokecatch-online.app';
  const win={BUILD:seedRules.build};win.top=win;
  const doc={body:{append(){}},getElementById(){},createElement:mock,
    get scripts(){guard++;return [{src:origin+seedRules.script}];},
    querySelector(){
      guard++;
      return allowed?{querySelector(css){
        const i=Number(css.match(/data-bay="(\d)"/)[1]);
        return {querySelector:key=>key==='.ug-scene.t-'+(s.under.next[i])};
      }}:null;
    }};
  class LocalURL extends URL{static createObjectURL(file){blob=file;return 'blob:test';}}
  const ctr={location:{origin},window:win,document:doc,navigator:{language:'en'},HTMLDialogElement:Dialog,
    Blob,URL:LocalURL,Date:class extends Date{static now(){guard++;return time;}},setTimeout(){},btoa,
    localStorage:{getItem(k){calls.push(k);return JSON.stringify(s);}}};
  runInNewContext(decodeURIComponent(bookmark.slice(11)),ctr);
  const opt=tags.find(x=>x.tag==='input');
  assert.equal(opt.checked,false);
  assert.equal(calls.length,0);
  return {win,files,calls,guard:()=>guard,error:()=>tags.find(x=>x.tag==='output').textContent,
    choose(v){opt.checked=v;opt.onchange();},
    async go(){tags.filter(x=>x.tag==='button').at(-1).onclick();return blob?JSON.parse(await blob.text()):null;}};
}
const read=b=>parseBox(JSON.stringify(b));
test('ordinary, busy and packed exports never check Underground eligibility',async()=>{
  for(const count of [0,1,4]){
    const save=raw();
    save.under.slots=Array.from({length:count},()=>({mons:[{id:25,level:51},{id:94,level:72,lent:{}}]}));
    save.under.next=['private-hidden'];
    save.pension={mons:[{mon:{id:94,level:45}}]};
    save.candy={run:{mons:[{src:'private-1'}]}};
    for(const input of [save,pack(save)]){
      const p=panel(input,false);
      const output=await p.go();
      assert.deepEqual(output,{...pickBox(save),bookmarkVersion});
      assert.equal(p.guard(),0);
      assert.equal(read(output).mons.length,4+count);
      assert.deepEqual(read(input),read(save));
      assert(!JSON.stringify(output).includes('private'));
      assert.deepEqual(p.files,['pokecatch-box.json']);
    }
  }
});
test('unsupported Underground conditions leave regular export available',async()=>{
  for(const key of ['locked','busy','stale','location','build','done','progress','pool']){
    const s=raw();
    if(key==='locked')delete s.under;
    if(key==='busy')s.under.slots=[{mons:[]}];
    if(key==='stale')s.under.day='2026-12-29';
    if(key==='done'){s.under.sent=10;for(let i=25;i<=30;i++)s.under.used['private-'+i]=1;}
    if(key==='progress')delete s.under.n;
    if(key==='pool')delete s.dex[696];
    const p=panel(s,key!=='location');
    if(key==='build')p.win.BUILD='other';
    p.choose(true);
    assert.equal(await p.go(),null);
    assert.match(p.error(),/Uncheck Underground/);
    p.choose(false);
    assert.deepEqual(await p.go(),{...pickBox(s),bookmarkVersion});
  }
});
test('idle screen must match save; no access to hidden refresh or arithmetic while busy',()=>{
  const s=raw();s.under.slots.push({});
  Object.defineProperty(s.under,'next',{get(){assert.fail();}});
  assert.throws(()=>seedForBox(s,pickBox(s),s.under.day,assert.fail,seedRules,assert.fail),/BUSY/);
  const a=raw();
  assert.throws(()=>seedForBox(a,pickBox(a),a.under.day,()=>a.under.next.slice().reverse(),seedRules,assert.fail),/SCREEN/);
});
test('seeded bookmark recovers exactly the remaining rows, owned offsets and plate forms',async()=>{
  const s=raw();
  for(const input of [s,pack(s)]){
    const p=panel(input);
    p.choose(true);
    const result=await p.go();
    assert(result,p.error());
    const box=read(result),seed=box.undergroundSeed;
    assert.deepEqual(seed.rows.map(x=>x.n),[104,105]);
    assert.deepEqual(seed.rows[1],dayMaterial(s.trainer,105));
    assert.deepEqual(seed.used,[1,2]);
    assert.deepEqual(seed.plates,['fire','dragon']);
    assert.deepEqual(seed.shown,s.under.next);
    assert(!/private|"(uid|trainer|next|since|lent)":/.test(JSON.stringify(result)));
    assert.deepEqual(p.files,['pokecatch-box-underground.json']);
  }
});
test('one to ten remaining, no extra rows, no guesses for spent or missing entries',()=>{
  for(let sent=0;sent<=9;sent++){
    const s=raw();s.under.sent=sent;
    s.under.used=Object.fromEntries(Array.from({length:3*sent},(_,i)=>[i,1]));
    const v=seedForBox(s,pickBox(s),parisDay(time),()=>s.under.next,seedRules,(_,n)=>n);
    assert.deepEqual(v.rows,Array.from({length:10-sent},(_,i)=>104+i));
  }
});
test('bad or excessive fields are isolated from the ordinary import',()=>{
  const s=raw(),box=pickBox(s);
  const seed=seedForBox(s,box,parisDay(time),()=>s.under.next,seedRules,dayMaterial);
  for(const mutate of [v=>v.version++,v=>v.game='other',v=>v.build='wrong',v=>v.day='2026-02-30',
    v=>v.uid=1,v=>v.sent++,v=>v.n=-1,v=>v.n=2**53,v=>v.shown[1]=v.shown[0],v=>v.shown[2]='other',
    v=>v.plates.push('other'),v=>v.plates.push('fire'),v=>v.used.push(1),v=>v.used.push(9),v=>v.rows.reverse(),
    v=>v.rows.pop(),v=>v.rows[0].token='private',v=>v.rows[0].plan[1]=-1,v=>v.rows[1].fight[0]=2**32,
    v=>v.rows[0].loot53='!',v=>v.rows[0].loot53='/'+v.rows[0].loot53.slice(1)]){
    const v=structuredClone(seed);mutate(v);
    const text=JSON.stringify({...box,undergroundSeed:v});
    assert.throws(()=>parseBox(text),/INVALID_UNDERGROUND_SEED/);
    assert.deepEqual(parseBox(text,{ordinaryOnly:true}),read(box));
  }
  assert.throws(()=>read({...box,mons:[],undergroundSeed:seed}),/Invalid Box/);
});
test('only direct local readers get current-day material; old saves, copies, workers and backups stay ordinary',t=>{
  const s=raw(),ordinary=pickBox(s);
  const b={...ordinary,undergroundSeed:seedForBox(s,ordinary,parisDay(time),()=>s.under.next,seedRules,dayMaterial)};
  t.mock.method(Date,'now',()=>time);
  globalThis.localStorage={getItem:key=>key===boxKey?JSON.stringify(b):null};
  t.after(()=>{delete globalThis.localStorage;});
  const local=readBox();
  assert.deepEqual(local.undergroundSeed,b.undergroundSeed);
  for(const copy of [structuredClone(local),{...local},JSON.parse(JSON.stringify(local))])assert.deepEqual(copy,read(ordinary));
  Date.now.mock.mockImplementation(()=>time+86400000);
  assert.equal(local.undergroundSeed,undefined);
  assert.equal(readBox().undergroundSeed,undefined);
  assert.deepEqual(readBox().mons,b.mons);
});
