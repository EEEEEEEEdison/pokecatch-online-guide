<script setup lang="ts">
import priorityData from '../../data/priority.json';
import PokemonSlot from './PokemonSlot.vue';

function shortName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}
</script>

<template>
  <div class="ug-wrap">
    <div class="ug-grid">
      <div v-for="u in priorityData.undergroundThemes" :key="u.key" class="ug-card">
        <div class="ug-head">
          <strong class="ug-name">{{ u.zh }}</strong>
          <span class="pc-badge pc-badge-ok" title="裸面板 R0 均层 → 闪光+满口味+R2 均层">
            {{ u.legendTeam.r0Avg }} → {{ u.legendTeam.r2Avg }} 层
          </span>
        </div>

        <div class="ug-group">
          <div class="ug-sub">传说 3 人主力</div>
          <div class="ug-team-3">
            <PokemonSlot
              v-for="(id, idx) in u.legendTeam.ids"
              :key="`ug-l-${u.key}-${id}`"
              :id="id"
              :name="shortName(u.legendTeam.namesZh[idx])"
              :slot-no="idx + 1"
              variant="avatar"
              size="md"
            />
          </div>
        </div>

        <div class="ug-group">
          <div class="ug-sub">
            非传说替代
            <span class="ug-sub-floor">均 {{ u.nonLegendTeam.r2Avg }} 层</span>
          </div>
          <div class="ug-team-3">
            <PokemonSlot
              v-for="(id, idx) in u.nonLegendTeam.ids"
              :key="`ug-n-${u.key}-${id}`"
              :id="id"
              :name="shortName(u.nonLegendTeam.namesZh[idx])"
              :slot-no="idx + 1"
              variant="avatar"
              size="md"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ug-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
  gap: 14px;
}

.ug-card {
  padding: 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ug-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--pc-border);
}

.ug-name {
  font-size: var(--pc-fs-lg);
}

.ug-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ug-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-weight: 600;
}

.ug-sub-floor {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ug-team-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.ug-team-3 :deep(.ps-avatar-chip) {
  min-width: 0;
  width: 100%;
}
</style>
