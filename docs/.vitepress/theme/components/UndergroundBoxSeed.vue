<script setup>
import {computed,defineAsyncComponent,shallowRef} from 'vue';
import {useLocale} from '../utils/i18n';
import {currentPlans,currentWave} from '../utils/undergroundPlay.mjs';
import {runSeedWave} from '../utils/ugSeedClient.mjs';

const Panel=defineAsyncComponent(()=>import('./UndergroundSeedPanel.vue'));
const Prompt=defineAsyncComponent(()=>import('./UndergroundSeedPrompt.vue'));
const props=defineProps(['box','revision','running','active','report','plan','target','asking','ready','boxPath']);
const emit=defineEmits(['change','finish']);
const {t}=useLocale();
const seed=shallowRef(props.box.undergroundSeed);
const waveBox=shallowRef(props.box);
const start=shallowRef(null);
const goal={stones:[3,4],candy:true};
const focus=shallowRef('stones');
const tier=shallowRef(null);
const points=[0,1,15,40,80];
const runWave=args=>runSeedWave({...args,borrowTier:tier.value});
const ordinary=computed(()=>{
  const {report,revision,target,plan}=props;
  if(!report?.dynamic||report.revision!==revision||seed.value?.sent!==0||
    !target?.themes.every((theme,i)=>theme===seed.value.shown[i]))return [];
  const trips=currentWave(currentPlans(report,target.themes)[plan],0);
  return trips.some(t=>t.loan||t.protected)?[]:trips;
});
function enter(shown,reuse=false){
  if(shown){
    emit('finish',false);
    const partial=props.box.undergroundSeed;
    if(!partial||partial.shown.length||props.box.undergroundSeedIssue!=='SCREEN')return;
    seed.value={...partial,shown};
    // Keep the imported file unchanged. The panel and its identity check
    // both see this same copy, with only the user-supplied bays filled in.
    waveBox.value=Object.defineProperty({...props.box},'undergroundSeed',{value:seed.value});
  }
  if(!seed.value)return;
  start.value=reuse?ordinary.value:[];
  emit('change',true);
}
</script>

<template>
  <Prompt v-if="asking" :box="box" :box-path="boxPath" :ready="ready" :opening="target?.themes"
    @finish="emit('finish',$event)" @fill="enter" />
  <div v-if="!active&&seed?.shown.length===4" class="seed-switch">
    <div>
      <strong>{{ t('按种子配队','Seeded teams') }}</strong>
      <span>{{ t('按当前四坑和出发顺序，预测层数与奖励','Predict floors and rewards for the current caves and launch order') }}</span>
    </div>
    <div class="entry-actions">
      <button v-if="ordinary.length" type="button" class="reuse" :disabled="running" @click="enter(undefined,true)">
        {{ t('沿用普通首波人选','Keep first-wave roster') }}
      </button>
      <button type="button" data-ug="seed" :disabled="running" @click="enter()">
        {{ ordinary.length?t('重新配队','Start fresh'):t('查看本波','View this wave') }} <span aria-hidden="true">→</span>
      </button>
    </div>
  </div>
  <template v-else-if="active">
    <div class="seed-focus">
      <label>{{ t('传说、至尊与糖果','Legendary, Supreme and candy') }}
        <select v-model="focus">
          <option value="stones">{{ t('进阶石优先','Gems first') }}</option>
          <option value="balanced">{{ t('兼顾两项','Balanced') }}</option>
          <option value="candy">{{ t('糖果优先','Candy first') }}</option>
        </select>
      </label>
      <label>{{ t('借位','Guests') }}
        <select v-model="tier" data-ug="seed-tier">
          <option :value="null">{{ t('全自有','Owned only') }}</option>
          <option v-for="(bonus,i) in [0,3,6,10,15]" :key="i" :value="i">
            {{ t('自由借位','Allow guests') }} +{{ bonus }}%
          </option>
        </select>
      </label>
      <small v-if="tier!=null">{{ t('按 30 位假设好友筛选。请核对借员练度和亲密度。','Uses 30 hypothetical friends. Check guest stats and friendship before sending.') }}</small>
    </div>
    <Panel :box="waveBox" :revision="revision" :seed="seed" :initial-trips="start"
      :goal="goal" :focus="focus" :night="false" :friendship="points[tier]"
      :run-wave="runWave" @close="emit('change',false)" />
  </template>
</template>

<style scoped>
.seed-focus{display:flex;align-items:center;gap:8px 20px;flex-wrap:wrap}
.seed-focus label{display:flex;align-items:center;gap:10px;font-weight:650;flex-wrap:wrap}
.seed-focus small{color:var(--vp-c-text-2);font-size:13px}
.seed-focus select{appearance:auto;border:1px solid var(--ug-border);border-radius:8px;color:var(--ug-tone);background:var(--ug-wash);padding:8px 12px;min-height:42px}
.seed-switch,.seed-focus{margin-bottom:14px}
.seed-switch{display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;
  padding:14px 16px;border:1px solid var(--ug-border);border-radius:12px;background:var(--ug-wash);line-height:1.5}
.seed-switch strong{display:block;color:var(--ug-tone);font-size:16px;font-weight:750}
.seed-switch div>span{color:var(--vp-c-text-2);font-size:13px}
.entry-actions{display:flex;gap:8px;flex-wrap:wrap}
.seed-switch .reuse{border:1px solid var(--ug-tone);background:var(--vp-c-bg);color:var(--ug-tone)}
.seed-switch .reuse:hover{background:var(--ug-wash)}
.seed-switch button{min-height:44px;font-weight:650;color:white;background:#125883;border-radius:9px;
  padding:8px 16px;cursor:pointer}
.seed-switch button:hover{background:#0c476c}
.seed-switch button:focus-visible{outline:3px solid var(--ug-tone);outline-offset:3px}
.seed-switch button:disabled{opacity:.6;cursor:wait}
@container underground (max-width:520px){.seed-switch button,.entry-actions{width:100%}}
</style>
