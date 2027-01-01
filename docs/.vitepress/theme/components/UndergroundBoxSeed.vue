<script setup>
import {computed,defineAsyncComponent,onMounted,onBeforeUnmount,shallowRef} from 'vue';
import {useLocale} from '../utils/i18n';
import {currentPlans,currentWave} from '../utils/undergroundPlay.mjs';
import {runSeedWave} from '../utils/ugSeedClient.mjs';
import {hasDays} from '../utils/ugSeedDays.mjs';
import {seedDay} from '../utils/ugSeedUi.mjs';
import {guestCounts} from '../utils/ugSeedUiCycle.mjs';

import UndergroundMine from './UndergroundMine.vue';
const Panel=defineAsyncComponent(()=>import('./UndergroundSeedPanel.vue'));
const Prompt=defineAsyncComponent(()=>import('./UndergroundSeedPrompt.vue'));
const props=defineProps(['box','revision','running','active','report','plan','target','asking','ready','boxPath','threads']);
const emit=defineEmits(['change','finish','request']);
const {t}=useLocale();
const seed=shallowRef(props.box.undergroundSeed);
const waveBox=shallowRef(props.box);
let requestWave=runSeedWave;
const start=shallowRef([]);
const paired=()=>props.box.undergroundSeedIssue==='DEVICE'&&hasDays(props.revision);
// Only a reviewed day can supply a progress projection. A raw import keeps
// the existing four-bay gate, including when the file has extra properties.
const complete=computed(()=>{
  const current=seed.value,ug=waveBox.value.underground;
  if(!current||!ug||ug.slots!==ug.extra+1||current.shown.length!==ug.slots)return false;
  if(current.progress===undefined&&current.priorGuests===undefined)return ug.slots===4;
  return waveBox.value!==props.box&&current===waveBox.value.undergroundSeed;
});
function checkDate(){
  if(seed.value&&seed.value.day!==seedDay()){
    seed.value=undefined;
    waveBox.value=props.box;
    requestWave=runSeedWave;
  }
}
let clock;
onMounted(()=>{
  checkDate();
  if((complete.value||paired())&&!props.running&&!props.active)enter();
  clock=window.setInterval(checkDate,30000);
  window.addEventListener('focus',checkDate);
});
onBeforeUnmount(()=>{
  window.clearInterval(clock);
  window.removeEventListener('focus',checkDate);
});
const goal={stones:[3,4],candy:true};
const focus=shallowRef('stones');
const tier=shallowRef(null);
const canBorrow=computed(()=>waveBox.value.eliteProgress?.access?.regions.includes('sinnoh')&&
  !['sinnoh','kanto'].includes(waveBox.value.linkTo));
const loanCount=shallowRef(0);
const points=[0,1,15,40,80];
const workerLimit=computed({get:()=>props.threads.limit,set:value=>props.threads.set(value)});
const forecastJob=shallowRef(null);
function runWave(args){
  const job=requestWave({...args,borrowTier:tier.value,workerLimit:workerLimit.value});
  if(!args.forecastState)return job;
  forecastJob.value=job;
  return job.finally(()=>{if(forecastJob.value===job)forecastJob.value=null;});
}
const ordinary=computed(()=>{
  const {report,revision,target,plan}=props;
  if(!complete.value||!report?.dynamic||report.revision!==revision||seed.value?.sent!==0||
    target?.themes.length!==seed.value.shown.length||!target.themes.every((theme,i)=>theme===seed.value.shown[i]))return [];
  const trips=currentWave(currentPlans(report,target.themes)[plan],0);
  return trips.some(t=>t.loan||t.protected)?[]:trips;
});
function resume(next,session){
  emit('finish',false);
  seed.value=next;
  waveBox.value=session.box;
  requestWave=session.runWave??runSeedWave;
  start.value=[];
  emit('change',true);
}
function enter(shown,reuse=false){
  if(shown){
    emit('finish',false);
    const partial=props.box.undergroundSeed;
    if(!partial||partial.shown.length||props.box.undergroundSeedIssue!=='SCREEN'||
       partial.progress!==undefined||partial.priorGuests!==undefined||shown.length!==4)return;
    seed.value={...partial,shown};
    // Keep the imported file unchanged. The panel and its identity check
    // both see this same copy, with only the user-supplied bays filled in.
    waveBox.value=Object.defineProperty({...props.box},'undergroundSeed',{value:seed.value});
  }
  start.value=reuse?ordinary.value:[];
  emit('change',true);
}
</script>

<template>
  <Prompt v-if="asking" :revision="revision" @resume="resume" :box="box" :box-path="boxPath" :ready="ready" :opening="target?.themes"
    @finish="emit('finish',$event)" @regular="emit('change',false);emit('finish',ready)" @fill="enter" />
  <div v-if="!active" class="modes">
    <button type="button" data-ug="seed" :disabled="running" @click="emit('request')">
      <UndergroundMine />
      <b>{{ t('种子模式','Seed mode', 'シードモード') }}</b>
      <span>{{ t('用配对书签核对进度，预测本波层数和奖励','Check progress and predict this wave with the paired bookmark','ペアリング済みのブックマークで進行状況を確認し、今回の到達階と報酬を予測') }}</span>
    </button>
  </div>
  <template v-if="active&&complete">
    <div class="seed-focus">
      <label>{{ t('奖励偏好','Priority', '報酬の優先度') }}
        <select v-model="focus">
          <option value="stones">{{ t('进阶石优先','Gems first', 'ジュエル優先') }}</option>
          <option value="balanced">{{ t('兼顾两项','Balanced', 'バランス重視') }}</option>
          <option value="candy">{{ t('糖果优先','Candy first', 'アメ優先') }}</option>
        </select>
      </label>
      <label>{{ t('借位','Guests', 'レンタル') }}
        <select v-model="tier" data-ug="seed-tier" :disabled="!canBorrow">
          <option :value="null">{{ t('全自有','Owned only', '自分のポケモンのみ') }}</option>
          <option v-for="(bonus,i) in [0,3,6,10,15]" :key="i" :value="i">
            {{ t('自由借位','Allow guests', 'レンタル可') }} +{{ bonus }}%
          </option>
        </select>
      </label>
      <label v-if="tier!=null" class="guest-count">
        {{ t('每队备选借员','Alternates per guest', '各チームのレンタル候補数') }}
        <select v-model.number="loanCount" data-ug="seed-loan-count">
          <option :value="0">{{ t('0 · 关闭','0 · Off', '0 · オフ') }}</option>
          <option v-for="n in guestCounts" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <label>{{ t('全天预估线程','Forecast workers','1日の予測スレッド数') }}
        <select v-model="workerLimit" data-ug="seed-workers" :disabled="!!forecastJob">
          <option value="auto">{{ threads.automatic }}</option>
          <option v-for="n in threads.choices" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <small v-if="!canBorrow">{{ t('通关神奥联盟并合流后可借位。','Guests unlock after clearing the Sinnoh League and joining regions.','シンオウリーグをクリアし、地方を合流するとレンタルできます。') }}</small>
      <small v-else-if="tier!=null">{{ t('按 30 位假设好友筛选。请核对借员练度和亲密度。','Uses 30 hypothetical friends. Check guest stats and friendship before sending.', 'フレンド30人を想定しています。借りるポケモンの育成状況と友情を確認してください。') }}</small>
    </div>
    <Panel :box="waveBox" :revision="revision" :seed="seed" :initial-trips="start"
      :goal="goal" :focus="focus" :night="false" :friendship="points[tier]"
      :loan-count="tier==null?0:loanCount" :run-wave="runWave" />
  </template>
  <button v-else-if="active" type="button" class="generate" data-ug="seed-request" @click="emit('request')">
    {{ t('核对出发次数和洞窟','Check trips and caves','派遣回数と洞窟を確認') }}
  </button>
  <button v-else-if="ordinary.length" type="button" class="reuse" :disabled="running" @click="enter(undefined,true)">
    {{ t('沿用普通首波人选进入种子模式','Use these first-wave teams in seed mode', '通常モードの第1陣でシードモードを開始') }} →
  </button>
</template>

<style scoped>
.seed-focus{display:flex;align-items:center;gap:8px 20px;flex-wrap:wrap}
.seed-focus label{display:flex;align-items:center;gap:10px;font-weight:650;flex-wrap:wrap}
.seed-focus small{color:var(--vp-c-text-2);font-size:13px}
.seed-focus select{appearance:auto;border:1px solid var(--ug-border);border-radius:8px;color:var(--ug-tone);background:var(--ug-wash);padding:8px 12px;min-height:42px}
.modes{display:grid;grid-template-columns:minmax(0,1fr);margin-bottom:18px}
.modes button{position:relative;isolation:isolate;overflow:hidden;text-align:left;padding:14px 18px;line-height:1.45;
  background:var(--pc-surface);border:1px solid var(--ug-border);border-radius:12px;color:var(--ug-tone);cursor:pointer}
.modes button:hover{border-color:var(--ug-tone)}
.modes svg{position:absolute;right:0;bottom:0;width:58%;height:100%;opacity:.22;z-index:-1;mask-image:linear-gradient(90deg,transparent,black 60%)}
.modes b{font-size:19px;font-weight:750}
.modes span{display:block;margin-top:3px;font-size:13px}
.modes button:disabled{opacity:.6;cursor:wait}
.modes button:focus-visible,.generate:focus-visible,.reuse:focus-visible{outline:3px solid var(--ug-tone);outline-offset:3px}
.generate,.reuse{display:block;min-height:44px;border-radius:9px;font-weight:650;padding:9px 16px;cursor:pointer}
.generate{background:#125883;color:white;width:100%}
.reuse{background:var(--ug-wash);color:var(--ug-tone);margin-bottom:12px}
@container underground (max-width:540px){
  .seed-focus{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .modes button{padding:11px 9px}.modes b{font-size:16px}
  .modes span{font-size:12px}.modes svg{display:none}
  .seed-focus label{display:grid;gap:4px;font-size:13px}.seed-focus select{width:100%;min-width:0;padding:7px 4px}
  .seed-focus label:last-of-type:nth-child(3){grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .seed-focus small{grid-column:1/-1}
}
</style>
