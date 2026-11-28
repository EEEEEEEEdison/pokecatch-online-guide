import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import PokemonSlot from './components/PokemonSlot.vue';
import ChapterProgressionExplorer from './components/ChapterProgressionExplorer.vue';
import SnowballRouteTracker from './components/SnowballRouteTracker.vue';
import LegendBossLookup from './components/LegendBossLookup.vue';
import TypeBadgeGrid from './components/TypeBadgeGrid.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('PokemonSlot', PokemonSlot);
    app.component('ChapterProgressionExplorer', ChapterProgressionExplorer);
    app.component('SnowballRouteTracker', SnowballRouteTracker);
    app.component('LegendBossLookup', LegendBossLookup);
    app.component('TypeBadgeGrid', TypeBadgeGrid);
  }
} satisfies Theme;
