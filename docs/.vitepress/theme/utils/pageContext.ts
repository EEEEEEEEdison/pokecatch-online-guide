import { ref, watch } from 'vue';

export type RegionKey = 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'unova';
export type PokedexRegionKey = 'all' | RegionKey;
export type FarmingTabKey = 'exp' | 'gold' | 'belue';
export type CandyGoalKey = 'baseline' | 'high';
export type CasinoTabKey = 'slots' | 'prizes' | 'pachi';
export type TierFilterKey = 'all' | 'T0' | 'T1' | 'T2';
export type ShinyTierFilterKey = 'all' | 'S' | 'A' | 'B';
export type RankPoolKey = 'legend' | 'rare' | 'uncommon';
export type PriorityDimKey = 'combo' | 'end' | 'res';
export type PriorityEndSubKey = 'all' | 'elite' | 'bloc' | 'candy' | 'ug';
export type PriorityResSubKey = 'all' | 'ug' | 'bloc' | 'candy';
export type PriorityRankCostKey = 'with-cost' | 'no-cost';
export type PriorityRankStageKey = 'r0' | 'r1' | 'r2' | 'r3' | 'r4';
export type PriorityTopN = 10 | 20 | 30 | 50 | 100;
export type TypeCategoryKey = 'all' | 'regular' | 'legend';
export type TypeBuildKey = 'r0' | 'max';
export type TypeDimKey = 'combo' | 'dpr' | 'surv';
export type UndergroundThemeKey = 'flooded' | 'volcanic' | 'crystal' | 'dark' | 'ancient' | 'galleries';
export type SecretCategoryKey = 'all' | 'riddles' | 'mechanics' | 'collection' | 'easter';
export type TeamIconSizeKey = 'sm' | 'md' | 'lg';

const ICON_SIZE_STORAGE = 'pc-team-icon-size-v1';

export const progressionRegion = ref<RegionKey>('kanto');
export const pokedexRegion = ref<PokedexRegionKey>('all');
export const challengeRegion = ref<PokedexRegionKey>('all');
export const farmingTab = ref<FarmingTabKey>('exp');
export const candyGoal = ref<CandyGoalKey>('baseline');
export const casinoTab = ref<CasinoTabKey>('slots');
export const priorityTier = ref<TierFilterKey>('all');
export const shinyTier = ref<ShinyTierFilterKey>('all');
export const rankPool = ref<RankPoolKey>('legend');
export const priorityDim = ref<PriorityDimKey>('combo');
export const priorityEndSub = ref<PriorityEndSubKey>('all');
export const priorityResSub = ref<PriorityResSubKey>('all');
export const priorityRankCost = ref<PriorityRankCostKey>('with-cost');
export const priorityRankStage = ref<PriorityRankStageKey>('r0');
export const priorityTopN = ref<PriorityTopN>(20);
export const typeCategory = ref<TypeCategoryKey>('all');
export const typeBuild = ref<TypeBuildKey>('r0');
export const typeDim = ref<TypeDimKey>('combo');
export const undergroundTheme = ref<UndergroundThemeKey>('flooded');
export const secretCategory = ref<SecretCategoryKey>('all');
export const teamIconSize = ref<TeamIconSizeKey>('md');

let iconSizeLoaded = false;

export function initTeamIconSize() {
  if (iconSizeLoaded || typeof window === 'undefined') return;
  iconSizeLoaded = true;
  try {
    const saved = localStorage.getItem(ICON_SIZE_STORAGE);
    if (saved === 'sm' || saved === 'md' || saved === 'lg') {
      teamIconSize.value = saved;
    }
  } catch {
    // 忽略无本地存储环境
  }
}

watch(teamIconSize, (val) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ICON_SIZE_STORAGE, val);
  } catch {
    // 忽略无本地存储环境
  }
});
