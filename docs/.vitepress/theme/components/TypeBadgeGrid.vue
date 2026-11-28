<script setup lang="ts">
import { computed } from 'vue';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { getTypeTextColor } from '../utils/typeColor';

type PokeInfo = {
  id: number;
  types: string[];
  legendary: boolean;
  mythical: boolean;
};

const pokedex = Object.values(pokemonIndex as Record<string, PokeInfo>);
const typeEntries = Object.values(
  metaData.types as Record<string, { key: string; zh: string; color: string }>
);

const typeStats = computed(() => {
  return typeEntries.map((t) => {
    const members = pokedex.filter((p) => p.types.includes(t.key));
    const legends = members.filter((p) => p.legendary || p.mythical).length;
    return {
      ...t,
      total: members.length,
      legends,
      regular: members.length - legends
    };
  });
});
</script>

<template>
  <div class="type-grid">
    <div v-for="t in typeStats" :key="t.key" class="type-card">
      <div class="type-card-head">
        <span
          class="pc-type-pill"
          :data-type="t.key"
          :style="{ backgroundColor: t.color, color: getTypeTextColor(t.key) }"
        >
          {{ t.zh }}
        </span>
        <span class="type-total">{{ t.total }} 种</span>
      </div>
      <div class="type-meta">
        常规 {{ t.regular }} · 传说/幻兽 {{ t.legends }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.type-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  margin: 16px 0;
}

.type-card {
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--pc-card-bg);
  padding: 10px 12px;
}

.type-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.type-total {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.type-meta {
  font-size: 12px;
  color: var(--pc-muted);
}
</style>
