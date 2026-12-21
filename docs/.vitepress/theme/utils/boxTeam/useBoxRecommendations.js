import {computed,onBeforeUnmount,onDeactivated,onMounted,shallowRef,toValue,watch} from 'vue';
import {findReport,keepReport} from './session.js';

const loaders={
  underground:()=>import('../undergroundBoxSolver.mjs').then(m=>m.createUndergroundSolver),
  bloc:()=>import('../blocBox.mjs').then(m=>m.createBlocSolver),
  candy:()=>import('../candyBox.mjs').then(m=>m.createCandyBoxSolver),
  elite:()=>import('../eliteBox.mjs').then(m=>m.createEliteSolver)
};

// A solver owns its samples. Keep it for reruns and quality upgrades within
// the same import. Dynamic imports and cancelled jobs may settle out of order.
export function useBoxRecommendations(request,load=mode=>loaders[mode]()){
  const report=shallowRef(null),progress=shallowRef(null),restored=shallowRef(false);
  let solver,active;
  function cancel(){
    const job=active;
    active=undefined;
    progress.value=null;
    job?.handle?.cancel();
  }
  function reset(){
    cancel();
    report.value=null;
    restored.value=false;
  }
  function release(){
    reset();
    solver?.dispose();
    solver=undefined;
  }

  // useBox changes revision even on a byte-identical reimport. Only compare
  // the small settings here, so inline target objects do not clear results.
  const signature=computed(()=>{
    const input=toValue(request);
    if(!input)return null;
    const {box,mode,revision,...settings}=input;
    return {mode,revision,key:JSON.stringify([revision,settings])};
  });
  watch(signature,(next,prev)=>{
    if(!next||next.mode!==prev?.mode||next.revision!==prev?.revision)release();
    else if(next.key!==prev.key)reset();
    else return;
    if(next&&toValue(request).target){
      report.value=findReport(next.mode,next.key)??null;
      restored.value=!!report.value;
    }
  },{flush:'sync',immediate:true});
  onMounted(()=>window.addEventListener('pagehide',release));
  onDeactivated(release);
  onBeforeUnmount(()=>{
    window.removeEventListener('pagehide',release);
    release();
  });

  async function generate(){
    const input=toValue(request);
    if(!input?.box||!input.target||active)return;
    report.value=null;
    restored.value=false;
    const {mode,key}=signature.value;
    const job=active={};
    progress.value={phase:'loading'};
    try{
      const snapshot=JSON.parse(JSON.stringify(input));
      if(!solver){
        const create=await load(snapshot.mode);
        if(active!==job)return;
        solver=create();
      }
      progress.value={phase:'starting'};
      job.handle=solver.start(snapshot,event=>{
        if(active===job)progress.value=event;
      });
      const result=await job.handle.result;
      if(active===job&&result.status!=='cancelled'){
        report.value=result;
        if(result.status==='complete'||result.status==='partial')keepReport(mode,key,result);
      }
    }catch{
      if(active===job){
        report.value={status:'error',reason:solver?'COMPUTE_FAILED':'LOAD_FAILED'};
        solver?.dispose();
        solver=undefined;
      }
    }finally{
      if(active===job){
        active=undefined;
        progress.value=null;
      }
    }
  }
  return {report,progress,restored,generate,cancel};
}
