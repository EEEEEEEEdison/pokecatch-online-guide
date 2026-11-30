<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ugData from '../../data/underground-full.json';
import PokemonSlot from './PokemonSlot.vue';

interface PoolMon {
  id: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  flavorZh: string;
  isLegend: boolean;
  soloR0: number;
  soloT20: number;
  soloR2: number;
}

interface DisjointTeam {
  tierNo: number;
  ids: number[];
  namesZh: string[];
  flavors: string[];
  r0Avg: number;
  t20Avg: number;
  r2Avg: number;
}

interface GoldenCombo {
  ids: number[];
  namesZh: string[];
  tag: string;
  r0Avg: number;
  t20Avg: number;
  r2Avg: number;
}

interface UgTheme {
  key: string;
  zh: string;
  shortZh: string;
  types: string[];
  typesZh: string[];
  legPool: PoolMon[];
  nonLegPool: PoolMon[];
  legendTeams: DisjointTeam[];
  nonLegendTeams: DisjointTeam[];
  goldenCombos: GoldenCombo[];
  exactCombos: Record<string, { r0: number; t20: number; r2: number }>;
  synergyOffset: { r0: number; t20: number; r2: number };
}

const data = ugData as unknown as {
  stamina: {
    teamSize: number;
    baseSlots: number;
    maxSlots: number;
    slotCosts: number[];
    baseDailyTrips: number;
    maxDailyTrips: number;
    baseUniqueMons: number;
    maxUniqueMons: number;
    maxFloors: number;
    startFloors: number[];
  };
  themes: UgTheme[];
};

const selectedThemeKey = ref<string>(data.themes[0]?.key ?? 'flooded');
const pickedIds = ref<number[]>([]);
const teamTab = ref<'legend' | 'nonLegend' | 'golden'>('legend');

const currentTheme = computed<UgTheme>(
  () => data.themes.find((t) => t.key === selectedThemeKey.value) || data.themes[0]
);

watch(selectedThemeKey, () => {
  const first = currentTheme.value?.legendTeams?.[0]?.ids || [];
  pickedIds.value = [...first];
}, { immediate: true });

const allPoolMap = computed(() => {
  const m = new Map<number, PoolMon>();
  for (const x of [...(currentTheme.value?.legPool || []), ...(currentTheme.value?.nonLegPool || [])]) {
    m.set(x.id, x);
  }
  return m;
});

function shortName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

function togglePick(id: number) {
  const idx = pickedIds.value.indexOf(id);
  if (idx >= 0) {
    pickedIds.value = pickedIds.value.filter((x) => x !== id);
    return;
  }
  if (pickedIds.value.length >= 3) {
    pickedIds.value = [...pickedIds.value.slice(1), id];
  } else {
    pickedIds.value = [...pickedIds.value, id];
  }
}

function applyPreset(ids: number[]) {
  pickedIds.value = [...ids];
}

const pickedMons = computed(() =>
  pickedIds.value.map((id) => allPoolMap.value.get(id)).filter((x): x is PoolMon => Boolean(x))
);

const comboEstimate = computed(() => {
  if (pickedMons.value.length !== 3) return null;
  const key = [...pickedIds.value].sort((a, b) => a - b).join(',');
  const exact = currentTheme.value.exactCombos?.[key];
  if (exact) {
    return { ...exact, isExact: true };
  }
  const mons = pickedMons.value;
  const avgR0 = mons.reduce((a, x) => a + x.soloR0, 0) / 3;
  const avgT20 = mons.reduce((a, x) => a + x.soloT20, 0) / 3;
  const avgR2 = mons.reduce((a, x) => a + x.soloR2, 0) / 3;
  const off = currentTheme.value.synergyOffset || { r0: 0, t20: 0, r2: 0 };
  // 多属性覆盖小幅协同修正
  const uniqTypes = new Set(mons.flatMap((m) => m.types)).size;
  const divBonus = uniqTypes >= 4 ? 3 : uniqTypes >= 3 ? 1 : 0;
  return {
    r0: Math.max(1, Math.round(avgR0 + off.r0 + divBonus)),
    t20: Math.max(1, Math.round(avgT20 + off.t20 + divBonus)),
    r2: Math.max(1, Math.round(avgR2 + off.r2 + divBonus)),
    isExact: false
  };
});
</script>

<template>
  <div class="ug-wrap">
    <!-- 每日体力与不重复出战规则条 -->
    <div class="pc-panel">
      <div class="ug-stamina-grid">
        <div class="pc-kpi">
          <div class="pc-kpi-label">基础每日体力</div>
          <div class="pc-kpi-val">{{ data.stamina.baseDailyTrips }} 趟 / 日</div>
          <div class="pc-meta">每次 3 只 · 需 {{ data.stamina.baseUniqueMons }} 只不重复</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">满 {{ data.stamina.maxSlots }} 槽上限</div>
          <div class="pc-kpi-val ok">{{ data.stamina.maxDailyTrips }} 趟 / 日</div>
          <div class="pc-meta">买槽 {{ data.stamina.slotCosts.join(' / ') }} 碎片 · 最多 {{ data.stamina.maxUniqueMons }} 只</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">出战疲劳限制</div>
          <div class="pc-kpi-val warn">每只每日限 1 次</div>
          <div class="pc-meta">同一只不可当天重复派遣</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">推荐备队规模</div>
          <div class="pc-kpi-val">4 传说 + 4 非传说</div>
          <div class="pc-meta">8 队 24 只 0 重复，刚好打满基础体力</div>
        </div>
      </div>
    </div>

    <!-- 6 大主题切换 -->
    <div class="pc-panel">
      <div class="ug-theme-tabs" role="tablist" aria-label="选择地下通道主题">
        <button
          v-for="th in data.themes"
          :key="th.key"
          type="button"
          role="tab"
          :aria-selected="selectedThemeKey === th.key"
          class="ug-theme-tab"
          :class="{ active: selectedThemeKey === th.key }"
          @click="selectedThemeKey = th.key"
        >
          <strong>{{ th.shortZh }}</strong>
          <span>{{ th.typesZh.join(' / ') }}</span>
        </button>
      </div>

      <!-- 自由 3 选层数试算区 -->
      <div class="ug-picker-box">
        <div class="ug-picker-head">
          <div>
            <strong>自由 3 选层数试算（{{ currentTheme.zh }}）</strong>
            <div class="pc-meta">在下方高效单卡池中点选你手头已有的任意 3 只宝可梦，实时查看可推进层数（传说锁非闪，口味按图鉴单味 +20%）</div>
          </div>
          <button
            v-if="pickedIds.length"
            type="button"
            class="pc-btn pc-btn-sm"
            @click="pickedIds = []"
          >
            清空已选（{{ pickedIds.length }}/3）
          </button>
        </div>

        <div class="ug-picked-row">
          <div class="ug-picked-slots">
            <template v-if="pickedMons.length">
              <div
                v-for="(m, idx) in pickedMons"
                :key="`pk-${m.id}`"
                class="ug-picked-chip"
                @click="togglePick(m.id)"
                title="点击移出"
              >
                <PokemonSlot :id="m.id" :name="shortName(m.nameZh)" :slot-no="idx + 1" variant="mini" :sprite-link="false" />
                <span class="ug-rm">×</span>
              </div>
            </template>
            <span v-else class="pc-meta">请在下方池中点选 3 只宝可梦…</span>
          </div>

          <div v-if="comboEstimate" class="ug-est-kpis">
            <span class="pc-badge" :class="comboEstimate.isExact ? 'pc-badge-ok' : 'pc-badge-neutral'">
              {{ comboEstimate.isExact ? '原版引擎实测' : '单卡模型估算' }}
            </span>
            <span class="ug-est-item">裸 R0：<strong>约 {{ comboEstimate.r0 }} 层</strong></span>
            <span class="ug-est-item">单味+20%：<strong>约 {{ comboEstimate.t20 }} 层</strong></span>
            <span class="ug-est-item ok">闪·单味 R2：<strong>约 {{ comboEstimate.r2 }} 层</strong></span>
          </div>
          <div v-else class="pc-meta">
            还需再选 {{ 3 - pickedMons.length }} 只以计算推进层数
          </div>
        </div>
      </div>

      <!-- 高效单卡 Top 池：传说 Top 12 + 非传说 Top 16 -->
      <div class="ug-pool-section">
        <div class="ug-pool-title">
          <strong>传说 / 幻兽高效单卡池（Top {{ currentTheme.legPool.length }} · 锁非闪）</strong>
          <span class="pc-meta">点击即可加入上方 3 选试算；下方数字为单卡 R0 / 单味 / R2 推进力</span>
        </div>
        <div class="ug-pool-grid">
          <div
            v-for="(m, idx) in currentTheme.legPool"
            :key="`lp-${currentTheme.key}-${m.id}`"
            role="button"
            tabindex="0"
            class="ug-pool-card"
            :class="{ selected: pickedIds.includes(m.id) }"
            @click="togglePick(m.id)"
            @keydown.enter.prevent="togglePick(m.id)"
            @keydown.space.prevent="togglePick(m.id)"
          >
            <PokemonSlot
              :id="m.id"
              :name="shortName(m.nameZh)"
              :slot-no="idx + 1"
              :caption="`${m.flavorZh} · R0:${m.soloR0} / R2:${m.soloR2}层`"
              :highlight="pickedIds.includes(m.id)"
              :sprite-link="false"
              variant="avatar"
              size="md"
            />
          </div>
        </div>
      </div>

      <div class="ug-pool-section">
        <div class="ug-pool-title">
          <strong>非传说高效单卡池（Top {{ currentTheme.nonLegPool.length }} · 可孵蛋刷闪）</strong>
          <span class="pc-meta">适合填补每日 8~12 趟体力，R2 含非传说异色 + 单味 +20%</span>
        </div>
        <div class="ug-pool-grid">
          <div
            v-for="(m, idx) in currentTheme.nonLegPool"
            :key="`np-${currentTheme.key}-${m.id}`"
            role="button"
            tabindex="0"
            class="ug-pool-card"
            :class="{ selected: pickedIds.includes(m.id) }"
            @click="togglePick(m.id)"
            @keydown.enter.prevent="togglePick(m.id)"
            @keydown.space.prevent="togglePick(m.id)"
          >
            <PokemonSlot
              :id="m.id"
              :name="shortName(m.nameZh)"
              :slot-no="idx + 1"
              :caption="`${m.flavorZh} · R0:${m.soloR0} / R2:${m.soloR2}层`"
              :highlight="pickedIds.includes(m.id)"
              :sprite-link="false"
              variant="avatar"
              size="md"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 零重复轮换梯队 & 黄金混搭层数对照 -->
    <div class="pc-panel">
      <div class="ug-teams-head">
        <div>
          <strong>{{ currentTheme.shortZh }} · 开箱即用零重复轮换梯队</strong>
          <span class="pc-meta">（4 支传说队 + 4 支非传说队共 24 只完全不重人，点击任意队可载入上方试算）</span>
        </div>
        <div class="pc-seg" role="tablist" aria-label="切换地下通道推荐队伍类型">
          <button type="button" class="pc-seg-btn" :class="{ active: teamTab === 'legend' }" @click="teamTab = 'legend'">
            4 队传说主力（12 只不重）
          </button>
          <button type="button" class="pc-seg-btn" :class="{ active: teamTab === 'nonLegend' }" @click="teamTab = 'nonLegend'">
            4 队纯非传说（12 只不重）
          </button>
          <button type="button" class="pc-seg-btn" :class="{ active: teamTab === 'golden' }" @click="teamTab = 'golden'">
            混搭组合层数对照
          </button>
        </div>
      </div>

      <!-- 4 队传说 / 4 队非传说 -->
      <div v-if="teamTab !== 'golden'" class="ug-disjoint-grid">
        <div
          v-for="tm in (teamTab === 'legend' ? currentTheme.legendTeams : currentTheme.nonLegendTeams)"
          :key="`dt-${currentTheme.key}-${teamTab}-${tm.tierNo}`"
          class="ug-team-card"
          @click="applyPreset(tm.ids)"
        >
          <div class="ug-tc-head">
            <strong>第 {{ tm.tierNo }} 梯队（{{ teamTab === 'legend' ? '全传说' : '纯非传说' }}）</strong>
            <span class="pc-badge pc-badge-ok">R2 均 {{ tm.r2Avg }} 层</span>
          </div>
          <div class="ug-tc-floors pc-meta">
            裸 R0：<strong>{{ tm.r0Avg }} 层</strong> · 单味+20%：<strong>{{ tm.t20Avg }} 层</strong> · 闪·单味 R2：<strong>{{ tm.r2Avg }} 层</strong>
          </div>
          <div class="ug-team-3">
            <PokemonSlot
              v-for="(id, idx) in tm.ids"
              :key="`dtm-${id}`"
              :id="id"
              :name="shortName(tm.namesZh[idx])"
              :caption="`${tm.flavors[idx]}+20%`"
              :slot-no="idx + 1"
              variant="avatar"
              size="md"
            />
          </div>
        </div>
      </div>

      <!-- 常见混搭组合层数对照表 -->
      <div v-else class="pc-table-wrap">
        <table class="pc-table">
          <thead>
            <tr>
              <th>组合构成</th>
              <th>3 人阵容（点击载入上方试算）</th>
              <th>裸 R0 均层</th>
              <th>单味+20% 均层</th>
              <th>闪·单味 R2 均层</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(gc, gi) in currentTheme.goldenCombos"
              :key="`gc-${currentTheme.key}-${gi}`"
              class="ug-combo-row"
              @click="applyPreset(gc.ids)"
            >
              <td><span class="pc-tag">{{ gc.tag }}</span></td>
              <td><strong>{{ gc.namesZh.map(shortName).join(' + ') }}</strong></td>
              <td>{{ gc.r0Avg }} 层</td>
              <td>{{ gc.t20Avg }} 层</td>
              <td><strong class="ok-text">{{ gc.r2Avg }} 层</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ug-stamina-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 900px) {
  .ug-stamina-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .ug-stamina-grid {
    grid-template-columns: 1fr;
  }
}

.ug-theme-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

@media (max-width: 900px) {
  .ug-theme-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .ug-theme-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.ug-theme-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.ug-theme-tab strong {
  font-size: var(--pc-fs-sm);
}

.ug-theme-tab span {
  font-size: 11px;
  opacity: 0.78;
}

.ug-theme-tab:hover {
  border-color: var(--vp-c-brand-1);
}

.ug-theme-tab.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.ug-picker-box {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  margin-bottom: 14px;
}

.ug-picker-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.ug-picked-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.ug-picked-slots {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ug-picked-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.ug-rm {
  font-size: 13px;
  font-weight: 700;
  color: var(--pc-muted);
}

.ug-est-kpis {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  font-size: var(--pc-fs-sm);
}

.ug-est-item.ok strong,
.ok-text {
  color: var(--pc-ok);
}

.ug-pool-section {
  margin-top: 14px;
}

.ug-pool-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}

.ug-pool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
  gap: 8px;
}

.ug-pool-card {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: center;
}

.ug-pool-card :deep(.ps-avatar-chip) {
  width: 100%;
  min-width: 0;
}

.ug-teams-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.ug-disjoint-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 820px) {
  .ug-disjoint-grid {
    grid-template-columns: 1fr;
  }
}

.ug-team-card {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.14s ease;
}

.ug-team-card:hover {
  border-color: var(--vp-c-brand-1);
}

.ug-tc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ug-tc-floors {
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

.ug-combo-row {
  cursor: pointer;
}

.ug-combo-row:hover {
  background: var(--vp-c-bg-soft);
}
</style>
