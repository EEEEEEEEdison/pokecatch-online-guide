<script setup lang="ts">
import PokemonSlot from './PokemonSlot.vue';

const props = withDefaults(
  defineProps<{
    ids: number[];
    names?: string[];
    captions?: string[];
    highlights?: boolean[];
    showOrder?: boolean;
  }>(),
  {
    showOrder: false
  }
);
</script>

<template>
  <div class="team-strip" role="list" aria-label="出战阵容顺序">
    <PokemonSlot
      v-for="(id, idx) in props.ids"
      :key="`${id}-${idx}`"
      role="listitem"
      :id="id"
      :name="props.names?.[idx]"
      :caption="props.captions?.[idx]"
      :slot-no="props.showOrder ? idx + 1 : undefined"
      :highlight="Boolean(props.highlights?.[idx])"
      variant="avatar"
    />
  </div>
</template>

<style scoped>
.team-strip {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  max-width: 100%;
  padding-bottom: 1px;
}
</style>
