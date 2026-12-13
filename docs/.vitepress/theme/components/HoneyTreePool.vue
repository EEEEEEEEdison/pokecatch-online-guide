<script setup lang="ts">
import schedule from '../../data/honey-tree.json';
import { useLocale } from '../utils/i18n';
import { openQuickDex } from '../utils/quickDex';
import { pokemonSpriteUrl } from '../utils/sprite';

const { tf, pokeName } = useLocale();
</script>

<template>
  <p>{{ tf(
    '甜甜蜜树约占当地基础遭遇权重的 {share}%。下表是七种宝可梦在蜜树内部的占比，不是每场战斗的遇见率，也不是捕获率。',
    'The Honey Tree accounts for about {share}% of the area’s base encounter weight. These percentages are shares within the tree, not per-battle encounter rates or catch rates.',
    { share: schedule.share * 100 }
  ) }}</p>
  <div class="pool">
    <button v-for="mon in schedule.pool" :key="mon.id" type="button" @click="openQuickDex(mon.id)">
      <img :src="pokemonSpriteUrl(mon.id)" alt="" width="48" height="48" />
      <span>{{ pokeName(mon.id) }}</span>
      <span class="track" aria-hidden="true"><span :style="{ width: `${mon.percent}%` }" /></span>
      <strong>{{ mon.percent }}%</strong>
    </button>
  </div>
</template>

<style scoped>
.pool { max-width: 760px; }
.pool button {
  display: grid; width: 100%; grid-template-columns: 48px 8em 1fr 3.5em; align-items: center;
  gap: 8px; text-align: start; font-size: var(--pc-fs-md); border-bottom: 1px solid var(--pc-border);
}
.pool button:hover { background: var(--vp-c-bg-soft); color: var(--vp-c-brand-1); }
.pool img { image-rendering: pixelated; }
.track { height: 7px; background: var(--vp-c-default-soft); border-radius: 4px; }
.track span { display: block; height: 100%; background: #dc9218; border-radius: inherit; }
.pool strong { text-align: end; font-variant-numeric: tabular-nums; }
@media (max-width: 540px) {
  .pool button { grid-template-columns: 48px 6.5em 1fr 3em; gap: 4px; }
}
</style>
