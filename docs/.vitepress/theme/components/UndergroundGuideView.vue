<script setup lang="ts">
import priorityData from '../../data/priority.json';
import PokemonSlot from './PokemonSlot.vue';
</script>

<template>
  <div class="ug-wrap">
    <div class="pc-panel">
      <div class="pc-hero-banner" style="margin-bottom: 0;">
        <div class="banner-copy">
          <h3 class="banner-title">
            地下大洞窟最高 {{ priorityData.undergroundMechanics.maxFloors }} 层，{{ priorityData.undergroundMechanics.deepFromFloor }} 层后每层敌方增幅降至 +{{ priorityData.undergroundMechanics.deepOverPct }}%
          </h3>
          <div class="banner-sub">
            远征在后台独立运行、不占主线挂机位；闪光 + 满口味 + 宝石 R2 后各主题平均可多推 30~40 层。宝石碎片升阶单价：普通 {{ priorityData.pensionMechanics.gemShardCostByRarity.common }} / 罕见 {{ priorityData.pensionMechanics.gemShardCostByRarity.uncommon }} / 稀有 {{ priorityData.pensionMechanics.gemShardCostByRarity.rare }} / 传说 {{ priorityData.pensionMechanics.gemShardCostByRarity.legendary }}。
          </div>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">最高层数</div>
            <div class="pc-kpi-val">{{ priorityData.undergroundMechanics.maxFloors }} 层</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">深层减速起点</div>
            <div class="pc-kpi-val">{{ priorityData.undergroundMechanics.deepFromFloor }} 层</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">深层每层增幅</div>
            <div class="pc-kpi-val ok">+{{ priorityData.undergroundMechanics.deepOverPct }}%</div>
          </div>
        </div>
      </div>
    </div>

    <div class="pc-panel">
      <div class="pc-section-title" style="margin-bottom: 14px;">
        <span>6 大主题刷宝石 3 人队实测（裸面板 R0 vs 闪+满口味+R2）</span>
        <span class="pc-meta">按主题环境弱点分别配队</span>
      </div>

      <div class="ug-grid">
        <div v-for="u in priorityData.undergroundThemes" :key="u.key" class="ug-card">
          <div class="ug-head">
            <strong class="ug-name">{{ u.zh }}</strong>
            <span class="pc-badge pc-badge-ok">
              R0 {{ u.legendTeam.r0Avg }} 层 → R2 {{ u.legendTeam.r2Avg }} 层
            </span>
          </div>

          <div class="ug-group">
            <div class="ug-sub">传说 3 人主力</div>
            <div class="ug-team-3">
              <PokemonSlot
                v-for="(id, idx) in u.legendTeam.ids"
                :key="`ug-l-${u.key}-${id}`"
                :id="id"
                :name="u.legendTeam.namesZh[idx]"
                :slot-no="idx + 1"
                variant="avatar"
                size="md"
              />
            </div>
          </div>

          <div class="ug-group">
            <div class="ug-sub">纯非传说替代（闪+R2 平均 {{ u.nonLegendTeam.r2Avg }} 层）</div>
            <div class="ug-team-3">
              <PokemonSlot
                v-for="(id, idx) in u.nonLegendTeam.ids"
                :key="`ug-n-${u.key}-${id}`"
                :id="id"
                :name="u.nonLegendTeam.namesZh[idx]"
                :slot-no="idx + 1"
                variant="avatar"
                size="md"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.banner-copy {
  flex: 1 1 360px;
  min-width: 0;
}

.banner-title {
  margin: 4px 0 !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
  line-height: 1.4 !important;
}

.banner-sub {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  line-height: 1.55;
}

.ug-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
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
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-weight: 600;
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
