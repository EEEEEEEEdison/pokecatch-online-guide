// Synthetic projections only. No battle, prediction or dispatch is invoked.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {parseBox,pickBox,boxMembers,readBox,storeBox,boxKey,bookmark,undergroundStarts} from '../docs/.vitepress/theme/utils/box.mjs';
import {deviceSource,parisDay,seedRules,seedForBox} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {createBookmark} from '../docs/.vitepress/theme/utils/ugSeedExportPanel.mjs';
import {generatePair,installCode,prepareDevice,deviceSeed,deviceVersion,waveRoster} from '../docs/.vitepress/theme/utils/ugSeedDevice.mjs';
import {initialRecord,advance,countForm,bindDay,inspectDays,replaceDays,confirmDay,beginDay,deviceImport,hasDays,marker} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {startSeedDay,waveInput} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {restingColours} from '../docs/.vitepress/theme/utils/ugSeedRules.mjs';
import {availability} from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import {formRoster} from '../docs/.vitepress/theme/utils/ugSeedArceus.mjs';

const now=Date.parse('2026-12-30T12:00Z'),day=i=>parisDay(now+i*86400000);
const caves=seedRules.themes.slice(4,8);
function fixture(sent=4){
  const list=Array.from({length:40},(_,i)=>({uid:'self-'+i,id:[25,130,184,6,9,3][i%6],level:100-i,rank:5,
    shiny:i%3===2,reg:'kanto',ban:i===1?['thunderbolt']:[]}));
  for(const [i,id,shiny] of [[0,49301,false],[2,49302,true],[10,49303,false],[11,49304,true]])Object.assign(list[i],{id,shiny});
  const loan=i=>({uid:'f:sender-'+i+':guest',id:25,lent:{from:'sender-'+i,name:'private'},level:100,rank:5});
  const teams=[[list[0],list[1],loan(1)],[list[2],list[3],list[4]],[list[5],loan(2),list[6]],[list[7],list[8],list[9]]];
  const slots=teams.map((mons,i)=>({team:mons.map(m=>m.uid),mons,bay:[2,0,3,1][i],theme:seedRules.themes[i],
    start:now-80000+i,end:now+(i%2?60000:-60000),res:{unclaimed:'private'},...i===2&&{recalled:now-500}}));
  const used=Object.fromEntries([...teams.flat(),...list.slice(10,10+3*(sent-4))].map(m=>[m.uid,1]));
  return {v:2,mons:list.slice(10),trainer:{id:crypto.randomUUID(),since:17},mega:{r0:1},
    candy:{run:{mons:[{src:list[39].uid}]}},travel:{to:['johto','hoenn','sinnoh','unova','kalos']},
    adv:{badges:['Forêt'],chapter:101,unlocked:102},seen:{493:true},dex:{564:{},566:{},696:{},698:{},25:{shiny:true}},
    under:{slots,day:day(0),extra:3,sent,n:100+sent,next:['unseen'],top:160,best:15,rec:1,plates:{dark:1},used}};
}
function collected(s){
  const fresh=structuredClone(s);
  // Collect in another order so comparisons cannot accidentally rely on offsets.
  for(const slot of fresh.under.slots.reverse())fresh.mons.push(...slot.mons.filter(m=>!m.lent));
  Object.assign(fresh.under,{slots:[],next:caves});
  return fresh;
}
async function download(pair,s,at=now){
  const url=pair?createBookmark(pickBox,deviceVersion,await installCode(pair)):bookmark;
  const origin='https://pokecatch-online.app';
  let file,clicks=0,done;
  const wait=new Promise(resolve=>{done=resolve;});
  const window={BUILD:deviceSource.build};window.top=window;
  const document={body:{append:assert.fail},scripts:[{src:origin+deviceSource.script}],querySelector:()=>null,
    createElement:t=>{assert.equal(t,'a');return {click(){clicks++;done();}}}};
  runInNewContext(decodeURIComponent(url.slice(11)),{location:{origin},window,crypto,TextEncoder,Blob,document,btoa,atob,
    URL:{createObjectURL(blob){file=blob;return 'blob:fixture';}},Date:class extends Date{static now(){return at;}},
    localStorage:{getItem:()=>JSON.stringify(s)},alert:assert.fail,prompt:assert.fail,confirm:assert.fail,fetch:assert.fail,setTimeout(){}});
  await wait;
  const str=await file.text();
  assert.equal(clicks,1);
  assert(!str.includes(s.trainer.id)&&!/(self-|sender-|unseen|private|unclaimed)|"(uid|trainer|next|res|start|end|states|sealedKey|since)":/.test(str));
  return str;
}
const open=(pair,box,revision=7)=>prepareDevice(box,revision,{pair,watermark:-1},now);
const initial=secret=>({...initialRecord(secret.header,7,null),grant:secret.grant,shown:secret.header.shown,at:now});
const stats=(box,seed)=>{
  const state=startSeedDay({box,revision:7,seed},seed.day);
  const stock=boxMembers(box);
  const locks=state.used.map(i=>stock[i].level).sort((a,b)=>a-b);
  const free=stock.filter((m,i)=>!state.used.includes(i)&&!box.factoryIndices.includes(i)&&
    !availability(m,'underground',null,{snapshot:'now'},box.linkTo)).map(m=>m.level).sort((a,b)=>a-b);
  return {locks,free,colour:[...restingColours(stock,state.used)].sort(),guests:state.guests,
    starts:undergroundStarts(box.underground),bans:stock.find(m=>m.level===99).ban};
};
test('first in-flight import and collected export agree on trips 5–10, both colours, factory and anonymous loans',async()=>{
  const s=fixture(),pair=await generatePair(),text=await download(pair,s),box=parseBox(text);
  assert.equal(box.bookmarkVersion,'1.3.2');
  assert.equal(box.mons.length,40);
  assert.equal(box.mons.filter(m=>m.source==='under').length,10);
  const secret=await open(pair,box),record=initial(secret);
  assert.deepEqual(secret.header.out,[[2,30,31,null],[0,32,33,34],[3,35,null,36],[1,37,38,39]]);
  assert.equal(secret.header.guests,2);
  assert.deepEqual(secret.header.shown,[]);
  assert.deepEqual(countForm(record,day(0)).out,{teams:4,guests:2});
  await assert.rejects(deviceSeed(pair,secret,box,record),/BUSY/);
  assert.throws(()=>advance(record,day(0),4,caves,false),/VERIFY/);
  assert.throws(()=>advance(record,day(0),5,caves,true),/COUNTER/);
  assert.throws(()=>advance(record,day(0),4,[],true),/SCREEN/);
  assert.throws(()=>advance(record,day(0),4,caves.map(()=>caves[0]),true),/SCREEN/);
  assert.throws(()=>advance(record,day(1),4,caves,true),/OVERNIGHT/);
  const accepted=advance(record,day(0),4,caves,true);
  const resumed=bindDay(await deviceSeed(pair,secret,box,accepted),accepted);
  const roster=waveRoster(box,resumed);
  assert.throws(()=>waveRoster(parseBox(text),resumed),/STALE/);
  assert.equal(box.mons.filter(m=>m.source==='under').length,10);
  assert(!roster.mons.some(m=>m.source==='under'));
  const fresh=parseBox(await download(pair,collected(s))),other=await open(pair,fresh);
  const direct=await deviceSeed(pair,other,fresh,advance(initial(other),day(0),0,caves,true));
  assert.notDeepEqual(roster.mons.map(m=>m.level),fresh.mons.map(m=>m.level));
  assert.deepEqual(resumed.rows.map(row=>row.n),[104,105,106,107,108,109]);
  assert(JSON.stringify(resumed.rows)===JSON.stringify(direct.rows));
  assert.deepEqual(resumed.plates,direct.plates);
  const summary=stats(roster,resumed);
  assert.deepEqual(summary,stats(fresh,direct));
  assert.deepEqual(summary.locks,[91,92,93,94,95,96,97,98,99,100]);
  assert.equal(summary.free.length,29);
  assert.deepEqual(summary.bans,['thunderbolt']);
  assert.deepEqual(summary.colour,[false,true]);
  const args={box:roster,revision:7,seed:resumed};
  const input=waveInput(args,startSeedDay(args,day(0)));
  assert.equal(input.priorLoans.length,2);
  assert.equal(new Set(input.priorLoans.map(m=>m.owner)).size,2);
  assert.equal(input.sent,4);assert.equal(input.trips.length,0);
  const next=advance(accepted,day(1),4,caves,true);
  const day2=bindDay(await deviceSeed(pair,secret,box,next),next);
  assert.equal(day2.n,104);
  assert.deepEqual(day2.used,[]);
  const newStock=waveRoster(box,day2);
  assert.equal(stats(newStock,day2).free.length,39);
  assert.equal(stats(newStock,day2).guests.length,0);
  const faces=formRoster(newStock)([{...newStock.mons[0],index:0}]).forms.faces;
  assert(faces.some(m=>m.id===49301)&&faces.every(m=>!m.shiny));
});

test('partly returned, recalled and compressed teams keep every used offset without reading the next caves',async()=>{
  const pair=await generatePair(),s=fixture();
  const back=s.under.slots.shift();
  s.mons.push(...back.mons.filter(m=>!m.lent));
  const projected=seedForBox(s,pickBox(s),day(0),assert.fail,{...seedRules,...deviceSource},()=>null,true,parisDay);
  assert.equal(projected.guests,2);
  assert.equal(projected.out.length,3);
  const {mons,...packed}=s;
  packed.fmt=2;packed.mz={r:['kanto'],w:[],m:mons.map(({uid,id,level,reg,...rest})=>[uid,id,level,0,null,null,0,rest])};
  const secret=await open(pair,parseBox(await download(pair,packed)));
  assert.equal(secret.header.used.length,10);
  assert.deepEqual(secret.header.used,Array.from({length:10},(_,i)=>30+i));
  assert.deepEqual(secret.header.out,projected.out);
  const tomorrow=structuredClone(s);
  tomorrow.under.day=day(1);
  assert.equal(parseBox(await download(pair,tomorrow,now+86400000)).undergroundSeedIssue,'BUSY');
  assert.equal(parseBox(await download(null,s)).undergroundSeedIssue,'BUSY');
});

test('reject incomplete mappings, wrong day, spoofed busy receipt, changed save or mismatched browser',async()=>{
  const pair=await generatePair();
  for(const change of [
    u=>u.slots[0].team.reverse(),u=>u.slots[0].bay=u.slots[1].bay,u=>u.slots[1].start-=86400000,
    u=>{delete u.used['self-1'];u.used.other=1;},
    u=>{const m=u.slots[0].mons[0];m.lent=true;},u=>u.slots[0].mons.pop()
  ]){
    const s=fixture();change(s.under);
    const box=parseBox(await download(pair,s));
    assert.equal(box.undergroundSeedIssue,'BUSY');
    assert(box.mons.length>=39);
  }
  const s=fixture(),raw=await download(pair,s),box=parseBox(raw),secret=await open(pair,box);
  await assert.rejects(open(await generatePair(),box),/PAIR/);
  const corrupt=JSON.parse(raw);
  corrupt.undergroundDevice.header.out[0][1]=0;
  await assert.rejects(open(pair,parseBox(JSON.stringify(corrupt))),/PAIR/);
  for(const change of [
    b=>b.mons[0].level--,b=>b.underground.top++,b=>b.mons.reverse(),b=>b.factoryIndices=[],
    b=>b.mons[30].source='box'
  ]){
    const bad=parseBox(raw);change(bad);
    await assert.rejects(deviceSeed(pair,secret,bad,advance(initial(secret),day(0),4,caves,true)),/STALE/);
  }
});

test('all ten dispatched while busy requires explicit receipt, no eleventh trip, then genuine next-day continuation',async()=>{
  const pair=await generatePair(),box=parseBox(await download(pair,fixture(10)));
  const secret=await open(pair,box),first=initial(secret);
  assert(countForm(first,day(0)).finished);
  assert.throws(()=>advance(first,day(0),10,[],false),/VERIFY/);
  const back=advance(first,day(0),10,[],true);
  assert.equal(await deviceSeed(pair,secret,box,back),null);
  assert.throws(()=>countForm(back,day(0)),/PAIRED_DONE/);
  const seed=await deviceSeed(pair,secret,box,advance(back,day(1),10,caves,true));
  assert.deepEqual([seed.sent,seed.n,seed.rows.length],[0,110,10]);
  assert.deepEqual(seed.used,[]);
});

function storage(t){
  const map=new Map(),rows=new Map();
  const db={close(){},transaction(){
    const tx={abort(){tx.aborted=true;queueMicrotask(()=>tx.onabort());},
      objectStore:()=>({put(v,k){rows.set(k,structuredClone(v));},clear(){rows.clear();},get(key){
        const q={result:structuredClone(rows.get(key))};
        if(key==='record')queueMicrotask(()=>{q.onsuccess();if(!tx.aborted)tx.oncomplete();});
        return q;
      }})};
    return tx;
  }};
  const env={indexedDB:{open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}},
    localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
  for(const [key,value] of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  return rows;
}
test('an update uses the new grant, isolates parked receipts, rejects old tabs and does not rewind confirmations',async t=>{
  let clock=now;
  t.mock.method(Date,'now',()=>clock);
  const rows=storage(t),pair=await generatePair();
  rows.set('installation',{pair,watermark:-1});
  async function importFile(file,id){
    const box=parseBox(file);
    const secret=await deviceImport(box,id,true);
    storeBox(localStorage,secret?{...box,deviceGrant:secret.grant}:box,id);
    localStorage.removeItem(marker);
    if(await replaceDays(box,id,()=>true,secret))localStorage.setItem(marker,String(id));
    return readBox();
  }
  const s=fixture(),idle=collected(s);
  Object.assign(idle.under,{n:100,sent:0,used:{}});
  const oldBox=await importFile(await download(pair,idle),7);
  const old=await beginDay((await inspectDays(7)).record,0,caves,true,oldBox,day(0));
  bindDay(old.seed,old.record);
  const busy=await download(pair,s,++clock);
  const box=await importFile(busy,8);
  assert(hasDays(8)&&!hasDays(7));
  assert(!JSON.stringify(box).includes('deviceGrant'));
  await assert.rejects(confirmDay(old.seed,7,{sent:1,plates:[],pending:[1]},'send'),/STALE/);
  await assert.rejects(beginDay(old.record,0,caves,true,oldBox,day(0)),/STALE/);
  const {record}=await inspectDays(8);
  const next=await beginDay(record,4,caves,true,box,day(0));
  assert.equal(next.seed.n,104);
  assert.equal((await inspectDays(8)).form.sent,4);
  await assert.rejects(beginDay(record,4,caves,true,box,day(0)),/STALE/);
  const stale=await download(pair,s,++clock);
  clock++;
  await confirmDay(bindDay(next.seed,next.record),8,{sent:5,plates:[],pending:[{}]},'send');
  await assert.rejects(deviceImport(parseBox(stale),9,true),/STALE/);
  await assert.rejects(deviceImport(parseBox(busy),9,true),/REIMPORT/);
  const plain=await download(null,s,++clock);
  const ordinary=await importFile(plain,9);
  assert.equal(ordinary.undergroundSeedIssue,'BUSY');
  assert(!hasDays(8)&&!hasDays(9));
  assert.equal(rows.get('record').confirmed,5);
  assert(rows.has('sealed'));
  await assert.rejects(inspectDays(9),/MISSING/);
  await assert.rejects(inspectDays(8),/STALE/);
  const different=fixture(8);
  different.under.n=56;
  await importFile(await download(pair,different,++clock),10);
  const switched=await inspectDays(10);
  assert.equal(switched.record.n,56);
  assert.notEqual(switched.record.grant,record.grant);
  localStorage.removeItem(boxKey);localStorage.removeItem(marker);
  await replaceDays(null,11,()=>true);
  assert.equal(rows.size,0);
});
