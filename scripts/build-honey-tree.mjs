const DAY = 86_400_000;

function weightedPool(base, extra = {}) {
  const weights = { ...base };
  for (const [id, weight] of Object.entries(extra)) weights[id] = (weights[id] ?? 0) + weight;
  const total = Object.values(weights).reduce((sum, w) => sum + w, 0);
  return Object.entries(weights)
    .map(([id, weight]) => ({ id: Number(id), weight, poolShare: weight * 100 / total }))
    .sort((a, b) => b.weight - a.weight);
}

function allowedWeather(g, node) {
  // climateOf falls back to the current chapter unless the node supplies ch.
  const climate = g.DAYTIME.indoorNode(node) ? null : g.WEATHER.climateOf(node);
  const day = ['clear', ...Object.keys(climate || {}).filter(k => climate[k] > 0)];
  const night = day.filter(k => !g.CONFIG.WEATHER.TYPES[k]?.daylight);
  return { morning: day, day, night };
}

function encounterExamples(g, spot, routes, locations, pools, preview) {
  const { CONFIG, Game, DAYTIME, Adventure } = g;
  const daily = CONFIG.DAILY_SPOTS;
  const phase = DAYTIME.forced;
  return Game.sandbox(Game.freshState(), () => {
    try {
      DAYTIME.force(preview.phase);
      return routes.map((node, index) => {
        const loc = locations[index];
        // All current Honey Tree habitats are season-independent. Never average
        // a new seasonal branch into the published year-round examples.
        const habitat = g.HABITATS[Adventure.habitatKey(node)];
        if (preview.seasons.some(key => habitat?.[key])) {
          throw new Error(`Honey Tree needs seasonal examples: ${node.name}`);
        }
        CONFIG.DAILY_SPOTS = [{ ...spot, zones: [node.name], rare: undefined }];
        const examples = {};
        for (const [mode, sky] of Object.entries(preview.weather)) {
          if (!loc.allowedWeather[preview.phase].includes(sky)) continue;
          const scene = { ...node, weather: sky === 'clear' ? null : sky };
          // Include wild evolutions and ordinary encounters of the same form.
          const rows = Adventure.zonePool(scene, node.ch, false, null, true, preview.boosts);
          examples[mode] = Object.fromEntries(pools[mode].map(mon => {
            const id = mon.id === 412 ? loc.cloak : mon.id;
            const entry = rows.find(row => row.id === id && row.on);
            if (!(entry?.pct > 0)) throw new Error(`Missing Honey Tree encounter: ${node.name} ${mode} #${id}`);
            return [id, entry.pct * 100];
          }));
        }
        return examples;
      });
    } finally {
      CONFIG.DAILY_SPOTS = daily;
      DAYTIME.force(phase);
    }
  });
}

// Use the game's dated schedule, including collisions between rare rotations.
// A yearly horizon keeps ordinary daily syncs stable and the site self-contained.
export function buildHoneyTree(g, year = new Date().getUTCFullYear()) {
  const spot = g.CONFIG.DAILY_SPOTS.find(s => s.honey);
  if (!spot?.zones.length || !spot.pool || !spot.when?.sun) throw new Error('Missing Honey Tree rotation or sunny pool');
  const routes = [];
  const locations = [];
  const index = new Map();
  for (const [ci, chapter] of g.STORY.CHAPTERS.entries()) {
    for (const step of chapter.steps) {
      if (step.kind !== 'route' || !step.wild || !spot.zones.includes(step.name)) continue;
      const zh = g.I18N['zh-Hans'][step.name];
      const en = g.I18N.en[step.name];
      if (!zh || !en || index.has(step.name)) throw new Error(`Invalid Honey Tree route: ${step.name}`);
      index.set(step.name, locations.length);
      const node = { ...step, ch: ci };
      routes.push(node);
      locations.push({ chapter: ci + 1, zh, en, cloak: g.Adventure.capeOf(412, step), allowedWeather: allowedWeather(g, node) });
    }
  }
  if (index.size !== spot.zones.length) throw new Error('Incomplete Honey Tree routes');

  const firstDay = Date.UTC(year, 0, 1) / DAY;
  const endDay = Date.UTC(year + 5, 0, 1) / DAY;
  const days = Array.from({ length: endDay - firstDay }, (_, offset) => {
    const zone = g.Adventure.spotOn(spot, firstDay + offset);
    if (!index.has(zone)) throw new Error(`Unknown Honey Tree route: ${zone}`);
    return index.get(zone);
  });
  const pools = { base: weightedPool(spot.pool), sun: weightedPool(spot.pool, spot.when.sun) };
  const pool = pools.base.map(({ id, poolShare }) => ({ id, percent: poolShare }));
  const preview = {
    phase: 'day', seasons: Array.from(g.DAYTIME.SEASONS, s => s.key),
    weather: { base: 'clear', sun: 'sun' }, boosts: false
  };
  // Same location indices as days; both poolShare and encounter values are percentages.
  const encounterPctByLocation = encounterExamples(g, spot, routes, locations, pools, preview);
  return { firstDay, days, locations, pool, share: spot.share, pools, preview, encounterPctByLocation };
}
