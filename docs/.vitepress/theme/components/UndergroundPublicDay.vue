<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import data from '../../data/underground-public-preview.json';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import { caves, clock, restore, storageKey, timing, tripRequest, visibleAt } from '../utils/undergroundPublic.mjs';
import { caveNames } from '../utils/undergroundThemes.mjs';
import { tasteText } from '../utils/teamSimulation.mjs';
import PokemonSlot from './PokemonSlot.vue';
import TeamSimulationLink from './TeamSimulationLink.vue';
import UndergroundTripStats from './UndergroundTripStats.vue';
import UndergroundMine from './UndergroundMine.vue';

const { t, tf, pokeName, isEn } = useLocale();
const { trUgTheme } = useDomainI18n();
const cave = key => trUgTheme(caveNames[key]);
const stat = k => ({atk:t('物攻','Atk'),spa:t('特攻','SpA'),spd:t('特防','SpD'),def:t('物防','Def'),spe:t('速度','Spe')})[k];
const number = (n,d=0) => n.toLocaleString(isEn.value?'en-US':'zh-CN',{maximumFractionDigits:d});
const hours = n => tf('{h}时{m}分','{h}h {m}m',{h:Math.floor(Math.round(n)/60),m:Math.round(n)%60});
const two = n => String(n).padStart(2,'0');
function time(n) {
  const m = Math.floor(n);
  return (m>=1440?t('次日 ','+1d '):'')+two(Math.floor(m/60)%24)+':'+two(m%60);
}
const goalName = key => key==='growth'?t('培养','Training'):t('毕业回收','Recycling');
const armName = key => key==='A'?t('自由借位','Loans allowed'):t('全自有','Own only');
const colors = ['#197ab5','#bf542c','#753dc0','#475584','#218061','#966227'];
const tiers = () => t(['普通','少见','稀有','传说','至尊'],['Common','Uncommon','Rare','Legendary','Supreme']);

const screen = ref(''), goal = ref('growth'), arm = ref('A'), tab = ref(0);
const now = ref(null), progress = ref(null), issue = ref(''), unsaved = ref(false), confirmReset = ref(false);
const waveHead = ref(null), picker = ref(null), opening = ref(null);
const keyFor = a => [goal.value,a,screen.value].join('/');
const day = computed(()=>data.days[keyFor(arm.value)]);
const plan = computed(()=>({...day.value,trips:day.value.trips.map(k=>data.trips[k])}));
const pair = computed(()=>plan.value.trips.slice(2*tab.value,2*tab.value+2));
const current = computed(()=>progress.value?.wave??0);
const sent = computed(()=>progress.value?.sent!=null);
const showingCurrent = computed(()=>current.value===tab.value);
const reference = computed(()=>timing(day.value.waves));
const forecast = computed(()=>{
  if (!now.value || current.value===5) return null;
  const minute = now.value.minute;
  return timing(day.value.waves,current.value,progress.value?.sent??Math.max(480,minute),minute);
});
const guests = computed(()=>{
  const counts = new Map();
  for (const {ids,guest} of plan.value.trips) if (guest!==null) {
    counts.set(ids[guest],(counts.get(ids[guest])??0)+1);
  }
  return [...counts];
});
function pick(i) {
  const key=String(i);
  screen.value=screen.value.includes(key)?screen.value.replace(key,''):[...screen.value,key].sort().join('');
  tab.value=0;
  if (day.value) focus(opening);
}
function changeCaves() {
  screen.value='';
  tab.value=0;
  focus(picker);
}
function returnToWave() {
  tab.value=current.value;
  focus(waveHead);
}
async function focus(target) {
  await nextTick();
  target.value?.focus({preventScroll:true});
  if (target.value?.getBoundingClientRect().top<110 || target.value?.getBoundingClientRect().top>window.innerHeight/2)
    target.value.scrollIntoView({block:'start'});
}
function refresh() {
  now.value=clock();
  if (progress.value && progress.value.day!==now.value.day) issue.value='expired';
}
function save(value) {
  progress.value=value;
  try {
    if (value) localStorage.setItem(storageKey,JSON.stringify(value));
    else localStorage.removeItem(storageKey);
    unsaved.value=false;
  } catch (e) {
    if (!(e instanceof DOMException)) throw e;
    unsaved.value=true;
  }
}
function reset() {
  save(null);
  issue.value=''; confirmReset.value=false;
  arm.value='A'; goal.value='growth';
  changeCaves();
}
function record(mismatch=false) {
  refresh();
  if (issue.value || !showingCurrent.value) return;
  const claimed=sent.value;
  const wave=current.value+Number(claimed);
  save({day:now.value.day,revision:data.revision,id:keyFor(arm.value),wave,
    sent:claimed||mismatch||progress.value?.mismatch?null:now.value.minute,mismatch});
  tab.value=Math.min(wave,4);
  if (claimed) focus(waveHead);
}
let interval;
onMounted(()=>{
  refresh();
  try {
    const saved=restore(data,JSON.parse(localStorage.getItem(storageKey)),now.value.day);
    if (typeof saved==='string') issue.value=saved;
    else if (saved) {
      [goal.value,arm.value,screen.value]=saved.id.split('/');
      progress.value=saved;
      tab.value=Math.min(saved.wave,4);
    }
  } catch (e) {
    if (e instanceof SyntaxError) issue.value='mismatch';
    else if (e instanceof DOMException) unsaved.value=true;
    else throw e;
  }
  interval=setInterval(refresh,15000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
});
onUnmounted(()=>{
  clearInterval(interval);
  window.removeEventListener('focus',refresh);
  document.removeEventListener('visibilitychange',refresh);
});
</script>

<template>
  <section class="route" :aria-label="t('四坑全天排班','Four-bay schedule')">
    <div class="origin">{{ t('排班预览','Schedule preview') }} · {{ t('游戏','Game') }} {{ data.version }} · {{ tf('每队 {n} 场独立留验均值','Averages from {n} independent trials per team',{n:number(data.runs)}) }}</div>
    <p v-if="unsaved" role="alert">{{ t('本机无法保存进度，请自行记下波次。','Progress cannot be saved here. Note your wave before leaving.') }}</p>
    <div v-if="issue" class="notice" role="alert">
      <strong>{{ issue==='expired'?t('巴黎已过午夜，旧排班已停用。','A new Paris day has started. The old schedule is closed.'):t('保存的进度与当前排班不符，已暂停。','Saved progress does not match this schedule. Dispatch paused.') }}</strong>
      <p>{{ t('先检查在途队伍。四坑空闲、还剩 10 趟时才能重新选洞。','Check active teams first. Start again only with four idle bays and all ten trips left.') }}</p>
      <button class="action" @click="reset">{{ t('清除记录并重选','Clear saved day') }}</button>
    </div>
    <template v-else>
      <div v-if="!progress&&day" class="opening line" tabindex="-1" ref="opening">
        <strong><span v-for="name in visibleAt(plan,0)" :key="name">{{ cave(name) }}</span></strong>
        <button class="minor" @click="changeCaves">{{ t('重选四洞','Change caves') }}</button>
      </div>
      <div v-if="!day" class="chooser">
        <div class="top">
          <div>
            <strong ref="picker" tabindex="-1">{{ t('选出眼前的四个洞窟','Pick the four caves you see') }}</strong>
            <p>{{ t('四坑空闲 · 还剩 10 趟 · 已解锁 F150','4 idle bays · 10 trips left · F150 unlocked') }}</p>
          </div>
          <UndergroundMine />
        </div>
        <div class="caves">
          <button v-for="(name,i) in caves" :key="name" :style="{'--ore':colors[i]}"
            :aria-pressed="screen.includes(i)" @click="pick(i)">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17V9h2V6h2V4h6v2h2v3h2v8H3Z" fill="currentColor"/><path d="M7 17v-6h2V9h2v2h2v6" fill="var(--pc-surface)"/></svg>
            {{ cave(name) }}<span aria-hidden="true">{{ screen.includes(i)?'✓':'' }}</span>
          </button>
        </div>
        <div class="line">
          <span role="status">{{ tf('再选 {n} 个','Select {n} more',{n:4-screen.length}) }}</span>
          <button class="minor" :disabled="!screen" @click="screen='';tab=0">{{ t('清空选择','Clear selection') }}</button>
        </div>
      </div>

      <div v-if="!day" class="intro">
        <strong>{{ t('五波，每波派两队','Five waves, two teams at a time') }}</strong>
        <p>{{ t('建议巴黎时间 08:00 开始，每波两队都结束后按派出顺序收齐，尽快续派。20:00 后仍可派遣，跨午夜收队会影响次日借位。','Start around 08:00 Paris time. Once both teams finish, collect in dispatch order and send the next pair promptly. You can still dispatch after 20:00. Collecting after midnight affects next-day loans.') }}</p>
        <p>{{ t('六区合流 · Lv.100 R5 · 各区异色图鉴 +20% · 招式全开','Six regions merged · Lv.100 R5 · +20% regional Shiny bonus · All moves enabled') }}</p>
      </div>
      <template v-else>
        <div v-if="!progress" class="line goals">
          <div class="switch">
            <button v-for="g in ['growth','salvage']" :key="g" :aria-pressed="goal===g" @click="goal=g;tab=0">{{ goalName(g) }}</button>
          </div>
          <span>{{ goal==='growth'?t('晶洞按培养价值折算','Geodes valued for training'):t('按回收折算，至尊晶洞不计价','Recycling value excludes Supreme Geodes') }}</span>
        </div>
        <div v-else class="line active-day">
          <strong>{{ goalName(goal) }} · {{ current===5?t('十趟已收齐','All ten collected'):tf('第 {n} 波','Wave {n}',{n:current+1}) }}</strong>
          <button class="minor" @click="confirmReset=!confirmReset">{{ t('重置记录','Reset progress') }}</button>
        </div>
        <div v-if="confirmReset" class="notice">
          <p>{{ t('重置只清除此页记录。已派个体和次数仍占用，不能从头照派。','This clears only this page. Used Pokémon and trips stay spent in the game.') }}</p>
          <button class="minor" @click="confirmReset=false">{{ t('取消','Cancel') }}</button>
          <button class="minor" @click="reset">{{ t('确认清除','Clear record') }}</button>
        </div>
        <div class="plans" :class="{single:progress}">
          <button v-for="a in (progress?[arm]:['A','C'])" :key="a" :data-plan="keyFor(a)"
            :aria-pressed="arm===a" :disabled="!!progress" @click="arm=a;tab=0">
            <span class="arm">{{ armName(a) }} <span v-if="a===arm" aria-hidden="true">✓</span></span>
            <span class="total">{{ number(data.days[keyFor(a)].eq) }}</span>
            <span>{{ t('全天碎片等值','Daily shard value') }}</span>
            <span class="split">
              <span>{{ t('真碎片','Shards') }} <b>{{ number(data.days[keyFor(a)].shards,1) }}</b></span>
              <span>{{ t('借入','Loans') }} <b>{{ data.days[keyFor(a)].loans }}</b></span>
            </span>
          </button>
        </div>
        <div v-if="day.loans&&!progress" class="loan-note">{{ t('按 80 点亲密度估算。借不到请在首派前选全自有。','Assumes 80 friendship. If a guest is unavailable, choose Own only before dispatch.') }}</div>
        <details :key="keyFor(arm)" class="ledger">
          <summary>{{ t('全天明细与备队','Rewards & team requirements') }} · {{ hours(day.waves.reduce((a,b)=>a+b)) }}</summary>
          <p>{{ t('预计真碎片','Est. shards') }} <b>{{ number(day.shards,2) }}</b> + {{ t('晶洞折价','geode value') }} <b>{{ number(day.geodeEq,2) }}</b> = <b>{{ number(day.eq,2) }}</b></p>
          <p>{{ t('按十趟全部领取估算，实际到账以背包为准。','Estimates assume all ten collections. Check your bag for actual drops.') }}</p>
          <div class="geodes">
            <div v-for="(n,i) in day.geodes" :key="i">{{ tiers()[i] }} <b>{{ number(n,2) }}</b><small>× {{ number(data.weights[goal][i],4) }}</small></div>
          </div>
          <p>{{ t('自有','Owned') }} {{ 30-day.loans }} · {{ hours(day.ownMinutes) }} / {{ t('借入','Loans') }} {{ day.loans }} · {{ hours(day.loanMinutes) }} {{ t('（个体累计占用）','(total Pokémon time)') }}</p>
          <p>{{ t('六区合流，Lv.100 R5，各区异色图鉴 +20%，招式全开。普通 Mega 需同色石，与原形同时出勤要两只。','Six regions merged, Lv.100 R5, +20% regional Shiny bonus, all moves enabled. Standard Megas need a matching stone and a separate Pokémon if the base form also goes out.') }}</p>
          <template v-if="day.loans">
            <p>{{ t('按 30 位好友可借估计，每趟最多一只，每位每天最多三只。同名也要不同个体。借员用你的图鉴，80 点亲密度只给该趟真碎片加 15%，晶洞不变。','Assumes 30 friends, one guest per trip and up to three per friend daily. Each copy must be distinct. Guests use your Pokédex. At 80 friendship only that trip’s shards get +15%. Geodes stay unchanged.') }}</p>
            <div class="guests"><span v-for="[code,n] in guests" :key="code">{{ code>0?t('异色','Shiny'):t('普通色','Regular') }} {{ pokeName(Math.abs(code)) }} × {{ n }}</span></div>
          </template>
          <p>{{ tf('按巴黎 08:00 开始、收齐即续派模拟 {n} 次，{x} 次在 20:00 或之后派出末波，{y} 次跨日收队。','In {n} simulations starting at 08:00 Paris time with immediate redispatch, {x} sent the last pair at or after 20:00 and {y} collected after midnight.',{n:data.runs,x:day.lateStart,y:day.late}) }}</p>
        </details>

        <div ref="waveHead" class="wave-head" tabindex="-1">
          <div class="line">
            <strong>{{ t('派遣顺序','Dispatch order') }}</strong>
            <span>{{ t('巴黎时间','Paris time') }} · {{ now?time(now.minute):'—' }}</span>
          </div>
          <div class="tabs">
            <button v-for="(wave,i) in day.waves" :key="i" :aria-pressed="i===tab" @click="tab=i">
              {{ tf('第{n}波','Wave {n}',{n:i+1}) }}
              <b>{{ i<current?t('已收','Done'):time((progress?forecast:reference).times[i].at) }}</b>
            </button>
          </div>
          <p>{{ progress?t('按当前进度估时','Estimated from progress'):t('按巴黎 08:00 起算','Plan starts at 08:00 Paris time') }} · {{ t('建议 20:00 前派出末波，午夜前收齐','Aim to dispatch by 20:00 and collect before midnight') }}</p>
          <div v-if="forecast && (forecast.lateStart||forecast.overnight)" class="notice" role="status">
            {{ tf('按当前时间预计末派 {start}，收齐 {end}。','At this pace, last dispatch at {start}, final collection at {end}.',{start:time(forecast.times[4].at),end:time(forecast.times[4].end)}) }}
            <b v-if="forecast.lateStart">{{ t('末派可能过晚。','Last dispatch may be too late.') }}</b>
            <b v-if="forecast.overnight">{{ t('可能跨日，勿按全天收益入账。','Collection may roll over. Do not count the full day’s yield.') }}</b>
          </div>
        </div>
        <div v-if="progress?.mismatch" class="notice" role="alert">
          <strong>{{ t('洞名不符，暂停续派','Caves do not match. Pause here.') }}</strong>
          <p>{{ t('确认上一波两队均已收回，并核对四洞。已派后不要换整套方案。','Check that both teams returned and verify all four caves. Keep the same plan after dispatch.') }}</p>
          <button v-if="showingCurrent" class="minor" @click="record()">{{ t('四洞已核对，恢复记录','Caves checked, resume') }}</button>
        </div>
        <div class="wave" :key="keyFor(arm)+tab">
          <div class="line">
            <strong>{{ tf('第 {n} 波','Wave {n}',{n:tab+1}) }} · {{ tab<current?t('已收齐','Collected'):showingCurrent&&sent?t('已派，预计收齐','Sent · Est. return'):t('预计收齐','Est. return') }}
              {{ tab<current?'':time((progress?forecast:reference).times[tab].end) }}</strong>
            <button v-if="progress&&!showingCurrent&&current<5" class="minor" @click="returnToWave">{{ t('回当前波','Current wave') }}</button>
            <button v-else-if="showingCurrent&&!sent&&!progress?.mismatch" class="minor" @click="record(true)">{{ t('洞名不符','Cave mismatch') }}</button>
          </div>
          <p v-if="tab>0||progress">{{ t('本波四洞','Check caves') }} · {{ visibleAt(plan,tab).map(cave).join(' / ') }}</p>
          <p>{{ t('按编号编队，洞内自动选人，1 号未必先动。','Set slots in order. Auto-switch is on, so slot 1 may not act first.') }}</p>
          <article v-for="(trip,j) in pair" :key="trip.theme">
            <header>
              <strong><i>{{ tab*2+j+1 }}</i>{{ cave(trip.theme) }}</strong>
              <UndergroundTripStats :start="trip.fromFloor" :floor="trip.floor" :minutes="trip.minutes" :value="trip.eq" />
            </header>
            <ol>
              <li v-for="(code,k) in trip.ids" :key="code" :class="{borrowed:trip.guest===k}">
                <PokemonSlot :id="Math.abs(code)" :shiny="code>0" variant="avatar" size="sm" />
                <div>
                  <span class="kind">{{ k+1 }} · {{ code>0?t('异色','Shiny'):t('普通色','Regular') }}
                    <b v-if="trip.guest===k">{{ t('借入','Guest') }}</b></span>
                  <strong>{{ pokeName(Math.abs(code)) }}</strong>
                  <span class="taste">{{ tasteText(data.members[code],stat) }}</span>
                </div>
              </li>
            </ol>
            <footer>
              <details>
                <summary>{{ t('真碎片','Shards') }} {{ number(trip.shards,1) }} · {{ t('晶洞折价','Geode value') }} {{ number(trip.geodeEq,1) }}</summary>
                <span v-for="(g,index) in trip.geodes" :key="index">{{ tiers()[index] }} {{ number(g,2) }} </span>
              </details>
              <TeamSimulationLink :request="tripRequest(data.members,trip)" />
            </footer>
          </article>
        </div>
        <div v-if="current<5&&!progress?.mismatch" class="next">
          <p>{{ t('两队都结束后，按派出顺序收齐，再核对刷新后的四洞。','Wait for both teams. Collect in order, then check the four refreshed caves.') }}</p>
          <button v-if="showingCurrent" class="action" @click="record()">{{ sent?(current===4?t('两队已收，完成今天','Both collected, finish day'):t('两队已收，核对下一波','Both collected, check next wave')):t('两队已派出，记录本波','Record both as dispatched') }}</button>
          <button v-else class="action" @click="returnToWave">{{ tf('回第 {n} 波记录','Return to wave {n}',{n:current+1}) }}</button>
        </div>
      </template>
    </template>
  </section>
</template>

<style scoped src="./undergroundPublic.css"></style>
