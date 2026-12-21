<script setup>
import { computed, reactive, ref, watch, onBeforeUnmount } from 'vue';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import data from '../../data/underground-full.json';
import { freshDay, conditions, starts, afterVisit, dispatchPreview } from '../utils/undergroundBoxPage.mjs';
import { inventory } from '../utils/boxTeam/request.mjs';

const props = defineProps(['box', 'revision', 'saved']);
const emit = defineEmits(['change','remember']);
const { t, tf, regionName } = useLocale();
const { trUgTheme } = useDomainI18n();
const saved = props.saved?.revision === props.revision ? props.saved : null;
const form = reactive(saved?.form ?? freshDay(props.box));
const state = computed(() => conditions(form, props.box));
const stock = computed(() => inventory(props.revision, props.box));
const preview = computed(() => dispatchPreview(stock.value, state.value));
const exclusions = computed(() => ({
  REGION:t('地区不符','Wrong region'),
  UNDERGROUND_BUSY:t('地下在途','On expedition'),
  FACTORY_BUSY:t('工厂占用','In factory'),
  DAYCARE:t('寄养中','In day care')
}));
const importedState = computed(() => props.box.linkTo === null
  ? t('已合流或未连接','Merged or no active link')
  : tf('正与{region}连接，尚未合流','Linked to {region}, not yet merged',{region:regionName(props.box.linkTo)}));
const pending = ref(saved?.pending ?? null);
const collected = ref(saved?.collected ?? []);
const elapsed = ref(saved?.elapsed ?? null);
onBeforeUnmount(() => emit('remember',{revision:props.revision,form,pending:pending.value,
  collected:collected.value,elapsed:elapsed.value}));
const root = ref(null);
const away = computed(() => props.box.mons.filter(m => m.source === 'under').length);
const active = computed(() => pending.value?.trips.filter(row => row.claim > pending.value.now) ?? []);
const frozen = computed(() => !!(pending.value || form.resume));
const needsNew = i => pending.value && collected.value.includes(i);
const canApply = computed(() => pending.value && collected.value.length && state.value.target &&
  elapsed.value > pending.value.now && elapsed.value < 1440);
watch([state, pending, preview], () => {
  const {target, context, night} = state.value;
  emit('change', {target:pending.value || preview.value.issue ? null : target, context, night, revision:props.revision});
}, {immediate:true});

function record(prefix) {
  pending.value = prefix;
  collected.value = [];
  elapsed.value = null;
  root.value.scrollIntoView({block:'start'});
}
function toggle(i) {
  const was = collected.value.includes(i);
  collected.value = was ? collected.value.filter(x => x !== i) : [...collected.value, i];
  form.themes[i] = was ? active.value.find(row => row.slot === i).theme : '';
  const times = active.value.filter(row => collected.value.includes(row.slot)).map(row => row.end);
  elapsed.value = times.length ? Math.max(Math.floor(pending.value.now) + 1, Math.ceil(Math.max(...times))) : null;
}
function applyVisit() {
  if (!canApply.value) return;
  form.resume = afterVisit(pending.value, collected.value, elapsed.value);
  pending.value = null;
}
function restart() {
  pending.value = null;
  Object.assign(form, freshDay(props.box));
}
defineExpose({record});
</script>

<template>
  <div ref="root" class="ug-settings">
    <div class="ug-title">
      <strong>{{ t('全天派遣', 'Full-day dispatch') }}</strong>
      <span v-if="form.slots" class="ug-cap">{{ tf('{s} 坑 · 每日最多 {n} 趟', 'Open bays {s} · up to {n} trips per day', {s:form.slots,n:state.maxTrips}) }}</span>
    </div>
    <p>{{ t('按新一天的上限规划，不扣今天已派次数。只填游戏当前显示的洞窟，后续主题收队再确认。', 'Uses a fresh day’s limit, ignoring today’s sends. Enter the caves shown in game. Confirm the next caves after collection.') }}</p>
    <div v-if="!frozen" class="ug-row">
      <label v-if="!box.underground">{{ t('已开坑位', 'Open bays') }}
        <select v-model.number="form.slots" data-ug="slots">
          <option :value="0" disabled>{{ t('请选择', 'Select') }}</option>
          <option v-for="n in 4" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <label v-if="!box.underground">{{ t('已开最高起层', 'Highest unlocked start') }}
        <select v-model.number="form.highest" data-ug="highest">
          <option :value="0" disabled>{{ t('请选择', 'Select') }}</option>
          <option v-for="n in starts" :key="n" :value="n">F{{ n }}</option>
        </select>
      </label>
      <label>{{ t('战斗时段', 'Battle time') }}
        <select v-model="form.night" data-ug="night">
          <option :value="false">{{ t('白天', 'Day') }}</option>
          <option :value="true">{{ t('夜晚', 'Night') }}</option>
        </select>
      </label>
    </div>
    <p v-if="state.levels.length">{{ t('已开放起层', 'Unlocked starts') }} · {{ state.levels.map(x=>'F'+x).join(' / ') }}</p>
    <template v-if="!frozen">
      <div v-if="!state.imported" class="ug-link">
        <label>{{ t('导出 Box 时，神奥是否仍在连接、尚未合流？','When you exported this Box, was Sinnoh still linked and separate?') }}
          <select v-model="form.link" data-ug="link">
            <option value="" disabled>{{ t('请选择连接状态','Select link status') }}</option>
            <option value="sinnoh">{{ t('是，神奥尚未合流','Yes, Sinnoh is separate') }}</option>
            <option value="other">{{ t('否，其他情况','No, all other cases') }}</option>
          </select>
        </label>
        <p>{{ t('已前往神奥、还没打通神奥联盟时选「是」。已合流、未连接或连接其他地区时选「否」。','Choose Yes if you had reached Sinnoh but had not cleared its League. Choose No if merged, unlinked or linked elsewhere.') }}</p>
      </div>
      <p v-else data-ug="imported">{{ t('Box 记录的连接状态','Link status from Box') }} · {{ importedState }}</p>
      <p v-if="!state.imported || !box.underground" class="ug-export">
        <template v-if="!state.imported && box.factoryIndices === undefined">{{ t('旧书签未记录工厂占用，按派遣前工厂已结束试算。若工厂仍在运行，请用新版书签从游戏重新导出并导入。','Older bookmarks omit Factory assignments. This plan assumes the run ends before dispatch. If it is still active, use the latest bookmark to export again from the game and reimport.') }}</template>
        <template v-else>{{ t('用新版书签重新导出并导入，可带入连接状态和已有地下进度。','Export again with the latest bookmark and reimport to include link status and any Underground progress.') }}</template>
      </p>
    </template>
    <div v-if="!frozen" class="ug-confirm">
      <label><input v-model="form.unlocked" type="checkbox" data-ug="unlocked">{{ t('已解锁地下通道', 'Underground is unlocked') }}</label>
      <label v-if="away"><input v-model="form.returned" type="checkbox" data-ug="returned">{{ tf('导入时地下在途的 {n} 只已在开局前全部归队（仍须符合地区限制）', 'All Pokémon on expedition at import ({n}) returned before the day started. Region restrictions still apply.', {n:away}) }}</label>
      <label v-if="box.factoryIndices"><input v-model="form.released" type="checkbox">{{ t('开局前糖果工厂已结束，否则保留占用', 'Factory finished before the day started. Otherwise keep its members busy.') }}</label>
    </div>
    <div v-if="frozen" class="ug-record">
      <strong>{{ tf('已派 {n} 趟，个体不再复用', '{n} trips sent. Members stay reserved.', {n:(pending || form.resume).trips.length}) }}</strong>
      <button type="button" @click="restart">{{ t('清空本页排程', 'Reset this plan') }}</button>
    </div>
    <div v-if="pending" class="ug-return">
      <strong>{{ t('收队后勾选已收回的坑位', 'After collection, check the bays you collected') }}</strong>
      <div class="ug-confirm">
        <label v-for="row in active" :key="row.slot">
          <input type="checkbox" :data-collected="row.slot" :checked="needsNew(row.slot)" @change="toggle(row.slot)">
          {{ tf('坑 {i} · 预计第 {m} 分钟结束', 'Bay {i} · due at +{m} min', {i:row.slot+1,m:Math.ceil(row.end)}) }}
        </label>
      </div>
      <label>{{ t('实际收队距首次派出（分钟，可修正预填值）', 'Minutes since first dispatch at collection (edit the estimate)') }}
        <input v-model.number="elapsed" data-ug="elapsed" type="number" :min="Math.floor(pending.now)+1" max="1439">
      </label>
    </div>
    <div class="ug-row caves">
      <label v-for="i in form.slots" :key="i">{{ tf('坑 {i}', 'Bay {i}', {i}) }}
        {{ needsNew(i-1) ? t('· 新主题', '· new cave') : '' }}
        <select v-model="form.themes[i-1]" :data-cave="i-1" :disabled="frozen && !needsNew(i-1)">
          <option value="" disabled>{{ t('选当前洞窟', 'Current cave') }}</option>
          <option v-for="th in data.themes" :key="th.key" :value="th.key">{{ trUgTheme(th.shortZh) }}</option>
        </select>
      </label>
    </div>
    <p v-if="state.duplicate" role="alert">{{ t('当前洞窟不能重复，请核对坑位。', 'Current caves must be distinct. Check the bays.') }}</p>
    <p v-if="state.mismatch" role="alert">{{ t('坑数与扩格记录不一致，请重新导入。', 'Bay count and expansions conflict. Please reimport.') }}</p>
    <div v-if="!frozen" class="ug-check" role="status" data-ug="eligibility"
      :data-available="preview.available" :data-issue="preview.issue">
      <p v-if="preview.issue==='locked'">{{ t('请确认已解锁地下通道，再检查可用成员。','Confirm Underground is unlocked to check eligibility.') }}</p>
      <p v-else-if="preview.issue==='link'">{{ t('请先选择神奥的连接状态，才能判断哪些成员可用。','Select the Sinnoh link status to check which members are available.') }}</p>
      <p v-else-if="preview.issue==='factory'">{{ t('无法确定工厂占用的成员。请重新导出并导入 Box，或在工厂结束后确认。','Factory members are unknown. Export and import again, or confirm the factory has finished once it ends.') }}</p>
      <p v-else-if="preview.issue==='invalid'">{{ t('请核对坑位、起层和当前洞窟。','Check your bays, starting floors and visible caves.') }}</p>
      <template v-else>
        <div class="ug-count">
          <strong>{{ tf('可用 {n} / {total} 只','{n} of {total} available',{n:preview.available,total:preview.total}) }}</strong>
          <span v-for="(n,reason) in preview.excluded" :key="reason" :data-exclusion="reason">{{ exclusions[reason] }} {{ n }}</span>
        </div>
        <p v-if="preview.issue==='members'">{{ tf('每趟需要 3 只，还差 {n} 只才能出发。','Each trip needs 3 members. You need {n} more to dispatch.',{n:3-preview.available}) }}</p>
        <p v-if="preview.issue==='groups'">{{ tf('同队需要 3 个不同组，目前只有 {n} 组。同形态同色的重复个体算一组，Mega 和原始形态合计限 1 只。请补充可同队的成员后重新导入。','Your members cover {n} of the 3 groups needed. Copies of the same form and color count as one group. Mega and Primal forms share one slot. Add compatible members and reimport.',{n:preview.groups}) }}</p>
        <template v-if="preview.issue==='members' || preview.issue==='groups'">
          <p v-if="preview.excluded.REGION && state.link==='sinnoh'">{{ t('神奥尚未合流时，只能派神奥一侧的成员。请核对连接状态。若仍未合流，请在神奥补齐队员，或合流后重新导出并导入。','Until Sinnoh merges, only members on the Sinnoh side can go. Check the link status. If it is still separate, add members there or export and reimport after merging.') }}</p>
          <p v-else-if="preview.excluded.REGION">{{ t('其他尚未合流地区的成员无法派往神奥。请核对连接状态，合流后重新导出并导入。','Members in another unmerged region cannot go to Sinnoh. Check the link and export and reimport after merging.') }}</p>
          <p v-if="preview.excluded.UNDERGROUND_BUSY || preview.excluded.FACTORY_BUSY">{{ t('实际收队或结束工厂后，再勾选对应的确认项。','Confirm returns or factory completion above only after they happen.') }}</p>
          <p v-if="preview.excluded.DAYCARE">{{ t('取回寄养成员后，重新导出并导入 Box。','Retrieve members from day care, then export and reimport your Box.') }}</p>
          <p v-if="preview.issue==='members' && preview.available===preview.total">{{ t('补齐可同队的成员后，请重新导出并导入 Box。','Add eligible members, then export and reimport your Box.') }}</p>
        </template>
        <p v-if="preview.issue==='settings' && !state.duplicate && !state.mismatch">{{ t('请补齐坑位、起层和各坑当前洞窟。','Complete the bays, starting floor and current cave for each bay.') }}</p>
        <p v-if="preview.possible && preview.shortfall">{{ tf('按人数最多可派 {n} 趟，派满还差 {gap} 只。可尝试生成部分计划。','By headcount, up to {n} of {max} trips are possible. You need {gap} more for a full day. Try generating a partial plan.',{n:preview.tripUpperBound,max:state.maxTrips,gap:preview.shortfall}) }}</p>
      </template>
    </div>
    <button v-if="pending" class="apply" type="button" data-ug="apply" :disabled="!canApply" @click="applyVisit">
      {{ t('确认归队和新主题，再点生成', 'Confirm returns and caves, then generate again') }}
    </button>
    <p v-else-if="form.resume">{{ t('当前条件已更新，点击生成续排。已派趟次的收益仍为预估。', 'Conditions updated. Generate to replan. Previous trips still use estimated yields.') }}</p>
  </div>
</template>

<style scoped>
.ug-settings { scroll-margin-top: 120px; font-size: 14px; line-height: 1.55; }
.ug-title, .ug-record, .ug-row, .ug-confirm { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin: 9px 0; }
.ug-title, .ug-record { justify-content: space-between; }
.ug-title strong { font-size: 16px; }
.ug-settings p { color: var(--vp-c-text-2); margin: 6px 0; }
.ug-cap, button { color: var(--vp-c-brand-1); font-weight: 600; }
.ug-confirm label { display: flex; align-items: center; gap: 7px; cursor: pointer; min-height: 32px; }
input[type=checkbox] { appearance: auto; width: 16px; height: 16px; flex: none; accent-color: var(--vp-c-brand-1); }
.ug-row { align-items: end; }
.ug-row label, .ug-return > label { display: grid; gap: 4px; min-width: 0; }
.caves label { flex: 1 1 158px; }
.caves select { min-width: 0; width: 100%; }
.ug-link label { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-weight: 600; }
.ug-link p, .ug-export { font-size: 13px; }
.ug-check { padding: 10px 12px; background: var(--vp-c-bg-soft); border-radius: 8px; margin-top: 12px; }
.ug-check p { margin: 0; }
.ug-check p + p, .ug-count + p { margin-top: 5px; }
.ug-count { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
.ug-count span { font-size: 13px; color: var(--vp-c-text-2); }
.ug-check:is([data-issue=members],[data-issue=groups]) strong { color: var(--vp-c-warning-1); }
select, input[type=number] { appearance: auto; border: 1px solid var(--vp-c-border); border-radius: 8px; padding: 6px 10px; min-height: 38px; background: var(--vp-c-bg); color: var(--vp-c-text-1); max-width: 100%; }
.ug-return { background: var(--vp-c-bg-soft); padding: 12px; border-radius: 10px; }
.apply { padding: 9px 14px; background: var(--vp-c-brand-soft); border-radius: 8px; }
.apply:disabled { opacity: .55; cursor: not-allowed; }
.ug-settings [role=alert] { color: var(--vp-c-danger-1); }
</style>
