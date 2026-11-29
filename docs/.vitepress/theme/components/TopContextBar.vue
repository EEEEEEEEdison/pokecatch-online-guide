<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, withBase } from 'vitepress';
import chaptersData from '../../data/chapters.json';
import {
  farmingTab,
  legendaryView,
  pokedexRegion,
  priorityTier,
  progressionRegion,
  typeCategory,
  type PokedexRegionKey,
  type RegionKey
} from '../utils/pageContext';

const route = useRoute();

const REGIONS: { key: RegionKey; zh: string }[] = [
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const DEX_REGIONS: { key: PokedexRegionKey; zh: string }[] = [
  { key: 'all', zh: '全部' },
  ...REGIONS
];

const regionCounts = computed(() => {
  const counts: Record<string, number> = {};
  const list = (chaptersData as { chapters?: { region: string }[] }).chapters || [];
  for (const ch of list) counts[ch.region] = (counts[ch.region] || 0) + 1;
  return counts;
});

const path = computed(() => route.path.replace(/\.html$/, ''));

const pageKind = computed(() => {
  const p = path.value;
  if (p.endsWith('/guide/progression-teams')) return 'progression';
  if (p.endsWith('/guide/farming')) return 'farming';
  if (p.endsWith('/guide/legendary-route')) return 'legendary';
  if (
    p.endsWith('/guide/shiny-priority') ||
    p.endsWith('/guide/rank-priority') ||
    p.endsWith('/guide/shiny-rank-priority')
  ) {
    return 'priority';
  }
  if (p.endsWith('/guide/type-tier-list')) return 'type-tier';
  if (p.endsWith('/reference/pokedex')) return 'pokedex';
  if (p === '/' || p.endsWith('/pokecatch-online-guide') || p.endsWith('/pokecatch-online-guide/')) {
    return 'home';
  }
  return 'other';
});
</script>

<template>
  <div v-if="pageKind !== 'other'" class="top-ctx-bar" aria-label="当前页面快捷切换">
    <!-- 首页：展示 3 个一级分类直达 -->
    <template v-if="pageKind === 'home'">
      <a class="ctx-link" :href="withBase('/guide/progression-teams')">阵容配队</a>
      <a class="ctx-link" :href="withBase('/guide/shiny-priority')">优先养成</a>
      <a class="ctx-link" :href="withBase('/guide/type-tier-list')">数据资料</a>
    </template>

    <!-- 地区开荒：顶栏切换 5 大地区 -->
    <template v-else-if="pageKind === 'progression'">
      <div class="ctx-group" role="tablist" aria-label="切换冒险地区">
        <button
          v-for="r in REGIONS"
          :key="r.key"
          type="button"
          role="tab"
          :aria-selected="progressionRegion === r.key"
          class="ctx-btn"
          :class="{ active: progressionRegion === r.key }"
          @click="progressionRegion = r.key"
        >
          <span>{{ r.zh }}</span>
          <span class="ctx-cnt">{{ regionCounts[r.key] || 0 }}</span>
        </button>
      </div>
    </template>

    <!-- 挂机资源：顶栏切换 3 大模块 -->
    <template v-else-if="pageKind === 'farming'">
      <div class="ctx-group" role="tablist" aria-label="切换挂机资源板块">
        <button
          type="button"
          role="tab"
          :aria-selected="farmingTab === 'xby'"
          class="ctx-btn"
          :class="{ active: farmingTab === 'xby' }"
          @click="farmingTab = 'xby'"
        >
          X 带 Y 总表
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="farmingTab === 'pureMoney'"
          class="ctx-btn"
          :class="{ active: farmingTab === 'pureMoney' }"
          @click="farmingTab = 'pureMoney'"
        >
          6 人纯刷钱
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="farmingTab === 'candy'"
          class="ctx-btn"
          :class="{ active: farmingTab === 'candy' }"
          @click="farmingTab = 'candy'"
        >
          糖果工厂
        </button>
      </div>
    </template>

    <!-- 从零神兽：顶栏切换滚雪球路线 / 单 Boss 速查 -->
    <template v-else-if="pageKind === 'legendary'">
      <div class="ctx-group" role="tablist" aria-label="切换神兽路线视图">
        <button
          type="button"
          role="tab"
          :aria-selected="legendaryView === 'snowball'"
          class="ctx-btn"
          :class="{ active: legendaryView === 'snowball' }"
          @click="legendaryView = 'snowball'"
        >
          14 波滚雪球路线
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="legendaryView === 'lookup'"
          class="ctx-btn"
          :class="{ active: legendaryView === 'lookup' }"
          @click="legendaryView = 'lookup'"
        >
          单 Boss Top 10 速查
        </button>
      </div>
    </template>

    <!-- 异色推荐 / 进阶优先：顶栏梯度快筛 -->
    <template v-else-if="pageKind === 'priority'">
      <div class="ctx-group" role="group" aria-label="按梯度快速筛选">
        <button
          v-for="t in (['all', 'T0', 'T1', 'T2'] as const)"
          :key="t"
          type="button"
          class="ctx-btn"
          :class="{ active: priorityTier === t }"
          @click="priorityTier = t"
        >
          {{ t === 'all' ? '全部梯度' : t }}
        </button>
      </div>
    </template>

    <!-- 属性强度：顶栏常规/传说快筛 -->
    <template v-else-if="pageKind === 'type-tier'">
      <div class="ctx-group" role="group" aria-label="按常规或传说筛选">
        <button
          type="button"
          class="ctx-btn"
          :class="{ active: typeCategory === 'all' }"
          @click="typeCategory = 'all'"
        >
          全部
        </button>
        <button
          type="button"
          class="ctx-btn"
          :class="{ active: typeCategory === 'regular' }"
          @click="typeCategory = 'regular'"
        >
          仅常规
        </button>
        <button
          type="button"
          class="ctx-btn"
          :class="{ active: typeCategory === 'legend' }"
          @click="typeCategory = 'legend'"
        >
          仅传说 / 幻兽
        </button>
      </div>
    </template>

    <!-- 图鉴大全：顶栏按地区快速切换 -->
    <template v-else-if="pageKind === 'pokedex'">
      <div class="ctx-group" role="tablist" aria-label="按地区筛选图鉴">
        <button
          v-for="r in DEX_REGIONS"
          :key="r.key"
          type="button"
          role="tab"
          :aria-selected="pokedexRegion === r.key"
          class="ctx-btn"
          :class="{ active: pokedexRegion === r.key }"
          @click="pokedexRegion = r.key"
        >
          {{ r.zh }}
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.top-ctx-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-right: 12px;
}

.ctx-link {
  padding: 5px 12px;
  border-radius: var(--pc-r-md);
  font-size: var(--pc-fs-md);
  font-weight: 600;
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition: color 0.14s ease, background-color 0.14s ease;
}

.ctx-link:hover {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-bg-soft);
}

.ctx-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
}

.ctx-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--pc-muted);
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.ctx-btn:hover:not(.active) {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
}

.ctx-btn.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.ctx-cnt {
  font-size: var(--pc-fs-xs);
  opacity: 0.78;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 959px) {
  .top-ctx-bar {
    display: none;
  }
}
</style>
