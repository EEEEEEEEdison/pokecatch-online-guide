<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import challengesData from '../../data/legend-challenges.json';
import firstClearData from '../../data/elite-first-clear.json';
import growthRoute from '../../data/growth-route.json';
import {
  challengeRegion,
  initTeamIconSize,
  teamIconSize,
  type PokedexRegionKey,
  type TeamIconSizeKey
} from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';

const { isEn, t, tf, pokeName, regionName } = useLocale();
const { trCostText: trCostStr } = useDomainI18n();

const FORM_SPRITE_ID: Record<number, number> = {
  38601: 10001,
  38602: 10002,
  38603: 10003,
  49201: 10006,
  48701: 10007,
  64801: 10018,
  64101: 10019,
  64201: 10020,
  64501: 10021,
  64601: 10022,
  64602: 10023
};

const WEATHER_LABEL: Record<string, { zh: string; en: string }> = {
  clear: { zh: '晴朗', en: 'Clear' },
  sun: { zh: '大晴天', en: 'Sunny' },
  rain: { zh: '下雨', en: 'Rain' },
  storm: { zh: '雷暴', en: 'Storm' },
  snow: { zh: '下雪', en: 'Snow' },
  sand: { zh: '沙暴', en: 'Sandstorm' },
  fog: { zh: '浓雾', en: 'Fog' },
  breeze: { zh: '微风', en: 'Breeze' },
  gale: { zh: '强风', en: 'Gale' },
  ash: { zh: '火山灰', en: 'Volcanic Ash' }
};

const REGIONS: PokedexRegionKey[] = ['all', 'kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];

const ICON_SIZES: { key: TeamIconSizeKey; zh: string; en: string }[] = [
  { key: 'sm', zh: '小', en: 'S' },
  { key: 'md', zh: '中', en: 'M' },
  { key: 'lg', zh: '大', en: 'L' }
];

type DiffKey = '0' | '1' | '2' | '3' | '4' | '5';

const DIFF_META: { key: DiffKey; zh: string; en: string; rewardZh: string; rewardEn: string }[] = [
  { key: '0', zh: '普通', en: 'Normal', rewardZh: '捕获本体 · 不限传说', rewardEn: 'Catch Boss · Unlimited Legendaries' },
  { key: '1', zh: '精英 I', en: 'Elite I', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '2', zh: '精英 II', en: 'Elite II', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '3', zh: '精英 III', en: 'Elite III', rewardZh: '专属边框 · 限 1 传说', rewardEn: 'Frame Unlock · Max 1 Legendary' },
  { key: '4', zh: '精英 IV', en: 'Elite IV', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '5', zh: '精英 V', en: 'Elite V', rewardZh: '终极边框 · 限 1 传说', rewardEn: 'Final Frame · Max 1 Legendary' }
];

function trNoEliteReason(r?: string | null): string {
  if (!r || !isEn.value) return r || '';
  if (r.includes('代欧奇希斯')) return 'Elite mode always fights Normal Forme Deoxys (#386)';
  if (r.includes('卡带形态')) return 'Drive formes have no separate Elite mode (clear base Genesect Elite first)';
  return r;
}

interface MonBuild {
  s: number;
  t: number;
  k?: number;
  pct?: number;
  r: number;
  lbl: string;
}

interface ChallengeTeam {
  rank: number;
  ids: number[];
  namesZh: string[];
  tierIdx?: number;
  tierKey: string;
  tierLabel: string;
  costScore?: number;
  costSummary?: string;
  monBuilds?: MonBuild[];
  winRate: number;
  oldWinRate?: number;
  avgKo: number;
  avgTurns: number;
  bossHp?: number;
  isZeroLegend?: boolean;
}

interface DiffBucket {
  elite?: number;
  minTierKey: string;
  minTierLabel: string;
  minCostSummary?: string;
  minCostScore?: number;
  bossHp: number;
  top10: ChallengeTeam[];
}

interface BossChallenge {
  key: string;
  foeId: number;
  nameZh: string;
  kind: string;
  region: string;
  regionZh: string;
  weather: string;
  when: string | null;
  hasElite: boolean;
  noEliteReason: string | null;
  normal: DiffBucket;
  elites: Record<string, DiffBucket> | null;
}

const bosses = (challengesData as unknown as { bosses: BossChallenge[] }).bosses || [];
const universal = (challengesData as unknown as { universal?: Record<string, any[]> }).universal || {};

const regionFilter = challengeRegion;
const searchQuery = ref('');
const eliteFilter = ref<'all' | 'elite' | 'normal-only'>('all');
const selectedFoeId = ref<number>(bosses[0]?.foeId ?? 150);
const selectedDiff = ref<DiffKey>('1');
const bossListOpen = ref(false);
const onlyZeroLegend = ref(false);
const copiedKey = ref('');

function selectBossFromUrl() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('boss');
  if (!raw) return;
  const bid = Number(raw);
  if (!Number.isFinite(bid)) return;
  const target = bosses.find((b) => b.foeId === bid);
  if (!target) return;
  regionFilter.value = 'all';
  eliteFilter.value = 'all';
  searchQuery.value = '';
  selectedFoeId.value = target.foeId;
  const diffRaw = params.get('diff');
  if (!target.hasElite) {
    selectedDiff.value = '0';
  } else if (diffRaw && (['0', '1', '2', '3', '4', '5'] as const).includes(diffRaw as DiffKey)) {
    selectedDiff.value = diffRaw as DiffKey;
  }
}

onMounted(() => {
  initTeamIconSize();
  selectBossFromUrl();
});

const filteredBosses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return bosses.filter((b) => {
    if (regionFilter.value !== 'all' && b.region !== regionFilter.value) return false;
    if (eliteFilter.value === 'elite' && !b.hasElite) return false;
    if (eliteFilter.value === 'normal-only' && b.hasElite) return false;
    if (q) {
      const hitName =
        b.nameZh.toLowerCase().includes(q) ||
        pokeName(b.foeId, b.nameZh).toLowerCase().includes(q) ||
        String(b.foeId).includes(q);
      const hitReg = b.regionZh.toLowerCase().includes(q) || regionName(b.region).toLowerCase().includes(q);
      const hitTeam =
        b.normal.top10.some((tm) => tm.ids.some((id, idx) => (tm.namesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q))) ||
        Object.values(b.elites || {}).some((eb) =>
          eb.top10.some((tm) => tm.ids.some((id, idx) => (tm.namesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q)))
        );
      if (!hitName && !hitReg && !hitTeam) return false;
    }
    return true;
  });
});

watch(
  filteredBosses,
  (list) => {
    if (!list.length) return;
    if (!list.some((b) => b.foeId === selectedFoeId.value)) {
      selectedFoeId.value = list[0].foeId;
    }
  },
  { immediate: true }
);

const currentBoss = computed<BossChallenge | null>(
  () => filteredBosses.value.find((b) => b.foeId === selectedFoeId.value) || filteredBosses.value[0] || null
);

watch(
  currentBoss,
  (b) => {
    if (!b) return;
    if (!b.hasElite && selectedDiff.value !== '0') {
      selectedDiff.value = '0';
    }
    onlyZeroLegend.value = false;
  },
  { immediate: true }
);

watch(regionFilter, () => {
  bossListOpen.value = false;
});

watch(searchQuery, (val) => {
  if (val.trim()) bossListOpen.value = true;
});

const currentIdx = computed(() =>
  currentBoss.value ? filteredBosses.value.findIndex((b) => b.foeId === currentBoss.value!.foeId) : -1
);
const prevBoss = computed(() => (currentIdx.value > 0 ? filteredBosses.value[currentIdx.value - 1] : null));
const nextBoss = computed(() =>
  currentIdx.value >= 0 && currentIdx.value < filteredBosses.value.length - 1
    ? filteredBosses.value[currentIdx.value + 1]
    : null
);

function getBucket(b: BossChallenge, diff: DiffKey): DiffBucket | null {
  if (diff === '0') return b.normal;
  return b.elites?.[diff] || null;
}

const currentBucket = computed<DiffBucket | null>(() => {
  if (!currentBoss.value) return null;
  return getBucket(currentBoss.value, selectedDiff.value);
});

interface FirstClear {
  builds: { id: number; r: number; t: number }[];
  wins: number;
  trials: number;
  winRate: number;
}
const firstClear = computed(() => {
  const boss = currentBoss.value;
  if (!boss || selectedDiff.value === '0') return null;
  const entry = (firstClearData as Record<string, FirstClear | null>)[`${boss.foeId}/${selectedDiff.value}`];
  if (!entry || entry.wins * 100 <= entry.trials) return null;
  if (onlyZeroLegend.value && !boss.elites?.[selectedDiff.value].top10.some(team => team.isZeroLegend && team.ids.join(',') === entry.builds.map(member => member.id).join(','))) return null;
  return entry;
});
const standardFallback = computed(() => {
  if (!currentBoss.value || selectedDiff.value === '0' || firstClear.value) return null;
  return displayedTeams.value.find(team => team.winRate > 1) ?? null;
});

function firstClearCaption(member: FirstClear['builds'][number]) {
  if (!member.t) return `R${member.r}`;
  const pair = (growthRoute.tastePairs as Record<string, string[]>)[member.id];
  const stats: Record<string, string> = { atk: t('物攻','Atk'), spa: t('特攻','SpA'), def: t('物防','Def'), spd: t('特防','SpD'), spe: t('速度','Spe') };
  return `R${member.r} · +${stats[pair[0]]} ${['','10','13.4','16.2','18.4','20'][member.t]}% / −${stats[pair[1]]}`;
}

const displayedTeams = computed<ChallengeTeam[]>(() => {
  const list = currentBucket.value?.top10 || [];
  if (!onlyZeroLegend.value) return list;
  return list.filter((t) => t.isZeroLegend);
});

const zeroLegendCount = computed(() => {
  const list = currentBucket.value?.top10 || [];
  return list.filter((t) => t.isZeroLegend).length;
});

function spriteUrl(foeId: number) {
  const baseNum = foeId > 1000 ? Math.floor(foeId / 100) : foeId;
  const sid = FORM_SPRITE_ID[foeId] ?? baseNum;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${sid}.png`;
}

function costBadgeClass(t: ChallengeTeam) {
  if (t.monBuilds?.length) {
    const ranks = t.monBuilds.reduce((acc, b) => acc + (b.r || 0), 0);
    const shinies = t.monBuilds.filter((b) => b.s === 1).length;
    if (ranks === 0 && shinies === 0) return 'pc-badge-ok';
    if (ranks === 0) return 'pc-badge-neutral';
    if (ranks <= 4) return 'pc-badge-warn';
    return 'pc-badge-purple';
  }
  const tierKey = t.tierKey;
  if (tierKey === 'raw_R0' || tierKey === 'taste_R0' || tierKey === 'shiny_R0') return 'pc-badge-ok';
  if (tierKey === 'shiny_R1' || tierKey === 'shiny_R2') return 'pc-badge-neutral';
  if (tierKey === 'shiny_R3' || tierKey === 'shiny_R4') return 'pc-badge-warn';
  return 'pc-badge-purple';
}

function formatWeather(w?: string) {
  if (!w) return t('晴朗', 'Clear');
  const entry = WEATHER_LABEL[w];
  if (entry) return isEn.value ? entry.en : entry.zh;
  const m = w.match(/^([a-z]+)(\(.*\))$/i);
  if (m && WEATHER_LABEL[m[1].toLowerCase()]) {
    const e = WEATHER_LABEL[m[1].toLowerCase()];
    const suffix = isEn.value ? m[2].replace('(动态)', ' (Dynamic)') : m[2];
    return `${isEn.value ? e.en : e.zh}${suffix}`;
  }
  return w;
}

function compactBucketCost(bucket?: DiffBucket | null): string {
  if (!bucket) return '-';
  const top = bucket.top10?.[0];
  if (top?.monBuilds?.length) {
    const ranks = top.monBuilds.reduce((acc, b) => acc + (b.r || 0), 0);
    const shinies = top.monBuilds.filter((b) => b.s === 1).length;
    const opened = top.monBuilds.filter((b) => (b.t || 0) > 0).length;
    const blocs = top.monBuilds.reduce((acc, b) => acc + Math.max(0, (b.t || 0) - 1), 0);
    if (isEn.value) {
      if (ranks === 0 && shinies === 0 && opened === 0) return 'All Bare R0';
      if (ranks > 0) return shinies > 0 ? `${ranks}R · ${shinies}S` : `${ranks}R · 0S`;
      if (shinies > 0) return blocs > 0 ? `R0 · ${shinies}S · ${blocs}c` : opened > 0 ? `R0 · ${shinies}S · Nat.` : `R0 · ${shinies}S`;
      if (blocs === 0) return `R0 · ${opened} Nat.`;
      return `R0 · ${opened}T (${blocs}c)`;
    }
    if (ranks === 0 && shinies === 0 && opened === 0) return '全员裸 R0';
    if (ranks > 0) return shinies > 0 ? `共${ranks}阶·${shinies}闪` : `共${ranks}阶·0闪`;
    if (shinies > 0) return blocs > 0 ? `0阶·${shinies}闪·${blocs}颗` : opened > 0 ? `0阶·${shinies}闪·天然味` : `0阶·${shinies}闪`;
    if (blocs === 0) return `0阶·${opened}天然味`;
    return `0阶·${opened}味(${blocs}颗)`;
  }
  return trCostStr(bucket.minTierLabel || '-');
}

function selectBoss(foeId: number) {
  selectedFoeId.value = foeId;
  bossListOpen.value = false;
}

function jumpToBaseBoss(foeId: number) {
  const baseId = foeId >= 64901 ? 649 : 386;
  regionFilter.value = 'all';
  eliteFilter.value = 'all';
  searchQuery.value = '';
  selectedFoeId.value = baseId;
  selectedDiff.value = '1';
}

async function copyTeam(key: string, team: ChallengeTeam) {
  const bossName = currentBoss.value ? pokeName(currentBoss.value.foeId, currentBoss.value.nameZh) : '';
  const diffMeta = DIFF_META.find((d) => d.key === selectedDiff.value);
  const diffLabel = diffMeta ? (isEn.value ? diffMeta.en : diffMeta.zh) : '';
  const summary = trCostStr(team.costSummary || team.tierLabel);
  const members = team.ids
    .map((id, i) => {
      const n = pokeName(id, team.namesZh[i]);
      return team.monBuilds?.[i] ? `${n}(${trCostStr(team.monBuilds[i].lbl)})` : n;
    })
    .join(' / ');
  const text = `${bossName} (${diffLabel} · ${summary} · ${tf('胜率 {r}%', 'Win {r}%', { r: team.winRate })}): ${members}`;
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1500);
  } catch {
    // 忽略无剪贴板权限
  }
}

const UNIVERSAL_GROUPS = computed(() => [
  { key: 'johtoRoamTop5', title: t('城都三圣兽通刷（雷公 / 炎帝 / 水君）', 'Johto Beasts Sweep (Raikou / Entei / Suicune)') },
  { key: 'allRoamTop5', title: t('全 8 只游走神兽单队通刷', 'All 8 Roamers Single-Team Sweep') },
  { key: 'allRoamNonLegendTop3', title: t('纯非传说通刷全 8 只游走神兽', '0-Legendary Sweep for All 8 Roamers') },
  { key: 'universal60Top5', title: t('全 60 神兽普通难度单队通刷参考', 'All 60 Normal Bosses Universal Teams') }
]);
</script>

<template>
  <div class="lc-wrap">
    <!-- 移动端地区切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" :aria-label="t('按地区筛选神兽', 'Filter by Region')" style="margin-bottom: 12px;">
      <button
        v-for="r in REGIONS"
        :key="r"
        type="button"
        role="tab"
        :aria-selected="regionFilter === r"
        class="pc-tab"
        :class="{ active: regionFilter === r }"
        @click="regionFilter = r"
      >
        {{ regionName(r) }}
      </button>
    </div>

    <!-- 神兽选择与筛选栏 -->
    <div class="pc-panel">
      <div class="picker-bar">
        <button
          v-if="currentBoss"
          type="button"
          class="boss-trigger"
          :aria-expanded="bossListOpen"
          @click="bossListOpen = !bossListOpen"
        >
          <img :src="spriteUrl(currentBoss.foeId)" :alt="pokeName(currentBoss.foeId, currentBoss.nameZh)" width="44" height="44" class="bt-sprite" />
          <div class="bt-main">
            <strong>{{ pokeName(currentBoss.foeId, currentBoss.nameZh) }}</strong>
            <span class="pc-meta">
              {{ regionName(currentBoss.region) }} · {{ formatWeather(currentBoss.weather) }}
              <template v-if="currentBoss.kind === 'roam'"> · {{ t('游走', 'Roaming') }}</template>
              <template v-if="currentBoss.hasElite">
                · {{ t('精英', 'Elite') }} {{ compactBucketCost(currentBoss.elites?.['1']) }} → {{ compactBucketCost(currentBoss.elites?.['5']) }}
              </template>
            </span>
          </div>
          <span class="bt-caret">{{ bossListOpen ? t('收起列表 ▴', 'Hide List ▴') : tf('切换神兽（{n} 只）▾', 'Switch Boss ({n}) ▾', { n: filteredBosses.length }) }}</span>
        </button>

        <div class="picker-controls">
          <input
            v-model="searchQuery"
            type="search"
            class="pc-input picker-search"
            :placeholder="t('搜索神兽或队员名', 'Search boss or member')"
            :aria-label="t('搜索神兽或队员名', 'Search boss or member')"
          />

          <div class="pc-seg" role="group" :aria-label="t('按精英开放筛选', 'Filter by Elite Availability')">
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'all' }"
              @click="eliteFilter = 'all'"
            >
              {{ t('全部', 'All') }}
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'elite' }"
              @click="eliteFilter = 'elite'"
            >
              {{ t('含精英 I~V', 'Has Elite I–V') }}
            </button>
          </div>

          <div class="nav-btns">
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!prevBoss"
              @click="prevBoss && selectBoss(prevBoss.foeId)"
            >
              {{ t('上一只', 'Prev') }}
            </button>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!nextBoss"
              @click="nextBoss && selectBoss(nextBoss.foeId)"
            >
              {{ t('下一只', 'Next') }}
            </button>
          </div>
        </div>
      </div>

      <!-- 折叠展开的神兽选择网格 -->
      <div v-if="bossListOpen" class="boss-grid-drop">
        <div v-if="!filteredBosses.length" class="pc-empty">{{ t('没有匹配的神兽。', 'No matching bosses.') }}</div>
        <div v-else class="boss-grid">
          <button
            v-for="b in filteredBosses"
            :key="b.foeId"
            type="button"
            class="bg-item"
            :class="{ active: currentBoss?.foeId === b.foeId }"
            @click="selectBoss(b.foeId)"
          >
            <img :src="spriteUrl(b.foeId)" :alt="pokeName(b.foeId, b.nameZh)" width="40" height="40" class="bg-sprite" loading="lazy" />
            <div class="bg-info">
              <strong class="bg-name">{{ pokeName(b.foeId, b.nameZh) }}</strong>
              <span class="pc-meta">
                {{ regionName(b.region) }}
                <template v-if="b.hasElite">
                  · E1 {{ compactBucketCost(b.elites?.['1']) }}
                </template>
                <template v-else>· {{ t('仅普通', 'Normal Only') }}</template>
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- 当前神兽 6 档难度切换 + 最低配置 Top 10 -->
    <div v-if="currentBoss" class="pc-panel">
      <!-- 难度切换 6 格（普通 + 精英 I~V，直接展示各阶最低稳过配置） -->
      <div class="diff-tabs" role="tablist" :aria-label="t('切换挑战难度', 'Select Difficulty')">
        <button
          v-for="d in DIFF_META"
          :key="d.key"
          type="button"
          role="tab"
          :aria-selected="selectedDiff === d.key"
          :disabled="d.key !== '0' && !currentBoss.hasElite"
          class="diff-tab"
          :class="{ active: selectedDiff === d.key, disabled: d.key !== '0' && !currentBoss.hasElite }"
          @click="selectedDiff = d.key"
        >
          <span class="dt-name">{{ isEn ? d.en : d.zh }}</span>
          <span class="dt-tier">
            <template v-if="d.key === '0'">{{ t('全员裸 R0', 'All Bare R0') }}</template>
            <template v-else-if="currentBoss.hasElite">
              {{ compactBucketCost(currentBoss.elites?.[d.key]) }}
            </template>
            <template v-else>{{ t('无独立精英', 'No Separate Elite') }}</template>
          </span>
        </button>
      </div>

      <!-- 若为无独立精英的特殊形态提示 -->
      <div v-if="!currentBoss.hasElite && currentBoss.noEliteReason" class="no-elite-note">
        <span>{{ trNoEliteReason(currentBoss.noEliteReason) }}</span>
        <button type="button" class="pc-btn pc-btn-sm" @click="jumpToBaseBoss(currentBoss.foeId)">
          {{ t('查看本体精英 I~V →', 'View Base Forme Elite I–V →') }}
        </button>
      </div>

      <section v-if="firstClear" class="team-row">
        <h3>{{ t('首通优先 · 非闪配置', 'First clear · Non-Shiny squad') }}</h3>
        <p>{{ tf('实测 {wins}/{total} 胜（{rate}%）。单次胜率超过 1% 即列入首通推荐，区域开放时可重试。', '{wins}/{total} wins ({rate}%). First-clear recommendations require over 1% observed wins. Retry while the zone is open.', { wins: firstClear.wins, total: firstClear.trials, rate: firstClear.winRate }) }}</p>
        <TeamAvatarStrip :ids="firstClear.builds.map(member => member.id)" :names="firstClear.builds.map(member => pokeName(member.id))" :captions="firstClear.builds.map(firstClearCaption)" show-order />
      </section>
      <section v-else-if="standardFallback" class="team-row">
        <h3>{{ t('首通优先 · 已验证配置', 'First clear · Verified squad') }}</h3>
        <p>{{ tf('单次胜率 {rate}%。下方标注所用的闪光和口味。', 'Single-attempt win rate {rate}%. Shiny and Taste requirements are listed below.', { rate: standardFallback.winRate }) }}</p>
        <TeamAvatarStrip :ids="standardFallback.ids" :names="standardFallback.ids.map(id => pokeName(id))" :captions="standardFallback.monBuilds?.map(build => trCostStr(build.lbl))" show-order />
      </section>

      <!-- 当前难度详情头 -->
      <div v-if="currentBucket" class="boss-hero">
        <div class="bh-left">
          <button
            type="button"
            class="bh-sprite-link"
            :title="tf('点击打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: pokeName(currentBoss.foeId, currentBoss.nameZh) })"
            :aria-label="tf('查看 {name} 临时图鉴', 'View {name} quick Pokédex', { name: pokeName(currentBoss.foeId, currentBoss.nameZh) })"
            @click="openQuickDex(currentBoss.foeId)"
          >
            <img :src="spriteUrl(currentBoss.foeId)" :alt="pokeName(currentBoss.foeId, currentBoss.nameZh)" width="68" height="68" class="bh-sprite" />
            <span class="bh-dex-dot" aria-hidden="true">↗</span>
          </button>
          <div class="bh-meta">
            <div class="bh-title-row">
              <strong class="bh-name">{{ pokeName(currentBoss.foeId, currentBoss.nameZh) }}</strong>
              <span class="pc-badge" :class="selectedDiff === '0' ? 'pc-badge-ok' : 'pc-badge-purple'">
                {{ isEn ? DIFF_META.find((x) => x.key === selectedDiff)?.en : DIFF_META.find((x) => x.key === selectedDiff)?.zh }}
              </span>
              <span class="pc-tag">{{ isEn ? DIFF_META.find((x) => x.key === selectedDiff)?.rewardEn : DIFF_META.find((x) => x.key === selectedDiff)?.rewardZh }}</span>
              <button
                type="button"
                class="bh-dex-pill"
                :title="tf('打开 {name} 临时图鉴查看出现条件与种族值', 'Open {name} Pokédex for unlock rules & stats', { name: pokeName(currentBoss.foeId, currentBoss.nameZh) })"
                @click="openQuickDex(currentBoss.foeId)"
              >
                {{ t('图鉴 ↗', 'Dex ↗') }}
              </button>
            </div>
            <div class="pc-meta">
              {{ regionName(currentBoss.region) }} · {{ t('天气：', 'Weather: ') }}{{ formatWeather(currentBoss.weather) }}
              <template v-if="currentBoss.when"> · {{ currentBoss.when === 'day' ? t('白天', 'Day') : t('夜晚', 'Night') }}</template>
              <template v-if="currentBucket.bossHp"> · Boss HP {{ currentBucket.bossHp.toLocaleString() }}</template>
            </div>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ selectedDiff === '0' ? t('最低实测配置', 'Min Verified Build') : t('常规推荐配置', 'Standard build') }}</div>
            <div class="pc-kpi-val ok bh-cost-val">{{ trCostStr(currentBucket.minCostSummary || currentBucket.minTierLabel) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('Top 1 实测胜率', 'Top 1 Win Rate') }}</div>
            <div class="pc-kpi-val">{{ currentBucket.top10[0]?.winRate ?? '-' }}%</div>
          </div>
        </div>
      </div>

      <!-- Top 10 列表控制栏 -->
      <div v-if="currentBucket" class="list-toolbar">
        <div class="lt-left">
          <strong>{{ tf('常规推荐配队（{n}）', 'Standard squads ({n})', { n: displayedTeams.length }) }}</strong>
          <span class="pc-meta">
            {{
              selectedDiff === '0'
                ? t('不限传说 · 全员裸面板 R0 实测', 'Unlimited Legendaries · All Bare R0')
                : t('限 1 传说 + 5 非传说 · 逐只削减至最低培养，按整队成本排序', 'Max 1 Legendary + 5 Regular · Minimized investment sorted by team cost')
            }}
          </span>
        </div>

        <div class="lt-right">
          <label v-if="zeroLegendCount > 0" class="zero-leg-toggle">
            <input v-model="onlyZeroLegend" type="checkbox" />
            <span>{{ tf('仅看 0 传说（{n}）', '0-Legendary Only ({n})', { n: zeroLegendCount }) }}</span>
          </label>

          <div class="size-control">
            <span class="pc-meta">{{ t('图标', 'Size') }}</span>
            <div class="pc-seg" role="group" :aria-label="t('配队图标尺寸', 'Team icon size')">
              <button
                v-for="sz in ICON_SIZES"
                :key="sz.key"
                type="button"
                class="pc-seg-btn size-seg-btn"
                :class="{ active: teamIconSize === sz.key }"
                @click="teamIconSize = sz.key"
              >
                {{ isEn ? sz.en : sz.zh }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="currentBucket && selectedDiff !== '0'" class="build-legend">
        <div v-if="!isEn">
          每只下方标注该位实测最低要求：<strong>裸R0</strong> = 未开口味无闪 0 宝石 · <strong>辣/涩+10%~+20%</strong> = 按图鉴推荐口味开启（天然 <code>+10%</code> 起步，逐颗喂 <code>0~16</code> 颗单色方块至 <code>+20%</code>） · <strong>闪</strong> = 非传说异色（传说/幻兽锁非闪） · <strong>R1~R5</strong> = 宝石阶数
        </div>
        <div v-else>
          Minimum per-slot investment: <strong>Bare R0</strong> = neutral taste, non-Shiny, 0 gems · <strong>Spicy/Dry +10%–+20%</strong> = rolled primary Taste (starts at <code>+10%</code>, feed <code>0–16</code> matching cubes up to <code>+20%</code>) · <strong>Shiny</strong> = non-Legendary Shiny · <strong>R1–R5</strong> = Underground Gem Rank
        </div>
        <details class="taste-detail">
          <summary>{{ t('查看口味数值与「+10% / -20% 嫌弃 · 0~16 颗方块」完整对照说明', 'View full Taste scaling (+10% / -20% Disliked · 0–16 cubes)') }}</summary>
          <ul v-if="!isEn" class="taste-detail-list">
            <li><strong>默认口味方向</strong>：与图鉴「口味推荐」一致（辣 = 物攻、酸 = 物防、涩 = 特攻、苦 = 特防、甜 = 速度；不影响 HP）。</li>
            <li><strong>开启口味最低档（+10.0% / -20.0%）</strong>：使用彩虹能量方块开启口味时，固定抽 1 项天然喜欢（<code>+10.0%</code>，0 颗单色方块）与 1 项嫌弃（<code>-20.0%</code>）。表内所有带口味配置均按「喜欢主攻 + 嫌弃废攻 <code>-20.0%</code>」实算（物攻手嫌弃涩/特攻、特攻手嫌弃辣/物攻），零副作用。</li>
            <li><strong>同味起步逐颗递减表（0~16 颗封顶 +20.0%）</strong>：<code>0颗 +10.0%</code> · <code>1颗 +10.9%</code> · <code>2颗 +11.8%</code> · <code>3颗 +12.6%</code> · <code>4颗 +13.4%</code> · <code>5颗 +14.2%</code> · <code>6颗 +14.9%</code> · <code>7颗 +15.6%</code> · <code>8颗 +16.2%</code> · <code>9颗 +16.8%</code> · <code>10颗 +17.4%</code> · <code>11颗 +17.9%</code> · <code>12颗 +18.4%</code> · <code>13颗 +18.9%</code> · <code>14颗 +19.3%</code> · <code>15颗 +19.7%</code> · <code>16颗 +20.0%</code>。</li>
            <li><strong>改味起步与双味封顶</strong>：若初始天然喜欢抽到了别的属性、强行改喂主攻，需先喂 <code>10</code> 颗清零原味（此时主攻 <code>+10.9%</code>），共喂 <code>25</code> 颗封顶 <code>+20.0%</code>；最多同时保留 2 项正向加成，且两项之和永久 <code>≤ +20.0%</code>（混喂第 2 味会衰减第 1 味）。</li>
          </ul>
          <ul v-else class="taste-detail-list">
            <li><strong>Taste Mapping</strong>: Spicy = Atk, Sour = Def, Dry = SpA, Bitter = SpD, Sweet = Spe (HP is unaffected).</li>
            <li><strong>Opening Roll (+10.0% / -20.0%)</strong>: Rolling with a Rainbow Pokéblock grants 1 Favorite stat (<code>+10.0%</code>, 0 cubes) and 1 Disliked stat (<code>-20.0%</code>). Place Disliked on the unused attack stat for zero penalty.</li>
            <li><strong>Matching Cube Scaling (0–16 cubes to +20.0%)</strong>: <code>0: +10.0%</code> · <code>1: +10.9%</code> · <code>2: +11.8%</code> · <code>4: +13.4%</code> · <code>6: +14.9%</code> · <code>8: +16.2%</code> · <code>10: +17.4%</code> · <code>12: +18.4%</code> · <code>14: +19.3%</code> · <code>16: +20.0%</code>.</li>
            <li><strong>Switching & Dual-Taste Cap</strong>: Switching from a different natural Favorite takes <code>10</code> cubes to reach <code>+10.9%</code> and <code>25</code> cubes total for <code>+20.0%</code>. Total positive bonus across up to 2 tastes is capped at <code>+20.0%</code>.</li>
          </ul>
        </details>
      </div>

      <!-- Top 10 配队卡片 -->
      <div v-if="displayedTeams.length" class="teams-list">
        <div v-for="tm in displayedTeams" :key="`${selectedDiff}-${tm.rank}-${tm.ids.join('-')}`" class="team-row">
          <div class="tr-head">
            <div class="tr-meta">
              <span class="tr-rank">#{{ tm.rank }}</span>
              <span class="pc-badge" :class="costBadgeClass(tm)">{{ trCostStr(tm.costSummary || tm.tierLabel) }}</span>
              <span class="pc-badge" :class="tm.winRate >= 90 ? 'pc-badge-ok' : tm.winRate >= 80 ? 'pc-badge-warn' : 'pc-badge-danger'">
                {{ tf('胜率 {r}%', 'Win {r}%', { r: tm.winRate }) }}
              </span>
              <span v-if="tm.isZeroLegend" class="pc-tag">{{ t('纯非传说', '0-Legend') }}</span>
              <span class="pc-meta">{{ tf('均倒 {k} · {n} 回合', 'Avg KO {k} · {n} turns', { k: tm.avgKo, n: tm.avgTurns }) }}</span>
            </div>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              @click="copyTeam(`${currentBoss.foeId}-${selectedDiff}-${tm.rank}`, tm)"
            >
              {{ copiedKey === `${currentBoss.foeId}-${selectedDiff}-${tm.rank}` ? t('已复制', 'Copied') : t('复制', 'Copy') }}
            </button>
          </div>

          <TeamAvatarStrip
            :ids="tm.ids"
            :names="tm.ids.map((id, i) => pokeName(id, tm.namesZh[i]))"
            :captions="tm.monBuilds?.map((b) => trCostStr(b.lbl))"
            :highlights="tm.monBuilds?.map((b) => b.r > 0 || b.s === 1)"
            show-order
          />
        </div>
      </div>
    </div>

    <!-- 折叠保留：普通难度单队通刷参考 -->
    <details class="pc-details">
      <summary>{{ t('普通难度单队通刷参考（城都三圣兽 / 全 8 游走 / 60 神兽通用）', 'Normal Difficulty Single-Team Sweep Reference (Beasts / 8 Roamers / All 60)') }}</summary>
      <div class="univ-stack">
        <div v-for="grp in UNIVERSAL_GROUPS" :key="grp.key" class="univ-group">
          <div class="univ-title">{{ grp.title }}</div>
          <div class="teams-list">
            <div v-for="u in (universal[grp.key] || []).slice(0, 3)" :key="`${grp.key}-${u.rank}`" class="team-row">
              <div class="tr-head">
                <div class="tr-meta">
                  <span class="tr-rank">#{{ u.rank }}</span>
                  <span class="pc-badge pc-badge-ok">{{ tf('最低 {m}% · 均 {a}%', 'Min {m}% · Avg {a}%', { m: u.minWinRate, a: u.avgWinRate }) }}</span>
                  <span class="pc-meta">{{ tf('满分 {p}/{tot} · 均倒 {k}', '100% {p}/{tot} · Avg KO {k}', { p: u.perfectCount, tot: u.bossCount, k: u.avgKo }) }}</span>
                </div>
              </div>
              <TeamAvatarStrip :ids="u.ids" :names="u.ids.map((id: number, i: number) => pokeName(id, u.namesZh[i]))" show-order />
            </div>
          </div>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.picker-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
}

.boss-trigger {
  flex: 1 1 320px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s ease;
}

.boss-trigger:hover {
  border-color: var(--vp-c-brand-1);
}

.bt-sprite {
  width: 44px;
  height: 44px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.bt-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.bt-caret {
  margin-left: auto;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-brand-1);
  white-space: nowrap;
}

.picker-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.picker-search {
  width: 175px;
}

.nav-btns {
  display: inline-flex;
  gap: 6px;
}

.boss-grid-drop {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--pc-border);
  max-height: 360px;
  overflow-y: auto;
}

.boss-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
}

.bg-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.bg-item:hover {
  border-color: var(--vp-c-brand-1);
}

.bg-item.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.bg-sprite {
  width: 38px;
  height: 38px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.bg-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.bg-name {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.diff-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

@media (max-width: 820px) {
  .diff-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .diff-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.diff-tab {
  padding: 9px 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.diff-tab:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
}

.diff-tab.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.diff-tab.disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.dt-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  line-height: 1.2;
}

.dt-tier {
  font-size: 11.5px;
  opacity: 0.85;
  white-space: nowrap;
}

.no-elite-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.boss-hero {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  margin-bottom: 14px;
}

.bh-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bh-sprite {
  width: 64px;
  height: 64px;
  object-fit: contain;
  image-rendering: pixelated;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
  flex-shrink: 0;
}

.bh-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.bh-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.bh-name {
  font-size: var(--pc-fs-xl);
  color: var(--vp-c-text-1);
}

.bh-cost-val {
  font-size: var(--pc-fs-md);
  line-height: 1.35;
}

.build-legend {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
  padding: 6px 10px;
  margin-bottom: 10px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg);
  border: 1px dashed var(--pc-border);
}

.build-legend strong {
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.taste-detail {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--pc-border);
}

.taste-detail summary {
  cursor: pointer;
  color: var(--vp-c-brand-1);
  font-weight: 600;
  user-select: none;
}

.taste-detail-list {
  margin: 6px 0 2px;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--vp-c-text-2);
}

.taste-detail-list code {
  font-size: 11.5px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--vp-c-bg-soft);
}

.list-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 10px;
}

.lt-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.lt-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.zero-leg-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-2);
  cursor: pointer;
}

.size-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.size-seg-btn {
  padding: 2px 9px;
  font-size: var(--pc-fs-xs);
}

.teams-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.team-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  min-width: 0;
  overflow: hidden;
}

.tr-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.tr-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.tr-rank {
  font-weight: 800;
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
  min-width: 28px;
  font-variant-numeric: tabular-nums;
}

.univ-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.univ-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.univ-title {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.bh-sprite-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: var(--pc-r-md);
  cursor: pointer;
  text-decoration: none !important;
  flex-shrink: 0;
  transition: box-shadow 0.14s ease, transform 0.14s ease;
}

.bh-sprite-link:hover {
  transform: translateY(-1px);
  box-shadow: 0 0 0 2px var(--vp-c-brand-1);
}

.bh-dex-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  color: var(--pc-muted);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.bh-sprite-link:hover .bh-dex-dot {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.bh-dex-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  cursor: pointer;
  text-decoration: none !important;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.bh-dex-pill:hover {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}
</style>
