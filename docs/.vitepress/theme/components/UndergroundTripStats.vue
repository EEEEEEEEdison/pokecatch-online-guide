<script setup lang="ts">
import { useLocale } from '../utils/i18n';

defineProps<{ start: number; floor: number; range?: number[] | null; minutes: number; value: number }>();
const { t, tf, isEn } = useLocale();
function duration(min: number) {
  const total = Math.ceil(min);
  const h = Math.floor(total / 60), m = total % 60;
  if (!h) return tf('{m} 分', '{m}m', { m });
  if (!m) return tf('{h} 小时', '{h}h', { h });
  return tf('{h}时{m}分', '{h}h {m}m', { h, m: String(m).padStart(2, '0') });
}
</script>

<template>
  <dl class="trip-stats">
    <div><dt>{{ t('起始层', 'Start floor') }}</dt><dd>F{{ start }}</dd></div>
    <div class="clear">
      <dt>{{ t('平均通过至', 'Avg. clear') }}<template v-if="range"> · {{ t('中间 80%', 'Mid 80%') }}</template></dt>
      <dd>
        F{{ floor.toFixed(1) }}
        <small v-if="range" :title="t('最后通过层数的第 10 至 90 百分位，不含倒下的那一层。', '10th–90th percentiles of the last floor cleared, excluding the floor where the team fell.')">
          F{{ range[0] }}<template v-if="range[1] !== range[0]">–{{ range[1] }}</template>
        </small>
      </dd>
    </div>
    <div><dt>{{ t('预计耗时', 'Est. time') }}</dt><dd>{{ duration(minutes) }}</dd></div>
    <div><dt>{{ t('碎片等值', 'Shard value') }}</dt><dd>{{ Math.round(value).toLocaleString(isEn ? 'en-US' : 'zh-CN') }}</dd></div>
  </dl>
</template>

<style scoped>
.trip-stats {
  display:grid;grid-template-columns:0.85fr 1.65fr 1fr 1fr;align-self:stretch;
  gap:10px 0;margin:0;font-variant-numeric:tabular-nums;
}
.trip-stats div {display:flex;flex-direction:column;justify-content:space-between;padding-inline:12px;border-inline-start:1px solid var(--keyline);}
.trip-stats dt {font-size:13px;font-weight:550;line-height:1.35;color:var(--vp-c-text-2);}
.trip-stats dd {margin:3px 0 0;color:var(--accent);line-height:1.25;font-size:19px;font-weight:750;white-space:nowrap;}
.trip-stats div:nth-child(even) dd {color:var(--ug-good);}
.clear dd {display:flex;align-items:center;flex-wrap:wrap;gap:3px 6px;}
.clear small {
  font-size:13px;font-weight:650;line-height:1.5;padding:0 5px;border-radius:5px;
  color:var(--ug-good);background:color-mix(in srgb,var(--ug-good) 9%,transparent);
}
@container trip (max-width:680px) {
  .trip-stats div {padding-inline:8px;}
  .trip-stats div:first-child {padding-inline-start:0;border:0;}
  .trip-stats dd {font-size:17px;}
  .clear small {font-size:12px;}
}
@container trip (max-width:425px) {
  .trip-stats {grid-template-columns:37% 63%;}
  .trip-stats dt {font-size:12px;}
  .trip-stats div:nth-child(even) {padding-inline-end:0;}
  .trip-stats div:nth-child(odd) {padding-inline-start:0;border:0;}
}
</style>
