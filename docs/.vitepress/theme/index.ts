import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import LeagueTeamsExplorer from './components/LeagueTeamsExplorer.vue';
import SnowballRouteTracker from './components/SnowballRouteTracker.vue';
import LegendBossLookup from './components/LegendBossLookup.vue';
import TypeBadgeGrid from './components/TypeBadgeGrid.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LeagueTeamsExplorer', LeagueTeamsExplorer);
    app.component('SnowballRouteTracker', SnowballRouteTracker);
    app.component('LegendBossLookup', LegendBossLookup);
    app.component('TypeBadgeGrid', TypeBadgeGrid);
  }
} satisfies Theme;
