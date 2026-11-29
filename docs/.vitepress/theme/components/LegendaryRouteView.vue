<script setup lang="ts">
import { legendaryView } from '../utils/pageContext';
import SnowballRouteTracker from './SnowballRouteTracker.vue';
import LegendBossLookup from './LegendBossLookup.vue';
</script>

<template>
  <div class="leg-view-wrap">
    <!-- 移动端视图切换兜底（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="切换从零神兽视图" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="legendaryView === 'snowball'"
        class="pc-tab"
        :class="{ active: legendaryView === 'snowball' }"
        @click="legendaryView = 'snowball'"
      >
        14 波滚雪球路线
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="legendaryView === 'lookup'"
        class="pc-tab"
        :class="{ active: legendaryView === 'lookup' }"
        @click="legendaryView = 'lookup'"
      >
        单 Boss Top 10 速查
      </button>
    </div>

    <SnowballRouteTracker v-if="legendaryView === 'snowball'" />
    <LegendBossLookup v-else />
  </div>
</template>
