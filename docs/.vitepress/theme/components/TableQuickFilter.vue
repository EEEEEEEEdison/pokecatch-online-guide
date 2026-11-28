<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    placeholder?: string;
    presets?: string[];
  }>(),
  {
    placeholder: '搜索表格内容',
    presets: () => []
  }
);

const rootEl = ref<HTMLElement | null>(null);
const query = ref('');
const activePreset = ref('');
const visibleCount = ref(0);
const totalCount = ref(0);

function getDocTables(): HTMLTableElement[] {
  const container = rootEl.value?.closest('.vp-doc');
  if (!container) return [];
  return Array.from(container.querySelectorAll('table'));
}

function applyFilter() {
  const tables = getDocTables();
  const terms = [activePreset.value, query.value]
    .join(' ')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let visible = 0;

  for (const table of tables) {
    const rows = Array.from(table.querySelectorAll('tbody tr'));
    let tableVisible = 0;
    for (const row of rows) {
      total++;
      const text = (row.textContent || '').toLowerCase();
      const matched = terms.every((t) => text.includes(t));
      (row as HTMLElement).style.display = matched ? '' : 'none';
      if (matched) {
        visible++;
        tableVisible++;
      }
    }
    table.dataset.emptyFilter = tableVisible === 0 && terms.length > 0 ? 'true' : 'false';
  }

  totalCount.value = total;
  visibleCount.value = visible;
}

function togglePreset(preset: string) {
  activePreset.value = activePreset.value === preset ? '' : preset;
}

function clearFilter() {
  query.value = '';
  activePreset.value = '';
}

watch([query, activePreset], () => {
  applyFilter();
});

onMounted(async () => {
  await nextTick();
  applyFilter();
});

onBeforeUnmount(() => {
  const tables = getDocTables();
  for (const table of tables) {
    for (const row of Array.from(table.querySelectorAll('tbody tr'))) {
      (row as HTMLElement).style.display = '';
    }
    delete table.dataset.emptyFilter;
  }
});
</script>

<template>
  <div ref="rootEl" class="tqf-panel">
    <div class="tqf-row">
      <input
        v-model="query"
        class="pc-input tqf-input"
        type="search"
        :placeholder="placeholder"
        :aria-label="placeholder"
      />
      <span v-if="totalCount > 0" class="pc-badge pc-badge-neutral tqf-count">
        显示 {{ visibleCount }} / {{ totalCount }} 条
      </span>
      <button
        v-if="query || activePreset"
        type="button"
        class="pc-btn"
        @click="clearFilter"
      >
        清空筛选
      </button>
    </div>

    <div v-if="presets.length" class="tqf-presets">
      <button
        v-for="p in presets"
        :key="p"
        type="button"
        class="tqf-chip"
        :class="{ active: activePreset === p }"
        @click="togglePreset(p)"
      >
        {{ p }}
      </button>
    </div>

    <div v-if="(query || activePreset) && visibleCount === 0" class="pc-empty tqf-empty">
      没有匹配的记录。清空筛选条件后可查看全部条目。
    </div>
  </div>
</template>

<style scoped>
.tqf-panel {
  border: 1px solid var(--pc-border);
  border-radius: 12px;
  background: var(--pc-card-bg);
  padding: 14px 16px;
  margin: 14px 0 18px;
}

.tqf-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.tqf-input {
  flex: 1 1 280px;
  max-width: 460px;
}

.tqf-count {
  margin-left: auto;
}

.tqf-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.tqf-chip {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.tqf-chip:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.tqf-chip.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.tqf-empty {
  margin-top: 12px;
  padding: 18px 12px;
}

@media (max-width: 640px) {
  .tqf-count {
    margin-left: 0;
  }
}
</style>
