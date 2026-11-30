<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import candyData from '../../data/candy-factory.json';
import {
  candyGoal,
  initTeamIconSize,
  teamIconSize,
  type TeamIconSizeKey
} from '../utils/pageContext';
import { getTypeTextColor } from '../utils/typeColor';
import { openQuickDex } from '../utils/quickDex';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

type TierKey = 'r0' | 't20' | 'r2' | 'r5';

interface TierRunStat {
  avg: number;
  min: number;
  max: number;
  pass50Rate: number;
  xl: number;
  big: number;
  rare: number;
  totalXp: number;
  sellGold: number;
}

interface UnivPerType {
  type: string;
  typeZh: string;
  color: string;
  avg: number;
  min: number;
  max: number;
  pass50Rate: number;
  xl: number;
  big: number;
  totalXp: number;
  sellGold: number;
}

interface UnivTierStat {
  avgFloor: number;
  worstFloor: number;
  worstMinFloor: number;
  worstType: string;
  worstTypeZh: string;
  bestFloor: number;
  bestType: string;
  bestTypeZh: string;
  pass50Types: number;
  fullPass50Types: number;
  overallPass50Rate: number;
  avgBig: number;
  avgXp: number;
  avgSellGold: number;
  perType: UnivPerType[];
}

interface BaselineTeam {
  id: string;
  tierTag: string;
  title: string;
  featured?: boolean;
  recommendedTier: TierKey;
  note: string;
  ids: number[];
  namesZh: string[];
  flavors: string[];
  isLegendFlags: boolean[];
  tiers: Record<TierKey, UnivTierStat>;
}

interface TypeTeam {
  ids: number[];
  namesZh: string[];
  flavors: string[];
  isLegendFlags: boolean[];
  tiers: Record<TierKey, TierRunStat>;
}

interface SubMon {
  id: number;
  nameZh: string;
  flavorZh: string;
  isLegend: boolean;
  soloR2: number;
}

interface TypeGuide {
  type: string;
  typeZh: string;
  color: string;
  enemy: {
    poolSize: number;
    bestOffTypes: { key: string; zh: string; avgMult: number; superPct: number }[];
    resistTypes: { key: string; zh: string; mult: number }[];
    topFoes: { id: number; nameZh: string; typesZh: string[] }[];
  };
  legendTeam: TypeTeam;
  nonLegendTeam: TypeTeam;
  legSubs: SubMon[];
  nonLegSubs: SubMon[];
}

interface MilestoneRow {
  floor: number;
  enemyLv: number;
  enemyRank: number;
  enemyMult: number;
  stepCandyId: string;
  stepCandyQty: number;
  stepDoubled: boolean;
  cumXl: number;
  cumBig: number;
  cumRare: number;
  totalXp: number;
  sellGold: number;
  tag: string;
}

interface ShopRow {
  id: string;
  nameZh: string;
  xp: number;
  baseXp: number;
  price: number;
  sellPrice: number;
  badges: number;
  xpPerGold: number;
}

const data = candyData as unknown as {
  mechanics: Record<string, any>;
  tierLabels: { key: TierKey; label: string }[];
  milestones: MilestoneRow[];
  baselineTeams: BaselineTeam[];
  universalHigh: { legend: BaselineTeam; nonLegend: BaselineTeam };
  specSummary: Record<
    TierKey,
    {
      specLegAvgFloor: number;
      univLegAvgFloor: number;
      legFloorGain: number;
      specLegAvgBig: number;
      univLegAvgBig: number;
      specNonLegAvgFloor: number;
      univNonLegAvgFloor: number;
      nonLegFloorGain: number;
      specNonLegAvgBig: number;
      univNonLegAvgBig: number;
    }
  >;
  types: TypeGuide[];
  candyShop: ShopRow[];
};

const ICON_SIZES: { key: TeamIconSizeKey; label: string }[] = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' }
];

onMounted(() => {
  initTeamIconSize();
});

const activeGoal = candyGoal;
const baseTier = ref<TierKey>('r0');
const expandedBaseIds = ref<Record<string, boolean>>({});

const highTier = ref<TierKey>('r2');
const highKind = ref<'legend' | 'nonLegend'>('legend');
const selectedTypeKey = ref<string>('grass');
const showMilestones = ref(false);
const showTypeRanking = ref(false);
const copiedKey = ref('');

const currentType = computed<TypeGuide>(
  () => data.types.find((t) => t.type === selectedTypeKey.value) || data.types[0]
);

const activeHighTeam = computed<TypeTeam>(() =>
  highKind.value === 'legend' ? currentType.value.legendTeam : currentType.value.nonLegendTeam
);

const activeHighStat = computed<TierRunStat>(() => activeHighTeam.value.tiers[highTier.value]);

const activeSubs = computed<SubMon[]>(() =>
  highKind.value === 'legend' ? currentType.value.legSubs : currentType.value.nonLegSubs
);

const currentSpecSummary = computed(() => data.specSummary[highTier.value]);

const sortedTypesByFloor = computed(() => {
  const tk = highTier.value;
  return [...data.types].sort((a, b) => {
    const fa = highKind.value === 'legend' ? a.legendTeam.tiers[tk].avg : a.nonLegendTeam.tiers[tk].avg;
    const fb = highKind.value === 'legend' ? b.legendTeam.tiers[tk].avg : b.nonLegendTeam.tiers[tk].avg;
    return fb - fa;
  });
});

const bestHighType = computed(() => sortedTypesByFloor.value[0]);

function shortName(name: string) {
  return name
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/^骑拉帝纳[（(]起源形态[）)]$/, '起源骑拉帝纳')
    .replace(/^土地云[（(]灵兽形态[）)]$/, '灵兽土地云')
    .replace(/^盖诺赛克特[（(]([^）)]+)[）)]$/, '盖诺赛克特')
    .replace(/^洛托姆[（(]加热形态[）)]$/, '加热洛托姆');
}

function buildCaptions(flavors: string[], isLegendFlags: boolean[], tk: TierKey) {
  return flavors.map((fl, i) => {
    const isLeg = isLegendFlags[i];
    if (tk === 'r0') return '裸 R0';
    if (tk === 't20') return `${fl}+20%·R0`;
    const r = tk === 'r5' ? 'R5' : 'R2';
    return isLeg ? `${fl}+20%·${r}` : `闪·${fl}+20%·${r}`;
  });
}

function fmtNum(n: number) {
  return Math.round(n).toLocaleString();
}

function fmtXp(n: number) {
  if (n >= 100000000) return `${(n / 100000000).toFixed(2)} 亿 XP`;
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 万 XP`;
  return `${fmtNum(n)} XP`;
}

function fmtGold(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 万 ₽`;
  return `${fmtNum(n)} ₽`;
}

function toggleExpandBase(id: string) {
  expandedBaseIds.value = {
    ...expandedBaseIds.value,
    [id]: !expandedBaseIds.value[id]
  };
}

function selectTypeAndScroll(typeKey: string) {
  selectedTypeKey.value = typeKey;
  if (typeof window !== 'undefined') {
    const el = document.getElementById('cf-high-detail');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function copyTeam(key: string, label: string, names: string[]) {
  try {
    await navigator.clipboard.writeText(`${label}：${names.map(shortName).join(' / ')}`);
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1500);
  } catch {
    // 忽略无剪贴板权限环境
  }
}

function passTone(stat: UnivTierStat) {
  if (stat.fullPass50Types === 18) return 'pc-badge-ok';
  if (stat.pass50Types >= 16) return 'pc-badge-warn';
  return 'pc-badge-neutral';
}

function perTypeCellClass(pt: UnivPerType) {
  if (pt.pass50Rate === 100) return 'is-ok';
  if (pt.avg >= 50) return 'is-tight';
  return 'is-short';
}
</script>

<template>
  <div class="cf-wrap">
    <!-- 移动端双目标切换（桌面端与顶栏同步） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="切换糖果工厂攻略目标" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="activeGoal === 'baseline'"
        class="pc-tab"
        :class="{ active: activeGoal === 'baseline' }"
        @click="activeGoal = 'baseline'"
      >
        50 层低保
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeGoal === 'high'"
        class="pc-tab"
        :class="{ active: activeGoal === 'high' }"
        @click="activeGoal = 'high'"
      >
        冲击高层
      </button>
    </div>

    <!-- 双目标速览切换卡片 -->
    <div class="cf-goal-grid" role="tablist" aria-label="选择攻略目标">
      <button
        type="button"
        role="tab"
        :aria-selected="activeGoal === 'baseline'"
        class="cf-goal-card"
        :class="{ active: activeGoal === 'baseline' }"
        @click="activeGoal = 'baseline'"
      >
        <div class="cf-goal-head">
          <span class="cf-goal-num">目标 1</span>
          <strong>50 层低保 · 拿满 25 颗神奇糖</strong>
          <span class="pc-badge pc-badge-purple">免每日换队</span>
        </div>
        <p class="cf-goal-desc">
          每 10 层送 5 颗神奇糖，打过 49 层进 50 层营地即满额（顺带 51 XL + 22 特大糖）。一套通用 6 人队通吃全 18 属性。
        </p>
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeGoal === 'high'"
        class="cf-goal-card"
        :class="{ active: activeGoal === 'high' }"
        @click="activeGoal = 'high'"
      >
        <div class="cf-goal-head">
          <span class="cf-goal-num">目标 2</span>
          <strong>冲击高层 · 爆特大经验糖</strong>
          <span class="pc-badge pc-badge-ok">最高 {{ bestHighType?.legendTeam.tiers.r5.avg }} 层</span>
        </div>
        <p class="cf-goal-desc">
          56 层起特大经验糖每 5 层复利 +21%，60/70/80/90/100 整十层满神奇糖后触发特大糖 ×2。按当日 18 属性针对性配队冲层。
        </p>
      </button>
    </div>

    <!-- ==================== 目标 1：50 层低保 ==================== -->
    <template v-if="activeGoal === 'baseline'">
      <!-- 核心规则 4 格 KPI -->
      <div class="pc-panel">
        <div class="cf-kpi-grid">
          <div class="pc-kpi">
            <div class="pc-kpi-label">解锁与轮换</div>
            <div class="pc-kpi-val">每日 1 次 · 6 人出战</div>
            <div class="pc-meta">{{ data.mechanics.unlock }} · 每日轮换 18 属性之一</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">神奇糖低保线</div>
            <div class="pc-kpi-val ok">50 层满 25 颗</div>
            <div class="pc-meta">F10/20/30/40/50 各 +5 颗 · 每 5 层营地满血</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">50 层附带经验糖</div>
            <div class="pc-kpi-val">51 XL + 22 特大糖</div>
            <div class="pc-meta">约 2,085 万 XP · 卖店 <span class="cf-nowrap">114 万 ₽</span></div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">1~49 层敌方强度</div>
            <div class="pc-kpi-val">Lv.80 → 97 · R0</div>
            <div class="pc-meta">60 层前无升阶 · F20/40/60 解锁 3 款头像框</div>
          </div>
        </div>
      </div>

      <!-- 3 档免换队低保通用阵容 -->
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 14px;">
          <div>
            <span>全 18 属性通用低保配队（3 档门槛）</span>
            <span class="pc-meta" style="margin-left: 8px;">传说锁非闪 · 口味按图鉴单味 +20%</span>
          </div>
          <div class="cf-controls">
            <div class="pc-seg" role="group" aria-label="切换参考练度">
              <button
                v-for="t in data.tierLabels"
                :key="t.key"
                type="button"
                class="pc-seg-btn"
                :class="{ active: baseTier === t.key }"
                @click="baseTier = t.key"
              >
                {{ t.label }}
              </button>
            </div>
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

        <div class="cf-list">
          <article
            v-for="bt in data.baselineTeams"
            :key="bt.id"
            class="cf-card"
            :class="{ featured: bt.featured }"
          >
            <div class="cf-head">
              <div class="cf-head-left">
                <span class="cf-tier-tag">{{ bt.tierTag }}</span>
                <strong class="cf-title">{{ bt.title }}</strong>
              </div>
              <div class="cf-badges">
                <span class="pc-badge" :class="passTone(bt.tiers[baseTier])">
                  稳过 50 层：{{ bt.tiers[baseTier].fullPass50Types }}/18 属性
                </span>
                <span class="pc-badge pc-badge-neutral">
                  全属性均 {{ bt.tiers[baseTier].avgFloor }} 层
                </span>
                <span class="pc-tag">
                  短板：{{ bt.tiers[baseTier].worstTypeZh }} {{ bt.tiers[baseTier].worstFloor }} 层
                </span>
                <span class="pc-tag">
                  均产特大×{{ bt.tiers[baseTier].avgBig }}（{{ fmtXp(bt.tiers[baseTier].avgXp) }}）
                </span>
                <button
                  type="button"
                  class="pc-btn pc-btn-sm"
                  @click="copyTeam(`base-${bt.id}`, bt.title, bt.namesZh)"
                >
                  {{ copiedKey === `base-${bt.id}` ? '已复制' : '复制队伍' }}
                </button>
              </div>
            </div>

            <TeamAvatarStrip
              :ids="bt.ids"
              :names="bt.namesZh.map(shortName)"
              :captions="buildCaptions(bt.flavors, bt.isLegendFlags, baseTier)"
              show-order
            />

            <div class="cf-foot-row">
              <span class="cf-note">{{ bt.note }}</span>
              <button
                type="button"
                class="cf-expand-btn"
                @click="toggleExpandBase(bt.id)"
              >
                {{ expandedBaseIds[bt.id] ? '收起 18 属性检验' : '展开 18 属性检验' }}
              </button>
            </div>

            <div v-if="expandedBaseIds[bt.id]" class="cf-type-check-grid">
              <div
                v-for="pt in bt.tiers[baseTier].perType"
                :key="`${bt.id}-${pt.type}`"
                class="cf-type-check-cell"
                :class="perTypeCellClass(pt)"
              >
                <span class="cf-dot" :style="{ backgroundColor: pt.color }" />
                <span class="cf-tc-name">{{ pt.typeZh }}</span>
                <strong class="cf-tc-val">{{ pt.avg }}层</strong>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- 商店经验糖果性价比与卖店对照 -->
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>商店经验糖果与卖店价值对照</span>
          <span class="pc-meta">v0.5.191 实装经验为基数 ×0.6 · 8 徽章特大糖性价比是 S 糖 12.5 倍</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>道具</th>
                <th>单颗实得经验</th>
                <th>商店买入价</th>
                <th>每金币经验</th>
                <th>卖店回收价</th>
                <th>解锁徽章</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in data.candyShop" :key="c.id">
                <td><strong>{{ c.nameZh }}</strong></td>
                <td class="pc-num">{{ fmtNum(c.xp) }} XP</td>
                <td class="pc-num">{{ fmtNum(c.price) }} ₽</td>
                <td class="pc-num">
                  <span class="pc-badge" :class="c.xpPerGold >= 3 ? 'pc-badge-ok' : 'pc-badge-neutral'">
                    {{ c.xpPerGold }} XP/元
                  </span>
                </td>
                <td class="pc-num">{{ fmtNum(c.sellPrice) }} ₽</td>
                <td class="pc-num">{{ c.badges }} 枚</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- ==================== 目标 2：冲击高层 ==================== -->
    <template v-else>
      <!-- 每日 18 属性选择器与专属冲层配队 -->
      <div id="cf-high-detail" class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>按今日属性选冲层 6 人队（全 18 属性轮换）</span>
          <div class="cf-controls">
            <div class="pc-seg" role="group" aria-label="切换含传说或纯非传说">
              <button
                type="button"
                class="pc-seg-btn"
                :class="{ active: highKind === 'legend' }"
                @click="highKind = 'legend'"
              >
                含传说顶配
              </button>
              <button
                type="button"
                class="pc-seg-btn"
                :class="{ active: highKind === 'nonLegend' }"
                @click="highKind = 'nonLegend'"
              >
                纯非传说
              </button>
            </div>
            <div class="pc-seg" role="group" aria-label="切换参考练度">
              <button
                v-for="t in data.tierLabels"
                :key="t.key"
                type="button"
                class="pc-seg-btn"
                :class="{ active: highTier === t.key }"
                @click="highTier = t.key"
              >
                {{ t.label }}
              </button>
            </div>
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

        <!-- 18 属性彩色快选网格 -->
        <div class="cf-type-grid" role="tablist" aria-label="选择今日糖果工厂属性">
          <button
            v-for="tp in data.types"
            :key="tp.type"
            type="button"
            role="tab"
            :aria-selected="selectedTypeKey === tp.type"
            class="cf-type-btn"
            :class="{ active: selectedTypeKey === tp.type }"
            :style="{ '--tp-color': tp.color }"
            @click="selectedTypeKey = tp.type"
          >
            <span class="cf-dot" :style="{ backgroundColor: tp.color }" />
            <strong class="cf-tb-name">{{ tp.typeZh }}</strong>
            <span class="cf-tb-fl">
              {{ (highKind === 'legend' ? tp.legendTeam : tp.nonLegendTeam).tiers[highTier].avg }}层
            </span>
          </button>
        </div>

        <!-- 选中属性敌池与配队详情 -->
        <div class="cf-detail-box">
          <div class="cf-detail-top">
            <div class="cf-detail-title">
              <span
                class="pc-type-pill cf-type-pill-lg"
                :style="{ backgroundColor: currentType.color, color: getTypeTextColor(currentType.type) }"
              >
                {{ currentType.typeZh }}属性日
              </span>
              <span class="pc-meta">敌池 {{ currentType.enemy.poolSize }} 种终极形态</span>
              <div class="cf-counter-chips">
                <span class="pc-meta">进攻优先：</span>
                <span
                  v-for="ot in currentType.enemy.bestOffTypes"
                  :key="ot.key"
                  class="pc-tag"
                >
                  {{ ot.zh }} ×{{ ot.avgMult }}
                </span>
              </div>
              <div v-if="currentType.enemy.resistTypes.length" class="cf-counter-chips">
                <span class="pc-meta">联防抗性：</span>
                <span
                  v-for="rt in currentType.enemy.resistTypes.slice(0, 4)"
                  :key="rt.key"
                  class="pc-tag"
                >
                  {{ rt.zh }}{{ rt.mult === 0 ? '免疫' : '半减' }}
                </span>
              </div>
            </div>

            <div class="cf-foes-inline">
              <span class="pc-meta">敌池强敌：</span>
              <button
                v-for="f in currentType.enemy.topFoes"
                :key="f.id"
                type="button"
                class="cf-foe-chip"
                :title="`打开 ${f.nameZh} 临时图鉴`"
                @click="openQuickDex(f.id)"
              >
                {{ shortName(f.nameZh) }}
              </button>
            </div>
          </div>

          <!-- 主力 6 人阵容卡片 -->
          <div class="cf-card featured">
            <div class="cf-head">
              <div class="cf-head-left">
                <span class="cf-tier-tag">{{ highKind === 'legend' ? '含传说顶配' : '纯非传说' }}</span>
                <strong class="cf-title">{{ currentType.typeZh }}属性日 · 推荐冲层 6 人队</strong>
              </div>
              <div class="cf-badges">
                <span class="pc-badge pc-badge-ok">
                  均 {{ activeHighStat.avg }} 层（{{ activeHighStat.min }}~{{ activeHighStat.max }}）
                </span>
                <span class="pc-badge pc-badge-purple">
                  特大×{{ activeHighStat.big }} + XL×{{ activeHighStat.xl }}
                </span>
                <span class="pc-tag">{{ fmtXp(activeHighStat.totalXp) }}</span>
                <span class="pc-tag">卖店 {{ fmtGold(activeHighStat.sellGold) }}</span>
                <button
                  type="button"
                  class="pc-btn pc-btn-sm"
                  @click="copyTeam(`high-${currentType.type}-${highKind}`, `${currentType.typeZh}属性日冲层队`, activeHighTeam.namesZh)"
                >
                  {{ copiedKey === `high-${currentType.type}-${highKind}` ? '已复制' : '复制队伍' }}
                </button>
              </div>
            </div>

            <TeamAvatarStrip
              :ids="activeHighTeam.ids"
              :names="activeHighTeam.namesZh.map(shortName)"
              :captions="buildCaptions(activeHighTeam.flavors, activeHighTeam.isLegendFlags, highTier)"
              show-order
            />

            <!-- 4 档练度速览条 -->
            <div class="cf-tier-strip">
              <button
                v-for="tl in data.tierLabels"
                :key="tl.key"
                type="button"
                class="cf-tier-cell"
                :class="{ active: highTier === tl.key }"
                @click="highTier = tl.key"
              >
                <span class="cf-tc-label">{{ tl.label }}</span>
                <strong>均 {{ activeHighTeam.tiers[tl.key].avg }} 层</strong>
                <span class="pc-meta">特大×{{ activeHighTeam.tiers[tl.key].big }} · {{ fmtGold(activeHighTeam.tiers[tl.key].sellGold) }}</span>
              </button>
            </div>
          </div>

          <!-- 同属性高光替补单卡池 -->
          <div v-if="activeSubs.length" class="cf-subs-box">
            <div class="cf-subs-head">
              <strong>缺人平替候选（{{ highKind === 'legend' ? '传说替补' : '非传说替补' }}）</strong>
              <span class="pc-meta">数字为 R2 单卡推层基准</span>
            </div>
            <div class="cf-subs-grid">
              <PokemonSlot
                v-for="s in activeSubs"
                :key="`sub-${currentType.type}-${s.id}`"
                :id="s.id"
                :name="shortName(s.nameZh)"
                :caption="`${s.flavorZh}+20% · ${s.soloR2}层`"
                variant="avatar"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 底部默认折叠：高层奖励复利与敌方强度节点 -->
      <div class="pc-panel cf-collapse-panel">
        <button
          type="button"
          class="cf-collapse-trigger"
          :aria-expanded="showMilestones"
          @click="showMilestones = !showMilestones"
        >
          <div class="cf-collapse-head-left">
            <strong class="cf-collapse-title">高层奖励复利与敌方强度节点</strong>
            <span class="pc-meta">F30 起全掉特大糖 · F56 起每 5 层数量 ×1.21 · F60/70/80/90/100 整十层双倍结算</span>
          </div>
          <span class="cf-collapse-state">{{ showMilestones ? '收起' : '展开' }}</span>
        </button>

        <div v-if="showMilestones" class="cf-collapse-body">
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>到达层数</th>
                  <th>敌方强度</th>
                  <th>该层结糖</th>
                  <th>累计特大糖</th>
                  <th>累计经验（含 51 XL）</th>
                  <th>经验糖卖店价值</th>
                  <th>节点说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="m in data.milestones" :key="m.floor" :class="{ 'cf-row-key': m.floor === 50 || m.floor === 80 || m.floor === 100 }">
                  <td><strong>第 {{ m.floor }} 层</strong></td>
                  <td class="pc-num">
                    Lv.{{ m.enemyLv }}
                    <span v-if="m.enemyRank > 0">· R{{ m.enemyRank }}</span>
                    <span v-if="m.enemyMult > 1">· ×{{ m.enemyMult }}</span>
                  </td>
                  <td class="pc-num">
                    <span>{{ m.stepCandyId === 'exp-candy-xl' ? 'XL' : '特大' }}×{{ m.stepCandyQty }}</span>
                    <span v-if="m.stepDoubled" class="cf-x2-pill">×2</span>
                  </td>
                  <td class="pc-num"><strong>{{ m.cumBig }} 颗</strong></td>
                  <td class="pc-num">{{ fmtXp(m.totalXp) }}</td>
                  <td class="pc-num">{{ fmtGold(m.sellGold) }}</td>
                  <td>
                    <span v-if="m.tag" class="pc-badge" :class="m.floor === 50 ? 'pc-badge-purple' : m.stepDoubled ? 'pc-badge-ok' : 'pc-badge-neutral'">
                      {{ m.tag }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 底部默认折叠：全 18 属性冲层难易排行与特化收益 -->
      <div class="pc-panel cf-collapse-panel">
        <button
          type="button"
          class="cf-collapse-trigger"
          :aria-expanded="showTypeRanking"
          @click="showTypeRanking = !showTypeRanking"
        >
          <div class="cf-collapse-head-left">
            <strong class="cf-collapse-title">全 18 属性冲层难易排行与特化收益</strong>
            <span class="pc-meta">
              当前练度下，按属性特化比通用队平均多推
              <strong>+{{ highKind === 'legend' ? currentSpecSummary.legFloorGain : currentSpecSummary.nonLegFloorGain }} 层</strong>
              （特大糖
              <strong>{{ highKind === 'legend' ? currentSpecSummary.univLegAvgBig : currentSpecSummary.univNonLegAvgBig }} → {{ highKind === 'legend' ? currentSpecSummary.specLegAvgBig : currentSpecSummary.specNonLegAvgBig }} 颗</strong>）
            </span>
          </div>
          <span class="cf-collapse-state">{{ showTypeRanking ? '收起' : '展开' }}</span>
        </button>

        <div v-if="showTypeRanking" class="cf-collapse-body">
          <div class="pc-table-wrap">
            <table class="pc-table cf-rank-table">
              <thead>
                <tr>
                  <th>顺位</th>
                  <th>今日属性</th>
                  <th>含传说顶配</th>
                  <th>顶配特大糖</th>
                  <th>纯非传说</th>
                  <th>非传说特大糖</th>
                  <th>顶配核心阵容</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(tp, idx) in sortedTypesByFloor"
                  :key="`rk-${tp.type}`"
                  class="cf-rank-row"
                  :class="{ active: selectedTypeKey === tp.type }"
                  @click="selectTypeAndScroll(tp.type)"
                >
                  <td class="pc-num">{{ idx + 1 }}</td>
                  <td>
                    <span
                      class="pc-type-pill"
                      :style="{ backgroundColor: tp.color, color: getTypeTextColor(tp.type) }"
                    >
                      {{ tp.typeZh }}
                    </span>
                  </td>
                  <td class="pc-num"><strong>{{ tp.legendTeam.tiers[highTier].avg }} 层</strong></td>
                  <td class="pc-num">
                    <span class="pc-badge" :class="tp.legendTeam.tiers[highTier].big >= 150 ? 'pc-badge-ok' : 'pc-badge-neutral'">
                      ×{{ tp.legendTeam.tiers[highTier].big }}
                    </span>
                  </td>
                  <td class="pc-num">{{ tp.nonLegendTeam.tiers[highTier].avg }} 层</td>
                  <td class="pc-num">×{{ tp.nonLegendTeam.tiers[highTier].big }}</td>
                  <td class="cf-roster-cell">{{ tp.legendTeam.namesZh.map(shortName).join(' / ') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cf-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 双目标切换卡 */
.cf-goal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 6px;
}

@media (max-width: 760px) {
  .cf-goal-grid {
    grid-template-columns: 1fr;
  }
}

.cf-goal-card {
  text-align: left;
  padding: 14px 16px;
  border-radius: var(--pc-r-lg);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.cf-goal-card:hover {
  border-color: var(--vp-c-brand-1);
}

.cf-goal-card.active {
  background: var(--vp-c-bg);
  border-color: var(--vp-c-brand-1);
  box-shadow: inset 3px 0 0 var(--vp-c-brand-1);
}

.cf-goal-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.cf-goal-num {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 1px 7px;
  border-radius: var(--pc-r-pill);
}

.cf-goal-desc {
  margin: 0;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.55;
}

/* 4 格 KPI */
.cf-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1040px) {
  .cf-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 540px) {
  .cf-kpi-grid {
    grid-template-columns: 1fr;
  }
}

.cf-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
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

.cf-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cf-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.cf-card.featured {
  border-left: 3px solid var(--vp-c-brand-1);
}

.cf-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
}

.cf-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cf-tier-tag {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.cf-title {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.cf-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cf-foot-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--pc-border);
}

.cf-note {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
}

.cf-expand-btn {
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-brand-1);
  border-radius: var(--pc-r-sm);
  padding: 3px 10px;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.cf-expand-btn:hover {
  border-color: var(--vp-c-brand-1);
}

/* 18 属性低保校验网格 */
.cf-type-check-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

@media (max-width: 900px) {
  .cf-type-check-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .cf-type-check-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.cf-type-check-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  font-size: var(--pc-fs-xs);
}

.cf-type-check-cell.is-ok {
  background: var(--pc-ok-bg);
  border-color: transparent;
}

.cf-type-check-cell.is-tight {
  background: var(--pc-warn-bg);
  border-color: transparent;
}

.cf-type-check-cell.is-short {
  background: var(--pc-danger-bg);
  border-color: transparent;
}

.cf-tc-name {
  color: var(--vp-c-text-1);
}

.cf-tc-val {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.cf-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* 里程碑高亮 */
.cf-row-key td {
  background: var(--vp-c-bg-soft);
}

.cf-x2-pill {
  display: inline-block;
  margin-left: 5px;
  padding: 0 5px;
  border-radius: var(--pc-r-pill);
  background: var(--pc-ok-bg);
  color: var(--pc-ok);
  font-size: 11px;
  font-weight: 700;
}

/* 18 属性快选按钮网 */
.cf-type-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 14px;
}

@media (max-width: 960px) {
  .cf-type-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .cf-type-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.cf-type-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.cf-type-btn:hover {
  border-color: var(--tp-color, var(--vp-c-brand-1));
}

.cf-type-btn.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.cf-tb-name {
  font-size: var(--pc-fs-sm);
}

.cf-tb-fl {
  margin-left: auto;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.cf-type-btn.active .cf-tb-fl {
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

/* 选中属性详情 */
.cf-detail-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cf-detail-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.cf-detail-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.cf-type-pill-lg {
  font-size: var(--pc-fs-sm);
  padding: 2px 10px;
}

.cf-counter-chips {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.cf-foes-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cf-foe-chip {
  padding: 2px 8px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  cursor: pointer;
}

.cf-foe-chip:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

/* 4 档练度速览条 */
.cf-tier-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 780px) {
  .cf-tier-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.cf-tier-cell {
  text-align: left;
  padding: 8px 10px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-1);
}

.cf-tier-cell.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.cf-tc-label {
  color: var(--pc-muted);
}

.cf-tier-cell.active .cf-tc-label {
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

/* 替补单卡池 */
.cf-subs-box {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cf-subs-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-sm);
}

.cf-subs-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 18 属性排行表 */
.cf-rank-row {
  cursor: pointer;
}

.cf-rank-row:hover td {
  background: var(--vp-c-bg-soft);
}

.cf-rank-row.active td {
  background: var(--vp-c-brand-soft);
}

.cf-roster-cell {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  white-space: nowrap;
}

.cf-nowrap {
  white-space: nowrap;
}

/* 底部默认折叠面板 */
.cf-collapse-panel {
  padding: 0;
  overflow: hidden;
}

.cf-collapse-trigger {
  width: 100%;
  border: none;
  background: transparent;
  padding: 14px 18px;
  cursor: pointer;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
  text-align: left;
  transition: background-color 0.14s ease;
}

.cf-collapse-trigger:hover {
  background: var(--vp-c-bg);
}

.cf-collapse-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.cf-collapse-title {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.cf-collapse-state {
  padding: 2px 10px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  white-space: nowrap;
}

.cf-collapse-body {
  padding: 0 18px 16px;
}
</style>
