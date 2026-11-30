<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import TopContextBar from './components/TopContextBar.vue';
import QuickDexModal from './components/QuickDexModal.vue';

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #nav-bar-content-before>
      <TopContextBar />
    </template>
    <template #layout-bottom>
      <QuickDexModal />
    </template>
  </Layout>
</template>
