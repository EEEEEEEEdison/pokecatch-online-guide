import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import PokemonSlot from './components/PokemonSlot.vue';
import ChapterProgressionExplorer from './components/ChapterProgressionExplorer.vue';
import SnowballRouteTracker from './components/SnowballRouteTracker.vue';
import LegendBossLookup from './components/LegendBossLookup.vue';
import FarmingGuideView from './components/FarmingGuideView.vue';
import PriorityGuideView from './components/PriorityGuideView.vue';
import TypeTierListView from './components/TypeTierListView.vue';
import TypeBadgeGrid from './components/TypeBadgeGrid.vue';
import TableQuickFilter from './components/TableQuickFilter.vue';
import TeamAvatarStrip from './components/TeamAvatarStrip.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('PokemonSlot', PokemonSlot);
    app.component('ChapterProgressionExplorer', ChapterProgressionExplorer);
    app.component('SnowballRouteTracker', SnowballRouteTracker);
    app.component('LegendBossLookup', LegendBossLookup);
    app.component('FarmingGuideView', FarmingGuideView);
    app.component('PriorityGuideView', PriorityGuideView);
    app.component('TypeTierListView', TypeTierListView);
    app.component('TypeBadgeGrid', TypeBadgeGrid);
    app.component('TableQuickFilter', TableQuickFilter);
    app.component('TeamAvatarStrip', TeamAvatarStrip);
  }
} satisfies Theme;
