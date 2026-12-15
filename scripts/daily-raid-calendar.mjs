import { readFileSync } from 'node:fs';

const calendarBase = 'https://qglircqqrtgdvxawisoz.supabase.co/storage/v1/object/public/day/';
const paris = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
export const parisDay = (now = new Date()) => paris.format(now);

// Read only today's six bosses. Never import the rest of the daily file.
export async function getDailyBosses(date, regions, pokedex, fetchFile = fetch) {
  const response = await fetchFile(calendarBase + date + '.json', {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('Daily calendar ' + date + ': HTTP ' + response.status);
  const calendar = await response.json();
  const row = calendar?.raids?.days?.[date];
  if (calendar?.v !== 1 || calendar.day !== date || !row || typeof row !== 'object' || Array.isArray(row)) {
    throw new Error('Missing or outdated daily calendar for ' + date);
  }
  const bosses = {};
  for (const region of regions) {
    const id = row[region];
    if (!Number.isSafeInteger(id) || id <= 0 || !Object.hasOwn(pokedex, id)) {
      throw new Error('Invalid or missing boss for ' + date + ' / ' + region);
    }
    const file = new URL('../docs/public/sprites/pokemon/shiny/' + id + '.png', import.meta.url);
    const png = readFileSync(file);
    if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || png.length < 24 ||
        !png.readUInt32BE(16) || !png.readUInt32BE(20)) {
      throw new Error('Invalid shiny sprite for ' + region + ' / ' + id);
    }
    bosses[region] = id;
  }
  return bosses;
}
