import {watch} from 'vue';
import {boxKey} from '../box.mjs';

// A document outlives the individual VitePress views. Keep finished results
// here, never a worker, a running job, or another copy of the imported Box.
const sessions=new WeakMap();
function session(){
  let state=sessions.get(window);
  if(!state){
    state={revision:1,settings:new Map(),reports:new Map()};
    sessions.set(window,state);
    const invalidate=()=>{
      state.revision++;
      state.settings.clear();
      state.reports.clear();
    };
    // Listen even when another guide is open and no useBox instance exists.
    window.addEventListener(boxKey,invalidate);
    window.addEventListener('storage',event=>{
      if(event.key===boxKey||event.key===null)invalidate();
    });
  }
  return state;
}
export const boxRevision=()=>session().revision;
export const readSetting=key=>typeof window==='undefined'?undefined:session().settings.get(key);
export function saveSetting(key,value){
  session().settings.set(key,value);
}

export function rememberFields(mode,fields){
  if(typeof window==='undefined')return;
  for(const [name,field] of Object.entries(fields)){
    const key=mode+'/'+name;
    const last=readSetting(key);
    if(last!==undefined)field.value=last;
    watch(field,value=>saveSetting(key,value),{flush:'sync'});
  }
}

export function findReport(mode,key){
  return session().reports.get(mode)?.get(key);
}
export function keepReport(mode,key,report){
  const {reports}=session();
  if(!reports.has(mode))reports.set(mode,new Map());
  const entries=reports.get(mode);
  entries.delete(key);
  entries.set(key,report);
  // Leave room for all three search depths without retaining every experiment.
  if(entries.size>3)entries.delete(entries.keys().next().value);
}
