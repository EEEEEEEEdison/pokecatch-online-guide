<script setup lang="ts">
import { computed, ref } from 'vue';
import candyData from '../../data/candy-factory.json';
import { candyGoal } from '../utils/pageContext';
import { getTypeTextColor } from '../utils/typeColor';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const { isEn, t, tf, pokeName, typeName } = useLocale();
const { trFlavor, trTierLabel, trCandyItem } = useDomainI18n();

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
  byTier?: Record<TierKey, BaselineTeam>;
}

interface TypeTeam {
  ids: number[];
  namesZh: string[];
  flavors: string[];
  isLegendFlags: boolean[];
  tiers: Record<TierKey, TierRunStat>;
  byTier?: Record<TierKey, TypeTeam>;
  subsByTier?: Record<TierKey, SubMon[]>;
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
  legendTeamNoLegMega?: TypeTeam;
  legendTeamNoFarmedMega?: TypeTeam;
  legendTeamNoExtraMega?: TypeTeam;
  nonLegendTeam: TypeTeam;
  nonLegendTeamNoFarmedMega?: TypeTeam;
  legSubs: SubMon[];
  legSubsNoLegMega?: SubMon[];
  legSubsNoFarmedMega?: SubMon[];
  legSubsNoExtraMega?: SubMon[];
  nonLegSubs: SubMon[];
  nonLegSubsNoFarmedMega?: SubMon[];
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
  gameVersion: string;
  typeResultsVersion?: string;
  mechanics?: {
    unlock?: string;
    teamSize?: number;
    campEvery?: number;
    rareCandyStep?: number;
    rareCandyEvery?: number;
    rareCandyDailyCap?: number;
    baselineFloor?: number;
    bigCandyFromFloor?: number;
    overPayFloor?: number;
    overPayRatePct?: number;
    rewardEvery?: number;
    rankFromFloor?: number;
    frameFloors?: number[];
    firstEnemyLv?: number;
    maxDex?: number;
    regionCount?: number;
    xlXp?: number;
    bigXp?: number;
    xlSell?: number;
    bigSell?: number;
  };
  tierLabels: { key: TierKey; label: string }[];
  milestones: MilestoneRow[];
  baselineTeams: BaselineTeam[];
  baselineLegendNoLegMega?: BaselineTeam;
  baselineLegendNoFarmedMega?: BaselineTeam;
  baselineLegendNoExtraMega?: BaselineTeam;
  universalHigh: {
    legend: BaselineTeam;
    legendNoLegMega?: BaselineTeam;
    legendNoFarmedMega?: BaselineTeam;
    legendNoExtraMega?: BaselineTeam;
    nonLegend: BaselineTeam;
  };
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
  specSummaryNoLegMega?: Record<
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

const rules = data.mechanics ?? {};
const baselineFloor = rules.baselineFloor ?? 50;
const baselineMilestone = data.milestones?.find((row) => row.floor === baselineFloor);
const xlCandy = data.candyShop?.find((row) => row.id === 'exp-candy-xl');
const bigCandy = data.candyShop?.find((row) => row.id === 'exp-candy-big');
const smallCandy = data.candyShop?.find((row) => row.id === 'exp-candy-s');
const baselineXl = baselineMilestone?.cumXl ?? 51;
const baselineBig = baselineMilestone?.cumBig ?? 22;
const baselineXp = baselineMilestone?.totalXp ?? (
  baselineXl * (xlCandy?.xp ?? rules.xlXp ?? 150000) + baselineBig * (bigCandy?.xp ?? rules.bigXp ?? 600000)
);
const baselineGold = baselineMilestone?.sellGold ?? (
  baselineXl * (xlCandy?.sellPrice ?? rules.xlSell ?? 12000) + baselineBig * (bigCandy?.sellPrice ?? rules.bigSell ?? 24000)
);
const rareCandyCap = rules.rareCandyDailyCap ?? baselineMilestone?.cumRare ?? 25;
const shopRatio = bigCandy && smallCandy && bigCandy.price > 0 && smallCandy.price > 0 && smallCandy.xp > 0
  ? +((bigCandy.xp / bigCandy.price) / (smallCandy.xp / smallCandy.price)).toFixed(2)
  : null;
const typeCount = data.types.length;
const megaRules = computed(() => tf(
  '满进度敌池覆盖 {regions} 区（#1–{maxDex}）。每队最多 1 只 Mega。已升阶个体可直接超级进化并保留等阶；非传说 Mega 用常规宝石升阶，仅传说 Mega 消耗至尊宝石。R5 必给 Mega（沙奈朵、暴飞龙、烈咬陆鲨）仅在 R5 档推荐。',
  'At full progress, foes come from all {regions} regions (#1–{maxDex}). One Mega per team. Ranked Pokémon can Mega Evolve directly and keep their rank; non-legendary Megas rank up with regular rarity gems, while only Legendary Megas use Supreme Gems. The Megas unlocked at R5 (Gardevoir, Salamence, and Garchomp) are recommended only in the R5 tier.',
  { regions: rules.regionCount ?? 6, maxDex: rules.maxDex ?? 721 }
));

const BASE_TEAM_TEXT_EN: Record<string, { tierTag: string; title: string }> = {
  'non-legend': {
    tierTag: '0-Legend Transition',
    title: 'Pure Non-Legendary 6-Mon Team'
  },
  mixed: {
    tierTag: 'Half-Legend Transition',
    title: '3 Legendaries + 3 Regulars Team'
  },
  legend: {
    tierTag: 'Recommended No-Swap',
    title: 'Premium Universal 6-Mon Team (No Daily Swap)'
  }
};

function trMilestoneTag(tag: string) {
  const label = tag.replace('改掉特大糖', '开始掉落特大糖');
  if (!isEn.value) return label;
  return label
    .replace('头像框①', 'Frame ①')
    .replace('头像框②', 'Frame ②')
    .replace('头像框③', 'Frame ③')
    .replace('开始掉落特大糖', 'Mega XL Drops')
    .replace(/(\d+) 神奇糖满额/, '$1 Rare Candy Cap')
    .replace('特大糖×2', 'XL Candy ×2');
}

const activeGoal = candyGoal;
const excludeLegendMega = ref(false);
const excludeFarmedMega = ref(false);
const baseTier = ref<TierKey>('r0');
const expandedBaseIds = ref<Record<string, boolean>>({});

const highTier = ref<TierKey>('r2');
const highKind = ref<'legend' | 'nonLegend'>('legend');
const selectedTypeKey = ref<string>('grass');
const typePicker = ref<HTMLDetailsElement | null>(null);
const detailHeading = ref<HTMLElement | null>(null);
const activeTier = computed({
  get: () => activeGoal.value === 'baseline' ? baseTier.value : highTier.value,
  set(value: TierKey) {
    if (activeGoal.value === 'baseline') baseTier.value = value;
    else highTier.value = value;
  }
});
const failedKey = ref('');
const copyError = computed(() => t('未能复制，请手动复制队员名称。', 'Could not copy. Copy the names manually.'));
const copyKey = (id: string) => `${id}-${activeTier.value}-${excludeLegendMega.value}-${excludeFarmedMega.value}`;
const highCopyKey = computed(() => copyKey(`high-${currentType.value.type}-${highKind.value}`));
const copiedKey = ref('');

function getLegendVariant(tp: TypeGuide): TypeTeam {
  if (excludeLegendMega.value && excludeFarmedMega.value) {
    return tp.legendTeamNoExtraMega ?? tp.legendTeamNoLegMega ?? tp.legendTeam;
  }
  if (excludeLegendMega.value) return tp.legendTeamNoLegMega ?? tp.legendTeam;
  if (excludeFarmedMega.value) return tp.legendTeamNoFarmedMega ?? tp.legendTeam;
  return tp.legendTeam;
}

function getLegendTeam(tp: TypeGuide): TypeTeam {
  const team = getLegendVariant(tp);
  return team.byTier?.[highTier.value] ?? team;
}

function getLegSubs(tp: TypeGuide): SubMon[] {
  const subs = getLegendVariant(tp).subsByTier?.[highTier.value];
  if (subs) return subs;
  if (excludeLegendMega.value && excludeFarmedMega.value) {
    return tp.legSubsNoExtraMega ?? tp.legSubsNoLegMega ?? tp.legSubs;
  }
  if (excludeLegendMega.value) return tp.legSubsNoLegMega ?? tp.legSubs;
  if (excludeFarmedMega.value) return tp.legSubsNoFarmedMega ?? tp.legSubs;
  return tp.legSubs;
}

function getNonLegendVariant(tp: TypeGuide): TypeTeam {
  return excludeFarmedMega.value ? (tp.nonLegendTeamNoFarmedMega ?? tp.nonLegendTeam) : tp.nonLegendTeam;
}

function getNonLegendTeam(tp: TypeGuide): TypeTeam {
  const team = getNonLegendVariant(tp);
  return team.byTier?.[highTier.value] ?? team;
}

function getNonLegSubs(tp: TypeGuide): SubMon[] {
  const subs = getNonLegendVariant(tp).subsByTier?.[highTier.value];
  return subs ?? (excludeFarmedMega.value ? (tp.nonLegSubsNoFarmedMega ?? tp.nonLegSubs) : tp.nonLegSubs);
}

const visibleBaselineTeams = computed<BaselineTeam[]>(() => {
  let legAlt: BaselineTeam | undefined;
  if (excludeLegendMega.value && excludeFarmedMega.value) {
    legAlt = data.baselineLegendNoExtraMega ?? data.baselineLegendNoLegMega;
  } else if (excludeLegendMega.value) {
    legAlt = data.baselineLegendNoLegMega;
  } else if (excludeFarmedMega.value) {
    legAlt = data.baselineLegendNoFarmedMega;
  }
  return data.baselineTeams.map((bt) => {
    const team = bt.id === 'legend' ? legAlt ?? bt : bt;
    return team.byTier?.[baseTier.value] ?? team;
  });
});

const currentType = computed<TypeGuide>(
  () => data.types.find((t) => t.type === selectedTypeKey.value) || data.types[0]
);

const activeHighTeam = computed<TypeTeam>(() =>
  highKind.value === 'legend' ? getLegendTeam(currentType.value) : getNonLegendTeam(currentType.value)
);

const activeHighStat = computed<TierRunStat>(() => activeHighTeam.value.tiers[highTier.value]);

const activeSubs = computed<SubMon[]>(() =>
  highKind.value === 'legend' ? getLegSubs(currentType.value) : getNonLegSubs(currentType.value)
);

const sortedTypesByFloor = computed(() => {
  const tk = highTier.value;
  return [...data.types].sort((a, b) => {
    const fa = highKind.value === 'legend' ? getLegendTeam(a).tiers[tk].avg : getNonLegendTeam(a).tiers[tk].avg;
    const fb = highKind.value === 'legend' ? getLegendTeam(b).tiers[tk].avg : getNonLegendTeam(b).tiers[tk].avg;
    return fb - fa;
  });
});

function shortName(name: string) {
  return name
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/^胡帕[（(]解放胡帕[）)]$/, '解放胡帕')
    .replace(/^坚盾剑怪[（(](盾牌|刀剑)形态[）)]$/, '$1坚盾剑怪')
    .replace(/^骑拉帝纳[（(]起源形态[）)]$/, '起源骑拉帝纳')
    .replace(/^土地云[（(]灵兽形态[）)]$/, '灵兽土地云')
    .replace(/^盖诺赛克特[（(]([^）)]+)[）)]$/, '盖诺赛克特')
    .replace(/^洛托姆[（(]加热形态[）)]$/, '加热洛托姆')
    .replace(/^(.+)[（(](?:Méga|超级)(?: ([XY]))?[）)]$/, (_, species, form) => `超级${species}${form ? ` ${form}` : ''}`)
    .replace(/^(.+)[（(]Primo[）)]$/, '原始$1');
}

function displayName(id: number, name: string) {
  return pokeName(id, isEn.value ? name : shortName(name));
}

function buildCaptions(flavors: string[], tk: TierKey) {
  return flavors.map((fl) => {
    const fLbl = trFlavor(fl);
    if (tk === 'r0') return t('裸 R0', 'Bare R0');
    if (tk === 't20') return `${fLbl}+20%·R0`;
    const r = tk === 'r5' ? 'R5' : 'R2';
    return `${fLbl}+20%·${r}`;
  });
}

function fmtNum(n: number) {
  return Math.round(n).toLocaleString();
}

function fmtXp(n: number) {
  if (isEn.value) {
    if (n >= 100000000) return `${(n / 1000000).toFixed(1)}M XP`;
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M XP`;
    if (n >= 1000) return `${(n / 1000).toFixed(0)}k XP`;
    return `${fmtNum(n)} XP`;
  }
  if (n >= 100000000) return `${(n / 100000000).toFixed(2)} 亿 XP`;
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 万 XP`;
  return `${fmtNum(n)} XP`;
}

function fmtGold(n: number) {
  if (isEn.value) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M ₽`;
    if (n >= 1000) return `${(n / 1000).toFixed(0)}k ₽`;
    return `${fmtNum(n)} ₽`;
  }
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 万 ₽`;
  return `${fmtNum(n)} ₽`;
}

function toggleExpandBase(id: string) {
  expandedBaseIds.value = {
    ...expandedBaseIds.value,
    [id]: !expandedBaseIds.value[id]
  };
}

function pickType(typeKey: string) {
  selectedTypeKey.value = typeKey;
  if (typePicker.value) {
    typePicker.value.open = false;
    typePicker.value.querySelector('summary')?.focus();
  }
}

function selectTypeAndScroll(typeKey: string) {
  selectedTypeKey.value = typeKey;
  if (typePicker.value) typePicker.value.open = false;
  detailHeading.value?.focus({ preventScroll: true });
  detailHeading.value?.scrollIntoView({ block: 'start' });
}

async function copyTeam(key: string, label: string, ids: number[], names: string[]) {
  copiedKey.value = '';
  failedKey.value = '';
  try {
    await navigator.clipboard.writeText(`${label}: ${ids.map((id, i) => displayName(id, names[i])).join(' / ')}`);
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1500);
  } catch {
    failedKey.value = key;
  }
}

function perTypeCellClass(pt: UnivPerType) {
  if (pt.pass50Rate === 100) return 'is-ok';
  if (pt.avg >= baselineFloor) return 'is-tight';
  return 'is-short';
}

const legendMegaHelp = computed(() => t('排除 8 只传说超级团体战获取的传说/幻兽 Mega 与原始形态', 'Exclude the 8 Legendary/Mythical Mega & Primal forms from Mega Raids'));
const farmedMegaHelp = computed(() => t('仅排除 29 只概率刷取的非传说 Mega。保留主线赠送池（单档必得 4 只：Ch.86 关都御三家四选一 + 大嘴娃/路卡利欧/班基拉斯，其余 3 只御三家需野生刷取）、R5 必给（沙奈朵/暴飞龙/烈咬陆鲨）、对战塔 165F 巨金怪与孵蛋必给（袋兽/差不多娃娃）。', 'Exclude 29 RNG-farmed non-legendary Megas. Keeps the story pool (4 guaranteed per save: 1 of 4 Kanto starters in Ch.86 plus Mawile/Lucario/Tyranitar; other 3 starters require wild drops), R5 (Gardevoir, Salamence, Garchomp), Tower 165F Metagross, and Daycare (Kangaskhan, Audino).'));
</script>

<template>
  <div class="cf-wrap">
    <div v-if="activeGoal === 'baseline'" class="cf-goal">
      <strong>{{ tf('{floor} 层拿满 {rare} 颗神奇糖', 'Get all {rare} Rare Candies at F{floor}', { floor: baselineFloor, rare: rareCandyCap }) }}</strong>
      <span>{{ tf('{n} 个属性共用一队，每队 {size} 只', 'One team of {size} for all {n} types', { n: typeCount, size: rules.teamSize ?? 6 }) }}</span>
    </div>
    <div v-else id="cf-high-detail" ref="detailHeading" tabindex="-1">
      <div class="cf-goal" aria-live="polite" :style="{ borderLeftColor: currentType.color }">
        <strong>{{ tf('{tp}属性日 · {n} 只冲层队', '{tp} day · Team of {n}', { tp: typeName(currentType.type, currentType.typeZh), n: activeHighTeam.ids.length }) }}</strong>
        <span>{{ tf('平均 {avg} 层，范围 {min} 至 {max} 层', 'Average {avg}F, range {min} to {max}F', { avg: activeHighStat.avg, min: activeHighStat.min, max: activeHighStat.max }) }}</span>
      </div>
      <details class="cf-picker" ref="typePicker">
        <summary>{{ tf('切换属性（{n} 种，显示平均层数）', 'Change type (average floors for {n} types)', { n: typeCount }) }}</summary>
        <div class="cf-type-grid" role="group" :aria-label="t('选择今日糖果工厂属性', 'Select Daily Type')">
          <button
            v-for="tp in data.types"
            :key="tp.type"
            type="button"
            :aria-pressed="selectedTypeKey === tp.type"
            class="cf-type-btn"
            :class="{ active: selectedTypeKey === tp.type }"
            :style="{ '--tp-color': tp.color }"
            @click="pickType(tp.type)"
          >
            <span class="cf-dot" :style="{ backgroundColor: tp.color }" />
            <strong class="cf-tb-name">{{ typeName(tp.type, tp.typeZh) }}</strong>
            <span class="cf-tb-fl">
              {{ (highKind === 'legend' ? getLegendTeam(tp) : getNonLegendTeam(tp)).tiers[highTier].avg }}F
            </span>
          </button>
        </div>
      </details>
    </div>

    <div class="cf-controls">
      <div class="pc-seg cf-tiers" role="group" :aria-label="t('参考练度', 'Build tier')">
        <button v-for="tl in data.tierLabels" :key="tl.key" type="button" class="pc-seg-btn"
          :aria-pressed="activeTier === tl.key" :class="{ active: activeTier === tl.key }" @click="activeTier = tl.key">
          {{ trTierLabel(tl.label) }}
        </button>
      </div>
      <template v-if="activeGoal === 'high'">
        <div class="pc-seg" role="group" :aria-label="t('切换含传说或纯非传说', 'Toggle Legendary / 0-Legend')">
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: highKind === 'legend' }"
            :aria-pressed="highKind === 'legend'" @click="highKind = 'legend'"
          >
              {{ t('含传说顶配', 'With Legendaries') }}
          </button>
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: highKind === 'nonLegend' }"
            :aria-pressed="highKind === 'nonLegend'" @click="highKind = 'nonLegend'"
          >
              {{ t('纯非传说', '0-Legendary') }}
          </button>
        </div>
      </template>
      <div class="cf-switches">
        <button
          type="button"
          role="switch"
          :aria-checked="excludeLegendMega"
          class="cf-switch-btn"
          :class="{ active: excludeLegendMega }"
          :title="legendMegaHelp"
          @click="excludeLegendMega = !excludeLegendMega"
        >
          <span class="cf-switch-track" aria-hidden="true"><span class="cf-switch-thumb" /></span>
          <span>{{ t('不含传说 Mega', 'No Legendary Mega') }}</span>
        </button>
        <button
          type="button"
          role="switch"
          :aria-checked="excludeFarmedMega"
          class="cf-switch-btn"
          :class="{ active: excludeFarmedMega }"
          :title="farmedMegaHelp"
          @click="excludeFarmedMega = !excludeFarmedMega"
        >
          <span class="cf-switch-track" aria-hidden="true"><span class="cf-switch-thumb" /></span>
          <span>{{ t('不含刷取 Mega', 'No Farmed Mega') }}</span>
        </button>
      </div>
    </div>
    <details class="pc-details cf-mega-help">
      <summary>{{ t('哪些 Mega 会被排除？', 'Which Megas do the filters exclude?') }}</summary>
      <p><strong>{{ t('不含传说 Mega', 'No Legendary Mega') }}</strong> · {{ legendMegaHelp }}</p>
      <p><strong>{{ t('不含刷取 Mega', 'No Farmed Mega') }}</strong> · {{ farmedMegaHelp }}</p>
    </details>
    <template v-if="activeGoal === 'baseline'">
      <p v-if="excludeFarmedMega || excludeLegendMega" class="pc-meta">{{ t('Mega 筛选只影响高配通用队。', 'Mega filters apply only to the premium universal team.') }}</p>
      <div class="cf-list">
        <article
          v-for="bt in visibleBaselineTeams"
          :key="bt.id"
          class="cf-card"
          :class="{ featured: bt.featured }"
        >
          <div class="cf-head">
            <strong>{{ isEn ? BASE_TEAM_TEXT_EN[bt.id]?.title || bt.title : bt.title }}</strong>
            <button type="button" class="pc-btn" aria-live="polite"
              @click="copyTeam(copyKey(bt.id), isEn ? BASE_TEAM_TEXT_EN[bt.id]?.title || bt.title : bt.title, bt.ids, bt.namesZh)">
              {{ copiedKey === copyKey(bt.id) ? t('已复制', 'Copied') : t('复制队伍', 'Copy team') }}
            </button>
          </div>
          <p v-if="failedKey === copyKey(bt.id)" role="alert">{{ copyError }}</p>
          <div class="cf-outcome">
            <strong>{{ tf('{n}/{total} 个属性每次模拟都通过 {floor} 层', '{n}/{total} types cleared F{floor} in every simulation', { n: bt.tiers[baseTier].fullPass50Types, total: typeCount, floor: baselineFloor }) }}</strong>
            <span>{{ tf('全属性平均 {f} 层', 'Average {f}F', { f: bt.tiers[baseTier].avgFloor }) }}</span>
            <span>{{ tf('最低均值：{tp} {f} 层', 'Lowest average: {tp} {f}F', { tp: typeName(bt.tiers[baseTier].worstType, bt.tiers[baseTier].worstTypeZh), f: bt.tiers[baseTier].worstFloor }) }}</span>
          </div>
          <TeamAvatarStrip
            :ids="bt.ids"
            :names="bt.ids.map((id, i) => displayName(id, bt.namesZh[i]))"
            :captions="buildCaptions(bt.flavors, baseTier)"
            :shinies="bt.isLegendFlags.map((isLeg) => !isLeg && (baseTier === 'r2' || baseTier === 'r5'))"
            show-order
            size="md"
          />
          <div class="cf-foot-row">
            <span>{{ isEn ? BASE_TEAM_TEXT_EN[bt.id]?.tierTag || bt.tierTag : bt.tierTag }}</span>
            <span>{{ tf('平均特大糖 ×{b} · {xp}', 'Avg. Mega XL ×{b} · {xp}', { b: bt.tiers[baseTier].avgBig, xp: fmtXp(bt.tiers[baseTier].avgXp) }) }}</span>
            <button
              type="button"
              class="cf-expand-btn"
              :aria-expanded="!!expandedBaseIds[bt.id]"
              @click="toggleExpandBase(bt.id)"
            >
              {{ expandedBaseIds[bt.id] ? t('收起各属性结果', 'Hide Results by Type') : t('展开各属性结果', 'Show Results by Type') }}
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
              <span class="cf-tc-name">{{ typeName(pt.type, pt.typeZh) }}</span>
              <strong class="cf-tc-val">{{ pt.avg }}F</strong>
              <span>{{ tf('{n}% 过关', '{n}% clear', { n: pt.pass50Rate }) }}</span>
            </div>
          </div>
        </article>
      </div>
      <details class="pc-details">
        <summary>{{ t('对比经验糖的买入价、经验和卖价', 'Compare candy prices, XP and resale value') }}</summary>
        <div class="cf-outcome">
          <span v-if="shopRatio !== null && bigCandy" class="pc-meta">{{ tf('特大糖（{badges} 徽章）每金币经验是 S 糖的 {ratio} 倍', 'Mega XL Candy ({badges} badges) gives {ratio}× the XP per gold of Candy S', { badges: bigCandy.badges, ratio: shopRatio }) }}</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>{{ t('道具', 'Item') }}</th>
                <th>{{ t('单颗经验', 'XP') }}</th>
                <th>{{ t('商店买入价', 'Shop Price') }}</th>
                <th>{{ t('每金币经验', 'XP / Gold') }}</th>
                <th>{{ t('卖店回收价', 'Sell Price') }}</th>
                <th>{{ t('解锁徽章', 'Badges') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in data.candyShop" :key="c.id">
                <td><strong>{{ trCandyItem(c.nameZh) }}</strong></td>
                <td class="pc-num">{{ fmtNum(c.xp) }} XP</td>
                <td class="pc-num">{{ fmtNum(c.price) }} ₽</td>
                <td class="pc-num">
                  <span class="pc-badge" :class="c.xpPerGold >= 3 ? 'pc-badge-ok' : 'pc-badge-neutral'">
                  {{ c.xpPerGold }} XP/₽
                  </span>
                </td>
                <td class="pc-num">{{ fmtNum(c.sellPrice) }} ₽</td>
                <td class="pc-num">{{ c.badges }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
      <details class="pc-details cf-rules-details">
        <summary>
          {{
            tf(
              '玩法规则与奖励 · {floor} 层拿满 {rare} 颗神奇糖',
              'Rules & Rewards · {rare} Rare Candies at F{floor}',
              { floor: baselineFloor, rare: rareCandyCap }
            )
          }}
        </summary>
        <div class="cf-kpi-grid" style="margin-top: 10px;">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('解锁与轮换', 'Unlock & Rotation') }}</div>
            <div class="pc-kpi-val">{{ tf('每日 1 次 · {n} 只出战', 'Once Daily · Team of {n}', { n: rules.teamSize ?? 6 }) }}</div>
            <div class="pc-meta">{{ t(rules.unlock ?? '通关丰缘联盟冠军后解锁', 'Clear Hoenn League Champion') }} · {{ tf('每日轮换 {n} 属性之一', 'Rotates 1 of {n} types daily', { n: typeCount }) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('神奇糖低保线', 'Rare Candy Cap') }}</div>
            <div class="pc-kpi-val ok">{{ tf('{floor} 层拿满 {rare} 颗', '{rare} Candies at F{floor}', { floor: baselineFloor, rare: rareCandyCap }) }}</div>
            <div class="pc-meta">{{ tf('每 {every} 层发 {step} 颗 · 每 {camp} 层恢复满血', '{step} every {every} floors · Full heal every {camp} floors', { every: rules.rareCandyEvery ?? 10, step: rules.rareCandyStep ?? 5, camp: rules.campEvery ?? 5 }) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ tf('{floor} 层累计经验糖', 'Exp. Candy by F{floor}', { floor: baselineFloor }) }}</div>
            <div class="pc-kpi-val">{{ tf('{xl} XL + {big} 特大糖', '{xl} XL + {big} Mega XL', { xl: baselineXl, big: baselineBig }) }}</div>
            <div class="pc-meta">{{ tf('{xp} · 卖店 {gold}', '{xp} · Sells for {gold}', { xp: fmtXp(baselineXp), gold: fmtGold(baselineGold) }) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ tf('前 {floor} 层敌方强度', 'Enemy Scaling Through F{floor}', { floor: baselineFloor }) }}</div>
            <div class="pc-kpi-val">Lv.{{ rules.firstEnemyLv ?? 80 }} → {{ baselineMilestone?.enemyLv ?? 97 }} · R{{ baselineMilestone?.enemyRank ?? 0 }}</div>
            <div class="pc-meta">{{ tf('敌方从 {rankFloor} 层开始升阶 · 头像框解锁层数 {frames}', 'Enemy ranks start at F{rankFloor} · Frames at F{frames}', { rankFloor: rules.rankFromFloor ?? 60, frames: (rules.frameFloors ?? [20, 40, 60]).join('/') }) }}</div>
          </div>
        </div>
        <p class="pc-meta">{{ megaRules }} {{ tf('配队数据 v{version}。', 'Team data v{version}.', { version: data.gameVersion }) }}</p>
      </details>
    </template>
    <template v-else>
      <div class="cf-head">
        <strong>{{ t('出战顺序', 'Battle order') }}</strong>
        <button type="button" class="pc-btn" aria-live="polite"
          @click="copyTeam(highCopyKey, tf('{tp}属性日冲层队', '{tp} Day Team', { tp: typeName(currentType.type, currentType.typeZh) }), activeHighTeam.ids, activeHighTeam.namesZh)">
          {{ copiedKey === highCopyKey ? t('已复制', 'Copied') : t('复制队伍', 'Copy team') }}
        </button>
      </div>
      <p v-if="failedKey === highCopyKey" role="alert">{{ copyError }}</p>
      <div class="cf-outcome">
        <strong>{{ tf('平均特大糖 ×{b}，XL ×{x}', 'Avg. Mega XL ×{b}, XL ×{x}', { b: activeHighStat.big, x: activeHighStat.xl }) }}</strong>
        <span>{{ tf('{xp}，卖店可得 {gold}', '{xp}, sells for {gold}', { xp: fmtXp(activeHighStat.totalXp), gold: fmtGold(activeHighStat.sellGold) }) }}</span>
      </div>
      <TeamAvatarStrip
        :ids="activeHighTeam.ids"
        :names="activeHighTeam.ids.map((id, i) => displayName(id, activeHighTeam.namesZh[i]))"
        :captions="buildCaptions(activeHighTeam.flavors, highTier)"
        :shinies="activeHighTeam.isLegendFlags.map((isLeg) => !isLeg && (highTier === 'r2' || highTier === 'r5'))"
        show-order
        size="md"
      />
      <div v-if="activeSubs.length" class="cf-subs-box">
        <div class="cf-subs-head">
          <strong>{{ tf('替补候选（{n} 只）', 'Substitutes ({n})', { n: activeSubs.length }) }}</strong>
          <span class="pc-meta">{{ t('层数为 R2 单只模拟结果，不代表换人后的队伍层数。', 'Floors are solo R2 results, not team results after a swap.') }}</span>
        </div>
        <div class="cf-subs-grid">
          <PokemonSlot
            v-for="s in activeSubs"
            :key="`sub-${currentType.type}-${s.id}`"
            :id="s.id"
            :name="displayName(s.id, s.nameZh)"
            :caption="`${trFlavor(s.flavorZh)}+20% · ${s.soloR2}F`"
            :shiny="!s.isLegend"
            variant="avatar"
            size="sm"
          />
        </div>
      </div>
      <p v-else class="pc-meta">{{ t('当前条件下没有替补，可切换练度或队伍类型。', 'No substitutes for this selection. Try a different tier or team type.') }}</p>
      <details class="pc-details">
        <summary>{{ tf('{tp}属性日：进攻、抗性和主要对手', '{tp} day: attacks, resistances and key foes', { tp: typeName(currentType.type, currentType.typeZh) }) }}</summary>
        <div class="cf-counter-chips">
          <span class="pc-meta">{{ t('进攻优先：', 'Best Offense: ') }}</span>
          <span
            v-for="ot in currentType.enemy.bestOffTypes"
            :key="ot.key"
            class="pc-tag"
          >
            {{ typeName(ot.key, ot.zh) }} ×{{ ot.avgMult }}
          </span>
        </div>
        <div v-if="currentType.enemy.resistTypes.length" class="cf-counter-chips">
          <span class="pc-meta">{{ t('联防抗性：', 'Key Resists: ') }}</span>
          <span
            v-for="rt in currentType.enemy.resistTypes.slice(0, 4)"
            :key="rt.key"
            class="pc-tag"
          >
            {{ typeName(rt.key, rt.zh) }} {{ rt.mult === 0 ? t('免疫', 'Immune') : t('半减', '0.5×') }}
          </span>
        </div>
        <div class="cf-foes-inline">
          <span class="pc-meta">{{ t('敌池强敌：', 'Key Foes: ') }}</span>
          <button
            v-for="f in currentType.enemy.topFoes"
            :key="f.id"
            type="button"
            class="cf-foe-chip"
            :title="tf('打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: displayName(f.id, f.nameZh) })"
            @click="openQuickDex(f.id)"
          >
            {{ displayName(f.id, f.nameZh) }}
          </button>
        </div>
      </details>
      <details class="pc-details">
        <summary>{{ t('对比各档练度的层数和收益', 'Compare floors and rewards by tier') }}</summary>
        <div class="cf-tier-strip">
          <button
            v-for="tl in data.tierLabels"
            :key="tl.key"
            type="button"
            class="cf-tier-cell"
            :class="{ active: highTier === tl.key }"
            :aria-pressed="highTier === tl.key" @click="highTier = tl.key"
          >
            <span class="cf-tc-label">{{ trTierLabel(tl.label) }}</span>
            <strong>{{ tf('平均 {f} 层', 'Avg. {f}F', { f: activeHighTeam.tiers[tl.key].avg }) }}</strong>
            <span class="pc-meta">{{ tf('特大糖 ×{b}', 'Mega XL ×{b}', { b: activeHighTeam.tiers[tl.key].big }) }} · {{ fmtGold(activeHighTeam.tiers[tl.key].sellGold) }}</span>
          </button>
        </div>
      </details>
      <details class="pc-details">
        <summary>{{ t('Mega 出战条件和配队版本', 'Mega requirements and team data version') }}</summary>
        <p class="pc-meta">{{ megaRules }} {{ tf('配队数据 v{version}。', 'Team data v{version}.', { version: data.typeResultsVersion ?? data.gameVersion }) }}</p>
      </details>
      <details class="pc-details">
        <summary>{{ t('高层奖励与敌方强度', 'High-floor rewards and opponent strength') }}</summary>
        <span class="pc-meta">{{ tf('{bigFloor} 层起掉落特大糖 · 超过 {overFloor} 层后每 {step} 层增加 {rate}% · 神奇糖满额后，神奇糖奖励层发双倍经验糖', 'Mega XL drops from F{bigFloor} · After F{overFloor}, +{rate}% every {step} floors · Double Exp. Candy on Rare Candy floors after the cap', { bigFloor: rules.bigCandyFromFloor ?? 30, overFloor: rules.overPayFloor ?? 56, step: rules.rewardEvery ?? 5, rate: rules.overPayRatePct ?? 21 }) }}</span>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>{{ t('到达层数', 'Floor') }}</th>
                <th>{{ t('敌方强度', 'Enemy') }}</th>
                <th>{{ t('该层结糖', 'Floor Drop') }}</th>
                <th>{{ t('累计特大糖', 'Total Mega XL') }}</th>
                <th>{{ t('累计经验（含 XL）', 'Total XP (incl. XL)') }}</th>
                <th>{{ t('经验糖卖店价值', 'Candy Sell Value') }}</th>
                <th>{{ t('节点说明', 'Milestone') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in data.milestones" :key="m.floor" :class="{ 'cf-row-key': m.floor === baselineFloor || m.floor === 80 || m.floor === 100 }">
                <td><strong>{{ m.floor }}F</strong></td>
                <td class="pc-num">
                Lv.{{ m.enemyLv }}
                  <span v-if="m.enemyRank > 0">· R{{ m.enemyRank }}</span>
                  <span v-if="m.enemyMult > 1">· ×{{ m.enemyMult }}</span>
                </td>
                <td class="pc-num">
                  <span>{{ m.stepCandyId === 'exp-candy-xl' ? 'XL' : t('特大', 'Mega XL') }}×{{ m.stepCandyQty }}</span>
                  <span v-if="m.stepDoubled" class="cf-x2-pill">×2</span>
                </td>
                <td class="pc-num"><strong>{{ m.cumBig }}</strong></td>
                <td class="pc-num">{{ fmtXp(m.totalXp) }}</td>
                <td class="pc-num">{{ fmtGold(m.sellGold) }}</td>
                <td>
                  <span v-if="m.tag" class="pc-badge" :class="m.floor === baselineFloor ? 'pc-badge-purple' : m.stepDoubled ? 'pc-badge-ok' : 'pc-badge-neutral'">
                  {{ trMilestoneTag(m.tag) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
      <details class="pc-details">
        <summary>{{ tf('按平均层数比较 {n} 个属性', 'Compare all {n} types by average floor', { n: typeCount }) }}</summary>
        <div class="pc-table-wrap">
          <table class="pc-table cf-rank-table">
            <thead>
              <tr>
                <th>{{ t('顺位', '#') }}</th>
                <th>{{ t('今日属性', 'Type') }}</th>
                <th>{{ t('含传说顶配', 'With Legend') }}</th>
                <th>{{ t('顶配特大糖', 'Legend Mega XL') }}</th>
                <th>{{ t('纯非传说', '0-Legend') }}</th>
                <th>{{ t('非传说特大糖', '0-Leg Mega XL') }}</th>
                <th>{{ t('顶配核心阵容', 'Top Core Roster') }}</th>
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
                  <button type="button" class="pc-type-pill" :aria-pressed="selectedTypeKey === tp.type"
                    :style="{ backgroundColor: tp.color, color: getTypeTextColor(tp.type) }"
                  >
                  {{ typeName(tp.type, tp.typeZh) }}
                  </button>
                </td>
                <td class="pc-num"><strong>{{ getLegendTeam(tp).tiers[highTier].avg }}F</strong></td>
                <td class="pc-num">
                  <span class="pc-badge" :class="getLegendTeam(tp).tiers[highTier].big >= 150 ? 'pc-badge-ok' : 'pc-badge-neutral'">
                  ×{{ getLegendTeam(tp).tiers[highTier].big }}
                  </span>
                </td>
                <td class="pc-num">{{ getNonLegendTeam(tp).tiers[highTier].avg }}F</td>
                <td class="pc-num">×{{ getNonLegendTeam(tp).tiers[highTier].big }}</td>
                <td class="cf-roster-cell">{{ getLegendTeam(tp).ids.map((id, i) => displayName(id, getLegendTeam(tp).namesZh[i])).join(' / ') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.cf-wrap {
  container: candy / inline-size;
  min-width: 0;
  font-size: 14px;
  line-height: 1.55;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.cf-goal, .cf-head, .cf-subs-head, .cf-outcome, .cf-controls, .cf-switches, .cf-foot-row,
.cf-counter-chips, .cf-foes-inline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 14px;
}
.cf-goal, .cf-picker { padding: 9px 12px; background: var(--tint); }
.cf-goal { border-left: 4px solid var(--accent); justify-content: space-between; }
.cf-goal strong, .cf-head strong, .cf-subs-head strong { font-size: 17px; }
.cf-goal strong, .cf-outcome strong, .cf-expand-btn, .cf-picker summary { color: var(--accent); }
#cf-high-detail, .cf-picker summary { scroll-margin-top: 170px; }
.cf-wrap .cf-mega-help { margin: 4px 0 12px; padding-block: 8px; }
.cf-picker { border-top: 1px dashed var(--keyline); }
.cf-picker summary, .cf-expand-btn { font-weight: 650; cursor: pointer; line-height: 1.75; }
.cf-controls { margin: 12px 0; }
.cf-controls .pc-seg-btn { height: auto; padding: 6px 10px; white-space: normal; }
.cf-switch-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; font-size: 13px; color: var(--vp-c-text-2); font-weight: 650; }
.cf-switch-btn.active { color: var(--accent); }
.cf-switch-track { display: flex; align-items: center; padding: 3px; width: 30px; background: var(--vp-c-text-2); border-radius: 5px; }
.cf-switch-thumb { width: 12px; height: 12px; border-radius: 2px; background: var(--pc-surface); }
.cf-switch-btn.active .cf-switch-track { justify-content: flex-end; background: var(--accent); }
.cf-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.cf-list .cf-card { padding: 10px 12px 4px; border: 1px solid var(--keyline); background: var(--pc-surface); }
.cf-list .featured { border-top: 3px solid var(--accent); }
.cf-head, .cf-foot-row, .cf-subs-head { justify-content: space-between; }
.cf-head { border-bottom: 1px dashed var(--keyline); padding-bottom: 8px; }
.cf-head .pc-btn { color: var(--accent); border-color: var(--keyline); min-width: 96px; }
.cf-outcome { margin: 8px 0 12px; }
.cf-foot-row, .cf-wrap .pc-meta, .cf-wrap .pc-tag, .cf-type-check-cell { font-size: 13px; color: var(--vp-c-text-2); }
.cf-foot-row { margin-top: 4px; }
.cf-expand-btn { min-height: 38px; }
.cf-type-grid, .cf-type-check-grid, .cf-subs-grid, .cf-tier-strip, .cf-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin: 10px 0;
}
.cf-type-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 128px), 1fr)); }
.cf-type-btn, .cf-type-check-cell { display: flex; align-items: center; gap: 5px; min-height: 40px; padding: 6px; }
.cf-type-btn, .cf-tier-cell { border-radius: 5px; border: 1px solid var(--keyline); background: var(--pc-surface); }
.cf-type-btn.active, .cf-tier-cell.active, .cf-type-btn:hover, .cf-tier-cell:hover { border-color: var(--accent); color: var(--accent); }
.cf-type-btn.active { box-shadow: inset 0 -3px var(--tp-color); }
.cf-dot { width: 9px; height: 9px; flex: none; box-shadow: inset 0 0 0 1px #0002; }
.cf-tb-fl { margin-left: auto; font-size: 13px; }
.cf-type-check-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 178px), 1fr)); }
.cf-type-check-cell { flex-wrap: wrap; border-bottom: 1px solid var(--keyline); }
.cf-tc-val { margin-left: auto; }
.is-ok .cf-tc-val { color: var(--pc-ok); }
.is-tight .cf-tc-val, .is-short .cf-tc-val { color: var(--pc-warn); }
.cf-subs-box { margin: 18px 0; padding-top: 12px; border-top: 1px dashed var(--keyline); }
.cf-subs-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 116px), 1fr)); }
.cf-subs-grid :deep(.ps-avatar-chip) { min-width: 0; width: 100%; background: var(--vp-c-bg-soft); border-bottom: 2px solid var(--keyline); }
.cf-wrap :deep(.ps-avatar-cap), .cf-subs-grid :deep(.ps-avatar-name) { font-size: 13px; line-height: 1.45; }
.cf-counter-chips, .cf-foes-inline { margin-top: 8px; }
.cf-counter-chips .pc-tag { background: none; border: 0; padding: 0; }
.cf-foe-chip { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; min-height: 36px; }
.cf-tier-cell { display: grid; align-content: start; gap: 3px; padding: 8px; }
.cf-tier-cell.active, .cf-wrap .cf-row-key td, .cf-wrap .cf-rank-row.active td { background: var(--tint); }
.cf-wrap .pc-kpi-val { font-size: 17px; white-space: normal; }
.cf-wrap .pc-table-wrap { margin-top: 10px; }
.cf-x2-pill { color: var(--accent); margin-left: 4px; }
.cf-rank-row { cursor: pointer; }
.cf-roster-cell { min-width: 220px; white-space: normal; }
@container candy (max-width: 660px) {
  .cf-controls .pc-seg { width: 100%; }
  .cf-controls .pc-seg-btn { flex: 1 1 0; padding-inline: 4px; }
  .cf-controls .cf-tiers, .cf-tier-strip, .cf-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cf-list .cf-card { padding-inline: 8px; }
  .cf-head strong { flex: 1 1 140px; }
  .cf-outcome { gap: 2px 10px; }
  .cf-outcome strong { width: 100%; }
}
@container candy (max-width: 420px) {
  .cf-kpi-grid { grid-template-columns: 1fr; }
  .cf-foot-row { gap: 0 6px; }
  .cf-switches { gap: 0 12px; }
}
</style>
