import {available} from './winModes.mjs';

const encounters=['zone','roam','mega','chroma','league','chapterRaid'];
const deoxys=[386,38601,38602,38603];

// These are distinct rosters: a roaming boss also has a static Elite battle,
// and some normal formes have no matching Elite or Shiny entry.
export function challengeRow({id,encounter}){
  if(encounter!==undefined&&!encounters.includes(encounter))return;
  return available[encounter??'elite'].find(row=>row.id===id);
}

export const challengeRegion=target=>target?challengeRow(target)?.region??'':'';

export function validChallenge(target,simulation){
  const {id,tier,encounter,forme,shinyFoe}=target;
  if(!simulation&&(encounter!==undefined||forme!==undefined))return false;
  const row=challengeRow(target);
  if(!row)return false;
  const ranked=encounter===undefined||encounter==='league';
  if(!Number.isInteger(tier)||(ranked?tier<1||tier>5:tier!==0))return false;
  if(forme!==undefined&&(id!==386||!deoxys.includes(forme)))return false;
  if(encounter==='chapterRaid')return typeof shinyFoe==='boolean'&&(!row.shinyOnly||shinyFoe);
  return shinyFoe===undefined;
}
