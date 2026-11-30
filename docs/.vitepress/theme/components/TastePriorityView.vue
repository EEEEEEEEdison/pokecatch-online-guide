<script setup lang="ts">
import { computed, ref } from 'vue';
import tasteData from '../../data/taste-priority.json';
import PokemonSlot from './PokemonSlot.vue';

interface TasteItem {
  rank: number;
  poolRank?: number;
  tier: 'S' | 'A' | 'B';
  score: number;
  id: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  flavorKey?: 'atk' | 'spa';
  flavorMain: string;
  flavorHate: string;
  role: string;
  targetTier: string;
  needFull: boolean;
  scenes: string[];
  metrics: {
    eliteTasted: number;
    blocHits: number;
    ugThemes: number;
    candyFactory: boolean;
  };
}

const data = tasteData as unknown as {
  rules: { summary: string; stepsNote: string };
  legendTop: TasteItem[];
  nonLegendTop: TasteItem[];
};

const activeTab = ref<'legend' | 'nonLegend'>('legend');
const flavorFilter = ref<'all' | 'atk' | 'spa'>('all');

const displayedList = computed<TasteItem[]>(() => {
  const src = activeTab.value === 'legend' ? data.legendTop : data.nonLegendTop;
  if (flavorFilter.value === 'all') return src;
  return src.filter((x) =>
    flavorFilter.value === 'atk' ? x.flavorMain.startsWith('辣') : x.flavorMain.startsWith('涩')
  );
});

function shortName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

function displayRank(item: TasteItem) {
  if (flavorFilter.value !== 'all' && item.poolRank) return item.poolRank;
  return item.rank;
}

function tierBadgeClass(tier: string) {
  if (tier === 'S') return 'pc-badge-ok';
  if (tier === 'A') return 'pc-badge-purple';
  return 'pc-badge-neutral';
}
</script>

<template>
  <div class="tp-wrap">
    <!-- 规则与颗粒成本总览 -->
    <div class="pc-panel">
      <div class="tp-intro">
        <p class="tp-summary">{{ data.rules.summary }}</p>
        <p class="pc-meta">{{ data.rules.stepsNote }}</p>
      </div>

      <div class="tp-curve-bar">
        <span><strong>彩虹方块开味</strong>：天然喜欢 +10.0% / 嫌弃废攻 -20.0%（0 颗单色）</span>
        <span>·</span>
        <span><strong>喂 6 颗</strong>：+14.9%</span>
        <span>·</span>
        <span><strong>喂 11 颗</strong>：+17.9%</span>
        <span>·</span>
        <span><strong>喂满 16 颗</strong>：+20.0% 封顶（正向合计 ≤ +20%）</span>
      </div>
    </div>

    <!-- 榜切换与主攻口味筛选 -->
    <div class="pc-panel">
      <div class="tp-toolbar">
        <div class="pc-seg" role="tablist" aria-label="切换传说或非传说口味优先榜">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'legend'"
            class="pc-seg-btn"
            :class="{ active: activeTab === 'legend' }"
            @click="activeTab = 'legend'"
          >
            传说 / 幻兽 Top {{ data.legendTop.length }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'nonLegend'"
            class="pc-seg-btn"
            :class="{ active: activeTab === 'nonLegend' }"
            @click="activeTab = 'nonLegend'"
          >
            非传说 Top {{ data.nonLegendTop.length }}
          </button>
        </div>

        <div class="pc-seg" role="group" aria-label="按推荐口味筛选">
          <button type="button" class="pc-seg-btn" :class="{ active: flavorFilter === 'all' }" @click="flavorFilter = 'all'">
            全部口味
          </button>
          <button type="button" class="pc-seg-btn" :class="{ active: flavorFilter === 'atk' }" @click="flavorFilter = 'atk'">
            红方块 · 辣（物攻）
          </button>
          <button type="button" class="pc-seg-btn" :class="{ active: flavorFilter === 'spa' }" @click="flavorFilter = 'spa'">
            蓝方块 · 涩（特攻）
          </button>
        </div>
      </div>

      <div class="tp-list">
        <div v-for="item in displayedList" :key="`${activeTab}-${item.id}`" class="tp-row">
          <div class="tp-left">
            <span class="tp-rank">#{{ displayRank(item) }}</span>
            <span class="pc-badge" :class="tierBadgeClass(item.tier)">{{ item.tier }}</span>
            <PokemonSlot
              :id="item.id"
              :name="shortName(item.nameZh)"
              :sub-text="item.typesZh.join(' / ')"
              variant="inline"
            />
          </div>

          <div class="tp-mid">
            <div class="tp-flavor-line">
              <span class="pc-badge" :class="item.flavorMain.startsWith('辣') ? 'pc-badge-warn' : 'pc-badge-purple'">
                首选 {{ item.flavorMain }}<template v-if="flavorFilter === 'all' && item.poolRank"> · {{ item.flavorMain.startsWith('辣') ? '红池' : '蓝池' }} #{{ item.poolRank }}</template>
              </span>
              <span class="pc-tag">嫌弃 {{ item.flavorHate }}</span>
              <strong class="tp-target" :class="{ full: item.needFull }">{{ item.targetTier }}</strong>
            </div>
            <div class="tp-scenes">
              <span v-for="sc in item.scenes" :key="sc" class="pc-tag">{{ sc }}</span>
            </div>
          </div>

          <div class="tp-score-col">
            <div class="tp-score-val">{{ item.score }}</div>
            <div class="pc-meta">综合分</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tp-intro {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}

.tp-summary {
  margin: 0;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  line-height: 1.55;
}

.tp-curve-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  padding: 8px 12px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg);
  border: 1px dashed var(--pc-border);
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.tp-curve-bar strong {
  color: var(--vp-c-text-1);
}

.tp-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.tp-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tp-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 10px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.tp-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 220px;
  flex: 0 0 230px;
}

.tp-rank {
  font-weight: 800;
  font-size: var(--pc-fs-md);
  min-width: 28px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.tp-mid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 320px;
  min-width: 0;
}

.tp-flavor-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.tp-target {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-2);
}

.tp-target.full {
  color: var(--pc-ok);
}

.tp-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tp-score-col {
  margin-left: auto;
  text-align: right;
  min-width: 48px;
}

.tp-score-val {
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}
</style>
