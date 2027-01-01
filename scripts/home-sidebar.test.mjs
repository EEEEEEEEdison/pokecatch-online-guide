import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import test from 'node:test';
import { resolveConfig } from 'vitepress';

const docs = new URL('../docs/', import.meta.url);
const { site } = await resolveConfig(fileURLToPath(docs));
const dist = process.env.HOME_SIDEBAR_DIST;

for (const locale of ['root', 'en', 'ja']) {
  const prefix = locale === 'root' ? '' : locale + '/';
  const guide = '/' + prefix + 'guide/';
  const { nav, sidebar } = site.locales[locale].themeConfig;

  test(locale + ' omits Growth Route from navigation and keeps the other training links in order', () => {
    const links = [...nav, ...sidebar.flatMap(group => group.items)].map(item => item.link);
    assert.ok(!links.some(link => link.endsWith('/guide/growth-route')));
    const training = sidebar.find(group => group.items.some(item => item.link === guide + 'core-growth'));
    assert.deepEqual(training.items.map(item => item.link),
      ['core-growth', 'tower-priority', 'shiny-trade'].map(slug => guide + slug));
  });

  test(locale + ' preserves Growth Route bookmarks without surfacing the page in search or related guides', () => {
    const readGuide = slug => readFileSync(new URL(prefix + 'guide/' + slug + '.md', docs), 'utf8');
    const direct = readGuide('growth-route');
    assert.match(direct, /^search: false$/m);
    assert.match(direct, /<GrowthRouteView\s*\/>/);
    const pools = readGuide('core-pokemon-pools');
    assert.doesNotMatch(pools, /growth-route/);
    assert.match(pools, /legendary-route\.md/);
  });

  if (dist) test(locale + ' built pages omit the entry on home, guide, and tool pages', () => {
    for (const page of ['index', 'guide/legendary-route', 'guide/core-growth', 'guide/core-pokemon-pools', 'tools/box']) {
      const html = readFileSync(resolve(dist, prefix + page + '.html'), 'utf8');
      assert.match(html, /id="VPSidebarNav"/);
      assert.doesNotMatch(html, /<a\b[^>]*href="[^"]*\/guide\/growth-route\b/, page);
    }
    const chunks = resolve(dist, 'assets/chunks');
    const index = readdirSync(chunks).find(name => name.startsWith('@localSearchIndex' + locale + '.'));
    assert.ok(index);
    assert.doesNotMatch(readFileSync(resolve(chunks, index), 'utf8'), /guide\/growth-route/);
  });
}
