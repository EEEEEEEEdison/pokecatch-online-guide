// Pass a Playwright page showing the category selector. Measure rendered text,
// including wrapped lines that can overflow a fixed-height button in both directions.
import assert from 'node:assert/strict';

export async function inspectModes(page) {
  const group = page.locator('.lc-mode');
  const buttons = group.getByRole('button');
  await buttons.first().waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  assert.equal(await buttons.count(), 5);
  const transitions = [];
  for (const index of [1, 2, 3, 0, 4]) {
    await buttons.nth(index).click();
    const selected = await buttons.evaluateAll(list => list.map(el => [
      el.classList.contains('active'), el.getAttribute('aria-pressed')
    ]));
    assert.deepEqual(selected, selected.map((_, i) => [i === index, String(i === index)]));
    transitions.push(index);
  }
  const layout = await group.evaluate(root => {
    const rect = el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    };
    const outside = [], overlaps = [];
    const items = [...root.querySelectorAll('button')].map((button, index) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      const box = button.getBoundingClientRect();
      const lines = [...range.getClientRects()].filter(line => line.width > 0);
      if (!lines.length || lines.some(line => line.left < box.left - 1 || line.right > box.right + 1 ||
        line.top < box.top - 1 || line.bottom > box.bottom + 1)) outside.push(index);
      return { text: button.innerText, box: rect(button), lines: lines.map(line => line.toJSON()) };
    });
    for (const [i, a] of items.entries()) for (const [j, b] of items.entries()) {
      if (i >= j) continue;
      if (a.lines.some(x => b.lines.some(y => x.left < y.right && x.right > y.left &&
        x.top < y.bottom && x.bottom > y.top))) overlaps.push([i, j]);
    }
    return { width: innerWidth, root: rect(root), items, outside, overlaps,
      spill: Math.max(root.scrollWidth - root.clientWidth, document.documentElement.scrollWidth - innerWidth) };
  });
  return { ...layout, transitions };
}

export function assertModeLayout(layout) {
  const { outside, overlaps, spill, items, width } = layout;
  assert.deepEqual(outside, [], 'each label must fit its button');
  assert.deepEqual(overlaps, [], 'labels must not overlap');
  assert.equal(spill, 0, 'no horizontal scrolling');
  const [a, b, c, d, world] = items.map(item => item.box);
  if (width <= 1079) {
    assert.equal(a.y, b.y);
    assert.equal(c.y, d.y);
    assert(c.y >= a.y + a.height && world.y >= c.y + c.height);
    assert(a.x === c.x && b.x === d.x && b.x >= a.x + a.width);
    assert.equal(world.x, a.x);
    assert(Math.abs(world.width - (b.x + b.width - a.x)) < 1, 'World Boss spans both columns');
  } else {
    assert(items.every(({ box }) => box.y === a.y), 'desktop has one row');
    assert(items.every(({ box }, i) => !i || box.x >= items[i - 1].box.x + items[i - 1].box.width));
  }
}
