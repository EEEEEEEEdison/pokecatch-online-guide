<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import challengesData from '../../data/legend-challenges.json';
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

const WEATHER_ZH: Record<string, string> = {
  clear: '晴朗',
  sun: '大晴天',
  rain: '下雨',
  storm: '雷暴',
  snow: '下雪',
  sand: '沙暴',
  fog: '浓雾',
  breeze: '微风',
  gale: '强风',
  ash: '火山灰'
};

const REGIONS: { key: PokedexRegionKey; zh: string }[] = [
  { key: 'all', zh: '全部' },
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const ICON_SIZES: { key: TeamIconSizeKey; label: string }[] = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' }
];

type DiffKey = '0' | '1' | '2' | '3' | '4' | '5';

const DIFF_META: { key: DiffKey; label: string; reward: string }[] = [
  { key: '0', label: '普通', reward: '捕获本体 · 不限传说' },
  { key: '1', label: '精英 I', reward: '宝石奖励 · 限 1 传说' },
  { key: '2', label: '精英 II', reward: '宝石奖励 · 限 1 传说' },
  { key: '3', label: '精英 III', reward: '专属边框 · 限 1 传说' },
  { key: '4', label: '精英 IV', reward: '宝石奖励 · 限 1 传说' },
  { key: '5', label: '精英 V', reward: '终极边框 · 限 1 传说' }
];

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
      const hitName = b.nameZh.toLowerCase().includes(q) || String(b.foeId).includes(q);
      const hitReg = b.regionZh.toLowerCase().includes(q);
      const hitTeam =
        b.normal.top10.some((t) => t.namesZh.some((n) => n.toLowerCase().includes(q))) ||
        Object.values(b.elites || {}).some((eb) =>
          eb.top10.some((t) => t.namesZh.some((n) => n.toLowerCase().includes(q)))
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

function formatWeatherZh(w?: string) {
  if (!w) return '晴朗';
  if (WEATHER_ZH[w]) return WEATHER_ZH[w];
  const m = w.match(/^([a-z]+)(\(.*\))$/i);
  if (m && WEATHER_ZH[m[1].toLowerCase()]) {
    return `${WEATHER_ZH[m[1].toLowerCase()]}${m[2]}`;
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
    if (ranks === 0 && shinies === 0 && opened === 0) return '全员裸 R0';
    if (ranks > 0) return shinies > 0 ? `共${ranks}阶·${shinies}闪` : `共${ranks}阶·0闪`;
    if (shinies > 0) return blocs > 0 ? `0阶·${shinies}闪·${blocs}颗` : opened > 0 ? `0阶·${shinies}闪·天然味` : `0阶·${shinies}闪`;
    if (blocs === 0) return `0阶·${opened}天然味`;
    return `0阶·${opened}味(${blocs}颗)`;
  }
  return (bucket.minTierLabel || '-').replace('闪+满口味 ', '闪味');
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
  const bossName = currentBoss.value?.nameZh || '';
  const diffLabel = DIFF_META.find((d) => d.key === selectedDiff.value)?.label || '';
  const summary = team.costSummary || team.tierLabel;
  const members = team.namesZh
    .map((n, i) => (team.monBuilds?.[i] ? `${n}(${team.monBuilds[i].lbl})` : n))
    .join(' / ');
  const text = `${bossName}（${diffLabel} · ${summary} · 胜率 ${team.winRate}%）：${members}`;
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

const UNIVERSAL_GROUPS = [
  { key: 'johtoRoamTop5', title: '城都三圣兽通刷（雷公 / 炎帝 / 水君）' },
  { key: 'allRoamTop5', title: '全 8 只游走神兽单队通刷' },
  { key: 'allRoamNonLegendTop3', title: '纯非传说通刷全 8 只游走神兽' },
  { key: 'universal60Top5', title: '全 60 神兽普通难度单队通刷参考' }
];
</script>

<template>
  <div class="lc-wrap">
    <!-- 移动端地区切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="按地区筛选神兽" style="margin-bottom: 12px;">
      <button
        v-for="r in REGIONS"
        :key="r.key"
        type="button"
        role="tab"
        :aria-selected="regionFilter === r.key"
        class="pc-tab"
        :class="{ active: regionFilter === r.key }"
        @click="regionFilter = r.key"
      >
        {{ r.zh }}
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
          <img :src="spriteUrl(currentBoss.foeId)" :alt="currentBoss.nameZh" width="44" height="44" class="bt-sprite" />
          <div class="bt-main">
            <strong>{{ currentBoss.nameZh }}</strong>
            <span class="pc-meta">
              {{ currentBoss.regionZh }} · {{ formatWeatherZh(currentBoss.weather) }}
              <template v-if="currentBoss.kind === 'roam'"> · 游走</template>
              <template v-if="currentBoss.hasElite">
                · 精英 {{ compactBucketCost(currentBoss.elites?.['1']) }} → {{ compactBucketCost(currentBoss.elites?.['5']) }}
              </template>
            </span>
          </div>
          <span class="bt-caret">{{ bossListOpen ? '收起列表 ▴' : `切换神兽（${filteredBosses.length} 只）▾` }}</span>
        </button>

        <div class="picker-controls">
          <input
            v-model="searchQuery"
            type="search"
            class="pc-input picker-search"
            placeholder="搜索神兽或队员名"
            aria-label="搜索神兽或队员名"
          />

          <div class="pc-seg" role="group" aria-label="按精英开放筛选">
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'all' }"
              @click="eliteFilter = 'all'"
            >
              全部
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'elite' }"
              @click="eliteFilter = 'elite'"
            >
              含精英 I~V
            </button>
          </div>

          <div class="nav-btns">
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!prevBoss"
              @click="prevBoss && selectBoss(prevBoss.foeId)"
            >
              上一只
            </button>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!nextBoss"
              @click="nextBoss && selectBoss(nextBoss.foeId)"
            >
              下一只
            </button>
          </div>
        </div>
      </div>

      <!-- 折叠展开的神兽选择网格 -->
      <div v-if="bossListOpen" class="boss-grid-drop">
        <div v-if="!filteredBosses.length" class="pc-empty">没有匹配的神兽。</div>
        <div v-else class="boss-grid">
          <button
            v-for="b in filteredBosses"
            :key="b.foeId"
            type="button"
            class="bg-item"
            :class="{ active: currentBoss?.foeId === b.foeId }"
            @click="selectBoss(b.foeId)"
          >
            <img :src="spriteUrl(b.foeId)" :alt="b.nameZh" width="40" height="40" class="bg-sprite" loading="lazy" />
            <div class="bg-info">
              <strong class="bg-name">{{ b.nameZh }}</strong>
              <span class="pc-meta">
                {{ b.regionZh }}
                <template v-if="b.hasElite">
                  · E1 {{ compactBucketCost(b.elites?.['1']) }}
                </template>
                <template v-else>· 仅普通</template>
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- 当前神兽 6 档难度切换 + 最低配置 Top 10 -->
    <div v-if="currentBoss" class="pc-panel">
      <!-- 难度切换 6 格（普通 + 精英 I~V，直接展示各阶最低稳过配置） -->
      <div class="diff-tabs" role="tablist" aria-label="切换挑战难度">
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
          <span class="dt-name">{{ d.label }}</span>
          <span class="dt-tier">
            <template v-if="d.key === '0'">全员裸 R0</template>
            <template v-else-if="currentBoss.hasElite">
              {{ compactBucketCost(currentBoss.elites?.[d.key]) }}
            </template>
            <template v-else>无独立精英</template>
          </span>
        </button>
      </div>

      <!-- 若为无独立精英的特殊形态提示 -->
      <div v-if="!currentBoss.hasElite && currentBoss.noEliteReason" class="no-elite-note">
        <span>{{ currentBoss.noEliteReason }}</span>
        <button type="button" class="pc-btn pc-btn-sm" @click="jumpToBaseBoss(currentBoss.foeId)">
          查看本体精英 I~V →
        </button>
      </div>

      <!-- 当前难度详情头 -->
      <div v-if="currentBucket" class="boss-hero">
        <div class="bh-left">
          <button
            type="button"
            class="bh-sprite-link"
            :title="`点击打开 ${currentBoss.nameZh} 临时图鉴`"
            :aria-label="`查看 ${currentBoss.nameZh} 临时图鉴`"
            @click="openQuickDex(currentBoss.foeId)"
          >
            <img :src="spriteUrl(currentBoss.foeId)" :alt="currentBoss.nameZh" width="68" height="68" class="bh-sprite" />
            <span class="bh-dex-dot" aria-hidden="true">↗</span>
          </button>
          <div class="bh-meta">
            <div class="bh-title-row">
              <strong class="bh-name">{{ currentBoss.nameZh }}</strong>
              <span class="pc-badge" :class="selectedDiff === '0' ? 'pc-badge-ok' : 'pc-badge-purple'">
                {{ DIFF_META.find((x) => x.key === selectedDiff)?.label }}
              </span>
              <span class="pc-tag">{{ DIFF_META.find((x) => x.key === selectedDiff)?.reward }}</span>
              <button
                type="button"
                class="bh-dex-pill"
                :title="`打开 ${currentBoss.nameZh} 临时图鉴查看出现条件与种族值`"
                @click="openQuickDex(currentBoss.foeId)"
              >
                图鉴 ↗
              </button>
            </div>
            <div class="pc-meta">
              {{ currentBoss.regionZh }} · 天气：{{ formatWeatherZh(currentBoss.weather) }}
              <template v-if="currentBoss.when"> · {{ currentBoss.when === 'day' ? '白天' : '夜晚' }}</template>
              <template v-if="currentBucket.bossHp"> · Boss HP {{ currentBucket.bossHp.toLocaleString() }}</template>
            </div>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">最低实测配置</div>
            <div class="pc-kpi-val ok bh-cost-val">{{ currentBucket.minCostSummary || currentBucket.minTierLabel }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">Top 1 实测胜率</div>
            <div class="pc-kpi-val">{{ currentBucket.top10[0]?.winRate ?? '-' }}%</div>
          </div>
        </div>
      </div>

      <!-- Top 10 列表控制栏 -->
      <div v-if="currentBucket" class="list-toolbar">
        <div class="lt-left">
          <strong>最低配置 Top {{ displayedTeams.length }} 配队</strong>
          <span class="pc-meta">
            {{ selectedDiff === '0' ? '不限传说 · 全员裸面板 R0 实测' : '限 1 传说 + 5 非传说 · 逐只削减至最低培养，按整队成本排序' }}
          </span>
        </div>

        <div class="lt-right">
          <label v-if="zeroLegendCount > 0" class="zero-leg-toggle">
            <input v-model="onlyZeroLegend" type="checkbox" />
            <span>仅看 0 传说（{{ zeroLegendCount }}）</span>
          </label>

          <div class="size-control">
            <span class="pc-meta">图标</span>
            <div class="pc-seg" role="group" aria-label="配队图标尺寸">
              <button
                v-for="sz in ICON_SIZES"
                :key="sz.key"
                type="button"
                class="pc-seg-btn size-seg-btn"
                :class="{ active: teamIconSize === sz.key }"
                @click="teamIconSize = sz.key"
              >
                {{ sz.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="currentBucket && selectedDiff !== '0'" class="build-legend">
        <div>
          每只下方标注该位实测最低要求：<strong>裸R0</strong> = 未开口味无闪 0 宝石 · <strong>辣/涩+10%~+20%</strong> = 按图鉴推荐口味开启（天然 <code>+10%</code> 起步，逐颗喂 <code>0~16</code> 颗单色方块至 <code>+20%</code>） · <strong>闪</strong> = 非传说异色（传说/幻兽锁非闪） · <strong>R1~R5</strong> = 宝石阶数
        </div>
        <details class="taste-detail">
          <summary>查看口味数值与「+10% / -20% 嫌弃 · 0~16 颗方块」完整对照说明</summary>
          <ul class="taste-detail-list">
            <li><strong>默认口味方向</strong>：与图鉴「口味推荐」一致（辣 = 物攻、酸 = 物防、涩 = 特攻、苦 = 特防、甜 = 速度；不影响 HP）。</li>
            <li><strong>开启口味最低档（+10.0% / -20.0%）</strong>：使用彩虹能量方块开启口味时，固定抽 1 项天然喜欢（<code>+10.0%</code>，0 颗单色方块）与 1 项嫌弃（<code>-20.0%</code>）。表内所有带口味配置均按「喜欢主攻 + 嫌弃废攻 <code>-20.0%</code>」实算（物攻手嫌弃涩/特攻、特攻手嫌弃辣/物攻），零副作用。</li>
            <li><strong>同味起步逐颗递减表（0~16 颗封顶 +20.0%）</strong>：<code>0颗 +10.0%</code> · <code>1颗 +10.9%</code> · <code>2颗 +11.8%</code> · <code>3颗 +12.6%</code> · <code>4颗 +13.4%</code> · <code>5颗 +14.2%</code> · <code>6颗 +14.9%</code> · <code>7颗 +15.6%</code> · <code>8颗 +16.2%</code> · <code>9颗 +16.8%</code> · <code>10颗 +17.4%</code> · <code>11颗 +17.9%</code> · <code>12颗 +18.4%</code> · <code>13颗 +18.9%</code> · <code>14颗 +19.3%</code> · <code>15颗 +19.7%</code> · <code>16颗 +20.0%</code>。</li>
            <li><strong>改味起步与双味封顶</strong>：若初始天然喜欢抽到了别的属性、强行改喂主攻，需先喂 <code>10</code> 颗清零原味（此时主攻 <code>+10.9%</code>），共喂 <code>25</code> 颗封顶 <code>+20.0%</code>；最多同时保留 2 项正向加成，且两项之和永久 <code>≤ +20.0%</code>（混喂第 2 味会衰减第 1 味）。</li>
          </ul>
        </details>
      </div>

      <!-- Top 10 配队卡片 -->
      <div v-if="displayedTeams.length" class="teams-list">
        <div v-for="t in displayedTeams" :key="`${selectedDiff}-${t.rank}-${t.ids.join('-')}`" class="team-row">
          <div class="tr-head">
            <div class="tr-meta">
              <span class="tr-rank">#{{ t.rank }}</span>
              <span class="pc-badge" :class="costBadgeClass(t)">{{ t.costSummary || t.tierLabel }}</span>
              <span class="pc-badge" :class="t.winRate >= 90 ? 'pc-badge-ok' : t.winRate >= 80 ? 'pc-badge-warn' : 'pc-badge-danger'">
                胜率 {{ t.winRate }}%
              </span>
              <span v-if="t.isZeroLegend" class="pc-tag">纯非传说</span>
              <span class="pc-meta">均倒 {{ t.avgKo }} · {{ t.avgTurns }} 回合</span>
            </div>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              @click="copyTeam(`${currentBoss.foeId}-${selectedDiff}-${t.rank}`, t)"
            >
              {{ copiedKey === `${currentBoss.foeId}-${selectedDiff}-${t.rank}` ? '已复制' : '复制' }}
            </button>
          </div>

          <TeamAvatarStrip
            :ids="t.ids"
            :names="t.namesZh"
            :captions="t.monBuilds?.map((b) => b.lbl)"
            :highlights="t.monBuilds?.map((b) => b.r > 0 || b.s === 1)"
            show-order
          />
        </div>
      </div>
    </div>

    <!-- 折叠保留：普通难度单队通刷参考 -->
    <details class="pc-details">
      <summary>普通难度单队通刷参考（城都三圣兽 / 全 8 游走 / 60 神兽通用）</summary>
      <div class="univ-stack">
        <div v-for="grp in UNIVERSAL_GROUPS" :key="grp.key" class="univ-group">
          <div class="univ-title">{{ grp.title }}</div>
          <div class="teams-list">
            <div v-for="u in (universal[grp.key] || []).slice(0, 3)" :key="`${grp.key}-${u.rank}`" class="team-row">
              <div class="tr-head">
                <div class="tr-meta">
                  <span class="tr-rank">#{{ u.rank }}</span>
                  <span class="pc-badge pc-badge-ok">最低 {{ u.minWinRate }}% · 均 {{ u.avgWinRate }}%</span>
                  <span class="pc-meta">满分 {{ u.perfectCount }}/{{ u.bossCount }} · 均倒 {{ u.avgKo }}</span>
                </div>
              </div>
              <TeamAvatarStrip :ids="u.ids" :names="u.namesZh" show-order />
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
