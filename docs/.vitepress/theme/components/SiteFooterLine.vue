<script setup lang="ts">
import metaData from '../../data/meta.json';
import { useLocale } from '../utils/i18n';

const { tf } = useLocale();
const syncedDate = (metaData.syncedAt || '').slice(0, 10);
</script>

<template>
  <footer class="site-footer-line">
    {{ tf('游戏版本 v{ver}', 'Game v{ver}', { ver: metaData.gameVersion }) }}
    <template v-if="syncedDate"> · {{ tf('数据更新于 {date}', 'Data updated {date}', { date: syncedDate }) }}</template>
  </footer>
</template>

<style scoped>
.site-footer-line {
  margin-top: 48px;
  padding-top: 16px;
  border-top: 1px solid var(--pc-border);
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}
</style>
