<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import pokemonIndex from '../../data/pokemon-index.json';
import metaData from '../../data/meta.json';
import { getTypeTextColor } from '../utils/typeColor';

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

type PokeInfo = {
  id: number;
  num: number;
  nameZh: string;
  baseNameZh?: string;
  types: string[];
  typesZh: string[];
};

const props = withDefaults(
  defineProps<{
    id: number;
    name?: string;
    slotNo?: number;
    subText?: string;
    badgeText?: string;
    badgeTone?: 'ok' | 'warn' | 'neutral' | 'brand';
    variant?: 'card' | 'compact' | 'mini';
    highlight?: boolean;
  }>(),
  {
    variant: 'card',
    badgeTone: 'neutral',
    highlight: false
  }
);

const pokedex = pokemonIndex as Record<string, PokeInfo>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;
// 0: 优先形态图（如有），1: 基础图鉴号图，2: 回退首字圆圈
const imgStage = ref(0);

watch(
  () => props.id,
  () => {
    imgStage.value = 0;
  }
);

const info = computed(() => pokedex[String(props.id)]);
const displayName = computed(() => props.name || info.value?.nameZh || `#${props.id}`);
const dexNum = computed(() => info.value?.num ?? props.id);
const mappedFormSpriteId = computed(() => FORM_SPRITE_ID[props.id] ?? null);
const imgFailed = computed(() => imgStage.value >= 2);

const types = computed(() => {
  const p = info.value;
  if (!p) return [];
  return p.types.map((t, i) => ({
    key: t,
    zh: p.typesZh[i] || typeMap[t]?.zh || t,
    color: typeMap[t]?.color || '#7c8696',
    textColor: getTypeTextColor(t)
  }));
});

const primaryColor = computed(() => types.value[0]?.color || '#7c8696');
const primaryTextColor = computed(() => getTypeTextColor(types.value[0]?.key || ''));
const spriteUrl = computed(() => {
  const targetId = imgStage.value === 0 && mappedFormSpriteId.value ? mappedFormSpriteId.value : dexNum.value;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${targetId}.png`;
});

function onImgError() {
  if (imgStage.value === 0 && mappedFormSpriteId.value) {
    imgStage.value = 1;
  } else {
    imgStage.value = 2;
  }
}
</script>

<template>
  <!-- 完整队槽卡片（6 格主力 / MVP / Boss 成员） -->
  <div
    v-if="variant === 'card'"
    class="ps-card"
    :class="{ highlight }"
    :style="{ '--ps-accent': primaryColor }"
  >
    <div class="ps-card-top">
      <span v-if="slotNo" class="ps-slot-no">{{ slotNo }}</span>
      <span v-if="badgeText" class="ps-corner-badge" :class="`tone-${badgeTone}`">
        {{ badgeText }}
      </span>
    </div>

    <div class="ps-avatar-box">
      <img
        v-if="!imgFailed"
        :src="spriteUrl"
        :alt="displayName"
        width="68"
        height="68"
        class="ps-sprite"
        loading="lazy"
        decoding="async"
        @error="onImgError"
      />
      <span v-else class="ps-fallback" :style="{ backgroundColor: primaryColor, color: primaryTextColor }">
        {{ displayName.slice(0, 1) }}
      </span>
    </div>

    <div class="ps-name" :title="displayName">{{ displayName }}</div>

    <div class="ps-types">
      <span
        v-for="t in types"
        :key="t.key"
        class="pc-type-pill"
        :data-type="t.key"
        :style="{ backgroundColor: t.color, color: t.textColor }"
      >
        {{ t.zh }}
      </span>
    </div>

    <div v-if="subText" class="ps-sub" :title="subText">{{ subText }}</div>
  </div>

  <!-- 紧凑横向卡（敌方小格 / 替补行） -->
  <div
    v-else-if="variant === 'compact'"
    class="ps-compact"
    :class="{ highlight }"
    :style="{ '--ps-accent': primaryColor }"
  >
    <span v-if="slotNo" class="ps-mini-order">{{ slotNo }}</span>
    <img
      v-if="!imgFailed"
      :src="spriteUrl"
      :alt="displayName"
      width="40"
      height="40"
      class="ps-sprite-sm"
      loading="lazy"
      decoding="async"
      @error="onImgError"
    />
    <span v-else class="ps-fallback-sm" :style="{ backgroundColor: primaryColor, color: primaryTextColor }">
      {{ displayName.slice(0, 1) }}
    </span>
    <div class="ps-compact-body">
      <div class="ps-compact-name">
        <span>{{ displayName }}</span>
        <span v-if="badgeText" class="ps-inline-badge" :class="`tone-${badgeTone}`">
          {{ badgeText }}
        </span>
      </div>
      <div v-if="subText" class="ps-compact-sub">{{ subText }}</div>
    </div>
  </div>

  <!-- 迷你头像标签（用于紧凑队伍顺序条） -->
  <span v-else class="ps-mini" :class="{ highlight }">
    <span v-if="slotNo" class="ps-mini-order">{{ slotNo }}</span>
    <img
      v-if="!imgFailed"
      :src="spriteUrl"
      :alt="displayName"
      width="28"
      height="28"
      class="ps-sprite-xs"
      loading="lazy"
      decoding="async"
      @error="onImgError"
    />
    <span v-else class="ps-fallback-xs" :style="{ backgroundColor: primaryColor, color: primaryTextColor }">
      {{ displayName.slice(0, 1) }}
    </span>
    <span class="ps-mini-name">{{ displayName }}</span>
  </span>
</template>

<style scoped>
.ps-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 12px 10px 10px;
  border-radius: 12px;
  border: 1px solid var(--pc-border);
  border-top: 3px solid var(--ps-accent);
  background: var(--vp-c-bg);
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}

.ps-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
}

.ps-card.highlight {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 2px var(--vp-c-brand-soft);
}

.ps-card-top {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 20px;
  margin-bottom: 2px;
}

.ps-slot-no {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  font-size: 11px;
  font-weight: 800;
  color: var(--vp-c-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ps-corner-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
}

.tone-ok {
  color: var(--pc-ok);
  background: var(--pc-ok-bg);
}

.tone-warn {
  color: var(--pc-warn);
  background: var(--pc-warn-bg);
}

.tone-brand {
  color: #ffffff;
  background: var(--vp-c-brand-1);
}

.tone-neutral {
  color: var(--vp-c-text-2);
  background: var(--vp-c-default-soft);
}

.ps-avatar-box {
  width: 68px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: radial-gradient(circle, var(--vp-c-bg-soft) 55%, transparent 72%);
  margin: 2px 0 4px;
}

.ps-sprite {
  width: 68px;
  height: 68px;
  object-fit: contain;
  image-rendering: pixelated;
}

.ps-fallback {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  color: #ffffff;
  font-size: 20px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ps-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
  max-width: 100%;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.ps-types {
  display: flex;
  gap: 4px;
  margin-top: 5px;
}

.ps-sub {
  margin-top: 6px;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  padding: 4px 7px;
  border-radius: 6px;
  width: 100%;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Compact 样式 */
.ps-compact {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  border-left: 3px solid var(--ps-accent);
  background: var(--vp-c-bg);
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.ps-compact.highlight {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.ps-sprite-sm {
  width: 40px;
  height: 40px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.ps-fallback-sm {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ps-compact-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}

.ps-compact-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--vp-c-text-1);
  min-width: 0;
}

.ps-compact-name > span:first-child {
  word-break: break-word;
  overflow-wrap: anywhere;
}

.ps-inline-badge {
  font-size: 11px;
  font-weight: 700;
  line-height: 1.5;
  padding: 1px 7px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.ps-compact-sub {
  font-size: 11.5px;
  line-height: 1.35;
  color: var(--vp-c-text-2);
}

/* Mini 样式 */
.ps-mini {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px 3px 5px;
  border-radius: 999px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: 13px;
  font-weight: 600;
}

.ps-mini.highlight {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.ps-mini-order {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ps-sprite-xs {
  width: 28px;
  height: 28px;
  object-fit: contain;
  image-rendering: pixelated;
}

.ps-fallback-xs {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ps-mini-name {
  white-space: nowrap;
}
</style>
