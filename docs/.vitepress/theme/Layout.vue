<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import QuickDexModal from './components/QuickDexModal.vue';
import SiteFooterLine from './components/SiteFooterLine.vue';

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #doc-after>
      <SiteFooterLine />
    </template>
    <template #layout-bottom>
      <QuickDexModal />
    </template>
  </Layout>
</template>
