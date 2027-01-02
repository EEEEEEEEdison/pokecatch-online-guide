// Synthetic, offline bookmark and receipt tests. No dispatch or planner.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {parseProgressBox,pickBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {createProgressBookmark} from '../docs/.vitepress/theme/utils/ugSeedExportPanel.mjs';
import {progressSources,progressVersion} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {generatePair,installCode,prepareDevice,deviceSeed,progressSource,waveRoster} from '../docs/.vitepress/theme/utils/ugSeedDevice.mjs';
import {seedSlots} from '../docs/.vitepress/theme/utils/ugSeedSlots.mjs';
import {createProgressSeedPredictor} from '../docs/.vitepress/theme/utils/ugSeedEngine.mjs';
import {advance,countForm,initialRecord} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';

const day='2026-12-30',at=Date.parse(day+'T12:00Z');
const [old,current,patch]=progressSources;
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
  assert.equal(box.bookmarkVersion,'1.4.2');
  return {box,reads};
}
const open=(pair,box)=>prepareDevice(box,5,{pair,watermark:-1},at);
const record=secret=>({...initialRecord(secret.header,5,null),grant:secret.grant,at,shown:secret.header.shown});

test('reviewed exports can open encounter tables after collection and again the next day',async()=>{
  const pair=await generatePair();
  for(const source of [current,patch])for(let slots=1;slots<=4;slots++)for(let busy=0;busy<=slots;busy++){
    const s=sample(slots,busy),shown=caves.slice(0,slots);
    for(let bay=0;bay<busy;bay++){
      const mons=s.mons.splice(0,3);
      s.under.slots.push({bay,mons,team:mons.map(m=>m.uid),start:at-1000,end:at+1000,theme:shown[bay]});
    }
    const {box,reads}=await download(pair,s,{build:source.build,scripts:[source.script]});
    const secret=await open(pair,box),r=record(secret);
    if(busy){
      assert.deepEqual(reads,[]);
      await assert.rejects(deviceSeed(pair,secret,box,r),/BUSY/);
      assert.throws(()=>advance(r,'2026-12-31',busy,shown,true),/OVERNIGHT/);
    }
    const ready=advance(r,day,busy,shown,true);
    const next=advance(ready,'2026-12-31',busy,shown,true);
    for(const cursor of [ready,next]){
      const seed=await deviceSeed(pair,secret,box,cursor);
      const args={seed,box:waveRoster(box,seed),progress:seed.progress,source:progressSource(box,seed),
        plates:seed.plates,trainerRoll:cursor.layout.trainerRoll,borrowTier:null};
      assert.equal(seedSlots(args).slots,slots);
      assert.equal(seed.n,r.n);
      assert.equal(seed.used.length,cursor===ready?3*busy:0);
      assert.equal(args.source.sha256,source.sha256);
      assert.equal(typeof createProgressSeedPredictor(args),'function');
    }
  }
});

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
  assert.equal(progressVersion,'1.4.2');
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

test('0.6.421 adventure suggestions and drafts never count as dispatches or hide a reroll',async()=>{
  const pair=await generatePair(),s=sample(3,2);
  const options={build:patch.build,scripts:[patch.script]};
  const party=s.mons.slice(6,9).map(m=>m.uid);
  s.road=party;
  const first=await download(pair,s,options);
  assert.deepEqual(first.box.underground.assignments,{road:[6,7,8],raid:[],drafts:[[],[],[]]});
  const before=await open(pair,first.box);
  s.eventTeams={'under:1':party.slice().reverse()};
  const draft=await download(pair,s,options);
  assert.deepEqual(draft.box.underground.assignments,{road:[6,7,8],raid:[],drafts:[[],[8,7,6],[]]});
  const paired=await open(pair,draft.box);
  assert.deepEqual(paired.header,before.header);
  assert.equal(paired.header.layout.sha256,patch.sha256);
  const previous=s.under.next;
  Object.assign(s.under,{next:['frozen','crystal','dark'],seen:{0:['dark']},rr:1});
  const moving=await download(pair,s,{...options,screen:previous,rolling:1});
  assert.deepEqual(moving.reads,[]);
  assert.deepEqual((await open(pair,moving.box)).header.shown,[]);
  const fresh=await download(pair,s,options);
  assert.deepEqual(fresh.reads,['0','1','2']);
  const secret=await open(pair,fresh.box);
  assert.deepEqual(secret.header,{...before.header,shown:s.under.next});
  const r=record(paired);
  assert.throws(()=>advance(r,day,0,s.under.next,true),/SCREEN/);
  const corrected=advance(r,day,0,s.under.next,true,true);
  assert.equal(corrected.n,r.n);
  assert.equal(corrected.sent,r.sent);
  assert.equal(corrected.seq,r.seq+1);
  const seed=await deviceSeed(pair,paired,draft.box,corrected);
  assert.deepEqual(progressSource(draft.box,seed),patch);
  assert.deepEqual(seed.used,[0,1,2,3,4,5]);
  assert.deepEqual(seed.shown,s.under.next);
  assert.equal(seed.rows.length,8);
  await assert.rejects(open(await generatePair(),fresh.box),/PAIR/);
  await assert.rejects(deviceSeed(pair,paired,first.box,r),/STALE/);
});

test('0.6.421 only accepts its exact app and layout, preserving inventory on unmatched sources',async()=>{
  const pair=await generatePair(),s=sample(2,0);
  for(const [build,script] of [[current.build,patch.script],[patch.build,current.script],
    [patch.build,patch.script+'?v=next'],['unknown',patch.script]]){
    const {box,reads}=await download(pair,s,{build,scripts:[script]});
    assert.equal(box.undergroundSeedIssue,'VERSION');
    assert.equal(box.mons.length,32);
    assert.deepEqual(reads,[]);
  }
  const exact={build:patch.build,scripts:[patch.script]};
  const {box}=await download(pair,s,exact);
  const secret=await open(pair,box),r=record(secret);
  assert.equal(r.n,0);
  assert.equal(r.layout.trainerRoll,true);
  for(const other of [old,current]){
    assert.throws(()=>countForm({...r,layout:{...r.layout,sha256:other.sha256}},day),/VERSION/);
    await assert.rejects(deviceSeed(pair,secret,box,{...r,...other,layout:{...r.layout,sha256:other.sha256}}),/VERSION/);
  }
  s.under.top=1;
  assert.equal((await download(pair,s,exact)).box.undergroundSeedIssue,'COUNTER');
  s.under.top=0;s.lastTick=at;
  s.pension={mons:[{mon:{id:113,uid:'helper',level:40},sup:1,at:at-5*3600000}]};
  assert.equal((await download(pair,s,exact)).box.mons.at(-1).support,'ready');
  const mismatch=await download(pair,s,{...exact,scripts:[current.script]});
  assert.equal(mismatch.box.heldSupports[0].id,113);
});
