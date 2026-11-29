<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import TopContextBar from './components/TopContextBar.vue';

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #nav-bar-content-before>
      <TopContextBar />
    </template>
  </Layout>
</template>
