import test from 'node:test';
import assert from 'node:assert/strict';
import {seedProgress} from '../docs/.vitepress/theme/utils/ugSeedProgress.mjs';
import {targets,rules} from '../docs/.vitepress/theme/utils/ugBoxModel.mjs';
import {seedForBox,seedRules,seedSources} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {createSeedRowCache,createProgressSeedPredictor} from '../docs/.vitepress/theme/utils/ugSeedEngine.mjs';
import {freePlates,seedLootBands,seedRewards,seedSubdrop,takeSeedPlate} from '../docs/.vitepress/theme/utils/ugSeedEngineLoot.mjs';
import {drawPool} from '../docs/.vitepress/theme/utils/undergroundLootTables.mjs';
import {loanPool} from '../docs/.vitepress/theme/utils/undergroundLoanPool.mjs';
import {initialTeams,credited} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {allocator,assumedFriends,overQuota} from '../docs/.vitepress/theme/utils/undergroundBoxLoans.mjs';

const source={...seedSources[0],sha256:'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'};
const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
const configs=[
  [15,7,0,false,'sinnoh','to',0],
  [31,15,1,true,'unova','from',75],
  [63,63,15,true,null,null,150]
];
function sample(i){
  const [open,done,fossils,plate,linkTo,side,top]=configs[i];
  const access={underground:true,regions:regions.filter((r,j)=>done>>j&1)};
  const box={eliteProgress:{access},linkTo,mons:[],shinyDex:[],underground:{extra:i+1,top,best:0}};
  return {source,box,progress:{v:1,open,done,fossils,plate,side},borrowTier:4,plates:[]};
}

test('Progress is explicit. Unknown or conflicting snapshots cannot use the new tables',()=>{
  const x=sample(1);
  const rejects=(patch,error)=>assert.throws(()=>seedProgress({...x,progress:{...x.progress,...patch}}),error);
  rejects({side:'to'},/LINK_SIDE/);
  rejects({plate:null},/PLATE_UNKNOWN/);
  rejects({done:31},/STALE_REGIONS/);
  rejects({open:29},/REGIONS/);
  rejects({fossils:16},/REGIONS/);
  rejects({v:2},/PROGRESS/);
  assert.throws(()=>createProgressSeedPredictor({...x,progress:undefined}),/PROGRESS/);
  for(const old of [...seedSources.slice(1),{...source,sha256:'0'.repeat(64)}])
    assert.throws(()=>createProgressSeedPredictor({...x,source:old}),/WRONG_SOURCE/);
  assert.throws(()=>seedProgress({...x,plates:['unknown']}),/PLATES/);
  assert.throws(()=>seedProgress({...x,borrowTier:5}),/FRIENDSHIP/);
  assert.throws(()=>seedProgress(sample(0)).target('flooded',25),/TRIP/);
  assert.throws(()=>seedProgress(x).target('flooded',100),/TRIP/);
  assert.equal(seedProgress(x).target('flooded',75).wild.length,79);
  for(const extra of [0,1,2,3]){
    x.box.underground.extra=extra;
    assert.equal(seedProgress(x).ceiling,493);
    const s={v:2,under:{extra,slots:[],day:'d',sent:0,n:0,used:{},rec:1,top:75,best:0},mega:{r0:1}};
    assert.throws(()=>seedForBox(s,x.box,'d',assert.fail,seedRules,assert.fail),extra===3?/POOL/:/LOCKED/);
  }
  delete x.box.underground.top;
  assert.throws(()=>seedProgress(x),/DEPTH/);
});

test('F1 and F25 use different ordered pools, including pre-evolutions absent from the full list',()=>{
  const [early,mid,full]=configs.map((_,i)=>seedProgress(sample(i)));
  const lists=[early,mid,full].map(p=>p.target('flooded',1).wild);
  assert.deepEqual(lists.map(a=>a.length),[65,79,110]);
  assert.deepEqual([lists[0][32],lists[2][55]],[186,357]);
  assert.deepEqual(lists[0].filter(x=>!lists[2].includes(x)),[82,114,125,315]);
  for(const m of [early,mid,full])for(const {key,guard} of targets.underground.themes){
    const row=m.target(key,1);
    assert.deepEqual(row.guard,guard);
    for(const id of row.wild)assert(rules.stats[id]);
  }
  const wall=p=>seedLootBands(p.loot)[1].wall;
  assert.deepEqual([early,full].map(m=>wall(m)(.9222).id),['money','shards']);
  assert.deepEqual([early,full].map(m=>wall(m)(.9999).id),['geode1','plate']);
  assert.deepEqual([early,mid,full].map(m=>seedSubdrop(m.loot,{kind:'fossil'},.9999).id),[410,564,698]);
  assert.equal(seedSubdrop(early.loot,{kind:'item',id:'rare-candy'},.5),'rare-candy');
  assert.equal(wall(full),wall(full));
  assert.notEqual(wall(early),wall(full));
});

test('Full progression preserves every old theme and the old selector at all band boundaries',()=>{
  const old=seedLootBands(),x=sample(2),p=seedProgress(x),current=seedLootBands(p.loot);
  for(const theme of targets.underground.themes)assert.equal(p.target(theme.key,150),theme);
  for(const [i,band] of old.entries())for(const key of ['wall','guard']){
    const rows=drawPool(targets.underground.loot,i,key==='guard');
    const total=rows.reduce((s,r)=>s+r.weight,0);
    let edge=0;
    for(const r of rows){
      for(const v of [edge/total,(edge+r.weight/2)/total])assert.equal(band[key](v),current[i][key](v));
      edge+=r.weight;
    }
  }
  const list=freePlates(['fire']);
  assert.deepEqual(freePlates([],['fire']),list);
  assert.equal(seedLootBands(),old);
});

test('Reservations include owned ordinary forms and earlier picks, with no draws once exhausted',()=>{
  const x=sample(2);
  x.plates=['grass'];x.box.mons=[{id:49301,shiny:false},{id:49302,shiny:true}];
  const p=seedProgress(x),theme=p.target('flooded',25);
  const held=freePlates([],p.reserved);
  assert(!held.includes('fire')&&!held.includes('grass')&&held.includes('water'));
  const calls=[],next=()=>{calls.push(1);return 0};
  const first=takeSeedPlate(held,theme,next);
  assert.equal(first,'water');
  assert.deepEqual(freePlates([first],p.reserved),held);
  assert.equal(calls.length,2);
  const empty=freePlates(seedRules.plates,p.reserved);
  assert.equal(seedLootBands(p.loot)[1].wall(.9999).id,'plate');
  assert.equal(takeSeedPlate(empty,theme,assert.fail),undefined);
  assert.equal(freePlates([],p.reserved)[0],'water');
});

test('Fixed F25 wall receipts preserve draw order and reprice an exhausted prefix',()=>{
  // One already-cleared layer, supplied constants only. No trip material.
  const entry=sample(0);
  entry.box.underground.top=25;
  const early=seedProgress(entry),full=seedProgress(sample(2));
  const theme=early.target('flooded',25);
  assert.deepEqual(theme.types,full.target('flooded',25).types);
  function receipt(profile,values,held=[]){
    let count=0;
    const paid=seedRewards((floor,j)=>{
      assert.equal(floor,25);assert.equal(j,count++);
      return values[j];
    },theme,25,25,freePlates(held),profile);
    assert.equal(count,values.length);
    return paid;
  }
  const main=[.9,.9,.9222,.9,.9,0,.9];
  assert.equal(receipt(early.loot,main).shards,0);
  assert.equal(receipt(full.loot,main).shards,1);
  const plate=[.9,.9,.9999,0,.1,.9,.9,0,.9];
  assert.deepEqual(receipt(full.loot,plate),receipt(undefined,plate));
  assert.deepEqual(receipt(full.loot,plate).plates,['fire']);
  const exhausted=[.9,.9,.9999,.9,.9,.9222,.9];
  const result=receipt(full.loot,exhausted,seedRules.plates);
  assert.deepEqual(result.plates,[]);
  assert.equal(result.shards,1);
});

test('A row or profile change cannot reuse a previous travel entry',()=>{
  // Only the cache is exercised. No executor, trip, draw or loot prediction.
  const a=createSeedRowCache(),b=createSeedRowCache();
  const row={n:1,plan:[1,2,3,4],fight:[4,3,2,1],loot53:Buffer.alloc(146300).toString('base64')};
  a(row).trips.set('team',42);
  assert.equal(a(row,true).trips.get('team'),42);
  assert.throws(()=>a({...row},true),/MISSING/);
  assert.throws(()=>b(row,true),/MISSING/);
  for(const key of ['n','plan','fight','loot53']){
    if(key==='n')row.n++;
    else if(key==='loot53')row.loot53=Buffer.alloc(146300,1).toString('base64');
    else row[key][0]++;
    assert.throws(()=>a(row,true),/MISSING/);
    assert.equal(a(row).trips.size,0);
  }
});

test('Connections and guest leagues, including the off switch and all five tiers',()=>{
  const own=(id,away=false)=>({id,away,source:'box'});
  const guest={id:289,source:'loan',regionOk:true,away:false,usedToday:false};
  const early=seedProgress(sample(0)),mid=seedProgress(sample(1));
  early.checkParty([own(25,true)],0,[own(49301,true)]);
  assert.throws(()=>early.checkParty([own(25)],0),/REGION/);
  assert.throws(()=>early.checkParty([own(25,true)],0,[own(49301)]),/REGION/);
  assert.throws(()=>early.checkParty([guest],80),/GUEST/);
  assert.throws(()=>mid.checkParty([{...guest,id:495}],80),/GUEST/);
  assert.throws(()=>mid.checkParty([{...guest,usedToday:true}],80),/GUEST/);
  assert.throws(()=>mid.checkParty([own(25)],80),/FRIENDSHIP/);
  assert(!mid.acceptsLoan(493)&&!mid.acceptsLoan(383));
  assert(!seedProgress({...sample(1),borrowTier:null}).acceptsLoan(289));
  for(const i of [0,1,2]){
    const x=sample(i),p=seedProgress(x);
    const offers=loanPool({linkTo:x.box.linkTo,completedRegions:x.box.eliteProgress.access.regions});
    assert.equal(offers.length,[0,1085,1623][i]);
    for(const m of offers)assert(p.acceptsLoan(m.id));
  }
  for(const [borrowTier,points] of [0,1,15,40,80].entries()){
    const p=seedProgress({...sample(2),borrowTier});
    p.checkParty([guest],points);
    p.checkParty([own(25)],0);
    const raw={floor:26,cleared:25,ms:1,geodes:[1,2,3,4,5],shards:100,candy:100,plates:[]};
    const paid=credited(raw,0,points,[]);
    assert.deepEqual(paid.geodes,raw.geodes);
    assert(Math.abs(paid.adjustedShards-[100,103,106,110,115][borrowTier])<1e-8);
    assert.equal(paid.adjustedCandy,[100,103,106,110,115][borrowTier]);
  }
});

test('Existing physical locks and independent providers are retained across waves',()=>{
  const x=sample(2),p=seedProgress(x),{box}=x;
  box.mons=[25,1,4,493,49301,49301].map((id,i)=>({id,level:55,rank:0,up:{},h:'',ban:[],
    source:'box',away:false,shiny:i===5}));
  const trip={slot:0,theme:'flooded',fromFloor:25,order:['2:0','2:1','2:2']};
  const start=(t,used=[],prior=[])=>initialTeams(box,2,[t],['flooded'],used,80,prior)[0].team;
  p.checkParty(start(trip),0);
  assert.throws(()=>start(trip,[0]),/REUSED_TODAY/);
  assert.throws(()=>start({...trip,order:['2:0','2:0','2:2']}),/DUPLICATE/);
  const replace=i=>({...trip,order:['2:'+i,'2:1','2:2']});
  assert.throws(()=>start(replace(4),[3]),/REUSED_TODAY/);
  assert.equal(start(replace(5),[3])[0].shiny,true);
  const allocate=allocator([]);
  const loans=Array.from({length:10},()=>({loan:{id:289,level:100,rank:5,shiny:true,regionOk:true,
    usedToday:false,away:false,up:{atk:25},h:'spa',ban:[],...allocate()}}));
  assert.equal(assumedFriends,30);
  assert.equal(new Set(loans.map(t=>t.loan.owner)).size,10);
  assert(!overQuota({},loans));
  const {loan}=loans[0],t={...trip,loan,borrowTier:4,order:['loan:2:'+loan.owner+':'+loan.key,'2:1','2:2']};
  p.checkParty(start(t),80);
  assert.throws(()=>start(t,[],[loan]),/REUSED_TODAY/);
  assert.throws(()=>start(t,[],[1,2,3].map(i=>({...loan,key:String(i)}))),/LOAN_QUOTA/);
});
