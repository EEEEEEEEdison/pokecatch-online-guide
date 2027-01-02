import { arceus } from './ugSeedRules.mjs';
import { overQuota } from './undergroundBoxLoans.mjs';

// A row is a successful departure, not a physical bay. Each cell already
// passed the day locks and party checks, including the actual guest, bans
// and starting floor. Never move a result to another row, bay or plate set.
const plateKey=held=>held.slice().sort().join(',');
const rank=(a,b)=>b.count-a.count || b.candy-a.candy;
const lock=m=>m.source!=='loan' && arceus(m) ? 'colour:'+m.shiny : m.key;

// Even when many tied prefixes all conflict with the best last team,
// bound the number of lock checks. Never return an incomplete prefix.
const maxChecks=250000;

export function joinWave({observed,pending,winner,shown,plates,priorLoans,remaining,units,check,stats}){
  const layers=winner.legs.map(()=>new Map());
  for(const cell of observed){
    const {i,slot,group,prices}=cell;
    const layer=layers[i];
    cell.locks=group.team.map(lock);
    for(const [held,result] of prices){
      if(result.ms>=remaining || pending?.has(result))continue;
      if(!layer.has(held))layer.set(held,{edges:new Map(),bounds:new Map()});
      const {edges}=layer.get(held);
      // Plate drops at the last departure still belong to its own result.
      const after=i===layers.length-1?'':result.plates.length
        ?plateKey((held?held.split(','):[]).concat(result.plates)):held;
      const key=slot+':'+after;
      if(!edges.has(key))edges.set(key,{bit:1<<slot,after,cells:[],sorted:false,count:-1,candy:0});
      const edge=edges.get(key);
      edge.cells.push(cell);
      const count=result.geodes[4],candy=units(result);
      if(count>edge.count || count===edge.count && candy>edge.candy){
        edge.count=count;
        edge.candy=candy;
      }
    }
  }

  // Relax only the cross-team locks to bound each suffix. A missing
  // continuation cannot stand in for a real zero-reward trip.
  const end={count:0,candy:0};
  function bound(i,mask,held){
    if(i===layers.length)return end;
    const node=layers[i].get(held);
    if(!node)return;
    if(node.bounds.has(mask))return node.bounds.get(mask);
    const routes=[];
    for(const edge of node.edges.values()){
      if(edge.bit&mask)continue;
      const tail=bound(i+1,mask|edge.bit,edge.after);
      if(tail)routes.push({edge,tail,count:edge.count+tail.count,candy:edge.candy+tail.candy});
    }
    routes.sort(rank);
    const best=routes.length?{routes,count:routes[0].count,candy:routes[0].candy}:undefined;
    node.bounds.set(mask,best);
    return best;
  }

  let bestCount=winner.geodes[4],bestCandy=winner.hundredths,selected,checks=0;
  const improves=(count,candy)=>count>bestCount || count===bestCount && candy>bestCandy;
  const legs=[],locked=new Set(),loans=priorLoans.map(loan=>({loan}));
  function visit(node,held,count,candy){
    check();
    if(node===end){
      bestCount=count;
      bestCandy=candy;
      selected=legs.slice();
      return;
    }
    for(const route of node.routes){
      if(!improves(count+route.count,candy+route.candy))break;
      const {edge,tail}=route;
      if(!edge.sorted){
        edge.cells.sort((a,b)=>{
          const x=a.prices.get(held),y=b.prices.get(held);
          return y.geodes[4]-x.geodes[4] || units(y)-units(x);
        });
        edge.sorted=true;
      }
      for(const {slot,group,locks,prices} of edge.cells){
        const result=prices.get(held);
        const s=count+result.geodes[4],c=candy+units(result);
        if(!improves(s+tail.count,c+tail.candy))break;
        if(++checks>maxChecks){
          stats.joinTruncated=true;
          return;
        }
        if(locks.some(key=>locked.has(key)))continue;
        const {trip}=group;
        if(trip.loan && overQuota({},loans.concat(trip)))continue;
        if(trip.loan)loans.push(trip);
        for(const key of locks)locked.add(key);
        legs.push({slot,theme:shown[slot],group,result});
        visit(tail,edge.after,s,c);
        if(stats.joinTruncated)return;
        legs.pop();
        for(const key of locks)locked.delete(key);
        if(trip.loan)loans.pop();
      }
    }
  }
  const initial=plateKey(plates),root=bound(0,0,initial);
  if(root)visit(root,initial,0,0);
  return selected;
}
