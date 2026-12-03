<script setup lang="ts">
import { computed, ref } from 'vue';
import ugData from '../../data/underground-full.json';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { undergroundTheme, type UndergroundThemeKey } from '../utils/pageContext';
import { getTypeTextColor } from '../utils/typeColor';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import PokemonSlot from './PokemonSlot.vue';

const { isEn, t, tf, pokeName, typeName } = useLocale();
const { trFlavor, trUgTheme } = useDomainI18n();

interface PoolMon {
  id: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  flavorZh: string;
  isLegend: boolean;
  soloR0: number;
  soloR5?: number;
}

interface StartFloorRow {
  fromFloor: number;
  avgFloor: number;
  maxFloor: number;
  durationMin: number;
  shardEqPerHour: number;
  directShards: number;
  geodeShards: number;
  shardEq: number;
  g2: number;
  g3: number;
  gold: number;
}

interface PushTierStat {
  bestFromFloor: number;
  avgFloor: number;
  maxFloor: number;
  from1AvgFloor: number;
  from1MaxFloor: number;
  shardEq: number;
  directShards: number;
  g2: number;
  g3: number;
  gold: number;
  durationMin: number;
  shardEqPerHour: number;
  byFromFloor: StartFloorRow[];
}

interface PushTeam {
  tierNo: number;
  ids: number[];
  namesZh: string[];
  flavors: string[];
  isLegends: boolean[];
  legendCount: number;
  r0: PushTierStat;
  r5: PushTierStat;
}

interface PushScheduleTrip {
  themeKey: UndergroundThemeKey;
  themeZh: string;
  tierNo: number;
  namesZh: string[];
  fromFloor: number;
  avgFloor: number;
  shardEq: number;
  durationMin: number;
}

interface PushScheduleSlot {
  slotNo: number;
  totalMin: number;
  totalShardEq: number;
  trips: PushScheduleTrip[];
}

interface PushScheduleSummary {
  adjustedCount: number;
  totalShardEq: number;
  totalDurationMin: number;
  maxSlotMin: number;
  worst3Min: number;
  slots: PushScheduleSlot[];
}

interface UgTheme {
  key: UndergroundThemeKey;
  zh: string;
  shortZh: string;
  types: string[];
  typesZh: string[];
  legPool: PoolMon[];
  nonLegPool: PoolMon[];
  pushWithLegendTeams?: PushTeam[];
  pushNonLegendTeams?: PushTeam[];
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
  pushSchedules?: {
    withLegend: PushScheduleSummary;
    nonLegend: PushScheduleSummary;
  };
  themes: UgTheme[];
};

const typeMap = metaData.types as Record<string, { zh: string; color: string }>;
const pokedex = pokemonIndex as Record<string, { num?: number }>;

// 二级横幅切换：冲层配置 / 懒人有啥上啥
const viewMode = ref<'push' | 'pool'>('push');
// 含传说 / 不含传说开关
const includeLegend = ref<boolean>(true);
const failedSpriteIds = ref<Record<number, number>>({});

const currentTheme = computed<UgTheme>(
  () => data.themes.find((t) => t.key === undergroundTheme.value) || data.themes[0]
);

const activePushTeams = computed<PushTeam[]>(() => {
  const th = currentTheme.value;
  if (!th) return [];
  return includeLegend.value ? (th.pushWithLegendTeams || []) : (th.pushNonLegendTeams || []);
});

const activeSchedule = computed<PushScheduleSummary | null>(() => {
  if (!data.pushSchedules) return null;
  return includeLegend.value ? data.pushSchedules.withLegend : data.pushSchedules.nonLegend;
});

const activePool = computed<PoolMon[]>(() => {
  const th = currentTheme.value;
  if (!th) return [];
  if (!includeLegend.value) {
    return th.nonLegPool || [];
  }
  return [...(th.legPool || []), ...(th.nonLegPool || [])].sort(
    (a, b) => (b.soloR5 ?? b.soloR0) - (a.soloR5 ?? a.soloR0) || b.soloR0 - a.soloR0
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

function teamCompLabel(legendCount: number) {
  if (legendCount === 0) return t('纯非传说', '0-Legend');
  if (legendCount === 3) return t('3 传说', '3 Legendaries');
  return tf('{l} 传说 + {r} 非传说', '{l} Leg + {r} Reg', { l: legendCount, r: 3 - legendCount });
}

function flavorDetail(flavorZh: string) {
  return flavorZh === '涩' ? t('涩（特攻 +20%）', 'Dry (SpA +20%)') : t('辣（物攻 +20%）', 'Spicy (Atk +20%)');
}

function formatDuration(min: number) {
  if (min < 60) return tf('{m}分', '{m}m', { m: min });
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? tf('{h}时{m}分', '{h}h {m}m', { h, m }) : tf('{h}小时', '{h}h', { h });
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
    <div class="pc-tabs pc-mobile-only" role="tablist" :aria-label="t('选择地下通道副本', 'Select Underground Theme')">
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
        {{ trUgTheme(th.shortZh) }}
      </button>
    </div>

    <!-- 当前副本概览与二级横幅 -->
    <div class="pc-panel ug-head-panel">
      <div class="ug-theme-summary">
        <div class="ug-theme-title-row">
          <h2 class="ug-theme-name">{{ trUgTheme(currentTheme.shortZh) }}</h2>
          <div class="ug-theme-types">
            <span
              v-for="(tk, idx) in currentTheme.types"
              :key="tk"
              class="pc-type-pill"
              :data-type="tk"
              :style="getTypeStyle(tk)"
            >
              {{ typeName(tk, currentTheme.typesZh[idx]) }}
            </span>
          </div>
        </div>

        <details class="ug-rules-fold">
          <summary>
            {{
              tf('体力规则：基础 {b} 趟/日 · 满 {s} 槽 {m} 趟/日 · 每只每日限 1 次', 'Rules: Base {b}/day · {s} slots {m}/day · 1 trip per Pokémon/day', {
                b: data.stamina.baseDailyTrips,
                s: data.stamina.maxSlots,
                m: data.stamina.maxDailyTrips
              })
            }}
          </summary>
          <div class="ug-rules-inline" style="margin-top: 8px;">
            <span class="ug-rule-pill">
              {{ t('基础', 'Base') }} <strong>{{ tf('{n} 趟 / 日', '{n} trips / day', { n: data.stamina.baseDailyTrips }) }}</strong> ({{ tf('{n} 只不重复', '{n} unique', { n: data.stamina.baseUniqueMons }) }})
            </span>
            <span class="ug-rule-pill">
              {{ tf('满 {s} 槽', '{s} slots:', { s: data.stamina.maxSlots }) }} <strong>{{ tf('{n} 趟 / 日', '{n} trips / day', { n: data.stamina.maxDailyTrips }) }}</strong> ({{ tf('{n} 只 · 买槽 {c} 碎片', '{n} unique · unlock {c} shards', { n: data.stamina.maxUniqueMons, c: data.stamina.slotCosts.join(' / ') }) }})
            </span>
            <span class="ug-rule-pill is-warn">
              {{ t('每只每日限 1 次 · 不可当天重复派遣', '1 trip per Pokémon per day · no daily repeats') }}
            </span>
          </div>
        </details>
      </div>

      <!-- 二级横幅列表：冲层配置 / 懒人有啥上啥 -->
      <div class="ug-sub-banners" role="tablist" :aria-label="t('切换副本板块', 'Switch View')">
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'push'"
          class="ug-sub-banner"
          :class="{ active: viewMode === 'push' }"
          @click="viewMode = 'push'"
        >
          <strong>{{ t('冲层配置', 'Optimal Push Teams') }}</strong>
          <span>{{ t('每副本 2 队（全 6 副本 36 只互不重复）· 裸 R0 与满配 R5 对比', '2 teams/theme (36 unique across 6 themes) · Bare R0 vs Maxed R5') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'pool'"
          class="ug-sub-banner"
          :class="{ active: viewMode === 'pool' }"
          @click="viewMode = 'pool'"
        >
          <strong>{{ t('懒人有啥上啥', 'Flexible Pool Picks') }}</strong>
          <span>{{ tf('共 {n} 只 · 手头有哪只任选 3 只出战', '{n} candidates · pick any 3 you own', { n: activePool.length }) }}</span>
        </button>
      </div>
    </div>

    <!-- 主内容面板 -->
    <div class="pc-panel">
      <div class="ug-section-head">
        <div class="ug-section-title-group">
          <strong>
            {{ trUgTheme(currentTheme.shortZh) }} · {{ viewMode === 'push' ? t('冲层配置', 'Optimal Push Teams') : t('懒人有啥上啥', 'Flexible Pool Picks') }}
          </strong>
        </div>

        <div class="ug-toolbar-right">
          <!-- 含传说 / 不含传说开关 -->
          <div class="pc-seg" role="group" :aria-label="t('切换是否包含传说宝可梦', 'Include Legendaries Toggle')">
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: includeLegend }"
              @click="includeLegend = true"
            >
              {{ t('含传说（全池混编）', 'With Legendaries') }}
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: !includeLegend }"
              @click="includeLegend = false"
            >
              {{ t('不含传说（纯非传说）', '0-Legendary') }}
            </button>
          </div>
        </div>
      </div>

      <!-- 视图一：冲层配置 -->
      <div v-if="viewMode === 'push'" class="ug-push-wrap">
        <details v-if="activeSchedule" class="pc-details ug-sched-details">
          <summary>
            {{
              tf(
                '全 6 副本 12 趟排班与收益汇总（{n} 碎片等值 · 4 槽 × 3 轮最长 {d}，24h 内打完）',
                '12-Trip Schedule & Total Yield ({n} Shard Eq. · Longest 4×3 slot {d})',
                { n: activeSchedule.totalShardEq, d: formatDuration(activeSchedule.maxSlotMin) }
              )
            }}
          </summary>
          <div class="ug-sched-kpis" style="margin-bottom: 12px;">
            <div class="pc-kpi">
              <div class="pc-kpi-label">{{ t('全 6 副本 12 趟总收益', '12-Trip Total Yield') }}</div>
              <div class="pc-kpi-val ok">{{ tf('{n} 碎片等值', '{n} Shard Eq.', { n: activeSchedule.totalShardEq }) }}</div>
              <div class="pc-meta">{{ t('36 只互不重复，每副本 2 队', '36 unique · 2 teams/theme') }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">{{ t('4 槽 × 3 轮最长槽位', 'Longest Slot (4×3)') }}</div>
              <div class="pc-kpi-val">{{ formatDuration(activeSchedule.maxSlotMin) }}</div>
              <div class="pc-meta">{{ tf('4 槽均摊 {d} · 远低于 24 小时', 'Avg {d}/slot · under 24h', { d: formatDuration(Math.round(activeSchedule.totalDurationMin / 4)) }) }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">{{ t('最坏 3 趟同槽耗时', 'Worst 3-Trip Slot') }}</div>
              <div class="pc-kpi-val">{{ formatDuration(activeSchedule.worst3Min) }}</div>
              <div class="pc-meta">{{ t('任意 3 队撞槽仍可在 24 小时内打完', 'Any 3 trips still finish within 24h') }}</div>
            </div>
          </div>
          <div class="ug-slots-grid">
            <div v-for="slot in activeSchedule.slots" :key="`sl-${slot.slotNo}`" class="ug-slot-box">
              <div class="ug-slot-head">
                <strong>{{ tf('第 {n} 槽位（3 轮）', 'Slot {n} (3 Rounds)', { n: slot.slotNo }) }}</strong>
                <span class="pc-badge pc-badge-ok">{{ formatDuration(slot.totalMin) }} · {{ tf('{s} 碎片等值', '{s} Shard Eq.', { s: slot.totalShardEq }) }}</span>
              </div>
              <div class="ug-slot-trips">
                <div v-for="(tr, idx) in slot.trips" :key="`tr-${slot.slotNo}-${idx}`" class="ug-slot-trip">
                  <span>{{ tf('第 {r} 轮', 'R{r}', { r: idx + 1 }) }} · <strong>{{ trUgTheme(tr.themeZh) }} {{ tf('队 {t}', 'Team {t}', { t: tr.tierNo }) }}</strong> ({{ tf('{f} 层起', 'from {f}F', { f: tr.fromFloor }) }})</span>
                  <span class="pc-meta">{{ formatDuration(tr.durationMin) }} · {{ tf('{s} 碎片等值', '{s} Eq.', { s: tr.shardEq }) }}</span>
                </div>
              </div>
            </div>
          </div>
        </details>

        <div v-else class="ug-push-note pc-meta">
          {{
            tf(
              '满 4 槽每日共 {n} 趟、轮转覆盖 6 大副本（每副本约 2 趟），全 6 副本共 12 队 36 只宝可梦跨副本互不重复。两支队伍按单趟「碎片 + 晶洞折算碎片」总期望最大搭配（最高 500 层）。',
              '4 slots allow {n} daily trips across 6 themes (2 teams each, 36 unique Pokémon total), optimized for max shard + geode value (up to 500F).',
              { n: data.stamina.maxDailyTrips }
            )
          }}
        </div>

        <div class="ug-teams-grid">
          <article
            v-for="tm in activePushTeams"
            :key="`pt-${currentTheme.key}-${includeLegend ? 'leg' : 'non'}-${tm.tierNo}`"
            class="ug-team-card"
          >
            <header class="ug-tc-head">
              <div class="ug-tc-title">
                <strong>{{ tf('第 {n} 冲层队', 'Push Team #{n}', { n: tm.tierNo }) }}</strong>
                <span
                  class="pc-badge"
                  :class="tm.legendCount > 0 ? 'pc-badge-purple' : 'pc-badge-neutral'"
                >
                  {{ teamCompLabel(tm.legendCount) }}
                </span>
              </div>
              <span class="pc-badge pc-badge-ok">{{ tf('满配收益最大：第 {f} 层起', 'Best Maxed Start: {f}F', { f: tm.r5.bestFromFloor }) }}</span>
            </header>

            <!-- 裸 R0 无味 vs 拉满极限 R5 双行对比 -->
            <div class="ug-push-compare">
              <div class="ug-tier-box">
                <div class="ug-tier-head">
                  <span class="pc-tag">{{ t('裸 R0 无味', 'Bare R0 Neutral') }}</span>
                  <span class="pc-meta">{{ tf('收益最大：第 {f} 层起', 'Best Start: {f}F', { f: tm.r0.bestFromFloor }) }}</span>
                </div>
                <div class="ug-tier-nums">
                  <strong>{{ tf('均 {f} 层', 'Avg {f}F', { f: tm.r0.avgFloor }) }}</strong>
                  <span class="pc-meta">({{ tf('最高 {f}', 'Max {f}F', { f: tm.r0.maxFloor }) }})</span>
                  <span class="pc-meta">· {{ tf('约 {s} 碎片等值', '~{s} Shard Eq.', { s: tm.r0.shardEq }) }} · {{ formatDuration(tm.r0.durationMin) }}</span>
                </div>
              </div>

              <div class="ug-tier-box is-maxed">
                <div class="ug-tier-head">
                  <span class="pc-badge pc-badge-ok">{{ t('拉满极限（R5 · 单味 +20% · 非传说异色）', 'Maxed (R5 · +20% Taste · Shiny Regular)') }}</span>
                </div>
                <div class="ug-tier-nums">
                  <strong class="ok-val">{{ tf('均 {f} 层', 'Avg {f}F', { f: tm.r5.avgFloor }) }}</strong>
                  <span class="pc-meta">({{ tf('最高 {m} · 1 层起均 {f} 层', 'Max {m}F · from 1F avg {f}F', { m: tm.r5.maxFloor, f: tm.r5.from1AvgFloor }) }})</span>
                  <span class="pc-meta">· {{ tf('约 {s} 碎片等值', '~{s} Shard Eq.', { s: tm.r5.shardEq }) }} · {{ formatDuration(tm.r5.durationMin) }} · {{ tm.r5.shardEqPerHour }}/h</span>
                </div>
              </div>
            </div>

            <div class="ug-team-3">
              <PokemonSlot
                v-for="(id, idx) in tm.ids"
                :key="`ptm-${currentTheme.key}-${tm.tierNo}-${id}`"
                :id="id"
                :name="pokeName(id, shortName(tm.namesZh[idx]))"
                :slot-no="idx + 1"
                :badge-text="tm.isLegends[idx] ? t('传说', 'Legend') : undefined"
                badge-tone="purple"
                :sub-text="`${trFlavor(tm.flavors[idx])} +20%${tm.isLegends[idx] ? '' : t(' · 闪光', ' · Shiny')}`"
                variant="card"
              />
            </div>

            <details v-if="tm.r0.byFromFloor?.length" class="pc-details ug-start-details">
              <summary>{{ t('裸 R0 无味起步层收益对照（1 / 25 / 50 / 75 层）', 'Bare R0 Start Floor Comparison (1 / 25 / 50 / 75F)') }}</summary>
              <div class="pc-table-wrap">
                <table class="pc-table ug-start-table">
                  <thead>
                    <tr>
                      <th>{{ t('起步', 'Start') }}</th>
                      <th>{{ t('均/最高', 'Avg/Max') }}</th>
                      <th>{{ t('碎片', 'Shards') }}</th>
                      <th>{{ t('传洞', 'Leg.G') }}</th>
                      <th>{{ t('等值', 'Eq.') }}</th>
                      <th>{{ t('耗时', 'Time') }}</th>
                      <th>{{ t('时效', 'Eq/h') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in tm.r0.byFromFloor"
                      :key="row.fromFloor"
                      :class="{ 'is-best-row': row.fromFloor === tm.r0.bestFromFloor }"
                    >
                      <td class="pc-num">
                        <strong>{{ row.fromFloor }}F</strong>
                        <span v-if="row.fromFloor === tm.r0.bestFromFloor" class="pc-badge pc-badge-ok ug-opt-tag">{{ t('最优', 'Best') }}</span>
                      </td>
                      <td class="pc-num">{{ row.avgFloor }}/{{ row.maxFloor }}</td>
                      <td class="pc-num">{{ row.directShards }}</td>
                      <td class="pc-num">{{ row.g3 }}</td>
                      <td class="pc-num"><strong>{{ row.shardEq }}</strong></td>
                      <td class="pc-num">{{ formatDuration(row.durationMin) }}</td>
                      <td class="pc-num">{{ row.shardEqPerHour }}/h</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>

            <details v-if="tm.r5.byFromFloor?.length" class="pc-details ug-start-details">
              <summary>{{ t('拉满 R5 起步层收益对照（1 / 25 / 50 / 75 / 100 / 150 层）', 'Maxed R5 Start Floor Comparison (1–150F)') }}</summary>
              <div class="pc-table-wrap">
                <table class="pc-table ug-start-table">
                  <thead>
                    <tr>
                      <th>{{ t('起步', 'Start') }}</th>
                      <th>{{ t('均/最高', 'Avg/Max') }}</th>
                      <th>{{ t('碎片', 'Shards') }}</th>
                      <th>{{ t('传洞', 'Leg.G') }}</th>
                      <th>{{ t('等值', 'Eq.') }}</th>
                      <th>{{ t('耗时', 'Time') }}</th>
                      <th>{{ t('时效', 'Eq/h') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in tm.r5.byFromFloor"
                      :key="row.fromFloor"
                      :class="{ 'is-best-row': row.fromFloor === tm.r5.bestFromFloor }"
                    >
                      <td class="pc-num">
                        <strong>{{ row.fromFloor }}F</strong>
                        <span v-if="row.fromFloor === tm.r5.bestFromFloor" class="pc-badge pc-badge-ok ug-opt-tag">{{ t('最优', 'Best') }}</span>
                      </td>
                      <td class="pc-num">{{ row.avgFloor }}/{{ row.maxFloor }}</td>
                      <td class="pc-num">{{ row.directShards }}</td>
                      <td class="pc-num">{{ row.g3 }}</td>
                      <td class="pc-num"><strong>{{ row.shardEq }}</strong></td>
                      <td class="pc-num">{{ formatDuration(row.durationMin) }}</td>
                      <td class="pc-num">{{ row.shardEqPerHour }}/h</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>
          </article>
        </div>
      </div>

      <!-- 视图二：懒人有啥上啥（宽敞 4 列卡片，纯选将名单） -->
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
              <span v-if="m.isLegend" class="pc-badge pc-badge-purple">{{ t('传说', 'Legend') }}</span>
              <span v-else class="pc-tag">{{ t('可刷异色', 'Shinyable') }}</span>
            </div>
          </div>

          <div class="ug-mon-main">
            <button
              type="button"
              class="ug-mon-avatar"
              :title="tf('打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: pokeName(m.id, shortName(m.nameZh)) })"
              :aria-label="tf('打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: pokeName(m.id, shortName(m.nameZh)) })"
              @click="openQuickDex(m.id)"
            >
              <img
                v-if="(failedSpriteIds[m.id] || 0) < 2"
                :src="spriteUrl(m.id)"
                :alt="pokeName(m.id, shortName(m.nameZh))"
                width="64"
                height="64"
                class="ug-mon-sprite"
                loading="lazy"
                decoding="async"
                @error="onSpriteError(m.id)"
              />
              <span v-else class="ug-mon-fallback">{{ pokeName(m.id, shortName(m.nameZh)).slice(0, 1) }}</span>
            </button>

            <div class="ug-mon-info">
              <div class="ug-mon-name">{{ pokeName(m.id, shortName(m.nameZh)) }}</div>
              <div class="ug-mon-types">
                <span
                  v-for="(tk, ti) in m.types"
                  :key="tk"
                  class="pc-type-pill"
                  :data-type="tk"
                  :style="getTypeStyle(tk)"
                >
                  {{ typeName(tk, m.typesZh[ti]) }}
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

.ug-rules-fold {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.ug-rules-fold summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--vp-c-text-2);
  user-select: none;
}

.ug-rules-fold summary:hover {
  color: var(--vp-c-brand-1);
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

/* 二级横幅列表（双格对称并列） */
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
  text-align: center;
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

/* 内容面板头 + 开关组 */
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

.ug-toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* 2 列宽敞队卡 */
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

/* 冲层视图：R0 vs R5 对比框 */
.ug-push-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ug-push-note {
  padding: 8px 12px;
  border-radius: var(--pc-r-sm);
  border: 1px dashed var(--pc-border);
  background: var(--vp-c-bg);
}

.ug-sched-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ug-sched-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 780px) {
  .ug-sched-kpis {
    grid-template-columns: 1fr;
  }
}

.ug-sched-details {
  margin-top: 0;
}

.ug-slots-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 820px) {
  .ug-slots-grid {
    grid-template-columns: 1fr;
  }
}

.ug-slot-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
}

.ug-slot-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-sm);
}

.ug-slot-trips {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ug-slot-trip {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 4px 8px;
  font-size: var(--pc-fs-xs);
  font-variant-numeric: tabular-nums;
}

.ug-push-compare {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ug-tier-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 12px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
}

.ug-tier-box.is-maxed {
  border-color: var(--pc-ok-bg);
  background: var(--pc-ok-bg);
}

.ug-tier-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.ug-tier-nums {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  font-size: var(--pc-fs-sm);
  font-variant-numeric: tabular-nums;
}

.ok-val {
  color: var(--pc-ok);
  font-size: var(--pc-fs-md);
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

.ug-start-details {
  margin-top: 0;
}

.ug-start-table th,
.ug-start-table td {
  padding: 6px 5px;
  font-size: 11.5px;
  white-space: nowrap;
}

.ug-opt-tag {
  margin-left: 3px;
  padding: 0 5px;
  font-size: 10.5px;
}

/* 懒人有啥上啥：桌面 4 列宽敞大卡，充分分行 */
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
