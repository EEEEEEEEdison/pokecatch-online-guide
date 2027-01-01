// Synthetic, offline bookmark and receipt tests. No dispatch or planner.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {parseProgressBox,pickBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {createProgressBookmark} from '../docs/.vitepress/theme/utils/ugSeedExportPanel.mjs';
import {progressSources,progressVersion} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {generatePair,installCode,prepareDevice,deviceSeed,progressSource} from '../docs/.vitepress/theme/utils/ugSeedDevice.mjs';
import {advance,countForm,initialRecord} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';

const day='2026-12-30',at=Date.parse(day+'T12:00Z');
const [old,current]=progressSources;
const origin='https://pokecatch-online.app';
const caves=['dark','volcanic','lush','industrial'];
function sample(slots=4,sent=0){
  const mons=Array.from({length:32},(_,i)=>({uid:'synthetic-'+i,id:25,rank:2,level:i+1,reg:'kanto'}));
  return {v:2,trainer:{id:crypto.randomUUID(),since:10},mons,dex:{565:{}},seen:{493:1},
    adv:{unlocked:67,chapter:50,badges:['Forêt','Pavé']},travel:{to:['johto','hoenn','sinnoh','unova']},
    under:{rec:1,top:0,best:0,day,...slots>1&&{extra:slots-1},sent,...sent&&{n:sent+40},slots:[],
      used:Object.fromEntries(mons.slice(0,3*sent).map(x=>[x.uid,1])),next:caves.slice(0,slots)}};
}
async function download(pair,s,{build=current.build,scripts=[current.script],screen=s.under.next,rolling=-1,hidden=false}={}){
  const code=createProgressBookmark(pickBox,await installCode(pair));
  const window={BUILD:build};window.top=window;
  let blob,clicks=0,resolve;
  const clicked=new Promise(done=>{resolve=done;});
  const reads=[];
  const document={scripts:scripts.map(path=>({src:origin+path})),body:{append:assert.fail},
    createElement:()=>({click(){clicks++;resolve();}}),
    querySelector(selector){
      assert.equal(selector,'#screen-underground.active .ug[data-tab="exp"] [data-ug-bays]');
      if(hidden)return null;
      return {querySelector(css){
        const [,bay]=css.match(/^\.ug-bay\.idle\[data-bay="([0-3])"\]$/);
        return screen[bay]?{_roll:+bay===rolling,querySelector:key=>key==='.ug-scene.t-'+screen[bay]}:null;
      }};
    }};
  const raw=JSON.stringify(s);
  const inspect={parse(text){
    const value=JSON.parse(text);
    value.under.next=new Proxy(value.under.next,{get(t,k){reads.push(k);return t[k];}});
    return value;
  },stringify:JSON.stringify};
  runInNewContext(decodeURIComponent(code.slice(11)),{document,window,location:{origin},JSON:inspect,
    localStorage:{getItem:()=>raw},Blob,crypto,btoa,atob,TextEncoder,Date:class extends Date{static now(){return at;}},
    URL:{createObjectURL(f){blob=f;return 'blob:local';}},alert:assert.fail,confirm:assert.fail,prompt:assert.fail,fetch:assert.fail,setTimeout(){}});
  await clicked;
  assert.equal(clicks,1);
  const text=await blob.text();
  assert(!text.includes(s.trainer.id)&&!/"(uid|next|rr|trainer|since|adv|badges|unsettled|states)":/.test(text));
  const box=parseProgressBox(text);
  assert.equal(box.bookmarkVersion,'1.4.1');
  return {box,reads};
}
const open=(pair,box)=>prepareDevice(box,5,{pair,watermark:-1},at);
const record=secret=>({...initialRecord(secret.header,5,null),grant:secret.grant,at,shown:secret.header.shown});

test('reroll captures only visible idle themes after the animation, without advancing the counter',async()=>{
  const pair=await generatePair(),s=sample(4,8);
  const original=await open(pair,(await download(pair,s)).box);
  const screen=s.under.next;
  Object.assign(s.under,{rr:1,seen:{0:['dark']},next:['crystal',...screen.slice(1)]});
  for(const options of [{screen,rolling:0},{hidden:true}]){
    const {box,reads}=await download(pair,s,options);
    assert.deepEqual(reads,[]);
    const pending=await open(pair,box);
    assert.deepEqual(pending.header.shown,[]);
    assert.equal(advance(record(pending),day,0,s.under.next,true).n,48);
  }
  const stale=await download(pair,s,{screen});
  assert.equal(stale.box.undergroundSeedIssue,'UNAVAILABLE');
  const {box,reads}=await download(pair,s);
  assert.deepEqual(reads,['0','1','2','3']);
  const latest=await open(pair,box);
  assert.deepEqual(latest.header,{...original.header,shown:s.under.next});
  const seed=await deviceSeed(pair,latest,box,record(latest));
  assert.deepEqual(seed.rows.map(r=>r.n),[48,49]);
  assert.deepEqual(progressSource(box,seed),current);
  assert.equal(advance(record(latest),'2026-12-31',10,caves,true).n,50);
  assert.equal(advance(record(latest),'2026-12-31',8,caves,true).n,48);
});

test('0.6.42 first visit, played save, badges, helpers, compression and exhaustion',async()=>{
  const pair=await generatePair();
  const s=sample(1);
  s.lastTick=at;
  s.pension={mons:[{mon:{id:113,uid:'helper',level:40},sup:1,at:at-5*3600000},
    {mon:{id:494,uid:'second',level:40},sup:1,at:at-3600000}]};
  const {mons,...packed}=s;
  Object.assign(packed,{fmt:2,mz:{r:['kanto'],w:[],m:mons.map(({uid,id,level,rank})=>[uid,id,level,0,0,null,0,{rank}])}});
  const {box}=await download(pair,packed);
  assert.equal(box.mons.at(-1).support,'ready');
  assert.equal(box.heldSupports[0].id,494);
  const first=await open(pair,box);
  assert.equal(first.header.n,0);
  assert.equal(first.header.layout.trainerRoll,true);
  assert.deepEqual(first.header,(await open(pair,(await download(pair,s)).box)).header);
  s.adv.badges=['Forêt','Volt'];
  assert.equal((await open(pair,(await download(pair,s)).box)).header.layout.trainerRoll,false);
  s.under.top=5;
  assert.equal((await download(pair,s)).box.undergroundSeedIssue,'COUNTER');
  for(const [slots,limit] of [[1,8],[2,9],[3,10],[4,10]]){
    const done=await download(pair,sample(slots,limit));
    assert.deepEqual(done.reads,[]);
    const end=record(await open(pair,done.box));
    assert.throws(()=>countForm(end,day),/PAIRED_DONE/);
    const next=advance(end,'2026-12-31',limit,caves.slice(0,slots),true);
    assert.deepEqual([next.n,next.sent],[40+limit,0]);
  }
});

test('reject unpaired or cross-bundle material without losing the ordinary inventory',async()=>{
  const pair=await generatePair(),s=sample(2,1);
  assert.equal(progressVersion,'1.4.1');
  for(const mismatch of [{build:old.build},{scripts:[old.script]},{scripts:[current.script+'?x=1']},
    {scripts:[current.script,current.script]},{build:'unknown'}]){
    const {box}=await download(pair,s,mismatch);
    assert.equal(box.undergroundSeedIssue,'VERSION');
    assert.equal(box.mons.length,32);
  }
  const {box}=await download(pair,s),secret=await open(pair,box),r=record(secret);
  await assert.rejects(open(await generatePair(),box),/PAIR/);
  await assert.rejects(prepareDevice(box,5,{pair,watermark:at},at),/REIMPORT/);
  await assert.rejects(prepareDevice(box,5,{pair,watermark:-1},at+86400000),/EXPIRED/);
  for(const delta of [{game:old.game},{build:old.build},{script:old.script},
    {layout:{...r.layout,sha256:old.sha256}},{layout:undefined}]){
    assert.throws(()=>countForm({...r,...delta},day),/VERSION/);
  }
  const other={...r,game:old.game,build:old.build,script:old.script,layout:{...r.layout,sha256:old.sha256}};
  await assert.rejects(deviceSeed(pair,secret,box,other),/VERSION/);
  const seed=await deviceSeed(pair,secret,box,r);
  Object.assign(seed,{game:old.game,build:old.build,script:old.script});
  assert.throws(()=>progressSource(box,seed),/VERSION/);
});
