import {computed,onBeforeUnmount,onMounted,shallowRef,ref} from 'vue';
import {boxKey,readBox,boxMembers} from './box.mjs';
import {parisDay} from './ugSeedExport.mjs';
import {useLocale} from './i18n';
import {boxRevision} from './boxTeam/session';

export function useBox(){
  const {t}=useLocale();
  const box=shallowRef(null),error=ref(''),revision=ref(0);
  const members=computed(()=>box.value?boxMembers(box.value):[]);
  function refresh(){
    revision.value=boxRevision();
    try{
      box.value=readBox();
      error.value='';
    }catch{
      box.value=null;
      error.value=t('无法读取本机 Box，请检查浏览器存储权限或重新导入。','Cannot read My Box. Check site storage or import again.');
    }
  }
  function changed(event){
    if(event.key===boxKey||event.key===null)refresh();
  }
  function save(next){
    if(next?.undergroundSeed&&next.undergroundSeed.day!==parisDay(Date.now())){
      error.value=t('地下数据已过期，请仅保留普通 Box 或重新导出。','Underground data expired. Keep the regular Box only or export again.');
      return false;
    }
    try{
      if(next)localStorage.setItem(boxKey,JSON.stringify({...next,importId:Math.max(Date.now(),boxRevision()+1)}));
      else localStorage.removeItem(boxKey);
    }catch{
      error.value=next?.undergroundSeed?t('未能保存，原有 Box 未改动。请检查本机存储空间，或仅保留普通 Box 后重试。','Could not save. Your current Box is unchanged. Check free storage or keep only the regular Box and try again.'):t('写入失败，请检查本机存储权限和剩余空间。','Could not save. Check storage permissions and space.');
      return false;
    }
    // The storage event is only delivered to other documents. Notify local
    // consumers even if a second import contains byte-for-byte identical data.
    window.dispatchEvent(new Event(boxKey));
    return true;
  }
  onMounted(()=>{
    refresh();
    window.addEventListener('storage',changed);
    window.addEventListener(boxKey,refresh);
  });
  onBeforeUnmount(()=>{
    window.removeEventListener('storage',changed);
    window.removeEventListener(boxKey,refresh);
  });
  return {box,members,error,revision,save};
}
