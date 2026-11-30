<script setup lang="ts">
import { computed, ref } from 'vue';
import ugData from '../../data/underground-full.json';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { undergroundTheme, type UndergroundThemeKey } from '../utils/pageContext';
import { getTypeTextColor } from '../utils/typeColor';
import { openQuickDex } from '../utils/quickDex';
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
  isLegends?: boolean[];
  legendCount?: number;
  r0Avg: number;
  t20Avg: number;
  r2Avg: number;
}

interface UgTheme {
  key: UndergroundThemeKey;
  zh: string;
  shortZh: string;
  types: string[];
  typesZh: string[];
  legPool: PoolMon[];
  nonLegPool: PoolMon[];
  withLegendTeams?: DisjointTeam[];
  nonLegendTeams: DisjointTeam[];
  legendTeams?: DisjointTeam[];
}

const FORM_SPRITE_ID: Record<number, number> = {
  38601: 10001,
  38602: 10002,
  38603: 10003,
  49201: 10006,
  48701: 10007,
  47901: 10008,
  47902: 10009,
  47903: 10010,
  47904: 10011,
  47905: 10012,
  64801: 10018,
  64101: 10019,
  64201: 10020,
  64501: 10021,
  64601: 10022,
  64602: 10023
};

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

const typeMap = metaData.types as Record<string, { zh: string; color: string }>;
const pokedex = pokemonIndex as Record<string, { num?: number }>;

// 二级横幅切换：轮换梯队 / 高效单卡池
const viewMode = ref<'teams' | 'pool'>('teams');
// 含传说 / 不含传说开关（统一作用于梯队与单卡池）
const includeLegend = ref<boolean>(true);
const failedSpriteIds = ref<Record<number, number>>({});

const currentTheme = computed<UgTheme>(
  () => data.themes.find((t) => t.key === undergroundTheme.value) || data.themes[0]
);

const activeTeams = computed<DisjointTeam[]>(() => {
  const th = currentTheme.value;
  if (!th) return [];
  if (includeLegend.value) {
    return th.withLegendTeams?.length ? th.withLegendTeams : (th.legendTeams || []);
  }
  return th.nonLegendTeams || [];
});

const activePool = computed<PoolMon[]>(() => {
  const th = currentTheme.value;
  if (!th) return [];
  if (!includeLegend.value) {
    return th.nonLegPool || [];
  }
  return [...(th.legPool || []), ...(th.nonLegPool || [])].sort(
    (a, b) => b.soloR2 - a.soloR2 || b.soloT20 - a.soloT20 || b.soloR0 - a.soloR0
  );
});

function shortName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

function getTypeStyle(typeKey: string) {
  return {
    backgroundColor: typeMap[typeKey]?.color || '#7c8696',
    color: getTypeTextColor(typeKey)
  };
}

function teamCompLabel(tm: DisjointTeam) {
  const legCnt = tm.legendCount ?? (tm.isLegends ? tm.isLegends.filter(Boolean).length : 0);
  if (legCnt === 0) return '纯非传说';
  if (legCnt === 3) return '3 传说';
  return `${legCnt} 传说 + ${3 - legCnt} 非传说`;
}

function flavorDetail(flavorZh: string) {
  return flavorZh === '涩' ? '涩（特攻 +20%）' : '辣（物攻 +20%）';
}

function spriteUrl(id: number) {
  const stage = failedSpriteIds.value[id] || 0;
  const formId = FORM_SPRITE_ID[id];
  const dexNum = pokedex[String(id)]?.num ?? id;
  const targetId = stage === 0 && formId ? formId : dexNum;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${targetId}.png`;
}

function onSpriteError(id: number) {
  const stage = failedSpriteIds.value[id] || 0;
  failedSpriteIds.value = {
    ...failedSpriteIds.value,
    [id]: stage === 0 && FORM_SPRITE_ID[id] ? 1 : 2
  };
}
</script>

<template>
  <div class="ug-wrap">
    <!-- 移动端 6 副本切换（桌面端已上移至顶栏） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="选择地下通道副本">
      <button
        v-for="th in data.themes"
        :key="th.key"
        type="button"
        role="tab"
        :aria-selected="undergroundTheme === th.key"
        class="pc-tab"
        :class="{ active: undergroundTheme === th.key }"
        @click="undergroundTheme = th.key"
      >
        {{ th.shortZh }}
      </button>
    </div>

    <!-- 当前副本概览与体力规则条 -->
    <div class="pc-panel ug-head-panel">
      <div class="ug-theme-summary">
        <div class="ug-theme-title-row">
          <h2 class="ug-theme-name">{{ currentTheme.shortZh }}</h2>
          <div class="ug-theme-types">
            <span
              v-for="(tk, idx) in currentTheme.types"
              :key="tk"
              class="pc-type-pill"
              :data-type="tk"
              :style="getTypeStyle(tk)"
            >
              {{ currentTheme.typesZh[idx] || tk }}
            </span>
          </div>
        </div>

        <div class="ug-rules-inline">
          <span class="ug-rule-pill">
            基础 <strong>{{ data.stamina.baseDailyTrips }} 趟 / 日</strong>（{{ data.stamina.baseUniqueMons }} 只不重复）
          </span>
          <span class="ug-rule-pill">
            满 {{ data.stamina.maxSlots }} 槽 <strong>{{ data.stamina.maxDailyTrips }} 趟 / 日</strong>（{{ data.stamina.maxUniqueMons }} 只 · 买槽 {{ data.stamina.slotCosts.join(' / ') }} 碎片）
          </span>
          <span class="ug-rule-pill is-warn">
            每只每日限 1 次 · 传说锁非闪
          </span>
        </div>
      </div>

      <!-- 二级横幅列表：轮换梯队 / 高效单卡池 -->
      <div class="ug-sub-banners" role="tablist" aria-label="切换副本板块">
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'teams'"
          class="ug-sub-banner"
          :class="{ active: viewMode === 'teams' }"
          @click="viewMode = 'teams'"
        >
          <strong>零重复轮换梯队</strong>
          <span>{{ activeTeams.length }} 支 0 重复阵容 · 覆盖每日基础 {{ data.stamina.baseDailyTrips }} 趟</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'pool'"
          class="ug-sub-banner"
          :class="{ active: viewMode === 'pool' }"
          @click="viewMode = 'pool'"
        >
          <strong>高效单卡池</strong>
          <span>共 {{ activePool.length }} 只 · 手头有哪只任选 3 只出战</span>
        </button>
      </div>
    </div>

    <!-- 主内容面板 -->
    <div class="pc-panel">
      <div class="ug-section-head">
        <div class="ug-section-title-group">
          <strong>
            {{ currentTheme.shortZh }} · {{ viewMode === 'teams' ? '零重复轮换梯队' : '高效单卡池' }}
          </strong>
          <span class="pc-badge" :class="includeLegend ? 'pc-badge-purple' : 'pc-badge-ok'">
            {{ includeLegend ? '含传说（全池混编）' : '不含传说（纯非传说）' }}
          </span>
        </div>

        <!-- 含传说 / 不含传说开关 -->
        <div class="pc-seg" role="group" aria-label="切换是否包含传说宝可梦">
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: includeLegend }"
            @click="includeLegend = true"
          >
            含传说（全池混编）
          </button>
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: !includeLegend }"
            @click="includeLegend = false"
          >
            不含传说（纯非传说）
          </button>
        </div>
      </div>

      <!-- 视图一：8 支零重复轮换梯队 -->
      <div v-if="viewMode === 'teams'" class="ug-teams-grid">
        <article
          v-for="tm in activeTeams"
          :key="`tm-${currentTheme.key}-${includeLegend ? 'leg' : 'non'}-${tm.tierNo}`"
          class="ug-team-card"
        >
          <header class="ug-tc-head">
            <div class="ug-tc-title">
              <strong>第 {{ tm.tierNo }} 梯队</strong>
              <span
                class="pc-badge"
                :class="(tm.legendCount ?? 0) > 0 ? 'pc-badge-purple' : 'pc-badge-neutral'"
              >
                {{ teamCompLabel(tm) }}
              </span>
            </div>
            <span class="pc-badge pc-badge-ok">R2 均 {{ tm.r2Avg }} 层</span>
          </header>

          <div class="ug-tc-metrics">
            <div class="ug-metric-cell">
              <span class="ug-metric-label">裸 R0</span>
              <strong class="ug-metric-val">{{ tm.r0Avg }} 层</strong>
            </div>
            <div class="ug-metric-cell">
              <span class="ug-metric-label">单味 +20%</span>
              <strong class="ug-metric-val">{{ tm.t20Avg }} 层</strong>
            </div>
            <div class="ug-metric-cell is-ok">
              <span class="ug-metric-label">闪·单味 R2</span>
              <strong class="ug-metric-val">{{ tm.r2Avg }} 层</strong>
            </div>
          </div>

          <div class="ug-team-3">
            <PokemonSlot
              v-for="(id, idx) in tm.ids"
              :key="`dtm-${tm.tierNo}-${id}`"
              :id="id"
              :name="shortName(tm.namesZh[idx])"
              :slot-no="idx + 1"
              :badge-text="tm.isLegends?.[idx] ? '传说' : undefined"
              badge-tone="purple"
              :sub-text="`${tm.flavors[idx]} +20% · ${tm.isLegends?.[idx] ? '锁非闪' : '可刷闪'}`"
              variant="card"
            />
          </div>
        </article>
      </div>

      <!-- 视图二：宽敞 4 列高效单卡池 -->
      <div v-else class="ug-pool-grid">
        <article
          v-for="(m, idx) in activePool"
          :key="`pool-${currentTheme.key}-${includeLegend ? 'leg' : 'non'}-${m.id}`"
          class="ug-mon-card"
          :class="{ 'is-legend': m.isLegend }"
        >
          <div class="ug-mon-top">
            <div class="ug-mon-top-left">
              <span class="ug-mon-rank">#{{ idx + 1 }}</span>
              <span v-if="m.isLegend" class="pc-badge pc-badge-purple">传说</span>
              <span v-else class="pc-tag">可刷闪</span>
            </div>
            <button
              type="button"
              class="ug-dex-btn"
              :title="`打开 ${shortName(m.nameZh)} 临时图鉴`"
              :aria-label="`打开 ${shortName(m.nameZh)} 临时图鉴`"
              @click="openQuickDex(m.id)"
            >
              图鉴 ↗
            </button>
          </div>

          <div class="ug-mon-main">
            <button
              type="button"
              class="ug-mon-avatar"
              :title="`打开 ${shortName(m.nameZh)} 临时图鉴`"
              :aria-label="`打开 ${shortName(m.nameZh)} 临时图鉴`"
              @click="openQuickDex(m.id)"
            >
              <img
                v-if="(failedSpriteIds[m.id] || 0) < 2"
                :src="spriteUrl(m.id)"
                :alt="shortName(m.nameZh)"
                width="64"
                height="64"
                class="ug-mon-sprite"
                loading="lazy"
                decoding="async"
                @error="onSpriteError(m.id)"
              />
              <span v-else class="ug-mon-fallback">{{ shortName(m.nameZh).slice(0, 1) }}</span>
            </button>

            <div class="ug-mon-info">
              <div class="ug-mon-name">{{ shortName(m.nameZh) }}</div>
              <div class="ug-mon-types">
                <span
                  v-for="(tk, ti) in m.types"
                  :key="tk"
                  class="pc-type-pill"
                  :data-type="tk"
                  :style="getTypeStyle(tk)"
                >
                  {{ m.typesZh[ti] || tk }}
                </span>
              </div>
              <div class="ug-mon-flavor">
                <span class="pc-meta">{{ flavorDetail(m.flavorZh) }}</span>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ug-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ug-head-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ug-theme-summary {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px 16px;
}

.ug-theme-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.ug-theme-name {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: var(--pc-fs-xl) !important;
  font-weight: 800 !important;
  color: var(--vp-c-text-1);
}

.ug-theme-types {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 5px;
}

.ug-rules-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.ug-rule-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.ug-rule-pill strong {
  color: var(--vp-c-text-1);
}

.ug-rule-pill.is-warn {
  color: var(--pc-warn);
  border-color: var(--pc-warn-bg);
  background: var(--pc-warn-bg);
  font-weight: 600;
}

/* 二级横幅列表（宽敞卡片式双格切换） */
.ug-sub-banners {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 640px) {
  .ug-sub-banners {
    grid-template-columns: 1fr;
  }
}

.ug-sub-banner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 12px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.ug-sub-banner strong {
  font-size: var(--pc-fs-md);
  font-weight: 700;
}

.ug-sub-banner span {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.ug-sub-banner:hover:not(.active) {
  border-color: var(--vp-c-brand-1);
}

.ug-sub-banner.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.ug-sub-banner.active span {
  color: rgba(255, 255, 255, 0.88);
}

/* 内容面板头 + 含传说开关 */
.ug-section-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px 14px;
  margin-bottom: 16px;
}

.ug-section-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-lg);
}

/* 零重复轮换梯队：2 列宽敞队卡 */
.ug-teams-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 960px) {
  .ug-teams-grid {
    grid-template-columns: 1fr;
  }
}

.ug-team-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.ug-tc-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.ug-tc-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-md);
}

.ug-tc-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.ug-metric-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  font-variant-numeric: tabular-nums;
}

.ug-metric-label {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.ug-metric-val {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.ug-metric-cell.is-ok .ug-metric-val {
  color: var(--pc-ok);
}

.ug-team-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 520px) {
  .ug-team-3 {
    grid-template-columns: 1fr;
  }
}

/* 高效单卡池：桌面 4 列宽敞大卡，充分分行 */
.ug-pool-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 1120px) {
  .ug-pool-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 780px) {
  .ug-pool-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .ug-pool-grid {
    grid-template-columns: 1fr;
  }
}

.ug-mon-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  min-width: 0;
  transition: border-color 0.14s ease;
}

.ug-mon-card:hover {
  border-color: var(--vp-c-brand-1);
}

.ug-mon-card.is-legend {
  border-top: 3px solid var(--pc-purple);
}

.ug-mon-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.ug-mon-top-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ug-mon-rank {
  font-size: var(--pc-fs-sm);
  font-weight: 800;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
}

.ug-dex-btn {
  height: 24px;
  padding: 0 8px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--pc-muted);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}

.ug-dex-btn:hover {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.ug-mon-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.ug-mon-avatar {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0;
  cursor: pointer;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.ug-mon-avatar:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.ug-mon-sprite {
  width: 64px;
  height: 64px;
  object-fit: contain;
  image-rendering: pixelated;
}

.ug-mon-fallback {
  font-size: 20px;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.ug-mon-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
}

.ug-mon-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.35;
  word-break: break-word;
}

.ug-mon-types {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ug-mon-flavor {
  line-height: 1.35;
}
</style>
