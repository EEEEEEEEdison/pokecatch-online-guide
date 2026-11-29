---
layout: home

hero:
  name: PokeCatch Online
  text: 实测攻略站
  tagline: 基于 v0.5.19 原版战斗引擎蒙特卡洛验证的 5 大核心攻略栏目
  actions:
    - theme: brand
      text: 查看开荒队伍
      link: /guide/progression-teams
    - theme: alt
      text: 查看全神兽路线
      link: /guide/legendary-route
---

<script setup>
import { withBase } from 'vitepress';
import metaData from './.vitepress/data/meta.json';

const spriteUrl = (id) =>
  `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${id}.png`;

const syncedDate = (metaData.syncedAt || '').slice(0, 10);

const sections = [
  {
    no: '01',
    spriteId: 6,
    title: '全地区开荒队伍',
    link: '/guide/progression-teams',
    desc: '五地区 84 章分章开荒速查：按地区、初始御三家与化石二选一生成连贯配队，四天王至冠军默认全联盟不换人。'
  },
  {
    no: '02',
    spriteId: 150,
    title: '刷钱刷经验技巧与配队',
    link: '/guide/farming',
    desc: '终局 X 带 Y 小时收益与翻车率总表（巨人洞窟夜 / 双龙馆 / 合众联盟）、6 人纯刷钱天花板、挂机设置与糖果工厂实测。'
  },
  {
    no: '03',
    spriteId: 384,
    title: '最速抓全神兽',
    link: '/guide/legendary-route',
    desc: '零传说 4 宠起步 14 波滚雪球 60/60 捕获进度追踪器，附全神兽单 Boss Top 10 速查。'
  },
  {
    no: '04',
    spriteId: 445,
    title: '培育异色与进阶优先级',
    link: '/guide/shiny-rank-priority',
    desc: '非传说与传说 T0/T1/T2 培养优先级榜、培育屋 1/8 刷闪公式、Rank 1~5 收益表与地下洞窟 6 主题速刷队。'
  },
  {
    no: '05',
    spriteId: 493,
    title: '各属性宝可梦强度一览',
    link: '/guide/type-tier-list',
    desc: '覆盖 377 只终极形态，按 18 属性结合真实招式池与全模式实测战绩划定 S/A/B 梯度。'
  }
];
</script>

<div class="pc-home-meta">
  <span>同步游戏版本 <strong>v{{ metaData.gameVersion }}</strong></span>
  <span>·</span>
  <span>覆盖 <strong>84 章</strong>主线 / <strong>60 只</strong>神兽 / <strong>377 只</strong>终极形态</span>
  <template v-if="syncedDate">
    <span>·</span>
    <span>最近同步 {{ syncedDate }}</span>
  </template>
</div>

<div class="pc-roadmap-grid">
  <a
    v-for="item in sections"
    :key="item.link"
    class="pc-roadmap-card"
    :href="withBase(item.link)"
  >
    <div class="pc-roadmap-top">
      <div class="pc-roadmap-sprite">
        <img :src="spriteUrl(item.spriteId)" :alt="item.title" width="44" height="44" loading="lazy" decoding="async" />
      </div>
      <div class="pc-roadmap-head">
        <span class="pc-roadmap-no">栏目 {{ item.no }}</span>
        <span class="pc-roadmap-title">{{ item.title }}</span>
      </div>
    </div>
    <p class="pc-roadmap-desc">{{ item.desc }}</p>
  </a>
</div>
