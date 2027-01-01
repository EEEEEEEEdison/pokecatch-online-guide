// Synthetic save projections and ordered inputs only. No prediction or game.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {parseProgressBox,parseBox,pickBox,boxKey,readBox,storeBox,boxMembers,undergroundStarts} from '../docs/.vitepress/theme/utils/box.mjs';
import {seedRules,deviceSource,parisDay} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {createBookmark,createProgressBookmark} from '../docs/.vitepress/theme/utils/ugSeedExportPanel.mjs';
import {progressSources,progressDigest,progressVersion,checkLayout,projectProgress} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {generatePair,installCode,deviceVersion,prepareDevice,waveRoster,deviceSeed,progressSource,isDeviceImport} from '../docs/.vitepress/theme/utils/ugSeedDevice.mjs';
import {initialRecord,countForm,advance,recordEvent,beginDay,inspectDays,replaceDays,deviceImport,bindDay,confirmDay,marker} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {reviewedWaveClient} from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';
import * as device from '../docs/.vitepress/theme/utils/ugSeedDevice.mjs';
import {startSeedDay,waveInput} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {restingColours} from '../docs/.vitepress/theme/utils/ugSeedRules.mjs';
import {availability,tripLimit} from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';

const now=Date.parse('2026-12-30T12:00Z');
const day=i=>parisDay(now+86400000*i);
const caves=b=>seedRules.themes.slice(1,1+b);
const expected=[0,8,9,10,10];
const source={...deviceSource,sha256:progressDigest};

function fixture(bays,{sent=bays,busy=bays,loan=true,early=false}={}){
  const mons=Array.from({length:39},(_,i)=>({id:[25,130,184,6,9,3][i%6],uid:'owner-'+i,
    level:100-i,rank:5,reg:'kanto',shiny:false,ban:i===1?['thunderbolt']:[]}));
  for(const [i,id,shiny] of [[0,49301,false],[3,49302,true],[31,49303,false],[32,49304,true]]){
    Object.assign(mons[i],{id,shiny});
  }
  const guest=i=>({uid:'f:friend-'+i+':copy',id:25,level:100,rank:5,lent:{name:'do-not-export'}});
  const used={},slots=[],removed=new Set();
  for(let i=0;i<sent;i++){
    const line=mons.slice(3*i,3*i+3);
    if(loan)line[2]=guest(i);
    for(const m of line)used[m.uid]=1;
    if(i<busy){
      for(const m of line)if(!m.lent)removed.add(m);
      slots.push({bay:bays-1-i,team:line.map(m=>m.uid),mons:line,start:now-50000,
        end:now+(i%2?-1000:5000),res:{unsettled:true},...i===2&&{recalled:now-1}});
    }
  }
  return {v:2,trainer:{id:crypto.randomUUID(),since:77},mons:mons.filter(m=>!removed.has(m)),candy:{run:{mons:[{src:mons[38].uid}]}},
    dex:{565:{},566:{},25:{shiny:true}},seen:early?{}:{493:1},adv:{unlocked:early?53:67,badges:['Forêt'],chapter:50},
    travel:{to:['johto','hoenn','sinnoh',...early?[]:['unova']]},under:{rec:1,top:early?0:150,best:0,extra:bays-1,
      n:200+sent,day:day(0),sent,slots,used,plates:{dark:1},next:busy?['undisclosed']:caves(bays)}};
}
function collected(save){
  const fresh=structuredClone(save);
  for(const row of fresh.under.slots.reverse())fresh.mons.push(...row.mons.filter(m=>!m.lent));
  fresh.under.slots=[];
  fresh.under.next=caves(1+(fresh.under.extra??0));
  return fresh;
}
function stamp(save){return projectProgress(save,pickBox(save),day(0),()=>[],{...seedRules,...source},null,null,parisDay);}
async function download(pair,save,{visible=true,at=now,version=progressVersion,build=deviceSource.build,script=deviceSource.script}={}){
  const pub=await installCode(pair);
  const url=version===progressVersion?createProgressBookmark(pickBox,pub):createBookmark(pickBox,version,pub);
  const origin='https://pokecatch-online.app';
  let blob,clicks=0,resolve;
  const clicked=new Promise(done=>{resolve=done;});
  const window={BUILD:build};window.top=window;
  const board={querySelector(selector){
    const index=Number(selector.match(/data-bay="(\d+)"/)[1]);
    const cave=save.under.next[index];
    return cave?{querySelector:key=>key==='.ug-scene.t-'+cave}:null;
  }};
  const document={body:{append:assert.fail},scripts:[{src:origin+script}],
    querySelector:()=>visible?board:null,createElement:()=>({click(){clicks++;resolve();}})};
  runInNewContext(decodeURIComponent(url.slice(11)),{
    window,location:{origin},document,crypto,TextEncoder,Blob,btoa,atob,Date:class extends Date{static now(){return at;}},
    localStorage:{getItem:()=>JSON.stringify(save)},URL:{createObjectURL(file){blob=file;return 'blob:local';}},
    prompt:assert.fail,alert:assert.fail,confirm:assert.fail,fetch:assert.fail,setTimeout(){}
  });
  await clicked;
  assert.equal(clicks,1);
  const text=await blob.text();
  assert(!text.includes(save.trainer.id)&&!/(owner-|friend-|do-not-export|undisclosed|unsettled)|"(uid|trainer|next|res|start|end|since|stash|states|adv|travel|wb)":/.test(text));
  return text;
}
const open=(pair,box,at=now)=>prepareDevice(box,7,{pair,watermark:-1},at);
const initial=s=>({...initialRecord(s.header,7,null),grant:s.grant,shown:s.header.shown,at:now});
const generate=(pair,secret,box,shown,dayIndex=0,value=0,base=initial(secret))=>
  deviceSeed(pair,secret,box,advance(base,day(dayIndex),value,shown,true));
function view(box,seed){
  const roster=waveRoster(box,seed),members=boxMembers(roster),locked=new Set(seed.used);
  const usable=members.filter((m,i)=>!locked.has(i)&&!roster.factoryIndices.includes(i)&&
    !availability(m,'underground',null,{snapshot:'now'},roster.linkTo));
  const levels=xs=>xs.map(m=>m.level).sort((a,b)=>a-b);
  return {free:levels(usable),locked:levels(seed.used.map(i=>members[i])),colours:[...restingColours(members,seed.used)].sort(),
    starts:undergroundStarts(roster.underground),guestCount:seed.priorGuests,ban:members.find(m=>m.level===99).ban,
    plates:seed.plates,progress:seed.progress,shown:seed.shown,prior:seed.sent,n:seed.n};
}

for(const source of progressSources)for(const b of [1,2,3,4])test(source.game+' receipt and fresh export agree on all remaining rows and identities, bays '+b,async()=>{
  const limit=expected[b],pair=await generatePair(),s=fixture(b),idle=collected(s);
  assert.equal(tripLimit(b),limit);
  const text=await download(pair,s,source),box=parseProgressBox(text);
  assert.equal(box.mons.length,39);
  assert.equal(box.mons.filter(m=>m.source==='under').length,2*b);
  assert(!('progress' in box)&&!('layout' in box));
  const secret=await open(pair,box),record=initial(secret),form=countForm(record,day(0));
  assert.deepEqual([form.slots,form.limit,form.out.teams,form.out.guests,form.remaining],[b,limit,b,b,limit-b]);
  const shown=caves(b);
  assert.throws(()=>advance(record,day(0),b,shown,false),/VERIFY/);
  assert.throws(()=>advance(record,day(0),b+1,shown,true),/COUNTER/);
  assert.throws(()=>advance(record,day(0),b,shown.slice(1),true),/SCREEN/);
  assert.throws(()=>countForm(record,day(1)),/OVERNIGHT/);
  await assert.rejects(deviceSeed(pair,secret,box,record),/BUSY/);
  const back=advance(record,day(0),b,shown,true);
  const seed=await deviceSeed(pair,secret,box,back);
  assert.deepEqual(progressSource(box,seed),source);
  assert.equal(seed.rows.length,limit-b);
  assert.deepEqual(seed.rows.map(r=>r.n),Array.from({length:limit-b},(_,i)=>200+b+i));
  assert.deepEqual(seed.progress,{v:1,open:31,done:15,fossils:3,plate:true,side:null});
  assert.equal(seed.priorGuests,b);
  assert.equal(Object.keys(seed).includes('priorGuests'),false);
  const directBox=parseProgressBox(await download(pair,idle,source));
  const direct=await generate(pair,await open(pair,directBox),directBox,shown);
  assert.deepEqual(view(box,seed),view(directBox,direct));
  assert.equal(view(box,seed).free.length,38-2*b);
  assert.equal(view(box,seed).colours.length,b>1?2:1);
  assert.deepEqual(view(box,seed).ban,['thunderbolt']);
  assert.deepEqual(view(box,seed).plates,['fire','grass','dark']);
  assert(JSON.stringify(seed.rows)===JSON.stringify(direct.rows));
  assert.equal(box.mons.filter(m=>m.source==='under').length,2*b);
  assert.throws(()=>waveRoster(directBox,seed),/STALE/);
  const tomorrow=await generate(pair,secret,box,shown,1,b,back);
  assert.deepEqual([tomorrow.n,tomorrow.rows.length,tomorrow.used,tomorrow.priorGuests],[200+b,limit,[],0]);
  assert.equal(view(box,tomorrow).free.length,38);
  const next=collected(s);
  Object.assign(next.under,{day:day(1),sent:0,used:{}});
  const at=now+86400000,again=parseProgressBox(await download(pair,next,{...source,at}));
  const fresh=await generate(pair,await open(pair,again,at),again,shown,1);
  assert(JSON.stringify(fresh.rows)===JSON.stringify(tomorrow.rows));
  assert.deepEqual(view(box,tomorrow),view(again,fresh));
});

test('daily caps, partial receipt, last slot, next day and gaps for every purchase count',async()=>{
  const pair=await generatePair();
  for(const b of [1,2,3,4]){
    const limit=expected[b],shown=caves(b);
    for(let sent=0;sent<=limit;sent++){
      const save=fixture(b,{sent,busy:0}),header=stamp(save);
      const first=initial({header,grant:'local'});
      assert.equal(header.guests??0,sent);
      if(sent===limit)assert.throws(()=>countForm(first,day(0)),/PAIRED_DONE/);
      else assert.equal(countForm(first,day(0)).remaining,limit-sent);
      const tomorrow=countForm(first,day(1)),gap=countForm(first,day(3));
      assert.deepEqual([tomorrow.min,tomorrow.max,tomorrow.value],[sent,limit,limit]);
      assert.equal(advance(first,day(1),sent,shown,true).n,200+sent);
      assert.equal(advance(first,day(1),limit,shown,true).n,200+limit);
      assert.deepEqual([gap.min,gap.value,gap.max],[0,'',limit*3-sent]);
      assert.throws(()=>advance(first,day(3),'',shown,true),/COUNTER/);
      assert.throws(()=>advance(first,day(3),gap.max+1,shown,true),/COUNTER/);
      assert.equal(advance(first,day(3),gap.max,shown,true).n,200+limit*3);
      assert.equal(advance(first,day(3),0,shown,true).n,200+sent);
    }
    const last=fixture(b,{sent:limit,busy:1});
    const box=parseProgressBox(await download(pair,last)),secret=await open(pair,box),rec=initial(secret);
    assert(countForm(rec,day(0)).finished);
    const returned=advance(rec,day(0),limit,[],true);
    assert.equal(await deviceSeed(pair,secret,box,returned),null);
    assert.throws(()=>countForm(returned,day(0)),/PAIRED_DONE/);
    const next=await generate(pair,secret,box,shown,1,limit,returned);
    assert.deepEqual([next.rows.length,next.n,next.priorGuests],[limit,200+limit,0]);
    const partial=fixture(b,{sent:limit-1,busy:1});
    const ph=stamp(partial);
    assert.deepEqual([ph.out.length,ph.guests,ph.used.length],[1,limit-1,2*(limit-1)]);
    const after=advance(initial({header:ph,grant:'local'}),day(0),limit-1,shown,true);
    const sent=recordEvent(after,{sent:limit,pending:[{}],plates:ph.plates},'send');
    assert(countForm(sent,day(1)).pending);
    assert.throws(()=>advance(sent,day(1),limit,shown,false),/VERIFY/);
    assert.throws(()=>recordEvent(sent,{sent:limit+1,pending:[{}],plates:[]},'send'),/STALE/);
    const done=recordEvent(sent,{sent:limit,pending:[],plates:ph.plates},'collect');
    assert.equal(advance(done,day(1),limit,shown,true).n,200+limit);
  }
});

test('first purchase omitted, no borrowing before Sinnoh, packed dex, visible vs missing screen',async()=>{
  const pair=await generatePair(),s=fixture(1,{sent:0,busy:0,loan:false,early:true});
  delete s.under.extra;
  s.mz={m:s.mons,r:[],w:[],dx:1,s:[]};
  delete s.mons;delete s.seen;
  s.fmt=2;s.dex={567:[1],699:[1]};
  const box=parseProgressBox(await download(pair,s,{visible:false}));
  const secret=await open(pair,box),record=initial(secret);
  assert.deepEqual(record.shown,[]);
  assert.throws(()=>advance(record,day(0),0,[],true),/SCREEN/);
  await assert.rejects(deviceSeed(pair,secret,box,record),/SCREEN/);
  const seed=await generate(pair,secret,box,caves(1));
  assert.deepEqual(seed.progress,{v:1,open:15,done:7,fossils:10,plate:false,side:null});
  assert.deepEqual([seed.rows.length,seed.priorGuests,undergroundStarts(box.underground)],[8,0,[1]]);
  assert.throws(()=>stamp(fixture(1,{early:true})),/COUNTER/);
  const linked=fixture(1,{early:true,loan:false});
  linked.link={to:'sinnoh',side:'to',stash:{private:true}};
  assert.equal(stamp(linked).layout.progress.side,'to');
  linked.link.side='from';
  assert.throws(()=>stamp(linked),/POOL/);
  const west=fixture(2,{busy:0});
  west.link={to:'unova',side:'from'};
  delete west.seen;
  west.wb={live:1};
  assert.equal(stamp(west).layout.progress.side,'from');
  assert.equal(stamp(west).layout.progress.plate,true);
});

test('no progress guess, hidden refresh, clock rollover or manual fallback from contradictory input',async()=>{
  const pair=await generatePair();
  const clean=fixture(2);
  Object.defineProperty(clean.under,'next',{get:assert.fail});
  for(const row of clean.under.slots)Object.defineProperty(row,'res',{get:assert.fail});
  assert.deepEqual(stamp(clean).shown,[]);
  const broken=[
    [s=>delete s.under.n,'COUNTER'],[s=>s.under.sent=10,'COUNTER'],
    [s=>s.under.slots[0].start-=86400000,'BUSY'],[s=>s.under.slots[1].bay=1,'BUSY'],
    [s=>s.under.slots[0].team.reverse(),'BUSY'],[s=>s.under.day=day(-1),'DATE'],
    [s=>delete s.under.top,'UNAVAILABLE'],[s=>delete s.seen,'POOL'],
    [s=>delete s.dex,'POOL'],[s=>s.adv.badges=[],'LOCKED'],[s=>s.travel.to=['sinnoh'],'POOL']
  ];
  for(const [change,reason] of broken){
    const s=fixture(2);change(s);
    const result=parseProgressBox(await download(pair,s));
    assert.equal(result.undergroundSeedIssue,reason);
    assert.equal(result.mons.length,39);
    assert(!isDeviceImport(result));
  }
  const backwards=fixture(2);
  assert.equal(parseProgressBox(await download(pair,backwards,{build:'older'})).undergroundSeedIssue,'VERSION');
  const missing=fixture(2,{busy:0});
  missing.under.next=['dark','dark'];
  assert.equal(parseProgressBox(await download(pair,missing)).undergroundSeedIssue,'UNAVAILABLE');
  const noPhase=fixture(2);noPhase.seen={};noPhase.wb={};
  assert.throws(()=>stamp(noPhase),/POOL/);
  const mismatched=fixture(2);
  mismatched.under.slots[0].bay=2;
  assert.throws(()=>stamp(mismatched),/BUSY/);
});

test('first launch has no counter yet, but a played save cannot silently start over',()=>{
  const s=fixture(1,{early:true,busy:0,sent:0,loan:false});
  delete s.under.n;
  delete s.under.extra;
  assert.equal(stamp(s).n,0);
  s.under.top=1;
  assert.throws(()=>stamp(s),/COUNTER/);
  s.under.top=0;s.under.best=1;
  assert.throws(()=>stamp(s),/COUNTER/);
});

test('the current chapter selects the trainer roll, independent of the highest region',()=>{
  const s=fixture(4,{busy:0});
  s.adv.unlocked=101;
  s.travel.to.push('kalos');
  for(const [chapter,badge] of [[0,'Foudre'],[14,'Plaine'],[31,'Dynamo'],[48,'Pavé'],[66,'Volt'],[84,'Tension']]){
    s.adv.chapter=chapter;
    assert.equal(stamp(s).layout.trainerRoll,false);
    s.adv.badges.push(badge);
    const header=stamp(s);
    assert.equal(header.layout.trainerRoll,true);
    assert(!/badges|chapter|Tension|Foudre/.test(JSON.stringify(header)));
  }
  delete s.adv.chapter;
  assert.throws(()=>stamp(s),/POOL/);
});

test('old pair remains four-bay, mixed files, progress and revisions rejected',async t=>{
  const pair=await generatePair(),s=fixture(4,{busy:0});
  assert.throws(()=>createProgressBookmark(pickBox,''),/PAIR/);
  assert.equal(deviceVersion,'1.3.2');
  Object.assign(s.adv,{unlocked:102,chapter:101});
  s.mega={r0:1};s.travel.to.push('kalos');s.dex[696]={};s.dex[699]={};
  const raw=await download(pair,s);
  const plain=parseBox(raw);
  assert(!isDeviceImport(plain)&&plain.mons.length===39);
  const old=await download(pair,s,{version:deviceVersion});
  for(const parse of [parseBox,parseProgressBox]){
    const box=parse(old),secret=await open(pair,box),legacy=await generate(pair,secret,box,caves(4));
    assert.equal(legacy.progress,undefined);
    assert.equal(legacy.rows.length,6);
    assert.throws(()=>progressSource(box,legacy),/STALE/);
  }
  const box=parseProgressBox(raw),secret=await open(pair,box),header=secret.header;
  await assert.rejects(open(await generatePair(),box),/PAIR/);
  await assert.rejects(open(pair,box,now+86400000),/EXPIRED/);
  for(const mutate of [
    v=>v.mons.reverse(),v=>v.underground.extra=2,v=>v.undergroundDevice.header.layout.progress.fossils=0,
    v=>delete v.undergroundDevice.header.layout,v=>v.bookmarkVersion=deviceVersion,
    v=>v.undergroundDevice.header.layout.trainerRoll=true
  ]){
    const obj=JSON.parse(raw);mutate(obj);
    await assert.rejects(open(pair,parseProgressBox(JSON.stringify(obj))),/PAIR/);
  }
  for(const change of [l=>l.slots=2,l=>l.limit=9,l=>l.sha256='wrong',l=>l.progress.done=31,
    l=>delete l.trainerRoll,l=>l.trainerRoll=1,
    l=>l.progress.extra=0,l=>l.progress.fossils=16,l=>delete l.progress.plate,l=>l.progress.side='from']){
    const fake=structuredClone(header.layout);change(fake);
    assert.throws(()=>checkLayout(fake,box),/SLOTS|VERSION|PROGRESS/);
  }
  const rec=advance(initial(secret),day(0),0,caves(4),true);
  for(const change of [b=>b.mons.reverse(),b=>b.underground.top++,b=>b.underground.extra--,
    b=>b.eliteProgress.access.regions.pop(),b=>b.linkTo='kalos',b=>b.mons[0].rank--]){
    const other=parseProgressBox(raw);change(other);
    await assert.rejects(deviceSeed(pair,secret,other,rec),/STALE/);
  }
  const mismatched=structuredClone(rec);mismatched.layout.progress.fossils=0;
  await assert.rejects(deviceSeed(pair,secret,box,mismatched),/STALE/);
  const verified=await deviceSeed(pair,secret,box,rec);
  assert.throws(()=>progressSource(box,{...verified}),/STALE/);
  assert.throws(()=>waveRoster(box,{...verified}),/STALE/);
  assert.throws(()=>{verified.progress.open=1;},TypeError);
  const req={seed:verified,box,roster:waveRoster(box,verified),revision:7};
  assert.throws(()=>reviewedWaveClient(req,device),/STALE/);
  bindDay(verified,rec);
  const client=reviewedWaveClient(req,device);
  const input={box:client.box,seed:verified,progress:verified.progress,revision:7};
  const args=waveInput(input,startSeedDay(input,day(0)));
  const previous=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  t.after(()=>previous?Object.defineProperty(globalThis,'Worker',previous):delete globalThis.Worker);
  globalThis.Worker=class {
    postMessage(result){this.onmessage({data:{result}});}
    terminate(){}
  };
  const sent=await client.runWave(args);
  assert.deepEqual(sent.source,source);
  assert.equal(sent.trainerRoll,false);
  assert(!('importedBox' in sent||'deviceGrant' in sent.box||'undergroundDevice' in sent.box));
  for(const bad of [{progress:{...verified.progress}},{revision:8},{seed:{...verified}},{box:{...client.box}}])
    await assert.rejects(client.runWave({...args,...bad}),/STALE/);
  assert.throws(()=>reviewedWaveClient({...req,box:{...box}},device),/STALE/);
});

// A transaction stub for the same serialized record/receipt boundaries as IDB.
function storage(t){
  const rows=new Map(),store=new Map();
  const db={close(){},transaction(){
    const tx={abort(){tx.stopped=true;queueMicrotask(()=>tx.onabort());},
      objectStore:()=>({put(v,k){rows.set(k,structuredClone(v));},clear(){rows.clear();},get(k){
        const q={result:structuredClone(rows.get(k))};
        if(k==='record')queueMicrotask(()=>{q.onsuccess();if(!tx.stopped)tx.oncomplete();});
        return q;
      }})};
    return tx;
  }};
  const local={getItem:key=>store.get(key)??null,setItem:(key,v)=>store.set(key,v),removeItem:key=>store.delete(key)};
  for(const [key,value] of Object.entries({indexedDB:{open(){
    const view={result:db};queueMicrotask(()=>view.onsuccess());return view;
  }},localStorage:local})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  return rows;
}
test('same-import storage, replay, multi-tab stale cursor, changes, day roll and clear',async t=>{
  let clock=now;
  t.mock.method(Date,'now',()=>clock);
  const pair=await generatePair(),db=storage(t);
  db.set('installation',{pair,watermark:-1});
  async function commit(txt,rev){
    const box=parseProgressBox(txt);
    const secret=await deviceImport(box,rev,true);
    storeBox(localStorage,secret?{...box,deviceGrant:secret.grant}:box,rev);
    localStorage.removeItem(marker);
    if(await replaceDays(box,rev,()=>true,secret))localStorage.setItem(marker,String(rev));
    return readBox();
  }
  const first=fixture(2,{busy:1});
  const txt=await download(pair,first);
  const box=await commit(txt,7);
  const prior=(await inspectDays(7)).record;
  assert(!/layout|progress":|friend-|deviceGrant|sealed/.test(JSON.stringify(box)));
  const viewOnly=structuredClone(prior);
  viewOnly.layout.progress.fossils=15;
  await assert.rejects(beginDay(viewOnly,2,caves(2),true,box,day(0)),/VERSION/);
  await assert.rejects(beginDay(prior,3,caves(2),true,box,day(0)),/COUNTER/);
  await assert.rejects(beginDay(prior,2,caves(2),false,box,day(0)),/VERIFY/);
  assert.equal((await inspectDays(7)).record.returned,false);
  const today=await beginDay(prior,2,caves(2),true,box,day(0));
  await assert.rejects(beginDay(prior,2,caves(2),true,box,day(0)),/STALE/);
  const reloaded=readBox();
  const other=await beginDay((await inspectDays(7)).record,0,caves(2),true,reloaded,day(0));
  assert(JSON.stringify(today.seed.rows)===JSON.stringify(other.seed.rows));
  const state={sent:3,pending:[{}],plates:today.seed.plates};
  await assert.rejects(confirmDay(bindDay({...today.seed},today.record),7,state,'send'),/STALE/);
  const stale=await download(pair,first,{at:++clock});
  clock++;
  await confirmDay(bindDay(today.seed,today.record),7,state,'send');
  await assert.rejects(confirmDay(bindDay(other.seed,other.record),7,state,'send'),/STALE/);
  await assert.rejects(deviceImport(parseProgressBox(stale),8,true),/STALE/);
  await assert.rejects(deviceImport(parseProgressBox(txt),8,true),/REIMPORT/);
  await confirmDay(today.seed,7,{...state,pending:[]},'collect');
  clock+=86400000;
  const {form,record}=await inspectDays(7);
  assert.deepEqual([form.value,form.min,form.max,form.slots],[3,3,9,2]);
  await assert.rejects(beginDay(record,3,caves(2),false,box,day(1)),/VERIFY/);
  const next=await beginDay(record,3,caves(2),true,box,day(1));
  assert.deepEqual([next.seed.n,next.seed.rows.length,next.seed.used,next.seed.priorGuests],[203,9,[],0]);
  const replacement=fixture(1,{sent:0,busy:0,early:true,loan:false});
  Object.assign(replacement.under,{n:7,day:day(1)});
  const fresh=await commit(await download(pair,replacement,{at:++clock}),8);
  await assert.rejects(beginDay(next.record,0,caves(2),true,box,day(1)),/STALE/);
  const current=await inspectDays(8);
  const start=await beginDay(current.record,0,caves(1),true,fresh,day(1));
  assert.deepEqual([start.seed.n,start.seed.progress.done,start.seed.rows.length],[7,7,8]);
  const plain=await commit(JSON.stringify(pickBox(replacement)),9);
  assert.equal(plain.mons.length,39);
  await assert.rejects(inspectDays(8),/STALE/);
  await assert.rejects(inspectDays(9),/MISSING/);
  localStorage.removeItem(boxKey);await replaceDays(null,10,()=>true);
  assert.equal(db.size,0);
});
