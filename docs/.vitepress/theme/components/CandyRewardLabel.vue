<script lang="ts">
export const candyKinds = ['rare', 'xl', 'big'] as const;
const icons = {
  rare: 'underground/rare-candy.png',
  xl: 'candy-factory/exp-candy-xl.png',
  big: 'candy-factory/exp-candy-big.png'
};
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';

const props = defineProps<{ kind: typeof candyKinds[number] }>();
const { t } = useLocale();
const base = import.meta.env.BASE_URL;
const name = computed(() => ({
  rare: t('神奇糖果', 'Rare Candy', 'ふしぎなアメ'),
  xl: t('XL 经验糖', 'XL Exp. Candy', 'けいけんアメXL'),
  big: t('特大经验糖', 'Mega XL Exp. Candy', 'けいけんアメXXL')
})[props.kind]);
const label = computed(() => ({
  rare: name.value,
  xl: 'XL',
  big: t('特大', 'Mega XL', 'XXL')
})[props.kind]);
</script>

<template>
  <span class="candy-label" :title="name">
    <img :src="base + icons[kind]" :alt="name" width="32" height="32" />
    <span aria-hidden="true">{{ label }}</span>
  </span>
</template>

<style scoped>
.candy-label { display: inline-flex; align-items: center; gap: 5px; vertical-align: middle; }
.candy-label img { width: var(--candy-size, 28px); height: auto; flex: none; image-rendering: pixelated; }
@container candy-result (max-width: 480px) {
  .candy-label { flex-direction: column; gap: 0; text-align: center; font-size: 11px; line-height: 1.25; }
}
</style>
