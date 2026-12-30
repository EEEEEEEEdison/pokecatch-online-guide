<script setup>
import { computed, nextTick, ref } from 'vue';
import { useLocale } from '../utils/i18n';
import { caveNames, caveNamesEn } from '../utils/undergroundNames.mjs';
import { refreshOptions, waveTime } from '../utils/ugSeedUi.mjs';
import { useSeedWave } from '../utils/ugSeedUiSession.mjs';
import UndergroundCaveSelect from './UndergroundCaveSelect.vue';
import UndergroundSeedTrip from './UndergroundSeedTrip.vue';

const props = defineProps({
  box: Object, revision: [Number, String], seed: Object, initialTrips: Array, goal: Object,
  focus: String, night: Boolean, friendship: Number, runWave: Function
});
const emit = defineEmits(['close']);
const { t, tf } = useLocale();
const { state, seed, rows, draws, filling, editing, running, progress, error, blocked,
  calculate, cancel, discardProposal, mismatch, confirm, endPrefix, editBays, collect } = useSeedWave(props);
const panel = ref(null);
const done = computed(() => state.value?.sent === 10 && !state.value.pending.length);
const totalTime = computed(() => state.value.elapsed + waveTime(state.value.pending));
const returning = computed(() => editing.value ? state.value.last : state.value);
const changed = i => returning.value.pending.some(row => row.slot === i);
const issue = computed(() => {
  switch (blocked.value || error.value) {
    case 'IMPORT': return t('无法核对今日四坑数据。请在游戏中收齐队伍，用新版书签重新导出并导入 Box。', 'Could not verify today’s bays. Collect all teams, export with the latest bookmark and import the new Box.');
    case 'EXPIRED': return t('游戏已跨日。请重新导出并导入今天的 Box。', 'The game day changed. Export and import today’s Box again.');
    case 'STALE': return t('派遣进度已变。请在游戏中收齐队伍，重新导出并导入 Box。', 'Dispatch progress changed. Collect your teams, then export and import a fresh Box.');
    case 'STORAGE': return t('无法核对本机派遣记录。请允许浏览器存储并重新导入。', 'Dispatch history is unavailable. Allow site storage and import a fresh Box.');
    case 'EMPTY': return t('没有可派的队伍。请检查空闲成员和借位设置。', 'No teams available. Check idle Pokémon and guest settings.');
    case 'DRAW': return t('新洞与游戏刷新规则不符，请按坑号重新核对。', 'These caves cannot appear together. Check each bay against the game.');
    case 'LIMIT': return t('本波会使累计行程达到或超过 24 小时，无法继续。', 'This wave would reach or exceed the 24-hour trip limit.');
    case 'OCCUPIED': return t('队伍里有已派或被占用的成员。请核对当前 Box。', 'A team includes a busy or previously sent Pokémon. Check your Box.');
    case 'GUEST': return t('借员或亲密度与当前设置不符，请核对后重算。', 'Guest availability or friendship changed. Check the settings and recalculate.');
    case 'MISMATCH': return t('出发顺序、洞窟或队伍与当前进度不符。请核对补洞，或收齐后重新导入。', 'Trip order, caves or teams do not match. Check the new caves or reimport after collection.');
    case 'FAILED': return t('本波未算出结果。可重试，或收齐后重新导入 Box。', 'This wave could not be calculated. Retry or reimport after collection.');
    default: return '';
  }
});
function duration(ms) {
  const seconds = Math.ceil(ms / 1000);
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return [h && h + t('时','h'), m && m + t('分','m'), (s || !m && !h) && s + t('秒','s')].filter(Boolean).join(t('', ' '));
}
function close() {
  discardProposal();
  emit('close');
}
async function proceed() {
  const task = collect();
  await nextTick();
  panel.value?.focus({ preventScroll:true });
  panel.value?.scrollIntoView({ block:'start' });
  await task;
}
</script>

<template>
  <section ref="panel" class="seed-panel" data-ug="seed" tabindex="-1" :aria-label="t('种子模式', 'Seed mode')">
    <header class="heading">
      <strong>{{ t('种子模式', 'Seed mode') }}</strong>
      <span v-if="state && !blocked" role="status">
        {{ tf('今日已派 {n}/10 趟', 'Sent today · {n}/10 trips', {n:state.sent}) }}
      </span>
      <button type="button" class="back" data-ug="seed-close" @click="close">{{ t('返回普通模式', 'Back to regular mode') }}</button>
    </header>
    <p v-if="issue" role="alert" class="warning">{{ issue }}</p>
    <template v-if="state && !blocked">
      <p v-if="totalTime" class="note">
        {{ seed.sent ? t('导入后已派行程', 'Travel dispatched since import') : t('累计已派行程', 'Scheduled travel') }}
        {{ duration(totalTime) }} · {{ t('每波按最慢队计', 'Slowest team per wave') }}
      </p>
      <p v-else-if="seed.sent" class="note">{{ t('导入前的行程未计入。', 'Travel before import is excluded.') }}</p>
      <p v-if="done" class="finish" data-ug="seed-done">{{ t('今天已派满十趟。','All ten trips dispatched today.') }}</p>
      <template v-else>
        <div v-if="!editing && !filling" class="bays" :aria-label="t('当前洞窟','Current caves')">
          <span v-for="(key,i) in state.shown" :key="i">
            <b>{{ tf('坑 {n}', 'Bay {n}', {n:i+1}) }}</b> {{ t(caveNames,caveNamesEn)[key] }}
          </span>
        </div>
        <div v-if="running" class="working" role="status">
          <span>{{ t('正在计算本波', 'Calculating this wave') }}
            <template v-if="progress">{{ progress.done }} / {{ progress.total }}</template>
          </span>
          <progress v-if="progress" :value="progress.done" :max="progress.total" :aria-label="t('已完成','Completed')" />
          <button type="button" data-ug="seed-cancel" @click="cancel">{{ t('取消', 'Cancel') }}</button>
        </div>
        <div v-else-if="!editing && !state.pending.length" class="actions">
          <button type="button" class="primary" data-ug="seed-run" :disabled="!runWave" @click="$event.detail < 2 && calculate()">
            {{ rows.length ? t('重新计算本波','Recalculate wave') : t('计算本波','Calculate this wave') }}
          </button>
          <button v-if="state.last" type="button" data-ug="seed-edit" @click="editBays">{{ t('更正补洞','Correct new caves') }}</button>
          <span v-if="!runWave" role="alert">{{ t('本页暂不能计算种子结果，可先使用普通模式。', 'Seed results are unavailable here. Use regular mode for now.') }}</span>
          <span v-else-if="!rows.length">{{ t('只计算眼前四坑。后续洞窟收队后再填。', 'Only visible caves are known. Enter new caves after collecting teams.') }}</span>
        </div>

        <template v-if="rows.length">
          <div class="wave">
            <strong>{{ filling ? t('本波已派出','Wave dispatched') : t('本波出发顺序','Send in this order') }}</strong>
            <span>{{ t('本波行程','Wave time') }} {{ duration(waveTime(rows)) }}</span>
          </div>
          <p v-if="!filling" class="guide">
            {{ t('按编号编队，游戏自动首发与替换。按下列顺序逐队派出，成功后再确认。', 'Set the numbered slots. The game picks the lead and switches automatically. Send teams in order and confirm each success.') }}
          </p>
          <p class="note">{{ t('本波按此配置计算，晶洞未开。','Results use this setup before opening geodes.') }}
            <template v-if="state.sent + rows.length - state.pending.length < 10">{{ t('后续洞窟待刷新。', 'Future caves are unknown.') }}</template>
          </p>
          <p v-if="!filling && rows.some(row => row.guest)" class="note">
            {{ tf('借员按 {n} 点亲密度。每次借不同个体，每位好友每天最多三只。', 'Guests use {n} friendship. Use distinct copies, up to three per friend each day.', {n:friendship}) }}
          </p>
          <div class="trips">
            <UndergroundSeedTrip v-for="(row,i) in rows" :key="row.number" :row="row" :duration="duration(row.ms)"
              :active="i === state.pending.length" :sent="i < state.pending.length" @confirm="confirm" />
          </div>
          <button v-if="state.pending.length && !filling" type="button" data-ug="seed-partial" @click="endPrefix">
            {{ t('其余队伍不派，仅登记已派的坑','Stop here and collect only the confirmed teams') }}
          </button>
        </template>

        <div v-if="filling || editing" class="return" data-ug="seed-return">
          <template v-if="state.sent < 10">
            <strong>{{ editing ? t('更正上波补洞','Correct last wave’s caves') : t('整波收齐后，按坑号填新洞','After collection, enter new caves by bay') }}</strong>
            <p class="note">{{ t('未派坑位保留，今天已派过的成员不能再用。', 'Idle bays stay unchanged. Pokémon sent today stay unavailable.') }}</p>
            <div class="draws">
              <UndergroundCaveSelect v-for="(key,i) in draws" :key="i" :bay="i" :opening="draws" :model-value="key"
                :label="tf('坑 {n}', 'Bay {n}', {n:i+1})" :disabled="!changed(i)" :choices="refreshOptions(returning)"
                @update:model-value="draws[i]=$event" />
            </div>
          </template>
          <button type="button" data-ug="seed-collect" class="primary" :disabled="state.sent < 10 && draws.includes('')" @click="proceed">
            {{ state.sent === 10 ? t('末波已收齐，完成今日派遣', 'Last wave collected · Finish day') :
              editing ? t('按更正后的洞窟重算','Recalculate with corrected caves') : t('本波已收齐，计算下一波','Wave collected · Calculate next wave') }}
          </button>
        </div>
        <details class="correction">
          <summary>{{ t('实际洞窟、顺序或队伍不同？', 'Different caves, order or teams?') }}</summary>
          <p>{{ t('只填错新洞且还没派下一波，可更正补洞。若游戏中已派的顺序、队伍、招式或起层不同，请停止使用本次结果。收齐后重新导出并导入 Box，已派次数不会退回。', 'If only the cave entry is wrong, correct it before the next dispatch. If the order, team, moves or starting floor changed in the game, stop using these results. Collect all teams and import a fresh Box. Sent trips still count.') }}</p>
          <button type="button" data-ug="seed-resync" @click="mismatch">{{ t('停用本次结果，准备重新导入','Stop using this import') }}</button>
        </details>
      </template>
    </template>
  </section>
</template>

<style scoped src="./UndergroundSeedPanel.css"></style>
