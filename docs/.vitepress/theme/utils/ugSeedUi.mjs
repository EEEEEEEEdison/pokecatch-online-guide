// Interface between the seed planner and the dispatch panel. No RNG, search,
// save access or ordinary plan cache here. A returned wave is only a proposal.
import { undergroundStarts } from './box.mjs';
import { seedSlots, checkLoanRegion } from './ugSeedSlots.mjs';
import { reviewedGuests } from './ugSeedDevice.mjs';
import { tripLimit, availability } from './boxTeam/request.mjs';
import { loanIssue } from './boxTeam/loans.mjs';
import { partyIssue } from './boxTeam/party.mjs';
import { themeKeys } from './undergroundBranches.mjs';
import { dispatchNotes, tripMembers } from './undergroundBoxPage.mjs';
import { friendBonus } from './undergroundBoxLoot.mjs';
import { matchesSeed, restingColours, claimColour } from './ugSeedRules.mjs';

const tiers = [0, 1, 15, 40, 80];
const paris = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit'
});
export const seedDay = (now = new Date()) => paris.format(now);
const count = n => Number.isSafeInteger(n) && n >= 0;
const unique = items => Array.isArray(items) && new Set(items).size === items.length;
const assert = (valid, code = 'MISMATCH') => {
  if (!valid) throw new RangeError(code);
};

export function startSeedDay(input, today = seedDay()) {
  const { box, revision, seed, progress, priorGuests = reviewedGuests(seed) } = input;
  assert(matchesSeed(seed) &&
    box?.mons?.length && revision != null && box.eliteProgress?.access?.underground !== false &&
    box.underground?.slots === box.underground?.extra + 1, 'IMPORT');
  // Progress and prior guests are supplied separately by the reviewed session.
  // Extra fields on a legacy import cannot authorize a different layout.
  assert(seed.progress === progress && (seed.priorGuests ?? 0) === priorGuests, 'IMPORT');
  const {slots,limit,samples} = seedSlots(input);
  assert(seed.day === today, 'EXPIRED');
  const { n, sent, shown, used, plates, rows } = seed;
  // Row payloads are validated by the importer and stay on the original seed.
  assert(count(sent) && sent <= limit && count(priorGuests) && priorGuests <= sent && count(n) && Array.isArray(rows) &&
    rows.length === limit - sent && rows.every((row, i) => row.n === n + i) &&
    unique(shown) && shown.length === slots && shown.every(k => themeKeys.includes(k)) &&
    unique(used) && used.every(i => count(i) && i < box.mons.length) && unique(plates), 'IMPORT');
  const guests = Array.from({length:priorGuests}, (_,i) =>
    ({owner:'assumed_'+(i+1), key:'guest_'+(i+1)}));
  return { sent, limit, samples, shown: [...shown], used: [...used], plates: [...plates],
    elapsed: 0, pending: [], guests, last: null };
}

export const nextNumber = (seed, state) => seed.n + state.sent - seed.sent;
export const waveTime = rows => Math.max(0, ...rows.map(row => row.ms));

export function waveInput(input, state, signal, onProgress) {
  const { box, seed, revision, initialTrips = [], goal, focus, night, friendship } = input;
  const { sent, shown, used, plates, pending } = state;
  const {slots,limit} = seedSlots(input);
  assert(!pending.length && sent < limit && shown.length === slots, 'WAIT');
  const initial = sent === seed.sent && initialTrips?.length <= Math.min(slots, limit - sent) && initialTrips.every(t =>
    !t.protected && shown[t.slot] === t.theme &&
    (!t.loan || tiers.includes(friendship) && (t.borrowTier === undefined || tiers[t.borrowTier] === friendship)) &&
    t.order.every(key =>
      key.startsWith('loan:' + revision + ':') || key.startsWith(revision + ':') && !used.includes(+key.split(':')[1])));
  // Candidates from currentWave may contain Vue proxies inside plain rows.
  // Detach only this small JSON menu, never serialize the import or its tickets.
  return { box, seed, revision, ...(input.progress && {progress:input.progress}), shown: [...shown], used: [...used], plates: [...plates], sent,
    trips: initial ? JSON.parse(JSON.stringify(initialTrips)) : [],
    goal: goal ? { stones: [...goal.stones], candy: goal.candy } : { stones: [3, 4], candy: true },
    focus: focus ?? 'stones',
    elapsedMs:state.elapsed,priorLoans:state.guests,
    night: !!night, friendship, signal, onProgress };
}

function guestSource(trip, number, guests, friendship, linkTo) {
  const { loan, borrowTier } = trip;
  if (!loan) return null;
  assert(tiers.includes(friendship) && !loanIssue(loan, { loanDay: 'today' }, linkTo), 'GUEST');
  if (borrowTier !== undefined) assert(tiers[borrowTier] === friendship, 'GUEST');
  else assert(friendBonus(loan.points) === friendBonus(friendship), 'GUEST');
  // Anonymous planner slots restart every wave. Assign a fresh hypothetical
  // provider by departure, never by species. Explicit copies keep their lock.
  const anonymous = borrowTier !== undefined && /^assumed_\d+$/.test(loan.owner);
  const source = anonymous ? { owner: 'assumed_' + number, key: 'guest_' + number }
    : { owner: loan.owner, key: loan.key };
  const prior = guests.filter(row => row.owner === source.owner);
  assert(prior.length < 3 && !prior.some(row => row.key === source.key), 'GUEST');
  return source;
}

export function readWave(input, state, output) {
  const { box, seed, revision, friendship } = input;
  assert(matchesSeed(seed), 'SEED_VERSION');
  const { shown, sent } = state;
  const trips = output?.trips;
  assert(Array.isArray(trips) && trips.length > 0, 'EMPTY');
  const {slots,limit} = seedSlots(input);
  assert(shown.length === slots && !state.pending.length && trips.length <= Math.min(slots, limit - sent) && unique(trips.map(t => t.slot)));
  const used = new Set(state.used), held = new Set(state.plates), guests = [...state.guests];
  const colours = restingColours(box.mons, state.used);
  const starts = undergroundStarts(box.underground);
  const rows = trips.map((trip, i) => {
    const { slot, theme, fromFloor, order, bans, seedResult: result } = trip;
    const number = sent + i + 1;
    assert(count(slot) && slot < slots && theme === shown[slot] && starts.includes(fromFloor) &&
      order.length === 3 && Array.isArray(bans) && result?.n === nextNumber(seed, state) + i);
    const { n, ms, floor, cleared, geodes, shards, candy, plates } = result;
    assert(Number.isFinite(ms) && ms >= 0 && count(floor) && floor >= fromFloor && floor <= 1000 &&
      count(cleared) && cleared >= fromFloor - 1 && cleared <= floor &&
      Array.isArray(geodes) && geodes.length === 5 && geodes.every(count) && count(shards) && count(candy) &&
      unique(plates) && plates.every(key => typeof key === 'string' && !held.has(key)));
    for (const key of plates) held.add(key);
    const members = tripMembers(box, trip);
    assert(!partyIssue('underground', members));
    if (trip.loan && input.progress) checkLoanRegion(box, trip.loan);
    const guest = guestSource(trip, number, guests, friendship, box.linkTo);
    if (guest) guests.push(guest);
    const own = [];
    for (const member of members) {
      if (member.source === 'loan') continue;
      const { index } = member;
      assert(member.key === revision + ':' + index && !used.has(index) &&
        claimColour(colours, member) && !box.factoryIndices?.includes(index) &&
        !availability(member, 'underground', null, { snapshot: 'now' }, box.linkTo), 'OCCUPIED');
      used.add(index);
      own.push(index);
      member.notes = dispatchNotes(box, { ...trip, start: 0 }, index, 0);
    }
    return { n, number, slot, theme, fromFloor, members, own, guest, ms, floor, cleared,
      geodes, shards, candy, plates, bonus: guest ? Math.round(100 * friendBonus(friendship)) : 0 };
  });
  assert(state.elapsed + waveTime(rows) < 86400000, 'LIMIT');
  return rows;
}

// Only the next confirmation can consume a result. A partial wave keeps
// every untouched bay and never reserves its rejected members or plates.
export function confirmTrip(seed, state, row) {
  assert(matchesSeed(seed), 'SEED_VERSION');
  assert(row.n === nextNumber(seed, state) && row.number === state.sent + 1 &&
    row.number <= tripLimit(state.shown.length) && !state.pending.some(r=>r.slot===row.slot), 'ORDER');
  return { ...state, sent: row.number, used: state.used.concat(row.own),
    guests: row.guest ? state.guests.concat(row.guest) : state.guests,
    plates: state.plates.concat(row.plates),
    pending: [...state.pending, { slot: row.slot, ms: row.ms }], last: null };
}

export const refreshBays = state => state.shown.map((key, i) =>
  state.pending.some(row => row.slot === i) ? '' : key);
export const refreshOptions = state => themeKeys.filter(key => !state.shown.includes(key));

export function collectWave(state, draws) {
  const { shown, pending, sent } = state;
  assert(pending.length, 'WAIT');
  const more = sent < tripLimit(shown.length);
  if (more) {
    const bays = refreshBays(state), choices = refreshOptions(state);
    assert(unique(draws) && draws.length === shown.length &&
      draws.every((key, i) => bays[i] ? key === bays[i] : choices.includes(key)), 'DRAW');
  }
  return { ...state, shown: more ? [...draws] : shown,
    elapsed: state.elapsed + waveTime(pending), pending: [],
    last: more ? { shown, pending } : null };
}

// Editable until the next successful dispatch. This never releases a day
// lock or advances time a second time.
export function correctBays(state, draws) {
  assert(state.last && !state.pending.length, 'WAIT');
  const before = { ...state, ...state.last, elapsed: state.elapsed - waveTime(state.last.pending) };
  return collectWave(before, draws);
}
