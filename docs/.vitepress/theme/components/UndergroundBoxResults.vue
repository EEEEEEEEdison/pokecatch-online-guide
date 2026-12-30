<script>
// A report is immutable. Switching tabs can remount this component without
// changing the report. Never carry observations over to another calculation.
const observed = new WeakMap();
const openingDepths = new WeakMap();
</script>

<script setup>
import { computed, ref, shallowRef, toRaw, watch } from 'vue';
import UndergroundBranchBar from './UndergroundBranchBar.vue';
import UndergroundResourceIcon from './UndergroundResourceIcon.vue';
import UndergroundTraining from './UndergroundTraining.vue';
import {currentPlans,currentWave,sentCount,fitsWave,waveDuration} from '../utils/undergroundPlay.mjs';
import { branchView, initialBranch, boxRouteIdentity } from '../utils/undergroundBranchView.mjs';
import { planDepth } from '../utils/undergroundBoxReach.mjs';
import { evaluate } from '../utils/undergroundGoals.mjs';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import { sections, commitWave, tripMembers, waveGroups, dispatchNotes } from '../utils/undergroundBoxPage.mjs';
import { boxMembers } from '../utils/box.mjs';
import { boxTripRequest } from '../utils/undergroundSimulation.mjs';
import { goalModel, normalizeGoal } from '../utils/undergroundBoxGoals.mjs';
import TeamSimulationLink from './TeamSimulationLink.vue';
import { caveNames, caveTypes } from '../utils/undergroundThemes.mjs';
import UndergroundTripStats from './UndergroundTripStats.vue';
import UndergroundTypes from './UndergroundTypes.vue';
import PokemonSlot from './PokemonSlot.vue';
import BoxMoveSettings from './BoxMoveSettings.vue';

const props = defineProps(['report','box','revision','target','resume','night','remaining','borrowTier','live','continuation']);
const emit = defineEmits(['record','send']);
const { t, tf, pokeName } = useLocale();
const { trUgTheme } = useDomainI18n();
const selected = defineModel('plan', { default:'income' });
const now = computed(() => props.live?.minute ?? props.resume?.now ?? 0);
const dynamic=computed(()=>!!props.report.dynamic);
const plans = computed(() => props.continuation ?? (dynamic.value?currentPlans(props.report,props.target.themes):{income:props.report.income,easy:props.report.easy}));
const choices = computed(()=>['income','easy'].filter(id=>plans.value[id]));
const plan = computed(() => plans.value[selected.value]);
const sent=computed(()=>props.live?sentCount(props.live):0);
const left=computed(()=>props.target.maxTrips-sent.value);
const dispatches=computed(()=>dynamic.value?currentWave(plan.value,now.value):[]);
const picked=ref([]);
watch(dispatches,rows=>{picked.value=rows.map(t=>t.slot);},{immediate:true});
const sendRows=computed(()=>dispatches.value.filter(t=>picked.value.includes(t.slot)));
const overLimit=computed(()=>sendRows.value.length>0 && !fitsWave(now.value,waveDuration(sendRows.value)));
const goals = computed(() => props.report.goal);
const state = ref(null);
// Store only the visible bays. Keep the two paths separate even when the
// solver returns a single shared plan.
const progressKey = id=>'pokecatch-guide:underground:route:'+id;
const planIdentity = id=>boxRouteIdentity(props,id);
function resumeBranch(report,id){
  const inMemory=observed.get(report)?.[id];
  if(inMemory?.identity===planIdentity(id))return inMemory;
  if(typeof window==='undefined')return initialBranch();
  try{
    const saved=JSON.parse(sessionStorage.getItem(progressKey(id)));
    if(saved?.identity===planIdentity(id) && Array.isArray(saved.refreshes) && typeof saved.done==='boolean'){
      const {branches,count}=report[id];
      if(!branchView(branches,props.target.themes,count,saved).invalid)return {refreshes:saved.refreshes,done:saved.done};
    }
  }catch(e){if(!(e instanceof DOMException || e instanceof SyntaxError))throw e;}
  return initialBranch();
}
watch([()=>props.report,selected],([report,id])=>{
  state.value=!report.dynamic&&report[id]?.branches ? resumeBranch(report,id) : null;
},{immediate:true,flush:'sync'});
function changeBranch(next){
  const report=props.report;
  const saved={...next,identity:planIdentity(selected.value)};
  observed.set(report,{...observed.get(report),[selected.value]:saved});
  state.value=next;
  if(typeof window!=='undefined'){
    try{sessionStorage.setItem(progressKey(selected.value),JSON.stringify(saved));}
    catch(e){if(!(e instanceof DOMException))throw e;} // Same-page navigation still uses the report.
  }
}
const branch = computed(()=>state.value && branchView(plan.value.branches,props.target.themes,plan.value.count,state.value));
const num = v => v.toFixed(2);
const labels = computed(() => t(['普通','少见','稀有','传说','至尊'],['Common','Uncommon','Rare','Legendary','Supreme']));
function yieldsFor(totals){
  if(!goals.value)return [{tier:'eq',name:t('碎片等值','Shard value'),amount:num(totals.eq??totals.scores[0])}];
  const items=[];
  if(goals.value.stones.length===5)items.push([t('碎片等值','Shard value'),totals.scores[0]]);
  else if(goals.value.stones.length){
    const stones=goals.value.stones;
    const exchange=totals.geodes ? evaluate(totals,stones).exchange : null;
    totals.scores.forEach((v,i)=>{
      const tier=stones.at(-1-i);
      const note=exchange?.[tier]>0 ? t('（含折算）',' (incl. exchange)') : '';
      items.push([labels.value[tier],v,note,tier]);
    });
  }
  if(goals.value.candy)items.push([t('神奇糖果','Rare Candy'),totals.candy,null,'candy']);
  return items.map(([name,v,note,icon])=>({name,note,tier:icon??'eq',amount:v>0&&v<.01?'<0.01':num(v)}));
}
const stock = computed(() => ({ mons: boxMembers(props.box) }));
const replay = computed(() => ({ night: props.night, seed: props.report.seeds.verify }));
const pricing=computed(()=>goalModel(normalizeGoal(goals.value),props.report.profile??{}));
// Replay validates the dispatch prefix before it passes us a continuation.
// That plan describes the actions still available, never the opening quote.
function openingFor(id){
  const p=id==='income' && dynamic.value?props.report.dynamic:props.report[id];
  if(!p || props.resume?.trips?.length || p.prefix?.length || p.now>0)return;
  if(props.continuation){
    if(props.live?.replay?.start!==0 || !sent.value || p.count!==sent.value+plans.value[id].count)return;
  }else if(sent.value)return;
  // Older fixed plans may need a projection. Never project a branch table
  // from its first wave alone, or price an opening with the current clock.
  const today=!dynamic.value && !p.branches && props.remaining!==undefined
    ?pricing.value.project(p,0,props.remaining):p.today;
  const paid=today?.scheduled;
  if(!paid || paid.excluded)return;
  if(goals.value){
    if(goals.value.candy && !Number.isFinite(paid.candy))return;
    const tiers=goals.value.stones.length;
    if(tiers && (paid.scores?.length!==(tiers===5?1:tiers) || !paid.scores.every(Number.isFinite)))return;
  }else if(!Number.isFinite(paid.eq??paid.scores?.[0]))return;
  const count=dynamic.value?p.count:today.total??p.count;
  const layouts=p.hist && Object.keys(p.hist);
  return {plan:toRaw(p),count,items:yieldsFor(paid),paidCount:paid.count,full:today.full,minutes:p.minutes,
    sizes:layouts?.length===1?[...layouts[0]].map(Number):p.sizes,
    limited:(dynamic.value || p.branches) && paid.count<count-.001};
}
const openings=computed(()=>Object.fromEntries(choices.value.map(id=>[id,openingFor(id)])));
const chosenOpening=computed(()=>openings.value[selected.value]);
function estimateTitle(n){
  return tf('开局 {n} 趟预估',n===1?'Opening estimate · 1 trip':'Opening estimate · {n} trips',{n});
}
// Plan identity survives a tab switch or wave change in the session cache.
// A different calculation (including a cold read) gets its own measurement.
const depths=shallowRef({});
watch(openings,async (rows,_,cleanup)=>{
  const controller=new AbortController();
  cleanup(()=>controller.abort());
  depths.value={};
  for(const [id,opening] of Object.entries(rows)){
    if(!opening)continue;
    const {plan}=opening;
    if(!openingDepths.has(plan)){
      const row=await planDepth(plan,{signal:controller.signal});
      if(controller.signal.aborted)return;
      openingDepths.set(plan,row?.count===opening.count?row:null);
    }
    depths.value={...depths.value,[id]:openingDepths.get(plan)};
  }
},{immediate:true});
// The guest needs the borrower's dex. Only owned members have assignment offsets.
const roster = trip => trip.loan && trip.loanShinyBonus==null ? props.box : stock.value;
function lineup(trip){
  return tripMembers(roster(trip),trip).map(m => ({...m,
    notes:m.source==='loan' ? {} : dispatchNotes(props.box,trip,m.index,now.value)
  }));
}
const suggestions = computed(() => {
  const groups = new Map();
  for (const trip of dynamic.value?sendRows.value:branch.value?.trips??plan.value.trips) {
    if (!trip.loan || trip.protected) continue;
    const {id,shiny} = trip.loan;
    const key = id + '/' + Number(shiny);
    if (!groups.has(key)) groups.set(key,{key,id,shiny,count:0});
    groups.get(key).count++;
  }
  return [...groups.values()];
});
const rows = computed(() => sections(plan.value,props.target.themes,now.value));
const fixed = computed(() => props.report.forecast==='fixed-waves');
const waves = computed(() => fixed.value ? waveGroups(plan.value) : []);
const groups = computed(() => {
  if(dynamic.value)return [{type:'wave',wave:props.live?.history.length??0,start:now.value,claim:dispatches.value[0].claim,trips:dispatches.value}];
  if(branch.value)return branch.value.trips.length ? [{type:'wave',...branch.value.waves.at(-1)}] : [];
  const list=fixed.value ? [...waves.value] : [{type:'current',trips:rows.value.current}];
  if(!fixed.value&&rows.value.later.length)list.push({type:'later',trips:rows.value.later});
  if(rows.value.protected.length)list.push({type:'protected',trips:rows.value.protected});
  return list;
});
const label = id => trUgTheme(caveNames[id]);
const minutes = v => tf('{n} 分钟','{n} min',{n:v.toFixed(1)});
const time = v => '+'+Math.ceil(v);
const names = computed(() => ({
  current:t('本轮可派','Dispatch now'), later:t('后续条件预案','Conditional later trips'),
  protected:t('已派出 · 成员已保留','Already sent · members reserved')
}));
function record() {
  emit('record',commitWave(plan.value, props.target.themes, props.revision, now.value, props.resume, replay.value));
}
</script>

<template>
  <section class="ug-plans" data-ug="results" :aria-label="t('我的派遣计划','My dispatch plan')">
    <p v-if="resume && report.pool?.shortfall" class="ug-warning" data-ug="short">
      {{ tf('派满还缺 {n} 只，先列可排趟次。', 'Short by {n} members for a full day. Showing feasible trips.', {n:report.pool.shortfall}) }}
    </p>
    <div class="ug-choices" :class="{'ug-only':choices.length===1}" role="group" :aria-label="t('选择方案','Choose a plan')">
      <button v-for="id in choices" :key="id" type="button" :data-plan="id" :aria-pressed="selected === id" @click="selected=id">
        <span class="ug-line">
          <b><i class="ug-pick" aria-hidden="true">{{ selected===id?'✓':'' }}</i>{{ id==='income'?t('总收益优先','Yield first'):t('省操作优先','Fewer visits') }}</b>
          <strong v-if="openings[id]" class="ug-scope" data-ug="estimate-scope">{{ estimateTitle(openings[id].count) }}</strong>
        </span>
        <span v-if="openings[id]" class="ug-resources" data-ug="resources">
          <span class="ug-totals" data-ug="totals">
            <span v-for="item in openings[id].items" :key="item.name" class="ug-resource">
              <span class="ug-item">
                <UndergroundResourceIcon :tier="item.tier" :label="item.name" />
                <span>{{ item.name }}<small v-if="item.note">{{ item.note }}</small></span>
              </span>
              <b>{{ item.amount }}</b>
            </span>
          </span>
        </span>
        <span v-else>{{t('暂无开局预估','Opening estimate unavailable')}}</span>
        <span v-if="openings[id]" class="ug-metrics">
          <span v-if="depths[id]" class="ug-depth" data-ug="depth">
            <span>{{ t('期望均层','Expected avg. floor') }} <b>F{{ depths[id].mean.toFixed(1) }}</b></span>
            <span>{{ t('刷新范围','Refresh range') }} P10–P90 <b>F{{ depths[id].low.toFixed(1) }}–F{{ depths[id].high.toFixed(1) }}</b></span>
            <span v-if="depths[id].estimated">{{ t('旧记录估算','Estimated from legacy data') }}</span>
          </span>
          <span v-else-if="depths[id]===undefined" class="ug-depth">{{t('正在统计均层…','Calculating average floor…')}}</span>
          <span v-if="openings[id].limited" class="ug-warning">
            {{tf('24 小时内预计收回 {n} 趟','Est. {n} trips within 24 hours',{n:num(openings[id].paidCount)})}}
          </span>
          <span class="ug-duration">
            <span v-if="openings[id].sizes" class="ug-flow" role="img" :aria-label="tf('各波趟数 {n}','Trips by wave · {n}',{n:openings[id].sizes.join(' + ')})">
              <span v-for="(size,i) in openings[id].sizes" :key="i">{{ size }}</span>
            </span>
            <span v-else-if="dynamic">{{t('随刷新调整','Adaptive')}}</span>
            <span v-if="openings[id].minutes!=null" class="ug-elapsed">{{ t('用时','Duration') }} <b>{{ minutes(openings[id].minutes) }}</b></span>
          </span>
        </span>
      </button>
    </div>
    <p v-if="chosenOpening?.limited && chosenOpening.full" class="ug-full">
      {{t('开局 · 全部领取预期','Opening · All collections')}} ·
      <span v-for="item in yieldsFor(chosenOpening.full)" :key="item.name"><UndergroundResourceIcon :tier="item.tier" :label="item.name" /> {{item.name}}{{item.note}} <b>{{item.amount}}</b> </span>
    </p>
    <p v-if="(branch || dynamic) && plan.count<left" class="ug-warning">{{tf('本方案可派 {n} 趟，尚缺 {x} 趟。','This plan covers {n} trips, {x} short of the limit.',{n:plan.count,x:left-plan.count})}}</p>
    <UndergroundBranchBar v-if="branch" :state="state" :view="branch" :count="plan.count" @change="changeBranch" />
    <p v-if="!continuation && plan.goalTotals?.excluded" class="ug-warning">{{ tf('有 {n} 趟旧记录缺少逐层分布，已保留队伍，收益不含这些趟次。','Excluded {n} earlier trips without floor distributions. Their teams stay reserved.',{n:plan.goalTotals.excluded}) }}</p>
    <div v-if="suggestions.length" class="ug-advice" data-ug="borrow-result" aria-live="polite">
      <strong>{{ branch||dynamic?t('本波借员','Guests this wave'):t('建议借','Borrow') }}</strong>
      <div v-for="{key,id,shiny,count} in suggestions" :key="key" class="ug-borrow-member">
        <PokemonSlot variant="avatar" size="sm" :id="id" :name="pokeName(id)" :shiny="shiny" />
        <b>{{ pokeName(id) }}</b>
        <span>{{ shiny?t('异色','Shiny'):t('普通色','Regular') }}</span>
        <b v-if="count>1" class="ug-quantity">×{{ count }}</b>
      </div>
    </div>
    <p v-if="!branch && !fixed && plan.conditional" class="ug-warning">{{ t('后续洞窟仅为假设，收队后请按实际洞窟续排。','Future caves are estimates. Replan with the caves revealed after collection.') }}</p>
    <template v-for="{type,start,claim,wave,trips} in groups" :key="wave??type">
      <component :is="type==='wave'||type==='current'?'section':'details'" :data-section="type">
        <h3 v-if="type==='wave'" :data-wave="wave" tabindex="-1" class="ug-section ug-wave">
          <span v-if="branch">{{tf('本波 {n} 队','Teams this wave · {n}',{n:trips.length})}}</span>
          <span v-else>{{ tf('第 {n} 波 · {count} 趟','Wave {n} · Trips {count}',{n:wave+1,count:trips.length}) }}</span>
          <small>{{ t('整波预计','Wave estimate') }} {{ minutes(claim-start) }}</small>
        </h3>
        <component v-else :is="type==='current'?'div':'summary'" class="ug-section">
          {{ names[type] }} · {{ trips.length }}
          <small v-if="type==='later'">{{ t('收队后按实际洞窟续排，暂勿派出。','Wait for collection and replan with the revealed caves.') }}</small>
        </component>
        <p v-if="type==='current' && !trips.length">{{ rows.protected.some(trip=>trip.claim>now)
          ? t('先收队，再按实际主题续排。','Collect first, then replan with the revealed caves.')
          : t('本次未排出新队伍。','No new teams were scheduled.') }}</p>
        <div class="ug-trips">
          <article v-for="trip in trips" :key="trip.order.join()" :data-trip="trip.slot">
            <header>
              <div class="ug-cave-title">
                <b><template v-if="branch || dynamic || type!=='wave' || rows.current.includes(trip)">{{ tf('坑 {n}', 'Bay {n}', {n:trip.slot+1}) }} · </template>{{ label(trip.theme) }}</b>
                <span><UndergroundTypes :types="caveTypes[trip.theme]" /></span>
              </div>
              <span v-if="type!=='wave'" class="ug-timing">
                <span>{{ t('派出','Send') }} {{ time(trip.start) }}</span>
                <span>{{ t('结束','End') }} {{ time(trip.end) }}</span>
                <span>{{ t('收队','Collect') }} {{ time(trip.claim) }}</span>
              </span>
            </header>
            <UndergroundTripStats :start="trip.fromFloor" :floor="trip.meanFloor" :terminal="trip.terminal"
              :minutes="trip.minutes" :value="trip.eq" />
            <strong v-if="trip.meanFloor<=trip.fromFloor-1" class="ug-warning">{{ t('未通过起层','Starting floor not cleared') }}</strong>
            <ol :aria-label="t('编队顺序','Team slots')">
              <li v-for="(m,i) in lineup(trip)" :key="trip.order[i]" :data-member="m.index" :class="{'ug-guest':m.source==='loan'}">
                <UndergroundTraining :member="m" :name="pokeName(m.id)" :slot-no="i+1" :borrowed="!!trip.protected" />
                <div class="ug-training">
                  <strong v-if="m.source==='daycare' && type!=='protected'" class="daycare-pickup">{{ t('组队前从培育屋取回','Collect from Day Care before dispatch') }}</strong>
                  <strong v-for="bay in m.notes.drafts" :key="bay" class="daycare-pickup">{{ tf('若仍在坑 {n} 待命，先移出','If still assigned to bay {n}, remove it first',{n:bay}) }}</strong>
                  <strong v-if="m.notes.road" class="daycare-pickup">{{ t('若仍在出战，派出时需确认离队','Confirm removal if still battling') }}</strong>
                  <strong v-if="m.notes.raid" class="daycare-pickup">{{ t('派出前核对团战队伍','Check the raid lineup before dispatch') }}</strong>
                  <BoxMoveSettings :ban="m.ban" :restore="m.restore" />
                </div>
              </li>
            </ol>
            <div class="ug-trip-actions">
              <details class="ug-breakdown">
                <summary>{{ t('收益明细','Yield details') }}</summary>
                <p><UndergroundResourceIcon tier="shards" :label="t('真碎片','Shards')" /> {{ t('预计真碎片','Est. shards') }} {{ num(trip.shards) }} · {{ t('晶洞折价','Geode value') }} {{ num(trip.geodeEq) }} · {{ t('合计等值','Value') }} {{ num(trip.eq) }} · {{ tf('模拟 {n} 场','{n} simulations',{n:trip.trials}) }}</p>
                <p v-if="trip.changes?.length && !trip.gainUnit">{{ tf('其中招式调整约增加 {n} 碎片等值','Includes an estimated gain of {n} in shard value from move changes',{n:num(trip.acceptedGain)}) }}</p>
              </details>
              <small v-if="trip.protected && trip.replay">{{ trip.replay.night?t('派出时为夜间','Sent at night'):t('派出时为白天','Sent by day') }}</small>
              <TeamSimulationLink v-if="!trip.protected || trip.replay" :request="boxTripRequest(roster(trip), trip, replay)" />
              <small v-else>{{ t('这趟旧记录缺少派出时段，无法准确带入模拟。','This earlier dispatch has no time of day recorded for replay.') }}</small>
            </div>
          </article>
        </div>
        <button v-if="type==='current' && rows.later.length" class="ug-next" type="button" data-ug="record" @click="record">
          {{ rows.current.length ? t('本轮已派出，记录并准备收队','Record this dispatch and prepare to collect') : t('登记收队和新主题','Record returns and new caves') }}
        </button>
      </component>
    </template>
    <UndergroundBranchBar v-if="branch" actions :state="state" :view="branch" @change="changeBranch" />
    <div v-if="dynamic" class="ug-sent">
      <strong>{{t('实际派出','Teams sent')}}</strong>
      <label v-for="trip in dispatches" :key="trip.slot"><input type="checkbox" v-model="picked" :value="trip.slot" />
        {{tf('坑 {n}','Bay {n}',{n:trip.slot+1})}} · {{label(trip.theme)}}</label>
      <small v-if="sendRows.length!==dispatches.length">{{t('只锁定已勾选的队伍。上方期望按原推荐计算。','Only checked teams are locked. Estimates above use the original plan.')}}</small>
      <small v-if="overLimit" class="ug-warning">{{t('所选队伍预计无法在 24 小时内收齐。','The selected teams would reach the 24-hour limit before collection.')}}</small>
      <button type="button" class="ug-next" data-ug="send" :disabled="overLimit || !sendRows.length" @click="emit('send',sendRows)">{{tf('记录已派出 {n} 队',sendRows.length===1?'Record 1 team sent':'Record {n} teams sent',{n:sendRows.length})}}</button>
    </div>
  </section>
</template>

<style scoped>
.ug-sent{background:var(--tint);padding:10px 12px;border-radius:10px;margin-top:12px;overflow-wrap:anywhere}
.ug-sent{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center}.ug-sent label{padding:9px 0;cursor:pointer}.ug-sent input{accent-color:var(--accent);vertical-align:middle}.ug-sent .ug-next{width:100%;margin:4px 0 0}.ug-sent button:disabled{opacity:.55}
/* A replay is mounted in the settings area, outside the normal result palette. */
.ug-plans {
  --accent:var(--ug-tone); --ink:#125883; --keyline:var(--ug-border); --tint:var(--ug-wash);
  min-width:0; font-size:14px; line-height:1.55; color:var(--vp-c-text-1); font-variant-numeric:tabular-nums; overflow-wrap:anywhere;
}

.ug-line, header, .ug-trip-actions { display:flex; align-items:center; gap:5px 10px; flex-wrap:wrap; }
.ug-line, header, .ug-trip-actions { justify-content:space-between; }
.ug-pick {display:inline-grid;place-items:center;vertical-align:middle;border:1.5px solid var(--vp-c-text-2);width:18px;height:18px;border-radius:50%;margin-right:7px;font:normal 800 13px/1 system-ui;}
[aria-pressed=true] .ug-pick {color:white;background:var(--ink);border-color:var(--ink);}
.ug-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.ug-choices.ug-only { grid-template-columns:minmax(0,1fr); }
.ug-choices button { display:grid; grid-template-columns:minmax(0,1fr); text-align:start; align-content:start;gap:6px; padding:14px 16px 10px; min-width:0; border:1px solid var(--keyline); border-radius:12px; font-size:13px; background:var(--vp-c-bg); color:var(--vp-c-text-1); }
.ug-line b, header b { font-size:15px; }
.ug-cave-title, .ug-cave-title span { display:flex; flex-wrap:wrap; align-items:center; gap:4px; }
.ug-cave-title { column-gap:9px; }
.ug-line>span {color:var(--vp-c-text-2);}
.ug-full {display:flex;align-items:baseline;gap:4px 14px;flex-wrap:wrap;}
.ug-resources {
  container: loot / inline-size;
  margin:4px 0;
  font-variant-numeric:tabular-nums; line-height:1.35;
}
.ug-scope {color:var(--vp-c-text-2);font-size:13px;font-weight:600;}
.ug-totals {display:grid;gap:5px;}
.ug-resource {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 6px;}
.ug-item {display:inline-flex;align-items:center;gap:5px;min-width:0;}
.ug-item :deep(img) {width:22px;height:22px;}
.ug-resource small {font-size:12px;white-space:nowrap;}
.ug-resource b {margin-inline-start:auto;font-size:21px;font-weight:750;line-height:1.2;white-space:nowrap;}
@container loot (min-width:370px) {
  .ug-totals {grid-template-columns:repeat(auto-fit,minmax(116px,1fr));gap:4px 10px;}
  .ug-resource {display:grid;grid-template-rows:subgrid;grid-row:span 2;align-items:end;justify-content:start;}
  .ug-item {font-weight:600;}
  .ug-resource b {margin-inline-start:0;font-size:23px;}
  .ug-resource small {font-weight:400;white-space:normal;}
}
@container loot (max-width:290px) {
  .ug-resource b {font-size:17px;}
  .ug-resource small {display:block;white-space:normal;}
}
.ug-metrics {display:grid;grid-template-columns:minmax(0,1fr);align-content:center;row-gap:inherit;}
.ug-depth {display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 14px;color:var(--vp-c-text-2);font-size:13px;}
.ug-depth b {white-space:nowrap;font-size:14px;color:var(--vp-c-text-1);}
.ug-depth>span:first-child b {font-size:18px;}
.ug-elapsed {font-size:13px;font-weight:400;color:var(--vp-c-text-2);}
.ug-elapsed b {font-size:16px;color:var(--vp-c-text-1);white-space:nowrap;}
.ug-choices button[aria-pressed=true] strong {color:var(--accent);}
.ug-duration {display:flex;align-items:center;justify-content:space-between;gap:4px 14px;flex-wrap:wrap;font-size:14px;font-weight:600;}
.ug-flow {display:flex;align-items:center;flex-wrap:wrap;gap:4px 15px;color:var(--accent);}
.ug-flow span {position:relative;text-align:center;min-width:22px;line-height:22px;border-radius:6px;background:var(--keyline);}
.ug-flow span+span::before {content:'';position:absolute;inset:8px auto auto -12px;width:6px;height:6px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);}
.ug-choices button[aria-pressed=true] { background:var(--tint); border-color:var(--accent); }
.ug-choices button:hover { border-color:var(--accent); }
.ug-choices button[aria-pressed=true] b, .ug-section, .daycare-pickup { color:var(--accent); }
.ug-plans :is(button,summary):focus-visible { outline:3px solid var(--accent); outline-offset:3px; }
.ug-plans p { margin:7px 0; line-height:1.5; }
small, .ug-trip-actions { font-size:13px; color:var(--vp-c-text-2); font-weight:400; }
.ug-warning { color:var(--vp-c-warning-1); }
.ug-advice,.ug-borrow-member {display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap;}
.ug-advice {margin-top:10px;padding:6px 14px; background:var(--wash);border-radius:10px;}
.ug-advice strong {color:var(--tone);font-size:14px;}
.ug-borrow-member {gap:4px 8px;max-width:100%;}
.ug-borrow-member b {font-size:16px;}
.ug-borrow-member>span:last-of-type {color:var(--tone);font-size:13px;font-weight:600;}
.ug-plans .ug-wave { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 8px; scroll-margin-top:132px;justify-content:space-between; color:var(--accent); }
.ug-section { margin:17px 0 10px !important; font-size:17px !important; font-weight:650; }
.ug-section small { display:inline-block; margin-inline-start:6px; }
details { border-top:1px solid var(--keyline); margin-top:12px; }
summary.ug-section { margin:0; padding:12px 0 4px; cursor:pointer; }
.ug-timing { display:flex; flex-wrap:wrap; gap:2px 12px; font-size:13px; }
.ug-timing span { white-space:nowrap; }
.ug-timing span:last-child { color:var(--accent); font-weight:650; }
article {border:1px solid var(--keyline); padding:0 14px 10px; border-radius:12px; background:var(--pc-surface);}
header {border-radius:11px 11px 0 0;background:var(--wash);padding:10px 14px;margin:0 -14px 10px;font-size:13px;}
header b {color:var(--tone); font-size:16px;}
.ug-cave-title span :deep(.pc-type-pill) {font-size:12px;padding:2px 6px;}
.ug-trip-actions {border-top:1px solid var(--keyline);padding-top:8px;}

.ug-trips {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:14px;margin-bottom:12px;}
.ug-trips article {container:trip / inline-size;min-width:0;}
.ug-plans ol {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:0;margin:12px 0;list-style:none;}
.ug-plans li {background:var(--tint);border-radius:8px;min-width:0;margin:0;padding:7px 4px;text-align:center;}
.ug-plans li.ug-guest {box-shadow:inset 0 0 0 2px var(--accent);}
.ug-plans li :deep(.ps-card) {padding:0 2px;border:0;box-shadow:none;background:transparent;}
.ug-training {margin-top:5px;line-height:1.45;}
.ug-training :deep(.box-move-setting) {margin-inline:auto;}
li small, .daycare-pickup {display:block;font-size:13px;}
.ug-breakdown {margin:0;border:0;flex:1 1 130px;}
.ug-breakdown summary {cursor:pointer;padding:7px 0;color:var(--tone);font-weight:650;}
@container trip (max-width:410px) {
  .ug-plans ol {grid-template-columns:1fr;}
  .ug-plans li :deep(.ps-card) {display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;gap:3px;}
  .ug-plans li :deep(.ps-avatar-box) {grid-column:1;grid-row:2/5;max-width:100%;height:64px;}
  .ug-plans li :deep(.ps-card-top) {grid-column:1/-1;justify-content:flex-start;}
  .ug-training {padding-inline-start:67px;}
  .ug-plans li {padding-inline:6px;}
  .ug-plans li :deep(.ps-sprite) {object-fit:contain;}
}
.ug-next { background:var(--ink); color:white; border-radius:7px; padding:10px 15px; font-weight:600; }
@container underground (min-width:760px) {
  .ug-only button:has(.ug-resources) {grid-template-columns:min(48%,420px) minmax(0,1fr);column-gap:28px;}
  .ug-only .ug-line {grid-column:1 / -1;}
  .ug-only .ug-metrics {
    display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px clamp(14px,2.4cqi,32px);
    border-inline-start:1px solid var(--keyline);padding-inline-start:clamp(16px,3cqi,40px);
  }
  .ug-only .ug-depth:has(b),.ug-only .ug-duration {display:contents;}
  .ug-only .ug-depth>span:has(b),.ug-only .ug-elapsed {
    display:grid;gap:3px;flex:1 0 auto;max-width:100%;font-size:13px;font-weight:500;color:var(--vp-c-text-2);
  }
  .ug-only .ug-depth b,.ug-only .ug-elapsed b {font-size:18px;line-height:26px;letter-spacing:-.02em;}
  .ug-only .ug-depth>span:first-child b {font-size:23px;}
  .ug-only .ug-depth>span:not(:has(b)),.ug-only .ug-duration>span:not(.ug-elapsed) {order:1;}
  .ug-only .ug-duration>span:not(.ug-elapsed) {flex-basis:100%;}
}
@container underground (max-width:690px) {
  .ug-choices { grid-template-columns:1fr; }
  .ug-choices button { padding:9px 12px; gap:4px; }
  .ug-advice {padding:5px 10px;gap:4px 8px;}
  .ug-choices {gap:8px;}
  .ug-section small { display:block; margin-inline-start:0; }
  article {padding:0 10px 10px;}
  header {padding:9px 10px;margin-inline:-10px;}
  .ug-next,.ug-trip-actions :deep(.team-sim-link),.ug-trip-actions :deep(button) {width:100%;min-height:42px;}
}
</style>
