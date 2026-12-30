<script setup>
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import { caveNames, caveNamesEn } from '../utils/undergroundNames.mjs';
import TrainingCard from './TrainingCard.vue';
import BoxMoveSettings from './BoxMoveSettings.vue';
import UndergroundResourceIcon from './UndergroundResourceIcon.vue';

const props = defineProps({ row: Object, active: Boolean, sent: Boolean, duration: String });
defineEmits(['confirm']);
const { t, tf, pokeName, typeName } = useLocale();
const drops = computed(() => {
  const labels = t(['普通','少见','稀有','传说','至尊'], ['Common','Uncommon','Rare','Legendary','Supreme']);
  const { geodes, shards, candy } = props.row;
  const list = geodes.flatMap((amount, tier) => amount ? [{
    tier, amount, name: labels[tier] + t('晶洞', ' Geode')
  }] : []);
  if (!list.length) list.push({ name: t('晶洞', 'Geodes'), amount: 0 });
  return [...list, { tier: 'shards', name: t('真碎片', 'Shards'), amount: shards },
    { tier: 'candy', name: t('神奇糖果', 'Rare Candy'), amount: candy }];
});
</script>

<template>
  <article class="seed-trip" :class="{ active }" :aria-current="active ? 'step' : undefined">
    <header>
      <b class="number">{{ tf('第 {n} 趟', 'Trip {n}', { n: row.number }) }}</b>
      <strong>{{ tf('坑 {n}', 'Bay {n}', { n: row.slot + 1 }) }} · {{ t(caveNames, caveNamesEn)[row.theme] }}</strong>
      <span class="duration">{{ duration }}</span>
    </header>
    <div class="result">
      {{ t('起层', 'Start') }} F{{ row.fromFloor }} →
      <strong>{{ t('到达', 'Reached') }} F{{ row.floor }}</strong>
      <span v-if="row.cleared < row.fromFloor" class="notice">{{ t('起层未通过', 'First floor not cleared') }}</span>
      <span v-else>{{ t('已通过', 'Cleared') }} F{{ row.cleared }}</span>
    </div>
    <ol :aria-label="t('编队顺序', 'Team slots')">
      <li v-for="(m,i) in row.members" :key="i" :class="{ loan: m.source==='loan' }">
        <TrainingCard compact :member="m" :name="pokeName(m.id)" :slot-no="i+1" :borrowed="sent">
          <BoxMoveSettings :ban="m.ban" :restore="m.restore" />
        </TrainingCard>
        <div v-if="m.source==='loan'" class="guest">{{ sent ? t('已借', 'Borrowed') : t('建议借', 'Guest') }}</div>
        <div v-else-if="!sent" class="notice">
          <span v-if="m.source==='daycare'">{{ t('先从培育屋取回', 'Collect from Day Care first') }}</span>
          <span v-for="bay in m.notes.drafts" :key="bay">{{ tf('若在坑 {n} 待命，先移出', 'Remove from bay {n} if assigned', {n:bay}) }}</span>
          <span v-if="m.notes.road">{{ t('若在出战，需确认离队', 'Confirm removal if battling') }}</span>
          <span v-if="m.notes.raid">{{ t('先核对团战队伍', 'Check the raid team first') }}</span>
        </div>
      </li>
    </ol>
    <div class="drops">
      <span v-for="item in drops" :key="item.name">
        <UndergroundResourceIcon v-if="item.tier !== undefined" :tier="item.tier" :label="item.name" />
        {{ item.name }} <b>{{ item.amount }}</b>
      </span>
      <span v-for="key in row.plates" :key="key">{{ tf('{type}石板', '{type} Plate', {type:typeName(key)}) }}</span>
    </div>
    <p v-if="row.bonus" class="bonus">{{ tf('本趟真碎片、糖果另加 {pct}%，以收队取整为准。', 'Shards and candy get an extra {pct}% on this trip, rounded at collection.', {pct:row.bonus}) }}</p>
    <button type="button" class="send" data-ug="seed-confirm" :disabled="!active" @click="$emit('confirm', row)">
      {{ sent ? t('已确认派出', 'Dispatch recorded') : active ?
        tf('确认已在游戏中派出第 {n} 趟', 'Confirm I sent trip {n} in the game', {n:row.number}) :
        tf('先确认第 {n} 趟', 'Confirm trip {n} first', {n:row.number-1}) }}
    </button>
  </article>
</template>

<style scoped>
.seed-trip { container: seed-trip / inline-size; display:flex; flex-direction:column; min-width:0; padding:12px;
  background:var(--pc-surface); border:1px solid var(--keyline); border-radius:12px; }
.active { border-color:var(--accent); box-shadow:inset 0 3px var(--accent); }
header,.result,.drops,.drops span { display:flex; align-items:center; flex-wrap:wrap; gap:4px 8px; }
header { font-size:15px; }
.number { padding:2px 7px; border-radius:6px; color:var(--accent); background:var(--tint); }
.duration { font-size:13px; margin-inline-start:auto; font-variant-numeric:tabular-nums; }
.result { margin-top:7px; color:var(--vp-c-text-2); }
.result strong { color:var(--vp-c-text-1); }
ol { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; padding:0; margin:10px 0; list-style:none; }
ol li { min-width:0; padding:0; margin:0; text-align:center; }
li :deep(.ps-card) { padding:6px; border-radius:8px; box-shadow:none; }
.loan :deep(.ps-card) { border-color:var(--accent); }
li :deep(.ps-avatar-box) { height:62px; max-width:96px; }
li :deep(.ps-sprite) { width:60px; height:60px; object-fit:contain; }
li :deep(.ps-name) { font-size:13px; flex-wrap:wrap; }
li :deep(.ps-types) { display:none; }
li :deep(.box-move-setting) { max-width:100%; margin-inline:auto; }
.guest,.notice { font-size:13px; font-weight:650; }
.guest { color:var(--accent); }
.notice { color:var(--vp-c-warning-1); }
.notice span { display:block; }
.drops { margin-top:auto; border-top:1px solid var(--keyline); padding-top:8px; gap:6px 12px; }
.drops span { gap:4px; font-size:13px; }
.drops :deep(img) { width:21px; height:21px; }
.bonus { margin:6px 0 0; font-size:13px; color:var(--vp-c-text-2); }
.send { margin-top:10px; min-height:44px; width:100%; border-radius:8px; font-weight:650; padding:8px;
  background:#125883; color:white; cursor:pointer; }
.send:disabled { background:var(--vp-c-bg-soft); color:var(--vp-c-text-2); cursor:default; }
.send:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
@container seed-trip (max-width:400px) {
  ol { grid-template-columns:1fr; }
  li :deep(.ps-card) { display:grid; grid-template-columns:60px minmax(0,1fr); align-items:center; gap:2px; padding:5px; }
  li :deep(.ps-avatar-box) { grid-column:1; grid-row:2/5; max-width:100%; }
  li :deep(.ps-card-top) { grid-column:1 / -1; }
  li :deep(.box-move-setting) { grid-column:2; }
  li :deep(.training-details) { flex-direction:row; flex-wrap:wrap; justify-content:center; margin:0; }
}
</style>
