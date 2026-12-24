<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import frozenSchedule from '../../data/underground-daily-batches.json';
import UndergroundReserves from './UndergroundReserves.vue';
import UndergroundTypes from './UndergroundTypes.vue';
import { caveNames, caveTypes } from '../utils/undergroundThemes.mjs';
import UndergroundDailyAlternatives from './UndergroundDailyAlternatives.vue';
import TeamSimulationLink from './TeamSimulationLink.vue';
import { dailyTripRequest } from '../utils/undergroundSimulation.mjs';
import cards from '../../data/underground-daily-alternatives.json';
import rules from '../../data/underground-party-options.json';
import { createPartyPlanner } from '../utils/undergroundAlternatives.mjs';
import review from '../../data/underground-review.json';
import { reviewedSchedule } from '../utils/undergroundProjection.mjs';
import pokemonIndex from '../../data/pokemon-index.json';
import loadouts from '../../data/underground-daily-loadouts.json';
import { pokemonSpriteUrl } from '../utils/sprite';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';

type ProfileKey = 'fourWaves' | 'allRobust';
type Team = { id: string; key: string; ids: number[]; bodyIds: number[]; names: string[]; namesEn?: string[]; fromFloor: number; holdout: { meanEq: number; meanMin: number; meanFloor: number; runs: number } };
type Route = { missing: string[]; waves: string[][]; holdoutWallMin: number };
type Profile = { q: number[]; teams: Team[]; routes: Route[]; holdout: { runs: number; meanEq: number; meanWallMin: number; scenarioCount?: number; atOrOver24h?: number } };
const data = reviewedSchedule(frozenSchedule, review) as unknown as { schema: number; gameVersion: string; build: string; themeKeys: string[]; defaultProfile: ProfileKey; profiles: Record<ProfileKey, Profile>; certificate?: { trainingHash?: string }; limits: { slots: number; maxTrips: number; fromFloor: number; endMarginMin: number; launchMin: number; claimMin: number }; comparison: { meanDelta: number; pairs: number } };
const { t, tf, pokeName, isEn } = useLocale();
const { trUgTheme, trFlavor } = useDomainI18n();
const themeName = (key: string) => trUgTheme(caveNames[key] || key);
const num = (n: number) => Math.round(n).toLocaleString(isEn.value ? 'en-US' : 'zh-CN');
const minutes = (n: number) => {
  const m = Math.ceil(n);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return tf('{m} 分钟', '{m} min', { m });
  return tf('{h} 小时 {m} 分', '{h}h {m}m', { h, m: String(r).padStart(2, '0') });
};
const memberLoadouts = loadouts.members as Record<string, { shiny: boolean; flavor: string | null; hate: string | null }>;
const absoluteFloor = (floor: number) => floor.toLocaleString(isEn.value ? 'en-US' : 'zh-CN', {maximumFractionDigits: 1});
const dexById = pokemonIndex as Record<string, { num: number }>;
const memberSprite = (id: number) => pokemonSpriteUrl(id, dexById[String(id)]?.num);
const localizedName = (team: Team, i: number) => pokeName(team.ids[i], isEn.value && team.namesEn?.[i] ? team.namesEn[i] : team.names[i]?.replace(/（Primo）/g, '（原始回归）').replace(/Méga/g, '超级'));
const picked = ref<string[]>([]);
const confirmed = ref(false);
const profileKey = ref<ProfileKey>(data.defaultProfile);
const currentWave = ref(0);
const waveHeading = ref<HTMLElement | null>(null);
const caveHeading = ref<HTMLElement | null>(null);
const routeTop = ref<HTMLElement | null>(null);
const overview = ref<HTMLDetailsElement | null>(null);
const planLabel = (key:ProfileKey) => key==='allRobust' ? t('收益优先','Higher yield') : t('省时优先','Faster plan');
function openOverview() {
  if (!overview.value) return;
  overview.value.open = true;
  const summary = overview.value.querySelector('summary');
  summary?.focus({preventScroll:true});
  summary?.scrollIntoView({block:'start'});
}
const editStart = ref(false);
const profile = computed(() => data.profiles[profileKey.value]);
const measured = computed(() => review.profiles[profileKey.value]);
const daily = computed(() => measured.value.resources);
const ancient = review.profiles.fourWaves.teams.H;
const gems = computed(() => [daily.value.gem0, daily.value.gem1, daily.value.gem2, daily.value.gem3, daily.value.gem4].map(n => n.toFixed(2)).join(' / '));
const unionRoster = new Set(Object.values(data.profiles).flatMap(p => p.teams.flatMap(t => t.bodyIds))).size;
function openingFor(key: ProfileKey) {
  if (picked.value.length !== data.limits.slots) return;
  const missing = data.themeKeys.filter(key => !picked.value.includes(key));
  return data.profiles[key].routes.find(r => r.missing.length === missing.length && missing.every(key => r.missing.includes(key)));
}
function waveRange(key: ProfileKey) {
  const opening = openingFor(key);
  if (opening) return String(opening.waves.length);
  const counts = data.profiles[key].routes.map(r => r.waves.length);
  const first = Math.min(...counts), last = Math.max(...counts);
  return first === last ? String(first) : `${first}–${last}`;
}
const route = computed(() => confirmed.value ? openingFor(profileKey.value) : undefined);
const waves = computed(() => route.value?.waves.map(w => w.map(id => profile.value.teams.find(team => team.id === id)).filter((team): team is Team => Boolean(team))) || []);
const recorded = computed(() => waves.value.slice(0, currentWave.value).reduce((n, w) => n + w.length, 0));
const planner = createPartyPlanner(cards,rules);
const choices = ref<Record<string,string>>({});
const showAlternatives = computed(() => planner.compatible && profileKey.value === 'allRobust' && cards.build === data.build && cards.rosterHash === review.rosterHash);
const hasAlternatives = computed(() => showAlternatives.value && Object.keys(choices.value).length > 0);
function choose(id: string, key: string) {
  if (!showAlternatives.value || !waves.value[currentWave.value]?.some(t => t.id === id)) return;
  if (day.value !== dayOf()) { editStart.value = true; return; }
  if (!key) delete choices.value[id];
  else if (planner.accepts(id,key,choices.value)) choices.value[id] = key;
}
function simulation(team: Team) {
  return showAlternatives.value
    ? dailyTripRequest(team.key, team.fromFloor, planner.current(team.id, choices.value), rules.members)
    : dailyTripRequest(team.key, team.fromFloor, team.ids, memberLoadouts);
}
function roster(team: Team) {
  if (!showAlternatives.value || !choices.value[team.id]) return team.ids.map((_,i) => localizedName(team,i));
  return planner.current(team.id,choices.value).map((code:number,i:number) => {
    if (code === team.ids[i]) return localizedName(team,i);
    const id = Math.abs(code);
    const name = pokeName(id, pokemonIndex[String(id) as keyof typeof pokemonIndex].nameZh);
    return tf('{color}·{name}', '{color} {name}', {color:code>0 ? t('异色','Shiny') : t('普通色','Regular'), name});
  });
}
const ready = ref(false);
const storageKey = 'pc-guide:underground-batches:' + data.schema + ':' + data.build + ':' + (data.certificate?.trainingHash || 'base');
const dayOf = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const day = ref('');
onMounted(() => {
  day.value = dayOf();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved?.day === day.value) {
      if (saved.profileKey === 'allRobust' || saved.profileKey === 'fourWaves') profileKey.value = saved.profileKey;
      picked.value = [...new Set<string>((Array.isArray(saved.picked) ? saved.picked : []).filter((v: string) => data.themeKeys.includes(v)))].slice(0, data.limits.slots);
      confirmed.value = Boolean(saved.confirmed) && picked.value.length === data.limits.slots;
      if (showAlternatives.value && route.value) choices.value = planner.restore(saved.choices, route.value.waves);
      currentWave.value = Math.min(waves.value.length, Math.max(0, Number.isInteger(saved.currentWave) ? saved.currentWave : 0));
    }
  } catch { /* storage unavailable */ }
  ready.value = true;
});
watch([picked, confirmed, profileKey, currentWave, choices], () => {
  if (!ready.value) return;
  try { localStorage.setItem(storageKey, JSON.stringify({ day: day.value, picked: picked.value, confirmed: confirmed.value, profileKey: profileKey.value, currentWave: currentWave.value, choices: choices.value })); } catch { /* optional history */ }
}, { deep: true });
function toggleTheme(key: string) {
  if (confirmed.value || currentWave.value) return;
  if (picked.value.includes(key)) picked.value = picked.value.filter(k => k !== key);
  else if (picked.value.length < data.limits.slots) picked.value = [...picked.value, key];
}
function selectProfile(key: ProfileKey) {
  if (!confirmed.value) profileKey.value = key;
}
function focusWave(first = false) {
  nextTick(() => {
    waveHeading.value?.focus({preventScroll:true});
    (first ? routeTop : waveHeading).value?.scrollIntoView({block:'start'});
  });
}
function advance() {
  finishWave(currentWave.value);
  focusWave();
}
function undo() {
  currentWave.value--;
  focusWave();
}
function confirmStart() {
  if (picked.value.length !== data.limits.slots) return;
  if (day.value !== dayOf()) day.value = dayOf();
  confirmed.value = true;
  editStart.value = false;
  focusWave(true);
}
function resetStart() {
  choices.value = {};
  confirmed.value = false;
  picked.value = [];
  currentWave.value = 0;
  nextTick(() => caveHeading.value?.focus());
  day.value = dayOf();
  editStart.value = false;
}
function finishWave(index: number) {
  if (index === currentWave.value && day.value === dayOf()) currentWave.value++;
  else if (day.value !== dayOf()) editStart.value = true;
}
</script>

<template>
  <section class="ud-routing" :aria-label="t('地下通道日常派队', 'Underground daily dispatch')">
    <div v-if="!confirmed" class="ud-selector">
      <div class="ud-scene">
        <div>
          <strong>{{ t('自有队伍 · 不借位','Own teams · No guests') }}</strong>
          <p>{{ tf('需 {slots} 坑全空 · 今日还剩 {n} 趟','Requires {slots} empty bays · {n} trips left',{slots:data.limits.slots,n:data.limits.maxTrips}) }}</p>
          <span>{{ tf('F{floor} 起 · Lv.{level} R{rank} · 满地区异色加成','From F{floor} · Lv.{level} R{rank} · Max regional Shiny bonus',{level:loadouts.level,rank:loadouts.rank,floor:data.limits.fromFloor}) }}</span>
        </div>
        <svg viewBox="0 0 360 112" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
          <path fill="#29517c" d="M0 112 83 63 139 76 220 23 293 39 360 8V112Z"/>
          <path fill="#17395b" d="M0 112 90 84 167 91 257 51 310 81 360 64V112ZM33 0H360V38L327 20 308 34 301 8 268 13 246 6 214 27 195 17 158 24 171 8 119 17Z"/>
          <path fill="#0c213e" d="M0 112 87 99 104 88 164 93 231 78 271 96 360 71V112ZM258 0H360V72L339 35 324 49 318 17 305 4 282 25 291 5Z"/>
          <path fill="#86e6f4" d="M205 86 215 36 238 16 245 42 224 95Z"/>
          <path fill="#44b7d9" d="M205 86 227 48 238 16 245 42 224 95Z"/>
          <path fill="#2569af" d="M227 48 245 42 224 95 212 92Z"/>
          <path fill="#acc4ff" d="M229 97 257 58 279 51 274 74 246 102Z"/>
          <path fill="#817deb" d="M229 97 262 71 279 51 274 74 246 102Z"/>
          <path fill="#5549ad" d="M262 71 274 74 246 102 239 99Z"/>
          <path fill="#68e2cb" d="M202 97 170 69 168 48 192 61 214 94Z"/>
          <path fill="#197f98" d="M202 97 170 69 183 71 214 94Z"/>
          <path fill="#34acb8" d="M183 71 168 48 192 61 214 94Z"/>
          <path fill="#0a1c35" d="M67 112 112 99 154 101 181 85 231 94 269 88 320 97 360 52V112Z"/>
          <path fill="#ffdc87" d="m155 24 2 7 6 2-6 2-2 7-2-7-6-2 6-2ZM264 31l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM298 68h4v4h-4zM132 68h4v4h-4zM198 33h3v3h-3z"/>
        </svg>
      </div>
      <div class="ud-step">
        <div class="ud-head">
          <h3 ref="caveHeading" tabindex="-1"><i aria-hidden="true">1</i>{{ t('选出首屏的 4 个洞窟','Pick 4 opening caves') }}</h3>
          <span class="ud-count" aria-live="polite">{{ picked.length }} / {{ data.limits.slots }}</span>
        </div>
        <p class="ud-rule">{{ t('按洞名选择，顺序不限。再点一次可取消。','Match by name in any order. Tap again to remove.') }}</p>
        <div class="ud-caves" role="group" :aria-label="t('首屏洞窟','Opening caves')">
          <button v-for="key in data.themeKeys" :key="key" type="button" :aria-pressed="picked.includes(key)" :class="{ 'ud-selected':picked.includes(key) }" :disabled="!picked.includes(key) && picked.length===data.limits.slots" @click="toggleTheme(key)">
            <span class="ud-check" aria-hidden="true">{{ picked.includes(key)?'✓':'' }}</span>
            <b>{{ themeName(key) }}</b>
            <span class="ud-types"><UndergroundTypes :types="caveTypes[key]" /></span>
          </button>
        </div>
      </div>
      <div class="ud-step">
        <h3><i aria-hidden="true">2</i>{{ t('选择全天方案','Choose a daily plan') }}</h3>
        <p class="ud-rule" aria-live="polite">{{ picked.length===data.limits.slots ? t('波数与时间已按所选洞窟更新。','Waves and times reflect your four caves.') : t('选齐后显示对应波数与耗时。','Pick all four to refine waves and times.') }}</p>
        <div class="ud-profiles" role="group" :aria-label="t('派队方案','Dispatch profile')">
          <button v-for="key in (['allRobust', 'fourWaves'] as const)" :key="key" type="button" :aria-pressed="profileKey===key" :class="{ 'ud-selected': profileKey===key }" @click="selectProfile(key)">
            <span class="ud-plan-title"><span class="ud-check" aria-hidden="true">{{ profileKey===key?'✓':'' }}</span><b>{{ planLabel(key) }}</b>
              <span>{{ tf('{w} 波','{w} waves',{w:waveRange(key)}) }} · {{ minutes(openingFor(key)?.holdoutWallMin ?? data.profiles[key].holdout.meanWallMin) }}</span>
            </span>
            <span class="ud-yield"><strong>{{ num(data.profiles[key].holdout.meanEq) }}</strong> {{ t('碎片等值','shard value') }}
              <span>{{ t('真碎片','Shards') }} {{ review.profiles[key].resources.shards.toFixed(2) }}</span>
            </span>
          </button>
        </div>
        <p class="ud-rule">{{ tf('原配全天均值 · 含晶洞折价 · 每案 {n} 组 · v{v}','Daily averages incl. geode value · {n} samples per original plan · v{v}',{n:data.comparison.pairs,v:data.gameVersion}) }}</p>
        <button class="ud-primary" type="button" :disabled="picked.length!==data.limits.slots" @click="confirmStart">
          {{ picked.length===data.limits.slots?t('查看第 1 波怎么派 →','Show wave 1 →'):tf('还需选 {n} 个洞窟',data.limits.slots-picked.length===1?'Pick 1 more cave':'Pick {n} more caves',{n:data.limits.slots-picked.length}) }}
        </button>
      </div>
    </div>

    <div v-if="route && waves.length" class="ud-result">
      <div class="ud-today" ref="routeTop">
        <div class="ud-head">
          <strong>{{ planLabel(profileKey) }} · {{ t('自有队伍','Own teams') }}</strong>
          <span>{{ tf('共 {w} 波','{w} waves',{w:waves.length}) }} · {{ minutes(route.holdoutWallMin) }}</span>
        </div>
        <div class="ud-yield"><strong>{{ num(profile.holdout.meanEq) }}</strong> {{ t('全天碎片等值','daily shard value') }}
          <span>{{ t('真碎片','Shards') }} {{ daily.shards.toFixed(2) }}</span>
        </div>
        <small>{{ tf('原配估算 · 含晶洞折价 · 每案 {n} 组 · v{v}','Original plan incl. geode value · {n} samples · v{v}',{n:data.comparison.pairs,v:data.gameVersion}) }}</small>
        <p v-if="hasAlternatives" class="ud-changed" role="status">{{ t('已换人。单队显示当前阵容成绩，全天收益与耗时仍为原配估算。','Lineup changed. Team estimates reflect edits. Daily value and duration still use the original teams.') }}</p>
      </div>
      <div class="ud-progress">
        <strong aria-live="polite">{{ tf('已领 {r}/{n} 趟', '{r}/{n} trips collected', {r:recorded,n:data.limits.maxTrips}) }}</strong>
        <div class="ud-track" :aria-label="t('派队进度','Dispatch progress')">
          <span v-for="(wave,i) in waves" :key="i" :class="{recorded:i<currentWave}" :aria-current="i===currentWave?'step':undefined">
            {{ i<currentWave?'✓':i+1 }}
          </span>
        </div>
        <button type="button" class="ud-overview-link" @click="openOverview">{{ t('查看全部波次','All waves') }} ↓</button>
      </div>
      <div v-if="currentWave < waves.length" class="ud-wave" :key="currentWave">
        <div class="ud-head">
          <h3 ref="waveHeading" tabindex="-1">{{ tf('现在派 · 第 {n} 波', 'Dispatch now · wave {n}', { n: currentWave + 1 }) }}</h3>
          <span class="ud-count">{{ tf('满配 Lv.{level} R{rank} · 本波 {n} 趟', 'Maxed Lv.{level} R{rank} · Trips this wave {n}', { level: loadouts.level, rank: loadouts.rank, n: waves[currentWave].length }) }}</span>
        </div>
        <p><strong>{{ t('按编号编队 · 自动首发与替换 · 招式全开 · 白天模拟','Use numbered slots · Automatic lead and switching · All moves enabled · Daytime simulation') }}</strong></p>
        <p class="ud-warning">{{ t('先找齐本波洞窟再派。等最慢一队结束后一起领取，提前收队可能凑不满 10 趟。','Match all caves before dispatch. Collect together after the slowest team finishes. Collecting early can cost you trips.') }}</p>
        <p v-if="showAlternatives" class="ud-rule">{{ t('缺异色传说可换普通色。换人自动保存，其他队不能重复使用。','Use regular Legendaries if needed. Edits are saved and reserve each member for one team.') }}</p>
        <div class="ud-team-grid" :class="{ 'ud-expanded': showAlternatives }">
          <article v-for="team in waves[currentWave]" :key="team.id" class="ud-team" :aria-labelledby="showAlternatives ? 'ud-team-'+team.id : undefined">
            <h4 :id="'ud-team-'+team.id">
              <span>{{ themeName(team.key) }}</span>
              <span class="ud-types"><UndergroundTypes :types="caveTypes[team.key]" /></span>
              <small>{{ tf('{id} 队 · F{f} 起', 'Team {id} · From F{f}', { id:team.id, f:team.fromFloor }) }}</small>
            </h4>
            <UndergroundDailyAlternatives v-if="showAlternatives" :team-id="team.id" :from-floor="team.fromFloor" :selections="choices" @choose="choose(team.id,$event)" />
            <template v-else>
              <p class="ud-team-floor"><strong>{{ tf('预计通过 {n} 层','Est. {n} floors cleared',{n:absoluteFloor(team.holdout.meanFloor-team.fromFloor+1)}) }}</strong>
                {{ tf('平均通关至 F{f} · {time}', 'Avg. last cleared F{f} · {time}', { f:absoluteFloor(team.holdout.meanFloor), time:minutes(team.holdout.meanMin) }) }}<br>
                {{ tf('约 {v} 碎片等值 · 模拟 {r} 场','Est. shard value {v} · {r} simulations',{v:num(team.holdout.meanEq),r:team.holdout.runs}) }}</p>
              <ol class="ud-members" :aria-label="t('编队顺序', 'Team slots')">
                <li v-for="(id, i) in team.ids" :key="id"><span class="ud-order" aria-hidden="true">{{ i + 1 }}</span>
                  <img class="ud-member-sprite" :src="memberSprite(id)" alt="" width="46" height="46" decoding="async">
                  <div class="ud-member-info">
                    <strong>{{ localizedName(team, i) }}</strong>
                    <span v-if="memberLoadouts[id]" class="ud-build">
                      <span :class="{ 'ud-shiny': memberLoadouts[id].shiny }">{{ memberLoadouts[id].shiny ? t('异色', 'Shiny') : t('普通色', 'Standard') }}</span>
                      <span>{{ memberLoadouts[id].flavor ? tf('{flavor} +20%', '{flavor} +20%', { flavor: trFlavor(memberLoadouts[id].flavor ?? '') }) : t('无口味', 'No flavor') }}</span>
                      <span v-if="memberLoadouts[id].hate">{{ tf('厌恶{flavor}', 'Dislikes {flavor}', { flavor: trFlavor(memberLoadouts[id].hate ?? '') }) }}</span>
                    </span>
                  </div>
                </li>
              </ol>
            </template>
            <div class="ud-replay"><small>{{ t('按当前规则重跑单趟 · 1,000 场','Single trip · 1,000 runs with current rules') }}</small><TeamSimulationLink :request="simulation(team)" /></div>
          </article>
        </div>
        <div class="ud-actions">
          <button class="ud-primary" type="button" @click="advance">{{ currentWave + 1 === waves.length ? t('本波领完，完成今日 10 趟', 'Wave collected: finish all ten trips') : t('本波全部领完，查看下一波', 'Wave collected: show next wave') }}</button>
        </div>
      </div>
      <div v-else class="ud-wave"><h3 ref="waveHeading" tabindex="-1">{{ t('今日 10 趟已全部记录', 'All ten trips recorded') }}</h3></div>
      <div class="ud-actions ud-utilities">
        <button v-if="currentWave" type="button" @click="undo">{{ t('撤销上一波记录', 'Undo last wave record') }}</button>
        <button v-if="!editStart" type="button" @click="editStart = true">{{ t('清除本页记录', 'Clear this page’s record') }}</button>
      </div>
      <div v-if="editStart" class="ud-reset">
        <p>{{ t('清除记录不会退回游戏次数。只有四槽全空且还剩 10 趟时才重开。', 'Clearing only affects this page. Restart only with four idle slots and ten trips left.') }}</p>
        <div class="ud-actions"><button type="button" @click="resetStart">{{ t('确认清除', 'Clear record') }}</button><button type="button" @click="editStart = false">{{ t('取消', 'Cancel') }}</button></div>
      </div>
    </div>
    <p v-else-if="confirmed" role="alert">{{ t('没有匹配的已验证方案，请检查首屏洞窟。', 'No verified plan matches this opening; check the cave themes.') }} <button type="button" @click="resetStart">{{ t('重新选择', 'Choose again') }}</button></p>

    <div class="ud-supplement">
      <UndergroundReserves v-if="profileKey === 'allRobust'" />
      <details v-if="route && waves.length" ref="overview">
        <summary>{{ t('查看今天的全部波次', 'See all waves for today') }}</summary>
        <p>{{ tf('首屏洞窟：{names}', 'Opening caves: {names}', { names: picked.map(themeName).join(isEn ? ', ' : '、') }) }}</p>
        <ol class="ud-overview">
          <li v-for="(wave, i) in waves" :key="i" :aria-current="i === currentWave ? 'step' : undefined">
            <strong>{{ tf('第 {n} 波', 'Wave {n}', { n: i + 1 }) }}</strong>
            <span>{{ wave.map(team => `${team.id} · ${themeName(team.key)}`).join(isEn ? ', ' : '、') }}</span>
            <span>{{ i < currentWave ? t('已记录', 'Recorded') : i === currentWave ? t('当前波次', 'Current wave') : t('待记录', 'Not recorded') }}</span>
          </li>
        </ol>
      </details>
      <details>
        <summary>{{ t('提前备队：10 队、30 只', 'Prepare all ten teams: 30 Pokémon') }}</summary>
        <ul>
          <li v-for="team in profile.teams" :key="team.id" class="ud-prep">
            <span><strong>{{ team.id }} · {{ themeName(team.key) }}</strong>：{{ roster(team).join(isEn ? ', ' : '、') }}</span>
            <TeamSimulationLink :request="simulation(team)" />
          </li>
        </ul>
        <p v-if="hasAlternatives">{{ t('名单已包含今天的配队调整。没有标注颜色的成员均为异色。', 'Includes today’s substitutes. Members without a color label are Shiny.') }}</p>
        <p v-else>{{ tf('每套只需 30 只，跨日两套换着用则共备 {n} 只。队号不能跨方案混用。', 'Either plan needs 30 Pokémon; prepare {n} to switch plans on different days. Team letters don’t carry over.', { n: unionRoster }) }}</p>
      </details>
      <details>
        <summary>{{ t('每日资源与远古洞窟变化', 'Daily resources and Ancient Cavern changes') }}</summary>
        <p v-if="hasAlternatives" class="ud-warning">{{ t('以下每日资源按原配估算，未计入调整。','Daily resources below use the original teams, without substitutions.') }}</p>
        <p>{{ tf('所选方案每天 10 趟，预计直接获得 {s} 碎片。宝石按 0 至 4 阶依次为 {g} 颗。', 'Over 10 trips, the selected plan yields {s} actual shards and {g} gems (tiers 0 to 4) per day on average.', { s: daily.shards.toFixed(2), g: gems }) }}</p>
        <p>{{ tf('另有神奇糖果 {c} 颗、经验糖果合计 {x} 经验、金币 {m}、化石 {f} 个。', 'Also: {c} Rare Candies, {x} XP from Exp. Candies, {m} coins and {f} fossils.', { c: daily.rareCandy.toFixed(2), x: num(daily.xp), m: num(daily.money), f: daily.fossil.toFixed(2) }) }}</p>
        <p>{{ t('按全区、超级进化和石板掉落已开放估算。碎片等值包含宝石，至尊宝石按配置参考价 5,000 折算，柜台暂不出售。', 'Assumes all regions, Mega Evolution and plate drops are unlocked. Shard value includes gems. Supreme Gems count as 5,000 each for comparison and are unavailable at the counter.') }}</p>
        <ul>
          <li v-for="(r, key) in measured.byTheme" :key="key">{{ themeName(String(key)) }} · {{ tf('{s} 碎片，合计 {v} 碎片等值', '{s} actual shards, {v} shard equivalents in total', { s: r.shards.toFixed(2), v: num(r.eq) }) }}</li>
        </ul>
        <p>{{ t('远古洞窟新增妖精属性，与龙、格斗并列。全区解锁后，野怪从 37 种增至 53 种，守卫从 5 种增至 6 种，新增波克基斯。收益优先不派远古。', 'Fairy joins Dragon and Fighting in Ancient Cavern. With all regions unlocked, the wild pool grows from 37 to 53 and the guard pool from 5 to 6, adding Togekiss. The higher-yield plan skips this cave.') }}</p>
        <p>{{ tf('省时方案保留 H 队，从 150 层出发，平均到达 {f} 层，{n}/{r} 次到达 300 层。', 'The faster plan keeps team H. From 150F it averaged {f}F and reached 300F in {n}/{r} runs.', { f: ancient.meanFloor, n: ancient.hits300, r: ancient.runs }) }}</p>
        <p>{{ t('17 种石板都可抽时，远古洞窟抽到石板后有 4/26 的概率是妖精石板。已持有、已转形或在途的石板不再参与抽取。石板权重不影响宝石属性。', 'When all 17 plates are eligible, a plate drawn in Ancient Cavern has a 4/26 chance to be the Fairy Plate. Owned, converted and in-transit plates are excluded. Plate weights do not affect gem types.') }}</p>
      </details>
      <details>
        <summary>{{ t('两案收益差与耗时估算', 'Yield difference and timing') }}</summary>
        <p>{{ tf('原配全天收益优先比省时方案平均多 {d} 碎片等值，共 {n} 对样本。', 'The original higher-yield plan averaged {d} more in shard value across {n} paired samples.', { n:data.comparison.pairs, d:num(data.comparison.meanDelta) }) }}</p>
        <p>{{ t('每波按最慢一队计时，不含手动操作和离线等待。选齐洞窟前，耗时取所有首屏的平均值。选齐后，按当前首屏的波次估算。', 'The slowest team sets each wave’s duration, excluding manual delays and time away. Times average all openings until you choose four caves, then use that opening’s schedule.') }}</p>
        <p v-if="profile.holdout.scenarioCount != null && profile.holdout.atOrOver24h != null">{{ tf('自然结束模拟中，{n} 个首屏×样本组合有 {k} 个达到或超过 24 小时。实际能用多久，还取决于离巴黎重置有多久。', 'In {n} natural-finish opening and sample combinations, {k} reached or exceeded 24 hours. Actual time available also depends on how soon the Paris reset occurs.', { n: profile.holdout.scenarioCount, k: profile.holdout.atOrOver24h }) }}</p>
      </details>
      <details>
        <summary>{{ t('临近巴黎午夜时，如何安排召回和领取', 'Recall and collection before the Paris reset') }}</summary>
        <p>{{ tf('必须卡点时：取巴黎午夜和今日首发后 24 小时中较早的时刻，再提前 {reserve} 分钟作为完成线。每波从首发时重新计算：剩余分钟 ÷ 剩余波数（含当前波，向下取整），再减 {claim} 分钟，就是本波从首发起的应急等待时长。', 'For a strict deadline, use the earlier of Paris midnight and 24 hours after today’s first dispatch, then reserve {reserve} minutes. At the start of each wave, divide whole remaining minutes by the number of waves left, including this one. Round down and subtract {claim} minutes for collection to find this wave’s emergency wait time.', { reserve: data.limits.endMarginMin, claim: data.limits.claimMin }) }}</p>
        <p>{{ tf('本波须在 {launch} 分钟内派齐；等到应急时刻仍未结束的队才召回，{claim} 分钟内领完。如果每波分不到至少 {min} 分钟，就不要指望打满十趟。', 'Dispatch the whole wave within {launch} minute. At the emergency cutoff, recall only unfinished trips and collect within {claim} minutes. If there are fewer than {min} minutes per remaining wave, don’t count on completing ten trips.', { launch: data.limits.launchMin, claim: data.limits.claimMin, min: data.limits.launchMin + data.limits.claimMin + 1 }) }}</p>
      </details>
      <details>
        <summary>{{ t('满配条件、版本和估算方法', 'Build requirements, version and estimates') }}</summary>
        <p>{{ t('预计通过层数包含起层，通关层为绝对楼层。队伍卡按当前组合单独估算，换人后全天估算仍按原配。满配计入满地区异色图鉴加成。', 'Floors cleared include the starting floor. The last cleared floor is absolute. Team cards reflect the selected lineup. Daily estimates keep the original teams and full regional Shiny Dex bonuses.') }}</p>
        <p>{{ tf('适用 v{v} · {b}：已解锁 150 层起点，满配 R5。24 小时从现在算，并不等于今天剩余时间；如果离巴黎午夜更近，按离重置剩余的时间留足余量。页面手动记进度，不读取存档。', 'Applies to v{v} · {b}, with 150F unlocked and maxed R5 teams. Twenty-four hours is not necessarily time left today; if Paris midnight comes sooner, use that earlier deadline and leave a buffer. This page tracks manually; it does not read your save.', { v: data.gameVersion, b: data.build }) }}</p>
        <p>{{ t('按洞名找槽，不按槽号。没派的槽不影响本波。晶洞按参考价折算；石板集齐后仍占权重、可能空抽。收益不是实领碎片；最优仅限已测候选。', 'Match by cave, not slot number. Unused slots do not matter. Geodes use reference values; completed Plates retain draw weight and can yield nothing. Estimates are not actual shards. Optimality is limited to tested candidates.') }}</p>
      </details>
    </div>
  </section>
</template>

<style scoped>
.ud-routing {
  container:dispatch / inline-size;min-width:0;font-size:14px;line-height:1.55;
  font-variant-numeric:tabular-nums;overflow-wrap:anywhere;
}
.ud-routing h3, .ud-routing h4 {margin:0 !important;color:var(--vp-c-text-1);font-size:17px !important;line-height:1.4;}
.ud-today,.ud-routing h3,.ud-supplement summary {scroll-margin-top:135px;}
.ud-routing p {margin:7px 0;line-height:1.55;}
.ud-head,.ud-actions,.ud-team h4,.ud-build,.ud-progress,.ud-plan-title,.ud-yield {display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;}
.ud-head,.ud-team h4 {justify-content:space-between;}
.ud-rule,.ud-build,.ud-team h4 small,.ud-count {color:var(--vp-c-text-2);font-size:13px;}
.ud-head .ud-count,.ud-build .ud-shiny {color:var(--accent);font-weight:700;}
.ud-routing button {padding:8px 12px;min-height:42px;border:1px solid var(--keyline);border-radius:8px;background:var(--pc-surface);line-height:1.4;cursor:pointer;}
.ud-routing :is(button,summary):focus-visible {outline:3px solid var(--accent);outline-offset:2px;}
.ud-routing button:hover:not(:disabled) {border-color:var(--accent);background:var(--tint);}
.ud-routing button.ud-selected {background:var(--tint);border-color:var(--accent);color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);}
.ud-routing .ud-primary,.ud-routing .ud-primary:hover:not(:disabled) {background:var(--ink);color:white;box-shadow:inset 0 -3px var(--stamp);border-color:var(--ink);font-weight:700;min-height:46px;}
.ud-routing .ud-primary:hover:not(:disabled) {background:var(--stamp);}
.ud-routing button:disabled {background:var(--vp-c-bg-soft);color:var(--vp-c-text-2);box-shadow:none;border-color:var(--pc-border);cursor:not-allowed;}
.ud-scene,.ud-today {position:relative;isolation:isolate;border-radius:12px;padding:17px 21px;color:white;background:linear-gradient(115deg,#102945,#16476a);overflow:hidden;}
.ud-scene svg {position:absolute;inset:0 0 0 auto;height:100%;width:46%;z-index:-1;mask-image:linear-gradient(90deg,transparent,#000 42%);}
.ud-scene strong {font-size:21px;line-height:1.25;color:white;}
.ud-scene p {margin:3px 0;font-weight:600;}
.ud-scene span,.ud-today small {font-size:13px;color:#c8e8fe;}
.ud-selector {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;}
.ud-scene {grid-column:1/-1;}
.ud-step,.ud-team {background:var(--pc-surface);border:1px solid var(--keyline);border-radius:12px;min-width:0;}
.ud-step {padding:17px;display:flex;flex-direction:column;}
.ud-step h3 i,.ud-order {display:inline-grid;place-items:center;min-width:24px;min-height:24px;font-weight:700;font-size:14px;font-style:normal;color:white;background:var(--ink);border-radius:7px;margin-inline-end:9px;}
.ud-caves,.ud-profiles,.ud-team-grid {display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr));}
.ud-caves {flex:1;align-content:stretch;margin-top:6px;}
.ud-caves button {display:grid;grid-template-columns:auto minmax(0,1fr);align-content:center;align-items:center;gap:6px 9px;text-align:left;}
.ud-check {flex:none;display:inline-grid;place-items:center;border:1.5px solid var(--vp-c-text-2);border-radius:50%;width:18px;height:18px;font-size:13px;font-weight:900;}
.ud-selected .ud-check {border-color:var(--ink);background:var(--ink);color:white;}
.ud-types {display:flex;gap:4px;flex-wrap:wrap;}
.ud-caves .ud-types {grid-column:2;}
.ud-types :deep(.pc-type-pill) {font-size:12px;padding:2px 6px;}
.ud-profiles {grid-template-columns:minmax(0,1fr);gap:8px;margin:6px 0 2px;}
.ud-profiles button {display:grid;gap:4px;text-align:left;padding:10px 14px;}
.ud-plan-title {font-size:15px;}
.ud-plan-title>span:last-child,.ud-yield>span {margin-inline-start:auto;font-size:13px;color:var(--vp-c-text-2);}
.ud-yield {font-size:13px;align-items:baseline;gap:2px 7px;}
.ud-yield strong {color:inherit;font-size:24px;line-height:1.2;letter-spacing:-.03em;}
.ud-profiles .ud-yield {margin-inline-start:28px;}
.ud-step .ud-primary {margin-top:auto;}
.ud-today .ud-head strong,.ud-today .ud-yield strong {color:white;}
.ud-today .ud-head {font-size:16px;font-weight:650;}
.ud-today .ud-yield {margin-block:5px;}
.ud-today .ud-yield strong {font-size:28px;color:#ffdf92;}
.ud-today .ud-yield>span {color:white;font-size:15px;}
.ud-today .ud-changed {color:#ffdf92;font-weight:650;margin-bottom:0;}
.ud-progress {margin:9px 0 14px;gap:8px 18px;font-size:13px;}
.ud-track {display:flex;align-items:center;gap:4px;}
.ud-track span {display:grid;place-items:center;background:var(--vp-c-bg-soft);width:28px;height:28px;border-radius:50%;font-weight:700;}
.ud-track .recorded {color:white;background:#096957;}
.ud-track [aria-current] {background:var(--ink);color:white;}
.ud-routing .ud-overview-link {margin-inline-start:auto;min-height:38px;color:var(--accent);font-weight:650;}
.ud-team-grid {gap:16px;margin-block:12px;align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));}
.ud-team h4 {padding:11px 13px;border-radius:11px 11px 0 0;border-bottom:1px solid var(--keyline);background:var(--tint);color:var(--accent);}
.ud-team h4 small {font-size:14px;font-weight:700;}
.ud-team .ud-team-floor {padding:0 12px;}
.ud-team-floor strong {display:block;font-size:17px;color:var(--ug-good);}
.ud-replay {padding:9px 12px;display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;justify-content:space-between;border-top:1px solid var(--keyline);}
.ud-replay small {font-size:13px;color:var(--vp-c-text-2);}
.ud-prep { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:4px 12px; padding-block:4px; }
.ud-team .ud-members, .ud-overview { margin: 6px 0; padding: 0; list-style: none; }
.ud-members li, .ud-overview li { display: grid; align-items: center; gap: 8px; margin: 0; line-height: 1.45; padding: 6px 4px; border-bottom: 1px dashed var(--keyline); }
.ud-members li { grid-template-columns: 1.4rem 46px minmax(0, 1fr); }
.ud-member-sprite { width: 46px; height: 46px; object-fit: contain; image-rendering: pixelated; }
.ud-warning {color:color-mix(in srgb,var(--pc-warn) 82%,var(--vp-c-text-1));font-weight:650;}
.ud-wave .ud-warning {border-inline-start:3px solid currentColor;padding:7px 10px;background:var(--vp-c-warning-soft);border-radius:5px;}
.ud-actions {margin:12px 0;}
.ud-utilities button {min-height:38px;font-size:13px;}
.ud-reset {border-top:1px solid var(--keyline);}
.ud-supplement {margin-top:20px;color:var(--vp-c-text-2);}
.ud-supplement details {border-top:1px solid var(--keyline);padding:0 4px;}
.ud-supplement summary {color:var(--vp-c-text-1);cursor:pointer;font-weight:650;padding:13px 0;}
.ud-supplement summary::marker {color:var(--accent);}
.ud-supplement ul {padding-inline-start:18px;}
.ud-overview li {grid-template-columns:auto minmax(0,1fr) auto;}
.ud-overview [aria-current] {background:var(--tint);color:var(--accent);}
@container dispatch (max-width:920px){
  .ud-selector {grid-template-columns:minmax(0,1fr);gap:12px;}
  .ud-caves {grid-template-columns:repeat(3,minmax(0,1fr));}
  .ud-profiles {grid-template-columns:repeat(2,minmax(0,1fr));}
}
@container dispatch (max-width:720px){
  .ud-caves {grid-template-columns:repeat(2,minmax(0,1fr));}
  .ud-profiles {grid-template-columns:minmax(0,1fr);}
  .ud-step {padding:12px;}
  .ud-scene,.ud-today {padding:14px;}
  .ud-scene svg {width:52%;height:100%;opacity:.55;mask-image:linear-gradient(90deg,transparent 20%,#000);}
  .ud-scene strong {font-size:18px;}
  .ud-routing .ud-primary {width:100%;}
  .ud-overview li {grid-template-columns:minmax(0,1fr) auto;}
  .ud-overview li span:first-of-type {grid-area:2/1/3/-1;}
}
@container dispatch (max-width:490px){
  .ud-selector {gap:16px;}
  .ud-step {padding:0;border:0;background:transparent;}
  .ud-step h3 {font-size:16px !important;}
  .ud-scene svg {width:100%;mask-image:linear-gradient(90deg,transparent 50%,#000 85%);transform:translateX(21%);opacity:.42;}
  .ud-step .ud-head {gap:4px;}
  .ud-step .ud-head h3 {flex:1;}
  .ud-step .ud-head .ud-count {white-space:nowrap;}
  .ud-step .ud-head h3 i {margin-right:6px;}
  .ud-caves {gap:7px;}
  .ud-caves button {font-size:13px;padding:9px 7px;gap:6px;align-content:start;}
  .ud-caves .ud-types {grid-column:1/-1;gap:3px;}
  .ud-types :deep(.pc-type-pill) {padding-inline:4px;}
  .ud-profiles button {padding:10px;}
  .ud-profiles .ud-yield {margin:0;}
  .ud-progress {gap:8px;}
  .ud-track {order:3;flex:1 0 100%;}
  .ud-replay :deep(.team-sim-link),.ud-replay :deep(button) {width:100%;}
}
</style>
