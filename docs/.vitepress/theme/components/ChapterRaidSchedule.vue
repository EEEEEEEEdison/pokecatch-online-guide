<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import megaGuide from '../../data/mega-guide.json';
import { chapterRaidSchedule } from '../utils/chapterRaidSchedule';
import { useLocale } from '../utils/i18n';
import { openQuickDex } from '../utils/quickDex';
import { pokemonSpriteUrl } from '../utils/sprite';

const { t, tf } = useLocale();
const week = ref(false);
const now = ref<number | null>(null);
const schedule = computed(() => now.value === null ? null : chapterRaidSchedule(
  megaGuide.chapterRaids, megaGuide.mechanics.chapterWindowThreshold, now.value, week.value ? 7 : 1
));
const featured = computed(() => {
  const data = schedule.value;
  return data?.rows.find(row => row.cells[0] && row.cells[0].start >= data.currentHour);
});
const dateFormat = computed(() => new Intl.DateTimeFormat(t('zh-CN', 'en-US'), {
  month: 'numeric', day: 'numeric', weekday: 'short'
}));

function chapterLabel(chapter: number) {
  return tf('第 {n} 章', 'Ch. {n}', { n: chapter });
}

let timer: number;
function refresh() {
  window.clearTimeout(timer);
  const time = Date.now();
  now.value = time;
  const midnight = new Date(time).setHours(24, 0, 0, 0);
  const nextHour = 3_600_000 - time % 3_600_000;
  timer = window.setTimeout(refresh, Math.min(nextHour, midnight - time));
}

onMounted(() => {
  refresh();
  document.addEventListener('visibilitychange', refresh);
});
onUnmounted(() => {
  window.clearTimeout(timer);
  document.removeEventListener('visibilitychange', refresh);
});
</script>

<template>
  <section class="chapter-raids" aria-labelledby="chapter-raid-title">
    <div class="raid-header">
      <div>
        <h2 id="chapter-raid-title">{{ t('章节团体战刷新时间表', 'Chapter Mega Raid Schedule') }}</h2>
        <div class="raid-meta">
          {{ t('本地时间 · 每场持续 1 小时', 'Local time · Each raid lasts 1 hour') }}
          <strong v-if="featured && schedule">
            {{ featured.cells[0]?.start === schedule.currentHour
              ? tf('{time} 场进行中', '{time} in progress', { time: featured.time })
              : tf('下一场 {time}', 'Next at {time}', { time: featured.time }) }}
          </strong>
          <span v-else-if="schedule">{{ t('今天没有更多场次', 'No more raids today') }}</span>
        </div>
      </div>
      <div class="raid-range" role="group" :aria-label="t('显示范围', 'Date range')">
        <button type="button" :aria-pressed="!week" @click="week = false">{{ t('今天', 'Today') }}</button>
        <button type="button" :aria-pressed="week" @click="week = true">{{ t('最近七天', 'Next 7 days') }}</button>
      </div>
    </div>

    <div v-if="schedule?.rows.length" :key="week ? 'week' : 'day'" class="raid-scroll" :class="{ 'is-week': week }">
      <table aria-labelledby="chapter-raid-title">
        <thead>
          <tr>
            <th scope="col">{{ t('刷新时间', 'Start') }}</th>
            <th v-for="(day, index) in schedule.days" :key="day.getTime()" scope="col" :class="{ 'is-today': index === 0 }">
              <time :datetime="day.toLocaleDateString('en-CA')">{{ dateFormat.format(day) }}</time>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in schedule.rows" :key="row.time + row.repeated">
            <th scope="row" :class="{ 'is-featured': row === featured }">
              {{ row.time }}
              <small v-if="row.repeated">{{ t('第二次', 'Second') }}</small>
              <small v-if="row === featured">{{ row.cells[0]?.start === schedule.currentHour ? t('进行中', 'Now') : t('下一场', 'Next') }}</small>
            </th>
            <td v-for="(cell, index) in row.cells" :key="index"
              :class="{ 'is-featured': index === 0 && row === featured, 'is-past': cell && cell.start < schedule.currentHour }">
              <div v-if="cell" class="raid-list">
                <button v-for="raid in cell.raids" :key="raid.key" type="button" class="raid-mon"
                  :title="t(raid.placeZh, raid.placeEn) + ' · ' + t(raid.weatherZh, raid.weatherEn)"
                  @click="openQuickDex(raid.megaId)">
                  <img :src="pokemonSpriteUrl(raid.megaId)" width="40" height="40" alt="" loading="lazy" decoding="async" />
                  <span>
                    <b>{{ t(raid.nameZh, raid.nameEn) }}</b>
                    <small>{{ chapterLabel(raid.chapter) }}<template v-if="!week"> · {{ t(raid.placeZh, raid.placeEn) }} · {{ t(raid.weatherZh, raid.weatherEn) }}</template></small>
                  </span>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else-if="schedule">{{ t('这段时间没有章节团体战。', 'No chapter raids in this period.') }}</p>
    <p class="raid-note">
      {{ t('通关卡洛斯联盟后开放。获得路卡利欧的闪光进化石后，超级路卡利欧不再出现。', 'Unlocks after clearing the Kalos League. Mega Lucario stops appearing once you obtain Shiny Lucarionite.') }}
    </p>
  </section>
</template>

<style scoped>
.chapter-raids {
  margin-bottom: 26px;
  padding: 20px 24px;
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-lg);
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-sm);
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}
.raid-header, .raid-meta, .raid-range, .raid-list, .raid-mon {
  display: flex;
  align-items: center;
}
.raid-header {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}
.raid-header h2 {
  margin: 0;
  border: 0;
  padding: 0;
  font-size: 21px;
  font-weight: 800;
  line-height: 1.3;
}
.raid-meta, .raid-note {
  color: var(--pc-muted);
  line-height: 1.6;
}
.raid-meta {
  margin-top: 5px;
  gap: 2px 14px;
  flex-wrap: wrap;
}
.raid-note { margin: 12px 0 0; }
.raid-meta strong, .chapter-raids .is-today { color: var(--vp-c-brand-1); }
.raid-range {
  padding: 3px;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
}
.raid-range button {
  padding: 6px 16px;
  border-radius: 6px;
  color: var(--pc-muted);
  line-height: 1.5;
  font-weight: 700;
}
.raid-range button[aria-pressed="true"] {
  color: var(--vp-c-brand-1);
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-xs);
}
.raid-scroll {
  overflow: auto;
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  font-variant-numeric: tabular-nums;
}
.raid-scroll.is-week { max-height: min(70vh, 680px); }
.raid-scroll table {
  display: table;
  table-layout: fixed;
  width: 100%;
  margin: 0;
  border-collapse: separate;
  border-spacing: 0;
}
.is-week table { min-width: 980px; }
.raid-scroll :is(th, td) {
  padding: 4px 8px;
  border: 0;
  background: var(--pc-surface);
  text-align: left;
  vertical-align: middle;
}
.raid-scroll tr:not(:last-child) > *, .raid-scroll thead th { border-bottom: 1px solid var(--pc-border); }
.raid-scroll tr > :not(:last-child) { border-right: 1px solid var(--pc-border); }
.raid-scroll th {
  position: sticky;
  z-index: 1;
  font-weight: 700;
  background: var(--vp-c-bg-soft);
}
.raid-scroll th:first-child {
  width: 88px;
  left: 0;
  text-align: center;
}
.raid-scroll thead th { top: 0; z-index: 2; padding: 10px; }
.raid-scroll thead th:first-child { z-index: 3; }
.raid-scroll .is-featured {
  background: color-mix(in srgb, var(--vp-c-brand-1) 8%, var(--pc-surface));
}
.raid-scroll th.is-featured { color: var(--vp-c-brand-1); box-shadow: inset 3px 0 var(--vp-c-brand-1); }
.raid-scroll .is-past { color: var(--vp-c-text-2); }
.raid-scroll small { display: block; font-size: 13px; line-height: 1.4; }
.raid-list { flex-wrap: wrap; gap: 4px 14px; }
.raid-mon {
  gap: 6px;
  padding: 2px 4px;
  max-width: 100%;
  text-align: left;
  line-height: 1.4;
  border-radius: 6px;
}
.raid-mon img { flex: none; width: 40px; height: 40px; object-fit: contain; image-rendering: pixelated; }
.raid-mon small { color: var(--pc-muted); }
.raid-mon:hover, .raid-range button:hover { color: var(--vp-c-brand-1); }
.raid-mon:hover { background: var(--vp-c-bg-soft); }
.chapter-raids button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 1px; }
.is-week :is(td, th) { padding-inline: 3px; text-align: center; }
.is-week .raid-mon {
  width: 100%;
  gap: 2px;
  padding-inline: 0;
  font-size: 13px;
}
.is-week .raid-mon img { width: 32px; height: 32px; }
@media (max-width: 640px) {
  .chapter-raids { padding: 14px 12px; }
  .raid-range { width: 100%; }
  .raid-range button { flex: 1; }
  .raid-scroll th:first-child { width: 76px; padding-inline: 3px; }
  .raid-scroll td { padding-inline: 3px; }
  .raid-mon { gap: 3px; }
  .raid-mon img { width: 32px; height: 32px; }
}
</style>
