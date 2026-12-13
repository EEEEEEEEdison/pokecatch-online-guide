<script setup lang="ts">
import { computed, ref } from 'vue';
import blocData from '../../data/bloc-boss.json';
import PokemonSlot from './PokemonSlot.vue';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import { pokemonSpriteUrl } from '../utils/sprite';

const { isEn, t, tf, pokeName, typeName } = useLocale();
const { trMove, trFlavor, trCat, trTierLabel, trTerm } = useDomainI18n();

interface TierStat {
  step: number;
  dmg: number;
  got: number;
  rb: number;
  durSec: number;
  allKoRate: number;
}

interface TeamMembers {
  ids: number[];
  namesZh: string[];
  flavors: string[];
  tasteProfiles?: { penalty: 'atk' | 'def' | 'spa' | 'spd' | 'spe'; hateZh: string }[];
  isLegendFlags: boolean[];
  shinyFlags?: boolean[];
}

type PlanTierKey = 'r0' | 'r5';

interface BossTeam extends TeamMembers {
  tiers: Record<PlanTierKey, { weekday: TierStat; weekend: TierStat }>;
  plans?: Record<PlanTierKey, TeamMembers & { tiers: Record<PlanTierKey, { weekday: TierStat; weekend: TierStat }> }>;
}

interface UniversalStat {
  avgStep: number;
  minStep: number;
  avgGot: number;
  avgRb: number;
}

interface UniversalTeam extends TeamMembers {
  tiers: Record<PlanTierKey, { weekday: UniversalStat; weekend: UniversalStat }>;
  plans?: Record<PlanTierKey, TeamMembers & { tiers: Record<PlanTierKey, { weekday: UniversalStat; weekend: UniversalStat }> }>;
}

interface BossMove {
  key: string;
  nameZh: string;
  type: string;
  typeZh: string;
  cat: string;
  power: number;
  isSpread: boolean;
}

interface BlocBossItem {
  bossId: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  weak4x: string[];
  weak2x: string[];
  hasSpread: boolean;
  moves: BossMove[];
  legendTeam: BossTeam;
  legendNoLegendMegaTeam?: BossTeam;
  legendNoFarmedMegaTeam?: BossTeam;
  legendNoLegendOrFarmedMegaTeam?: BossTeam;
  nonLegendTeam: BossTeam;
  nonLegendNoFarmedMegaTeam?: BossTeam;
}

const data = blocData as unknown as {
  mechanics: Record<string, any>;
  tierLabels: { key: PlanTierKey; label: string }[];
  universal: {
    legend: UniversalTeam;
    legendNoLegendMega?: UniversalTeam;
    legendNoFarmedMega?: UniversalTeam;
    legendNoLegendOrFarmedMega?: UniversalTeam;
    nonLegend: UniversalTeam;
    nonLegendNoFarmedMega?: UniversalTeam;
  };
  bosses: BlocBossItem[];
};

const selectedBossId = ref<number>(data.bosses[0]?.bossId ?? 143);
const tierKey = ref<PlanTierKey>('r5');
const excludeLegendMega = ref(false);
const excludeFarmedMega = ref(false);
const teamKind = ref<'legend' | 'nonLegend'>('legend');
const univKind = ref<'legend' | 'nonLegend'>('legend');
const copiedKey = ref('');
const failedKey = ref('');

function selectBoss(id: number) {
  selectedBossId.value = id;
}

const megaFilterKey = computed(() => `${excludeLegendMega.value ? 1 : 0}-${excludeFarmedMega.value ? 1 : 0}`);

const legendFilterSuffix = computed(() => {
  if (excludeLegendMega.value && excludeFarmedMega.value) return t('（不含传说/刷取 Mega）', ' (No Legend or Farmed Megas)');
  if (excludeLegendMega.value) return t('（不含传说 Mega）', ' (No Legend Megas)');
  if (excludeFarmedMega.value) return t('（不含刷取 Mega）', ' (No Farmed Megas)');
  return '';
});

const nonLegendFilterSuffix = computed(() => (
  excludeFarmedMega.value ? t('（不含刷取 Mega）', ' (No Farmed Megas)') : ''
));

const currentBoss = computed<BlocBossItem>(
  () => data.bosses.find((b) => b.bossId === selectedBossId.value) || data.bosses[0]
);

const activeTeam = computed<BossTeam>(() => {
  if (teamKind.value === 'nonLegend') {
    return excludeFarmedMega.value
      ? (currentBoss.value.nonLegendNoFarmedMegaTeam ?? currentBoss.value.nonLegendTeam)
      : currentBoss.value.nonLegendTeam;
  }
  if (excludeLegendMega.value && excludeFarmedMega.value) {
    return currentBoss.value.legendNoLegendOrFarmedMegaTeam
      ?? currentBoss.value.legendNoLegendMegaTeam
      ?? currentBoss.value.legendTeam;
  }
  if (excludeLegendMega.value) {
    return currentBoss.value.legendNoLegendMegaTeam ?? currentBoss.value.legendTeam;
  }
  if (excludeFarmedMega.value) {
    return currentBoss.value.legendNoFarmedMegaTeam ?? currentBoss.value.legendTeam;
  }
  return currentBoss.value.legendTeam;
});

const activePlan = computed<TeamMembers>(() =>
  activeTeam.value.plans?.[tierKey.value] ?? activeTeam.value
);

const activeWeekdayStat = computed<TierStat>(() => activeTeam.value.tiers[tierKey.value].weekday);
const activeWeekendStat = computed<TierStat>(() => activeTeam.value.tiers[tierKey.value].weekend);

const activeUniv = computed<UniversalTeam>(() => {
  if (univKind.value === 'nonLegend') {
    return excludeFarmedMega.value
      ? (data.universal.nonLegendNoFarmedMega ?? data.universal.nonLegend)
      : data.universal.nonLegend;
  }
  if (excludeLegendMega.value && excludeFarmedMega.value) {
    return data.universal.legendNoLegendOrFarmedMega
      ?? data.universal.legendNoLegendMega
      ?? data.universal.legend;
  }
  if (excludeLegendMega.value) {
    return data.universal.legendNoLegendMega ?? data.universal.legend;
  }
  if (excludeFarmedMega.value) {
    return data.universal.legendNoFarmedMega ?? data.universal.legend;
  }
  return data.universal.legend;
});

const activeUnivPlan = computed<TeamMembers>(() =>
  activeUniv.value.plans?.[tierKey.value] ?? activeUniv.value
);

function shortName(name: string) {
  return name
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/^胡帕[（(]解放胡帕[）)]$/, '解放胡帕')
    .replace(/^美洛耶塔[（(]舞步形态[）)]$/, '舞步美洛耶塔')
    .replace(/^坚盾剑怪[（(](盾牌|刀剑)形态[）)]$/, '$1坚盾剑怪')
    .replace(/^骑拉帝纳[（(]起源形态[）)]$/, '起源骑拉帝纳')
    .replace(/^土地云[（(]灵兽形态[）)]$/, '灵兽土地云')
    .replace(/^盖诺赛克特[（(]([^）)]+)[）)]$/, '盖诺赛克特')
    .replace(/^洛托姆[（(](加热|清洗|结冰|旋转|切割)形态[）)]$/, '$1洛托姆')
    .replace(/^(.+)[（(](?:Méga|超级)(?: ([XY]))?[）)]$/, (_, species, form) => `超级${species}${form ? ` ${form}` : ''}`)
    .replace(/^(.+)[（(]Primo[）)]$/, '原始$1');
}

function displayName(id: number, name: string) {
  return pokeName(id, isEn.value ? name : shortName(name));
}

const penaltyLabelEn = { def: 'Def', spd: 'SpD', spe: 'Spe' };

function monCaption(team: TeamMembers, idx: number) {
  if (tierKey.value === 'r0') return t('裸 R0', 'Bare R0');
  const flavor = trFlavor(team.flavors[idx]);
  const profile = team.tasteProfiles?.[idx];
  const penalty = profile?.penalty;
  const dislike = profile && penalty && penalty !== 'atk' && penalty !== 'spa'
    ? t(`(-${profile.hateZh})`, ` (-${penaltyLabelEn[penalty]})`)
    : '';
  return t(`${flavor}+20%${dislike}·R5`, `${flavor} +20%${dislike} · R5`);
}

function isShinySlot(team: TeamMembers, idx: number) {
  return tierKey.value === 'r5' && (team.shinyFlags?.[idx] ?? true);
}

const bossCopyKey = computed(() => `${currentBoss.value.bossId}-${teamKind.value}-${tierKey.value}-${megaFilterKey.value}`);
const universalCopyKey = computed(() => `univ-${univKind.value}-${tierKey.value}-${megaFilterKey.value}`);
const tierLabel = computed(() => trTierLabel(data.tierLabels.find(x => x.key === tierKey.value)?.label || tierKey.value));
const copyError = computed(() => t('未能复制，请手动复制队员名称。', 'Could not copy. Copy the names manually.'));

async function copyNames(key: string, label: string, ids: number[], names: string[]) {
  failedKey.value = '';
  copiedKey.value = '';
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

const legendMegaHelp = computed(() => t('排除 8 只团体战至尊/传说超级进化，仍保留普通传说与非传说超级进化', 'Exclude the 8 raid Supreme/Legendary Megas while keeping regular Legendaries and non-legendary Megas'));
const farmedMegaHelp = computed(() => t('排除 29 只概率刷取的非传说 Mega。保留主线赠送池 7 形态（单档必得 4 只：Ch.86 关都御三家四选一 + 大嘴娃/路卡利欧/班基拉斯，其余 3 只御三家需野生刷取）与 6 只里程碑 Mega（R5、对战塔 165F、培育屋孵蛋）。', 'Exclude 29 RNG-farmed non-legendary Megas. Keeps the 7-form story pool (4 guaranteed per save: 1 of 4 Kanto starters in Ch.86 plus Mawile/Lucario/Tyranitar; other 3 starters require wild drops) and 6 milestone Megas (Rank 5, Battle Tower 165F, Daycare).'));
</script>

<template>
  <div class="bb-wrap">
    <section v-if="currentBoss" class="bb-current">
      <div class="bb-target">
        <button
          type="button"
          class="bb-hero-spr-link"
          :title="tf('点击打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: pokeName(currentBoss.bossId, currentBoss.nameZh) })"
          :aria-label="tf('查看 {name} 临时图鉴', 'View {name} quick Pokédex', { name: pokeName(currentBoss.bossId, currentBoss.nameZh) })"
          @click="openQuickDex(currentBoss.bossId)"
        >
          <img :src="pokemonSpriteUrl(currentBoss.bossId)" :alt="pokeName(currentBoss.bossId, currentBoss.nameZh)" width="68" height="68" class="bb-hero-spr" />
          <span class="bb-dex-dot" aria-hidden="true">↗</span>
        </button>
        <div class="bb-identity" aria-live="polite">
          <div class="bb-title">
            <strong>{{ pokeName(currentBoss.bossId, currentBoss.nameZh) }}</strong>
            <span>{{ currentBoss.types.map((tp, i) => typeName(tp, currentBoss.typesZh[i])).join(' / ') }}</span>
            <span :class="{ spread: currentBoss.hasSpread }">{{ currentBoss.hasSpread ? t('含全队攻击', 'Party-wide attacks') : t('仅单体攻击', 'Single target only') }}</span>
          </div>
          <div class="pc-meta">
            <template v-if="currentBoss.weak4x.length">
              <strong>{{ t('4× 弱点', '4× Weak') }}</strong>: {{ currentBoss.weak4x.map((w) => trTerm(w)).join(isEn ? ', ' : '、') }} ·
            </template>
            <template v-if="currentBoss.weak2x.length">
              <strong>{{ t('2× 弱点', '2× Weak') }}</strong>: {{ currentBoss.weak2x.map((w) => trTerm(w)).join(isEn ? ', ' : '、') }}
            </template>
          </div>
        </div>
      </div>
      <details open class="bb-picker">
        <summary>{{ tf('切换首领（{n} 只轮换）', 'Change boss ({n} in rotation)', { n: data.bosses.length }) }}</summary>
        <div class="bb-boss-grid">
          <button
            v-for="b in data.bosses"
            :key="b.bossId"
            type="button"
            class="bb-boss-btn"
            :class="{ active: selectedBossId === b.bossId }"
            :aria-pressed="selectedBossId === b.bossId"
            @click="selectBoss(b.bossId)"
          >
            <img :src="pokemonSpriteUrl(b.bossId)" alt="" width="38" height="38" class="bb-boss-spr" loading="lazy" />
            <div class="bb-boss-info">
              <strong class="bb-boss-name">{{ pokeName(b.bossId, b.nameZh) }}</strong>
              <span class="pc-meta">
              {{ b.types.map((tp, i) => typeName(tp, b.typesZh[i])).join('/') }}
                <template v-if="b.hasSpread"> · {{ t('含全队攻击', 'Party-wide attacks') }}</template>
              </span>
            </div>
          </button>
        </div>
      </details>

      <div class="bb-controls">
        <div class="pc-seg" role="group" :aria-label="t('切换参考练度', 'Build Tier')">
          <button
            v-for="tl in data.tierLabels"
            :key="tl.key"
            type="button"
            class="pc-seg-btn"
            :class="{ active: tierKey === tl.key }"
            :aria-pressed="tierKey === tl.key"
            @click="tierKey = tl.key"
          >
          {{ trTierLabel(tl.label) }}
          </button>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="excludeLegendMega"
          class="bb-switch-btn"
          :class="{ active: excludeLegendMega }"
          :title="legendMegaHelp"
          @click="excludeLegendMega = !excludeLegendMega"
        >
          <span class="bb-switch-track" aria-hidden="true"><span class="bb-switch-thumb" /></span>
          <span>{{ t('不含传说 Mega', 'No Legend Megas') }}</span>
        </button>
        <button
          type="button"
          role="switch"
          :aria-checked="excludeFarmedMega"
          class="bb-switch-btn"
          :class="{ active: excludeFarmedMega }"
          :title="farmedMegaHelp"
          @click="excludeFarmedMega = !excludeFarmedMega"
        >
          <span class="bb-switch-track" aria-hidden="true"><span class="bb-switch-thumb" /></span>
          <span>{{ t('不含刷取 Mega', 'No Farmed Megas') }}</span>
        </button>
      </div>
      <details class="pc-details bb-mega-help">
        <summary>{{ t('哪些 Mega 会被排除？', 'Which Megas do the filters exclude?') }}</summary>
        <p><strong>{{ t('不含传说 Mega', 'No Legend Megas') }}</strong> · {{ legendMegaHelp }}</p>
        <p><strong>{{ t('不含刷取 Mega', 'No Farmed Megas') }}</strong> · {{ farmedMegaHelp }}</p>
      </details>
      <div class="bb-team-bar">
        <div class="pc-seg" role="group" :aria-label="t('首领专用队', 'Boss team')">
          <button type="button" class="pc-seg-btn" :aria-pressed="teamKind === 'legend'" :class="{ active: teamKind === 'legend' }" @click="teamKind = 'legend'">
            {{ t('含传说顶配', 'With Legendaries') }}
          </button>
          <button type="button" class="pc-seg-btn" :aria-pressed="teamKind === 'nonLegend'" :class="{ active: teamKind === 'nonLegend' }" @click="teamKind = 'nonLegend'">
            {{ t('纯非传说', 'No Legendaries') }}
          </button>
        </div>
        <button
          type="button"
          class="pc-btn" aria-live="polite"
          @click="copyNames(bossCopyKey, `${pokeName(currentBoss.bossId, currentBoss.nameZh)} ${teamKind === 'legend' ? `${t('10人含传说', 'Legend 10')}${legendFilterSuffix}` : `${t('纯非传说10人', '0-Legend 10')}${nonLegendFilterSuffix}`} (${tierLabel})`, activePlan.ids, activePlan.namesZh)"
        >
          {{ copiedKey === bossCopyKey ? t('已复制 10 人队', 'Copied') : t('复制 10 人队', 'Copy 10-Mon Team') }}
        </button>
      </div>
      <p v-if="failedKey === bossCopyKey" role="alert">{{ copyError }}</p>
      <div class="bb-estimates" aria-live="polite">
        <div v-for="(stat, i) in [activeWeekdayStat, activeWeekendStat]" :key="i">
          <strong>{{ i ? t('周末全色', 'Weekend') : t('平日单色', 'Weekday') }}</strong>
          <b>{{ tf('平均 {n} 阶', 'Avg. stage {n}', { n: stat.step }) }}</b>
          <span>{{ tf('{g} 方块 / {r} 彩虹', '{g} blocks / {r} Rainbow', { g: stat.got, r: stat.rb }) }}</span>
        </div>
      </div>
      <p class="bb-order">{{ tf('按编号排好 {n} 只。全程存活时，前 3 只各多放 1 次大招。', 'Keep all {n} in order. The first three get one extra special each if they survive the full fight.', { n: activePlan.ids.length }) }}</p>
      <div class="bb-team-10">
        <PokemonSlot
          v-for="(id, idx) in activePlan.ids"
          :key="`bb-${currentBoss.bossId}-${teamKind}-${tierKey}-${megaFilterKey}-${id}`"
          :id="id"
          :name="displayName(id, activePlan.namesZh[idx])"
          :caption="monCaption(activePlan, idx)"
          :shiny="isShinySlot(activePlan, idx)"
          :slot-no="idx + 1"
          :highlight="isShinySlot(activePlan, idx)"
          variant="avatar"
          size="md"
        />
      </div>
      <details class="pc-details">
        <summary>{{ tf('{name}的招式与模拟伤害', '{name}: moves and simulated damage', { name: pokeName(currentBoss.bossId, currentBoss.nameZh) }) }}</summary>
        <div class="bb-moves">
          <span v-for="m in currentBoss.moves" :key="m.key" class="bb-move-chip" :class="{ spread: m.isSpread }">
          {{ trMove(m.nameZh) }} ({{ typeName(m.type, m.typeZh) }} · {{ trCat(m.cat) }}{{ m.isSpread ? ' · AOE' : '' }})
          </span>
        </div>
        <p>{{ tf('{n} 秒总伤害：平日 {a}，周末 {b}。平日平均存活 {s} 秒。', 'Damage over {n}s: {a} on weekdays, {b} on weekends. Average weekday survival: {s}s.', { n: data.mechanics.durationSec, a: activeWeekdayStat.dmg.toLocaleString(), b: activeWeekendStat.dmg.toLocaleString(), s: activeWeekdayStat.durSec }) }}</p>
      </details>
      <details class="pc-details">
        <summary>{{ t('对比裸 R0 和终局顶配 R5 的收益', 'Compare Bare R0 and Endgame R5 rewards') }}</summary>
        <div class="pc-table-wrap" style="margin-top: 14px;">
          <table class="pc-table">
            <thead>
              <tr>
                <th>{{ t('方案档位', 'Plan Tier') }}</th>
                <th>{{ t('平日均阶段', 'Weekday Stage') }}</th>
                <th>{{ t('平日单色 / 彩虹', 'Weekday Yield') }}</th>
                <th>{{ t('周末均阶段', 'Weekend Stage') }}</th>
                <th>{{ t('周末全色 / 彩虹', 'Weekend Yield') }}</th>
                <th>{{ t('平均存活', 'Avg Survival') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="tl in data.tierLabels" :key="tl.key" :class="{ 'bb-row-active': tierKey === tl.key }">
                <td><strong>{{ trTierLabel(tl.label) }}</strong></td>
                <td>{{ tf('第 {s} 阶', 'Stage {s}', { s: activeTeam.tiers[tl.key].weekday.step }) }}</td>
                <td>{{ activeTeam.tiers[tl.key].weekday.got }} / <strong>{{ activeTeam.tiers[tl.key].weekday.rb }} {{ t('彩虹', 'Rainbow') }}</strong></td>
                <td>{{ tf('第 {s} 阶', 'Stage {s}', { s: activeTeam.tiers[tl.key].weekend.step }) }}</td>
                <td>{{ activeTeam.tiers[tl.key].weekend.got }} / <strong>{{ activeTeam.tiers[tl.key].weekend.rb }} {{ t('彩虹', 'Rainbow') }}</strong></td>
                <td>{{ activeTeam.tiers[tl.key].weekday.durSec }}s</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </section>

    <section class="bb-universal">
      <div class="pc-section-title">
        <span>{{ tf('{n} 只首领通用队', 'One team for all {n} bosses', { n: data.bosses.length }) }}</span>
        <div class="bb-controls">
          <div class="pc-seg" role="group" :aria-label="t('切换通用队类型', 'Universal Team Type')">
            <button type="button" class="pc-seg-btn" :class="{ active: univKind === 'legend' }" :aria-pressed="univKind === 'legend'" @click="univKind = 'legend'">
            {{ `${t('含传说通用', 'With Legendaries')}${legendFilterSuffix}` }}
            </button>
            <button type="button" class="pc-seg-btn" :class="{ active: univKind === 'nonLegend' }" :aria-pressed="univKind === 'nonLegend'" @click="univKind = 'nonLegend'">
            {{ `${t('纯非传说通用', '0-Legendary')}${nonLegendFilterSuffix}` }}
            </button>
          </div>
          <button
            type="button"
            class="pc-btn" aria-live="polite"
            @click="copyNames(universalCopyKey, `${t('全16方块首领通用10人', 'Universal 10')} (${univKind === 'legend' ? `${t('含传说', 'With Legendaries')}${legendFilterSuffix}` : `${t('纯非传说', '0-Legend')}${nonLegendFilterSuffix}`} · ${tierLabel})`, activeUnivPlan.ids, activeUnivPlan.namesZh)"
          >
          {{ copiedKey === universalCopyKey ? t('已复制', 'Copied') : t('复制通用队', 'Copy Universal Team') }}
          </button>
        </div>
      </div>
      <p v-if="failedKey === universalCopyKey" role="alert">{{ copyError }}</p>
      <div class="bb-univ-summary">
        <span class="bb-average">
        {{ tierLabel }} ·
        {{
          tf('平日均 {avg} 阶（最低 {min} 阶 · 均 {got} 方块 / {rb} 彩虹）', 'Weekday avg {avg} (min {min} · {got} blocks / {rb} Rainbow)', {
            avg: activeUniv.tiers[tierKey].weekday.avgStep,
            min: activeUniv.tiers[tierKey].weekday.minStep,
            got: activeUniv.tiers[tierKey].weekday.avgGot,
            rb: activeUniv.tiers[tierKey].weekday.avgRb
          })
        }}
        </span>
        <span class="bb-average">
        {{
          tf('周末均 {avg} 阶（均 {got} 方块 / {rb} 彩虹）', 'Weekend avg {avg} ({got} blocks / {rb} Rainbow)', {
            avg: activeUniv.tiers[tierKey].weekend.avgStep,
            got: activeUniv.tiers[tierKey].weekend.avgGot,
            rb: activeUniv.tiers[tierKey].weekend.avgRb
          })
        }}
        </span>
      </div>

      <div class="bb-team-10">
        <PokemonSlot
          v-for="(id, idx) in activeUnivPlan.ids"
          :key="`bb-u-${univKind}-${tierKey}-${megaFilterKey}-${id}`"
          :id="id"
          :name="displayName(id, activeUnivPlan.namesZh[idx])"
          :caption="monCaption(activeUnivPlan, idx)"
          :shiny="isShinySlot(activeUnivPlan, idx)"
          :slot-no="idx + 1"
          :highlight="isShinySlot(activeUnivPlan, idx)"
          variant="avatar"
          size="md"
        />
      </div>
    </section>

    <details class="pc-details bb-rules-fold">
      <summary>{{ t('出战规则、Mega 筛选和奖励上限', 'Team rules, Mega filters and reward caps') }}</summary>
      <div class="bb-mech-grid" style="margin-top: 12px;">
        <div class="pc-kpi">
          <div class="pc-kpi-label">{{ t('解锁与节奏', 'Unlock & Format') }}</div>
          <div class="pc-kpi-val">{{ t('每日 1 次 · 150 秒', '1× Daily · 150s') }}</div>
          <div class="pc-meta">{{ t(data.mechanics.unlock, 'Unlocked after Unova League') }}</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">{{ t('出战人数', 'Party Size') }}</div>
          <div class="pc-kpi-val ok">{{ t('10 只同时输出', '10 Active Slots') }}</div>
          <div class="pc-meta">{{ t('不限传说 · 至多 1 只超级进化 · 严守同族唯一', 'Unlimited Legendaries · Max 1 Mega · Unique species') }}</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">{{ t('平日单色上限', 'Weekday Mono Cap') }}</div>
          <div class="pc-kpi-val">
            {{ tf('{b} 方块 / {r} 彩虹', '{b} Blocks / {r} Rainbow', { b: data.mechanics.weekdayTotalBlocs, r: data.mechanics.weekdayMaxRainbow }) }}
          </div>
          <div class="pc-meta">{{ tf('共 {s} 阶（第 8 阶 3 彩虹）', '{s} stages (Stage 8 grants 3 Rainbow)', { s: data.mechanics.weekdaySteps }) }}</div>
        </div>
        <div class="pc-kpi">
          <div class="pc-kpi-label">{{ t('周末全色上限', 'Weekend All-Color Cap') }}</div>
          <div class="pc-kpi-val warn">
            {{ tf('{b} 方块 / {r} 彩虹', '{b} Blocks / {r} Rainbow', { b: data.mechanics.weekendTotalBlocs, r: data.mechanics.weekendMaxRainbow }) }}
          </div>
          <div class="pc-meta">{{ tf('周六/周日共 {s} 阶', 'Sat/Sun · {s} stages', { s: data.mechanics.weekendSteps }) }}</div>
        </div>
      </div>
      <div class="bb-speed-note">
        <strong>{{ t('出手顺序', 'Attack order') }}</strong>{{ t('：', ': ') }}{{
          t(
            data.mechanics.speedNote,
            'Player Speed has no effect on attack intervals. Over 150 seconds, surviving Pokémon in slots 1–3 can use 13 triple-damage specials, while slots 4–10 can use 12. Teams are ordered by descending solo output so the top three attackers get the extra special. Metrics for each boss are averaged over 70 deterministic runs (50 weekday and 20 weekend).'
          )
        }}
        <div>{{ t(
          data.mechanics.shinyNote ?? '仅保留「终局顶配 R5」与「裸 R0」两套独立最优方案：终局顶配 R5 按全员异色（含精英 V 后 ✦ 阶段解锁的异色传说与传说超级进化）、全 6 区满异色图鉴 +20%、满单味 +20% 模拟；裸 R0 按无异色（+0%）、无口味（+0%）独立求解。可按需开启「不含传说 Mega」（排除 8 只团体战至尊/传说超级进化）与「不含刷取 Mega」（排除 29 只概率刷取的非传说超级进化，保留主线赠送池 7 形态与 R5 自动送、战斗塔 165F/异色 200F、饲育屋孵蛋必给的 6 只里程碑 Mega）。',
          'Only two independently optimized presets are shown: Endgame Max R5 (all shiny incl. Elite V ✦ Chroma Legendaries/Megas, maxed 6-region Shiny Dex +20%, maxed +20% taste, R5) and Bare R0 (non-shiny +0%, no taste, R0). Toggle "No Legend Megas" to exclude the 8 raid Supreme/Legendary Megas, and "No Farmed Megas" to exclude the 29 RNG-farmed non-legendary Megas while keeping the 7-form story pool plus 6 milestone Megas (Rank 5, Battle Tower 165F / shiny 200F, Daycare hatching).'
        ) }}</div>
        <div>{{ t('两套战斗方案都计入游戏内升至 R5、战斗塔 165F（异色 200F）和饲育屋孵蛋（袋兽 / 25 蛋差不多娃娃）里程碑解锁的 Mega 石。', 'Both combat presets include Mega Stones unlocked by reaching Rank 5 in-game, clearing Battle Tower 165F (shiny 200F), or hatching at the Daycare (Kangaskhan / 25-egg Audino).') }}</div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.bb-wrap {
  container: boss / inline-size;
  min-width: 0;
  font-size: 14px;
  line-height: 1.55;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.bb-wrap .pc-meta, .bb-average, .bb-switch-btn, .bb-estimates span { font-size: 13px; color: var(--vp-c-text-2); }
.bb-wrap p { margin: 8px 0; font-size: 14px; line-height: 1.6; }
.bb-target, .bb-controls, .bb-team-bar, .bb-title, .bb-moves, .bb-estimates > div {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.bb-target, .bb-picker { background: var(--tint); padding: 8px 12px; }
.bb-target { border-left: 4px solid var(--accent); }
.bb-picker { border-top: 1px dashed var(--keyline); margin-bottom: 12px; }
.bb-wrap .bb-mega-help { margin-top: 4px; padding-block: 8px; }
.bb-picker summary { scroll-margin-top: 160px; color: var(--accent); cursor: pointer; font-weight: 700; line-height: 1.75; }
.bb-identity { flex: 1; min-width: 0; }
.bb-title strong, .bb-estimates b { font-size: 17px; color: var(--accent); }
.bb-wrap .spread { color: var(--pc-warn); font-weight: 650; }
.bb-hero-spr-link { position: relative; flex-shrink: 0; }
.bb-dex-dot { position: absolute; right: 0; bottom: 0; background: var(--pc-surface); color: var(--accent); padding: 0 3px; }
.bb-hero-spr, .bb-boss-spr { image-rendering: pixelated; object-fit: contain; flex: none; }
.bb-boss-grid, .bb-mech-grid {
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 12px 0 6px;
}
.bb-boss-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: 5px;
  text-align: left;
  background: var(--pc-surface);
}
.bb-boss-btn.active, .bb-boss-btn:hover { color: var(--accent); border-color: var(--accent); }
.bb-boss-btn.active { box-shadow: inset 3px 0 var(--accent); }
.bb-boss-info { display: grid; line-height: 1.35; min-width: 0; }
.bb-team-bar { justify-content: space-between; margin: 8px 0 12px; }
.bb-wrap .pc-seg-btn, .bb-wrap .pc-btn { white-space: normal; height: auto; padding: 6px 10px; }
.bb-wrap .pc-btn { color: var(--accent); border-color: var(--keyline); min-height: 38px; }
.bb-switch-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; font-weight: 650; }
.bb-switch-btn.active { color: var(--accent); }
.bb-switch-track { display: flex; align-items: center; padding: 3px; width: 30px; background: var(--vp-c-text-2); border-radius: 5px; }
.bb-switch-thumb { width: 12px; height: 12px; border-radius: 2px; background: var(--pc-surface); }
.bb-switch-btn.active .bb-switch-track { justify-content: flex-end; background: var(--accent); }
.bb-estimates, .bb-univ-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-block: 1px solid var(--keyline);
  margin-bottom: 10px;
}
.bb-estimates > div, .bb-average { padding: 9px 12px; gap: 2px 10px; }
.bb-estimates > div + div, .bb-average + .bb-average { border-left: 1px dashed var(--keyline); }
.bb-team-10 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.bb-team-10 :deep(.ps-avatar-chip) {
  width: 100%;
  min-width: 0;
  padding: 16px 4px 8px;
  border: 0;
  border-bottom: 3px solid var(--keyline);
  border-radius: 5px;
  box-shadow: none;
  background: var(--vp-c-bg-soft);
}
.bb-team-10 :deep(.ps-avatar-chip:nth-child(-n+3)) { border-color: var(--accent); background: var(--tint); }
.bb-team-10 :deep(.ps-avatar-idx) {
  left: 4px;
  top: 4px;
  min-width: 18px;
  font-size: 13px;
  color: white;
  background: var(--ink);
  opacity: 1;
  border-radius: 3px;
}
.bb-team-10 :deep(.ps-avatar-name), .bb-team-10 :deep(.ps-avatar-cap) { color: var(--vp-c-text-1); font-size: 13px; line-height: 1.45; }
.bb-universal { margin: 24px 0; }
.bb-universal .bb-controls { justify-content: space-between; width: 100%; }
.bb-moves { gap: 6px 18px; }
.bb-wrap .bb-row-active td { background: var(--tint); }
.bb-wrap .pc-kpi-val { font-size: 17px; white-space: normal; }
.bb-speed-note > div { margin-top: 8px; }
@container boss (max-width: 680px) {
  .bb-boss-grid, .bb-mech-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .bb-estimates > div { flex-direction: column; align-items: flex-start; padding-inline: 6px; }
  .bb-controls .pc-seg, .bb-team-bar .pc-seg { width: 100%; }
  .bb-wrap .pc-seg-btn { flex: 1 1 0; padding-inline: 4px; }
}
@container boss (max-width: 520px) {
  .bb-team-10 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .bb-wrap .pc-btn { width: 100%; }
  .bb-boss-spr { width: 30px; height: 30px; }
  .bb-boss-btn { gap: 4px; padding-inline: 4px; }
  .bb-univ-summary, .bb-mech-grid { grid-template-columns: 1fr; }
  .bb-average + .bb-average { border-left: none; border-top: 1px dashed var(--keyline); }
}
</style>
