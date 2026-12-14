import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const engine = new URL('../../sim/core/engine.mjs', import.meta.url);
const offline = { skip: !existsSync(engine) || !existsSync(new URL('../../cache/app.js', import.meta.url)) };
let game;

async function loadGame() {
  if (!game) {
    const { createEngine } = await import(engine.href);
    const { g } = await createEngine({ autoUpdate: false });
    g.Game.load();
    game = g;
  }
  return game;
}

function withProgress({ Game, STORY }, done, run) {
  const save = Game.freshState();
  // Unlocking the chapter after the League also counts as clearing it, even without a badge.
  const league = STORY.chaptersOf('kalos').filter(i => STORY.CHAPTERS[i].league);
  save.adv = { unlocked: done ? STORY.CHAPTERS.length - 1 : league[0], badges: [] };
  save.mega = { g: {}, s: {}, r: {} };
  Game.sandbox(save, () => {
    assert.equal(Game.regionDone('kalos'), done);
    run(save);
  });
}

test('Heracronite rolls only for the correct region, species, route, time and progress', offline, async () => {
  const g = await loadGame();
  const safari = g.CONFIG.SAFARI_DAYS.zone;
  for (const [done, id, region, zone, phase, expected] of [
    [true, 214, 'johto', 'Route 33', 'day', 1],
    [true, 214, 'johto', 'Route 42', 'day', 1],
    [true, 214, 'johto', 'Route 42', 'night', 0],
    [true, 214, 'kalos', safari, 'night', 0],
    [true, 214, 'kalos', safari, 'day', 0],
    [true, 214, 'sinnoh', 'Route 218', 'day', 0],
    [true, 214, 'kanto', 'Route 33', 'day', 0],
    [false, 214, 'johto', 'Route 33', 'day', 0],
    [true, 215, 'johto', 'Route 33', 'day', 0]
  ]) {
    withProgress(g, done, ({ mega }) => {
      // Check eligible rolls, not lucky drops.
      g.Mega.drop(id, zone, region, new Set([phase]));
      assert.equal(mega.n?.heracronite ?? 0, expected, `${done} ${id} ${region} ${zone} ${phase}`);
    });
  }
});

test('Static rewards require the full team and count battles since the previous roll', offline, async () => {
  const g = await loadGame();
  assert.equal(g.Mega.SPOTS.length, 6);
  for (const { gem, at, when, team } of g.Mega.SPOTS) {
    const [region, zone] = at.split(':');
    withProgress(g, true, save => {
      const visit = (ids, conditions) => g.Mega.spot(zone, region, new Set(conditions), ids);
      const count = () => save.mega.q?.[gem] ?? 0;
      for (const id of team) visit(team.filter(other => other !== id), [when]);
      if (when) visit(team, []);
      assert.equal(count(), 0, gem);
      save.stats.battles = 1;
      visit(team, [when]);
      assert.equal(count(), 1, gem);
      save.stats.battles = 15;
      visit(team, [when]);
      assert.equal(count(), 1, gem);
      save.stats.battles = 16;
      const waiting = g.Mega.waitingAt(zone, region).includes(gem);
      visit(team, [when]);
      assert.equal(count(), waiting ? 1 : 2, gem);
    });
  }
});

test('Old extra available stones fill only a missing shiny slot; refunds keep the original color', offline, async () => {
  const g = await loadGame();
  const { Mega } = g;
  assert.equal(Mega.GEMS.length, 42);
  for (const { key, mega: id } of Mega.GEMS) {
    for (const count of [0, 1, 2, 4]) for (const used of [0, 1]) for (const shiny of [false, true]) {
      withProgress(g, true, ({ mega }) => {
        mega.g[key] = [count, used];
        if (shiny) mega.s[key] = [0, 1];
        Mega.oneEach();
        assert.equal(Mega.ready(key, false), Math.min(1 - used, count), key);
        assert.equal(Mega.used(key, false), used, key);
        assert.equal(Mega.found(key, true), shiny || count + used > 1, key);
        const after = JSON.stringify(mega);
        Mega.oneEach();
        assert.equal(JSON.stringify(mega), after, key);
        if (used) {
          assert.equal(Mega.refund({ id, shiny: false }), key);
          assert.equal(Mega.ready(key, false), 1);
          assert.equal(Mega.refund({ id, shiny: false }), null);
        }
        if (shiny) {
          assert.equal(Mega.refund({ id, shiny: true }), key);
          assert.equal(Mega.used(key, true), 0);
          assert.equal(Mega.ready(key, true), 1);
        }
      });
    }
  }
});

test('Weather raid wins only change the missing color; using a stone still counts as ownership', offline, async () => {
  const g = await loadGame();
  const raids = g.MegaChapters.RAIDS.filter(r => r.when);
  assert.equal(raids.length, 9);
  for (const { key } of raids) {
    for (const normal of [false, true]) for (const shiny of [false, true]) for (const used of [false, true]) {
      withProgress(g, true, ({ mega }) => {
        if (normal) mega.g[key] = used ? [0, 1] : [1, 0];
        if (shiny) mega.s[key] = used ? [0, 1] : [1, 0];
        mega.dry = { [key]: { n: 31, s: 6 } };
        mega.r[key] = 50;
        if (normal) assert.equal(g.MegaChapters.foe(key).shiny, true, key);
        for (const color of [false, true]) {
          const [same, other] = color ? ['s', 'n'] : ['n', 's'];
          const before = { ...mega.dry[key] };
          const prize = g.MegaChapters.won(key, color);
          assert.equal(mega.dry[key][other], before[other], key);
          if (color ? shiny : normal) {
            assert.equal(prize, null, key);
            assert.equal(mega.dry[key][same], before[same], key);
          } else {
            assert.equal(mega.dry[key][same], prize ? 0 : before[same] + 1, key);
          }
        }
      });
    }
  }
});
