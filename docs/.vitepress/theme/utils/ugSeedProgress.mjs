import data from '../../data/ug-seed-progress.json' with {type:'json'};
import dex from '../../data/pokemon-index.json' with {type:'json'};
import {box as model,targets} from './ugBoxModel.mjs';
import {seedRules} from './ugSeedExport.mjs';
import {progressSourceFor} from './ugSeedExportProgress.mjs';

const tiers=[0,1,15,40,80];
const valid=(x,cap)=>Number.isInteger(x)&&x>=0&&x<=cap;
const bit=(m,i)=>Boolean(m&1<<i);
const requirePool=(valid,reason)=>{if(!valid)throw new RangeError(reason)};

function subPools({open,fossils,plate}){
  const of=Object.fromEntries(Object.entries(data.items).map(([kind,items])=>[
    kind,items.filter(([,mask])=>!mask||(mask&open)).map(([id])=>id)
  ]));
  const families=data.fossils.filter(({reg,flag})=>
    bit(open,data.regions.findIndex(([name])=>name===reg))&&(flag===null||bit(fossils,flag))
  ).map(({id,lv,reg})=>({id,lv,reg}));
  const flags={stone:!!of.stone.length,stone2:!!of.stone2.length,evo:!!of['evo-item'].length,
    sinnoh:!!of['evo-item-sinnoh'].length,plate,fossil:!!families.length,geo4:data.geo4};
  return {flags,of,fossils:families};
}

// One verified, idle Box snapshot. Never infer progress from pit count, a
// legacy ticket, or a completed collection. This is not an import validator.
// The caller verifies provenance, day, rows, physical locks and prior loans.
export function seedProgress({source,box,progress,borrowTier,plates}){
  // 0.6.421 changes opening a geode, not the expedition's encounter or drop
  // pools. Bookmark support alone must not authorize future game versions.
  const verified=progressSourceFor(source),table=progressSourceFor(data.source);
  const compatible=['0.6.42','0.6.421'].includes(verified?.game)&&table?.game==='0.6.41';
  requirePool(verified&&verified.sha256===source.sha256&&table&&table.sha256===data.source.sha256&&
    (verified===table||compatible)&&data.model===targets.sha256,'WRONG_SOURCE');
  requirePool(progress?.v===1&&Object.keys(progress).sort().join()==='done,fossils,open,plate,side,v','PROGRESS');
  const {open,done,fossils,plate,side}=progress;
  const access=box.eliteProgress?.access,depth=box.underground,link=box.linkTo;
  // A normal playthrough has a contiguous prefix of cleared leagues and
  // at most one additional open region. Forest is in the fourth region.
  requirePool(valid(open,63)&&valid(done,63)&&!(done&~open)&&!(open&(open+1))&&
    !(done&(done+1))&&!((open>>>1)&~done)&&valid(fossils,15),'REGIONS');
  requirePool(access?.underground===true&&(open&15)===15&&(done&7)===7,'LOCKED');
  const cleared=data.regions.filter((_,i)=>bit(done,i));
  const regions=cleared.map(([name])=>name);
  requirePool(Array.isArray(access.regions)&&regions.length===access.regions.length&&
    regions.every(r=>access.regions.includes(r)),'STALE_REGIONS');
  requirePool(typeof plate==='boolean'&&(!plate||bit(done,3)),'PLATE_UNKNOWN');
  if(link===null)requirePool(side===null,'LINK');
  else{
    requirePool(data.regions.some(([r],i)=>r===link&&bit(open,i))&&['to','from'].includes(side),'LINK');
    requirePool((link==='sinnoh')===(side==='to'),'LINK_SIDE_UNVERIFIED');
  }
  requirePool(valid(depth?.extra,3)&&valid(depth.top,targets.underground.cap)&&
    valid(depth.best,targets.underground.cap),'DEPTH');
  requirePool(borrowTier===null||valid(borrowTier,4),'INVALID_FRIENDSHIP');
  requirePool(Array.isArray(plates)&&plates.every(p=>seedRules.plates.includes(p))&&
    new Set(plates).size===plates.length,'INVALID_SEED_PLATES');
  const reserved=new Set(plates);
  for(const m of box.mons){
    if(!m.shiny&&m.id>=49301&&m.id<=49317)reserved.add(seedRules.plates[m.id-49301]);
  }
  const ceiling=cleared.at(-1)[1];
  const starts=targets.underground.starts.filter(f=>f===1||f<=Math.max(depth.top,depth.best));
  const themes=targets.underground.themes.map(theme=>ceiling===721?theme:
    {...theme,wild:data.wild[ceiling][theme.key]});
  function target(theme,fromFloor){
    const row=themes.find(t=>t.key===theme);
    requirePool(row&&starts.includes(fromFloor),'INVALID_SEED_TRIP');
    return row;
  }
  // Check the species league as well as the copied eligibility bit. Loans
  // have no native region and are on the Kanto side of a link.
  function acceptsLoan(id){
    return borrowTier!==null&&regions.includes('sinnoh')&&link!=='sinnoh'&&link!=='kanto'&&
      regions.includes(model.regions[id])&&!dex[id].legendary&&!dex[id].mythical;
  }
  function checkParty(team,friendship,faces=[]){
    const guest=team.find(m=>m.source==='loan');
    if(guest)requirePool(acceptsLoan(guest.id)&&guest.regionOk===true&&guest.usedToday===false&&
      guest.away===false,'INVALID_SEED_GUEST');
    requirePool(friendship===(guest?tiers[borrowTier]:0),'INVALID_FRIENDSHIP');
    for(const m of team.concat(faces)){
      if(m.source!=='loan')requirePool(m.source==='box'&&m.away===(link==='sinnoh'),'REGION');
    }
  }
  return {ceiling,target,acceptsLoan,checkParty,loot:subPools(progress),reserved:[...reserved]};
}
