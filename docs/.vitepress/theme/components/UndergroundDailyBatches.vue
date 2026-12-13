<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import rawData from '../../data/underground-daily-batches.json';
import pokemonIndex from '../../data/pokemon-index.json';
import loadouts from '../../data/underground-daily-loadouts.json';
import { pokemonSpriteUrl } from '../utils/sprite';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';

type ProfileKey = 'fourWaves' | 'allRobust';
type Team = { id: string; key: string; ids: number[]; bodyIds: number[]; names: string[]; namesEn?: string[]; fromFloor: number; holdout: { meanEq: number; meanMin: number; meanFloor: number; runs: number } };
type Route = { missing: string[]; waves: string[][]; observedMaxWallMin?: number };
type Profile = { q: number[]; teams: Team[]; routes: Route[]; holdout: { runs: number; meanEq: number; meanWallMin: number; maxWallMin: number; scenarioCount?: number; atOrOver24h?: number } };
const data = rawData as unknown as { schema: number; gameVersion: string; build: string; themeKeys: string[]; defaultProfile: ProfileKey; profiles: Record<ProfileKey, Profile>; certificate?: { trainingHash?: string }; limits: { slots: number; maxTrips: number; fromFloor: number; endMarginMin: number; launchMin: number; claimMin: number }; comparison: { meanDelta: number; ci95: number[]; pairs: number } };
const { t, tf, pokeName, isEn } = useLocale();
const { trUgTheme, trFlavor } = useDomainI18n();
const byTheme: Record<string, string> = { flooded: '淹没洞窟', volcanic: '熔岩洞窟', crystal: '结晶洞窟', dark: '幽暗洞窟', ancient: '远古洞窟', galleries: '普通坑道' };
const themeName = (key: string) => trUgTheme(byTheme[key] || key);
const num = (n: number) => Math.round(n).toLocaleString(isEn.value ? 'en-US' : 'zh-CN');
const signed = (n: number) => n > 0 ? '+' + num(n) : num(n);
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
const editStart = ref(false);
const profile = computed(() => data.profiles[profileKey.value]);
const unionRoster = new Set(Object.values(data.profiles).flatMap(p => p.teams.flatMap(t => t.bodyIds))).size;
function waveRange(key: ProfileKey) {
  const counts = data.profiles[key].routes.map(r => r.waves.length);
  const first = Math.min(...counts), last = Math.max(...counts);
  return first === last ? String(first) : `${first}–${last}`;
}
const route = computed(() => {
  if (!confirmed.value || picked.value.length !== data.limits.slots) return undefined;
  const missing = data.themeKeys.filter(key => !picked.value.includes(key));
  return profile.value.routes.find(r => r.missing.length === missing.length && missing.every(key => r.missing.includes(key)));
});
const waves = computed(() => route.value?.waves.map(w => w.map(id => profile.value.teams.find(team => team.id === id)).filter((team): team is Team => Boolean(team))) || []);
const recorded = computed(() => waves.value.slice(0, currentWave.value).reduce((n, w) => n + w.length, 0));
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
      currentWave.value = Math.min(waves.value.length, Math.max(0, Number.isInteger(saved.currentWave) ? saved.currentWave : 0));
    }
  } catch { /* storage unavailable */ }
  ready.value = true;
});
watch([picked, confirmed, profileKey, currentWave], () => {
  if (!ready.value) return;
  try { localStorage.setItem(storageKey, JSON.stringify({ day: day.value, picked: picked.value, confirmed: confirmed.value, profileKey: profileKey.value, currentWave: currentWave.value })); } catch { /* optional history */ }
}, { deep: true });
function toggleTheme(key: string) {
  if (confirmed.value || currentWave.value) return;
  if (picked.value.includes(key)) picked.value = picked.value.filter(k => k !== key);
  else if (picked.value.length < data.limits.slots) picked.value = [...picked.value, key];
}
function selectProfile(key: ProfileKey) {
  if (!confirmed.value) profileKey.value = key;
}
function focusWave() {
  nextTick(() => waveHeading.value?.focus());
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
  focusWave();
}
function resetStart() {
  confirmed.value = false;
  picked.value = [];
  currentWave.value = 0;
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
    <div class="ud-endgame">
      <strong>{{ t('仅适用于毕业满配阵容', 'Endgame maxed teams only') }}</strong>
      <span>{{ tf('Lv{level} · 进阶 R{rank} · 150 层已解锁 · v{v}', 'Lv{level} · Rank R{rank} · 150F unlocked · v{v}', { level: loadouts.level, rank: loadouts.rank, v: data.gameVersion }) }}</span>
    </div>
    <div v-if="!confirmed" class="ud-selector">
      <div class="ud-head">
        <h3>{{ t('选出游戏首屏的 4 个洞', 'Select the four caves on your first screen') }}</h3>
        <span class="ud-count" aria-live="polite">{{ picked.length }} / {{ data.limits.slots }}</span>
      </div>
      <p>{{ t('四槽全空、今天还剩 10 趟才用此表。不用按槽号选。', 'Use this plan with all four slots idle and ten trips left today. Slot order does not matter.') }}</p>
      <div class="ud-caves" role="group" :aria-label="t('首屏洞窟', 'First-screen caves')">
        <button v-for="key in data.themeKeys" :key="key" type="button" :aria-pressed="picked.includes(key)" :class="{ 'ud-selected': picked.includes(key) }" :disabled="!picked.includes(key) && picked.length === data.limits.slots" @click="toggleTheme(key)">
          <span aria-hidden="true">{{ picked.includes(key) ? '✓' : '○' }}</span> {{ themeName(key) }}
        </button>
      </div>
      <div class="ud-actions">
        <button class="ud-primary" type="button" :disabled="picked.length !== data.limits.slots" @click="confirmStart">{{ t('查看第 1 波怎么派', 'Show wave 1') }}</button>
        <small v-if="picked.length < data.limits.slots">{{ tf('还需选 {n} 个洞', 'Select {n} more', { n: data.limits.slots - picked.length }) }}</small>
      </div>
      <div class="ud-profiles" role="group" :aria-label="t('派队方案', 'Dispatch profile')">
        <button v-for="key in (['allRobust', 'fourWaves'] as const)" :key="key" type="button" :aria-pressed="profileKey === key" :class="{ 'ud-selected': profileKey === key }" @click="selectProfile(key)">
          {{ key === 'allRobust' ? tf('收益优先 · {w} 波', 'Higher yield · {w} waves', { w: waveRange(key) }) : tf('省时 · {w} 波', 'Faster · {w} waves', { w: waveRange(key) }) }}
        </button>
      </div>
    </div>

    <div v-if="route && waves.length" class="ud-result">
      <div class="ud-head ud-progress">
        <strong>{{ profileKey === 'allRobust' ? t('收益优先', 'Higher yield') : t('省时方案', 'Faster plan') }}</strong>
        <span aria-live="polite">{{ tf('已领 {r}/{n} 趟 · 共 {w} 波', '{r}/{n} trips collected · {w} waves', { r: recorded, n: data.limits.maxTrips, w: waves.length }) }}</span>
      </div>
      <div class="ud-rules">
        <p class="ud-rule">{{ t('找齐本波指定洞再派。默认等自然结束，本波全可领再一起领完。', 'Dispatch only when all listed caves are available. Let trips finish naturally, then collect only when the whole wave is ready.') }}</p>
      </div>

      <div v-if="currentWave < waves.length" class="ud-wave" :key="currentWave">
        <div class="ud-head">
          <h3 ref="waveHeading" tabindex="-1">{{ tf('现在派 · 第 {n} 波', 'Dispatch now · wave {n}', { n: currentWave + 1 }) }}</h3>
          <span class="ud-count">{{ tf('{n} 趟 · {f} 层起', '{n} trips · start at {f}F', { n: waves[currentWave].length, f: data.limits.fromFloor }) }}</span>
        </div>
        <div class="ud-team-grid">
          <article v-for="team in waves[currentWave]" :key="team.id" class="ud-team">
            <h4>{{ themeName(team.key) }} <small>{{ tf('{id} 队', 'Team {id}', { id: team.id }) }}</small></h4>
            <p class="ud-team-floor">{{ tf('满配预计到达 ≈ {f} 层', 'Maxed team · reaches ≈ {f}F', { f: absoluteFloor(team.holdout.meanFloor) }) }}</p>
            <ol class="ud-members" :aria-label="t('按出场顺序', 'Send in this order')">
              <li v-for="(id, i) in team.ids" :key="id"><span class="ud-order" aria-hidden="true">{{ i + 1 }}</span>
                <img class="ud-member-sprite" :src="memberSprite(id)" alt="" width="46" height="46" decoding="async">
                <div class="ud-member-info">
                  <strong>{{ localizedName(team, i) }}</strong>
                  <span v-if="memberLoadouts[id]" class="ud-build">
                    <span :class="{ 'ud-shiny': memberLoadouts[id].shiny }">{{ memberLoadouts[id].shiny ? t('异色', 'Shiny') : t('普通色', 'Standard') }}</span>
                    <span>{{ memberLoadouts[id].flavor ? tf('{flavor} +20%', '{flavor} +20%', { flavor: trFlavor(memberLoadouts[id].flavor ?? '') }) : t('无口味', 'No flavor') }}</span>
                    <span>{{ tf('进阶 R{rank}', 'Rank R{rank}', { rank: loadouts.rank }) }}</span>
                  </span>
                </div>
              </li>
            </ol>
          </article>
        </div>
        <div class="ud-warning" role="note" :aria-label="t('派队注意事项', 'Dispatch warnings')">
          <span class="ud-warning-icon" aria-hidden="true">!</span>
          <div>
            <p><strong>{{ t('缺洞先别派：', 'Missing a cave? Don’t dispatch. ') }}</strong>{{ t('少派一队就结算，会影响下一波刷出的洞，可能凑不满 10 趟。', 'Collecting a partial wave can change the next caves and leave you short of ten trips.') }}</p>
          </div>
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
      <details v-if="route && waves.length">
        <summary>{{ t('查看今天的全部波次', 'See all waves for today') }}</summary>
        <ol class="ud-overview">
          <li v-for="(wave, i) in waves" :key="i">{{ tf('第 {n} 波', 'Wave {n}', { n: i + 1 }) }} · {{ wave.map(team => themeName(team.key)).join(isEn ? ', ' : '、') }}</li>
        </ol>
      </details>
      <details>
        <summary>{{ t('提前备队：10 队、30 只', 'Prepare all ten teams: 30 Pokémon') }}</summary>
        <ul><li v-for="team in profile.teams" :key="team.id"><strong>{{ team.id }} · {{ themeName(team.key) }}</strong>：{{ team.ids.map((_, i) => localizedName(team, i)).join(isEn ? ', ' : '、') }}</li></ul>
        <p>{{ tf('每套只需 30 只，跨日两套换着用则共备 {n} 只。队号不能跨方案混用。', 'Either plan needs 30 Pokémon; prepare {n} to switch plans on different days. Team letters don’t carry over.', { n: unionRoster }) }}</p>
      </details>
      <details>
        <summary>{{ t('收益、耗时与适用条件', 'Yield, run time, and conditions') }}</summary>
        <p>{{ tf('收益优先平均 {a}，省时平均 {b}（碎片等值）。{n} 对独立样本中平均差 {d}，95% 区间 {lo} 至 {hi}。', 'Higher yield averaged {a}; faster averaged {b} (shard equivalents). Across {n} independent pairs the average gap was {d} (95% interval: {lo} to {hi}).', { a: num(data.profiles.allRobust.holdout.meanEq), b: num(data.profiles.fourWaves.holdout.meanEq), n: data.comparison.pairs, d: signed(data.comparison.meanDelta), lo: signed(data.comparison.ci95[0]), hi: signed(data.comparison.ci95[1]) }) }}</p>
        <p>{{ t('按波次计时：一波的耗时取这波最慢的一队，然后把各波耗时相加，不是把十队用时相加。', 'Elapsed run time is the sum of the longest trip in each wave, not the sum of all ten trips.') }}</p>
        <p>{{ tf('自然结束样本：平均 {avg}，观测最长 {max}（非保证上限）。各首屏等权；不计人工操作、离线等待。', 'Natural-finish samples averaged {avg}; longest observed was {max} (not a guaranteed cap). Openings are weighted equally; manual delays and time away are excluded.', { avg: minutes(profile.holdout.meanWallMin), max: minutes(profile.holdout.maxWallMin) }) }}</p>
        <p v-if="profile.holdout.scenarioCount != null && profile.holdout.atOrOver24h != null">{{ tf('自然结束模拟中，{n} 个首屏×样本组合有 {k} 个达到或超过 24 小时。实际能用多久，还取决于离巴黎重置有多久。', 'In {n} natural-finish opening and sample combinations, {k} reached or exceeded 24 hours. Actual time available also depends on how soon the Paris reset occurs.', { n: profile.holdout.scenarioCount, k: profile.holdout.atOrOver24h }) }}</p>
        <p v-if="route?.observedMaxWallMin != null">{{ tf('当前首屏的自然结束样本，观测最长 {w}。', 'For your opening, the longest natural-finish sample was {w}.', { w: minutes(route.observedMaxWallMin) }) }}</p>
        <p>{{ tf('必须卡点时：取巴黎午夜和今日首发后 24 小时中较早的时刻，再提前 {reserve} 分钟作为完成线。每波从首发时重新计算：剩余分钟 ÷ 剩余波数（含当前波，向下取整），再减 {claim} 分钟，就是本波从首发起的应急等待时长。', 'For a strict deadline, use the earlier of Paris midnight and 24 hours after today’s first dispatch, then reserve {reserve} minutes. At the start of each wave, divide whole remaining minutes by the number of waves left, including this one. Round down and subtract {claim} minutes for collection to find this wave’s emergency wait time.', { reserve: data.limits.endMarginMin, claim: data.limits.claimMin }) }}</p>
        <p>{{ tf('本波须在 {launch} 分钟内派齐；等到应急时刻仍未结束的队才召回，{claim} 分钟内领完。如果每波分不到至少 {min} 分钟，就不要指望打满十趟。', 'Dispatch the whole wave within {launch} minute. At the emergency cutoff, recall only unfinished trips and collect within {claim} minutes. If there are fewer than {min} minutes per remaining wave, don’t count on completing ten trips.', { launch: data.limits.launchMin, claim: data.limits.claimMin, min: data.limits.launchMin + data.limits.claimMin + 1 }) }}</p>
        <p>{{ tf('满配预计到达层数是从 {f} 层出发、自然结束时的绝对层数，为独立样本平均，不是最高纪录。模拟采用满区域异色图鉴加成，和单只异色状态是两回事。', 'Expected floor is the absolute floor reached naturally from {f}F, averaged over independent samples, not a record. The maxed regional shiny-dex bonus is separate from each Pokémon’s shiny status.', { f: data.limits.fromFloor }) }}</p>
        <p>{{ tf('适用 v{v} · {b}：已解锁 150 层起点，满配 R5。24 小时从现在算，并不等于今天剩余时间；如果离巴黎午夜更近，按离重置剩余的时间留足余量。页面手动记进度，不读取存档。', 'Applies to v{v} · {b}, with 150F unlocked and maxed R5 teams. Twenty-four hours is not necessarily time left today; if Paris midnight comes sooner, use that earlier deadline and leave a buffer. This page tracks manually; it does not read your save.', { v: data.gameVersion, b: data.build }) }}</p>
        <p>{{ t('按洞名找槽，不按槽号。没派的槽不影响本波。晶洞按参考价折算；石板集齐后仍占权重、可能空抽。收益不是实领碎片；最优仅限已测候选。', 'Match by cave, not slot number. Unused slots do not matter. Geodes use reference values; completed Plates retain draw weight and can yield nothing. Estimates are not actual shards. Optimality is limited to tested candidates.') }}</p>
      </details>
    </div>
  </section>
</template>

<style scoped>
.ud-routing, .ud-result { display: grid; gap: 14px; }
.ud-endgame { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 10px; padding:8px 12px; border:1px solid var(--vp-c-brand-1); border-radius:9px; background:var(--vp-c-brand-soft); color:var(--vp-c-text-1); }
.ud-endgame strong { font-size:.94rem; }
.ud-endgame span { color:var(--vp-c-text-2); font-size:.8rem; }
.ud-selector, .ud-wave { background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-radius: 14px; padding: clamp(12px, 2.5vw, 24px); min-width: 0; }
.ud-head, .ud-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; }
.ud-head { justify-content:space-between; }
.ud-routing h3, .ud-routing h4 { margin:0; }
.ud-routing h3 { font-size: clamp(1.12rem,2.3vw,1.5rem); line-height:1.35; }
.ud-routing p { margin: 8px 0; }
.ud-selector p, .ud-progress span, .ud-actions small { color: var(--vp-c-text-2); font-size:.88rem; }
.ud-count { background:var(--vp-c-bg-soft); border-radius:20px; padding:3px 10px; font-weight:700; font-size:.86rem; white-space:nowrap; }
.ud-caves { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin:14px 0; }
.ud-routing button { border:1px solid var(--vp-c-divider); border-radius:8px; padding:8px 12px; min-height:42px; background:var(--vp-c-bg); color:var(--vp-c-text-1); font:inherit; line-height:1.3; cursor:pointer; }
.ud-routing button:hover:not(:disabled), .ud-routing button:focus-visible { outline:2px solid var(--vp-c-brand-1); outline-offset:1px; }
.ud-routing button.ud-selected { background:var(--vp-c-brand-soft); border-color:var(--vp-c-brand-1); font-weight:700; }
.ud-routing button.ud-primary { background:var(--vp-c-brand-3); color:var(--vp-c-white); border-color:var(--vp-c-brand-3); font-weight:700; }
.ud-routing button:disabled { opacity:.52; cursor:not-allowed; }
.ud-profiles { display:flex; gap:6px; flex-wrap:wrap; margin-top:16px; border-top:1px solid var(--vp-c-divider); padding-top:10px; }
.ud-profiles button, .ud-utilities button { min-height:38px; font-size:.82rem; }
.ud-progress { padding: 0 4px; }
.ud-routing p.ud-rule { margin:0; background:var(--vp-c-brand-soft); border-left:3px solid var(--vp-c-brand-1); padding:9px 12px; border-radius:4px 9px 9px 4px; font-size:.9rem; font-weight:650; line-height:1.5; }
.ud-warning { display:grid; grid-template-columns:1.2em minmax(0,1fr); gap:8px; align-items:start; padding:9px 10px; margin:10px 0 12px; background:var(--vp-c-warning-soft); border:1px solid var(--vp-c-warning-1); border-radius:8px; font-size:.85rem; line-height:1.45; }
.ud-warning-icon { border-radius:50%; background:var(--vp-c-warning-1); color:var(--vp-c-bg); font-weight:800; line-height:1.2em; text-align:center; }
.ud-routing .ud-warning p { margin:0; }
.ud-wave { border-color:var(--vp-c-brand-1); }
.ud-wave h3 { scroll-margin-top:110px; }
.ud-team-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:16px 0 10px; }
.ud-team { min-width:0; background:var(--vp-c-bg-soft); border:1px solid var(--vp-c-divider); border-radius:10px; padding:12px clamp(10px, 1.5vw, 16px); }
.ud-team h4 { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 9px; padding-bottom:6px; border-bottom:1px solid var(--vp-c-divider); color:var(--vp-c-brand-1); font-size:1.15rem; line-height:1.35; }
.ud-team h4 small { color:var(--vp-c-text-2); font-weight:500; font-size:.9rem; }
.ud-routing p.ud-team-floor { margin:7px 0 4px; font-size:.98rem; font-weight:700; line-height:1.4; }
.ud-member-info { min-width:0; }
.ud-member-info > strong { font-size:1.1rem; }
.ud-build { display:flex; flex-wrap:wrap; gap:1px 7px; color:var(--vp-c-text-2); font-size:.82rem; line-height:1.4; }
.ud-build > span:not(:first-child)::before { content:'·'; margin-right:6px; }
.ud-build .ud-shiny { color:var(--vp-c-brand-1); }
.ud-team ol.ud-members { margin:6px 0 0; padding:0; list-style:none; }
.ud-members li { display:grid; grid-template-columns:1.4rem 46px minmax(0,1fr); align-items:center; gap:9px; margin:3px 0; min-height:46px; line-height:1.35; overflow-wrap:anywhere; }
.ud-members li .ud-member-sprite { width:46px; height:46px; object-fit:contain; image-rendering:pixelated; }
.ud-order { flex:none; width:1.4em; border-radius:5px; text-align:center; background:var(--vp-c-bg); color:var(--vp-c-text-2); font-size:.78em; }
.ud-supplement { color:var(--vp-c-text-2); font-size:.86rem; }
.ud-supplement details { border-top:1px solid var(--vp-c-divider); padding:8px 4px; }
.ud-supplement summary { cursor:pointer; }
.ud-supplement ul, .ud-supplement ol { margin:7px 0; }
.ud-reset { border-top:1px solid var(--vp-c-divider); }
@media(max-width:580px){ .ud-caves { grid-template-columns:repeat(2,minmax(0,1fr)); } .ud-team-grid { grid-template-columns:1fr; } .ud-caves button{padding-inline:5px} }
@media(max-width:405px){ .ud-wave .ud-primary { width:100%; } }
</style>
