<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, withBase } from 'vitepress';
import chaptersData from '../../data/chapters.json';
import {
  candyGoal,
  casinoTab,
  challengeRegion,
  farmingTab,
  pokedexRegion,
  priorityDim,
  priorityTier,
  priorityTopN,
  progressionRegion,
  secretCategory,
  typeBuild,
  typeCategory,
  typeDim,
  undergroundTheme,
  type PokedexRegionKey,
  type PriorityDimKey,
  type PriorityTopN,
  type RegionKey,
  type SecretCategoryKey,
  type TypeBuildKey,
  type TypeDimKey,
  type UndergroundThemeKey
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

const UNDERGROUND_THEMES: { key: UndergroundThemeKey; zh: string }[] = [
  { key: 'flooded', zh: '淹没洞窟' },
  { key: 'volcanic', zh: '熔岩洞窟' },
  { key: 'crystal', zh: '结晶洞窟' },
  { key: 'dark', zh: '幽暗洞窟' },
  { key: 'ancient', zh: '远古洞窟' },
  { key: 'galleries', zh: '普通坑道' }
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
  if (p.endsWith('/guide/candy-factory')) return 'candy';
  if (p.endsWith('/guide/legendary-challenges')) return 'challenges';
  if (p.endsWith('/guide/underground')) return 'underground';
  if (
    p.endsWith('/guide/shiny-priority') ||
    p.endsWith('/guide/taste-priority') ||
    p.endsWith('/guide/rank-priority')
  ) {
    return 'priority-2d';
  }
  if (p.endsWith('/guide/shiny-rank-priority')) {
    return 'priority';
  }
  if (p.endsWith('/guide/type-tier-list')) return 'type-tier';
  if (p.endsWith('/reference/pokedex')) return 'pokedex';
  if (p.endsWith('/reference/casino')) return 'casino';
  if (p.endsWith('/reference/secrets')) return 'secrets';
  if (p === '/' || p.endsWith('/pokecatch-online-guide') || p.endsWith('/pokecatch-online-guide/')) {
    return 'home';
  }
  return 'other';
});
</script>

<template>
  <div v-if="pageKind !== 'other'" class="top-ctx-bar" aria-label="当前页面快捷切换">
    <!-- 首页：展示 3 个一级分类直达（与下方卡片左缘齐平） -->
    <template v-if="pageKind === 'home'">
      <div class="ctx-group" role="navigation" aria-label="快捷入口">
        <a class="ctx-link" :href="withBase('/guide/progression-teams')">阵容配队</a>
        <a class="ctx-link" :href="withBase('/guide/shiny-priority')">优先养成</a>
        <a class="ctx-link" :href="withBase('/reference/pokedex')">数据资料</a>
      </div>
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

    <!-- 挂机资源：顶栏切换 刷经验 / 刷金币 -->
    <template v-else-if="pageKind === 'farming'">
      <div class="ctx-group" role="tablist" aria-label="切换挂机目标">
        <button
          type="button"
          role="tab"
          :aria-selected="farmingTab === 'exp'"
          class="ctx-btn"
          :class="{ active: farmingTab === 'exp' }"
          @click="farmingTab = 'exp'"
        >
          刷经验
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="farmingTab === 'gold'"
          class="ctx-btn"
          :class="{ active: farmingTab === 'gold' }"
          @click="farmingTab = 'gold'"
        >
          刷金币
        </button>
      </div>
    </template>

    <!-- 糖果工厂：顶栏切换 50 层低保 / 冲击高层 -->
    <template v-else-if="pageKind === 'candy'">
      <div class="ctx-group" role="tablist" aria-label="切换糖果工厂攻略目标">
        <button
          type="button"
          role="tab"
          :aria-selected="candyGoal === 'baseline'"
          class="ctx-btn"
          :class="{ active: candyGoal === 'baseline' }"
          @click="candyGoal = 'baseline'"
        >
          50 层低保
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="candyGoal === 'high'"
          class="ctx-btn"
          :class="{ active: candyGoal === 'high' }"
          @click="candyGoal = 'high'"
        >
          冲击高层
        </button>
      </div>
    </template>

    <!-- 神兽挑战：顶栏按 5 大地区筛选 -->
    <template v-else-if="pageKind === 'challenges'">
      <div class="ctx-group" role="tablist" aria-label="按地区筛选神兽挑战">
        <button
          v-for="r in DEX_REGIONS"
          :key="r.key"
          type="button"
          role="tab"
          :aria-selected="challengeRegion === r.key"
          class="ctx-btn"
          :class="{ active: challengeRegion === r.key }"
          @click="challengeRegion = r.key"
        >
          {{ r.zh }}
        </button>
      </div>
    </template>

    <!-- 地下通道：顶栏切换 6 大副本 -->
    <template v-else-if="pageKind === 'underground'">
      <div class="ctx-group" role="tablist" aria-label="选择地下通道副本">
        <button
          v-for="th in UNDERGROUND_THEMES"
          :key="th.key"
          type="button"
          role="tab"
          :aria-selected="undergroundTheme === th.key"
          class="ctx-btn"
          :class="{ active: undergroundTheme === th.key }"
          @click="undergroundTheme = th.key"
        >
          {{ th.zh }}
        </button>
      </div>
    </template>

    <!-- 新版二维优先养成：视角切换与 Top N 选择 -->
    <template v-else-if="pageKind === 'priority-2d'">
      <div class="ctx-group" role="tablist" aria-label="切换优先养成视角">
        <button
          v-for="d in ([
            { key: 'combo', zh: '二维综合' },
            { key: 'end', zh: '只看终局' },
            { key: 'res', zh: '只看资源' }
          ] as { key: PriorityDimKey; zh: string }[])"
          :key="d.key"
          type="button"
          role="tab"
          :aria-selected="priorityDim === d.key"
          class="ctx-btn"
          :class="{ active: priorityDim === d.key }"
          @click="priorityDim = d.key"
        >
          {{ d.zh }}
        </button>
      </div>
      <div class="ctx-group" role="tablist" aria-label="切换展示数量">
        <button
          v-for="n in ([10, 20, 30, 50, 100] as PriorityTopN[])"
          :key="n"
          type="button"
          role="tab"
          :aria-selected="priorityTopN === n"
          class="ctx-btn"
          :class="{ active: priorityTopN === n }"
          @click="priorityTopN = n"
        >
          {{ n }}
        </button>
      </div>
    </template>

    <!-- 异色与进阶汇总（旧页）：顶栏梯度快筛 -->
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

    <!-- 属性强度：顶栏视角 / 养成档位 / 常规传说筛选 -->
    <template v-else-if="pageKind === 'type-tier'">
      <div class="ctx-group" role="tablist" aria-label="切换属性强度视角">
        <button
          v-for="d in ([
            { key: 'combo', zh: '二维综合' },
            { key: 'dpr', zh: '只看输出' },
            { key: 'surv', zh: '只看生存' }
          ] as { key: TypeDimKey; zh: string }[])"
          :key="d.key"
          type="button"
          role="tab"
          :aria-selected="typeDim === d.key"
          class="ctx-btn"
          :class="{ active: typeDim === d.key }"
          @click="typeDim = d.key"
        >
          {{ d.zh }}
        </button>
      </div>
      <div class="ctx-group" role="tablist" aria-label="切换养成档位">
        <button
          v-for="b in ([
            { key: 'r0', zh: '裸 R0' },
            { key: 'max', zh: '满配 R5' }
          ] as { key: TypeBuildKey; zh: string }[])"
          :key="b.key"
          type="button"
          role="tab"
          :aria-selected="typeBuild === b.key"
          class="ctx-btn"
          :class="{ active: typeBuild === b.key }"
          @click="typeBuild = b.key"
        >
          {{ b.zh }}
        </button>
      </div>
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
          仅传说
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

    <!-- 游戏城：顶栏切换 老虎机省钱 / 5 区奖品避坑 / 弹珠机保底 -->
    <template v-else-if="pageKind === 'casino'">
      <div class="ctx-group" role="tablist" aria-label="切换游戏城板块">
        <button
          type="button"
          role="tab"
          :aria-selected="casinoTab === 'slots'"
          class="ctx-btn"
          :class="{ active: casinoTab === 'slots' }"
          @click="casinoTab = 'slots'"
        >
          老虎机省钱
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="casinoTab === 'prizes'"
          class="ctx-btn"
          :class="{ active: casinoTab === 'prizes' }"
          @click="casinoTab = 'prizes'"
        >
          5 区奖品避坑
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="casinoTab === 'pachi'"
          class="ctx-btn"
          :class="{ active: casinoTab === 'pachi' }"
          @click="casinoTab = 'pachi'"
        >
          弹珠机保底
        </button>
      </div>
    </template>

    <!-- 解密方法：顶栏按解密类型筛选 -->
    <template v-else-if="pageKind === 'secrets'">
      <div class="ctx-group" role="tablist" aria-label="按解密类型筛选">
        <button
          v-for="c in ([
            { key: 'all', zh: '全部' },
            { key: 'riddles', zh: '石碑谜题' },
            { key: 'mechanics', zh: '隐藏机关' },
            { key: 'collection', zh: '特殊收集' },
            { key: 'easter', zh: '彩蛋机制' }
          ] as { key: SecretCategoryKey; zh: string }[])"
          :key="c.key"
          type="button"
          role="tab"
          :aria-selected="secretCategory === c.key"
          class="ctx-btn"
          :class="{ active: secretCategory === c.key }"
          @click="secretCategory = c.key"
        >
          {{ c.zh }}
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
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  color: var(--vp-c-text-1);
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  transition: color 0.14s ease, background-color 0.14s ease;
}

.ctx-link:hover {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-bg);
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

@media (max-width: 1180px) {
  .ctx-btn {
    padding: 0 8px;
  }
}

@media (max-width: 959px) {
  .top-ctx-bar {
    display: none;
  }
}
</style>
