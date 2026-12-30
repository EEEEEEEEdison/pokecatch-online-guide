<script setup>
import {computed,defineAsyncComponent,shallowRef} from 'vue';
import {useLocale} from '../utils/i18n';
import {currentPlans,currentWave} from '../utils/undergroundPlay.mjs';
import {runSeedWave} from '../utils/ugSeedClient.mjs';

const Panel=defineAsyncComponent(()=>import('./UndergroundSeedPanel.vue'));
const props=defineProps(['box','revision','running','active','report','plan','target']);
const emit=defineEmits(['change']);
const {t}=useLocale();
const seed=shallowRef(props.box.undergroundSeed);
const start=shallowRef(null);
const goal={stones:[3,4],candy:true};
const focus=shallowRef('stones');
const ordinary=computed(()=>{
  const {report,revision,target,plan}=props;
  if(!report?.dynamic||report.revision!==revision||seed.value?.sent!==0||
    !target?.themes.every((theme,i)=>theme===seed.value.shown[i]))return [];
  const trips=currentWave(currentPlans(report,target.themes)[plan],0);
  return trips.some(t=>t.loan||t.protected)?[]:trips;
});
function enter(){
  seed.value=props.box.undergroundSeed;
  if(!seed.value)return;
  start.value=ordinary.value;
  emit('change',true);
}
</script>

<template>
  <div v-if="!seed" class="seed-switch" role="status">
    {{ t('地下数据已过期。重新导出即可用种子配队，普通方案仍可用。','The Underground data expired. Export again for seeded teams. Regular plans still work.') }}
  </div>
  <div v-else-if="!active" class="seed-switch">
    <div>
      <strong>{{ t('按种子配队','Seeded teams') }}</strong>
      <span>{{ t('全自有 · 传说、至尊与神奇糖果','Owned only · Legendary, Supreme and Rare Candy') }}</span>
    </div>
    <button type="button" data-ug="seed" :disabled="running" @click="enter">
      {{ t('查看本波','View this wave') }} <span aria-hidden="true">→</span>
    </button>
  </div>
  <template v-else>
    <div class="seed-focus">
      <label>{{ t('全自有 · 三奖侧重','Owned only · Reward priority') }}
        <select v-model="focus">
          <option value="stones">{{ t('进阶石优先','Gems first') }}</option>
          <option value="balanced">{{ t('兼顾两项','Balanced') }}</option>
          <option value="candy">{{ t('糖果优先','Candy first') }}</option>
        </select>
      </label>
    </div>
    <Panel :box="box" :revision="revision" :seed="seed" :initial-trips="start"
      :goal="goal" :focus="focus" :night="false" :friendship="0"
      :run-wave="runSeedWave" @close="emit('change',false)" />
  </template>
</template>

<style scoped>
.seed-focus label{display:flex;align-items:center;gap:10px;font-weight:650;flex-wrap:wrap}
.seed-focus select{border:1px solid var(--ug-border);border-radius:8px;color:var(--ug-tone);background:var(--ug-wash);padding:8px 12px;min-height:42px}
.seed-switch,.seed-focus{margin-bottom:14px}
.seed-switch{display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;
  padding:14px 16px;border:1px solid var(--ug-border);border-radius:12px;background:var(--ug-wash);line-height:1.5}
.seed-switch strong{display:block;color:var(--ug-tone);font-size:16px;font-weight:750}
.seed-switch div span{color:var(--vp-c-text-2);font-size:13px}
.seed-switch button{min-height:44px;font-weight:650;color:white;background:#125883;border-radius:9px;
  padding:8px 16px;cursor:pointer}
.seed-switch button:hover{background:#0c476c}
.seed-switch button:focus-visible{outline:3px solid var(--ug-tone);outline-offset:3px}
.seed-switch button:disabled{opacity:.6;cursor:wait}
@container underground (max-width:520px){.seed-switch button{width:100%}}
</style>
