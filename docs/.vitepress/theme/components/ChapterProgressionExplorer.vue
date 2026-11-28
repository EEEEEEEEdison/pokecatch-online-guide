<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import leaguesData from '../../data/leagues.json';
import metaData from '../../data/meta.json';
import PokemonSlot from './PokemonSlot.vue';

type ChapterEntry = (typeof chaptersData.chapters)[number];
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const REGIONS = [
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const activeRegion = ref('kanto');
const searchQuery = ref('');
const selectedChapterNo = ref(1);
const copiedKey = ref('');

const leagueByRegion = computed(() => {
  const map = new Map<string, (typeof leaguesData.leagues)[number]>();
  for (const lg of leaguesData.leagues) map.set(lg.region, lg);
  return map;
});

const regionCounts = computed(() => {
  const counts: Record<string, number> = {};
  for (const ch of chaptersData.chapters) {
    counts[ch.region] = (counts[ch.region] || 0) + 1;
  }
  return counts;
});

const regionChapters = computed<ChapterEntry[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return chaptersData.chapters.filter((ch) => {
    if (ch.region !== activeRegion.value) return false;
    if (!q) return true;
    const tag = `ch.${ch.chapterNo} 第${ch.chapterNo}章 ${ch.nameZh} ${ch.leaderZh} ${ch.routeSummaryZh}`.toLowerCase();
    return tag.includes(q);
  });
});

watch(
  regionChapters,
  (list) => {
    if (!list.length) return;
    if (!list.some((c) => c.chapterNo === selectedChapterNo.value)) {
      selectedChapterNo.value = list[0].chapterNo;
    }
  },
  { immediate: true }
);

const currentChapter = computed<ChapterEntry | null>(() => {
  return (
    chaptersData.chapters.find((c) => c.chapterNo === selectedChapterNo.value) ||
    regionChapters.value[0] ||
    null
  );
});

const currentLeague = computed(() => {
  if (!currentChapter.value?.isLeague) return null;
  return leagueByRegion.value.get(currentChapter.value.region) || null;
});

const primaryTeam = computed(() => {
  const ch = currentChapter.value;
  if (!ch) return null;
  if (ch.isLeague && currentLeague.value) {
    const top1 = currentLeague.value.top10[0];
    return {
      level: top1.stressLevel,
      lv100WinRate: top1.lv100WinRate,
      winRate: top1.stressWinRate,
      avgTurns: top1.stressAvgTurns,
      ids: top1.ids,
      namesZh: top1.namesZh,
      sources: ch.leagueTop1Sources || []
    };
  }
  const top1 = ch.recommendedTeams?.[0];
  if (!top1) return null;
  return {
    level: top1.level,
    lv100WinRate: null,
    winRate: top1.winRate,
    avgTurns: top1.avgTurns,
    ids: top1.ids,
    namesZh: top1.namesZh,
    sources: top1.sources || []
  };
});

const backupTeams = computed(() => {
  const ch = currentChapter.value;
  if (!ch) return [];
  if (ch.isLeague && currentLeague.value) {
    return currentLeague.value.top10.slice(1).map((t) => ({
      rank: t.rank,
      level: t.stressLevel,
      winRate: t.stressWinRate,
      lv100WinRate: t.lv100WinRate,
      avgTurns: t.stressAvgTurns,
      ids: t.ids,
      namesZh: t.namesZh
    }));
  }
  return (ch.recommendedTeams || []).slice(1).map((t) => ({
    rank: t.rank,
    level: t.level,
    winRate: t.winRate,
    lv100WinRate: null,
    avgTurns: t.avgTurns,
    ids: t.ids,
    namesZh: t.namesZh
  }));
});

function getTypeColor(typeKey: string) {
  return typeMap[typeKey]?.color || '#64748b';
}

function getTypeZh(typeKey: string) {
  return typeMap[typeKey]?.zh || typeKey;
}

function selectRegion(key: string) {
  activeRegion.value = key;
  searchQuery.value = '';
}

function clearSearch() {
  searchQuery.value = '';
}

async function copyTeam(label: string, names: string[]) {
  try {
    await navigator.clipboard.writeText(names.join(' → '));
    copiedKey.value = label;
    setTimeout(() => {
      if (copiedKey.value === label) copiedKey.value = '';
    }, 1800);
  } catch {
    // 忽略无剪贴板权限的环境
  }
}
</script>

<template>
  <div class="chap-wrap">
    <!-- 地区切换 + 搜索章节 -->
    <div class="pc-panel">
      <div class="top-bar">
        <div class="pc-tabs" role="tablist" aria-label="选择冒险地区" style="margin-bottom: 0;">
          <button
            v-for="r in REGIONS"
            :key="r.key"
            type="button"
            role="tab"
            class="pc-tab"
            :class="{ active: activeRegion === r.key }"
            :aria-selected="activeRegion === r.key"
            @click="selectRegion(r.key)"
          >
            {{ r.zh }}（{{ regionCounts[r.key] || 0 }} 章）
          </button>
        </div>

        <div class="search-box">
          <input
            v-model="searchQuery"
            class="pc-input"
            type="search"
            placeholder="搜索章号、道馆或馆主，例如：小茜"
            aria-label="搜索章号、道馆或馆主"
          />
          <button v-if="searchQuery" type="button" class="pc-btn" @click="clearSearch">
            清空筛选
          </button>
        </div>
      </div>

      <!-- 章节卡片导航网格 -->
      <div v-if="!regionChapters.length" class="pc-empty" style="margin-top: 14px;">
        没有匹配的章节。清空筛选条件后可查看当前地区全部章节。
      </div>

      <div v-else class="chapter-grid">
        <button
          v-for="ch in regionChapters"
          :key="ch.chapterNo"
          type="button"
          class="chapter-tile"
          :class="{
            active: currentChapter?.chapterNo === ch.chapterNo,
            league: ch.isLeague,
            post: ch.isPostLeague
          }"
          :style="{ '--tile-accent': getTypeColor(ch.leaderType) }"
          @click="selectedChapterNo = ch.chapterNo"
        >
          <div class="tile-top">
            <span class="tile-no">Ch.{{ ch.chapterNo }}</span>
            <span v-if="ch.isLeague" class="tile-tag league">联盟不切队</span>
            <span v-else-if="ch.isPostLeague" class="tile-tag post">终局</span>
            <span v-else-if="ch.enemyMaxLv > 0" class="tile-lv">Lv.{{ ch.enemyMaxLv }}</span>
            <span v-else class="tile-lv">剧情章</span>
          </div>
          <div class="tile-name">{{ ch.nameZh }}</div>
          <div class="tile-sub">
            <span>{{ ch.leaderZh || '首领战' }}</span>
            <span v-if="ch.leaderType" class="tile-type">
              {{ getTypeZh(ch.leaderType) }}
            </span>
          </div>
        </button>
      </div>
    </div>

    <!-- 当前选定章节的醒目实战面板 -->
    <div v-if="currentChapter" class="pc-panel">
      <!-- 顶部大横幅 -->
      <div class="pc-hero-banner">
        <div class="hero-left">
          <div class="hero-badges">
            <span class="pc-badge pc-badge-neutral">
              {{ currentChapter.regionZh }} · 第 {{ currentChapter.chapterNo }} 章
            </span>
            <span v-if="currentChapter.isLeague" class="pc-badge pc-badge-purple">
              四天王与冠军全程不切队
            </span>
            <span v-else-if="currentChapter.isPostLeague" class="pc-badge pc-badge-warn">
              联盟后终局章（已跨区合池）
            </span>
            <span v-else class="pc-badge pc-badge-ok">
              当前章节进度合法池（{{ currentChapter.legalPoolSize }} 种可选）
            </span>
          </div>

          <h2 class="hero-title">
            {{ currentChapter.nameZh }}
            <span v-if="currentChapter.leaderZh" class="hero-leader">
              · {{ currentChapter.leaderZh }}
            </span>
          </h2>
          <div class="hero-route">{{ currentChapter.routeSummaryZh }}</div>

          <div v-if="currentChapter.weaknesses?.length" class="weakness-row">
            <span class="weak-label">敌方最怕属性：</span>
            <span
              v-for="w in currentChapter.weaknesses"
              :key="w.type"
              class="pc-type-pill pc-type-pill-lg"
              :style="{ backgroundColor: getTypeColor(w.type) }"
            >
              {{ getTypeZh(w.type) }}
              <span class="weak-cnt">{{ w.weakCount }}/{{ currentChapter.enemyTeam.length }}</span>
            </span>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">推荐最低等级</div>
            <div class="pc-kpi-val brand">Lv.{{ currentChapter.recommendedLevel }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">
              {{ currentChapter.isLeague ? '满级 / 压力连胜率' : '主队实测胜率' }}
            </div>
            <div class="pc-kpi-val ok">
              <template v-if="currentChapter.isLeague && primaryTeam">
                {{ primaryTeam.lv100WinRate }}% / {{ primaryTeam.winRate }}%
              </template>
              <template v-else-if="primaryTeam">
                {{ primaryTeam.winRate }}%
              </template>
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">敌方最高等级</div>
            <div class="pc-kpi-val">
              {{ currentChapter.enemyMaxLv > 0 ? `Lv.${currentChapter.enemyMaxLv}` : '定点事件' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 主推 6 人阵容（仿游戏 6 槽大卡片） -->
      <div v-if="primaryTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div>
            <span>
              {{
                currentChapter.isLeague
                  ? `${currentChapter.regionZh}联盟不切队推荐 #1（四天王至冠军通用）`
                  : `本章主推 6 人阵容 #1（Lv.${primaryTeam.level} 裸面板）`
              }}
            </span>
          </div>
          <button
            type="button"
            class="pc-btn"
            @click="copyTeam(`ch-${currentChapter.chapterNo}`, primaryTeam.namesZh)"
          >
            {{ copiedKey === `ch-${currentChapter.chapterNo}` ? '已复制' : '复制阵容' }}
          </button>
        </div>

        <div class="pc-team-grid-6">
          <PokemonSlot
            v-for="(pid, idx) in primaryTeam.ids"
            :key="`${currentChapter.chapterNo}-main-${pid}-${idx}`"
            :id="pid"
            :name="primaryTeam.namesZh[idx]"
            :slot-no="idx + 1"
            :sub-text="primaryTeam.sources[idx] || '当前进度合法获得'"
            variant="card"
          />
        </div>

        <!-- 替补与更多阵容（默认折叠降噪） -->
        <details v-if="backupTeams.length" class="pc-details">
          <summary>
            查看其余 {{ backupTeams.length }} 套平替阵容
          </summary>
          <div class="backup-list">
            <div v-for="bt in backupTeams" :key="bt.rank" class="backup-row">
              <div class="backup-head">
                <span class="pc-badge pc-badge-neutral">#{{ bt.rank }}</span>
                <span class="pc-badge pc-badge-ok">
                  {{
                    bt.lv100WinRate != null
                      ? `Lv.${bt.level} ${bt.winRate}% · Lv.100 ${bt.lv100WinRate}%`
                      : `Lv.${bt.level} 胜率 ${bt.winRate}%`
                  }}
                </span>
                <span class="backup-turns">平均 {{ bt.avgTurns }} 回合</span>
              </div>
              <div class="pc-poke-chain">
                <PokemonSlot
                  v-for="(pid, idx) in bt.ids"
                  :key="`bt-${bt.rank}-${pid}-${idx}`"
                  :id="pid"
                  :name="bt.namesZh[idx]"
                  :slot-no="idx + 1"
                  variant="mini"
                />
              </div>
            </div>
          </div>
        </details>
      </div>

      <!-- 单宠破关大腿（仅非联盟道馆/剧情章展示） -->
      <div
        v-if="!currentChapter.isLeague && currentChapter.soloMvp?.length"
        class="pc-section-box"
      >
        <div class="pc-section-title">
          <span>单宠破关大腿（Lv.{{ currentChapter.baseLevel }} 单挑本关首领实测，不想重练 6 只时优先练）</span>
        </div>

        <div class="mvp-grid">
          <PokemonSlot
            v-for="(m, idx) in currentChapter.soloMvp"
            :key="`${currentChapter.chapterNo}-mvp-${m.id}`"
            :id="m.id"
            :name="m.nameZh"
            :slot-no="idx + 1"
            :badge-text="m.winRate > 0 ? `单挑 ${m.winRate}%` : (m.pctBoss ? `削血 ${m.pctBoss}%` : `伤害 ${m.avgDealt}`)"
            :badge-tone="m.winRate >= 50 || (m.pctBoss ?? 0) >= 45 ? 'ok' : 'warn'"
            :sub-text="m.source || '当前进度合法获得'"
            variant="card"
          />
        </div>
      </div>

      <!-- 敌方首领阵容 -->
      <div v-if="currentChapter.enemyTeam?.length" class="pc-section-box">
        <div class="pc-section-title">
          <span>
            敌方首领阵容（{{ currentChapter.leaderZh || currentChapter.nameZh }}，共 {{ currentChapter.enemyTeam.length }} 只）
          </span>
        </div>
        <div class="enemy-grid">
          <PokemonSlot
            v-for="(foe, idx) in currentChapter.enemyTeam"
            :key="`${currentChapter.chapterNo}-foe-${foe.id}-${idx}`"
            :id="foe.id"
            :name="foe.nameZh"
            :badge-text="`Lv.${foe.level}`"
            badge-tone="neutral"
            variant="compact"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.top-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 9px;
  margin-top: 16px;
}

.chapter-tile {
  text-align: left;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  border-bottom: 3px solid var(--tile-accent);
  background: var(--vp-c-bg);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: all 0.14s ease;
}

.chapter-tile:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.chapter-tile.active {
  background: var(--vp-c-brand-soft);
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 2px var(--vp-c-brand-soft);
}

.tile-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}

.tile-no {
  font-size: 12px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
  font-variant-numeric: tabular-nums;
}

.tile-lv {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.tile-tag {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
}

.tile-tag.league {
  color: var(--pc-purple);
  background: var(--pc-purple-bg);
}

.tile-tag.post {
  color: var(--pc-warn);
  background: var(--pc-warn-bg);
}

.tile-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
}

.tile-sub {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--pc-muted);
}

.tile-type {
  font-size: 11px;
  font-weight: 600;
}

.hero-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 260px;
  flex: 1 1 360px;
}

.hero-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.hero-title {
  margin: 2px 0 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 22px !important;
  line-height: 1.3 !important;
}

.hero-leader {
  font-size: 17px;
  font-weight: 600;
  color: var(--pc-muted);
}

.hero-route {
  font-size: 13.5px;
  color: var(--pc-muted);
}

.weakness-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 4px;
}

.weak-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.weak-cnt {
  opacity: 0.9;
  font-size: 11px;
  margin-left: 2px;
}

.mvp-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 900px) {
  .mvp-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .mvp-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.enemy-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.backup-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.backup-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px dashed var(--pc-border);
}

.backup-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.backup-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.backup-turns {
  font-size: 12.5px;
  color: var(--pc-muted);
}
</style>
