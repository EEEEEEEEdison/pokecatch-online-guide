<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import schedule from '../../data/honey-tree.json';
import { useLocale } from '../utils/i18n';
import { nextVisits, parisDay } from '../utils/honeyTree';
import { openQuickDex } from '../utils/quickDex';
import { pokemonSpriteUrl } from '../utils/sprite';

const { t, pokeName } = useLocale();
const day = ref<number | null>(null);
const visits = computed(() => day.value === null ? [] : nextVisits(schedule, day.value));
const today = computed(() => visits.value[0]);
const cloaks = [
  { id: 412, zh: '草木蓑衣', en: 'Plant Cloak' },
  { id: 41201, zh: '砂土蓑衣', en: 'Sandy Cloak' },
  { id: 41202, zh: '垃圾蓑衣', en: 'Trash Cloak' }
];
const upcoming = computed(() => cloaks.map(cloak => ({
  ...cloak, visit: visits.value.find(v => v.cloak === cloak.id)
})));

function refresh() { day.value = parisDay(new Date()); }
let timer: number;
onMounted(() => {
  refresh();
  timer = window.setInterval(refresh, 30_000);
  document.addEventListener('visibilitychange', refresh);
});
onUnmounted(() => {
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', refresh);
});
</script>

<template>
  <div class="honey-schedule">
    <div v-if="today" class="today">
      <img :src="pokemonSpriteUrl(today.cloak)" alt="" width="76" height="76" />
      <div>
        <div class="label">{{ t('今日甜甜蜜树', 'Today’s Honey Tree') }} · <time :datetime="today.date">{{ today.date }}</time></div>
        <strong>Ch.{{ today.chapter }} {{ t(today.zh, today.en) }}</strong>
        <div>{{ today.cloak === 412 ? t('结草儿（草木蓑衣）', 'Burmy (Plant Cloak)') : pokeName(today.cloak) }}</div>
      </div>
    </div>
    <p v-else-if="day !== null">{{ t('今天的轮换表暂不可用，请在游戏图鉴中查看「甜甜蜜树」。', 'No forecast is available for today. Check the Honey Tree entry in the in-game Pokédex.') }}</p>
    <p class="reset">{{ t('每天巴黎时间 00:00 换地点，对应北京时间夏令时 06:00、冬令时 07:00。表中日期按巴黎时间计算。', 'The tree moves at midnight in Paris. All dates below use Paris time.') }}</p>

    <h2>{{ t('每种蓑衣最近在哪天出现？', 'When can you find each Burmy cloak?') }}</h2>
    <div v-for="cloak in upcoming" :key="cloak.id" class="visit">
      <button type="button" :aria-label="pokeName(cloak.id)" @click="openQuickDex(cloak.id)">
        <img :src="pokemonSpriteUrl(cloak.id)" alt="" width="48" height="48" />
        {{ t(cloak.zh, cloak.en) }}
      </button>
      <template v-if="cloak.visit">
        <time :datetime="cloak.visit.date" :class="{ current: cloak.visit.today }">
          {{ cloak.visit.today ? t('今天', 'Today') : cloak.visit.date }}
        </time>
        <span>Ch.{{ cloak.visit.chapter }} {{ t(cloak.visit.zh, cloak.visit.en) }}</span>
      </template>
      <span v-else>{{ t('暂无日期', 'No date available') }}</span>
    </div>
    <details v-if="visits.length">
      <summary>{{ t('查看各地点最近的轮换日期', 'View the next date for each location') }}</summary>
      <div v-for="spot in visits" :key="spot.date" class="visit full">
        <time :datetime="spot.date" :class="{ current: spot.today }">{{ spot.date }}</time>
        <span>Ch.{{ spot.chapter }} {{ t(spot.zh, spot.en) }}</span>
        <span>{{ spot.cloak === 412 ? t('草木蓑衣', 'Plant Cloak') : spot.cloak === 41201 ? t('砂土蓑衣', 'Sandy Cloak') : t('垃圾蓑衣', 'Trash Cloak') }}</span>
      </div>
    </details>
  </div>
</template>

<style scoped>
.honey-schedule { font-size: var(--pc-fs-md); line-height: 1.55; }
.today {
  display: flex; gap: 12px; align-items: center; min-height: 116px; padding: 14px;
  background: var(--pc-warn-bg); border-inline-start: 4px solid #dc9218;
}
.today strong { display: block; font-size: var(--pc-fs-xl); line-height: 1.4; margin-block: 3px; }
.label { color: var(--pc-warn); font-weight: 700; }
.honey-schedule .reset { color: var(--pc-muted); margin-block: 8px; font-size: var(--pc-fs-sm); line-height: 1.6; }
.visit {
  display: grid; align-items: center; grid-template-columns: 1fr 1fr 1.5fr;
  gap: 10px; min-height: 54px; border-bottom: 1px solid var(--pc-border);
}
.visit.full { grid-template-columns: 1fr 1.5fr 1fr; min-height: 40px; }
.visit button { display: flex; align-items: center; gap: 6px; text-align: start; font-weight: 600; }
.visit button:hover, summary { color: var(--vp-c-brand-1); }
img { flex: none; image-rendering: pixelated; }
time { font-variant-numeric: tabular-nums; }
.current { color: var(--pc-ok); font-weight: 700; }
summary { cursor: pointer; padding-block: 12px; font-weight: 600; }
@media (max-width: 620px) {
  .today { padding: 10px; gap: 6px; }
  .today img { width: 62px; height: 62px; }
  .visit, .visit.full { grid-template-columns: 44% 1fr; gap: 0 6px; padding-block: 8px; }
  .visit > :first-child { grid-row: span 2; }
  .visit > :last-child { grid-column: 2; }
  .visit button { gap: 2px; }
  .visit img { width: 40px; height: 40px; }
  .full > :last-child { color: var(--pc-muted); font-size: var(--pc-fs-sm); }
}
</style>
