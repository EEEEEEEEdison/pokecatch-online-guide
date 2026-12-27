// Same nearest-rank P10/P90 as the simulator. The histogram includes
// start - 1 for first-floor losses. Integer floor keys enumerate in order.
export function typicalClear(counts) {
  if (!counts) return null; // Early dispatch records only stored the mean.
  const rows = Object.entries(counts);
  const n = rows.reduce((sum, [, count]) => sum + count, 0);
  if (!n) return null;
  let low, seen = 0;
  for (const [floor, count] of rows) {
    seen += count;
    if (low === undefined && seen * 10 >= n) low = Number(floor);
    if (seen * 10 >= n * 9) return [low, Number(floor)];
  }
}
