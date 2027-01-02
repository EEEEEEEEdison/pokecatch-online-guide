import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { retainPageAssets } from './retain-page-assets.mjs';

const bootstrap = readFileSync(new URL('../docs/.vitepress/asset-recovery.js', import.meta.url), 'utf8');
const path = 'https://guide.invalid/base/reference/mega?tab=rules&q=a%20b#sec-geode-shop';
const entry = '/base/assets/app.12345678.js';
const fresh = '<script type="module" src="/base/assets/app.87654321.js"></script>';
const failure = 'Failed to fetch dynamically imported module: https://guide.invalid/base/assets/chunks/MegaGuideView.12345678.js';

function client(url = path, response = fresh) {
  const location = new URL(url);
  const buttons = [], visits = [], probes = [];
  const events = new EventTarget();
  location.replace = target => visits.push(target);
  runInNewContext(bootstrap, {
    location, window: events, navigator: { onLine: true }, performance: { now: () => 10 },
    history: { replaceState: (_, __, target) => { location.href = target; } },
    document: {
      documentElement: { lang: 'zh-CN' }, readyState: 'complete',
      querySelector: selector => selector.startsWith('script') ? { getAttribute: () => entry } : buttons[0],
      createElement: () => ({ dataset: {} }), body: { append: button => buttons.push(button) }
    },
    async fetch(target, options) {
      probes.push(target);
      assert.equal(options.cache, 'no-store');
      if (response === null) throw new TypeError('offline');
      return { ok: true, text: () => response };
    }
  });
  const failed = async (message = failure) => {
    const event = new Event('vite:preloadError', { cancelable: true });
    event.payload = new TypeError(message);
    assert(events.dispatchEvent(event), 'do not suppress Vite errors');
    await new Promise(resolve => setImmediate(resolve));
  };
  return { buttons, visits, probes, location, events, failed };
}

test('a changed entry permits one unattended recovery, preserving filters and anchor', async () => {
  const first = client();
  await first.failed();
  assert.equal(first.visits.length, 1);
  assert.deepEqual(first.visits, first.probes);
  assert.match(first.visits[0], /tab=rules&q=a%20b&__pc_reload=\d+#sec-geode-shop$/);
  const stale = client(first.visits[0]);
  assert.equal(stale.location.href, path);
  await stale.failed();
  assert.equal(stale.visits.length, 0);
  assert.equal(stale.buttons.length, 1);
  stale.buttons[0].onclick();
  assert.equal(stale.visits.length, 1);
});

test('an interaction during the probe requires an explicit retry, navigation discards the response', async () => {
  const page = client();
  const waiting = page.failed();
  page.events.dispatchEvent(new Event('input'));
  await waiting;
  assert.equal(page.visits.length, 0);
  assert.equal(page.buttons.length, 1);
  const moved = client();
  const old = moved.failed();
  moved.location.pathname = '/base/tools/box';
  await old;
  assert.equal(moved.visits.length + moved.buttons.length, 0);
});

test('same app, offline and genuine module exceptions never start automatic recovery', async () => {
  for (const response of [fresh.replace('87654321', '12345678'), 'offline', null]) {
    const page = client(path, response);
    await page.failed('Cannot read properties of undefined');
    assert.equal(page.probes.length, 0);
    await page.failed();
    assert.equal(page.probes.length, 1);
    assert.equal(page.visits.length + page.buttons.length, 0);
  }
});

test('retain one hashed generation, including lean pages and local search, without stale HTML or data', t => {
  const dir = mkdtempSync(join(tmpdir(), 'guide-assets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [a, b, c] = ['a', 'b', 'c'].map(key => {
    const assets = join(dir, key, 'assets');
    mkdirSync(join(assets, 'chunks'), { recursive: true });
    writeFileSync(join(assets, 'app.' + key.repeat(8) + '.js'), key);
    writeFileSync(join(assets, 'style.abcdefgh.css'), key);
    return assets;
  });
  for (const name of ['chunks/MegaGuideView.hkoa5wO4.js','chunks/@localSearchIndexen.abcdef_1.js',
    'reference_mega.md.AbCd1234.lean.js','index.html','daily-raids.json','not-hashed.js']) {
    writeFileSync(join(a, name), 'old');
  }
  assert.deepEqual(retainPageAssets(b, a), { current: 2, retained: 4 });
  assert.equal(readFileSync(join(b, 'style.abcdefgh.css'), 'utf8'), 'b');
  assert.deepEqual(retainPageAssets(c, b), { current: 2, retained: 1 });
  assert.deepEqual(readdirSync(c).sort(), ['app.bbbbbbbb.js','app.cccccccc.js','chunks','generation.json','style.abcdefgh.css']);
  assert.deepEqual(readdirSync(join(c,'chunks')), []);
});
