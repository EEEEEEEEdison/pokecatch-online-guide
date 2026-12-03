<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import challengesData from '../../data/legend-challenges.json';
import {
  challengeRegion,
  initTeamIconSize,
  teamIconSize,
  type PokedexRegionKey,
  type TeamIconSizeKey
} from '../utils/pageContext';
import TeamAvatarStrip from './TeamAvatarStrip.vue';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';

const { isEn, t, tf, localePath, pokeName, regionName } = useLocale();
const { trCostText: trCostStr } = useDomainI18n();

const FORM_SPRITE_ID: Record<number, number> = {
  38601: 10001,
  38602: 10002,
  38603: 10003,
  49201: 10006,
  48701: 10007,
  64801: 10018,
  64101: 10019,
  64201: 10020,
  64501: 10021,
  64601: 10022,
  64602: 10023
};

const WEATHER_LABEL: Record<string, { zh: string; en: string }> = {
  clear: { zh: '晴朗', en: 'Clear' },
  sun: { zh: '大晴天', en: 'Sunny' },
  rain: { zh: '下雨', en: 'Rain' },
  storm: { zh: '雷暴', en: 'Storm' },
  snow: { zh: '下雪', en: 'Snow' },
  sand: { zh: '沙暴', en: 'Sandstorm' },
  fog: { zh: '浓雾', en: 'Fog' },
  breeze: { zh: '微风', en: 'Breeze' },
  gale: { zh: '强风', en: 'Gale' },
  ash: { zh: '火山灰', en: 'Volcanic Ash' }
};

const REGIONS: PokedexRegionKey[] = ['all', 'kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];

const ICON_SIZES: { key: TeamIconSizeKey; zh: string; en: string }[] = [
  { key: 'sm', zh: '小', en: 'S' },
  { key: 'md', zh: '中', en: 'M' },
  { key: 'lg', zh: '大', en: 'L' }
];

type DiffKey = '0' | '1' | '2' | '3' | '4' | '5';
type ViewMode = 'squads' | 'frontier';
type SortMode = 'default' | 'cost' | 'winRate';
type MemberConstraint = 'noShiny' | 'noTaste' | 'missing';

const DIFF_META: { key: DiffKey; zh: string; en: string; rewardZh: string; rewardEn: string }[] = [
  { key: '0', zh: '普通', en: 'Normal', rewardZh: '捕获本体 · 不限传说', rewardEn: 'Catch Boss · Unlimited Legendaries' },
  { key: '1', zh: '精英 I', en: 'Elite I', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '2', zh: '精英 II', en: 'Elite II', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '3', zh: '精英 III', en: 'Elite III', rewardZh: '专属边框 · 限 1 传说', rewardEn: 'Frame Unlock · Max 1 Legendary' },
  { key: '4', zh: '精英 IV', en: 'Elite IV', rewardZh: '宝石奖励 · 限 1 传说', rewardEn: 'Gem Reward · Max 1 Legendary' },
  { key: '5', zh: '精英 V', en: 'Elite V', rewardZh: '终极边框 · 限 1 传说', rewardEn: 'Final Frame · Max 1 Legendary' }
];

function trNoEliteReason(r?: string | null): string {
  if (!r || !isEn.value) return r || '';
  if (r.includes('代欧奇希斯')) return 'Elite mode always fights Normal Forme Deoxys (#386)';
  if (r.includes('卡带形态')) return 'Drive formes have no separate Elite mode (clear base Genesect Elite first)';
  return r;
}

interface MonBuild {
  s: number;
  t: number;
  k?: number;
  pct?: number;
  r: number;
  lbl: string;
}

interface ChallengeTeam {
  rank: number;
  ids: number[];
  namesZh: string[];
  tierIdx?: number;
  tierKey: string;
  tierLabel: string;
  costScore?: number;
  costSummary?: string;
  monBuilds?: MonBuild[];
  winRate: number;
  oldWinRate?: number;
  avgKo: number;
  avgTurns: number;
  bossHp?: number;
  isZeroLegend?: boolean;
}

interface SquadVariant {
  variantIdx: number;
  tierIdx?: number;
  tierKey: string;
  tierLabel: string;
  winRate: number;
  avgKo: number;
  avgTurns: number;
  bossHp?: number;
  costScore: number;
  costSummary: string;
  isZeroShiny: boolean;
  isZeroTaste?: boolean;
  isZeroRank?: boolean;
  monBuilds: MonBuild[];
}

interface ChallengeSquad {
  rank: number;
  compKey: string;
  ids: number[];
  namesZh: string[];
  isZeroLegend: boolean;
  hasZeroShiny: boolean;
  hasZeroTaste?: boolean;
  hasZeroRank?: boolean;
  maxWinRate: number;
  minCostScore: number;
  minCostSummary: string;
  minNoShinyCostScore?: number;
  variants: SquadVariant[];
}

interface DiffBucket {
  elite?: number;
  minTierKey: string;
  minTierLabel: string;
  minCostSummary?: string;
  minCostScore?: number;
  bossHp: number;
  top10: ChallengeTeam[];
  squads?: ChallengeSquad[];
}

interface BossChallenge {
  key: string;
  foeId: number;
  nameZh: string;
  kind: string;
  region: string;
  regionZh: string;
  weather: string;
  when: string | null;
  hasElite: boolean;
  noEliteReason: string | null;
  normal: DiffBucket;
  elites: Record<string, DiffBucket> | null;
}

const bosses = (challengesData as unknown as { bosses: BossChallenge[] }).bosses || [];
const universal = (challengesData as unknown as { universal?: Record<string, any[]> }).universal || {};

const regionFilter = challengeRegion;
const searchQuery = ref('');
const eliteFilter = ref<'all' | 'elite'>('all');
const selectedFoeId = ref<number>(bosses[0]?.foeId ?? 150);
const selectedDiff = ref<DiffKey>('1');
const bossListOpen = ref(false);
const viewMode = ref<ViewMode>('squads');
const sortMode = ref<SortMode>('default');
const onlyZeroLegend = ref(false);
const onlyZeroShiny = ref(false);
const onlyZeroTaste = ref(false);
const onlyZeroRank = ref(false);
const onlySteady80 = ref(false);
const showAllMembers = ref(false);
const memberFilterBar = ref<HTMLElement | null>(null);
const activeMemberId = ref<number | null>(null);
const copiedKey = ref('');

type MemberConstraints = Partial<Record<MemberConstraint, boolean>>;
const memberConstraints = reactive<Partial<Record<number, MemberConstraints>>>({});
// 每张阵容卡片手动选中的变体序号（key 为 squad.compKey）
const selectedVariantIdx = reactive<Record<string, number>>({});

function selectBossFromUrl() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('boss');
  if (!raw) return;
  const bid = Number(raw);
  if (!Number.isFinite(bid)) return;
  const target = bosses.find((b) => b.foeId === bid);
  if (!target) return;
  regionFilter.value = 'all';
  eliteFilter.value = 'all';
  searchQuery.value = '';
  selectedFoeId.value = target.foeId;
  const diffRaw = params.get('diff');
  if (!target.hasElite) {
    selectedDiff.value = '0';
  } else if (diffRaw && (['0', '1', '2', '3', '4', '5'] as const).includes(diffRaw as DiffKey)) {
    selectedDiff.value = diffRaw as DiffKey;
  }
}

onMounted(() => {
  initTeamIconSize();
  selectBossFromUrl();
  document.addEventListener('click', closeMemberOptionsOutside);
});

onUnmounted(() => document.removeEventListener('click', closeMemberOptionsOutside));

const filteredBosses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return bosses.filter((b) => {
    if (regionFilter.value !== 'all' && b.region !== regionFilter.value) return false;
    if (eliteFilter.value === 'elite' && !b.hasElite) return false;
    if (q) {
      const hitName =
        b.nameZh.toLowerCase().includes(q) ||
        pokeName(b.foeId, b.nameZh).toLowerCase().includes(q) ||
        String(b.foeId).includes(q);
      const hitReg = b.regionZh.toLowerCase().includes(q) || regionName(b.region).toLowerCase().includes(q);
      const hitTeam =
        b.normal.top10.some((tm) => tm.ids.some((id, idx) => (tm.namesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q))) ||
        Object.values(b.elites || {}).some(
          (eb) =>
            eb.top10.some((tm) => tm.ids.some((id, idx) => (tm.namesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q))) ||
            (eb.squads || []).some((sq) => sq.ids.some((id, idx) => (sq.namesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q)))
        );
      if (!hitName && !hitReg && !hitTeam) return false;
    }
    return true;
  });
});

watch(
  filteredBosses,
  (list) => {
    if (!list.length) return;
    if (!list.some((b) => b.foeId === selectedFoeId.value)) {
      selectedFoeId.value = list[0].foeId;
    }
  },
  { immediate: true }
);

const currentBoss = computed<BossChallenge | null>(
  () => filteredBosses.value.find((b) => b.foeId === selectedFoeId.value) || filteredBosses.value[0] || null
);

watch(
  currentBoss,
  (b) => {
    if (!b) return;
    if (!b.hasElite && selectedDiff.value !== '0') {
      selectedDiff.value = '0';
    }
  },
  { immediate: true }
);

watch(regionFilter, () => {
  bossListOpen.value = false;
});

watch(searchQuery, (val) => {
  if (val.trim()) bossListOpen.value = true;
});

const currentIdx = computed(() =>
  currentBoss.value ? filteredBosses.value.findIndex((b) => b.foeId === currentBoss.value!.foeId) : -1
);
const prevBoss = computed(() => (currentIdx.value > 0 ? filteredBosses.value[currentIdx.value - 1] : null));
const nextBoss = computed(() =>
  currentIdx.value >= 0 && currentIdx.value < filteredBosses.value.length - 1
    ? filteredBosses.value[currentIdx.value + 1]
    : null
);

function getBucket(b: BossChallenge, diff: DiffKey): DiffBucket | null {
  if (diff === '0') return b.normal;
  return b.elites?.[diff] || null;
}

const currentBucket = computed<DiffBucket | null>(() => {
  if (!currentBoss.value) return null;
  return getBucket(currentBoss.value, selectedDiff.value);
});

const hasSquads = computed(() => selectedDiff.value !== '0' && Boolean(currentBucket.value?.squads?.length));
const effectiveViewMode = computed<ViewMode>(() => (hasSquads.value ? viewMode.value : 'frontier'));

function clearMemberFilters() {
  activeMemberId.value = null;
  for (const k of Object.keys(memberConstraints)) {
    delete memberConstraints[Number(k)];
  }
}

function clearAllFilters() {
  onlyZeroLegend.value = false;
  onlyZeroShiny.value = false;
  onlyZeroTaste.value = false;
  onlyZeroRank.value = false;
  onlySteady80.value = false;
  clearMemberFilters();
}

watch(currentBucket, () => {
  clearAllFilters();
  showAllMembers.value = false;
  for (const k of Object.keys(selectedVariantIdx)) {
    delete selectedVariantIdx[k];
  }
});

watch(effectiveViewMode, () => {
  activeMemberId.value = null;
});

interface PoolMember {
  id: number;
  nameZh: string;
  count: number;
  everShiny: boolean;
  everTaste: boolean;
}

const bucketMembers = computed<PoolMember[]>(() => {
  const bucket = currentBucket.value;
  if (!bucket) return [];
  const members = new Map<number, PoolMember>();
  const squadsView = effectiveViewMode.value === 'squads';
  const rows = [...(bucket.squads ?? []), ...bucket.top10];
  for (const row of rows) {
    const builds = 'variants' in row ? row.variants.map((variant) => variant.monBuilds) : [row.monBuilds];
    row.ids.forEach((id, index) => {
      const member = members.get(id) ?? { id, nameZh: row.namesZh[index], count: 0, everShiny: false, everTaste: false };
      if (('variants' in row) === squadsView) member.count++;
      member.everShiny ||= builds.some((team) => team?.[index]?.s === 1);
      member.everTaste ||= builds.some((team) => (team?.[index]?.t ?? 0) > 0);
      members.set(id, member);
    });
  }
  return [...members.values()].filter((member) => member.count > 0).sort((a, b) => b.count - a.count ||
    Number(b.everShiny || b.everTaste) - Number(a.everShiny || a.everTaste) || a.id - b.id);
});

const visiblePoolMembers = computed(() => showAllMembers.value ? bucketMembers.value : bucketMembers.value.filter(
  (member, index) => index < 12 || member.id === activeMemberId.value || memberConstraints[member.id]
));
const activeMember = computed(() => bucketMembers.value.find((member) => member.id === activeMemberId.value));
const hasActiveFilters = computed(() => onlyZeroLegend.value || onlyZeroShiny.value || onlyZeroTaste.value || onlyZeroRank.value ||
  onlySteady80.value || Object.keys(memberConstraints).length > 0);

function closeMemberOptionsOutside(event: MouseEvent) {
  if (!memberFilterBar.value?.contains(event.target as Node)) activeMemberId.value = null;
}

function getMemberState(id: number) {
  const constraints = memberConstraints[id];
  if (constraints?.missing) return 'missing';
  if (constraints?.noShiny && constraints.noTaste) return 'no-shiny-no-taste';
  if (constraints?.noShiny) return 'no-shiny';
  if (constraints?.noTaste) return 'no-taste';
  return 'none';
}

function toggleMemberConstraint(id: number, key: MemberConstraint) {
  const constraints = { ...memberConstraints[id] };
  if (constraints[key]) delete constraints[key];
  else constraints[key] = true;
  if (Object.keys(constraints).length) memberConstraints[id] = constraints;
  else delete memberConstraints[id];
}

function selectBoxMember(member: PoolMember) {
  if (member.everShiny || member.everTaste) {
    activeMemberId.value = activeMemberId.value === member.id ? null : member.id;
  } else {
    activeMemberId.value = null;
    toggleMemberConstraint(member.id, 'missing');
  }
}

function isZeroTaste(build: { isZeroTaste?: boolean; monBuilds?: MonBuild[] }): boolean {
  return build.isZeroTaste ?? (build.monBuilds?.every((member) => member.t === 0) ?? false);
}

function isZeroRank(build: { isZeroRank?: boolean; monBuilds?: MonBuild[] }): boolean {
  return build.isZeroRank ?? (build.monBuilds?.every((member) => member.r === 0) ?? false);
}

function isFrontierZeroShiny(team: ChallengeTeam): boolean {
  return team.monBuilds?.every((member) => member.s === 0) ?? false;
}

function matchesBoxBuild(ids: number[], builds?: MonBuild[]): boolean {
  return ids.every((id, index) => {
    const constraints = memberConstraints[id];
    if (constraints?.missing) return false;
    return !(constraints?.noShiny && builds?.[index]?.s === 1) && !(constraints?.noTaste && (builds?.[index]?.t ?? 0) > 0);
  });
}

const activeQuickFilters = computed(() => ({
  zeroShiny: onlyZeroShiny.value,
  zeroTaste: onlyZeroTaste.value,
  zeroRank: onlyZeroRank.value,
  zeroLegend: onlyZeroLegend.value,
  steady80: onlySteady80.value
}));

type QuickFilters = typeof activeQuickFilters.value;

function matchesQuickFilters(build: SquadVariant | ChallengeTeam, zeroLegend: boolean | undefined, filters: QuickFilters): boolean {
  if (filters.zeroLegend && !zeroLegend) return false;
  if (filters.zeroShiny && !('isZeroShiny' in build ? build.isZeroShiny : isFrontierZeroShiny(build))) return false;
  if (filters.zeroTaste && !isZeroTaste(build)) return false;
  if (filters.zeroRank && !isZeroRank(build)) return false;
  return !filters.steady80 || build.winRate >= 80;
}

function isVariantAllowed(squad: ChallengeSquad, variant: SquadVariant, filters: QuickFilters): boolean {
  return matchesQuickFilters(variant, squad.isZeroLegend, filters) && matchesBoxBuild(squad.ids, variant.monBuilds);
}

function isFrontierTeamAllowed(team: ChallengeTeam, filters: QuickFilters): boolean {
  return matchesQuickFilters(team, team.isZeroLegend, filters) && matchesBoxBuild(team.ids, team.monBuilds);
}

interface ResolvedSquadRow {
  squad: ChallengeSquad;
  eligibleVariants: SquadVariant[];
  activeVariant: SquadVariant;
  isLowestFirstClear: boolean;
}

const bestFrontierCompKey = computed(() => {
  const top = currentBucket.value?.top10?.[0];
  if (!top) return '';
  return [...top.ids].sort((a, b) => a - b).join(',');
});

const resolvedSquads = computed<ResolvedSquadRow[]>(() => {
  const squads = currentBucket.value?.squads || [];
  const rows: ResolvedSquadRow[] = [];
  const filters = activeQuickFilters.value;

  for (const sq of squads) {
    const eligible = sq.variants.filter((v) => isVariantAllowed(sq, v, filters));
    if (!eligible.length) continue;

    const manualIdx = selectedVariantIdx[sq.compKey];
    let active = eligible.find((v) => v.variantIdx === manualIdx);
    if (!active) {
      if (sortMode.value === 'winRate') {
        active = eligible.slice().sort((a, b) => b.winRate - a.winRate || a.costScore - b.costScore)[0];
      } else {
        active = eligible[0];
      }
    }

    rows.push({
      squad: sq,
      eligibleVariants: eligible,
      activeVariant: active,
      isLowestFirstClear: sq.compKey === bestFrontierCompKey.value
    });
  }

  if (sortMode.value === 'cost') {
    rows.sort((a, b) => a.activeVariant.costScore - b.activeVariant.costScore || b.activeVariant.winRate - a.activeVariant.winRate);
  } else if (sortMode.value === 'winRate') {
    rows.sort((a, b) => b.activeVariant.winRate - a.activeVariant.winRate || a.activeVariant.costScore - b.activeVariant.costScore);
  }
  return rows;
});

// 统计各快捷筛选按钮对应的可选数量
const squadStats = computed(() => {
  const squads = currentBucket.value?.squads || [];
  const total = squads.length;
  const zeroShiny = squads.filter((s) => s.hasZeroShiny).length;
  const zeroTaste = squads.filter((s) => s.hasZeroTaste ?? s.variants.some(isZeroTaste)).length;
  const zeroRank = squads.filter((s) => s.hasZeroRank ?? s.variants.some(isZeroRank)).length;
  const zeroLegend = squads.filter((s) => s.isZeroLegend).length;
  const steady80 = squads.filter((s) => s.maxWinRate >= 80).length;
  const maxWinRate = squads.length
    ? Math.max(...squads.map((s) => s.maxWinRate))
    : currentBucket.value?.top10?.length
      ? Math.max(...currentBucket.value.top10.map((t) => t.winRate))
      : 0;
  return { total, zeroShiny, zeroTaste, zeroRank, zeroLegend, steady80, maxWinRate };
});

const bucketFilterStats = computed(() => {
  if (effectiveViewMode.value === 'squads') return squadStats.value;
  const teams = currentBucket.value?.top10 || [];
  return {
    zeroShiny: teams.filter(isFrontierZeroShiny).length,
    zeroTaste: teams.filter(isZeroTaste).length,
    zeroRank: teams.filter(isZeroRank).length,
    zeroLegend: teams.filter((team) => team.isZeroLegend).length,
    steady80: teams.filter((team) => team.winRate >= 80).length
  };
});

const filterStats = computed(() => {
  const counts = { zeroShiny: 0, zeroTaste: 0, zeroRank: 0, zeroLegend: 0, steady80: 0 };
  const squads = currentBucket.value?.squads ?? [];
  const teams = currentBucket.value?.top10 ?? [];
  const active = activeQuickFilters.value;

  for (const key of Object.keys(counts) as (keyof QuickFilters)[]) {
    const filters = { ...active, [key]: true };
    counts[key] = effectiveViewMode.value === 'squads'
      ? squads.filter((squad) => squad.variants.some((variant) => isVariantAllowed(squad, variant, filters))).length
      : teams.filter((team) => isFrontierTeamAllowed(team, filters)).length;
  }
  return counts;
});

// 兼容首通总榜视图（及普通难度）
const displayedFrontierTeams = computed<ChallengeTeam[]>(() => {
  const list = currentBucket.value?.top10 || [];
  const filters = activeQuickFilters.value;
  return list.filter((team) => isFrontierTeamAllowed(team, filters));
});

function selectVariant(compKey: string, variantIdx: number) {
  selectedVariantIdx[compKey] = variantIdx;
}

function spriteUrl(foeId: number) {
  const baseNum = foeId > 1000 ? Math.floor(foeId / 100) : foeId;
  const sid = FORM_SPRITE_ID[foeId] ?? baseNum;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${sid}.png`;
}

function costBadgeClass(monBuilds?: MonBuild[], tierKey?: string) {
  if (monBuilds?.length) {
    const ranks = monBuilds.reduce((acc, b) => acc + (b.r || 0), 0);
    const shinies = monBuilds.filter((b) => b.s === 1).length;
    if (ranks === 0 && shinies === 0) return 'pc-badge-ok';
    if (ranks === 0) return 'pc-badge-neutral';
    if (ranks <= 4) return 'pc-badge-warn';
    return 'pc-badge-purple';
  }
  if (tierKey === 'raw_R0' || tierKey === 'taste_R0' || tierKey === 'shiny_R0') return 'pc-badge-ok';
  if (tierKey === 'shiny_R1' || tierKey === 'shiny_R2') return 'pc-badge-neutral';
  if (tierKey === 'shiny_R3' || tierKey === 'shiny_R4') return 'pc-badge-warn';
  return 'pc-badge-purple';
}

function compactVariantCost(v: SquadVariant): string {
  const ranks = v.monBuilds.reduce((total, member) => total + member.r, 0);
  const shinies = v.monBuilds.filter((member) => member.s === 1).length;
  const opened = v.monBuilds.filter((member) => member.t > 0);
  const cubes = opened.reduce((total, member) => total + (member.k ?? member.t - 1), 0);
  if (ranks === 0 && shinies === 0 && opened.length === 0) return t('裸R0', 'Bare R0');
  if (isEn.value) {
    const taste = !opened.length ? '0T' : cubes === 0 ? `${opened.length} Nat` : `${opened.length}T(${cubes}c)`;
    return `${ranks}R · ${shinies}S · ${taste}`;
  }
  const taste = !opened.length ? '0味' : cubes === 0 ? `${opened.length}天然` : `${opened.length}味(${cubes}颗)`;
  return `${ranks > 0 ? '共' : ''}${ranks}阶·${shinies}闪·${taste}`;
}

function formatWeather(w?: string) {
  if (!w) return t('晴朗', 'Clear');
  const entry = WEATHER_LABEL[w];
  if (entry) return isEn.value ? entry.en : entry.zh;
  const m = w.match(/^([a-z]+)(\(.*\))$/i);
  if (m && WEATHER_LABEL[m[1].toLowerCase()]) {
    const e = WEATHER_LABEL[m[1].toLowerCase()];
    const suffix = isEn.value ? m[2].replace('(动态)', ' (Dynamic)') : m[2];
    return `${isEn.value ? e.en : e.zh}${suffix}`;
  }
  return w;
}

function compactBucketCost(bucket?: DiffBucket | null): string {
  if (!bucket) return '-';
  const top = bucket.top10?.[0];
  if (top?.monBuilds?.length) {
    const ranks = top.monBuilds.reduce((total, member) => total + member.r, 0);
    const shinies = top.monBuilds.filter((member) => member.s === 1).length;
    const opened = top.monBuilds.filter((member) => member.t > 0).length;
    if (ranks === 0 && shinies === 0 && opened === 0) return t('全员裸 R0', 'All Bare R0');
    return t(`${ranks > 0 ? '共' : ''}${ranks}阶·${shinies}闪·${opened}味`, `${ranks}R·${shinies}S·${opened}T`);
  }
  return trCostStr(bucket.minTierLabel || '-');
}

function selectBoss(foeId: number) {
  selectedFoeId.value = foeId;
  bossListOpen.value = false;
}

function jumpToBaseBoss(foeId: number) {
  const baseId = foeId >= 64901 ? 649 : 386;
  regionFilter.value = 'all';
  eliteFilter.value = 'all';
  searchQuery.value = '';
  selectedFoeId.value = baseId;
  selectedDiff.value = '1';
}

async function copyBuild(key: string, ids: number[], namesZh: string[], monBuilds: MonBuild[] | undefined, summaryRaw: string, winRate: number) {
  const bossName = currentBoss.value ? pokeName(currentBoss.value.foeId, currentBoss.value.nameZh) : '';
  const diffMeta = DIFF_META.find((d) => d.key === selectedDiff.value);
  const diffLabel = diffMeta ? (isEn.value ? diffMeta.en : diffMeta.zh) : '';
  const summary = trCostStr(summaryRaw);
  const members = ids
    .map((id, i) => {
      const n = pokeName(id, namesZh[i]);
      return monBuilds?.[i] ? `${n}(${trCostStr(monBuilds[i].lbl)})` : n;
    })
    .join(' / ');
  const text = `${bossName} (${diffLabel} · ${summary} · ${tf('胜率 {r}%', 'Win {r}%', { r: winRate })}): ${members}`;
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1500);
  } catch {
    // 忽略无剪贴板权限
  }
}

const UNIVERSAL_GROUPS = computed(() => [
  { key: 'johtoRoamTop5', title: t('城都三圣兽通刷（雷公 / 炎帝 / 水君）', 'Johto Beasts Sweep (Raikou / Entei / Suicune)') },
  { key: 'allRoamTop5', title: t('全 8 只游走神兽单队通刷', 'All 8 Roamers Single-Team Sweep') },
  { key: 'allRoamNonLegendTop3', title: t('纯非传说通刷全 8 只游走神兽', '0-Legendary Sweep for All 8 Roamers') },
  { key: 'universal60Top5', title: t('全 60 神兽普通难度单队通刷参考', 'All 60 Normal Bosses Universal Teams') }
]);
</script>

<template>
  <div class="lc-wrap">
    <div class="pc-scope-bar">
      <span>{{ t('单查各神兽普通与精英 I~V 阶多套配队。', 'Look up Normal & Elite I–V teams for any single Legendary.') }}</span>
      <a :href="withBase(localePath('/guide/legendary-route'))">{{ t('按顺序从零抓齐 60 只 → 从零神兽', 'Full 60/60 capture order → Zero-to-All Route') }}</a>
    </div>
    <!-- 移动端地区切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" :aria-label="t('按地区筛选神兽', 'Filter by Region')" style="margin-bottom: 12px;">
      <button
        v-for="r in REGIONS"
        :key="r"
        type="button"
        role="tab"
        :aria-selected="regionFilter === r"
        class="pc-tab"
        :class="{ active: regionFilter === r }"
        @click="regionFilter = r"
      >
        {{ regionName(r) }}
      </button>
    </div>

    <!-- 神兽选择与筛选栏 -->
    <div class="pc-panel">
      <div class="picker-bar">
        <button
          v-if="currentBoss"
          type="button"
          class="boss-trigger"
          :aria-expanded="bossListOpen"
          @click="bossListOpen = !bossListOpen"
        >
          <img :src="spriteUrl(currentBoss.foeId)" :alt="pokeName(currentBoss.foeId, currentBoss.nameZh)" width="44" height="44" class="bt-sprite" />
          <div class="bt-main">
            <strong>{{ pokeName(currentBoss.foeId, currentBoss.nameZh) }}</strong>
            <span class="pc-meta">
              {{ regionName(currentBoss.region) }} · {{ formatWeather(currentBoss.weather) }}
              <template v-if="currentBoss.kind === 'roam'"> · {{ t('游走', 'Roaming') }}</template>
              <template v-if="currentBoss.hasElite">
                · {{ t('精英', 'Elite') }} {{ compactBucketCost(currentBoss.elites?.['1']) }} → {{ compactBucketCost(currentBoss.elites?.['5']) }}
              </template>
            </span>
          </div>
          <span class="bt-caret">{{ bossListOpen ? t('收起列表 ▴', 'Hide List ▴') : tf('切换神兽（{n} 只）▾', 'Switch Boss ({n}) ▾', { n: filteredBosses.length }) }}</span>
        </button>

        <div class="picker-controls">
          <input
            v-model="searchQuery"
            type="search"
            class="pc-input picker-search"
            :placeholder="t('搜索神兽或队员名', 'Search boss or member')"
            :aria-label="t('搜索神兽或队员名', 'Search boss or member')"
          />

          <div class="pc-seg" role="group" :aria-label="t('按精英开放筛选', 'Filter by Elite Availability')">
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'all' }"
              @click="eliteFilter = 'all'"
            >
              {{ t('全部', 'All') }}
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: eliteFilter === 'elite' }"
              @click="eliteFilter = 'elite'"
            >
              {{ t('含精英 I~V', 'Has Elite I–V') }}
            </button>
          </div>

          <div class="nav-btns">
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!prevBoss"
              @click="prevBoss && selectBoss(prevBoss.foeId)"
            >
              {{ t('上一只', 'Prev') }}
            </button>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              :disabled="!nextBoss"
              @click="nextBoss && selectBoss(nextBoss.foeId)"
            >
              {{ t('下一只', 'Next') }}
            </button>
          </div>
        </div>
      </div>

      <!-- 折叠展开的神兽选择网格 -->
      <div v-if="bossListOpen" class="boss-grid-drop">
        <div v-if="!filteredBosses.length" class="pc-empty">{{ t('没有匹配的神兽。', 'No matching bosses.') }}</div>
        <div v-else class="boss-grid">
          <button
            v-for="b in filteredBosses"
            :key="b.foeId"
            type="button"
            class="bg-item"
            :class="{ active: currentBoss?.foeId === b.foeId }"
            @click="selectBoss(b.foeId)"
          >
            <img :src="spriteUrl(b.foeId)" :alt="pokeName(b.foeId, b.nameZh)" width="40" height="40" class="bg-sprite" loading="lazy" />
            <div class="bg-info">
              <strong class="bg-name">{{ pokeName(b.foeId, b.nameZh) }}</strong>
              <span class="pc-meta bg-meta">
                {{ regionName(b.region) }}
                <template v-if="b.hasElite">
                  · E1 {{ compactBucketCost(b.elites?.['1']) }}
                </template>
                <template v-else>· {{ t('仅普通', 'Normal Only') }}</template>
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- 当前神兽 6 档难度切换 + 差异化多阵容 / 帕累托首通 -->
    <div v-if="currentBoss" class="pc-panel">
      <div class="diff-tabs" role="tablist" :aria-label="t('切换挑战难度', 'Select Difficulty')">
        <button
          v-for="d in DIFF_META"
          :key="d.key"
          type="button"
          role="tab"
          :aria-selected="selectedDiff === d.key"
          :disabled="d.key !== '0' && !currentBoss.hasElite"
          class="diff-tab"
          :class="{ active: selectedDiff === d.key, disabled: d.key !== '0' && !currentBoss.hasElite }"
          @click="selectedDiff = d.key"
        >
          <span class="dt-name">{{ isEn ? d.en : d.zh }}</span>
          <span class="dt-tier">
            <template v-if="d.key === '0'">{{ t('全员裸 R0', 'All Bare R0') }}</template>
            <template v-else-if="currentBoss.hasElite">
              {{ compactBucketCost(currentBoss.elites?.[d.key]) }}
            </template>
            <template v-else>{{ t('无独立精英', 'No Separate Elite') }}</template>
          </span>
        </button>
      </div>

      <!-- 无独立精英的特殊形态提示 -->
      <div v-if="!currentBoss.hasElite && currentBoss.noEliteReason" class="no-elite-note">
        <span>{{ trNoEliteReason(currentBoss.noEliteReason) }}</span>
        <button type="button" class="pc-btn pc-btn-sm" @click="jumpToBaseBoss(currentBoss.foeId)">
          {{ t('查看本体精英 I~V →', 'View Base Forme Elite I–V →') }}
        </button>
      </div>

      <!-- 当前难度详情头 -->
      <div v-if="currentBucket" class="boss-hero">
        <div class="bh-left">
          <button
            type="button"
            class="bh-sprite-link"
            :title="tf('点击打开 {name} 临时图鉴', 'Open {name} quick Pokédex', { name: pokeName(currentBoss.foeId, currentBoss.nameZh) })"
            :aria-label="tf('查看 {name} 临时图鉴', 'View {name} quick Pokédex', { name: pokeName(currentBoss.foeId, currentBoss.nameZh) })"
            @click="openQuickDex(currentBoss.foeId)"
          >
            <img :src="spriteUrl(currentBoss.foeId)" :alt="pokeName(currentBoss.foeId, currentBoss.nameZh)" width="68" height="68" class="bh-sprite" />
            <span class="bh-dex-dot" aria-hidden="true">↗</span>
          </button>
          <div class="bh-meta">
            <div class="bh-title-row">
              <strong class="bh-name">{{ pokeName(currentBoss.foeId, currentBoss.nameZh) }}</strong>
              <span class="pc-badge" :class="selectedDiff === '0' ? 'pc-badge-ok' : 'pc-badge-purple'">
                {{ isEn ? DIFF_META.find((x) => x.key === selectedDiff)?.en : DIFF_META.find((x) => x.key === selectedDiff)?.zh }}
              </span>
              <span class="pc-tag">{{ isEn ? DIFF_META.find((x) => x.key === selectedDiff)?.rewardEn : DIFF_META.find((x) => x.key === selectedDiff)?.rewardZh }}</span>
            </div>
            <div class="pc-meta">
              {{ regionName(currentBoss.region) }} · {{ t('天气：', 'Weather: ') }}{{ formatWeather(currentBoss.weather) }}
              <template v-if="currentBoss.when"> · {{ currentBoss.when === 'day' ? t('白天', 'Day') : t('夜晚', 'Night') }}</template>
              <template v-if="currentBucket.bossHp"> · Boss HP {{ currentBucket.bossHp.toLocaleString() }}</template>
            </div>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ selectedDiff === '0' ? t('最低实测配置', 'Min Verified Build') : t('最低首通配置', 'Min Clear Build') }}</div>
            <div class="pc-kpi-val ok bh-cost-val">{{ trCostStr(currentBucket.minCostSummary || currentBucket.minTierLabel) }}</div>
          </div>
          <div v-if="hasSquads" class="pc-kpi">
            <div class="pc-kpi-label">{{ t('可选差异阵容', 'Diverse Squads') }}</div>
            <div class="pc-kpi-val bh-kpi-sub">
              {{ tf('{n} 套', '{n} Squads', { n: squadStats.total }) }}
              <span class="bh-kpi-note">{{ tf('{s} 套 0 闪 · {t} 套 0 味 · {r} 套 R0', '{s} 0-Shiny · {t} 0-Taste · {r} R0', { s: squadStats.zeroShiny, t: squadStats.zeroTaste, r: squadStats.zeroRank }) }}</span>
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ hasSquads ? t('最高实测胜率', 'Best Win Rate') : t('榜首实测胜率', 'Top 1 Win Rate') }}</div>
            <div class="pc-kpi-val" :class="{ ok: squadStats.maxWinRate >= 80 }">
              {{ hasSquads ? squadStats.maxWinRate : (currentBucket.top10[0]?.winRate ?? '-') }}%
            </div>
          </div>
        </div>
      </div>

      <!-- 列表控制栏 -->
      <div v-if="currentBucket" class="list-toolbar">
        <div class="lt-left">
          <div v-if="hasSquads" class="pc-seg" role="tablist" :aria-label="t('切换展示视图', 'Select View Mode')">
            <button
              type="button"
              role="tab"
              :aria-selected="effectiveViewMode === 'squads'"
              class="pc-seg-btn"
              :class="{ active: effectiveViewMode === 'squads' }"
              @click="viewMode = 'squads'"
            >
              {{ tf('多阵容方案（{n}）', 'Squads ({n})', { n: resolvedSquads.length }) }}
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="effectiveViewMode === 'frontier'"
              class="pc-seg-btn"
              :class="{ active: effectiveViewMode === 'frontier' }"
              @click="viewMode = 'frontier'"
            >
              {{ tf('首通总榜（{n}）', 'Frontier ({n})', { n: displayedFrontierTeams.length }) }}
            </button>
          </div>
          <strong v-else>{{ tf('推荐配队（{n}）', 'Recommended Teams ({n})', { n: displayedFrontierTeams.length }) }}</strong>

          <span class="pc-meta">
            {{
              selectedDiff === '0'
                ? t('不限传说 · 全员裸面板 R0 实测', 'Unlimited Legendaries · All Bare R0')
                : effectiveViewMode === 'squads'
                  ? t('每卡独立 6 人阵容，卡内切换 100 局实测低配 / 0 闪 / 0 味 / 稳过档', 'Unique 6-mon squads · switch 100-run verified tiers (0-Shiny / 0-Taste / ≥80%)')
                  : t('按全局首通成本从低到高排列，实测胜率逐档提高', 'Ordered by lowest global first-clear cost with strictly rising win rate')
            }}
          </span>
        </div>

        <div class="lt-right">
          <template v-if="selectedDiff !== '0'">
            <label v-if="bucketFilterStats.zeroShiny > 0 || onlyZeroShiny" class="filter-chip" :class="{ active: onlyZeroShiny }">
              <input v-model="onlyZeroShiny" type="checkbox" :disabled="!onlyZeroShiny && filterStats.zeroShiny === 0" />
              <span>{{ tf('0 异色 ({n})', '0-Shiny ({n})', { n: filterStats.zeroShiny }) }}</span>
            </label>

            <label v-if="bucketFilterStats.zeroTaste > 0 || onlyZeroTaste" class="filter-chip" :class="{ active: onlyZeroTaste }">
              <input v-model="onlyZeroTaste" type="checkbox" :disabled="!onlyZeroTaste && filterStats.zeroTaste === 0" />
              <span>{{ tf('0 口味 ({n})', '0-Taste ({n})', { n: filterStats.zeroTaste }) }}</span>
            </label>

            <label v-if="bucketFilterStats.zeroRank > 0 || onlyZeroRank" class="filter-chip" :class="{ active: onlyZeroRank }">
              <input v-model="onlyZeroRank" type="checkbox" :disabled="!onlyZeroRank && filterStats.zeroRank === 0" />
              <span>{{ tf('0 阶 R0 ({n})', '0-Rank R0 ({n})', { n: filterStats.zeroRank }) }}</span>
            </label>
          </template>

          <label v-if="bucketFilterStats.zeroLegend > 0 || onlyZeroLegend" class="filter-chip" :class="{ active: onlyZeroLegend }">
            <input v-model="onlyZeroLegend" type="checkbox" :disabled="!onlyZeroLegend && filterStats.zeroLegend === 0" />
            <span>{{ tf('0 传说 ({n})', '0-Legend ({n})', { n: filterStats.zeroLegend }) }}</span>
          </label>

          <label v-if="selectedDiff !== '0' && (bucketFilterStats.steady80 > 0 || onlySteady80)" class="filter-chip" :class="{ active: onlySteady80 }">
            <input v-model="onlySteady80" type="checkbox" :disabled="!onlySteady80 && filterStats.steady80 === 0" />
            <span>{{ tf('稳过 ≥80% ({n})', '≥80% ({n})', { n: filterStats.steady80 }) }}</span>
          </label>

          <div v-if="effectiveViewMode === 'squads'" class="pc-seg" role="group" :aria-label="t('阵容排序方式', 'Sort Squads')">
            <button type="button" class="pc-seg-btn size-seg-btn" :class="{ active: sortMode === 'default' }" @click="sortMode = 'default'">
              {{ t('推荐', 'Best') }}
            </button>
            <button type="button" class="pc-seg-btn size-seg-btn" :class="{ active: sortMode === 'cost' }" @click="sortMode = 'cost'">
              {{ t('最省', 'Cost') }}
            </button>
            <button type="button" class="pc-seg-btn size-seg-btn" :class="{ active: sortMode === 'winRate' }" @click="sortMode = 'winRate'">
              {{ t('最稳', 'Win%') }}
            </button>
          </div>

          <div class="size-control">
            <span class="pc-meta">{{ t('图标', 'Size') }}</span>
            <div class="pc-seg" role="group" :aria-label="t('配队图标尺寸', 'Team icon size')">
              <button
                v-for="sz in ICON_SIZES"
                :key="sz.key"
                type="button"
                class="pc-seg-btn size-seg-btn"
                :class="{ active: teamIconSize === sz.key }"
                @click="teamIconSize = sz.key"
              >
                {{ isEn ? sz.en : sz.zh }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="selectedDiff !== '0' && bucketMembers.length" ref="memberFilterBar" class="member-filter-bar" @keydown.esc="activeMemberId = null">
        <div class="mf-head">
          <div class="mf-title-wrap">
            <span class="mf-title">{{ t('按持有情况筛选', 'Filter by Box') }}</span>
            <span class="pc-meta">
              {{
                t(
                  '点选成员设置限制。无需异色或口味的成员可直接排除。',
                  'Select a Pokémon to set filters. If it never uses Shiny or Taste, click to exclude it.'
                )
              }}
            </span>
          </div>
          <div class="mf-actions">
            <button
              v-if="bucketMembers.length > 12"
              type="button"
              class="mf-link-btn"
              @click="showAllMembers = !showAllMembers"
            >
              {{ showAllMembers ? t('收起成员', 'Show Less') : tf('全部 {n} 只', 'All {n}', { n: bucketMembers.length }) }}
            </button>
            <button
              v-if="hasActiveFilters"
              type="button"
              class="mf-clear-btn"
              @click="clearAllFilters"
            >
              {{ t('重置筛选', 'Reset') }}
            </button>
          </div>
        </div>

        <div class="mf-chips">
          <button
            v-for="m in visiblePoolMembers"
            :key="m.id"
            type="button"
            class="mf-chip"
            :class="[`state-${getMemberState(m.id)}`, { 'options-open': activeMemberId === m.id }]"
            :aria-expanded="m.everShiny || m.everTaste ? activeMemberId === m.id : undefined"
            :aria-pressed="m.everShiny || m.everTaste ? undefined : getMemberState(m.id) === 'missing'"
            :title="
              m.everShiny || m.everTaste
                ? t('设置持有条件', 'Set box filters')
                : t('切换缺这只', 'Toggle Missing')
            "
            @click="selectBoxMember(m)"
          >
            <img :src="spriteUrl(m.id)" :alt="pokeName(m.id, m.nameZh)" width="22" height="22" class="mf-sprite" loading="lazy" />
            <span class="mf-name">{{ pokeName(m.id, m.nameZh) }}</span>
            <span v-if="getMemberState(m.id) === 'no-shiny'" class="mf-tag">{{ t('无闪', 'No Shiny') }}</span>
            <span v-else-if="getMemberState(m.id) === 'no-taste'" class="mf-tag">{{ t('无味', 'No Taste') }}</span>
            <span v-else-if="getMemberState(m.id) === 'no-shiny-no-taste'" class="mf-tag">{{ t('无闪无味', 'No Shiny / Taste') }}</span>
            <span v-else-if="getMemberState(m.id) === 'missing'" class="mf-tag">{{ t('缺', 'Missing') }}</span>
            <span v-else class="mf-cnt">×{{ m.count }}</span>
          </button>
        </div>
        <div v-if="activeMember" class="mf-options" role="group" :aria-label="pokeName(activeMember.id, activeMember.nameZh)">
          <span class="mf-name">{{ pokeName(activeMember.id, activeMember.nameZh) }}</span>
          <button
            type="button"
            class="mf-chip mf-option state-no-shiny"
            :aria-pressed="!!memberConstraints[activeMember.id]?.noShiny"
            :disabled="!activeMember.everShiny || memberConstraints[activeMember.id]?.missing"
            @click="toggleMemberConstraint(activeMember.id, 'noShiny')"
          >
            {{ t('缺异色（仍可普通）', 'No Shiny (regular allowed)') }}
          </button>
          <button
            type="button"
            class="mf-chip mf-option state-no-taste"
            :aria-pressed="!!memberConstraints[activeMember.id]?.noTaste"
            :disabled="!activeMember.everTaste || memberConstraints[activeMember.id]?.missing"
            @click="toggleMemberConstraint(activeMember.id, 'noTaste')"
          >
            {{ t('未开口味（仅无味）', 'Taste not unlocked (untasted only)') }}
          </button>
          <button
            type="button"
            class="mf-chip mf-option state-missing"
            :aria-pressed="!!memberConstraints[activeMember.id]?.missing"
            @click="toggleMemberConstraint(activeMember.id, 'missing')"
          >
            {{ t('缺这只（排除含它阵容）', 'Missing (exclude teams with it)') }}
          </button>
        </div>
      </div>

      <!-- 视图 A：多阵容差异化卡片（每张卡片 1 套独立 6 人阵容，卡内切换配置档位） -->
      <template v-if="effectiveViewMode === 'squads'">
        <div v-if="resolvedSquads.length" class="teams-list">
          <div
            v-for="(row, rIdx) in resolvedSquads"
            :key="`${selectedDiff}-${row.squad.compKey}`"
            class="team-row squad-card"
          >
            <div class="tr-head">
              <div class="tr-meta">
                <span class="tr-rank">#{{ rIdx + 1 }}</span>
                <span v-if="row.isLowestFirstClear" class="pc-badge pc-badge-purple">{{ t('最低首通', 'Min Cost') }}</span>
                <span class="pc-badge" :class="costBadgeClass(row.activeVariant.monBuilds, row.activeVariant.tierKey)">
                  {{ trCostStr(row.activeVariant.costSummary) }}
                </span>
                <span
                  class="pc-badge"
                  :class="row.activeVariant.winRate >= 80 ? 'pc-badge-ok' : row.activeVariant.winRate >= 25 ? 'pc-badge-warn' : 'pc-badge-neutral'"
                >
                  {{ tf('胜率 {r}%', 'Win {r}%', { r: row.activeVariant.winRate }) }}
                </span>
                <span v-if="row.activeVariant.isZeroShiny" class="pc-tag tag-zero-shiny">{{ t('全队 0 异色', '0-Shiny') }}</span>
                <span v-if="isZeroTaste(row.activeVariant)" class="pc-tag tag-zero-taste">{{ t('全队 0 口味', '0-Taste') }}</span>
                <span v-if="isZeroRank(row.activeVariant)" class="pc-tag tag-zero-rank">{{ t('全队 R0', 'All R0') }}</span>
                <span v-if="row.squad.isZeroLegend" class="pc-tag">{{ t('纯非传说', '0-Legend') }}</span>
                <span class="pc-meta">
                  {{ tf('均倒 {k} · {n} 回合', 'Avg KO {k} · {n} turns', { k: row.activeVariant.avgKo, n: row.activeVariant.avgTurns }) }}
                </span>
              </div>
              <button
                type="button"
                class="pc-btn pc-btn-sm"
                @click="
                  copyBuild(
                    `${currentBoss.foeId}-${selectedDiff}-${row.squad.compKey}-${row.activeVariant.variantIdx}`,
                    row.squad.ids,
                    row.squad.namesZh,
                    row.activeVariant.monBuilds,
                    row.activeVariant.costSummary,
                    row.activeVariant.winRate
                  )
                "
              >
                {{
                  copiedKey === `${currentBoss.foeId}-${selectedDiff}-${row.squad.compKey}-${row.activeVariant.variantIdx}`
                    ? t('已复制', 'Copied')
                    : t('复制', 'Copy')
                }}
              </button>
            </div>

            <!-- 同阵容配置梯度切换药丸（仅当存在 >=2 个满足条件的变体时展示） -->
            <div v-if="row.eligibleVariants.length > 1" class="variant-bar" role="tablist" :aria-label="t('切换同阵容养成档位', 'Select Build Tier')">
              <span class="vb-label">{{ t('同队配置：', 'Builds:') }}</span>
              <button
                v-for="v in row.eligibleVariants"
                :key="v.variantIdx"
                type="button"
                role="tab"
                :aria-selected="v.variantIdx === row.activeVariant.variantIdx"
                class="vb-pill"
                :class="{ active: v.variantIdx === row.activeVariant.variantIdx }"
                :title="trCostStr(v.costSummary)"
                @click="selectVariant(row.squad.compKey, v.variantIdx)"
              >
                <span class="vb-wr" :class="v.winRate >= 80 ? 'wr-hi' : v.winRate >= 25 ? 'wr-mid' : 'wr-lo'">{{ v.winRate }}%</span>
                <span class="vb-cost">{{ compactVariantCost(v) }}</span>
              </button>
            </div>

            <TeamAvatarStrip
              :ids="row.squad.ids"
              :names="row.squad.ids.map((id, i) => pokeName(id, row.squad.namesZh[i]))"
              :captions="row.activeVariant.monBuilds.map((b) => trCostStr(b.lbl))"
              :highlights="row.activeVariant.monBuilds.map((b) => b.r > 0 || b.s === 1 || b.t > 0)"
              show-order
            />
          </div>
        </div>
        <div v-else class="pc-empty empty-filter-box">
          <span>{{ t('当前筛选或排除条件下暂无可用阵容。', 'No squads match the current filters or exclusions.') }}</span>
          <button type="button" class="pc-btn pc-btn-sm" @click="clearAllFilters">{{ t('重置全部筛选', 'Reset All Filters') }}</button>
        </div>
      </template>

      <!-- 视图 B：普通难度或全局帕累托首通总榜 -->
      <template v-else>
        <div v-if="displayedFrontierTeams.length" class="teams-list">
          <div v-for="tm in displayedFrontierTeams" :key="`${selectedDiff}-${tm.rank}-${tm.ids.join('-')}`" class="team-row">
            <div class="tr-head">
              <div class="tr-meta">
                <span class="tr-rank">#{{ tm.rank }}</span>
                <span class="pc-badge" :class="costBadgeClass(tm.monBuilds, tm.tierKey)">{{ trCostStr(tm.costSummary || tm.tierLabel) }}</span>
                <span class="pc-badge" :class="tm.winRate >= 80 ? 'pc-badge-ok' : tm.winRate >= 25 ? 'pc-badge-warn' : 'pc-badge-neutral'">
                  {{ tf('胜率 {r}%', 'Win {r}%', { r: tm.winRate }) }}
                </span>
                <template v-if="selectedDiff !== '0'">
                  <span v-if="isFrontierZeroShiny(tm)" class="pc-tag tag-zero-shiny">{{ t('全队 0 异色', '0-Shiny') }}</span>
                  <span v-if="isZeroTaste(tm)" class="pc-tag tag-zero-taste">{{ t('全队 0 口味', '0-Taste') }}</span>
                  <span v-if="isZeroRank(tm)" class="pc-tag tag-zero-rank">{{ t('全队 R0', 'All R0') }}</span>
                </template>
                <span v-if="tm.isZeroLegend" class="pc-tag">{{ t('纯非传说', '0-Legend') }}</span>
                <span class="pc-meta">{{ tf('均倒 {k} · {n} 回合', 'Avg KO {k} · {n} turns', { k: tm.avgKo, n: tm.avgTurns }) }}</span>
              </div>
              <button
                type="button"
                class="pc-btn pc-btn-sm"
                @click="copyBuild(`${currentBoss.foeId}-${selectedDiff}-${tm.rank}`, tm.ids, tm.namesZh, tm.monBuilds, tm.costSummary || tm.tierLabel, tm.winRate)"
              >
                {{ copiedKey === `${currentBoss.foeId}-${selectedDiff}-${tm.rank}` ? t('已复制', 'Copied') : t('复制', 'Copy') }}
              </button>
            </div>

            <TeamAvatarStrip
              :ids="tm.ids"
              :names="tm.ids.map((id, i) => pokeName(id, tm.namesZh[i]))"
              :captions="tm.monBuilds?.map((b) => trCostStr(b.lbl))"
              :highlights="tm.monBuilds?.map((b) => b.r > 0 || b.s === 1 || b.t > 0)"
              show-order
            />
          </div>
        </div>
        <div v-else class="pc-empty empty-filter-box">
          <span>{{ t('当前筛选条件下首通总榜无匹配档位。', 'No frontier entries match the current filters.') }}</span>
          <button type="button" class="pc-btn pc-btn-sm" @click="clearAllFilters">{{ t('重置筛选', 'Reset Filters') }}</button>
        </div>
      </template>
    </div>

    <!-- 折叠保留：普通难度单队通刷参考 -->
    <details class="pc-details">
      <summary>{{ t('普通难度单队通刷参考（城都三圣兽 / 全 8 游走 / 60 神兽通用）', 'Normal Difficulty Single-Team Sweep Reference (Beasts / 8 Roamers / All 60)') }}</summary>
      <div class="univ-stack">
        <div v-for="grp in UNIVERSAL_GROUPS" :key="grp.key" class="univ-group">
          <div class="univ-title">{{ grp.title }}</div>
          <div class="teams-list">
            <div v-for="u in (universal[grp.key] || []).slice(0, 3)" :key="`${grp.key}-${u.rank}`" class="team-row">
              <div class="tr-head">
                <div class="tr-meta">
                  <span class="tr-rank">#{{ u.rank }}</span>
                  <span class="pc-badge pc-badge-ok">{{ tf('最低 {m}% · 均 {a}%', 'Min {m}% · Avg {a}%', { m: u.minWinRate, a: u.avgWinRate }) }}</span>
                  <span class="pc-meta">{{ tf('满分 {p}/{tot} · 均倒 {k}', '100% {p}/{tot} · Avg KO {k}', { p: u.perfectCount, tot: u.bossCount, k: u.avgKo }) }}</span>
                </div>
              </div>
              <TeamAvatarStrip :ids="u.ids" :names="u.ids.map((id: number, i: number) => pokeName(id, u.namesZh[i]))" show-order />
            </div>
          </div>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.picker-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
}

.boss-trigger {
  flex: 1 1 320px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s ease;
}

.boss-trigger:hover {
  border-color: var(--vp-c-brand-1);
}

.bt-sprite {
  width: 44px;
  height: 44px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.bt-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.bt-caret {
  margin-left: auto;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-brand-1);
  white-space: nowrap;
}

.picker-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.picker-search {
  width: 175px;
}

.nav-btns {
  display: inline-flex;
  gap: 6px;
}

.boss-grid-drop {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--pc-border);
  max-height: 360px;
  overflow-y: auto;
}

.boss-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
}

.bg-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.bg-item:hover {
  border-color: var(--vp-c-brand-1);
}

.bg-item.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.bg-sprite {
  width: 38px;
  height: 38px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.bg-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.bg-name {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.bg-name,
.bg-meta,
.dt-tier {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.diff-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

@media (max-width: 820px) {
  .diff-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .diff-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.diff-tab {
  padding: 9px 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.diff-tab:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
}

.diff-tab.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.diff-tab.disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.dt-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  line-height: 1.2;
}

.dt-tier {
  font-size: 11.5px;
  opacity: 0.85;
  max-width: 100%;
}

.no-elite-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.boss-hero {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  margin-bottom: 14px;
}

.bh-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bh-sprite {
  width: 64px;
  height: 64px;
  object-fit: contain;
  image-rendering: pixelated;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
  flex-shrink: 0;
}

.bh-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.bh-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.bh-name {
  font-size: var(--pc-fs-xl);
  color: var(--vp-c-text-1);
}

.bh-cost-val {
  font-size: var(--pc-fs-md);
  line-height: 1.35;
}

.bh-kpi-sub {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--pc-fs-md);
  line-height: 1.2;
}

.bh-kpi-note {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--pc-muted);
}

.list-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 10px;
}

.lt-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.lt-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-text-2);
  cursor: pointer;
  user-select: none;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.filter-chip input {
  margin: 0;
  accent-color: var(--vp-c-brand-1);
}

.filter-chip:has(input:disabled) {
  opacity: 0.55;
  cursor: not-allowed;
}

.filter-chip:hover:not(:has(input:disabled)) {
  border-color: var(--vp-c-brand-1);
}

.filter-chip.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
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

/* 成员持有过滤条 */
.member-filter-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.mf-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px 10px;
}

.mf-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 8px;
}

.mf-title {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.mf-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.mf-link-btn,
.mf-clear-btn {
  padding: 2px 8px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: transparent;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  color: var(--vp-c-brand-1);
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.mf-clear-btn {
  color: var(--vp-c-danger-1, #e5484d);
  border-color: rgba(229, 72, 77, 0.35);
}

.mf-link-btn:hover {
  background: var(--vp-c-brand-soft);
  border-color: var(--vp-c-brand-1);
}

.mf-clear-btn:hover {
  background: rgba(229, 72, 77, 0.08);
  border-color: var(--vp-c-danger-1, #e5484d);
}

.mf-chips,
.mf-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mf-options {
  align-items: center;
  padding-top: 6px;
  border-top: 1px solid var(--pc-border);
  font-size: var(--pc-fs-xs);
}

.mf-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 4px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.mf-chip:hover {
  border-color: var(--vp-c-brand-1);
}

.mf-chip.state-no-shiny {
  --mf-state: #a15c00;
}

.mf-chip.state-no-taste {
  --mf-state: #087782;
}

.mf-chip.state-no-shiny-no-taste {
  --mf-state: #753fad;
}

.mf-chip.state-missing {
  --mf-state: #bd333b;
}

.mf-chip:not(.mf-option, .state-none),
.mf-option[aria-pressed='true']:not(:disabled) {
  border-color: var(--mf-state, var(--pc-border));
}

.mf-chip.options-open,
.mf-option[aria-pressed='true']:not(:disabled) {
  box-shadow: 0 0 0 1px var(--mf-state, var(--vp-c-brand-1)) inset;
}

.mf-option {
  padding: 2px 8px;
}

.mf-option:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.mf-chip.state-missing .mf-name {
  text-decoration: line-through;
  opacity: 0.72;
}

.mf-sprite {
  width: 22px;
  height: 22px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.mf-name {
  font-weight: 600;
  white-space: nowrap;
}

.mf-cnt {
  font-size: 11px;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.mf-tag {
  font-size: 10.5px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: var(--pc-r-pill);
  line-height: 1.45;
  background: var(--mf-state);
  color: #ffffff;
  white-space: nowrap;
}

/* 同队配置变体切换栏 */
.variant-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
}

.vb-label {
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--pc-muted);
  margin-right: 2px;
}

.vb-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  padding: 3px 9px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: var(--pc-fs-xs);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.vb-pill:hover {
  border-color: var(--vp-c-brand-1);
}

.vb-pill.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-text-1);
  box-shadow: 0 0 0 1px var(--vp-c-brand-1) inset;
}

.vb-wr {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.vb-wr.wr-hi {
  color: var(--vp-c-green-1, #16a34a);
}

.vb-wr.wr-mid {
  color: var(--vp-c-yellow-1, #d97706);
}

.vb-wr.wr-lo {
  color: var(--pc-muted);
}

.vb-cost {
  color: var(--vp-c-text-2);
  white-space: nowrap;
}

.tag-zero-shiny {
  border-color: rgba(22, 163, 74, 0.35);
  color: var(--vp-c-green-1, #16a34a);
  background: rgba(22, 163, 74, 0.08);
}

.tag-zero-taste {
  border-color: var(--vp-c-tip-2);
  color: var(--vp-c-tip-1);
  background: var(--vp-c-tip-soft);
}

.tag-zero-rank {
  border-color: var(--vp-c-purple-2);
  color: var(--vp-c-purple-1);
  background: var(--vp-c-purple-soft);
}

.empty-filter-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 24px 16px;
}

.teams-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.team-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  min-width: 0;
  overflow: hidden;
}

.tr-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.tr-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.tr-rank {
  font-weight: 800;
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
  min-width: 28px;
  font-variant-numeric: tabular-nums;
}

.univ-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.univ-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.univ-title {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.bh-sprite-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: var(--pc-r-md);
  cursor: pointer;
  text-decoration: none !important;
  flex-shrink: 0;
  transition: box-shadow 0.14s ease, transform 0.14s ease;
}

.bh-sprite-link:hover {
  transform: translateY(-1px);
  box-shadow: 0 0 0 2px var(--vp-c-brand-1);
}

.bh-dex-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  color: var(--pc-muted);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.bh-sprite-link:hover .bh-dex-dot {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.bh-dex-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-brand-1);
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  cursor: pointer;
  text-decoration: none !important;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.bh-dex-pill:hover {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}
</style>
