// Paired bookmark. The complete progress snapshot is bound to its header.
export const progressVersion='1.4.2';
export const progressDigest='b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9';

// Keep each supported bundle tied to its own script and complete digest.
// The bookmark must observe both the build and its unique app URL.
export const progressSources=[
  {game:'0.6.41',build:'8d943327fc',script:'/bundle/app.b24eef4629.js',sha256:progressDigest},
  {game:'0.6.42',build:'25df107092',script:'/bundle/app.5af94fde34.js',
    sha256:'5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'},
  {game:'0.6.421',build:'7f173c6f82',script:'/bundle/app.f69a4c4cb9.js',
    sha256:'f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'}
];
export function progressSourceFor(value){
  return progressSources.find(s=>value?.game===s.game&&value.build===s.build&&value.script===s.script);
}

// Serialized into the progress bookmark only.
export function projectProgress(save,box,day,readVisible,rules,_material,_finished,slotDay){
  const need=(ok,reason)=>{if(!ok)throw new RangeError(reason);};
  const access=box.eliteProgress?.access,u=save.under,a=save.adv;
  need(access?.underground&&u,'LOCKED');
  need(save.v===2&&u.rec===1&&Array.isArray(u.slots)&&
    [u.top,u.best].every(x=>Number.isInteger(x)&&x>=0&&x<=1000),'UNAVAILABLE');
  need(u.day===day,'DATE');
  // Purchases are independent of the number of occupied bays.
  const extra=u.extra===undefined?0:u.extra;
  need(Number.isInteger(extra)&&extra>=0&&extra<=3,'UNAVAILABLE');
  const slots=extra+1,limit=Math.min(8+extra,10);
  const {sent}=u;
  // Underground.today() creates the initial record without n. The first
  // send uses 0 and writes n=1. A missing counter after play is ambiguous.
  const first=!Object.hasOwn(u,'n')&&sent===0&&!u.slots.length&&u.top===0&&u.best===0;
  const n=first?0:u.n;
  need(Number.isInteger(sent)&&sent>=0&&sent<=limit&&Number.isSafeInteger(n)&&n>=sent&&
    n<=Number.MAX_SAFE_INTEGER-limit&&u.used&&typeof u.used==='object'&&!Array.isArray(u.used)&&
    Object.keys(u.used).length===3*sent&&Object.values(u.used).every(Boolean)&&
    typeof save.trainer?.id==='string'&&save.trainer.id&&Number.isSafeInteger(save.trainer.since)&&save.trainer.since>=0,'COUNTER');

  const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
  need(Number.isInteger(a.unlocked)&&a.unlocked>=0&&a.unlocked<=102&&Array.isArray(save.travel?.to)&&
    save.dex&&typeof save.dex==='object'&&!Array.isArray(save.dex),'POOL');
  let open=0,done=0,fossils=0;
  regions.forEach((key,i)=>{
    if(a.unlocked>=[0,14,31,48,66,84][i]&&(!i||save.travel.to.includes(key)))open|=1<<i;
    if(access.regions.includes(key))done|=1<<i;
  });
  need(open>=15&&done>=7&&!(open&(open+1))&&!(done&(done+1))&&done<=open&&(open>>1)<=done,'POOL');
  for(const [bit,id] of [564,566,696,698].entries())if(save.dex[id]||save.dex[id+1])fossils|=1<<bit;
  // The world-boss phase is not in the save. Absence of evidence after
  // Sinnoh cannot establish that plates are still locked.
  const plate=!!(done&8);
  need(!plate||save.wb?.live||save.seen?.[493]||save.dex[493],'POOL');
  const side=save.link==null?null:save.link.side;
  if(save.link!=null){
    const dest=regions.indexOf(box.linkTo);
    need(dest>=0&&(open&(1<<dest))&&side===(box.linkTo==='sinnoh'?'to':'from'),'POOL');
  }
  const progress={v:1,open,done,fossils,plate,side};
  // The trainer victory roll follows the *current* chapter's casino,
  // even if the coin chance is zero. Keep chapter and badges private.
  need(Number.isInteger(a.chapter)&&a.chapter>=0&&a.chapter<=101&&Array.isArray(a.badges),'POOL');
  const region=[0,14,31,48,66,84].findLastIndex(start=>start<=a.chapter);
  const trainerRoll=a.badges.includes(['Foudre','Plaine','Dynamo','Pavé','Volt','Tension'][region]);
  const layout={slots,limit,sha256:rules.sha256,progress,trainerRoll};

  const ids=new Set(),used=[],out=[];
  function owner(m){
    if(m.lent)return null;
    need(typeof m.uid==='string'&&m.uid&&!ids.has(m.uid)&&!m.uid.startsWith('f:'),'COUNTER');
    const index=ids.size;
    ids.add(m.uid);
    if(Object.hasOwn(u.used,m.uid))used.push(index);
    return index;
  }
  save.mons.forEach(owner);
  const guests=Object.keys(u.used).filter(id=>id.startsWith('f:')).length;
  need(guests<=sent&&(!guests||((done&8)&&box.linkTo!=='sinnoh'&&box.linkTo!=='kanto')),'COUNTER');
  need(u.slots.length<=slots&&u.slots.length<=sent,'BUSY');
  const active=new Set();
  for(const entry of u.slots){
    const bay=entry?.bay;
    need(Number.isInteger(bay)&&bay>=0&&bay<slots&&!out.some(r=>r[0]===bay)&&
      Number.isSafeInteger(entry.start)&&slotDay(entry.start)===day&&
      Array.isArray(entry.mons)&&entry.mons.length===3&&Array.isArray(entry.team)&&entry.team.length===3&&
      entry.mons.filter(m=>m.lent).length<=1,'BUSY');
    const team=entry.mons.map((m,i)=>{
      need(typeof m.uid==='string'&&m.uid&&m.uid===entry.team[i]&&!active.has(m.uid)&&
        !!m.lent===m.uid.startsWith('f:')&&Object.hasOwn(u.used,m.uid),'BUSY');
      active.add(m.uid);
      return owner(m);
    });
    out.push([bay,...team]);
  }
  for(const deposit of save.pension?.mons??[])owner(deposit.mon);
  need(ids.size===box.mons.length,'COUNTER');
  const plates=rules.plates.filter((key,i)=>u.plates?.[key]||box.mons.some(m=>!m.shiny&&m.id===49301+i));
  // readVisible reads DOM cells only. Consult save.next solely for bays
  // already visible in full, never an occupied bay or a future refresh.
  const cells=out.length||sent===limit?[]:readVisible();
  need(!cells.slice(slots).some(Boolean),'UNAVAILABLE');
  const screen=cells.slice(0,slots);
  const shown=screen.length===slots&&screen.every(cave=>rules.themes.includes(cave))?screen:[];
  if(shown.length)need(new Set(shown).size===slots&&shown.every((c,i)=>u.next?.[i]===c),'UNAVAILABLE');
  return {version:1,game:rules.game,build:rules.build,script:rules.script,layout,
    day,n,sent,shown,used,plates,...out.length&&{out},...guests&&{guests}};
}

const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
const integer=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
const requireLayout=(ok,reason='PROGRESS')=>{if(!ok)throw new RangeError(reason);};
export function checkLayout(layout,box,source=progressSources[0]){
  const expected=progressSourceFor(source);
  requireLayout(expected&&layout?.sha256===expected.sha256,'VERSION');
  const {slots,limit,progress:p}=layout;
  requireLayout(Object.keys(layout).length===5&&typeof layout.trainerRoll==='boolean');
  requireLayout(integer(slots,4)&&slots>0&&limit===[0,8,9,10,10][slots],'SLOTS');
  requireLayout(p?.v===1&&Object.keys(p).sort().join()==='done,fossils,open,plate,side,v');
  const {open,done,fossils,plate,side}=p;
  requireLayout(integer(open,63)&&integer(done,open)&&open>=15&&done>=7&&
    !(open&(open+1))&&!(done&(done+1))&&(open>>1)<=done&&integer(fossils,15)&&
    typeof plate==='boolean'&&(!plate||done&8)&&[null,'from','to'].includes(side));
  if(box){
    const depth=box.underground,access=box.eliteProgress?.access;
    requireLayout(depth?.slots===slots&&depth.extra===slots-1&&integer(depth.best,1000)&&integer(depth.top,1000),'SLOTS');
    requireLayout(access?.underground&&regions.every((key,i)=>access.regions.includes(key)===!!(done&(1<<i))));
    const dest=regions.indexOf(box.linkTo);
    requireLayout(box.linkTo===null?side===null:dest>=0&&(open&(1<<dest))&&side===(box.linkTo==='sinnoh'?'to':'from'));
  }
  return layout;
}
