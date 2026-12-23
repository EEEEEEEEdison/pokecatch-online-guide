import data from '../../data/primal-groudon.json' with {type:'json'};
import rules from '../../data/box-rules.json' with {type:'json'};
import {guideTarget} from './eliteBoxView.mjs';
import {defaultMember,tastePenalty} from './winModes.mjs';

// Each point is a complete measured team. A shiny at Dex step zero stays shiny.
export const groudon=data;
export const regionsFor=plan=>[...new Set(plan.ids.map(id=>rules.regions[id]))];
export function groudonRequest(diff,plan,point){
  const {id,tier,encounter}=guideTarget('mega-raid',{foeId:data.id},diff);
  const team=plan.ids.map((form,i)=>{
    const taste=plan.flavors[i];
    return {...defaultMember(form),rank:5,shiny:true,shinyBonus:point.dex/5,ban:[],
      ...taste&&{taste,penalty:tastePenalty[taste],h:tastePenalty[taste],up:{[taste]:25}}};
  });
  return {mode:'elite',target:id,tier,...encounter&&{encounter},night:false,autoSwitch:true,
    runs:data.trials,seed:plan.seed,team};
}
