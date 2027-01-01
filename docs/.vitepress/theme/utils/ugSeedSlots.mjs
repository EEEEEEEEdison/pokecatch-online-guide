import {tripLimit} from './boxTeam/request.mjs';
import {deviceSource} from './ugSeedExport.mjs';
import {matchesSeed} from './ugSeedRules.mjs';
import {themeKeys} from './undergroundBranches.mjs';
import rules from '../../data/box-rules.json' with {type:'json'};

const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
const mask=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
const consecutive=value=>mask(value,63)&&(value&(value+1))===0;
const requireSlot=(ok,code)=>{if(!ok)throw new RangeError(code);};

// The caller has already verified the import, source and revision. The separate
// projection only describes progress. It cannot replace or extend the ticket.
function checkProgress(box,seed,p){
  requireSlot(matchesSeed(seed)&&Object.keys(deviceSource).every(k=>seed[k]===deviceSource[k]),'SEED_VERSION');
  requireSlot(p?.v===1&&Object.keys(p).sort().join()==='done,fossils,open,plate,side,v'&&
    consecutive(p.open)&&consecutive(p.done)&&p.open>=15&&p.done>=7&&
    p.done<=p.open&&(p.open>>>1)<=p.done&&mask(p.fossils,15)&&
    typeof p.plate==='boolean'&&(!p.plate||(p.done&8)),'INVALID_PROGRESS');
  const access=box.eliteProgress?.access;
  const done=regions.filter((_,i)=>p.done&(1<<i));
  requireSlot(access?.underground&&Array.isArray(access.regions)&&access.regions.length===done.length&&
    done.every(key=>access.regions.includes(key)),'STALE_REGIONS');
  const dest=box.linkTo, index=regions.indexOf(dest);
  requireSlot(dest===null?p.side===null:index>=0&&(p.open&(1<<index))&&
    p.side===(dest==='sinnoh'?'to':'from'),'LINK_SIDE_UNVERIFIED');
  requireSlot(mask(box.underground.top,1000)&&mask(box.underground.best,1000),'DEPTH');
}

// Daily entitlement comes from purchases, never the transmitted screen or
// the number of teams we can assemble. Seed planning starts with idle bays.
export function seedSlots({box,seed,progress}){
  const {extra,slots}=box?.underground??{};
  requireSlot(mask(extra,3)&&slots===extra+1,'INVALID_SLOTS');
  if(progress===undefined)requireSlot(slots===4,'MISSING_PROGRESS');
  else checkProgress(box,seed,progress);
  const limit=tripLimit(slots);
  if(progress!==undefined){
    requireSlot(mask(seed.sent,limit)&&Number.isSafeInteger(seed.n)&&seed.n>=seed.sent&&
      Array.isArray(seed.rows)&&seed.rows.length===limit-seed.sent,'INVALID_PREFIX');
    checkScreen(seed.shown,slots);
  }
  return {slots,limit,samples:themeKeys.length-slots};
}

export function checkScreen(shown,slots){
  requireSlot(Array.isArray(shown)&&shown.length===slots&&new Set(shown).size===slots&&
    shown.every(key=>themeKeys.includes(key)),'INVALID_SCREEN');
}

// A seed input represents the next *successful* launch. Never consume rows, infer a
// subsequent screen, or treat a collected copy as available again.
export function stateRows(seed, shown, used, plates, sent, count, layout) {
  requireSlot(matchesSeed(seed), 'SEED_VERSION');
  // The old six-argument helper only accepts explicit four-bay credentials.
  if (!layout) checkScreen(seed.shown,4);
  const {slots,limit}=layout??{slots:4,limit:tripLimit(4)};
  checkScreen(shown,slots);
  const offset = sent - seed.sent;
  requireSlot(Number.isSafeInteger(sent) && offset >= 0 && Number.isInteger(count) &&
    count>0 && count<=slots && sent + count <= limit &&
    seed.used.every(i => used.includes(i)) && new Set(used).size===used.length &&
    new Set(plates).size===plates.length &&
    seed.plates.every(k => plates.includes(k)), 'INVALID_PREFIX');
  if (!offset) requireSlot(shown.every((t,i) => seed.shown[i] === t), 'INVALID_SCREEN');
  const rows = seed.rows.slice(offset, offset + count);
  requireSlot(rows.length === count && rows.every((r,i) => r.n === seed.n + offset + i), 'SEED_ROW_MISSING');
  return rows;
}

export function checkLoanRegion(box,loan){
  const done=box.eliteProgress.access.regions;
  requireSlot(done.includes('sinnoh')&&done.includes(rules.regions[loan.id])&&
    box.linkTo!=='sinnoh'&&box.linkTo!=='kanto','REGION');
}
